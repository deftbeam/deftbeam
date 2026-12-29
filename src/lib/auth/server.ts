import "server-only";

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthMiddleware, getSessionFromCtx, isAPIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { magicLink, organization } from "better-auth/plugins";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { after } from "next/server";

import { site } from "@/config/site";
import { localeFromHeaders, localeOf, supportedLocale } from "@/i18n/locale";
import { getTranslator } from "@/i18n/translator";
import { can } from "@/lib/billing/entitlements";
import { countSeats, getEntitlements } from "@/lib/billing/server";
import { db } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import {
  AccountExistsEmail,
  MagicLinkEmail,
  ResetPasswordEmail,
  VerifyEmail,
  WelcomeEmail,
} from "@/lib/email/templates/auth-emails";
import { InvitationEmail } from "@/lib/email/templates/organization-emails";
import { env } from "@/lib/env";
import { clientIp, recordEvent } from "@/lib/events/server";
import { createLogger } from "@/lib/logger";
import { notify, type NotifyOptions } from "@/lib/notifications/server";

import { captchaPlugins } from "./captcha/captcha";
import { accountDeletionPlugin } from "./internal/account-deletion";
import { authCookiePrefix } from "./internal/cookie-prefix";
import { isDemoAddress } from "./demo/address";
import { inSameDemoSandbox } from "./demo/sandbox";
import { appUrl, queueEmail, translatedError, type AuthExtension } from "./extension";
import { authExtensionPlugins, authExtensions } from "./extensions";
import {
  checkInvitationRate,
  checkInviterStillAllowed,
  checkMemberRequest,
  checkNotYetMember,
  checkSeatToJoin,
  checkShownOrganization,
  handOverInvitations,
  keepWithinSeatLimit,
  memberLimitError,
} from "./internal/member-rules";
import { organizationEvent } from "./internal/organization-events";
import { organizationAccess } from "./permissions";
import { findSoleOwnedOrganizations, ownRoleLabel, takesSeat, topRole } from "./roles";
import { builtInSocialProviders } from "./providers";

const log = createLogger("notifications");

// What modules add to the organization plugin's options (./extension.ts, `organization`).
const organizationOptions: ReturnType<NonNullable<AuthExtension["organization"]>> = Object.assign(
  {},
  ...authExtensions.map((ext) => ext.organization?.() ?? {}),
);

// Auth modules (./extensions.ts) add plugins and take part in the callbacks below.
type Extension = (typeof authExtensions)[number];

/** Runs a callback of every module that has it, in order. */
async function forEachExtension(run: (extension: Extension) => unknown) {
  for (const extension of authExtensions) await run(extension);
}

/** Whether a module handled it instead (its callback returned true). */
async function handledByExtension(run: (extension: Extension) => Promise<boolean> | undefined) {
  for (const extension of authExtensions) if (await run(extension)) return true;
  return false;
}

function membersChanged(organizationId: string) {
  for (const extension of authExtensions) extension.membersChanged?.(organizationId);
}

// After the response, like emails, so notifying never slows down or fails the request.
function notifyLater(options: NotifyOptions) {
  after(() =>
    notify(options).catch((error) => log.error("notifying failed", { type: options.type, error })),
  );
}

/**
 * A public demo's sandboxes all use made-up addresses on one domain, so another sandbox can hold
 * an account with an invited address: only the inviter's sandbox may answer the invitation.
 */
async function keepDemoInvitationInSandbox(
  invitation: { inviterId: string },
  user: { id: string },
) {
  if (env.DEMO_MODE && !(await inSameDemoSandbox(user.id, invitation.inviterId))) {
    throw await translatedError("BAD_REQUEST", user, "demoOtherSandbox");
  }
}

async function queueWelcomeEmail(user: { email: string; name: string }) {
  const locale = localeOf(user);
  const t = await getTranslator(locale);
  queueEmail({
    to: user.email,
    subject: t("emails.welcome.subject", { product: site.name }),
    react: WelcomeEmail({ name: user.name, url: appUrl("/dashboard", locale), t, locale }),
  });
}

