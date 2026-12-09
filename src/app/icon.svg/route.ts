import { BRAND_MARK } from "@/components/brand-mark";
import { brandColors } from "@/config/theme";

// Served at /icon.svg from the active palette in src/config/theme.ts so rebranding stays a
// one-file change. Reads no request data, so Next.js prerenders it statically at build time.
export function GET() {
  const { pillar, sailAccentPath, sailMainPath, hullPath, accentOpacity } = BRAND_MARK;
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">',
    `  <rect width="32" height="32" rx="8" fill="${brandColors.brand}" />`,
    `  <rect x="${pillar.x}" y="${pillar.y}" width="${pillar.width}" height="${pillar.height}" rx="${pillar.rx}" fill="${brandColors.brandForeground}" />`,
    `  <path d="${sailAccentPath}" fill="${brandColors.brandForeground}" fill-opacity="${accentOpacity}" />`,
    `  <path d="${sailMainPath}" fill="${brandColors.brandForeground}" />`,
    `  <path d="${hullPath}" fill="${brandColors.brandForeground}" />`,
    "</svg>",
  ].join("\n");

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
