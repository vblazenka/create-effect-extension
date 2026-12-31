import { Effect, Layer } from "effect";

import { layerHandlers } from "@/background/handlers";
import { Visits } from "@/background/visits";
import { layerRpcServer, listenForRpcPorts } from "@/shared/rpc/server";
import { runLayer } from "@/shared/run-layer";
import { SettingsStore } from "@/shared/settings";

// Add every chrome event listener here, before any Effect runs. See `listenForRpcPorts`.
const ports = listenForRpcPorts();

/**
 * Content scripts can read and write `storage.local` by default, which would let
 * them go around `contentScriptRpcs`. If closing it fails, no call is served.
 *
 * Firefox has no `setAccessLevel`, so there `storage.local` stays open to them.
 */
const layerPrivateStorage = Layer.effectDiscard(
  Effect.promise(async () =>
    chrome.storage.local.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" }),
  ),
);

const layerBackground = layerRpcServer(ports).pipe(
  Layer.provide(layerHandlers),
  Layer.provide([Visits.layer, SettingsStore.layer]),
  Layer.provide(layerPrivateStorage),
);

runLayer(layerBackground, { onExit: ports.close });
