import { Context, Effect, Layer, Schema, type Stream } from "effect";

import { ExtensionStorage, type StorageError } from "@/shared/extension-storage";
import { makeStoredValue } from "@/shared/stored-value";

export const Greeting = Schema.Trim.check(Schema.isNonEmpty(), Schema.isMaxLength(80));

export const Settings = Schema.Struct({
  enabled: Schema.Boolean,
  greeting: Greeting,
});

export type Settings = typeof Settings.Type;

export const defaultSettings: Settings = {
  enabled: true,
  greeting: "Hello from your extension",
};

export class SettingsStore extends Context.Service<
  SettingsStore,
  {
    readonly get: Effect.Effect<Settings, StorageError>;
    /** Emits the current settings, then every change. */
    readonly changes: Stream.Stream<Settings, StorageError>;
    patch(patch: Partial<Settings>): Effect.Effect<Settings, StorageError>;
  }
>()("extension/shared/SettingsStore") {
  static readonly layerNoDeps = Layer.effect(
    SettingsStore,
    Effect.gen(function* () {
      const stored = yield* makeStoredValue({
        key: "settings",
        schema: Settings,
        initial: defaultSettings,
      });

      return SettingsStore.of({
        get: stored.get,
        changes: stored.changes,
        patch: (patch) => stored.update((settings) => ({ ...settings, ...patch })),
      });
    }),
  );

  static readonly layer = this.layerNoDeps.pipe(Layer.provide(ExtensionStorage.layer));
}
