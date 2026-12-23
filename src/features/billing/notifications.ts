import "server-only";

import { PaymentFailedEmail } from "@/lib/email/templates/billing-emails";
import { notify } from "@/lib/notifications/server";

/**
 * Tells every owner, admin and billing manager that a payment failed: in the app, and by email in
 * their language.
 */
export async function notifyPaymentFailed(organizationId: string) {
  await notify({
    type: "paymentFailed",
    organizationId,
    to: { permission: { billing: ["view"] } },
    email: ({ t, locale, url, data }) => ({
      subject: t("emails.paymentFailed.subject", { organization: data.organization }),
      react: PaymentFailedEmail({ organizationName: data.organization, url, t, locale }),
    }),
  });
}
