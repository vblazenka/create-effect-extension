import { assert, beforeEach, describe, it } from "@effect/vitest";
import { Effect, Fiber, Queue, Stream } from "effect";

import { defaultSettings, SettingsStore } from "@/shared/settings";

import { installFakeChrome } from "./support/fake-chrome";

let fake: ReturnType<typeof installFakeChrome>;

beforeEach(() => {
  fake = installFakeChrome();
});

describe("SettingsStore", () => {
  it.effect("uses the defaults until something is saved", () =>
    Effect.gen(function* () {
      const settings = yield* SettingsStore;
      assert.deepStrictEqual(yield* settings.get, defaultSettings);
    }).pipe(Effect.provide(SettingsStore.layer)),
  );

  it.effect("saves a patch without touching the other fields", () =>
    Effect.gen(function* () {
      const settings = yield* SettingsStore;
      yield* settings.patch({ greeting: "Hi" });
      assert.deepStrictEqual(yield* settings.get, { ...defaultSettings, greeting: "Hi" });
      assert.deepStrictEqual(fake.items.get("settings"), { ...defaultSettings, greeting: "Hi" });
    }).pipe(Effect.provide(SettingsStore.layer)),
  );

  it.effect("emits the current settings, then changes, and stops listening afterwards", () =>
    Effect.gen(function* () {
      const settings = yield* SettingsStore;
      const seen = yield* Queue.unbounded<boolean>();

      const fiber = yield* settings.changes.pipe(
        Stream.runForEach(({ enabled }) => Queue.offer(seen, enabled)),
        Effect.forkChild,
      );

      assert.isTrue(yield* Queue.take(seen));
      yield* settings.patch({ enabled: false });
      assert.isFalse(yield* Queue.take(seen));
      yield* Fiber.interrupt(fiber);
      assert.strictEqual(fake.onChanged.size(), 0);
    }).pipe(Effect.provide(SettingsStore.layer)),
  );

  it.effect("fails on a stored value that does not match the schema, and keeps it", () =>
    Effect.gen(function* () {
      const broken = { enabled: "yes" };
      fake.items.set("settings", broken);
      const settings = yield* SettingsStore;
      const error = yield* Effect.flip(settings.patch({ enabled: false }));
      assert.strictEqual(error.operation, "decode");
      assert.strictEqual(fake.items.get("settings"), broken);
    }).pipe(Effect.provide(SettingsStore.layer)),
  );
});
