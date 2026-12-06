"use client";

import {
  CreditCardIcon,
  FolderKanbanIcon,
  LayoutDashboardIcon,
  SettingsIcon as SettingsGearIcon,
  UsersIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Suspense } from "react";

import { BrandMark } from "@/components/brand-mark";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { site } from "@/config/site";
import { Link, usePathname } from "@/i18n/navigation";

import { sidebarFooterItems } from "../sidebar-extensions";
import { SettingsIcon, type SettingsLink } from "./settings-nav";

// The app's main navigation. Add your product's pages here, with their label under
// "shell.nav" in the messages files; src/__tests__/signed-in-routes.test.ts checks that every page
// under src/app/[locale]/(app) has an entry.
export const NAV = [
  { href: "/dashboard", label: "dashboard", icon: LayoutDashboardIcon },
  { href: "/projects", label: "projects", icon: FolderKanbanIcon },
  {
    href: "/settings/organization",
    label: "settings",
    icon: SettingsGearIcon,
    section: "/settings",
  },
];

export type SidebarPlatformLink = { href: string; label: string; icon?: React.ReactNode };

const MANAGEMENT_ITEMS = [
  { href: "/settings/members", label: "members", icon: UsersIcon },
  { href: "/settings/billing", label: "billing", icon: CreditCardIcon },
] as const;

const ACTIVE_BUTTON_CLASS =
  "data-[active=true]:bg-primary/10 data-[active=true]:font-semibold data-[active=true]:text-primary [&>svg]:text-muted-foreground data-[active=true]:[&>svg]:fill-primary/15 data-[active=true]:[&>svg]:text-primary";

const GROUP_HEADING_CLASS =
  "px-2 pt-3 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground/80 uppercase first:pt-1 group-data-[collapsible=icon]:hidden";

export function AppSidebar({
  planBadge,
  projectCount,
  quotaCard,
  developerLinks = [],
  platformLinks = [],
}: {
  planBadge?: React.ReactNode;
  projectCount?: React.ReactNode;
  quotaCard?: React.ReactNode;
  developerLinks?: SettingsLink[];
  platformLinks?: SidebarPlatformLink[];
} = {}) {
  const t = useTranslations("shell");
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="py-3">
        <div className="flex h-8 items-center justify-between gap-2 px-1.5 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
          <Link
            href="/dashboard"
            className="flex min-w-0 items-center gap-2.5 font-heading font-semibold tracking-tight"
          >
            <BrandMark />
            <span className="truncate group-data-[collapsible=icon]:hidden">{site.name}</span>
          </Link>
          {planBadge && (
            <div className="shrink-0 group-data-[collapsible=icon]:hidden">{planBadge}</div>
          )}
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            {/* The current path is request data on dynamic routes, so it is read inside a
                boundary; the fallback is the same menu without a highlighted item. */}
            <Suspense
              fallback={
                <NavMenu
                  activePath={null}
                  projectCount={projectCount}
                  developerLinks={developerLinks}
                  platformLinks={platformLinks}
                />
              }
            >
              <CurrentNavMenu
                projectCount={projectCount}
                developerLinks={developerLinks}
                platformLinks={platformLinks}
              />
            </Suspense>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      {(quotaCard || sidebarFooterItems.length > 0) && (
        <SidebarFooter className="gap-2">
          {quotaCard && <div className="group-data-[collapsible=icon]:hidden">{quotaCard}</div>}
          {sidebarFooterItems.length > 0 && (
            <SidebarMenu aria-label={t("helpNavigation")}>
              {sidebarFooterItems.map((Item, index) => (
                <Item key={index} />
              ))}
            </SidebarMenu>
          )}
        </SidebarFooter>
      )}
      <SidebarRail aria-label={t("toggleSidebar")} title={t("toggleSidebar")} />
    </Sidebar>
  );
}

function CurrentNavMenu({
  projectCount,
  developerLinks,
  platformLinks,
}: {
  projectCount?: React.ReactNode;
  developerLinks: SettingsLink[];
  platformLinks: SidebarPlatformLink[];
}) {
  // Without the language prefix, so it compares with NAV's paths in every language.
  return (
    <NavMenu
      activePath={usePathname()}
      projectCount={projectCount}
      developerLinks={developerLinks}
      platformLinks={platformLinks}
    />
  );
}

