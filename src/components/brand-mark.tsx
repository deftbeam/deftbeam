import { cn } from "@/lib/utils";

/**
 * Shared 32x32 geometry for the Deftbeam mark (minimalist pillar, wind-filled two-tone sail and
 * curved boat hull forming a geometric "D"). Using foreground opacity for the inner wind belly
 * lets one theme palette or `currentColor` recolor the entire mark cleanly across BrandMark,
 * /icon.svg, /favicon.ico, /apple-touch-icon.png and /opengraph-image.
 */
export const BRAND_MARK = {
  pillar: { x: 6.6, y: 5.5, width: 4.2, height: 15.7, rx: 2.1 },
  sailAccentPath:
    "M 14.8 5.5 C 21.4 5.5 25.9 9.7 25.9 15.4 C 25.9 18.1 24.8 20.2 23.0 21.4 C 20.3 21.7 16.9 21.6 14.6 21.2 C 13.4 21.0 13.0 19.7 13.7 18.6 C 15.4 15.9 15.4 11.3 13.6 8.2 C 13.0 7.0 13.5 5.5 14.8 5.5 Z",
  sailMainPath:
    "M 14.8 5.5 C 21.5 5.5 25.9 9.7 25.9 15.4 C 25.9 18.1 24.8 20.2 23.0 21.4 C 21.5 21.5 20.0 21.5 18.8 21.4 C 21.3 18.6 21.7 14.0 19.9 10.6 C 18.5 8.1 16.7 6.4 14.8 5.5 Z",
  hullPath:
    "M 6.6 22.8 C 11.7 23.3 18.2 23.2 23.6 22.2 C 21.8 25.1 18.3 26.6 13.9 26.6 L 10.0 26.6 C 7.8 26.6 6.6 25.1 6.6 22.8 Z",
  accentOpacity: 0.46,
} as const;

/**
 * The product mark: a minimalist sailboat silhouette forming a geometric "D" inside a rounded tile
 * tinted with the active palette's brand color. Shared by the public header/footer and the
 * signed-in sidebar.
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
          d={BRAND_MARK.sailAccentPath}
          fill="currentColor"
          fillOpacity={BRAND_MARK.accentOpacity}
        />
        <path d={BRAND_MARK.sailMainPath} fill="currentColor" />
        <path d={BRAND_MARK.hullPath} fill="currentColor" />
      </svg>
    </span>
  );
}
