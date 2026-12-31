import { Context, Effect, Layer, Queue, Schema, Stream } from "effect";

export class StorageError extends Schema.TaggedError<
  StorageError,
  { readonly brand: unique symbol }
>()("StorageError", {
  key: Schema.String,
  operation: Schema.Literals(["read", "write", "decode"]),
  cause: Schema.Defect(),
}) {}

const get = (key: string): Effect.Effect<Schema.Json | undefined, StorageError> =>
  Effect.tryPromise({
    try: () => chrome.storage.local.get(key),
    catch: (cause) => new StorageError({ key, operation: "read", cause }),
  }).pipe(Effect.map((items) => items[key]));

/** Raw access to `chrome.storage.local`. It holds JSON, so use `makeStoredValue` for typed values. */
export class ExtensionStorage extends Context.Service<
  ExtensionStorage,
  {
    /** The stored value, or `undefined` when the key was never written. */
    get(key: string): Effect.Effect<Schema.Json | undefined, StorageError>;
    set(key: string, value: Schema.Json): Effect.Effect<void, StorageError>;
    /** Emits the current value, then every change made from any extension context. */
    watch(key: string): Stream.Stream<Schema.Json | undefined, StorageError>;
  }
>()("extension/shared/ExtensionStorage") {
  static readonly layer = Layer.sync(ExtensionStorage, () =>
    ExtensionStorage.of({
      get,
      set: (key, value) =>
        Effect.tryPromise({
          try: () => chrome.storage.local.set({ [key]: value }),
          catch: (cause) => new StorageError({ key, operation: "write", cause }),
        }),
      watch: (key) =>
        Stream.callback<Schema.Json | undefined, StorageError>((queue) =>
          Effect.gen(function* () {
            const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
              const change = changes[key];

              if (change !== undefined) Queue.offerUnsafe(queue, change.newValue);
            };

            // Subscribe before reading, so a change made in between is not lost.
            yield* Effect.acquireRelease(
              Effect.sync(() => chrome.storage.local.onChanged.addListener(listener)),
              () => Effect.sync(() => chrome.storage.local.onChanged.removeListener(listener)),
            );
            yield* get(key).pipe(
              Effect.matchCause({
                onSuccess: (value) => Queue.offerUnsafe(queue, value),
                onFailure: (cause) => Queue.failCauseUnsafe(queue, cause),
              }),
            );
          }),
        ),
    }),
  );
}
