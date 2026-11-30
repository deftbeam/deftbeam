import { brandIconPng } from "@/lib/brand-icon";

// Served at /apple-touch-icon.png (linked from the root layout, and asked for by that name): the
// icon iOS and iPadOS put on the home screen. Square: the system rounds the corners itself.
export function GET() {
  return brandIconPng(180, { rounded: false });
}
