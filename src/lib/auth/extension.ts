import "server-only";

import type { User as BaseUser } from "better-auth";
import type { OrganizationOptions } from "better-auth/plugins";
import { APIError } from "better-auth/api";
import { after } from "next/server";

import { localeOf } from "@/i18n/locale";
import type { AppMessages } from "@/i18n/messages";
import { getPathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getTranslator } from "@/i18n/translator";
import { sendEmail, type EmailMessage } from "@/lib/email/send";
import { env } from "@/lib/env";
import { createLogger } from "@/lib/logger";

import type { SocialProvider } from "./providers";
import type { PermissionRequest } from "./permissions";

const log = createLogger("email");

// What an auth module can add to the sign-in setup in ./server.ts without editing it. Modules are
// listed in ./extensions.ts. Most of a module is ordinary Better Auth plugins (endpoint hooks,
// database hooks and default options go in a plugin's `hooks` and `init`); an AuthExtension
// covers the settings Better Auth takes only once, in the main config.

type UserRecord = BaseUser & Record<string, unknown>;

export type AuthExtension = {
  /**
   * Options for Better Auth's organization plugin beyond ./server.ts's, such as letting
   * organizations define roles of their own (with ./organization-roles.ts).
   */
  organization?: () => Pick<OrganizationOptions, "dynamicAccessControl" | "schema">;
  /** More sign-in providers; see ./providers.ts. */
  socialProviders?: () => SocialProvider[];
  /** Origins allowed to post to the auth endpoints besides the app itself. */
  trustedOrigins?: () => string[];
  /** Sends something else instead of the magic link; returns true when it did. */
  sendMagicLink?: (email: string) => Promise<boolean>;
  /** Sends something else instead of the verification email; returns true when it did. */
  sendVerificationEmail?: (data: { user: UserRecord; url: string }) => Promise<boolean>;
  /** Handles a confirmed address instead of the welcome email; returns true when it did. */
  afterEmailVerification?: (user: UserRecord, request?: Request) => Promise<boolean>;
  /** An organization gained or lost a member; work queued with `after()` runs once it's saved. */
  membersChanged?: (organizationId: string) => void;
  /** Someone signed up (their account was created by any sign-in method). */
  userCreated?: (user: UserRecord) => void;
  /** Someone created an organization; they're its owner. */
  organizationCreated?: (organization: { id: string }, user: UserRecord) => void;
  beforeDeleteUser?: (user: UserRecord) => Promise<void>;
  afterDeleteUser?: (user: UserRecord) => Promise<void>;
  /**
   * Permissions withheld from the signed-in person for the current request, whatever their role
   * gives them, such as while someone else acts on their behalf; null when nothing is. Read once
   * per request by `requireOrg()` (./organization.ts), which hands them to every check.
   */
  withheldPermissions?: () => Promise<PermissionRequest | null>;
  /**
   * Whether this session may work in the organization, beyond the person being a member of it:
   * false when the organization asks for something the session lacks, such as a second factor.
   * Asked by `getSession()` (./session.ts), so it holds on every page, action and route.
   */
  mayOpenOrganization?: (
    session: { user: UserRecord; session: { id: string } & Record<string, unknown> },
    organizationId: string,
  ) => Promise<boolean>;
};

// Emails go out after the response is sent. Awaiting them would make "no such account" answer
// measurably faster than "email sent", which leaks which addresses have accounts.
/**
 * `skipIf` is checked when the email is about to go, after the response: for an email the rest of
 * the request can make pointless (a confirmation link for an address something else confirmed).
 */
export function queueEmail(
  message: EmailMessage,
  { skipIf }: { skipIf?: () => Promise<boolean> } = {},
) {
  after(async () => {
    if (skipIf && (await skipIf())) return;
    await sendEmail(message).catch((error) => {
      log.error("sending failed", { subject: message.subject, to: message.to, error });
    });
  });
}

/** An absolute link to a page of the app, in the given language. */
export function appUrl(href: string, locale: Locale) {
  return `${env.NEXT_PUBLIC_APP_URL}${getPathname({ href, locale })}`;
}

/** An error for the person making the request, in their saved language. */
export async function translatedError(
  status: "BAD_REQUEST" | "FORBIDDEN",
  user: object,
  key: keyof AppMessages["authServer"],
  values?: Record<string, string | number>,
) {
  const t = await getTranslator(localeOf(user));
  return new APIError(status, { message: t(`authServer.${key}`, values) });
}
