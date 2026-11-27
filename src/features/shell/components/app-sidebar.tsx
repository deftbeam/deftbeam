"use client";

import { FolderKanbanIcon, LayoutDashboardIcon, SettingsIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Suspense } from "react";

import { BrandMark } from "@/components/brand-mark";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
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

// The app's main navigation. Add your product's pages here, with their label under
// "shell.nav" in the messages files; src/signed-in-routes.test.ts checks that every page under
// src/app/[locale]/(app) has an entry.
export const NAV = [
  { href: "/dashboard", label: "dashboard", icon: LayoutDashboardIcon },
  { href: "/projects", label: "projects", icon: FolderKanbanIcon },
  { href: "/settings/organization", label: "settings", icon: SettingsIcon, section: "/settings" },
];

export function AppSidebar({
  planBadge,
  projectCount,
  quotaCard,
}: {
  planBadge?: React.ReactNode;
  projectCount?: React.ReactNode;
  quotaCard?: React.ReactNode;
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
          <SidebarGroupLabel className="text-[11px] font-semibold tracking-wider text-muted-foreground/80 uppercase">
            {t("workspace")}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            {/* The current path is request data on dynamic routes, so it is read inside a
                boundary; the fallback is the same menu without a highlighted item. */}
            <Suspense fallback={<NavMenu activePath={null} projectCount={projectCount} />}>
              <CurrentNavMenu projectCount={projectCount} />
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

function CurrentNavMenu({ projectCount }: { projectCount?: React.ReactNode }) {
  // Without the language prefix, so it compares with NAV's paths in every language.
  return <NavMenu activePath={usePathname()} projectCount={projectCount} />;
}

function NavMenu({
  activePath,
  projectCount,
}: {
  activePath: string | null;
  projectCount?: React.ReactNode;
}) {
  const t = useTranslations("shell");
  const { isMobile, setOpenMobile } = useSidebar();

  return (
    <SidebarMenu aria-label={t("mainNavigation")}>
      {NAV.map((item) => {
        const active = activePath?.startsWith(item.section ?? item.href) ?? false;
        return (
          <SidebarMenuItem key={item.href}>
            <SidebarMenuButton
              isActive={active}
              tooltip={t(`nav.${item.label}`)}
              className="data-[active=true]:bg-primary/10 data-[active=true]:font-semibold data-[active=true]:text-primary [&>svg]:text-muted-foreground data-[active=true]:[&>svg]:fill-primary/15 data-[active=true]:[&>svg]:text-primary"
              render={
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  // On phones the sidebar is an overlay; close it after navigating.
                  onClick={() => isMobile && setOpenMobile(false)}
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
    </SidebarMenu>
  );
}
