// How long a deleted organization is kept before it's gone for good (./deletion.ts). Plain, so
// pages, jobs and tests share it.

/** Days between an owner deleting an organization and its deletion. */
export const DELETION_GRACE_DAYS = 30;

/** When an organization deleted at `now` is deleted for good. */
export function deletionDate(now: Date, days = DELETION_GRACE_DAYS): Date {
  return new Date(now.getTime() + days * 86_400_000);
}
