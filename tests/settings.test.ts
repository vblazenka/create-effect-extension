import { assert, beforeEach, describe, it } from "@effect/vitest";
import { Effect, Fiber, Queue, Result, Stream } from "effect";

import { defaultSettings, SettingsStore } from "@/shared/settings";

import { installFakeChrome } from "./support/fake-chrome";

let fake: ReturnType<typeof installFakeChrome>;

beforeEach(() => {
  fake = installFakeChrome();
});

/** Collects the greeting of every change, or `"unreadable"`. */
const watchGreetings = Effect.gen(function* () {
  const settings = yield* SettingsStore;
  const seen = yield* Queue.unbounded<string>();

  const fiber = yield* settings.changes.pipe(
    Stream.runForEach((change) =>
      Queue.offer(
        seen,
        Result.match(change, {
          onSuccess: ({ greeting }) => greeting,
          onFailure: () => "unreadable",
        }),
      ),
    ),
    Effect.forkScoped({ startImmediately: true }),
  );

  return { seen, fiber };
});

const save = (greeting: string) =>
  Effect.promise(() => chrome.storage.sync.set({ settings: { ...defaultSettings, greeting } }));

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
      assert.deepStrictEqual(fake.sync.items.get("settings"), {
        ...defaultSettings,
        greeting: "Hi",
      });
    }).pipe(Effect.provide(SettingsStore.layer)),
  );

  it.effect.each(["", "   ", "x".repeat(81)])("refuses to save the greeting %j", (greeting) =>
    Effect.gen(function* () {
      const settings = yield* SettingsStore;
      const error = yield* Effect.flip(settings.patch({ greeting }));
      assert.strictEqual(error.operation, "write");
      assert.isFalse(fake.sync.items.has("settings"));
    }).pipe(Effect.provide(SettingsStore.layer)),
  );

  it.effect("reports storage that cannot be read or written", () =>
    Effect.gen(function* () {
      const settings = yield* SettingsStore;
      fake.state.failWrites = true;
      const write = yield* Effect.flip(settings.patch({ greeting: "Hi" }));
      assert.strictEqual(write.operation, "write");
      fake.state.failReads = true;
      const read = yield* Effect.flip(Stream.runDrain(settings.changes));
      assert.strictEqual(read.operation, "read");
    }).pipe(Effect.provide(SettingsStore.layer)),
  );

  it.effect("emits the current settings, then changes, and stops listening afterwards", () =>
    Effect.gen(function* () {
      const settings = yield* SettingsStore;
      const { seen, fiber } = yield* watchGreetings;
      assert.strictEqual(yield* Queue.take(seen), defaultSettings.greeting);
      yield* settings.patch({ greeting: "Hi" });
      assert.strictEqual(yield* Queue.take(seen), "Hi");
      yield* Effect.promise(() => chrome.storage.sync.remove("settings"));
      assert.strictEqual(yield* Queue.take(seen), defaultSettings.greeting);
      yield* Fiber.interrupt(fiber);
      assert.strictEqual(fake.sync.api.onChanged.size(), 0);
    }).pipe(Effect.provide(SettingsStore.layer)),
  );

  it.effect("does not go back to an older value that was still being read", () =>
    Effect.gen(function* () {
      const { seen } = yield* watchGreetings;
      yield* save("newer");
      assert.strictEqual(yield* Queue.take(seen), "newer");
      // Reads finish in order, so the first read of the stream is done after this one.
      yield* SettingsStore.use((settings) => settings.get);
      yield* save("newest");
      assert.strictEqual(yield* Queue.take(seen), "newest");
    }).pipe(Effect.provide(SettingsStore.layer)),
  );

  it.effect("keeps unreadable settings until they are reset, then goes on", () =>
    Effect.gen(function* () {
      const broken = { enabled: "yes" };
      fake.sync.items.set("settings", broken);
      const settings = yield* SettingsStore;
      const { seen } = yield* watchGreetings;
      assert.strictEqual(yield* Queue.take(seen), "unreadable");
      const error = yield* Effect.flip(settings.patch({ enabled: false }));
      assert.strictEqual(error.operation, "decode");
      assert.strictEqual(fake.sync.items.get("settings"), broken);
      yield* settings.reset;
      assert.strictEqual(yield* Queue.take(seen), defaultSettings.greeting);
    }).pipe(Effect.provide(SettingsStore.layer)),
  );
});
