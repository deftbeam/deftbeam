/**
 * How many invitation emails an organization may cause in 24 hours: in all, and to one address.
 * Every invitation is an email to an address the sender typed, so without a cap an account could
 * use the product to mail strangers, or one person over and over (cancel, invite again). The
 * check is `checkInvitationRate()` (./internal/member-rules.ts).
 */
export const INVITATIONS_PER_DAY = { organization: 50, address: 3 } as const;

/** Which daily limit one more invitation would pass, if any. */
export function invitationLimitReached(sent: {
  byOrganization: number;
  toAddress: number;
}): "organization" | "address" | null {
  if (sent.toAddress >= INVITATIONS_PER_DAY.address) return "address";
  if (sent.byOrganization >= INVITATIONS_PER_DAY.organization) return "organization";
  return null;
}
