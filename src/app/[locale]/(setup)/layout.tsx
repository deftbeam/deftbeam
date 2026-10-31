import type { Metadata } from "next";
import { Suspense } from "react";

import { ThemeToggle } from "@/components/theme-toggle";
import { Skeleton } from "@/components/ui/skeleton";
import { site } from "@/config/site";
import { AccountLanguageSwitcher } from "@/features/account/components/account-language-switcher";
import { CurrentUserMenu } from "@/features/auth/components/current-user-menu";
import { signedInBanners } from "@/features/extensions";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/auth/session";

// Signed-in pages stay out of search results.
export const metadata: Metadata = { robots: { index: false, follow: false } };

// Pages for signed-in users who may not have an active organization yet: creating or picking
// one, and accepting an invitation.
export default function SetupLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <Suspense>
        {signedInBanners.map((Banner, index) => (
          <Banner key={index} />
        ))}
      </Suspense>
      <header className="flex items-center justify-between px-6 py-4">
        <Link href="/" className="font-heading font-semibold">
          {site.name}
        </Link>
        <div className="flex items-center gap-2">
          <AccountLanguageSwitcher />
          <ThemeToggle />
          <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
            <CurrentUserMenu />
          </Suspense>
        </div>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-8 pb-16 sm:pt-16">
        <Suspense fallback={<Skeleton className="h-64 w-full max-w-sm" />}>
          <SignedIn>{children}</SignedIn>
        </Suspense>
      </main>
    </div>
  );
}

async function SignedIn({ children }: { children: React.ReactNode }) {
  await requireUser();
  return children;
}
