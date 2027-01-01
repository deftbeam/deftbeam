// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it } from "vitest";

import core from "@/i18n/messages/en/core.json";

import { TextField } from "../text-field";

afterEach(cleanup);

it("keeps password managers off a field about someone else, never off one's own", () => {
  render(
    <NextIntlClientProvider locale="en" messages={core}>
      <TextField name="invitee" label="Colleague" type="email" autoComplete="off" />
      <TextField name="email" label="Your email" type="email" autoComplete="email" />
    </NextIntlClientProvider>,
  );
  expect(screen.getByLabelText("Colleague").getAttribute("data-bwignore")).toBe("true");
  expect(screen.getByLabelText("Your email").hasAttribute("data-bwignore")).toBe(false);
});
