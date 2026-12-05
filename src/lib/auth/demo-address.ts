// The only addresses a public demo (DEMO_MODE) takes for someone it would email, such as an
// invitation: made-up ones on example.com, a domain reserved for examples (RFC 2606). The demo
// sends nothing, but whatever is typed is kept in the visitor's sandbox and becomes a demo account
// when opened, so a real person's address has no place there.
export const DEMO_EMAIL_DOMAIN = "example.com";

export function isDemoAddress(email: string) {
  return email.trim().toLowerCase().endsWith(`@${DEMO_EMAIL_DOMAIN}`);
}
