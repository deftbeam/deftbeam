import { describe, expect, it } from "vitest";

import { localeFromHeaders, supportedLocale } from "../locale";

describe("localeFromHeaders", () => {
  it("prefers the language cookie", () => {
    const headers = new Headers({ cookie: "a=1; NEXT_LOCALE=zh", "accept-language": "en-US" });
    expect(localeFromHeaders(headers)).toBe("zh");
  });

  it("falls back to the browser's languages, by preference", () => {
    expect(localeFromHeaders(new Headers({ "accept-language": "zh-CN,zh;q=0.9,en;q=0.8" }))).toBe(
      "zh",
    );
    expect(localeFromHeaders(new Headers({ "accept-language": "fr-FR,en;q=0.5,zh;q=0.4" }))).toBe(
      "en",
    );
    expect(localeFromHeaders(new Headers({ "accept-language": "en;q=0.2,zh-TW;q=0.9" }))).toBe(
      "zh",
    );
  });

  it("ignores unsupported values and uses the default", () => {
    expect(localeFromHeaders(new Headers({ cookie: "NEXT_LOCALE=xx" }))).toBe("en");
    expect(localeFromHeaders(new Headers({ "accept-language": "fr, de" }))).toBe("en");
    expect(localeFromHeaders(null)).toBe("en");
  });
});

describe("supportedLocale", () => {
  it("keeps supported languages and replaces anything else", () => {
    expect(supportedLocale("zh")).toBe("zh");
    expect(supportedLocale("fr")).toBe("en");
    expect(supportedLocale(null)).toBe("en");
  });
});
