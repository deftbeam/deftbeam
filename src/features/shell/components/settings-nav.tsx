"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** A page another feature adds (organizationSettingsLinks in src/features/extensions.ts). */
export type SettingsLink = { href: string; label: string };

// Settings are the active organization's. A person's own settings live at /account, reached from
// the account menu: as a tab here it led out of this layout, and needed group names that read as
// tabs which did nothing when clicked.
const LINKS = [
  { href: "/settings/organization", label: "general" },
  { href: "/settings/members", label: "members" },
  { href: "/settings/billing", label: "billing" },
] as const;

export function SettingsNav({ extraLinks = [] }: { extraLinks?: SettingsLink[] }) {
  const t = useTranslations("settings");
  // Without the language prefix, like the hrefs above.
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const links: SettingsLink[] = [
    ...LINKS.map((link) => ({ href: link.href, label: t(link.label) })),
    ...extraLinks,
  ];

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
      className="flex [scrollbar-width:thin] items-center gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--border)]"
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
