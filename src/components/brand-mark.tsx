import { cn } from "@/lib/utils";

/**
 * Shared 32x32 geometry for the Deftbeam mark (two interlocking 45-degree folded wings). Using
 * foreground opacity for the rear wing lets one theme palette or `currentColor` recolor the
 * entire mark cleanly across BrandMark, /icon.svg, /favicon.ico, /apple-touch-icon.png and
 * /opengraph-image.
 */
export const BRAND_MARK = {
  wingBackPath:
    "M 6.5 21.1 L 15.6 12.0 C 16.3 11.3 17.4 11.3 18.1 12.0 L 21.6 15.5 L 12.5 24.6 C 11.8 25.3 10.7 25.3 10.0 24.6 L 6.5 21.1 Z",
  wingFrontPath:
    "M 8.5 14.0 L 15.9 6.6 C 16.6 5.9 17.7 5.9 18.4 6.6 L 25.8 14.0 C 26.5 14.7 26.5 15.8 25.8 16.5 L 18.4 23.9 C 17.7 24.6 16.6 24.6 15.9 23.9 L 13.5 21.5 L 19.5 15.5 C 20.0 15.0 20.0 14.2 19.5 13.7 L 16.3 10.5 L 11.4 15.4 C 10.7 16.1 9.6 16.1 8.9 15.4 L 8.5 15.0 C 8.2 14.7 8.2 14.3 8.5 14.0 Z",
  accentOpacity: 0.5,
} as const;

/**
 * The product mark: two interlocking geometric folded wings inside a rounded tile tinted with the
 * active palette's brand color, its corners by `theme.radius` in proportion to its size (so give it
 * a `size-*`, never a `rounded-*`). Shared by the public header/footer and the signed-in sidebar.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      data-slot="brand-mark"
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-(--radius-mark) bg-primary text-primary-foreground shadow-xs",
        className,
      )}
    >
      <svg viewBox="0 0 32 32" className="size-full">
        <path
          d={BRAND_MARK.wingBackPath}
          fill="currentColor"
          fillOpacity={BRAND_MARK.accentOpacity}
        />
        <path d={BRAND_MARK.wingFrontPath} fill="currentColor" />
      </svg>
    </span>
  );
}
