import { assert, beforeEach, describe, it } from "@effect/vitest";
import { Deferred, Effect, Fiber, Layer } from "effect";
import { RpcClient } from "effect/rpc";

import { layerHandlers } from "@/background/handlers";
import { Visits } from "@/background/visits";
import { layerProtocolPort } from "@/shared/rpc/client";
import { BackgroundRpcs, RPC_PORT_NAME } from "@/shared/rpc/contract";
import { layerRpcServer, listenForRpcPorts } from "@/shared/rpc/server";
import { SettingsStore } from "@/shared/settings";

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
          Layer.provide([visits, SettingsStore.layer]),
        ),
      ),
    ),
  );

const layerTest = layerWith(Visits.layer);

const makeVisits = (visits: Partial<Visits["Service"]>) =>
  Layer.succeed(
    Visits,
    Visits.of({
      count: Effect.succeed(0),
      record: Effect.succeed(1),
      reset: Effect.void,
      ...visits,
    }),
  );

/** Sends JSON over one port, as a script that ignores our client could, and waits for it to close. */
const sendRaw = (...messages: ReadonlyArray<string>) =>
  Effect.callback<void>((resume) => {
    const port = fake.connect(undefined, { name: RPC_PORT_NAME });
    port.onDisconnect.addListener(() => resume(Effect.void));

    for (const message of messages) port.postMessage(JSON.parse(message));
  });

const rawRequest = (tag: string) =>
  `{ "_tag": "Request", "id": "7", "tag": "${tag}", "payload": null, "headers": [] }`;

describe("background RPC", () => {
  it.effect("counts every visit when calls overlap", () =>
    Effect.gen(function* () {
      const background = yield* RpcClient.make(BackgroundRpcs);
      yield* Effect.all(
        Array.from({ length: 5 }, () => background.RecordVisit()),
        { concurrency: "unbounded" },
      );
      assert.strictEqual(yield* background.GetVisits(), 5);
    }).pipe(Effect.provide(layerTest)),
  );

  it.effect("does not let a visit in progress undo a reset", () =>
    Effect.gen(function* () {
      fake.local.items.set("visits", 7);
      const background = yield* RpcClient.make(BackgroundRpcs);
      yield* Effect.all([background.RecordVisit(), background.ResetVisits()], {
        concurrency: "unbounded",
      });
      assert.strictEqual(yield* background.GetVisits(), 0);
    }).pipe(Effect.provide(layerTest)),
  );

  it.effect("keeps both changes when two callers patch the settings", () =>
    Effect.gen(function* () {
      const background = yield* RpcClient.make(BackgroundRpcs);
      yield* Effect.all(
        [
          background.PatchSettings({ enabled: false }),
          background.PatchSettings({ greeting: "Hi" }),
        ],
        { concurrency: "unbounded" },
      );
      assert.deepStrictEqual(fake.sync.items.get("settings"), { enabled: false, greeting: "Hi" });
    }).pipe(Effect.provide(layerTest)),
  );

  it.effect("lets a content script make only the listed calls", () =>
    Effect.gen(function* () {
      fake.state.senderUrl = webPage;
      const background = yield* RpcClient.make(BackgroundRpcs);
      assert.strictEqual(yield* background.RecordVisit(), 1);
      const error = yield* Effect.flip(background.ResetVisits());
      assert.strictEqual(error._tag, "RpcClientError");
      assert.strictEqual(fake.local.items.get("visits"), 1);
    }).pipe(Effect.provide(layerTest)),
  );

  it.effect.each([
    ["a second request", [rawRequest("RecordVisit"), rawRequest("RecordVisit")]],
    ["a malformed request", ['{ "_tag": "Request", "id": "7" }']],
    ["another message", ['{ "_tag": "Eof" }']],
  ] as const)("closes a port that sends %s and goes on serving", ([, messages]) =>
    Effect.gen(function* () {
      yield* sendRaw(...messages);
      const background = yield* RpcClient.make(BackgroundRpcs);
      yield* background.ResetVisits();
      assert.strictEqual(yield* background.GetVisits(), 0);
    }).pipe(Effect.provide(layerTest)),
  );

  it.effect("ignores ports with another name", () =>
    Effect.gen(function* () {
      const port = fake.connect(undefined, { name: "other" });
      port.postMessage(JSON.parse(rawRequest("RecordVisit")));
      const background = yield* RpcClient.make(BackgroundRpcs);
      assert.strictEqual(yield* background.RecordVisit(), 1);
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

  it.effect("fails only the call whose handler dies", () =>
    Effect.gen(function* () {
      const started = yield* Deferred.make<void>();
      const release = yield* Deferred.make<number>();

      const count = Effect.andThen(Deferred.succeed(started, undefined), Deferred.await(release));
      yield* Effect.gen(function* () {
        const background = yield* RpcClient.make(BackgroundRpcs);
        const pending = yield* Effect.forkChild(background.GetVisits());
        yield* Deferred.await(started);
        const exit = yield* Effect.exit(background.RecordVisit());
        assert.strictEqual(exit._tag, "Failure");
        yield* Deferred.succeed(release, 3);
        assert.strictEqual(yield* Fiber.join(pending), 3);
      }).pipe(Effect.provide(layerWith(makeVisits({ count, record: Effect.die("boom") }))));
    }),
  );

  const stuckVisits = Effect.fnUntraced(function* () {
    const started = yield* Deferred.make<void>();
    const interrupted = yield* Deferred.make<void>();

    const count = Deferred.succeed(started, undefined).pipe(
      Effect.andThen(Effect.never),
      Effect.onInterrupt(() => Deferred.succeed(interrupted, undefined)),
    );

    return { started, interrupted, layer: layerWith(makeVisits({ count })) };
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

  it.effect("interrupts the handler when its port breaks the protocol", () =>
    Effect.gen(function* () {
      const { interrupted, layer } = yield* stuckVisits();
      const getVisits = rawRequest("GetVisits");
      yield* Effect.andThen(sendRaw(getVisits, getVisits), Deferred.await(interrupted)).pipe(
        Effect.provide(layer),
      );
    }),
  );
});
