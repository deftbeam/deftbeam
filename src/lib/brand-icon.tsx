import { ImageResponse } from "next/og";

import { BRAND_MARK } from "@/components/brand-mark";
import { brandColors } from "@/config/theme";

/**
 * The app icon as a PNG of `size` pixels, drawn like /icon.svg (src/app/icon.svg/route.ts) from
 * the active palette, so a rebrand changes every icon. For /favicon.ico (48 px: the size search
 * engines show beside results, and what older browsers ask for) and /apple-touch-icon.png
 * (180 px: home screens). Reads no request data, so each is drawn once at build time.
 */
export function brandIconPng(size: number, { rounded = true } = {}) {
  return new ImageResponse(
    <svg width={size} height={size} viewBox="0 0 32 32">
      <rect width="32" height="32" rx={rounded ? 8 : 0} fill={brandColors.brand} />
      <rect {...BRAND_MARK.pillar} fill={brandColors.brandForeground} />
      <path
        d={BRAND_MARK.sailAccentPath}
        fill={brandColors.brandForeground}
        fillOpacity={BRAND_MARK.accentOpacity}
      />
      <path d={BRAND_MARK.sailMainPath} fill={brandColors.brandForeground} />
      <path d={BRAND_MARK.hullPath} fill={brandColors.brandForeground} />
    </svg>,
    {
      width: size,
      height: size,
      headers: { "Cache-Control": "public, max-age=86400" },
    },
  );
}
