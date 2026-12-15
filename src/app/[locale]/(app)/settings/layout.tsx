import { useTranslations } from "next-intl";
import { Suspense } from "react";

import { organizationSettingsLinks } from "@/features/extensions";
import {
  SettingsHeading,
  SettingsNav,
  type SettingsLink,
} from "@/features/shell/components/settings-nav";

export default function SettingsLayout({ children }: LayoutProps<"/[locale]/settings">) {
  const t = useTranslations("settings");
  return (
    // minmax(0, 1fr): a plain grid column grows to its widest child, so on a phone a long tab row
    // or a wide table pushed the whole page sideways instead of scrolling inside itself.
    <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-6">
      <Suspense
        fallback={<h1 className="font-heading text-2xl font-bold tracking-tight">{t("title")}</h1>}
      >
        <CurrentSettingsHeading />
      </Suspense>
      {/* The menu sits beside the pages on wide screens and above them, as tabs, on narrow ones.
          When SettingsNav renders null (promoted pages or no extra settings), content expands. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:has-[nav]:grid-cols-[12rem_minmax(0,1fr)] lg:has-[nav]:items-start lg:has-[nav]:gap-10">
        {/* Links other features add may depend on the member's role, read from the session. */}
        <Suspense fallback={<SettingsNav />}>
          <CurrentSettingsNav />
        </Suspense>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}

async function loadSettingsLinks(): Promise<SettingsLink[]> {
  const links = await Promise.all(organizationSettingsLinks.map((link) => link()));
  return links.filter((link): link is SettingsLink => link !== null);
}

async function CurrentSettingsHeading() {
  return <SettingsHeading extraLinks={await loadSettingsLinks()} />;
}

async function CurrentSettingsNav() {
  return <SettingsNav extraLinks={await loadSettingsLinks()} />;
}
