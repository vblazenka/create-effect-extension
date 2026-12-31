import { Effect, Layer, Result, Schedule, Stream } from "effect";
import { RpcClient } from "effect/rpc";

import { makeBanner } from "@/content/banner";
import { layerProtocolPort } from "@/shared/rpc/client";
import { BackgroundRpcs } from "@/shared/rpc/contract";
import { runLayer } from "@/shared/run-layer";
import { SettingsStore } from "@/shared/settings";

/**
 * Finishes once the extension was updated, reloaded, disabled or removed. Browsers
 * leave the old script running in open pages, cut off from the extension.
 *
 * It asks on a timer, because a port to the background would start the background
 * again each time the browser stops it.
 */
const extensionGone = Effect.sync(() => chrome.runtime?.id === undefined).pipe(
  Effect.repeat({ until: (gone) => gone, schedule: Schedule.spaced("5 seconds") }),
);

const content = Effect.gen(function* () {
  const settings = yield* SettingsStore;
  const background = yield* RpcClient.make(BackgroundRpcs);
  const banner = yield* makeBanner;

  yield* background.RecordVisit().pipe(
    Effect.catchCause((cause) => Effect.logWarning("Could not record the visit", cause)),
    Effect.forkScoped,
  );

  yield* Stream.runForEach(
    settings.changes,
    Result.match({
      onSuccess: ({ enabled, greeting }) => (enabled ? banner.show(greeting) : banner.hide),
      onFailure: (error) =>
        Effect.andThen(Effect.logWarning("Could not read the settings", error), banner.hide),
    }),
  );
});

const layerContent = Layer.effectDiscard(
  content.pipe(Effect.raceFirst(extensionGone), Effect.scoped),
).pipe(Layer.provide([SettingsStore.layer, layerProtocolPort]));

/**
 * Extension.js calls this when the script is injected, and calls the returned
 * function before a hot reload. It has to stay synchronous.
 */
export default function main() {
  return runLayer(layerContent);
}
