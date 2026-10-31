import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { AuthCard } from "@/features/auth/components/auth-card";
import { SignInForm } from "@/features/auth/components/sign-in-form";
import { socialButtons } from "@/lib/auth/providers";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.signIn");
  return { title: t("title") };
}

export default async function SignInPage() {
  const t = await getTranslations("auth.signIn");
  return (
    <AuthCard title={t("title")} description={t("description")}>
      {/* The form reads ?callbackUrl and the server's sign-in providers, both only known at
          request time. */}
      <Suspense>
        <Form />
      </Suspense>
    </AuthCard>
  );
}

async function Form() {
  return <SignInForm providers={await socialButtons()} />;
}
