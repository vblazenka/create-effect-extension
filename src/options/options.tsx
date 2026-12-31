import { useAtom, useAtomValue } from "@effect/atom-react";
import { Exit, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { useState } from "react";

import { Greeting, type Settings } from "@/shared/settings";
import { Alert } from "@/ui/alert";
import { patchSettingsAtom, settingsAtom } from "@/ui/atoms";
import { SettingsUnavailable } from "@/ui/settings-unavailable";

const decodeGreeting = Schema.decodeUnknownOption(Greeting);

const GreetingForm = ({ settings }: { readonly settings: Settings }) => {
  // `undefined` until the user types, so the field follows changes made elsewhere.
  const [draft, setDraft] = useState<string>();
  const [saved, patchSettings] = useAtom(patchSettingsAtom, { mode: "promiseExit" });
  const text = draft ?? settings.greeting;
  const greeting = decodeGreeting(text);
  const invalid = Option.isNone(greeting);

  const save = async (value: string) => {
    const exit = await patchSettings({ payload: { greeting: value } });

    // Keep what the user typed while the save was running.
    if (Exit.isSuccess(exit)) setDraft((current) => (current === draft ? undefined : current));
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();

        if (Option.isSome(greeting)) void save(greeting.value);
      }}
    >
      <label>
        Greeting
        <input
          type="text"
          value={text}
          onChange={(event) => setDraft(event.target.value)}
          aria-invalid={invalid}
          aria-describedby={invalid ? "greeting-error" : undefined}
        />
      </label>
      {invalid && <Alert id="greeting-error">Enter between 1 and 80 characters.</Alert>}
      <button type="submit" disabled={invalid || saved.waiting}>
        Save
      </button>
      {AsyncResult.isSuccess(saved) && draft === undefined && <output>Saved.</output>}
      {AsyncResult.isFailure(saved) && <Alert>Could not save the settings.</Alert>}
    </form>
  );
};

export const Options = () => (
  <main className="options">
    <h1>Options</h1>
    {AsyncResult.builder(useAtomValue(settingsAtom))
      .onInitial(() => <p>Loading…</p>)
      .onSuccess((settings) => <GreetingForm settings={settings} />)
      .onFailure(() => <SettingsUnavailable />)
      .render()}
  </main>
);
