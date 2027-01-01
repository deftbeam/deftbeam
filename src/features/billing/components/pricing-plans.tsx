"use client";

import { CheckIcon } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { ContactDialog } from "@/components/contact-dialog";
import { SegmentedControl } from "@/components/segmented-control";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  billableQuantity,
  formatPrice,
  isSalesPlan,
  PLANS,
  type Interval,
  type Plan,
  type PlanId,
  yearlyFreeMonths,
} from "@/lib/billing/plans";
import { sizeUnit } from "@/lib/size";
import { cn } from "@/lib/utils";

import { ShownOrganizationField } from "@/features/organizations/components/shown-organization-field";

import { startCheckout } from "../actions";

/**
 * The plan cards, shared by the public pricing page and Settings > Billing so both always show
 * the same plans and prices (all from src/config/plans.ts). Each card's highlights come
 * from the plan's limits, so they can't drift from what the app enforces.
 *   - "public":  each card shows the start button it's given (publicStartLinks in
 *                ./public-start-links.tsx): sign-up, or into the app for signed-in visitors.
 *   - "billing": owners and billing managers get checkout buttons; the plan in use is marked (a
 *                granted one over the subscription's, which is still marked as the subscription).
 * Plans sold by your sales team (SALES_PLAN_IDS) show "Contact sales" instead of a price.
 */
/**
 * A card's button: full width, and its text wraps in a narrow card (four plans side by side, a
 * longer language) instead of running out of it.
 */
const CARD_BUTTON = "h-auto min-h-8 w-full py-1.5 text-center whitespace-normal";

