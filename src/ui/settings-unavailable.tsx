import { useAtom } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";

import { Alert } from "@/ui/alert";
import { resetSettingsAtom } from "@/ui/atoms";

/** Shown when the stored settings cannot be read, with a way to repair them. */
export const SettingsUnavailable = () => {
  const [reset, resetSettings] = useAtom(resetSettingsAtom);

  return (
    <>
      <Alert>Could not load the settings.</Alert>
      <button
        type="button"
        disabled={reset.waiting}
        onClick={() => resetSettings({ payload: undefined })}
      >
        Reset settings
      </button>
      {AsyncResult.isFailure(reset) && <Alert>Could not reset the settings.</Alert>}
    </>
  );
};
