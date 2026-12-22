// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";

import { SubmitButton } from "@/components/submit-button";
import core from "@/i18n/messages/en/core.json";

import { useFormSubmit } from "../use-form-submit";

afterEach(cleanup);

const schema = z.object({ name: z.string().min(1, "nameRequired") });
type Send = Parameters<typeof useFormSubmit<typeof schema>>[1];

// The button's spinner reads its label from the messages.
const show = (form: React.ReactNode) =>
  render(
    <NextIntlClientProvider locale="en" messages={core}>
      {form}
    </NextIntlClientProvider>,
  );

function TestForm({ send, initial = "Ada" }: { send: Send; initial?: string }) {
  const { onSubmit, pending, fieldErrors, error } = useFormSubmit(schema, send);
  return (
    <form
      aria-label="form"
      onSubmit={(event) => void onSubmit(event).catch(() => {})}
      data-error={error}
      data-field-error={fieldErrors.name}
    >
      <input name="name" defaultValue={initial} />
      <SubmitButton pending={pending}>Save</SubmitButton>
    </form>
  );
}

const form = () => screen.getByRole("form");
const button = () => screen.getByRole<HTMLButtonElement>("button");
const type = (value: string) =>
  fireEvent.change(screen.getByRole("textbox"), { target: { value } });
const submit = () => act(async () => void fireEvent.submit(form()));

it("shows field errors without sending", async () => {
  const send = vi.fn<Send>();
  show(<TestForm send={send} initial="" />);
  await submit();
  expect(form().dataset.fieldError).toBe("nameRequired");
  expect(send).not.toHaveBeenCalled();
  expect(button().disabled).toBe(false);

  type("Ada");
  await submit();
  expect(form().dataset.fieldError).toBeUndefined();
  expect(send).toHaveBeenCalledOnce();
});

it("disables the button while sending, then shows why it failed and clears that on a retry", async () => {
  let answer: (error?: string) => void = () => {};
  const send = vi.fn<Send>(() => new Promise((resolve) => (answer = resolve)));
  show(<TestForm send={send} />);

  await submit();
  expect(send).toHaveBeenCalledWith({ name: "Ada" }, form());
  expect(button().disabled).toBe(true);
  expect(screen.queryByRole("status")).not.toBeNull();

  await act(async () => answer("No connection"));
  expect(form().dataset.error).toBe("No connection");
  expect(button().disabled).toBe(false);
  expect(screen.queryByRole("status")).toBeNull();

  await submit();
  expect(form().dataset.error).toBeUndefined();
  await act(async () => answer());
  expect(form().dataset.error).toBeUndefined();
  expect(button().disabled).toBe(false);
});

it("clears the last failure when the next try has a field error", async () => {
  show(<TestForm send={async () => "No connection"} />);
  await submit();
  expect(form().dataset.error).toBe("No connection");

  type("");
  await submit();
  expect(form().dataset.error).toBeUndefined();
  expect(form().dataset.fieldError).toBe("nameRequired");
});

it("leaves the button usable when sending throws", async () => {
  show(<TestForm send={() => Promise.reject(new Error("broken"))} />);
  await submit();
  expect(button().disabled).toBe(false);
});
