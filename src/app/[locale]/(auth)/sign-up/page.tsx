import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { AuthCard } from "@/features/auth/components/auth-card";
import { SignUpForm } from "@/features/auth/components/sign-up-form";
import { DemoAuthCard } from "@/features/demo/components/demo-auth-card";
import { formCaptcha } from "@/lib/auth/captcha-widget";
import { socialButtons } from "@/lib/auth/providers";
import { sendSignedInVisitorOn } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { NOT_INDEXED } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.signUp");
  return { title: t("title"), robots: NOT_INDEXED };
}

export default async function SignUpPage({ searchParams }: PageProps<"/[locale]/sign-up">) {
  if (env.DEMO_MODE) return <DemoAuthCard />;
  const t = await getTranslations("auth.signUp");
  return (
    <AuthCard title={t("title")} description={t("description")}>
      {/* The form reads ?callbackUrl, the server's sign-in providers and its bot check, all only
          known at request time. */}
      <Suspense>
        <Form searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function Form({
  searchParams,
}: {
  searchParams: PageProps<"/[locale]/sign-up">["searchParams"];
}) {
  await sendSignedInVisitorOn((await searchParams).callbackUrl);
  const [providers, captcha] = await Promise.all([socialButtons(), formCaptcha()]);
  return <SignUpForm providers={providers} captcha={captcha} />;
}
