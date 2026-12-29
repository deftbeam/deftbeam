import { getTranslations } from "next-intl/server";

import { ContactDialog } from "@/components/contact-dialog";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { isSalesPlan, PLANS, type Limits, type Plan } from "@/lib/billing/plans";

/**
 * The way past a limit of the organization's plan: "Contact sales" when the next plan with more is
 * sold by your sales team, or the plan it's on already is; otherwise the plans to choose from.
 * Nothing when no plan has more.
 */
export async function UpgradeAction({ feature, plan }: { feature: keyof Limits; plan: Plan }) {
  const t = await getTranslations("plans");
  const [bigger] = Object.values(PLANS)
    .filter(({ limits }) => limits[feature] > plan.limits[feature])
    .sort((a, b) => a.rank - b.rank);
  const next = bigger ?? (isSalesPlan(plan.id) ? plan : null);
  if (!next) return null;
  const className = buttonVariants({ variant: "outline", className: "w-fit" });
  const name = t(`${next.id}.name`);
  if (isSalesPlan(next.id)) {
    return (
      <ContactDialog
        subject={t("contactSalesSubject", { plan: name })}
        render={<button type="button" className={className} />}
      >
        {t("contactSales")}
      </ContactDialog>
    );
  }
  return (
    <Link href="/settings/billing" className={className}>
      {t("seePlans")}
    </Link>
  );
}
