import { assert, beforeEach, describe, it } from "@effect/vitest";
import { Effect, Fiber } from "effect";
import { RpcClient } from "effect/rpc";
import { vi } from "vitest";

import { layerProtocolPort } from "@/shared/rpc/client";
import { BackgroundRpcs } from "@/shared/rpc/contract";

import { installFakeChrome } from "./support/fake-chrome";

let fake: ReturnType<typeof installFakeChrome>;

beforeEach(() => {
  fake = installFakeChrome();
  vi.resetModules();
});

/** Loads the service worker script, as Chrome does when it wakes the worker. */
const loadBackground = Effect.promise(() => import("@/background/index"));

const getVisits = Effect.gen(function* () {
  const background = yield* RpcClient.make(BackgroundRpcs);

  return yield* background.GetVisits();
}).pipe(Effect.scoped, Effect.provide(layerProtocolPort));

describe("background script", () => {
  it.effect("serves a call that arrives before it has started", () =>
    Effect.gen(function* () {
      const access = Promise.withResolvers<void>();
      fake.local.api.setAccessLevel.mockReturnValue(access.promise);
      yield* loadBackground;
      const call = yield* Effect.forkChild(getVisits, { startImmediately: true });
      yield* Effect.promise(() => vi.waitFor(() => assert.lengthOf(fake.serverPorts, 1)));
      access.resolve();
      assert.strictEqual(yield* Fiber.join(call), 0);
    }),
  );

  it.effect("closes local storage to content scripts", () =>
    Effect.gen(function* () {
      yield* loadBackground;
      assert.strictEqual(yield* getVisits, 0);
      assert.deepStrictEqual(fake.local.api.setAccessLevel.mock.calls, [
        [{ accessLevel: "TRUSTED_CONTEXTS" }],
      ]);
    }),
  );

  it.effect("starts in a browser that cannot close storage", () =>
    Effect.gen(function* () {
      Object.assign(fake.local.api, { setAccessLevel: undefined });
      yield* loadBackground;
      assert.strictEqual(yield* getVisits, 0);
    }),
  );

  it.effect("disconnects callers when it cannot start", () =>
    Effect.gen(function* () {
      const logged = vi.spyOn(console, "error").mockReturnValue();
      const access = Promise.withResolvers<void>();
      fake.local.api.setAccessLevel.mockReturnValue(access.promise);
      yield* loadBackground;
      const waiting = yield* Effect.forkChild(Effect.flip(getVisits), { startImmediately: true });
      yield* Effect.promise(() => vi.waitFor(() => assert.lengthOf(fake.serverPorts, 1)));
      access.reject(new Error("no access"));
      assert.strictEqual((yield* Fiber.join(waiting))._tag, "RpcClientError");
      const late = yield* Effect.flip(getVisits);
      assert.strictEqual(late._tag, "RpcClientError");
      assert.include(String(logged.mock.calls[0]?.[0]), "no access");
      logged.mockRestore();
    }),
  );
});
