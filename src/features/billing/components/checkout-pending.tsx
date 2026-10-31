"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Spinner } from "@/components/ui/spinner";
import { FormMessage } from "@/features/auth/components/form-message";

const POLL_MS = 2000;
const GIVE_UP_MS = 60_000;

// Shown after returning from checkout while the plan is still Free: the payment went through,
// but the provider's webhook (the only thing that changes the plan) hasn't arrived yet.
// Refreshes the page until it does.
export function CheckoutPending() {
  const t = useTranslations("billing");
  const router = useRouter();
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - started > GIVE_UP_MS) {
        clearInterval(timer);
        setGaveUp(true);
        return;
      }
      router.refresh();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [router]);

  if (gaveUp) {
    return <FormMessage tone="error">{t("pendingTooLong")}</FormMessage>;
  }
  return (
    <FormMessage tone="success">
      <span className="inline-flex items-center gap-2">
        <Spinner /> {t("pending")}
      </span>
    </FormMessage>
  );
}
