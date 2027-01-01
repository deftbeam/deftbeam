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

/** Button's hover mixes 8% black into the call to action, which leaves 92% of its L and C. */
const HOVER_KEEPS = 0.92;

/** Badge's status variants: 20% black in the light mode text, on a tint of the color itself. */
const STATUS_KEEPS = 0.8;
const STATUS_TINTS = { "at rest": 0.12, hovered: 0.15 };

/** Destructive buttons, badges, menu items and messages: the color as text on a tint of itself, in both modes. */
const DESTRUCTIVE_TINTS = { "on no tint": 0, "at rest": 0.1, hovered: 0.15 };

function oklchToSrgb(value: string, keep = 1): Rgb {
  const match = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/.exec(value);
  if (!match) throw new Error(`Expected oklch(...) color, got "${value}"`);
  const L = Number(match[1]) * keep;
  const C = Number(match[2]) * keep;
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

/** A translucent color over an opaque one, as the browser blends them. */
function blend(over: Rgb, under: Rgb, alpha: number): Rgb {
  return over.map((c, i) => c * alpha + under[i]! * (1 - alpha)) as Rgb;
}

describe("theme configuration", () => {
  it("darkens the primary button on hover as the contrast check below assumes", () => {
    const button = readFileSync(path.join(root, "src/components/ui/button.tsx"), "utf8");
    expect(button).toContain("hover:bg-[color-mix(in_oklch,var(--cta),black_8%)]");
  });

  it.each(["success", "warning", "info"])("tints the %s badge as assumed below", (tone) => {
    const badge = readFileSync(path.join(root, "src/components/ui/badge.tsx"), "utf8");
    const classes = `bg-${tone}/12 text-[color-mix(in_oklch,var(--${tone}),black_20%)] dark:text-${tone} [a]:hover:bg-${tone}/15`;
    expect(badge.includes(classes), `Badge changed: update STATUS_KEEPS and STATUS_TINTS`).toBe(
      true,
    );
  });

  it.each([
    "components/ui/alert",
    "components/ui/badge",
    "components/ui/button",
    "components/ui/dropdown-menu",
    "features/organizations/components/deletion-banner",
  ])("tints red text in %s as assumed below", (file) => {
    const source = readFileSync(path.join(root, `src/${file}.tsx`), "utf8");
    // No opacity is a solid red; one that isn't a plain number is NaN. Both fail.
    const tints = [...source.matchAll(/(?<![\w-])bg-destructive(?:\/([^\s"'`]+))?/g)].map((match) =>
      Number(match[1] ?? 100),
    );
    expect(tints.length).toBeGreaterThan(0);
    expect(Math.max(...tints), "a stronger tint than `DESTRUCTIVE_TINTS`").toBeLessThanOrEqual(
      DESTRUCTIVE_TINTS.hovered * 100,
    );
    expect(source, "see-through red text is paler than what's checked").not.toContain(
      "text-destructive/",
    );
  });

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

  it("gives the logo its own corners in every style, and never makes it a circle", () => {
    const corners = Object.keys(RADII).map(
      (id) => parseBlock(palettesCss, `html[data-radius="${id}"]`)["radius-mark"]!,
    );
    expect(new Set(corners).size).toBe(corners.length);
    for (const corner of corners) {
      // A share of its size: a length that suits a button rounds a tile this small into a circle.
      expect(corner).toMatch(/^\d+%$/);
      expect(Number.parseFloat(corner)).toBeLessThan(45);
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

        // Light mode pairs. A button's label is 14px text, so it needs 4.5:1 like any other
        // (WCAG 1.4.3); the 3:1 of WCAG 1.4.11 is for shapes and icons.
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
        ).toBeGreaterThanOrEqual(4.5);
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

      it("keeps status badges and `text-success` readable", () => {
        for (const mode of ["light", "dark"] as const) {
          const vars = tokensFor(id, mode);
          const color = (name: string, keep = 1) =>
            oklchToSrgb(resolveVar(vars[name]!, vars), keep);

          for (const tone of ["success", "warning", "info"]) {
            const text = color(tone, mode === "light" ? STATUS_KEEPS : 1);
            for (const [state, alpha] of Object.entries(STATUS_TINTS)) {
              expect(
                contrastRatio(text, blend(color(tone), color("card"), alpha)),
                `${mode}: --${tone} badge on a card, ${state}`,
              ).toBeGreaterThanOrEqual(4.5);
            }
            expect(
              contrastRatio(text, blend(color(tone), color("muted"), STATUS_TINTS["at rest"])),
              `${mode}: --${tone} badge on a muted background`,
            ).toBeGreaterThanOrEqual(4.5);
          }

          // A completed setup step: plain text on a card, on `bg-muted/70` while hovered.
          const hoveredRow = blend(color("muted"), color("card"), 0.7);
          for (const [place, under] of [
            ["a card", color("card")],
            ["a hovered row", hoveredRow],
          ] as const) {
            expect(
              contrastRatio(color("success"), under),
              `${mode}: text-success on ${place}`,
            ).toBeGreaterThanOrEqual(4.5);
          }
        }
      });

      it("keeps destructive text readable", () => {
        for (const mode of ["light", "dark"] as const) {
          const vars = tokensFor(id, mode);
          const color = (name: string) => oklchToSrgb(resolveVar(vars[name]!, vars));
          const red = color("destructive");
          const surfaces = {
            "a card": color("card"),
            "a dialog": color("popover"),
            // The app's canvas, and a dialog's footer, where its delete button is.
            "the canvas": blend(color("muted"), color("background"), 0.5),
            "a dialog's footer": blend(color("muted"), color("popover"), 0.5),
          };
          for (const [place, under] of Object.entries(surfaces)) {
            for (const [state, alpha] of Object.entries(DESTRUCTIVE_TINTS)) {
              expect(
                contrastRatio(red, blend(red, under, alpha)),
                `${mode}: --destructive on ${place}, ${state}`,
              ).toBeGreaterThanOrEqual(4.5);
            }
          }
          expect(
            contrastRatio(red, blend(red, color("muted"), DESTRUCTIVE_TINTS["at rest"])),
            `${mode}: --destructive on a muted background, at rest`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      });

      it("keeps the primary button readable while hovered", () => {
        for (const mode of ["light", "dark"] as const) {
          const vars = tokensFor(id, mode);
          const cta = resolveVar(vars.cta!, vars);
          const label = oklchToSrgb(resolveVar(vars["cta-foreground"]!, vars));
          expect(contrastRatio(label, oklchToSrgb(cta, HOVER_KEEPS)), mode).toBeGreaterThanOrEqual(
            4.5,
          );
        }
      });
    });
  }
});
