import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { MESSAGE_AREAS, mergeMessages, type Messages } from "../messages";

// Messages that send people somewhere ("cancel it in Settings > Organization") name the page by
// the label they see, where they see it. Pages in the app's sidebar (Members, Billing, ...) aren't
// under Settings, and a page named two ways in one language sends people looking for a menu that
// isn't there.

function flatten(messages: Messages, prefix = ""): Map<string, string> {
  const entries = new Map<string, string>();
  for (const [key, value] of Object.entries(messages)) {
    const name = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") entries.set(name, value);
    else for (const [nested, text] of flatten(value, name)) entries.set(nested, text);
  }
  return entries;
}

function read(locale: string) {
  return flatten(
    mergeMessages(
      MESSAGE_AREAS.map(
        (area) =>
          JSON.parse(
            readFileSync(
              path.join(import.meta.dirname, "../messages", locale, `${area}.json`),
              "utf8",
            ),
          ) as Messages,
      ),
    ),
  );
}

const en = read("en");
const zh = read("zh");

/** "Settings > Organization" -> "Organization"; "设置 > 组织" -> "组织". */
const SETTINGS_EN = /Settings > ([A-Z][\w-]*(?: [A-Z][\w-]*)*)/g;
const SETTINGS_ZH = /设置\s*>\s*([^\s”"，。,.、]+)/g;

const named = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((m) => m[1]!);

describe("messages that name a settings page", () => {
  const mentions = [...en].filter(([, text]) => named(text, SETTINGS_EN).length > 0);

  it("are found", () => {
    expect(mentions.length).toBeGreaterThan(0);
  });

  it("never send people to Settings for a page that is in the sidebar", () => {
    const sidebar = new Set(
      [...en]
        .filter(([key]) => key.startsWith("shell.nav.") && key !== "shell.nav.settings")
        .map(([, label]) => label),
    );
    const wrong = mentions.flatMap(([key, text]) =>
      named(text, SETTINGS_EN)
        .filter((page) => sidebar.has(page))
        .map((page) => `${key}: Settings > ${page}`),
    );
    expect(wrong).toEqual([]);
  });

  it("name the same page in Chinese, the same way every time", () => {
    const chinese = new Map<string, Set<string>>();
    for (const [key, text] of mentions) {
      const pages = named(text, SETTINGS_EN);
      const translated = named(zh.get(key) ?? "", SETTINGS_ZH);
      expect(translated.length, `${key} in zh`).toBe(pages.length);
      pages.forEach((page, index) => {
        const names = chinese.get(page) ?? new Set();
        names.add(translated[index]!);
        chinese.set(page, names);
      });
    }
    for (const [page, names] of chinese) expect([...names], page).toHaveLength(1);
    for (const [key, text] of zh) {
      if (named(text, SETTINGS_ZH).length === 0) continue;
      expect(named(en.get(key) ?? "", SETTINGS_EN).length, `${key} in en`).toBe(
        named(text, SETTINGS_ZH).length,
      );
    }
  });
});
