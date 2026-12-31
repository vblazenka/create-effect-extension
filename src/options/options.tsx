import { useAtom, useAtomValue } from "@effect/atom-react";
import { Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { useState } from "react";

import { Greeting, type Settings } from "@/shared/settings";
import { patchSettingsAtom, settingsAtom } from "@/ui/atoms";

const decodeGreeting = Schema.decodeUnknownOption(Greeting);

const GreetingForm = ({ settings }: { readonly settings: Settings }) => {
  const [draft, setDraft] = useState(settings.greeting);
  const [saved, patchSettings] = useAtom(patchSettingsAtom);
  const greeting = decodeGreeting(draft);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();

        if (Option.isSome(greeting)) patchSettings({ greeting: greeting.value });
      }}
    >
      <label>
        Greeting
        <input type="text" value={draft} onChange={(event) => setDraft(event.target.value)} />
      </label>
      {Option.isNone(greeting) && <p className="error">Enter between 1 and 80 characters.</p>}
      <button type="submit" disabled={Option.isNone(greeting) || saved.waiting}>
        Save
      </button>
      {AsyncResult.isSuccess(saved) && <output>Saved.</output>}
      {AsyncResult.isFailure(saved) && <p className="error">Could not save the settings.</p>}
    </form>
  );
};

export const Options = () => (
  <main className="options">
    <h1>Options</h1>
    {AsyncResult.builder(useAtomValue(settingsAtom))
      .onInitial(() => <p>Loading…</p>)
      .onSuccess((settings) => <GreetingForm settings={settings} />)
      .onFailure(() => <p className="error">Could not load the settings.</p>)
      .render()}
  </main>
);
