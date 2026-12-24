// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";

import core from "@/i18n/messages/en/core.json";

import { ConfirmAction } from "../confirm-action";

afterEach(cleanup);

const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });

async function openAndConfirm(onConfirm: () => Promise<string | null>) {
  render(
    <NextIntlClientProvider locale="en" messages={core}>
      <ConfirmAction
        triggerLabel="Delete project"
        title="Delete Apollo?"
        description="It can't be undone."
        confirmLabel="Yes, delete"
        onConfirm={onConfirm}
      />
    </NextIntlClientProvider>,
  );
  await act(async () => void fireEvent.click(button("Delete project")));
  await act(async () => void fireEvent.click(button("Yes, delete")));
}

it.each([
  ["no answer from the server", new TypeError("Failed to fetch"), core.authErrors.NO_CONNECTION],
  ["an error on the server", new Error("digest"), core.authErrors.UNKNOWN_ERROR],
])("after %s, says so and can be tried again", async (_case, thrown, message) => {
  const onConfirm = vi.fn(async () => null).mockRejectedValueOnce(thrown);
  await openAndConfirm(onConfirm);
  expect(screen.getByText(message)).toBeTruthy();
  expect(button("Yes, delete").disabled).toBe(false);

  await act(async () => void fireEvent.click(button("Yes, delete")));
  expect(onConfirm).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(message)).toBeNull();
});

it("stays open until the answer is in, so a refusal is seen where it was asked for", async () => {
  let answer!: (error: string | null) => void;
  await openAndConfirm(() => new Promise((resolve) => (answer = resolve)));
  expect(button("Cancel").disabled).toBe(true);
  await act(async () => void fireEvent.keyDown(document.body, { key: "Escape" }));
  expect(screen.getByText("Delete Apollo?")).toBeTruthy();

  await act(async () => answer("Someone still uses it."));
  expect(screen.getByText("Someone still uses it.")).toBeTruthy();
  await act(async () => void fireEvent.click(button("Cancel")));
  expect(screen.queryByText("Delete Apollo?")).toBeNull();
});
