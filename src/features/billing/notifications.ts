import "server-only";

import { eq, inArray, and } from "drizzle-orm";

import { localeOf } from "@/i18n/locale";
import { getPathname } from "@/i18n/navigation";
import { getTranslator } from "@/i18n/translator";
import { db } from "@/lib/db";
import { member, organization, user } from "@/lib/db/schema";
import { sendEmail } from "@/lib/email/send";
import { PaymentFailedEmail } from "@/lib/email/templates/billing-emails";
import { env } from "@/lib/env";

/** Emails every owner and admin of the organization that a payment failed, each in their language. */
export async function notifyPaymentFailed(organizationId: string) {
  const recipients = await db
    .select({ email: user.email, locale: user.locale, organizationName: organization.name })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(
      and(eq(member.organizationId, organizationId), inArray(member.role, ["owner", "admin"])),
    );

  await Promise.all(
    recipients.map(async (recipient) => {
      const { email, organizationName } = recipient;
      const locale = localeOf(recipient);
      const t = await getTranslator(locale);
      const path = getPathname({ href: "/settings/billing", locale });
      await sendEmail({
        to: email,
        subject: t("emails.paymentFailed.subject", { organization: organizationName }),
        react: PaymentFailedEmail({
          organizationName,
          url: `${env.NEXT_PUBLIC_APP_URL}${path}`,
          t,
          locale,
        }),
      }).catch((error) => console.error(`[email] payment-failed email to ${email} failed`, error));
    }),
  );
}
