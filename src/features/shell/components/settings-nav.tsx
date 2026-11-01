"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef } from "react";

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
  const labelId = useId();

  // With links added through organizationSettingsLinks, a group's tab row can be wider than a phone
  // screen and scrolls sideways; bring the current tab into view, or a page can open with its tab
  // hidden.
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
      className="flex flex-wrap items-end gap-x-10 gap-y-3 shadow-[inset_0_-1px_0_var(--border)]"
      aria-label={t("navLabel")}
    >
      {GROUPS.map((group) => {
        const links: SettingsLink[] = group.links.map((link) => ({
          href: link.href,
          label: t(link.label),
        }));
        if (group.label === "organization") links.push(...extraLinks);
        const id = `${labelId}-${group.label}`;
        // The group's name is a caption above its tabs, not a word in the tab row: inline, it
        // read as a tab that did nothing when clicked.
        return (
          <div
            key={group.label}
            role="group"
            aria-labelledby={id}
            className="grid max-w-full min-w-0 gap-0.5"
          >
            <span
              id={id}
              className="px-3 text-[0.6875rem] font-medium tracking-wider text-muted-foreground/70 uppercase select-none"
            >
              {t(group.label)}
            </span>
            <div className="flex [scrollbar-width:thin] items-center gap-1 overflow-x-auto">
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
          </div>
        );
      })}
    </nav>
  );
}
