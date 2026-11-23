"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Spinner } from "@/components/ui/spinner";
import { FormMessage } from "@/features/auth/components/form-message";

import { confirmCheckout } from "../actions";

const POLL_MS = 2000;
const GIVE_UP_MS = 60_000;

// Shown after returning from checkout while the plan is still Free: the payment went through,
// but its processing hasn't stored it yet. With the checkout's ID (providers with
// `readCheckout`), it asks for the checkout to be read back from the provider once; either way it
// refreshes the page until the plan shows (the webhook brings it otherwise).
export function CheckoutPending({ checkoutId }: { checkoutId?: string }) {
  const t = useTranslations("billing");
  const router = useRouter();
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    if (!checkoutId) return;
    let cancelled = false;
    void confirmCheckout(checkoutId).then((updated) => {
      if (updated && !cancelled) router.refresh();
    });
    return () => {
      cancelled = true;
    };
  }, [checkoutId, router]);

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
    return <FormMessage tone="warning">{t("pendingTooLong")}</FormMessage>;
  }
  return (
    <FormMessage tone="info">
      <span className="inline-flex items-center gap-2">
        <Spinner /> {t("pending")}
      </span>
    </FormMessage>
  );
}
