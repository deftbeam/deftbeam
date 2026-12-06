// Your product's name and public details, used across the app, emails and search metadata.
// Rebrand here first. Safe to import anywhere, including client components and emails. The
// tagline and description are text in each language: "site" in src/i18n/messages/<locale>/core.json.
// The email sender follows `name` unless EMAIL_FROM is set.
export const site = {
  name: "Deftbeam",
  /** Shown on the legal pages and in the footer. Replace with your registered company name. */
  company: "Deftbeam Inc.",
  supportEmail: "support@example.com",
} as const;
