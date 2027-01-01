// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";

import core from "@/i18n/messages/en/core.json";

import { useAuthErrorText, useSignInFailureText } from "../error-text";

const wrapper = ({ children }: { children: ReactNode }) => (
  <NextIntlClientProvider locale="en" messages={core}>
    {children}
  </NextIntlClientProvider>
);

describe("useAuthErrorText", () => {
  const { result } = renderHook(() => useAuthErrorText(), { wrapper });

  it.each([
    ["a known code", { code: "INVALID_PASSWORD" }, core.authErrors.INVALID_PASSWORD],
    ["the rate limit", { status: 429 }, core.authErrors.TOO_MANY_REQUESTS],
    ["the app's own translated error", { message: "Already translated" }, "Already translated"],
    [
      "a code without a translation",
      { code: "FAILED_TO_CREATE_USER", message: "Failed to create user" },
      "Fallback",
    ],
    ["nothing to go by", {}, "Fallback"],
  ])("explains %s", (_, error, expected) => {
    expect(result.current(error, "Fallback")).toBe(expected);
  });
});

describe("useSignInFailureText", () => {
  const { result } = renderHook(() => useSignInFailureText(), { wrapper });

  it("never shows what the address says", () => {
    expect(result.current("INVALID_TOKEN")).toBe(core.auth.signIn.linkExpired);
    expect(result.current("TOKEN_EXPIRED")).toBe(core.auth.signIn.linkExpired);
    expect(result.current("account_not_linked")).toBe(core.auth.signIn.accountNotLinked);
    expect(result.current("<b>Call us at 555</b>")).toBe(core.auth.signIn.notFinished);
  });
});
