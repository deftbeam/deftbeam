/**
 * Builds a URL-safe, unique-enough organization slug from its name: "Acme Inc." becomes
 * "acme-inc-x7k2p". The random suffix avoids collisions without a database round trip;
 * slugs are not shown in URLs yet, so readability matters less than uniqueness.
 */
export function slugify(name: string, suffix = randomSuffix()): string {
  const base = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // strip accents: "Café" -> "Cafe"
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return base ? `${base}-${suffix}` : `org-${suffix}`;
}

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 7).padEnd(5, "0");
}
