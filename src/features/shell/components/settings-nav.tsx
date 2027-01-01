"use client";

import {
  Building2Icon,
  CreditCardIcon,
  HistoryIcon,
  KeyRoundIcon,
  LockKeyholeIcon,
  ShieldIcon,
  SlidersHorizontalIcon,
  UserCogIcon,
  UsersIcon,
  WebhookIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { PageHeader } from "@/components/page-header";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** The headings settings pages are grouped under in the side menu, in this order. */
const GROUPS = ["organization", "developers", "security"] as const;
export type SettingsGroup = (typeof GROUPS)[number];

/** Generic icon identifiers shared by settings sub-navigation and promoted sidebar entries. */
export type SettingsIconName =
  | "building"
  | "users"
  | "credit-card"
  | "roles"
  | "key"
  | "webhook"
  | "shield"
  | "history"
  | "lock"
  | "sliders";

const ICONS = {
  building: Building2Icon,
  users: UsersIcon,
  "credit-card": CreditCardIcon,
  roles: UserCogIcon,
  key: KeyRoundIcon,
  webhook: WebhookIcon,
  shield: ShieldIcon,
  history: HistoryIcon,
  lock: LockKeyholeIcon,
  sliders: SlidersHorizontalIcon,
} as const;

export function SettingsIcon({
  name = "sliders",
  className,
}: {
  name?: SettingsIconName;
  className?: string;
}) {
  const Icon = ICONS[name];
  return <Icon className={className} aria-hidden />;
}

/**
 * A page another feature adds (organizationSettingsLinks in src/features/extensions.ts). Its
 * `group` is the heading it appears under in the side menu ("developers" links are promoted into
 * the primary sidebar); without one, "organization".
 */
export type SettingsLink = {
  href: string;
  label: string;
  group?: SettingsGroup;
  icon?: SettingsIconName;
};

// Members, Billing and developer links live directly in the primary sidebar for 1-click access;
// SettingsNav holds organization configuration and security pages when there is more than one.
const LINKS: { href: string; label: "general"; icon: SettingsIconName }[] = [
  { href: "/settings/organization", label: "general", icon: "building" },
];

/**
 * Promoted pages that sit directly in the primary sidebar and need no secondary settings menu
 * beside them (giving tables, API keys, webhooks and billing plan grids full width).
 */
function isStandalonePromoted(pathname: string, developerLinks: SettingsLink[]): boolean {
  if (
    pathname === "/settings/billing" ||
    pathname.startsWith("/settings/billing/") ||
    pathname === "/settings/members" ||
    pathname.startsWith("/settings/members/")
  ) {
    return true;
  }
  return developerLinks.some(
    (link) => pathname === link.href || pathname.startsWith(`${link.href}/`),
  );
}

/**
 * The page heading for /settings/*: shows the promoted section's own title on standalone pages
 * (Members, Billing, API keys, Webhooks) and "Settings" on organization/security configuration
 * pages.
 */
export function SettingsHeading({ extraLinks = [] }: { extraLinks?: SettingsLink[] }) {
  const tSettings = useTranslations("settings");
  const tShell = useTranslations("shell.nav");
  const pathname = usePathname();
  const developerLinks = extraLinks.filter((link) => link.group === "developers");

  let heading = tSettings("title");
  if (pathname === "/settings/billing" || pathname.startsWith("/settings/billing/")) {
    heading = tShell("billing");
  } else if (pathname === "/settings/members" || pathname.startsWith("/settings/members/")) {
    heading = tShell("members");
  } else {
    const devMatch = developerLinks.find(
      (link) => pathname === link.href || pathname.startsWith(`${link.href}/`),
    );
    if (devMatch) heading = devMatch.label;
  }

  return <PageHeader title={heading} />;
}

/**
 * The settings menu: a side menu with group headings on wide screens, a row of tabs on narrower
 * ones, where a side menu would leave the pages too little room. Only one is displayed at a time,
 * so there is one navigation landmark for assistive technology. Hidden on standalone promoted pages
 * (Billing, developer pages) or when only General remains.
 */
export function SettingsNav({ extraLinks = [] }: { extraLinks?: SettingsLink[] }) {
  const t = useTranslations("settings");
  // Without the language prefix, like the hrefs above.
  const pathname = usePathname();
  const developerLinks = extraLinks.filter((link) => link.group === "developers");
  if (isStandalonePromoted(pathname, developerLinks)) return null;

  const subLinks = extraLinks.filter((link) => link.group !== "developers");
  const links: SettingsLink[] = [
    ...LINKS.map((link) => ({ href: link.href, label: t(link.label), icon: link.icon })),
    ...subLinks,
  ];
  if (links.length <= 1) return null;

  const groups = GROUPS.map((group) => ({
    group,
    links: links.filter((link) => (link.group ?? "organization") === group),
  })).filter(({ links }) => links.length > 0);

  return (
    <>
      <nav
        aria-label={t("navLabel")}
        className="hidden lg:sticky lg:top-6 lg:grid lg:w-48 lg:shrink-0 lg:gap-5"
      >
        {groups.map(({ group, links }) => (
          <div key={group} className="grid gap-1">
            <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground/80 uppercase">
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
                    "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
                    active
                      ? "bg-primary/10 font-semibold text-primary [&>svg]:fill-primary/15 [&>svg]:text-primary"
                      : "text-muted-foreground hover:bg-card/80 hover:text-foreground [&>svg]:text-muted-foreground",
                  )}
                >
                  <SettingsIcon name={link.icon} className="size-4 shrink-0" />
                  <span>{link.label}</span>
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
              "inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm whitespace-nowrap",
              active
                ? "border-primary font-semibold text-primary [&>svg]:fill-primary/15 [&>svg]:text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <SettingsIcon name={link.icon} className="size-3.5 shrink-0" />
            <span>{link.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
