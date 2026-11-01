import { CreditCardIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { env } from "@/lib/env";

// Above the plans in a demo: how to pay without paying.
export async function DemoBillingNotice() {
  if (!env.DEMO_MODE) return null;
  const t = await getTranslations("demo.billing");
  return (
    <p className="flex items-start gap-3 rounded-lg border bg-muted/50 p-4 text-sm">
      <CreditCardIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      {t(env.BILLING_PROVIDER === "stripe" ? "stripe" : "other")}
    </p>
  );
}
