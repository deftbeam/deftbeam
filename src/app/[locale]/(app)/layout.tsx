import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/page-skeleton";
import { ThemeMenuItem, ThemeToggle } from "@/components/theme-toggle";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AccountLanguageMenuItems,
  AccountLanguageSwitcher,
} from "@/features/account/components/account-language-switcher";
import { CurrentUserMenu } from "@/features/auth/components/current-user-menu";
import { signedInBanners } from "@/features/extensions";
import { NotificationBell } from "@/features/notifications/components/notification-bell";
import { unreadElsewhere } from "@/features/notifications/queries";
import { OrganizationSwitcher } from "@/features/organizations/components/organization-switcher";
import { AppSidebar } from "@/features/shell/components/app-sidebar";
import { listOrganizations, requireOrg } from "@/lib/auth/organization";

// Signed-in pages stay out of search results.
export const metadata: Metadata = { robots: { index: false, follow: false } };

// Everything under src/app/[locale]/(app) requires a signed-in user with an active organization.
// The session is read inside Suspense boundaries so the shell (sidebar, top bar) renders
// instantly while the check streams in.
export default function AppLayout({ children }: LayoutProps<"/[locale]">) {
  const t = useTranslations("shell");
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <Suspense>
          {signedInBanners.map((Banner, index) => (
            <Banner key={index} />
          ))}
        </Suspense>
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b border-border/80 bg-background/90 px-4 backdrop-blur-md">
          <SidebarTrigger className="-ml-1" aria-label={t("toggleSidebar")} />
          <Separator orientation="vertical" className="mr-1 h-4" />
          <Suspense fallback={<Skeleton className="h-8 w-32" />}>
            <CurrentOrganizationSwitcher />
          </Suspense>
          <div className="ml-auto flex items-center gap-1">
            <Suspense fallback={<Skeleton className="size-8 rounded-md" />}>
              <NotificationBell />
            </Suspense>
            {/* On phones these move into the account menu, leaving room for the organization. */}
            <div className="hidden items-center gap-1 md:flex">
              <AccountLanguageSwitcher />
              <ThemeToggle />
            </div>
            <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
              <CurrentUserMenu
                phoneItems={
                  <>
                    <ThemeMenuItem />
                    <AccountLanguageMenuItems />
                  </>
                }
              />
            </Suspense>
          </div>
        </header>
        {/* SidebarInset is already the page's <main> landmark. In light mode the cool-slate canvas
            lifts pure-white cards and sidebar apart; in dark mode cards are already a step lighter. */}
        <div className="flex-1 bg-muted/85 px-4 py-6 sm:px-6 lg:py-8 dark:bg-transparent">
          <Suspense fallback={<PageSkeleton />}>
            <InOrganization>{children}</InOrganization>
          </Suspense>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

async function CurrentOrganizationSwitcher() {
  const [{ user, organization }, organizations] = await Promise.all([
    requireOrg(),
    listOrganizations(),
  ]);
  const unread = await unreadElsewhere(user.id, organization.id);
  return (
    <OrganizationSwitcher
      organizations={organizations.map(({ id, name }) => ({ id, name, unread: unread[id] ?? 0 }))}
      activeId={organization.id}
    />
  );
}

// Renders the page only with a valid session and active organization; redirects otherwise.
async function InOrganization({ children }: { children: React.ReactNode }) {
  await requireOrg();
  return children;
}
