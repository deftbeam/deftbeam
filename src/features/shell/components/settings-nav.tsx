"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** The headings settings pages are grouped under in the side menu, in this order. */
const GROUPS = ["organization", "developers", "security"] as const;
export type SettingsGroup = (typeof GROUPS)[number];

/**
 * A page another feature adds (organizationSettingsLinks in src/features/extensions.ts). Its
 * `group` is the heading it appears under in the side menu; without one, "organization".
 */
export type SettingsLink = { href: string; label: string; group?: SettingsGroup };

// Settings are the active organization's. A person's own settings live at /account, reached from
// the account menu: as a link here it led out of this layout.
const LINKS = [
  { href: "/settings/organization", label: "general" },
  { href: "/settings/members", label: "members" },
  { href: "/settings/billing", label: "billing" },
] as const;

/**
 * The settings menu: a side menu with group headings on wide screens, a row of tabs on narrower
 * ones, where a side menu would leave the pages too little room. Only one is displayed at a time,
 * so there is one navigation landmark for assistive technology.
 */
export function SettingsNav({ extraLinks = [] }: { extraLinks?: SettingsLink[] }) {
  const t = useTranslations("settings");
  // Without the language prefix, like the hrefs above.
  const pathname = usePathname();
  const links: SettingsLink[] = [
    ...LINKS.map((link) => ({ href: link.href, label: t(link.label) })),
    ...extraLinks,
  ];
  const groups = GROUPS.map((group) => ({
    group,
    links: links.filter((link) => (link.group ?? "organization") === group),
  })).filter(({ links }) => links.length > 0);

  return (
    <>
      <nav aria-label={t("navLabel")} className="hidden lg:sticky lg:top-6 lg:grid lg:gap-5">
        {groups.map(({ group, links }) => (
          <div key={group} className="grid gap-0.5">
            <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">
              {t(`groups.${group}`)}
            </p>
            {links.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-sm",
                    active
                      ? "bg-accent font-medium text-accent-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <SettingsTabs links={groups.flatMap(({ links }) => links)} pathname={pathname} />
    </>
  );
}

function SettingsTabs({ links, pathname }: { links: SettingsLink[]; pathname: string }) {
  const t = useTranslations("settings");
  const navRef = useRef<HTMLElement>(null);

  // With links added through organizationSettingsLinks, the row can be wider than a phone screen
  // and scrolls sideways; bring the current tab into view, or a page can open with its tab hidden.
  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !active) return;
    const tab = active.getBoundingClientRect();
    const box = nav.getBoundingClientRect();
    if (tab.left < box.left || tab.right > box.right) {
      nav.scrollLeft += tab.left - box.left - (box.width - tab.width) / 2;
    }
  }, [pathname]);

  return (
    // The bottom line is an inset shadow, not a border: the row scrolls, which would clip tabs that
    // overlap a border, and the current tab's underline is drawn over this line instead.
    <nav
      ref={navRef}
      className="flex [scrollbar-width:thin] items-center gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--border)] lg:hidden"
      aria-label={t("navLabel")}
    >
      {links.map((link) => {
        const active = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 border-b-2 px-3 py-2 text-sm whitespace-nowrap",
              active
                ? "border-primary font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
