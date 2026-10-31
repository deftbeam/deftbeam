"use client";

import { useTranslations } from "next-intl";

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

  return (
    <nav className="flex flex-wrap gap-x-6 gap-y-2 border-b" aria-label={t("navLabel")}>
      {GROUPS.map((group) => {
        const links: SettingsLink[] = group.links.map((link) => ({
          href: link.href,
          label: t(link.label),
        }));
        if (group.label === "organization") links.push(...extraLinks);
        return (
          <div key={group.label} className="flex items-center gap-1">
            <span className="pr-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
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
                    "-mb-px border-b-2 px-3 py-2 text-sm",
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
