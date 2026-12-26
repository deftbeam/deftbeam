import { Suspense } from "react";

import { organizationSettingsLinks } from "@/features/extensions";
import {
  SettingsHeading,
  SettingsNav,
  type SettingsLink,
} from "@/features/shell/components/settings-nav";

export default function SettingsLayout({ children }: LayoutProps<"/[locale]/settings">) {
  return (
    // minmax(0, 1fr): a plain grid column grows to its widest child, so on a phone a long tab row
    // or a wide table pushed the whole page sideways instead of scrolling inside itself.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <Suspense fallback={<SettingsHeading />}>
        <CurrentSettingsHeading />
      </Suspense>
      {/* Flex instead of CSS Grid `:has(>nav)`: React Suspense / Activity can keep a previously
          rendered <nav> in the DOM with `display: none`, which `:has(>nav)` still matches and
          would shrink the content column to the 12rem sidebar track while loading. Flex ignores
          `display: none` children completely so the content always expands to full width. */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-10">
        {/* Links other features add may depend on the member's role, read from the session. */}
        <Suspense fallback={<SettingsNav />}>
          <CurrentSettingsNav />
        </Suspense>
        <div className="w-full min-w-0 flex-1">{children}</div>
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
