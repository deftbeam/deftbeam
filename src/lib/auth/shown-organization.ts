// All tabs of a browser share one session, and so one active organization: switching in one tab
// leaves the others showing the organization they were opened on. An action that takes the
// organization from the session alone would then change one the person isn't looking at. So each
// page says which one it shows (features/organizations/components/shown-organization.tsx), and the
// server refuses when that isn't the one it's about to change (docs/organizations.md, "Several
// tabs"). For the browser and the server alike.

/** The form field that says which organization the page showed, read by Server Actions. */
export const SHOWN_ORGANIZATION_FIELD = "shownOrganizationId";

/** The same as a header, which the auth client (./client.ts) sends with every request. */
export const SHOWN_ORGANIZATION_HEADER = "x-shown-organization";

/**
 * Whether what was sent comes from a page showing another organization than the active one. `shown`
 * comes from the browser: it's only compared, never used to read or write anything. Sent without
 * one counts as another, so a form that forgets the field is refused instead of trusted.
 */
export function isStaleTab(active: { id: string }, shown: unknown): boolean {
  return shown !== active.id;
}
