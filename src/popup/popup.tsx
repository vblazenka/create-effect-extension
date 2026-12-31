import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";

import { patchSettingsAtom, resetVisitsAtom, settingsAtom, visitsAtom } from "@/ui/atoms";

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
              onChange={(event) => patchSettings({ enabled: event.target.checked })}
            />
          </label>
        ))
        .onFailure(() => <p className="error">Could not load the settings.</p>)
        .render()}
      {AsyncResult.isFailure(saved) && <p className="error">Could not save the settings.</p>}
    </>
  );
};

const VisitCount = () => {
  const visits = useAtomValue(visitsAtom);
  const resetVisits = useAtomSet(resetVisitsAtom);

  return AsyncResult.builder(visits)
    .onInitial(() => <p>Loading…</p>)
    .onSuccess((count) => (
      <div className="row">
        <span>Pages visited: {count}</span>
        <button
          type="button"
          onClick={() => resetVisits({ payload: undefined, reactivityKeys: ["visits"] })}
        >
          Reset
        </button>
      </div>
    ))
    .onErrorTag("StorageError", () => <p className="error">Could not read the visit count.</p>)
    .onErrorTag("RpcClientError", () => <p className="error">Could not reach the background.</p>)
    .onFailure(() => <p className="error">Something went wrong.</p>)
    .render();
};

export const Popup = () => (
  <main className="popup">
    <h1>Chrome Extension Boilerplate</h1>
    <EnabledToggle />
    <VisitCount />
    <button type="button" onClick={() => void chrome.runtime.openOptionsPage()}>
      Options
    </button>
  </main>
);
