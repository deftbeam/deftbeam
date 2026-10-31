import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { AuthCard } from "@/features/auth/components/auth-card";
import { FormMessage } from "@/features/auth/components/form-message";
import { UnsubscribeForm } from "@/features/notifications/components/unsubscribe-form";
import { env } from "@/lib/env";
import { readUnsubscribeToken } from "@/lib/notifications/unsubscribe";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notifications.unsubscribe");
  // Reached only from emails; each address carries someone's token.
  return { title: t("title"), robots: { index: false, follow: false } };
}

// Public on purpose: unsubscribe links must work without signing in (see
// src/lib/notifications/unsubscribe.ts).
export default async function UnsubscribePage({
  searchParams,
}: PageProps<"/[locale]/unsubscribe">) {
  const t = await getTranslations("notifications.unsubscribe");
  return (
    <AuthCard title={t("title")}>
      {/* The token is in the URL, known only at request time. */}
      <Suspense>
        <Unsubscribe searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function Unsubscribe({
  searchParams,
}: {
  searchParams: PageProps<"/[locale]/unsubscribe">["searchParams"];
}) {
  const { token } = await searchParams;
  const target = readUnsubscribeToken(env.BETTER_AUTH_SECRET, token);
  if (typeof token !== "string" || !target) {
    const t = await getTranslations("notifications.unsubscribe");
    return <FormMessage tone="error">{t("invalid")}</FormMessage>;
  }
  const t = await getTranslations("notifications.types");
  return <UnsubscribeForm token={token} typeLabel={t(`${target.type}.label`)} />;
}
