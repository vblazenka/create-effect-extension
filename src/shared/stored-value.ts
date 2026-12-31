import { Effect, Schema, Semaphore, Stream } from "effect";

import { ExtensionStorage, type StorageArea, StorageError } from "@/shared/extension-storage";

/**
 * A schema-checked value in extension storage.
 *
 * `initial` is used until something is written. When you add a field, give it a
 * default with `Schema.withDecodingDefaultKey`, or older stored values stop decoding.
 *
 * Call `update` and `set` from the background only. Their lock covers one context,
 * so two contexts that write the same value can undo each other's changes.
 */
export const makeStoredValue = Effect.fnUntraced(function* <A, I>(options: {
  readonly area: StorageArea;
  readonly key: string;
  readonly schema: Schema.Codec<A, I>;
  readonly initial: A;
}) {
  const { area, key, initial } = options;
  const storage = yield* ExtensionStorage;
  const codec = Schema.toCodecJson(options.schema);
  const lock = yield* Semaphore.make(1);

  const failAs = (operation: "decode" | "write") =>
    Effect.mapError((cause: Schema.SchemaError) => new StorageError({ key, operation, cause }));

  const decode = (raw: Schema.Json | undefined): Effect.Effect<A, StorageError> =>
    raw === undefined
      ? Effect.succeed(initial)
      : Schema.decodeEffect(codec)(raw).pipe(failAs("decode"));

  const get = storage.get(area, key).pipe(Effect.flatMap(decode));

  const write = (value: A) =>
    Schema.encodeEffect(codec)(value).pipe(
      failAs("write"),
      Effect.flatMap((encoded) => storage.set(area, key, encoded)),
    );

  return {
    get,
    /** Replaces the stored value, also one that no longer matches the schema. */
    set: (value: A) => lock.withPermit(write(value)),
    /** Read-modify-write. Fails, and writes nothing, if the stored value does not match the schema. */
    update: (f: (value: A) => A) => lock.withPermit(get.pipe(Effect.map(f), Effect.tap(write))),
    /**
     * The current value, then every change. A value that does not match the schema
     * is a failed `Result`, so the stream goes on and picks up a later repair.
     */
    changes: storage.watch(area, key).pipe(
      Stream.mapEffect((raw) => Effect.result(decode(raw))),
      Stream.changes,
    ),
  };
});
