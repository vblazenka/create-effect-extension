import { Effect } from "effect";

import { Visits } from "@/background/visits";
import { BackgroundRpcs } from "@/shared/rpc/contract";
import { SettingsStore } from "@/shared/settings";

/** One handler per call in `BackgroundRpcs`. A missing or mistyped one is a type error. */
export const layerHandlers = BackgroundRpcs.toLayer(
  Effect.gen(function* () {
    const visits = yield* Visits;
    const settings = yield* SettingsStore;

    return BackgroundRpcs.of({
      RecordVisit: () => visits.record,
      GetVisits: () => visits.count,
      ResetVisits: () => visits.reset,
      PatchSettings: (patch) => Effect.asVoid(settings.patch(patch)),
      ResetSettings: () => settings.reset,
    });
  }),
);
