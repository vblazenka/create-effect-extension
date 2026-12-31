import { Context, Effect, Layer, type Result, Schema, type Stream, Struct } from "effect";

import { ExtensionStorage, type StorageError } from "@/shared/extension-storage";
import { makeStoredValue } from "@/shared/stored-value";

export const Greeting = Schema.Trim.check(Schema.isNonEmpty(), Schema.isMaxLength(80));

export const Settings = Schema.Struct({
  enabled: Schema.Boolean,
  greeting: Greeting,
});

export type Settings = typeof Settings.Type;

/** Some of the settings. Fields that are left out keep their value. */
export const SettingsPatch = Settings.mapFields(Struct.map(Schema.optionalKey));

export const defaultSettings: Settings = {
  enabled: true,
  greeting: "Hello from your extension",
};

/** Read settings anywhere. Change them through the background, with the `PatchSettings` call. */
export class SettingsStore extends Context.Service<
  SettingsStore,
  {
    readonly get: Effect.Effect<Settings, StorageError>;
    /** Emits the current settings, then every change. Unreadable settings are a failed `Result`. */
    readonly changes: Stream.Stream<Result.Result<Settings, StorageError>, StorageError>;
    patch(patch: typeof SettingsPatch.Type): Effect.Effect<Settings, StorageError>;
    /** Puts the defaults back, also when the stored settings are unreadable. */
    readonly reset: Effect.Effect<void, StorageError>;
  }
>()("extension/shared/SettingsStore") {
  static readonly layerNoDeps = Layer.effect(
    SettingsStore,
    Effect.gen(function* () {
      const stored = yield* makeStoredValue({
        area: "sync",
        key: "settings",
        schema: Settings,
        initial: defaultSettings,
      });

      return SettingsStore.of({
        get: stored.get,
        changes: stored.changes,
        patch: (patch) => stored.update((settings) => ({ ...settings, ...patch })),
        reset: stored.set(defaultSettings),
      });
    }),
  );

  static readonly layer = this.layerNoDeps.pipe(Layer.provide(ExtensionStorage.layer));
}
