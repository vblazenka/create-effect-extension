import { Effect, Result, Stream } from "effect";
import { AsyncResult, Atom, AtomRpc } from "effect/reactivity";

import { layerProtocolPort } from "@/shared/rpc/client";
import { BackgroundRpcs } from "@/shared/rpc/contract";
import { SettingsStore } from "@/shared/settings";

const settingsChangesAtom = Atom.runtime(SettingsStore.layer).atom(
  Stream.unwrap(SettingsStore.use((store) => Effect.succeed(store.changes))),
);

/** Current settings. Updates when any extension context changes them, also after a failure. */
export const settingsAtom = Atom.map(
  settingsChangesAtom,
  AsyncResult.flatMap(
    Result.match({
      onSuccess: (settings) => AsyncResult.success(settings),
      onFailure: (error) => AsyncResult.fail(error),
    }),
  ),
);

class Background extends AtomRpc.Service<Background>()("extension/ui/Background", {
  group: BackgroundRpcs,
  protocol: layerProtocolPort,
}) {}

export const patchSettingsAtom = Background.mutation("PatchSettings");

export const resetSettingsAtom = Background.mutation("ResetSettings");

export const visitsAtom = Background.query("GetVisits", undefined, { reactivityKeys: ["visits"] });

/** Pass `reactivityKeys: ["visits"]` to refresh `visitsAtom` afterwards. */
export const resetVisitsAtom = Background.mutation("ResetVisits");
