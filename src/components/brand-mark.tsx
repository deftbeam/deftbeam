import { cn } from "@/lib/utils";

/**
 * Shared 32x32 geometry for the Deftbeam mark (left vertical pillar + graceful two-tone "D" arc).
 * Using foreground opacity for the inner accent lets one theme palette or `currentColor` recolor
 * the entire mark cleanly across BrandMark, /icon.svg, /favicon.ico, /apple-touch-icon.png and
 * /opengraph-image.
 */
export const BRAND_MARK = {
  pillar: { x: 6.2, y: 5.5, width: 4.6, height: 21, rx: 2.3 },
  accentPath:
    "M 15.6 22.0 C 18.8 22.0 21.1 19.7 21.3 16.0 C 21.4 14.0 20.9 12.3 19.9 11.1 L 23.5 15.2 C 23.8 21.1 20.7 26.5 15.6 26.5 A 2.25 2.25 0 1 1 15.6 22.0 Z",
  mainPath:
    "M 15.6 5.5 C 21.8 5.5 26.0 9.8 26.0 16.0 C 26.0 22.2 21.8 26.5 15.6 26.5 C 19.8 25.2 22.2 21.3 22.2 16.3 C 22.2 12.5 19.6 10.0 15.6 10.0 A 2.25 2.25 0 1 1 15.6 5.5 Z",
  accentOpacity: 0.56,
} as const;

/**
 * The product mark: a geometric "D" built from a vertical pillar and a graceful sweeping arc inside
 * a rounded tile tinted with the active palette's brand color. Shared by the public header/footer
 * and the signed-in sidebar.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground shadow-xs",
        className,
      )}
    >
      <svg viewBox="0 0 32 32" className="size-full">
        <rect {...BRAND_MARK.pillar} fill="currentColor" />
        <path
          d={BRAND_MARK.accentPath}
          fill="currentColor"
          fillOpacity={BRAND_MARK.accentOpacity}
        />
        <path d={BRAND_MARK.mainPath} fill="currentColor" />
      </svg>
    </span>
  );
}
