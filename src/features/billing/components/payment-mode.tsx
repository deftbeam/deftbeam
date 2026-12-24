import { FlaskConicalIcon, LockIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { billingEnabled, billingProvider } from "@/lib/billing/server";

/**
 * Whether paying here moves real money, for next to every button that leads to a payment. A test
 * or sandbox deployment stands out in amber, so nobody mistakes it for the real one or tries a
 * real card; a live one gets a quiet line, since a warning there would only scare buyers off.
 */
export async function PaymentMode() {
  if (!billingEnabled()) return null;
  const { id: provider, testMode } = billingProvider();
  const t = await getTranslations("billing.paymentMode");
  if (!testMode) {
    return (
      <p
        className="flex items-center gap-2 text-sm text-muted-foreground"
        data-testid="payment-mode"
      >
        <LockIcon className="size-4 shrink-0" aria-hidden />
        {t("live", { provider })}
      </p>
    );
  }
  return (
    // A slot of its own: it isn't a form's message, which tests find by `data-slot="alert"`.
    <Alert variant="warning" role="note" data-slot="payment-mode" data-testid="payment-mode">
      <FlaskConicalIcon aria-hidden />
      <AlertDescription>
        {t.rich("test", {
          provider,
          strong: (chunks) => <strong className="font-semibold">{chunks}</strong>,
        })}
      </AlertDescription>
    </Alert>
  );
}
