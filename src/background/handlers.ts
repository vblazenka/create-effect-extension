import { Effect } from "effect";

import { Visits } from "@/background/visits";
import { BackgroundRpcs } from "@/shared/rpc/contract";

/** One handler per call in `BackgroundRpcs`. A missing or mistyped one is a type error. */
export const layerHandlers = BackgroundRpcs.toLayer(
  Effect.gen(function* () {
    const visits = yield* Visits;

    return BackgroundRpcs.of({
      RecordVisit: () => visits.record,
      GetVisits: () => visits.count,
      ResetVisits: () => visits.reset,
    });
  }),
);
