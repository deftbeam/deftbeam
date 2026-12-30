import { site } from "@/config/site";
import { LANGUAGE_TAGS, type Locale } from "@/i18n/routing";
import type { Translator } from "@/i18n/translator";

import { ActionEmail } from "./action-email";

// Each email takes a translator for the recipient's language (getTranslator in src/i18n).
type Translated = { t: Translator; locale: Locale };

function common({ t, locale }: Translated) {
  return { lang: LANGUAGE_TAGS[locale], pasteLink: t("emails.pasteLink") };
}

export function VerifyEmail({ url, ...i18n }: { url: string } & Translated) {
  const { t } = i18n;
  return (
    <ActionEmail
      {...common(i18n)}
      preview={t("emails.verify.preview")}
      heading={t("emails.verify.heading")}
      body={t("emails.verify.body")}
      actionLabel={t("emails.verify.action")}
      actionUrl={url}
      footnote={t("emails.verify.footnote")}
    />
  );
}

export function ResetPasswordEmail({ url, ...i18n }: { url: string } & Translated) {
  const { t } = i18n;
  return (
    <ActionEmail
      {...common(i18n)}
      preview={t("emails.resetPassword.preview")}
      heading={t("emails.resetPassword.heading")}
      body={t("emails.resetPassword.body")}
      actionLabel={t("emails.resetPassword.action")}
      actionUrl={url}
      footnote={t("emails.resetPassword.footnote")}
    />
  );
}

/** An account that had no password got one, so the owner notices if it wasn't them. */
export function PasswordAddedEmail({ url, ...i18n }: { url: string } & Translated) {
  const { t } = i18n;
  return (
    <ActionEmail
      {...common(i18n)}
      preview={t("emails.passwordAdded.subject")}
      heading={t("emails.passwordAdded.subject")}
      body={t("emails.passwordAdded.body", { product: site.name })}
      actionLabel={t("emails.passwordAdded.action")}
      actionUrl={url}
      footnote={t("emails.passwordAdded.footnote")}
    />
  );
}

export function AccountExistsEmail({ url, ...i18n }: { url: string } & Translated) {
  const { t } = i18n;
  return (
    <ActionEmail
      {...common(i18n)}
      preview={t("emails.accountExists.preview", { product: site.name })}
      heading={t("emails.accountExists.heading")}
      body={t("emails.accountExists.body")}
      actionLabel={t("emails.accountExists.action")}
      actionUrl={url}
      footnote={t("emails.accountExists.footnote")}
    />
  );
}

export function MagicLinkEmail({ url, ...i18n }: { url: string } & Translated) {
  const { t } = i18n;
  return (
    <ActionEmail
      {...common(i18n)}
      preview={t("emails.magicLink.preview")}
      heading={t("emails.magicLink.heading", { product: site.name })}
      body={t("emails.magicLink.body")}
      actionLabel={t("emails.magicLink.action")}
      actionUrl={url}
      footnote={t("emails.magicLink.footnote")}
    />
  );
}

export function WelcomeEmail({ name, url, ...i18n }: { name: string; url: string } & Translated) {
  const { t } = i18n;
  return (
    <ActionEmail
      {...common(i18n)}
      preview={t("emails.welcome.preview", { product: site.name })}
      heading={t("emails.welcome.heading", { name })}
      body={t("emails.welcome.body")}
      actionLabel={t("emails.welcome.action")}
      actionUrl={url}
      footnote={t("emails.welcome.footnote")}
    />
  );
}

export { common as emailBasics, type Translated };
