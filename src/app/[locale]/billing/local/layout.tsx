import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { localBillingTools } from "@/lib/billing/server";

// Signed-in pages stay out of search results.
export const metadata: Metadata = { robots: { index: false, follow: false } };

// Pretend checkout and customer portal for BILLING_PROVIDER=local. With Stripe, these pages
// don't exist; Stripe hosts the real ones.
export default function LocalBillingLayout({ children }: LayoutProps<"/[locale]/billing/local">) {
  const t = useTranslations("billing.local");
  if (!localBillingTools()) notFound();

  return (
    <main className="flex flex-1 items-start justify-center px-4 py-16">
      <div className="grid w-full max-w-md gap-4">
        <p className="rounded-md border border-dashed px-3 py-2 text-center text-xs text-muted-foreground">
          {t("testMode")}
        </p>
        <Suspense fallback={<Skeleton className="h-72 w-full" />}>{children}</Suspense>
      </div>
    </main>
  );
}
