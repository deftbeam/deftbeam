import { useState } from "react";

/**
 * For a form that edits one saved text value in place (a name): the field's value, and whether it
 * differs from what's saved, so Save stays off until it does and turns off again once saved. That
 * quietly confirms the save next to the button, and stops a save of an unchanged value. Spaces at
 * either end don't count, as the schemas trim them.
 *
 * `saved` is the value from the server; call `markSaved()` with what was saved, so the button
 * turns off at once instead of when the page's data comes back.
 */
export function useSavedValue(saved: string) {
  const [value, setValue] = useState(saved);
  const [baseline, setBaseline] = useState(saved);
  const [serverValue, setServerValue] = useState(saved);
  const changed = value.trim() !== baseline.trim();

  // A new value from the server (a change made elsewhere) is the new baseline, and shows unless
  // the person is typing another. Not when `markSaved()` is ahead of the server: that's an
  // earlier save's refresh arriving late.
  if (saved !== serverValue) {
    setServerValue(saved);
    if (baseline === serverValue) {
      setBaseline(saved);
      if (!changed) setValue(saved);
    }
  }

  return {
    value,
    changed,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setValue(event.target.value),
    markSaved: (next: string) => setBaseline(next),
  };
}
