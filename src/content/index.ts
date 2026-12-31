import { Effect, Layer, Stream } from "effect";
import { RpcClient } from "effect/rpc";

import { makeBanner } from "@/content/banner";
import { layerProtocolPort } from "@/shared/rpc/client";
import { BackgroundRpcs } from "@/shared/rpc/contract";
import { runLayer } from "@/shared/run-layer";
import { SettingsStore } from "@/shared/settings";

const layerContent = Layer.effectDiscard(
  Effect.gen(function* () {
    const settings = yield* SettingsStore;
    const background = yield* RpcClient.make(BackgroundRpcs);
    const banner = yield* makeBanner;

    yield* background.RecordVisit().pipe(
      Effect.catch((error) => Effect.logWarning("Could not record the visit", error)),
      Effect.forkScoped,
    );

    yield* Stream.runForEach(settings.changes, ({ enabled, greeting }) =>
      enabled ? banner.show(greeting) : banner.hide,
    );
  }),
).pipe(Layer.provide([SettingsStore.layer, layerProtocolPort]));

/**
 * Extension.js calls this when the script is injected, and calls the returned
 * function before a hot reload. It has to stay synchronous.
 */
export default function main() {
  return runLayer(layerContent);
}
