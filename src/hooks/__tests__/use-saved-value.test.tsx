// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";

import { useSavedValue } from "../use-saved-value";

const typed = (value: string) => ({ target: { value } }) as React.ChangeEvent<HTMLInputElement>;
const start = (saved: string) =>
  renderHook(({ name }) => useSavedValue(name), { initialProps: { name: saved } });

it("counts a change until it's saved, whatever the spaces around it", () => {
  const { result } = start("Acme");
  expect(result.current.changed).toBe(false);
  act(() => result.current.onChange(typed(" Acme ")));
  expect(result.current.changed).toBe(false);
  act(() => result.current.onChange(typed("Acme Labs")));
  expect(result.current.changed).toBe(true);
  act(() => result.current.markSaved("Acme Labs"));
  expect(result.current.changed).toBe(false);
});

it("shows a value changed elsewhere, unless another is being typed", () => {
  const { result, rerender } = start("Acme");
  rerender({ name: "Globex" });
  expect(result.current).toMatchObject({ value: "Globex", changed: false });
  act(() => result.current.onChange(typed("Initech")));
  rerender({ name: "Umbrella" });
  expect(result.current).toMatchObject({ value: "Initech", changed: true });
});

it("ignores an earlier save's refresh that arrives after a newer save", () => {
  const { result, rerender } = start("A");
  act(() => result.current.onChange(typed("B")));
  act(() => result.current.markSaved("B"));
  act(() => result.current.onChange(typed("C")));
  act(() => result.current.markSaved("C"));
  rerender({ name: "B" });
  expect(result.current).toMatchObject({ value: "C", changed: false });
  rerender({ name: "C" });
  expect(result.current).toMatchObject({ value: "C", changed: false });
  rerender({ name: "D" });
  expect(result.current).toMatchObject({ value: "D", changed: false });
});
