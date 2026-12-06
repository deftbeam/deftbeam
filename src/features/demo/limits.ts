// How the public demo keeps one visitor, or a bot, from filling the database. Plain values and a
// pure check, so they're unit-tested without a database (__tests__/limits.test.ts).

/** How long a sandbox lives; the daily cleanup deletes it after that. */
export const SANDBOX_HOURS = 24;

/** New sandboxes one visitor (by IP address) may start per hour. */
export const SANDBOXES_PER_VISITOR_PER_HOUR = 5;

/** Sandboxes alive at once, across all visitors. */
export const MAX_LIVE_SANDBOXES = 1000;

export type SandboxRefusal = "tooManyFromYou" | "demoFull";

/** Why a new sandbox can't start now, or null when it can. */
export function sandboxRefusal(counts: {
  fromVisitorLastHour: number;
  live: number;
}): SandboxRefusal | null {
  if (counts.fromVisitorLastHour >= SANDBOXES_PER_VISITOR_PER_HOUR) return "tooManyFromYou";
  if (counts.live >= MAX_LIVE_SANDBOXES) return "demoFull";
  return null;
}

/** When a sandbox started at `createdAt` expires. */
export function sandboxExpiry(createdAt: Date): Date {
  return new Date(createdAt.getTime() + SANDBOX_HOURS * 60 * 60 * 1000);
}

/** Whole hours left before `expiresAt`, at least 1 while it hasn't passed. */
export function hoursLeft(expiresAt: Date, now: Date): number {
  return Math.max(1, Math.ceil((expiresAt.getTime() - now.getTime()) / (60 * 60 * 1000)));
}