export function PricingPlans(
  props:
    | {
        mode: "public";
        /** Each plan's start button, made on the server with StartLink. See publicStartLinks(). */
        startLinks: Partial<Record<PlanId, React.ReactNode>>;
      }
    | {
        mode: "billing";
        /** The subscription's plan ("free" without one): what checkout changes from. */
        currentPlan: PlanId;
        /**
         * A plan given by hand that applies over the subscription until it ends, or null. Its card
         * is the one marked current, says nothing is charged for it, and has the primary button:
         * subscribing keeps the plan once the grant ends.
         */
        grantedPlan: PlanId | null;
        /** The subscription's billing interval; the other interval of that plan can be switched to. */
        currentInterval: Interval | null;
        /** Those with `billing: manage` (owners, billing managers) can buy. */ canManage: boolean;
        /** The free days a checkout for each plan starts with (`trialDaysFor()`). */
        freeDays: Record<PlanId, number>;
        /** Members today: a per-member plan's card shows what they'd be billed for. */
        members: number;
      },
) {
  const t = useTranslations("plans");
  const locale = useLocale();
  const format = useFormatter();
  // Subscribers start on their own interval, so the current plan's card shows what they pay.
  const [interval, setBillingInterval] = useState<Interval>(
    (props.mode === "billing" && props.currentInterval) || "monthly",
  );
  // Trials are only for organizations that never subscribed; public visitors haven't.
  const freeDays = (plan: Plan) =>
    props.mode === "public" ? plan.trialDays : props.freeDays[plan.id];
  const pricePer = (plan: Plan) =>
    plan.pricing === "perMember"
      ? t(interval === "monthly" ? "perMemberPerMonth" : "perMemberPerYear")
      : t(interval === "monthly" ? "perMonth" : "perYear");
  const formatSize = (bytes: number) => {
    const { value, unit } = sizeUnit(bytes);
    return format.number(value, { style: "unit", unit, maximumFractionDigits: 1 });
  };
  const plans = Object.values(PLANS);
  // In Settings > Billing the next plan up is the one step most people take, so it gets the one
  // primary button (the others are outline) and, on phones, the first place: the card above the
  // plans already shows the current one. With a plan given by hand that step is keeping it, not
  // buying the smaller one after the subscription's.
  const grantedPlan =
    props.mode === "billing" && props.grantedPlan ? PLANS[props.grantedPlan] : null;
  const canBuy = (plan: Plan) => plan.price !== null && !isSalesPlan(plan.id);
  const nextPlanId =
    props.mode !== "billing"
      ? undefined
      : grantedPlan
        ? canBuy(grantedPlan)
          ? grantedPlan.id
          : undefined
        : plans.slice(plans.findIndex((plan) => plan.id === props.currentPlan) + 1).find(canBuy)
            ?.id;
  const highlights = (plan: Plan) => [
    Number.isFinite(plan.limits.members)
      ? t("members", { count: plan.limits.members })
      : t("unlimitedMembers"),
    Number.isFinite(plan.limits.projects)
      ? t("projects", { count: plan.limits.projects })
      : t("unlimitedProjects"),
    // Plans without file storage (a limit of 0) don't advertise it.
    ...(plan.limits.storageMb > 0
      ? [t("storage", { size: formatSize(plan.limits.storageMb * 1024 * 1024) })]
      : []),
    t(`support.${plan.support}`),
  ];

  return (
    <div className="grid gap-6">
      <div className="flex justify-center">
        <SegmentedControl
          label={t("intervalLabel")}
          value={interval}
          onValueChange={setBillingInterval}
          options={[
            { value: "monthly", label: t("monthly") },
            { value: "yearly", label: t("yearly", { months: yearlyFreeMonths() }) },
          ]}
        />
      </div>

      <div className={cn("grid gap-4 md:grid-cols-3", plans.length > 3 && "lg:grid-cols-4")}>
        {plans.map((plan) => {
          const sales = isSalesPlan(plan.id);
          // The subscription's plan: checkout offers every other one (and its other interval).
          const isCurrent = props.mode === "billing" && plan.id === props.currentPlan;
          // The plan the organization uses now, which the page's first card also names.
          const inUse =
            props.mode === "billing" && plan.id === (props.grantedPlan ?? props.currentPlan);
          const granted = plan.id === grantedPlan?.id;
          // The organization already has all this plan gives, so there's nothing to try: the days
          // before the first payment are offered as free days, not as a trial.
          const coveredByGrant = grantedPlan !== null && plan.rank <= grantedPlan.rank;
          // Under a grant, a paid subscription goes on underneath it; the free plan isn't one.
          const subscriptionUnderGrant =
            props.mode === "billing" &&
            props.grantedPlan !== null &&
            isCurrent &&
            !granted &&
            plan.id !== "free";
          const otherInterval =
            props.mode === "billing" &&
            isCurrent &&
            props.currentInterval !== null &&
            props.currentInterval !== interval;
          const name = t(`${plan.id}.name`);
          return (
            <Card
              key={plan.id}
              role="region"
              aria-label={t("regionLabel", { plan: name })}
              className={cn(
                // Card draws its edge with a ring, not a border, so the current plan is marked with one.
                inUse && "ring-2 ring-primary",
                plan.id === nextPlanId && "max-md:order-first",
              )}
            >
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center justify-between gap-2">
                  {name}
                  {inUse && <Badge>{t(granted ? "grantedPlan" : "currentPlan")}</Badge>}
                  {subscriptionUnderGrant && (
                    <Badge variant="secondary">{t("subscribedPlan")}</Badge>
                  )}
                </CardTitle>
                <CardDescription>{t(`${plan.id}.description`)}</CardDescription>
              </CardHeader>
              <CardContent className="grid flex-1 content-start gap-4">
                {sales ? (
                  <p className="text-3xl font-semibold tracking-tight">{t("customPricing")}</p>
                ) : (
                  <p>
                    <span className="text-3xl font-semibold tracking-tight tabular-nums">
                      {formatPrice(plan.price?.[interval] ?? 0, locale)}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {plan.price ? pricePer(plan) : t("forever")}
                    </span>
                  </p>
                )}
                {/* Checkout bills a per-member plan for every member, so the total is shown
                    before it rather than first appearing as a quantity there. */}
                {props.mode === "billing" &&
                  !sales &&
                  plan.pricing === "perMember" &&
                  plan.price && (
                    <p className="text-sm text-muted-foreground" data-testid={`total-${plan.id}`}>
                      {t("perMemberTotal", {
                        total: formatPrice(
                          plan.price[interval] * billableQuantity(plan, props.members),
                          locale,
                        ),
                        interval,
                        count: billableQuantity(plan, props.members),
                      })}
                    </p>
                  )}
                {granted && canBuy(plan) && (
                  <p className="text-sm text-muted-foreground">{t("grantedPrice")}</p>
                )}
                {canBuy(plan) && freeDays(plan) > 0 && (
                  <Badge variant="secondary" className="w-fit">
                    {t(coveredByGrant ? "firstDaysFree" : "trial", { days: freeDays(plan) })}
                  </Badge>
                )}
                <ul className="grid gap-2 text-sm">
                  {highlights(plan).map((highlight) => (
                    <li key={highlight} className="flex items-center gap-2">
                      <CheckIcon className="size-4 text-primary" aria-hidden />
                      {highlight}
                    </li>
                  ))}
                </ul>
              </CardContent>

              {sales && (props.mode === "public" || (props.canManage && !isCurrent)) && (
                <CardFooter>
                  <ContactDialog
                    subject={t("contactSalesSubject", { plan: name })}
                    render={<Button type="button" variant="outline" className={CARD_BUTTON} />}
                  >
                    {t("contactSales")}
                  </ContactDialog>
                </CardFooter>
              )}

              {props.mode === "public" && !sales && (
                <CardFooter>{props.startLinks[plan.id]}</CardFooter>
              )}

              {props.mode === "billing" &&
                props.canManage &&
                canBuy(plan) &&
                (!isCurrent || otherInterval) && (
                  <CardFooter>
                    <form action={startCheckout} className="w-full">
                      <ShownOrganizationField />
                      <input type="hidden" name="plan" value={plan.id} />
                      <input type="hidden" name="interval" value={interval} />
                      <SubmitButton
                        variant={plan.id === nextPlanId && !otherInterval ? "default" : "outline"}
                        className={CARD_BUTTON}
                      >
                        {otherInterval
                          ? t("switchInterval", { interval })
                          : coveredByGrant && props.currentPlan === "free"
                            ? t(granted ? "subscribeToKeep" : "subscribeTo", { plan: name })
                            : freeDays(plan) > 0
                              ? t("startTrial", { plan: name, days: freeDays(plan) })
                              : t(props.currentPlan === "free" ? "upgradeTo" : "switchTo", {
                                  plan: name,
                                })}
                      </SubmitButton>
                    </form>
                  </CardFooter>
                )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
