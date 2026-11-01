import { getTranslations } from "next-intl/server";

import { AuthCard } from "@/features/auth/components/auth-card";

import { StartDemoButton } from "./start-demo-button";

// What the sign-in and sign-up pages show in a demo: accounts aren't a thing there, sandboxes are.
export async function DemoAuthCard() {
  const t = await getTranslations("demo.auth");
  return (
    <AuthCard title={t("title")} description={t("description")}>
      <StartDemoButton />
    </AuthCard>
  );
}
