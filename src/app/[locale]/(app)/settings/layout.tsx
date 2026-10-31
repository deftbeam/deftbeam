import { useTranslations } from "next-intl";

import { SettingsNav } from "@/features/shell/components/settings-nav";

export default function SettingsLayout({ children }: LayoutProps<"/[locale]/settings">) {
  const t = useTranslations("settings");
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <h1 className="font-heading text-2xl font-semibold">{t("title")}</h1>
      <SettingsNav />
      {children}
    </div>
  );
}
