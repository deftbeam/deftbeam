import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { PageSkeleton } from "@/components/page-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { InvitationActions } from "@/features/organizations/components/invitation-actions";
import { Link } from "@/i18n/navigation";
import { getInvitationForCurrentUser } from "@/lib/auth/invitations";
import { ownRoleLabel, topRole } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("organizations.invitation");
  return { title: t("metaTitle") };
}

// The link in invitation emails. Signed-out visitors are sent to sign in (or sign up) first by
// src/proxy.ts and come back here afterwards.
// The page's content reads the session and data, so it streams in behind a placeholder and
// navigations to this page stay instant.
export default function AcceptInvitationPage(props: PageProps<"/[locale]/accept-invitation/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton showHeader={false} className="max-w-sm" />}>
      <AcceptInvitation {...props} />
    </Suspense>
  );
}

async function AcceptInvitation({ params }: PageProps<"/[locale]/accept-invitation/[id]">) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  const lookup = await getInvitationForCurrentUser(id);
  const t = await getTranslations("organizations.invitation");
  const ownRole = lookup.status === "ok" ? ownRoleLabel(lookup.invitation.role) : null;

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>
          <h1 className="font-heading text-xl font-semibold">
            {lookup.status === "ok"
              ? t("join", { organization: lookup.invitation.organizationName })
              : t("title")}
          </h1>
        </CardTitle>
        {lookup.status === "ok" && (
          <CardDescription>
            {ownRole
              ? t("invitedYouOwnRole", { inviter: lookup.invitation.inviterEmail, role: ownRole })
              : t("invitedYou", {
                  inviter: lookup.invitation.inviterEmail,
                  role: topRole(lookup.invitation.role),
                })}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="grid gap-4">
        {lookup.status === "ok" && <InvitationActions invitationId={lookup.invitation.id} />}
        {lookup.status === "wrong-recipient" && (
          <FormMessage tone="error">
            {t.rich("wrongRecipient", {
              email: user.email,
              strong: (chunks) => <strong>{chunks}</strong>,
            })}
          </FormMessage>
        )}
        {lookup.status === "invalid" && <FormMessage tone="error">{t("invalid")}</FormMessage>}
        {lookup.status !== "ok" && (
          <Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>
            {t("toDashboard")}
          </Link>
        )}
      </CardContent>
    </Card>
  );
}
