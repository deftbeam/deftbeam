import { getTranslations } from "next-intl/server";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { site } from "@/config/site";
import { analyticsEnabled } from "@/lib/analytics";
import { hasOptedOut } from "@/lib/analytics/server";
import { requireUser } from "@/lib/auth/session";
import { env } from "@/lib/env";

import { AnalyticsPreferenceForm } from "./analytics-preference-form";

/** The "Usage analytics" section of /account (listed in accountSections); nothing while it's off. */
export async function AnalyticsPreference() {
  if (!analyticsEnabled(env)) return null;
  const user = await requireUser();
  const [t, optedOut] = await Promise.all([getTranslations("analytics"), hasOptedOut(user.id)]);
  return (
    <Card id="analytics" className="scroll-mt-6">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description", { product: site.name })}</CardDescription>
      </CardHeader>
      <CardContent>
        <AnalyticsPreferenceForm include={!optedOut} />
      </CardContent>
    </Card>
  );
}
