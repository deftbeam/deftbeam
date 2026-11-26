import { brandColors } from "@/config/theme";

// Served at /icon.svg from the active palette in src/config/theme.ts so rebranding stays a
// one-file change. Reads no request data, so Next.js prerenders it statically at build time.
export function GET() {
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">',
    `  <rect width="32" height="32" rx="8" fill="${brandColors.brand}" />`,
    `  <path d="M16 5 25 15 16 27 7 15Z" fill="${brandColors.brandForeground}" />`,
    "</svg>",
  ].join("\n");

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
