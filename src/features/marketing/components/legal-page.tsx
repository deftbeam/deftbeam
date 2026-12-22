import { TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/**
 * Layout for legal documents. The notice is deliberate: these pages ship as placeholders, and
 * the warning stays visible until you replace the content with documents reviewed for your
 * business and the places you operate. Once you have, take the page's path out of
 * PLACEHOLDER_LEGAL_PAGES (../legal.ts), which also lets search engines list it.
 */
export function LegalPage({
  title,
  updated,
  placeholder,
  children,
}: {
  title: string;
  /** The date the document was last changed; omit while it's a placeholder. */
  updated?: string;
  placeholder?: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations("marketing.legal");
  return (
    <article className="mx-auto grid max-w-3xl gap-6 px-4 py-16 sm:px-6">
      <header className="grid gap-2">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">
          {t("lastUpdated", { date: updated ?? t("dateTbd") })}
        </p>
      </header>
      {placeholder && (
        <Alert>
          <TriangleAlertIcon />
          <AlertTitle>{t("placeholderTitle")}</AlertTitle>
          <AlertDescription>{t("placeholderBody")}</AlertDescription>
        </Alert>
      )}
      <div className="grid gap-6 text-sm leading-6 [&_h2]:font-heading [&_h2]:text-lg [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </div>
    </article>
  );
}
