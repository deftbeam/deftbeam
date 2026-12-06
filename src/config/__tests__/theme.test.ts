import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { PALETTES, RADII, theme, type PaletteId } from "../theme";

const root = path.resolve(import.meta.dirname, "../../..");
const globalsCss = readFileSync(path.join(root, "src/app/globals.css"), "utf8");
const palettesCss = readFileSync(path.join(root, "src/app/palettes.css"), "utf8");

type Rgb = [number, number, number];

function parseBlock(css: string, selector: string): Record<string, string> {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`).exec(css);
  if (!match) return {};
  const vars: Record<string, string> = {};
  for (const [, name, value] of match[1]!.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) {
    vars[name!] = value!.trim();
  }
  return vars;
}

function resolveVar(value: string, vars: Record<string, string>): string {
  const match = /^var\(--([\w-]+)\)$/.exec(value);
  return match ? resolveVar(vars[match[1]!] ?? "", vars) : value;
}

function oklchToSrgb(value: string): Rgb {
  const match = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/.exec(value);
  if (!match) throw new Error(`Expected oklch(...) color, got "${value}"`);
  const L = Number(match[1]);
  const C = Number(match[2]);
  const H = (Number(match[3]) * Math.PI) / 180;
  const a = C * Math.cos(H);
  const b = C * Math.sin(H);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linR = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const linG = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const linB = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  const enc = (c: number) => {
    const clamped = Math.min(1, Math.max(0, c));
    return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
  };
  return [enc(linR), enc(linG), enc(linB)];
}

function hexToSrgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function maxChannelDiff(a: Rgb, b: Rgb): number {
  return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])) * 255;
}

const baseLight = parseBlock(globalsCss, ":root");
const baseDark = { ...baseLight, ...parseBlock(globalsCss, ".dark") };

function tokensFor(id: PaletteId, mode: "light" | "dark"): Record<string, string> {
  const base = mode === "light" ? baseLight : baseDark;
  if (id === "ocean") return base;
  const selector =
    mode === "light" ? `html[data-palette="${id}"]` : `html.dark[data-palette="${id}"]`;
  const overrides = parseBlock(palettesCss, selector);
  return { ...base, ...overrides };
}

describe("theme configuration", () => {
  it("picks a defined palette and radius", () => {
    expect(theme.palette in PALETTES).toBe(true);
    expect(theme.radius in RADII).toBe(true);
  });

  it("defines every radius token in palettes.css", () => {
    for (const [id, value] of Object.entries(RADII)) {
      const vars = parseBlock(palettesCss, `html[data-radius="${id}"]`);
      expect(vars.radius, `html[data-radius="${id}"]`).toBe(value);
    }
  });

  for (const id of Object.keys(PALETTES) as PaletteId[]) {
    describe(`palette "${id}"`, () => {
      it("has both light and dark CSS overrides when not the base ocean palette", () => {
        if (id === "ocean") return;
        expect(
          Object.keys(parseBlock(palettesCss, `html[data-palette="${id}"]`)).length,
        ).toBeGreaterThan(0);
        expect(
          Object.keys(parseBlock(palettesCss, `html.dark[data-palette="${id}"]`)).length,
        ).toBeGreaterThan(0);
      });

      it("matches the light CSS tokens with the hex values in theme.ts", () => {
        const light = tokensFor(id, "light");
        const primary = oklchToSrgb(resolveVar(light.primary!, light));
        const cta = oklchToSrgb(resolveVar(light.cta!, light));
        // Allow small rounding tolerance from OKLCH 3-decimal serialization.
        expect(maxChannelDiff(primary, hexToSrgb(PALETTES[id].brand))).toBeLessThan(3);
        expect(maxChannelDiff(cta, hexToSrgb(PALETTES[id].cta))).toBeLessThan(3);
      });

      it("meets WCAG AA contrast in light and dark mode", () => {
        const light = tokensFor(id, "light");
        const dark = tokensFor(id, "dark");
        const color = (vars: Record<string, string>, name: string) =>
          oklchToSrgb(resolveVar(vars[name]!, vars));

        // Light mode pairs: body/link tokens stay >= 4.5:1; bold filled CTA buttons >= 3.0:1
        // (WCAG 1.4.11 UI components / large bold controls) so vivid emerald/orange CTAs stay crisp.
        expect(
          contrastRatio(color(light, "primary"), color(light, "background")),
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(color(light, "primary"), color(light, "muted")),
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(color(light, "primary-foreground"), color(light, "primary")),
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(color(light, "cta-foreground"), color(light, "cta")),
        ).toBeGreaterThanOrEqual(3.0);
        expect(
          contrastRatio(color(light, "accent-foreground"), color(light, "accent")),
        ).toBeGreaterThanOrEqual(4.5);

        // Dark mode pairs
        expect(
          contrastRatio(color(dark, "primary"), color(dark, "background")),
        ).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(color(dark, "primary"), color(dark, "card"))).toBeGreaterThanOrEqual(
          4.5,
        );
        expect(
          contrastRatio(color(dark, "primary-foreground"), color(dark, "primary")),
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(color(dark, "cta-foreground"), color(dark, "cta")),
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(color(dark, "accent-foreground"), color(dark, "accent")),
        ).toBeGreaterThanOrEqual(4.5);
      });
    });
  }
});
