import { useTranslations } from "next-intl";
import { Suspense } from "react";

import { organizationSettingsLinks } from "@/features/extensions";
import { SettingsNav, type SettingsLink } from "@/features/shell/components/settings-nav";

export default function SettingsLayout({ children }: LayoutProps<"/[locale]/settings">) {
  const t = useTranslations("settings");
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <h1 className="font-heading text-2xl font-semibold">{t("title")}</h1>
      {/* Links other features add may depend on the member's role, read from the session. */}
      <Suspense fallback={<SettingsNav />}>
        <CurrentSettingsNav />
      </Suspense>
      {children}
    </div>
  );
}

async function CurrentSettingsNav() {
  const links = await Promise.all(organizationSettingsLinks.map((link) => link()));
  return <SettingsNav extraLinks={links.filter((link): link is SettingsLink => link !== null)} />;
}
