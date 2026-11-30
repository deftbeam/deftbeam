import { brandIconPng } from "@/lib/brand-icon";

// Served at /favicon.ico: browsers and crawlers ask for it without reading the page's links. A
// PNG under the .ico name, which every current browser and search engine accepts.
export function GET() {
  return brandIconPng(48);
}