function matchesPrefix(activePath: string | null, href: string): boolean {
  if (!activePath) return false;
  return activePath === href || activePath.startsWith(`${href}/`);
}

function NavMenu({
  activePath,
  projectCount,
  developerLinks,
  platformLinks,
}: {
  activePath: string | null;
  projectCount?: React.ReactNode;
  developerLinks: SettingsLink[];
  platformLinks: SidebarPlatformLink[];
}) {
  const t = useTranslations("shell");
  const { isMobile, setOpenMobile } = useSidebar();
  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  const workspaceItems = NAV.filter((item) => item.label !== "settings");
  const settingsItem = NAV.find((item) => item.label === "settings");

  // Direct links under /settings/* claim their own active state so Settings only highlights on
  // /settings/organization and other subpages not promoted to the primary sidebar.
  const promotedSettingsHrefs = [
    ...MANAGEMENT_ITEMS.map((item) => item.href),
    ...developerLinks.map((item) => item.href),
  ];
  const settingsActive = Boolean(
    activePath &&
    (activePath === "/settings/organization" ||
      (activePath.startsWith("/settings/") &&
        !promotedSettingsHrefs.some((href) => matchesPrefix(activePath, href)))),
  );

  return (
    <SidebarMenu aria-label={t("mainNavigation")}>
      <li role="presentation" className={GROUP_HEADING_CLASS}>
        {t("workspace")}
      </li>
      {workspaceItems.map((item) => {
        const active = matchesPrefix(activePath, item.section ?? item.href);
        return (
          <SidebarMenuItem key={item.href}>
            <SidebarMenuButton
              isActive={active}
              tooltip={t(`nav.${item.label}`)}
              className={ACTIVE_BUTTON_CLASS}
              render={
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={closeOnMobile}
                />
              }
            >
              <item.icon />
              <span>{t(`nav.${item.label}`)}</span>
            </SidebarMenuButton>
            {item.href === "/projects" && projectCount && (
              <SidebarMenuBadge aria-hidden>{projectCount}</SidebarMenuBadge>
            )}
          </SidebarMenuItem>
        );
      })}

      {developerLinks.length > 0 && (
        <>
          <li role="presentation" className={GROUP_HEADING_CLASS}>
            {t("developers")}
          </li>
          {developerLinks.map((item) => {
            const active = matchesPrefix(activePath, item.href);
            return (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton
                  isActive={active}
                  tooltip={item.label}
                  className={ACTIVE_BUTTON_CLASS}
                  render={
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={closeOnMobile}
                    />
                  }
                >
                  <SettingsIcon name={item.icon} />
                  <span>{item.label}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </>
      )}

      <li role="presentation" className={GROUP_HEADING_CLASS}>
        {t("management")}
      </li>
      {MANAGEMENT_ITEMS.map((item) => {
        const active = matchesPrefix(activePath, item.href);
        return (
          <SidebarMenuItem key={item.href}>
            <SidebarMenuButton
              isActive={active}
              tooltip={t(`nav.${item.label}`)}
              className={ACTIVE_BUTTON_CLASS}
              render={
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={closeOnMobile}
                />
              }
            >
              <item.icon />
              <span>{t(`nav.${item.label}`)}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
      {settingsItem && (
        <SidebarMenuItem key={settingsItem.href}>
          <SidebarMenuButton
            isActive={settingsActive}
            tooltip={t(`nav.${settingsItem.label}`)}
            className={ACTIVE_BUTTON_CLASS}
            render={
              <Link
                href={settingsItem.href}
                aria-current={settingsActive ? "page" : undefined}
                onClick={closeOnMobile}
              />
            }
          >
            <settingsItem.icon />
            <span>{t(`nav.${settingsItem.label}`)}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      )}

      {platformLinks.length > 0 && (
        <>
          <li role="presentation" className={GROUP_HEADING_CLASS}>
            {t("platform")}
          </li>
          {platformLinks.map((item) => {
            const active = matchesPrefix(activePath, item.href);
            return (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton
                  isActive={active}
                  tooltip={item.label}
                  className={ACTIVE_BUTTON_CLASS}
                  render={
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={closeOnMobile}
                    />
                  }
                >
                  {item.icon}
                  <span>{item.label}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </>
      )}
    </SidebarMenu>
  );
}
