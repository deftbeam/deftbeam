import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";

import { buttonVariants } from "@/components/ui/button";
import { StartLink } from "@/features/marketing/components/start-link";
import { isSalesPlan, PLANS, type PlanId } from "@/lib/billing/plans";
import { cn } from "@/lib/utils";

/**
 * The start button of each plan card on the public pricing page: sign-up for visitors; for
 * people already signed in, Settings > Billing for paid plans (where they're bought) and the
 * dashboard for the free plan. Plans sold by sales show "Contact sales" instead (PricingPlans).
 * Made here because only the server knows who's visiting; the cards themselves stay put, so
 * their monthly or yearly choice isn't lost when the buttons stream in.
 */
export async function publicStartLinks(): Promise<Partial<Record<PlanId, ReactNode>>> {
  const t = await getTranslations("plans");
  const links: Partial<Record<PlanId, ReactNode>> = {};
  for (const plan of Object.values(PLANS)) {
    if (isSalesPlan(plan.id)) continue;
    links[plan.id] = (
      <StartLink
        signedInHref={plan.price ? "/settings/billing" : "/dashboard"}
        className={cn(
          buttonVariants({ variant: plan.id === "pro" ? "default" : "outline" }),
          // Wraps in a narrow card, like the cards' own buttons (pricing-plans.tsx).
          "h-auto min-h-8 w-full py-1.5 text-center whitespace-normal",
        )}
      >
        {plan.price ? t("startWith", { plan: t(`${plan.id}.name`) }) : t("startFree")}
      </StartLink>
    );
  }
  return links;
}
