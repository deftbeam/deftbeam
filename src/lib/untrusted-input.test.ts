import { describe, expect, it } from "vitest";
import { z } from "zod";

import { DEFAULT_SIGNED_IN_PATH, safeCallbackUrl, signedInDestination } from "./auth/callback-url";
import { pageCount, pageFrom, pageWindow } from "./paging";
import { scrubPath } from "./monitoring/report";
import { buildHref, parseSearchParams, type SearchParams } from "./search-params";

// The helpers that read the address bar get whatever someone typed, pasted or crafted. Generated
// inputs, built from the pieces that have broken URL handling elsewhere (slashes both ways,
// control characters, encodings, schemes), check what each must hold for every input, not only
// for the examples their own tests chose. Seeded, so a failure names an input that replays.

/** A seeded random generator (mulberry32). */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const PIECES = [
  "/",
  "//",
  "\\",
  "/\\",
  "\t",
  "\n",
  "\r",
  " ",
  "\u0000",
  "　",
  ":",
  "@",
  "?",
  "#",
  "&",
  "=",
  "%",
  "%2F",
  "%5C",
  "%09",
  "%00",
  ".",
  "..",
  "-",
  "+",
  "0",
  "1",
  "9",
  "1e3",
  "0x10",
  "Infinity",
  "NaN",
  "evil.example",
  "localhost",
  "dashboard",
  "settings",
  "é",
  "设置",
  "http:",
  "https:",
  "javascript:",
  "data:",
  "mailto:",
];

function corpus(seed: number, size: number): string[] {
  const random = seeded(seed);
  const inputs: string[] = [];
  for (let i = 0; i < size; i++) {
    let value = "";
    for (let n = Math.floor(random() * 8); n > 0; n--) {
      value += PIECES[Math.floor(random() * PIECES.length)];
    }
    inputs.push(value);
  }
  return inputs;
}

/**
 * Every way of writing up to three separators before a host: the shapes ("//host", "/\t/host",
 * "/\\host", " /host") that browsers turn into another site, which random pieces rarely reach.
 */
function separatorShapes(): string[] {
  const separators = ["", "/", "\\", "\t", "\n", "\r", " ", "%2F", "%09", "%5C"];
  const shapes: string[] = [];
  for (const a of separators)
    for (const b of separators)
      for (const c of separators) {
        shapes.push(`${a}${b}${c}evil.example/path`, `/${a}${b}${c}evil.example`);
      }
  return shapes;
}

const INPUTS = [...separatorShapes(), ...corpus(7, 3_000)];
const SITES = ["https://app.example.com", "http://localhost:3000"];

describe("safeCallbackUrl", () => {
  it("returns the input only when it stays on this site, wherever the app is served", () => {
    for (const input of INPUTS) {
      // It runs in the proxy and the sign-in page: an input that throws is a 500 for anyone.
      let result = "";
      expect(() => (result = safeCallbackUrl(input)), JSON.stringify(input)).not.toThrow();
      if (result === DEFAULT_SIGNED_IN_PATH) continue;
      expect(result, JSON.stringify(input)).toBe(input);
      expect(result.startsWith("/"), JSON.stringify(input)).toBe(true);
      for (const site of SITES) {
        expect(new URL(result, site).origin, JSON.stringify(input)).toBe(site);
      }
    }
  });

  it("never leaves the site, whichever parameter carries the address", () => {
    for (const input of INPUTS) {
      for (const name of ["callbackUrl", "signedIn"]) {
        const params = new URLSearchParams({ [name]: input });
        const destination = signedInDestination(params);
        expect(destination, JSON.stringify(input)).not.toBeNull();
        expect(new URL(destination!, SITES[0]).origin, JSON.stringify(input)).toBe(SITES[0]);
      }
    }
  });
});

describe("pageFrom and pageWindow", () => {
  it("give a whole page from 1, and a window inside the list, for any input and size", () => {
    const random = seeded(11);
    for (const input of [...INPUTS, ...INPUTS.map((value) => [value, "2"])]) {
      const page = pageFrom(input);
      expect(Number.isInteger(page) && page >= 1 && page <= 1_000_000, String(input)).toBe(true);
      // 0 rows (a filter that matches nothing) included: the offset must never go negative.
      const total = Math.floor(random() * 120);
      const window = pageWindow(page, total);
      expect(window.offset, String(input)).toBeGreaterThanOrEqual(0);
      expect(window.page, String(input)).toBeLessThanOrEqual(pageCount(total));
      expect(window.offset, String(input)).toBeLessThanOrEqual(Math.max(0, total - 1));
    }
  });
});

describe("parseSearchParams", () => {
  const schema = z.object({
    q: z.string().trim().max(100).catch(""),
    status: z.enum(["all", "active", "archived"]).catch("all"),
    page: z.coerce.number().int().min(1).catch(1),
  });

  it("falls back instead of failing the page, whatever the link holds", () => {
    const random = seeded(13);
    for (const input of INPUTS) {
      const params: SearchParams = {
        q: random() < 0.5 ? input : [input, "x"],
        status: input,
        page: random() < 0.5 ? input : undefined,
        [input]: input,
      };
      const parsed = parseSearchParams(schema, params);
      expect(["all", "active", "archived"]).toContain(parsed.status);
      expect(Number.isInteger(parsed.page) && parsed.page >= 1).toBe(true);
      expect(parsed.q.length).toBeLessThanOrEqual(100);
    }
  });
});

describe("buildHref", () => {
  it("keeps every non-empty value exactly, so a link means what was asked", () => {
    const random = seeded(17);
    for (const input of INPUTS) {
      const other = INPUTS[Math.floor(random() * INPUTS.length)]!;
      const href = buildHref(
        "/projects",
        { q: input, status: other, page: 2, empty: "" },
        "results",
      );
      const url = new URL(href, SITES[0]);
      expect(url.origin, href).toBe(SITES[0]);
      expect(url.pathname, href).toBe("/projects");
      expect(url.searchParams.get("q"), href).toBe(input === "" ? null : input);
      expect(url.searchParams.get("status"), href).toBe(other === "" ? null : other);
      expect(url.searchParams.get("page"), href).toBe("2");
      expect(url.searchParams.has("empty"), href).toBe(false);
      expect(url.hash, href).toBe("#results");
    }
  });
});

describe("scrubPath", () => {
  // Error reports carry the path a browser sent (/api/errors): a path that throws loses the
  // report, and one that keeps a token sends a secret to the error service.
  it("never throws, and never keeps a secret's value, whatever the path", () => {
    for (const input of INPUTS) {
      // The generated part stays out of the query, where `?` or `&` would make the token a value.
      const path = `/${input.replace(/[?&]/g, "")}?token=SECRET-VALUE&page=2`;
      let scrubbed = "";
      expect(() => (scrubbed = scrubPath(path)), JSON.stringify(path)).not.toThrow();
      expect(scrubbed, JSON.stringify(path)).not.toContain("SECRET-VALUE");
    }
  });
});
