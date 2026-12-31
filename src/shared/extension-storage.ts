import { Context, Effect, Layer, Queue, Schema, Stream } from "effect";

/**
 * - `local` is for the background and the extension pages. The background closes it
 *   to content scripts when it starts, except in Firefox, which cannot do that.
 * - `sync` is open to content scripts, which can read and write all of it, and it
 *   follows the user's browser profile. Keep secrets out of it.
 */
export type StorageArea = "local" | "sync";

export class StorageError extends Schema.TaggedError<
  StorageError,
  { readonly brand: unique symbol }
>()("StorageError", {
  key: Schema.String,
  operation: Schema.Literals(["read", "write", "decode"]),
  cause: Schema.Defect(),
}) {}

const get = (
  area: StorageArea,
  key: string,
): Effect.Effect<Schema.Json | undefined, StorageError> =>
  Effect.tryPromise({
    try: () => chrome.storage[area].get(key),
    catch: (cause) => new StorageError({ key, operation: "read", cause }),
  }).pipe(Effect.map((items) => items[key]));

/** Raw access to `chrome.storage`. It holds JSON, so use `makeStoredValue` for typed values. */
export class ExtensionStorage extends Context.Service<
  ExtensionStorage,
  {
    /** The stored value, or `undefined` when the key was never written. */
    get(area: StorageArea, key: string): Effect.Effect<Schema.Json | undefined, StorageError>;
    set(area: StorageArea, key: string, value: Schema.Json): Effect.Effect<void, StorageError>;
    /** Emits the current value, then every change made from any extension context. */
    watch(area: StorageArea, key: string): Stream.Stream<Schema.Json | undefined, StorageError>;
  }
>()("extension/shared/ExtensionStorage") {
  static readonly layer = Layer.sync(ExtensionStorage, () =>
    ExtensionStorage.of({
      get,
      set: (area, key, value) =>
        Effect.tryPromise({
          try: () => chrome.storage[area].set({ [key]: value }),
          catch: (cause) => new StorageError({ key, operation: "write", cause }),
        }),
      watch: (area, key) =>
        Stream.callback<Schema.Json | undefined, StorageError>((queue) =>
          Effect.gen(function* () {
            const { onChanged } = chrome.storage[area];
            let changed = false;

            const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
              const change = changes[key];

              if (change === undefined) return;
              changed = true;
              Queue.offerUnsafe(queue, change.newValue);
            };

            // Subscribe before reading, so a change made in between is not lost.
            yield* Effect.acquireRelease(
              Effect.sync(() => onChanged.addListener(listener)),
              () => Effect.sync(() => onChanged.removeListener(listener)),
            );
            yield* get(area, key).pipe(
              Effect.matchCause({
                // A change that arrived during the read is newer than what was read.
                onSuccess: (value) => changed || Queue.offerUnsafe(queue, value),
                onFailure: (cause) => Queue.failCauseUnsafe(queue, cause),
              }),
            );
          }),
        ),
    }),
  );
}
