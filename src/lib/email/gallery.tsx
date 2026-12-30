import "server-only";

import { site } from "@/config/site";
import type { AppMessages } from "@/i18n/messages";
import type { Locale } from "@/i18n/routing";
import type { Translator } from "@/i18n/translator";
import { env } from "@/lib/env";

import { renderEmail } from "./deliver";
import {
  AccountExistsEmail,
  PasswordAddedEmail,
  MagicLinkEmail,
  ResetPasswordEmail,
  VerifyEmail,
  WelcomeEmail,
} from "./templates/auth-emails";
import { PaymentFailedEmail } from "./templates/billing-emails";
import { NotificationEmail } from "./templates/notification-emails";
import { InvitationEmail } from "./templates/organization-emails";

/** An email's id is also the key of its "when it's sent" text on the page (`demo.emails.when`). */
type GalleryEmailId = keyof AppMessages["demo"]["emails"]["when"];

export type GalleryEmail = { id: GalleryEmailId; subject: string; html: string };

/**
 * Every email the app sends, rendered with sample values, for the public demo's email page
 * (/demo/emails): the demo itself never sends one. Add new templates here too.
 */
export async function emailGallery(t: Translator, locale: Locale): Promise<GalleryEmail[]> {
  const i18n = { t, locale };
  const url = (path: string) => `${env.NEXT_PUBLIC_APP_URL}${path}`;
  const names = {
    inviter: t("demo.sample.teammate"),
    organization: t("demo.sample.organization"),
  };
  const emails: { id: GalleryEmailId; subject: string; react: React.ReactElement }[] = [
    {
      id: "verify",
      subject: t("emails.verify.subject"),
      react: VerifyEmail({ url: url("/api/auth/verify-email?token=…"), ...i18n }),
    },
    {
      id: "welcome",
      subject: t("emails.welcome.subject", { product: site.name }),
      react: WelcomeEmail({ name: t("demo.sample.you"), url: url("/dashboard"), ...i18n }),
    },
    {
      id: "magicLink",
      subject: t("emails.magicLink.subject"),
      react: MagicLinkEmail({ url: url("/api/auth/magic-link/verify?token=…"), ...i18n }),
    },
    {
      id: "resetPassword",
      subject: t("emails.resetPassword.subject"),
      react: ResetPasswordEmail({ url: url("/reset-password?token=…"), ...i18n }),
    },
    {
      id: "passwordAdded",
      subject: t("emails.passwordAdded.subject"),
      react: PasswordAddedEmail({ url: url("/forgot-password"), ...i18n }),
    },
    {
      id: "accountExists",
      subject: t("emails.accountExists.subject"),
      react: AccountExistsEmail({ url: url("/sign-in"), ...i18n }),
    },
    {
      id: "invitation",
      subject: t("emails.invitation.subject", names),
      react: InvitationEmail({
        inviterName: names.inviter,
        organizationName: names.organization,
        role: t("roles.member"),
        url: url("/accept-invitation/…"),
        ...i18n,
      }),
    },
    {
      id: "invitationAccepted",
      subject: t("notifications.types.invitationAccepted.title", {
        name: names.inviter,
        organization: names.organization,
      }),
      react: NotificationEmail({
        type: "invitationAccepted",
        data: { name: names.inviter, organization: names.organization },
        organizationName: names.organization,
        url: url("/settings/members"),
        unsubscribeUrl: url("/unsubscribe?token=…"),
        ...i18n,
      }),
    },
    {
      id: "paymentFailed",
      subject: t("emails.paymentFailed.subject", { organization: names.organization }),
      react: PaymentFailedEmail({
        organizationName: names.organization,
        url: url("/settings/billing"),
        ...i18n,
      }),
    },
  ];
  return Promise.all(
    emails.map(async ({ id, subject, react }) => ({
      id,
      subject,
      html: (await renderEmail({ to: "", subject, react })).html,
    })),
  );
}
