"use client";

import { ExternalLinkIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, type ReactNode } from "react";

import { useShownOrganization } from "@/features/organizations/components/shown-organization-field";
import { useRouter } from "@/i18n/navigation";

/**
 * Opens the payment provider's customer portal in a new tab: not every portal has a link back to
 * the app (Paddle's has none, and Stripe's may show none), so the app stays open beside it. Back in this
 * tab, the page is read again, as the plan may have changed there.
 */
export function PortalLink({ className, children }: { className?: string; children: ReactNode }) {
  const t = useTranslations("common");
  const router = useRouter();
  const shownId = useShownOrganization();

  const opened = useRef(false);

  useEffect(() => {
    function onReturn() {
      if (!opened.current || document.visibilityState !== "visible") return;
      opened.current = false;
      router.refresh();
    }
    document.addEventListener("visibilitychange", onReturn);
    return () => document.removeEventListener("visibilitychange", onReturn);
  }, [router]);

  return (
    // A plain link: next/link would prefetch the address, and each visit makes a portal session.
    <a
      href={`/api/billing/portal${shownId ? `?organization=${shownId}` : ""}`}
      target="_blank"
      rel="noopener"
      className={className}
      onClick={() => {
        opened.current = true;
      }}
    >
      {children}
      <ExternalLinkIcon aria-hidden />
      <span className="sr-only">{t("opensInNewTab")}</span>
    </a>
  );
}
