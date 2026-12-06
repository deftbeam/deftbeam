import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { AuthCard } from "@/features/auth/components/auth-card";
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";
import { formCaptcha } from "@/lib/auth/captcha/widget";
import { NOT_INDEXED } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.forgotPassword");
  return { title: t("title"), robots: NOT_INDEXED };
}

export default async function ForgotPasswordPage() {
  const t = await getTranslations("auth.forgotPassword");
  return (
    <AuthCard title={t("title")} description={t("description")}>
      {/* The server's bot check is only known at request time. */}
      <Suspense>
        <Form />
      </Suspense>
    </AuthCard>
  );
}

async function Form() {
  return <ForgotPasswordForm captcha={await formCaptcha()} />;
}
