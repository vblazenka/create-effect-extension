import { assert, beforeEach, describe, it } from "@effect/vitest";
import { Deferred, Effect, Fiber, Layer } from "effect";
import { RpcClient } from "effect/rpc";

import { layerHandlers } from "@/background/handlers";
import { Visits } from "@/background/visits";
import { layerProtocolPort } from "@/shared/rpc/client";
import { BackgroundRpcs } from "@/shared/rpc/contract";
import { layerRpcServer, listenForRpcPorts } from "@/shared/rpc/server";

import { installFakeChrome, webPage } from "./support/fake-chrome";

let fake: ReturnType<typeof installFakeChrome>;

beforeEach(() => {
  fake = installFakeChrome();
});

const layerWith = (visits: Layer.Layer<Visits>) =>
  Layer.unwrap(
    Effect.sync(() =>
      Layer.merge(
        layerProtocolPort,
        layerRpcServer(listenForRpcPorts()).pipe(
          Layer.provide(layerHandlers),
          Layer.provide(visits),
        ),
      ),
    ),
  );

const layerTest = layerWith(Visits.layer);

describe("background RPC", () => {
  it.effect("counts every visit when calls overlap", () =>
    Effect.gen(function* () {
      const background = yield* RpcClient.make(BackgroundRpcs);
      yield* Effect.all(
        Array.from({ length: 5 }, () => background.RecordVisit()),
        { concurrency: "unbounded" },
      );
      assert.strictEqual(yield* background.GetVisits(), 5);
      yield* background.ResetVisits();
      assert.strictEqual(yield* background.GetVisits(), 0);
    }).pipe(Effect.provide(layerTest)),
  );

  it.effect("lets a content script make only the listed calls", () =>
    Effect.gen(function* () {
      fake.state.senderUrl = webPage;
      const background = yield* RpcClient.make(BackgroundRpcs);
      assert.strictEqual(yield* background.RecordVisit(), 1);
      const error = yield* Effect.flip(background.ResetVisits());
      assert.strictEqual(error._tag, "RpcClientError");
      assert.strictEqual(fake.items.get("visits"), 1);
    }).pipe(Effect.provide(layerTest)),
  );

  it.effect("carries typed errors back to the caller", () =>
    Effect.gen(function* () {
      fake.state.failReads = true;
      const background = yield* RpcClient.make(BackgroundRpcs);
      const error = yield* Effect.flip(background.GetVisits());
      assert.strictEqual(error._tag, "StorageError");
    }).pipe(Effect.provide(layerTest)),
  );

  const stuckVisits = Effect.fnUntraced(function* () {
    const started = yield* Deferred.make<void>();
    const interrupted = yield* Deferred.make<void>();

    const count = Deferred.succeed(started, undefined).pipe(
      Effect.andThen(Effect.never),
      Effect.onInterrupt(() => Deferred.succeed(interrupted, undefined)),
    );

    const layer = layerWith(
      Layer.succeed(Visits, Visits.of({ count, record: Effect.succeed(1), reset: Effect.void })),
    );

    return { started, interrupted, layer };
  });

  it.effect("fails only the pending call when the background goes away", () =>
    Effect.gen(function* () {
      const { started, layer } = yield* stuckVisits();
      yield* Effect.gen(function* () {
        const background = yield* RpcClient.make(BackgroundRpcs);
        const pending = yield* Effect.forkChild(Effect.flip(background.GetVisits()));
        yield* Deferred.await(started);
        fake.serverPorts[0]?.disconnect();
        assert.strictEqual((yield* Fiber.join(pending))._tag, "RpcClientError");
        assert.strictEqual(yield* background.RecordVisit(), 1);
      }).pipe(Effect.provide(layer));
    }),
  );

  it.effect("interrupts the handler when the caller is interrupted", () =>
    Effect.gen(function* () {
      const { started, interrupted, layer } = yield* stuckVisits();
      yield* Effect.gen(function* () {
        const background = yield* RpcClient.make(BackgroundRpcs);
        const pending = yield* Effect.forkChild(background.GetVisits());
        yield* Deferred.await(started);
        yield* Fiber.interrupt(pending);
        yield* Deferred.await(interrupted);
      }).pipe(Effect.provide(layer));
    }),
  );
});