export const auth = betterAuth({
  appName: site.name,
  baseURL: env.NEXT_PUBLIC_APP_URL,
  secret: env.BETTER_AUTH_SECRET,
  // Per port on localhost, so apps running side by side don't share sessions
  // (./internal/cookie-prefix.ts).
  advanced: { cookiePrefix: authCookiePrefix(env.NEXT_PUBLIC_APP_URL) },
  database: drizzleAdapter(db, { provider: "pg", schema }),
  // A provider sign-in that fails before its own error address is known (its state expired, say):
  // the form explains it (useSignInFailureText), instead of Better Auth's own page.
  onAPIError: { errorURL: `${env.NEXT_PUBLIC_APP_URL}/sign-in` },

  // Better Auth's endpoints the app doesn't use answer 404 over HTTP: each is one more way in
  // that every rule would have to cover. Server code still calls them through `auth.api`. To use
  // one from the browser, take its line out and check who may call it. Auth modules close their
  // own the same way (`disabledPaths` in a plugin's `init` options, which adds to this list).
  disabledPaths: [
    // Sign-in methods and sessions; the session list and provider tokens are credentials.
    "/account-info",
    "/change-email",
    "/get-access-token",
    "/link-social",
    "/list-accounts",
    "/list-sessions",
    "/refresh-token",
    "/revoke-other-sessions",
    "/revoke-session",
    "/revoke-sessions",
    "/unlink-account",
    "/update-session",
    "/verify-password",
    // Emails any unconfirmed address with no bot check; signing in sends that link again anyway.
    "/send-verification-email",
    // Organizations. Deleting one goes through Settings, 30 days ahead.
    "/organization/check-slug",
    "/organization/delete",
    "/organization/get-active-member-role",
    "/organization/get-full-organization",
    "/organization/get-organization",
    "/organization/has-permission",
    "/organization/list-invitations",
    "/organization/list-members",
    "/organization/list-user-invitations",
  ],

  emailAndPassword: {
    enabled: true,
    // A public demo creates its sandbox accounts itself (./demo.ts); nobody signs up.
    disableSignUp: env.DEMO_MODE,
    requireEmailVerification: true,
    minPasswordLength: 8,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      const locale = localeOf(user);
      const t = await getTranslator(locale);
      queueEmail({
        to: user.email,
        subject: t("emails.resetPassword.subject"),
        react: ResetPasswordEmail({ url, t, locale }),
      });
    },
    // Signing up with a registered address answers like a new sign-up, so the form never reveals
    // which addresses have accounts; the owner is told by email instead. The email links only to
    // sign-in, never to a verification link: whoever created an unverified account may know its
    // password, so the owner signs in (which re-sends the confirmation) or resets the password.
    onExistingUserSignUp: async ({ user }) => {
      const locale = localeOf(user);
      const t = await getTranslator(locale);
      queueEmail({
        to: user.email,
        subject: t("emails.accountExists.subject"),
        react: AccountExistsEmail({ url: appUrl("/sign-in", locale), t, locale }),
      });
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    // Signing in with an unverified address re-sends the link instead of failing silently.
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      if (await handledByExtension((ext) => ext.sendVerificationEmail?.({ user, url }))) return;
      const locale = localeOf(user);
      const t = await getTranslator(locale);
      queueEmail(
        {
          to: user.email,
          subject: t("emails.verify.subject"),
          react: VerifyEmail({ url, t, locale }),
        },
        {
          // A sign-in that vouches for the address can confirm it later in the same request
          // (a module's single sign-on does); the link would then only confuse.
          skipIf: async () => {
            const [current] = await db
              .select({ emailVerified: schema.user.emailVerified })
              .from(schema.user)
              .where(eq(schema.user.id, user.id));
            return current?.emailVerified === true;
          },
        },
      );
    },
    afterEmailVerification: async (user, request) => {
      if (await handledByExtension((ext) => ext.afterEmailVerification?.(user, request))) return;
      await queueWelcomeEmail(user);
    },
  },

  user: {
    // The language emails and server messages use. Sign-up sends the page's language, the
    // language switcher updates it, and the hooks below keep it to a supported value.
    additionalFields: {
      locale: { type: "string", required: false, input: true },
    },
    deleteUser: {
      enabled: true,
      // Deleting the only owner would leave an organization nobody can manage, possibly with
      // a subscription still charging. They must hand it over or delete it first; one whose
      // deletion is scheduled already is going anyway.
      beforeDelete: async (user) => {
        const ownedCandidates = await db
          .select({
            organizationId: schema.member.organizationId,
            name: schema.organization.name,
            role: schema.member.role,
          })
          .from(schema.member)
          .innerJoin(schema.organization, eq(schema.member.organizationId, schema.organization.id))
          .leftJoin(
            schema.organizationDeletion,
            eq(schema.organizationDeletion.organizationId, schema.member.organizationId),
          )
          .where(
            and(
              eq(schema.member.userId, user.id),
              isNull(schema.organizationDeletion.organizationId),
            ),
          );

        if (ownedCandidates.length > 0) {
          const allRoles = await db
            .select({
              organizationId: schema.member.organizationId,
              role: schema.member.role,
            })
            .from(schema.member)
            .where(
              inArray(
                schema.member.organizationId,
                ownedCandidates.map((row) => row.organizationId),
              ),
            );
          const rolesByOrg = new Map<string, string[]>();
          for (const row of allRoles) {
            const list = rolesByOrg.get(row.organizationId) ?? [];
            list.push(row.role);
            rolesByOrg.set(row.organizationId, list);
          }
          const soleOwned = findSoleOwnedOrganizations(ownedCandidates, rolesByOrg);
          if (soleOwned[0]) {
            throw await translatedError("BAD_REQUEST", user, "onlyOwner", {
              organization: soleOwned[0].name,
            });
          }
        }
        // Their memberships go with the account; read now because they're gone afterwards.
        const memberships = await db
          .select({ organizationId: schema.member.organizationId })
          .from(schema.member)
          .where(eq(schema.member.userId, user.id));
        for (const { organizationId } of memberships) membersChanged(organizationId);
        await forEachExtension((ext) => ext.beforeDeleteUser?.(user));
        await handOverInvitations(user.id);
      },
      afterDelete: (user) => forEachExtension((ext) => ext.afterDeleteUser?.(user)),
    },
  },

  // Sign-in providers come from the environment; see ./providers.ts.
  socialProviders: builtInSocialProviders(authExtensions),
  trustedOrigins: authExtensions.flatMap((ext) => ext.trustedOrigins?.() ?? []),

  databaseHooks: {
    user: {
      create: {
        // Sign-ups without a language (OAuth, magic link) get the one they were browsing in.
        before: async (user, ctx) => {
          const locale =
            user.locale === undefined || user.locale === null
              ? localeFromHeaders(ctx?.request?.headers ?? ctx?.headers)
              : supportedLocale(user.locale);
          return { data: { ...user, locale } };
        },
        // Password sign-ups get their welcome email after verifying (above). OAuth and magic
        // link sign-ups arrive already verified, so they get it on creation.
        after: async (user) => {
          for (const extension of authExtensions) extension.userCreated?.(user);
          if (user.emailVerified) await queueWelcomeEmail(user);
        },
      },
      update: {
        before: async (user) => {
          if (!("locale" in user)) return;
          return { data: { ...user, locale: supportedLocale(user.locale) } };
        },
      },
    },
    session: {
      create: {
        // Start every new session in the organization the user joined most recently, so
        // signing in lands on a workspace instead of the "pick an organization" screen. A session
        // that replaces the person's current one (changing the password does that) stays in the
        // organization they were working in, unless they're no longer a member.
        before: async (session, ctx) => {
          const replaced = ctx?.context.session?.session;
          const current =
            replaced?.userId === session.userId ? replaced?.activeOrganizationId : undefined;
          const [first] = await db
            .select({ organizationId: schema.member.organizationId })
            .from(schema.member)
            .where(eq(schema.member.userId, session.userId))
            .orderBy(
              ...(current ? [desc(eq(schema.member.organizationId, current))] : []),
              desc(schema.member.createdAt),
            )
            .limit(1);
          return { data: { ...session, activeOrganizationId: first?.organizationId ?? null } };
        },
      },
    },
  },

  hooks: {
    // Who may give, change or take away which role, beyond Better Auth's own checks.
    before: createAuthMiddleware(async (ctx) => {
      await checkShownOrganization(ctx);
      await checkMemberRequest(ctx);
    }),
    // Leaving runs none of the organization plugin's member hooks below. After-hooks also run
    // when the endpoint failed (`returned` is then the error), so check: with isAPIError(), since
    // a malformed body's error isn't an `instanceof` this APIError.
    after: createAuthMiddleware(async (ctx) => {
      if (isAPIError(ctx.context.returned)) return;
      if (ctx.path === "/organization/leave" && typeof ctx.body?.organizationId === "string") {
        membersChanged(ctx.body.organizationId);
      }
      // Organization changes are recorded here, where the caller's session can be read (the
      // organization plugin's endpoints don't leave it on this context, hence the lookup).
      const event = organizationEvent(ctx.path, ctx.context.returned);
      if (event) {
        const session = await getSessionFromCtx(ctx);
        const requestHeaders = ctx.request?.headers ?? ctx.headers;
        await recordEvent({
          ...event,
          actorId: session?.user.id ?? null,
          ip: requestHeaders ? clientIp(requestHeaders) : null,
        });
      }
    }),
  },

  plugins: [
    magicLink({
      disableSignUp: env.DEMO_MODE,
      // The address may not have an account yet, so the link comes in the language of the page
      // it was requested from.
      sendMagicLink: async ({ email, url }, ctx) => {
        if (await handledByExtension((ext) => ext.sendMagicLink?.(email))) return;
        const locale = localeFromHeaders(ctx?.request?.headers ?? ctx?.headers);
        const t = await getTranslator(locale);
        queueEmail({
          to: email,
          subject: t("emails.magicLink.subject"),
          react: MagicLinkEmail({ url, t, locale }),
        });
      },
    }),
    organization({
      // The roles and what each may do, shared with the app's own checks (./permissions.ts).
      ...organizationAccess,
      ...organizationOptions,
      // Only verified addresses can accept, so an invitation can't be claimed by someone who
      // merely signed up with the invited address.
      requireEmailVerificationOnInvitation: true,
      invitationExpiresIn: 7 * 24 * 60 * 60,
      // Better Auth's own limit counts every member, viewers too, who take no seat; the plan's
      // member limit is checked by the hooks below instead (./internal/member-rules.ts), when an
      // invitation is sent or accepted and when a member is added.
      membershipLimit: async () => Number.POSITIVE_INFINITY,
      organizationHooks: {
        afterCreateOrganization: async ({ organization, user }) => {
          for (const extension of authExtensions) {
            extension.organizationCreated?.(organization, user);
          }
        },
        beforeCreateInvitation: async ({ invitation, inviter }) => {
          // A public demo sends nothing, but an address typed into it is kept in a sandbox and
          // becomes a demo account when opened: only made-up ones (bug list 2026-12-05).
          if (env.DEMO_MODE && !isDemoAddress(invitation.email)) {
            throw await translatedError("BAD_REQUEST", inviter, "demoAddressOnly");
          }
          // Each invitation is an email to a typed address: capped per day (viewers too).
          await checkInvitationRate(invitation, inviter);
          // Viewers take no seat, so they can be invited past the limit.
          if (!takesSeat(invitation.role)) return;
          const [{ plan }, seats] = await Promise.all([
            getEntitlements(invitation.organizationId),
            countSeats(invitation.organizationId),
          ]);
          if (!can(plan, "members", seats)) throw await memberLimitError(inviter, plan);
        },
        // The checks before a write can't lock (Better Auth writes outside our transactions), so
        // each write that takes a seat is checked again after it, under a lock, and the request
        // that went over takes its row back (keepWithinSeatLimit, ./internal/member-rules.ts). An
        // invitation canceled this way has already been emailed; its link then says it's invalid.
        afterCreateInvitation: async ({ invitation, inviter }) => {
          if (!takesSeat(invitation.role)) return;
          await keepWithinSeatLimit({
            organizationId: invitation.organizationId,
            counted: "seats",
            undo: (tx) =>
              tx
                .update(schema.invitation)
                .set({ status: "canceled" })
                .where(eq(schema.invitation.id, invitation.id)),
            person: inviter,
          });
        },
        beforeAcceptInvitation: async ({ invitation, user }) => {
          await keepDemoInvitationInSandbox(invitation, user);
          await checkNotYetMember(invitation.organizationId, user);
          await checkInviterStillAllowed(invitation, user);
          await checkSeatToJoin(invitation.organizationId, invitation.role);
        },
        beforeRejectInvitation: ({ invitation, user }) =>
          keepDemoInvitationInSandbox(invitation, user),
        beforeAddMember: ({ member }) => checkSeatToJoin(member.organizationId, member.role),
        afterAcceptInvitation: async ({ invitation, member, organization, user }) => {
          if (takesSeat(member.role)) {
            await keepWithinSeatLimit({
              organizationId: organization.id,
              counted: "members",
              // Back to how it was: no membership, the invitation open, the session outside.
              undo: async (tx) => {
                await tx.delete(schema.member).where(eq(schema.member.id, member.id));
                await tx
                  .update(schema.invitation)
                  .set({ status: "pending" })
                  .where(eq(schema.invitation.id, invitation.id));
                await tx
                  .update(schema.session)
                  .set({ activeOrganizationId: null })
                  .where(
                    and(
                      eq(schema.session.userId, user.id),
                      eq(schema.session.activeOrganizationId, organization.id),
                    ),
                  );
              },
              person: user,
            });
          }
          membersChanged(organization.id);
          notifyLater({
            type: "invitationAccepted",
            organizationId: organization.id,
            to: { permission: { member: ["update"] } },
            except: user.id,
            data: { name: user.name },
          });
        },
        afterAddMember: async ({ member, organization, user }) => {
          if (takesSeat(member.role)) {
            await keepWithinSeatLimit({
              organizationId: organization.id,
              counted: "members",
              undo: (tx) => tx.delete(schema.member).where(eq(schema.member.id, member.id)),
              person: user,
            });
          }
          membersChanged(organization.id);
        },
        // A viewer given another role starts taking a seat, and the reverse frees one.
        afterUpdateMemberRole: async ({ member, previousRole, user, organization }) => {
          if (!takesSeat(previousRole) && takesSeat(member.role)) {
            await keepWithinSeatLimit({
              organizationId: organization.id,
              counted: "members",
              undo: (tx) =>
                tx
                  .update(schema.member)
                  .set({ role: previousRole })
                  .where(eq(schema.member.id, member.id)),
              person: user,
            });
          }
          membersChanged(organization.id);
        },
        afterRemoveMember: async ({ organization, user }) => {
          membersChanged(organization.id);
          notifyLater({
            type: "memberRemoved",
            organizationId: organization.id,
            to: { permission: { member: ["update"] } },
            data: { name: user.name },
          });
        },
        // Organizations are deleted 30 days after an owner chooses it, by the daily cleanup job
        // (features/organizations/deletion.ts): Better Auth's immediate delete would skip that
        // grace period, so it's refused. Features' clean-up for it is in
        // lib/jobs/organization-cleanup.ts.
        beforeDeleteOrganization: async ({ user }) => {
          throw await translatedError("BAD_REQUEST", user, "deleteFromSettings");
        },
      },
      // In the inviter's language: the invitee may not have an account, or a language, yet. The
      // link has no language prefix, so it opens in the invitee's browser language.
      sendInvitationEmail: async ({ id, email, role, organization, inviter }) => {
        const locale = localeOf(inviter.user);
        const t = await getTranslator(locale);
        const names = { inviter: inviter.user.name, organization: organization.name };
        queueEmail({
          to: email,
          subject: t("emails.invitation.subject", names),
          react: InvitationEmail({
            inviterName: inviter.user.name,
            organizationName: organization.name,
            role: topRole(role),
            ownRole: ownRoleLabel(role),
            url: `${env.NEXT_PUBLIC_APP_URL}/accept-invitation/${id}`,
            t,
            locale,
          }),
          // A public demo keeps it in the inviter's sandbox (lib/email/demo.ts).
          requestedBy: inviter.user.email,
          invitationId: id,
        });
      },
    }),
    ...authExtensionPlugins,
    // After the extensions', whose refusals come first.
    accountDeletionPlugin,
    // Bot protection, when CAPTCHA_PROVIDER is set (./captcha.ts).
    ...captchaPlugins(env),
    // Must stay last: lets auth calls made from Server Actions set cookies.
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
export type User = Session["user"];
