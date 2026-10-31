/** Invitations that can still be accepted: pending and not yet expired. */
export function openInvitations<T extends { status: string; expiresAt: Date | string }>(
  invitations: T[],
  now: Date = new Date(),
): T[] {
  return invitations.filter(
    (invitation) =>
      invitation.status === "pending" && new Date(invitation.expiresAt).getTime() > now.getTime(),
  );
}
