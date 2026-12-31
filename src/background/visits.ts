import { Context, Effect, Layer, Schema } from "effect";

import { ExtensionStorage, type StorageError } from "@/shared/extension-storage";
import { makeStoredValue } from "@/shared/stored-value";

/**
 * Counts pages the content script ran on. The count lives in storage because
 * Chrome stops an idle service worker and drops everything it held in memory.
 */
export class Visits extends Context.Service<
  Visits,
  {
    readonly count: Effect.Effect<number, StorageError>;
    readonly record: Effect.Effect<number, StorageError>;
    readonly reset: Effect.Effect<void, StorageError>;
  }
>()("extension/background/Visits") {
  static readonly layerNoDeps = Layer.effect(
    Visits,
    Effect.gen(function* () {
      const stored = yield* makeStoredValue({
        area: "local",
        key: "visits",
        schema: Schema.Int,
        initial: 0,
      });

      return Visits.of({
        count: stored.get,
        record: stored.update((count) => count + 1),
        reset: stored.set(0),
      });
    }),
  );

  static readonly layer = this.layerNoDeps.pipe(Layer.provide(ExtensionStorage.layer));
}
