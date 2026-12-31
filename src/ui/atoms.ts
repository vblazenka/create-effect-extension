import { Effect, Stream } from "effect";
import { Atom, AtomRpc } from "effect/reactivity";

import { layerProtocolPort } from "@/shared/rpc/client";
import { BackgroundRpcs } from "@/shared/rpc/contract";
import { type Settings, SettingsStore } from "@/shared/settings";

const settingsRuntime = Atom.runtime(SettingsStore.layer);

/** Current settings. Updates when any extension context changes them. */
export const settingsAtom = settingsRuntime.atom(
  Stream.unwrap(SettingsStore.use((store) => Effect.succeed(store.changes))),
);

export const patchSettingsAtom = settingsRuntime.fn((patch: Partial<Settings>) =>
  SettingsStore.use((store) => store.patch(patch)),
);

class Background extends AtomRpc.Service<Background>()("extension/ui/Background", {
  group: BackgroundRpcs,
  protocol: layerProtocolPort,
}) {}

export const visitsAtom = Background.query("GetVisits", undefined, { reactivityKeys: ["visits"] });

/** Pass `reactivityKeys: ["visits"]` to refresh `visitsAtom` afterwards. */
export const resetVisitsAtom = Background.mutation("ResetVisits");
