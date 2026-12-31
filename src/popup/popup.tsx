import { useAtom, useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";

import { Alert } from "@/ui/alert";
import { patchSettingsAtom, resetVisitsAtom, settingsAtom, visitsAtom } from "@/ui/atoms";
import { SettingsUnavailable } from "@/ui/settings-unavailable";

const EnabledToggle = () => {
  const settings = useAtomValue(settingsAtom);
  const [saved, patchSettings] = useAtom(patchSettingsAtom);

  return (
    <>
      {AsyncResult.builder(settings)
        .onInitial(() => <p>Loading…</p>)
        .onSuccess(({ enabled }) => (
          <label>
            Show the banner
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => patchSettings({ payload: { enabled: event.target.checked } })}
            />
          </label>
        ))
        .onFailure(() => <SettingsUnavailable />)
        .render()}
      {AsyncResult.isFailure(saved) && <Alert>Could not save the settings.</Alert>}
    </>
  );
};

const VisitCount = () => {
  const visits = useAtomValue(visitsAtom);
  const [reset, resetVisits] = useAtom(resetVisitsAtom);

  return (
    <>
      <div className="row">
        {AsyncResult.builder(visits)
          .onInitial(() => <p>Loading…</p>)
          .onSuccess((count) => <span>Pages visited: {count}</span>)
          .onErrorTag("StorageError", () => <Alert>Could not read the visit count.</Alert>)
          .onErrorTag("RpcClientError", () => <Alert>Could not reach the background.</Alert>)
          .onFailure(() => <Alert>Something went wrong.</Alert>)
          .render()}
        <button
          type="button"
          disabled={reset.waiting}
          onClick={() => resetVisits({ payload: undefined, reactivityKeys: ["visits"] })}
        >
          Reset
        </button>
      </div>
      {AsyncResult.isFailure(reset) && <Alert>Could not reset the visit count.</Alert>}
    </>
  );
};

export const Popup = () => (
  <main className="popup">
    <h1>{chrome.runtime.getManifest()["name"]}</h1>
    <EnabledToggle />
    <VisitCount />
    <button type="button" onClick={() => void chrome.runtime.openOptionsPage()}>
      Options
    </button>
  </main>
);
