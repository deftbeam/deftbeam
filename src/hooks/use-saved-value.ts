import { useState } from "react";

/**
 * For a form that edits one saved text value in place (a name): whether the field differs from
 * what's saved, so Save stays off until it does and turns off again once saved. That quietly
 * confirms the save next to the button, and stops a save of an unchanged value. Spaces at either
 * end don't count, as the schemas trim them.
 *
 * `saved` is the value from the server; call `markSaved()` with what was saved, so the button
 * turns off at once instead of when the page's data comes back.
 */
export function useSavedValue(saved: string) {
  const [value, setValue] = useState(saved);
  const [baseline, setBaseline] = useState(saved);
  // A new value from the server (after a refresh, or a change made elsewhere) is the new baseline.
  const [serverValue, setServerValue] = useState(saved);
  if (saved !== serverValue) {
    setServerValue(saved);
    setBaseline(saved);
  }

  return {
    changed: value.trim() !== baseline.trim(),
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setValue(event.target.value),
    markSaved: (next: string) => setBaseline(next),
  };
}
