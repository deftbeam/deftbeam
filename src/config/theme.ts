// The app's look: one color palette, corner style and hero layout for every page, email, icon and
// share image. Change a value here and rebuild; nothing else needs editing. Each palette's CSS
// tokens (light and dark) are in src/app/palettes.css; src/config/__tests__/theme.test.ts checks
// that the hex values below match them and that every text color meets WCAG AA contrast
// (docs/design.md).
export interface ThemeConfig {
  readonly palette: PaletteId;
  readonly radius: RadiusId;
  readonly heroLayout: HeroLayout;
}

export const theme: ThemeConfig = {
  palette: "datapulse",
  radius: "modern",
  heroLayout: "centered",
};

export type HeroLayout = "centered" | "split";

/**
 * Each palette has a brand color (links, focus rings, selected states, icons, charts) and a call
 * to action color (the one primary button per view). Most use the same color for both.
 * The hex values are the light theme's, for places that can't read CSS variables: the favicon
 * (src/app/icon.svg/route.ts), the share image and emails.
 */
export const PALETTES = {
  /** Indigo brand with a vivid emerald call to action. */
  datapulse: {
    brand: "#4f46e5",
    brandForeground: "#ffffff",
    cta: "#008758",
    ctaForeground: "#ffffff",
  },
  /** Trust blue with a vivid orange call to action. */
  salespro: {
    brand: "#2563eb",
    brandForeground: "#ffffff",
    cta: "#ce4b03",
    ctaForeground: "#ffffff",
  },
  /** Soft indigo for both. */
  indigo: {
    brand: "#5350d6",
    brandForeground: "#ffffff",
    cta: "#5350d6",
    ctaForeground: "#ffffff",
  },
  /** Calm slate blue, the kit's original look. */
  ocean: { brand: "#3368d0", brandForeground: "#ffffff", cta: "#3368d0", ctaForeground: "#ffffff" },
  /** Deep emerald for both. */
  emerald: {
    brand: "#047857",
    brandForeground: "#ffffff",
    cta: "#047857",
    ctaForeground: "#ffffff",
  },
  /** Near-black graphite for both. */
  graphite: {
    brand: "#27272a",
    brandForeground: "#ffffff",
    cta: "#27272a",
    ctaForeground: "#ffffff",
  },
  /** Vivid AI violet for both. */
  violet: {
    brand: "#7530e3",
    brandForeground: "#ffffff",
    cta: "#7530e3",
    ctaForeground: "#ffffff",
  },
  /** Rich crimson-rose for both. */
  rose: {
    brand: "#c4003b",
    brandForeground: "#ffffff",
    cta: "#c4003b",
    ctaForeground: "#ffffff",
  },
  /** Warm terracotta amber for both. */
  amber: {
    brand: "#b03c00",
    brandForeground: "#ffffff",
    cta: "#b03c00",
    ctaForeground: "#ffffff",
  },
  /** Deep ocean teal for both. */
  teal: {
    brand: "#00796e",
    brandForeground: "#ffffff",
    cta: "#00796e",
    ctaForeground: "#ffffff",
  },
} as const;

export type PaletteId = keyof typeof PALETTES;

/** Corner radius of buttons and inputs; cards are 1.4 times rounder (globals.css). */
export const RADII = { sharp: "0.5rem", modern: "0.75rem", soft: "1.25rem" } as const;

export type RadiusId = keyof typeof RADII;

/** The configured palette's colors, for code that can't use the CSS tokens. */
export const brandColors = PALETTES[theme.palette];
