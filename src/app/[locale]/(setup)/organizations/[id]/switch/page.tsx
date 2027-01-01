import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { PageSkeleton } from "@/components/page-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { OrganizationPicker } from "@/features/organizations/components/organization-picker";
import { Link } from "@/i18n/navigation";
import { safeCallbackUrl } from "@/lib/auth/callback-url";
import { listOrganizations } from "@/lib/auth/organization";
import { getSession, requireUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("organizations.open");
  return { title: t("title") };
}

// Where ../open sends someone whose email is about another organization than the one they're
// working in. It asks before switching: a link that switched by itself could move someone into
// another of their organizations, and their other tabs with them, unnoticed.
export default function SwitchOrganizationPage(
  props: PageProps<"/[locale]/organizations/[id]/switch">,
) {
  return (
    <Suspense fallback={<PageSkeleton showHeader={false} className="max-w-sm" />}>
      <SwitchOrganization {...props} />
    </Suspense>
  );
}

async function SwitchOrganization({
  params,
  searchParams,
}: PageProps<"/[locale]/organizations/[id]/switch">) {
  const [{ id }, query, user] = await Promise.all([params, searchParams, requireUser()]);
  const to = safeCallbackUrl(typeof query.to === "string" ? query.to : undefined);
  const [session, organizations] = await Promise.all([getSession(), listOrganizations()]);
  const wanted = organizations.find((organization) => organization.id === id);
  const activeId = session?.session.activeOrganizationId;
  // Switched since, in another tab. Rare enough to redirect from here (docs/pitfalls.md).
  if (wanted && activeId === id) redirect(to);

  const t = await getTranslations("organizations.open");
  const active = organizations.find((organization) => organization.id === activeId);
  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>
          <h1 className="font-heading text-xl font-semibold">
            {wanted ? t("inOrganization", { organization: wanted.name }) : t("title")}
          </h1>
        </CardTitle>
        {wanted && (
          <CardDescription>
            {active ? t("workingElsewhere", { current: active.name }) : t("notWorking")}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="grid gap-4">
        {wanted ? (
          <OrganizationPicker organizations={[{ id, name: wanted.name }]} to={to} />
        ) : (
          <>
            {/* The same for one that's gone and one they're not in: neither is named. */}
            <FormMessage tone="error">
              {t.rich("notMember", {
                email: user.email,
                strong: (chunks) => <strong>{chunks}</strong>,
              })}
            </FormMessage>
            <Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>
              {t("toDashboard")}
            </Link>
          </>
        )}
      </CardContent>
    </Card>
  );
}
