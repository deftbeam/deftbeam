import { ActionEmail } from "./action-email";
import { emailBasics, type Translated } from "./auth-emails";

export function PaymentFailedEmail({
  organizationName,
  url,
  ...i18n
}: {
  organizationName: string;
  url: string;
} & Translated) {
  const { t } = i18n;
  const values = { organization: organizationName };
  return (
    <ActionEmail
      {...emailBasics(i18n)}
      preview={t("emails.paymentFailed.preview", values)}
      heading={t("emails.paymentFailed.heading")}
      body={t("emails.paymentFailed.body", values)}
      actionLabel={t("emails.paymentFailed.action")}
      actionUrl={url}
      footnote={t("emails.paymentFailed.footnote")}
    />
  );
}
