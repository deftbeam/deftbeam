"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** A page another feature adds (organizationSettingsLinks in src/features/extensions.ts). */
export type SettingsLink = { href: string; label: string };

// Account settings belong to the person; organization settings to the active organization.
const GROUPS = [
  // Account settings live at /account, outside the organization area, so people without an
  // organization can still reach them.
  { label: "account", links: [{ href: "/account", label: "profileAndSecurity" }] },
  {
    label: "organization",
    links: [
      { href: "/settings/organization", label: "general" },
      { href: "/settings/members", label: "members" },
      { href: "/settings/billing", label: "billing" },
    ],
  },
] as const;

export function SettingsNav({ extraLinks = [] }: { extraLinks?: SettingsLink[] }) {
  const t = useTranslations("settings");
  // Without the language prefix, like the hrefs above.
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);

  // With links added through organizationSettingsLinks, a group can be wider than a phone screen
  // and scrolls sideways; bring the current tab into view, or a page can open with its tab hidden.
  useEffect(() => {
    const active = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    const group = active?.parentElement;
    if (!active || !group) return;
    const tab = active.getBoundingClientRect();
    const box = group.getBoundingClientRect();
    if (tab.left < box.left || tab.right > box.right) {
      group.scrollLeft += tab.left - box.left - (box.width - tab.width) / 2;
    }
  }, [pathname]);

  return (
    // The bottom line is an inset shadow, not a border: the groups scroll, which would clip tabs
    // that overlap a border, and the current tab's underline is drawn over this line instead.
    <nav
      ref={navRef}
      className="flex flex-wrap gap-x-6 gap-y-2 shadow-[inset_0_-1px_0_var(--border)]"
      aria-label={t("navLabel")}
    >
      {GROUPS.map((group) => {
        const links: SettingsLink[] = group.links.map((link) => ({
          href: link.href,
          label: t(link.label),
        }));
        if (group.label === "organization") links.push(...extraLinks);
        return (
          <div
            key={group.label}
            className="flex max-w-full [scrollbar-width:thin] items-center gap-1 overflow-x-auto"
          >
            <span className="shrink-0 pr-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {t(group.label)}
            </span>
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
          </div>
        );
      })}
    </nav>
  );
}
