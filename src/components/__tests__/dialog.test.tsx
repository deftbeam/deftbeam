// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { useActionState, useState } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";

import core from "@/i18n/messages/en/core.json";

import { SubmitButton } from "../submit-button";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "../ui/dialog";

afterEach(cleanup);

const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const click = (name: string) => act(async () => void fireEvent.click(button(name)));

let answer!: (error: string) => void;
let send!: () => Promise<string>;
beforeEach(() => {
  send = () => new Promise((resolve) => (answer = resolve));
});

/** Sent to a Server Action, like the project form. */
function ActionForm() {
  const [error, action] = useActionState(() => send(), "");
  return (
    <form action={action}>
      {error}
      <SubmitButton>Save</SubmitButton>
      <DialogClose>Cancel</DialogClose>
    </form>
  );
}

/** Sent from the browser, like the invitation form. */
function BrowserForm() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(await send());
        setPending(false);
      }}
    >
      {error}
      <SubmitButton pending={pending}>Save</SubmitButton>
      <DialogClose>Cancel</DialogClose>
    </form>
  );
}

it.each([
  ["a Server Action", ActionForm],
  ["the browser", BrowserForm],
])("stays open while its form is sent to %s, then closes as usual", async (_case, Form) => {
  render(
    <NextIntlClientProvider locale="en" messages={core}>
      <Dialog>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent>
          <DialogTitle>Edit</DialogTitle>
          <Form />
        </DialogContent>
      </Dialog>
    </NextIntlClientProvider>,
  );
  await click("Open");
  await click("Save");
  expect(button("Cancel").disabled).toBe(true);
  expect(button("Close").disabled).toBe(true);
  await act(async () => void fireEvent.keyDown(document.body, { key: "Escape" }));
  expect(screen.getByRole("dialog")).toBeTruthy();

  await act(async () => answer("Someone else changed it."));
  expect(screen.getByText("Someone else changed it.")).toBeTruthy();
  expect(button("Close").disabled).toBe(false);
  await act(async () => void fireEvent.keyDown(document.body, { key: "Escape" }));
  expect(screen.queryByRole("dialog")).toBeNull();
});
