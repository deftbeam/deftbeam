import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { AuthCard } from "@/features/auth/components/auth-card";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";
import { NOT_INDEXED } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.resetPassword");
  return { title: t("title"), robots: NOT_INDEXED };
}

export default async function ResetPasswordPage() {
  const t = await getTranslations("auth.resetPassword");
  return (
    <AuthCard title={t("title")}>
      {/* The form reads the reset token from the URL, known only at request time. */}
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </AuthCard>
  );
}
