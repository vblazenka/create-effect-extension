import { Effect, Schema, Semaphore, Stream } from "effect";

import { ExtensionStorage, StorageError } from "@/shared/extension-storage";

/**
 * A schema-checked value in extension storage.
 *
 * `initial` is used until something is written. A stored value that no longer
 * matches the schema fails with a `StorageError` and is left as it is. When you
 * add a field, give it a default with `Schema.withDecodingDefaultKey`.
 */
export const makeStoredValue = Effect.fnUntraced(function* <A, I>(options: {
  readonly key: string;
  readonly schema: Schema.Codec<A, I>;
  readonly initial: A;
}) {
  const { key, initial } = options;
  const storage = yield* ExtensionStorage;
  const codec = Schema.toCodecJson(options.schema);
  const lock = yield* Semaphore.make(1);

  const failAs = (operation: "decode" | "write") =>
    Effect.mapError((cause: Schema.SchemaError) => new StorageError({ key, operation, cause }));

  const decode = (raw: Schema.Json | undefined): Effect.Effect<A, StorageError> =>
    raw === undefined
      ? Effect.succeed(initial)
      : Schema.decodeEffect(codec)(raw).pipe(failAs("decode"));

  const get = storage.get(key).pipe(Effect.flatMap(decode));

  const set = (value: A) =>
    Schema.encodeEffect(codec)(value).pipe(
      failAs("write"),
      Effect.flatMap((encoded) => storage.set(key, encoded)),
    );

  return {
    get,
    set,
    /** Read-modify-write. Atomic within one context, so do shared updates in the background. */
    update: (f: (value: A) => A) =>
      get.pipe(Effect.map(f), Effect.tap(set), (effect) => lock.withPermit(effect)),
    changes: storage.watch(key).pipe(Stream.mapEffect(decode), Stream.changes),
  };
});
