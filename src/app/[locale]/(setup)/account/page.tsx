import { DownloadIcon } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { site } from "@/config/site";
import { ChangePasswordForm } from "@/features/account/components/change-password-form";
import { DeleteAccountButton } from "@/features/account/components/delete-account-button";
import { ProfileForm } from "@/features/account/components/profile-form";
import { SetPasswordForm } from "@/features/account/components/set-password-form";
import { accountProfileFields, accountSections } from "@/features/extensions";
import { NotificationPreferences } from "@/features/notifications/components/notification-preferences";
import { getPreferences } from "@/features/notifications/queries";
import { isDemoVisitor } from "@/lib/auth/demo/sandbox";
import { hasPassword, requireUser, signedInRecently } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: t("title") };
}

// Account settings belong to the person, not an organization, so this page lives outside the
// organization area and works even for someone who has no organization.

// The page's content reads the session and data, so it streams in behind a placeholder and
// navigations to this page stay instant.
export default function AccountPage(props: PageProps<"/[locale]/account">) {
  return (
    <Suspense fallback={<PageSkeleton className="max-w-2xl" />}>
      <Account {...props} />
    </Suspense>
  );
}

async function Account({ searchParams }: PageProps<"/[locale]/account">) {
  const [user, withPassword, { password: passwordParam }] = await Promise.all([
    requireUser(),
    hasPassword(),
    searchParams,
  ]);
  // SetPasswordForm comes back here after adding one; the notice shows above the change form.
  const passwordJustSet = withPassword && passwordParam === "set";
  const [t, tn, preferences] = await Promise.all([
    getTranslations("account"),
    getTranslations("notifications.preferences"),
    getPreferences(user.id),
  ]);
  const sections = [
    { id: "profile", label: t("profile") },
    { id: "password", label: t("password") },
    { id: "notifications", label: tn("title") },
    { id: "data", label: t("data") },
    { id: "delete", label: t("delete") },
  ];

  return (
    <div className="grid w-full max-w-2xl gap-6">
      <div className="grid gap-2">
        <PageHeader backHref="/dashboard" backLabel={t("back")} title={t("title")} />
        {/* The page is long on a phone; these jump to each section. */}
        <nav aria-label={t("sectionsLabel")}>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {sections.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  {section.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <Card id="profile" className="scroll-mt-6">
        <CardHeader>
          <CardTitle>{t("profile")}</CardTitle>
          <CardDescription>{t("profileDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6">
          {accountProfileFields.map((Field, index) => (
            <Field key={index} />
          ))}
          <ProfileForm name={user.name} email={user.email} />
        </CardContent>
      </Card>

      <Card id="password" className="scroll-mt-6">
        <CardHeader>
          <CardTitle>{t("password")}</CardTitle>
          {!withPassword && <CardDescription>{t("noPassword")}</CardDescription>}
        </CardHeader>
        <CardContent className="grid gap-4">
          {passwordJustSet && <FormMessage tone="success">{t("passwordSet")}</FormMessage>}
          {withPassword ? (
            <ChangePasswordForm />
          ) : (await signedInRecently()) ? (
            <SetPasswordForm />
          ) : (
            // Said before anything is typed; setFirstPassword() is what refuses it.
            <p className="text-sm text-muted-foreground">{t("setPasswordSignInAgain")}</p>
          )}
        </CardContent>
      </Card>

      <Card id="notifications" className="scroll-mt-6">
        <CardHeader>
          <CardTitle>{tn("title")}</CardTitle>
          <CardDescription>{tn("description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <NotificationPreferences preferences={preferences} />
        </CardContent>
      </Card>

      {accountSections.map((Section, index) => (
        <Section key={index} />
      ))}

      <Card id="data" className="scroll-mt-6">
        <CardHeader>
          <CardTitle>{t("data")}</CardTitle>
          <CardDescription>{t("dataDescription", { product: site.name })}</CardDescription>
        </CardHeader>
        <CardContent>
          {/* A file download, so a plain link: the browser saves what the route streams. */}
          <a href="/api/account/export" download className={buttonVariants({ variant: "outline" })}>
            <DownloadIcon /> {t("downloadData")}
          </a>
        </CardContent>
      </Card>

      <Card id="delete" className="scroll-mt-6 border-destructive/40">
        <CardHeader>
          <CardTitle>{t("delete")}</CardTitle>
          <CardDescription>{t("deleteHint")}</CardDescription>
        </CardHeader>
        <CardContent>
          {/* A demo visitor has a password too, but nobody knows it. */}
          <DeleteAccountButton hasPassword={withPassword && !(await isDemoVisitor(user.id))} />
        </CardContent>
      </Card>
    </div>
  );
}
