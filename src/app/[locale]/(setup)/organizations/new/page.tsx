import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/page-skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CreateOrganizationForm } from "@/features/organizations/components/create-organization-form";
import { OrganizationPicker } from "@/features/organizations/components/organization-picker";
import { listOrganizations } from "@/lib/auth/organization";
import { requireUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("organizations.new");
  return { title: t("title") };
}

// Where users land without an active organization (first sign-in, or after leaving or deleting
// one), and where the organization switcher's "Create organization" item points.
// The page's content reads the session and data, so it streams in behind a placeholder and
// navigations to this page stay instant.
export default function NewOrganizationPage() {
  return (
    <Suspense fallback={<PageSkeleton showHeader={false} className="max-w-sm" />}>
      <NewOrganization />
    </Suspense>
  );
}

async function NewOrganization() {
  await requireUser();
  const organizations = await listOrganizations();
  const t = await getTranslations("organizations.new");

  return (
    <div className="grid w-full max-w-sm gap-6">
      <Card>
        <CardHeader>
          <CardTitle>
            <h1 className="font-heading text-xl font-semibold">{t("title")}</h1>
          </CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <CreateOrganizationForm />
        </CardContent>
      </Card>

      {organizations.length > 0 && (
        <section className="grid gap-3">
          <h2 className="text-sm font-medium text-muted-foreground">{t("openExisting")}</h2>
          <OrganizationPicker organizations={organizations.map(({ id, name }) => ({ id, name }))} />
        </section>
      )}
    </div>
  );
}
