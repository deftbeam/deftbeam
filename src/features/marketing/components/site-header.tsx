import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { BrandMark } from "@/components/brand-mark";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { site } from "@/config/site";
import { marketingLinks } from "@/features/site-extensions";
import { Link } from "@/i18n/navigation";
import { mightBeSignedIn } from "@/lib/auth/session";
import { env } from "@/lib/env";

export async function SiteHeader() {
  const [t, links] = await Promise.all([
    getTranslations("marketing.nav"),
    Promise.all(marketingLinks.map((link) => link())),
  ]);
  return (
    <header className="sticky top-0 z-20 border-b border-border/60 bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-1 px-2.5 sm:gap-6 sm:px-6">
        {/*
          The only part of the row that may shrink: a longer product name is cut off with "…"
          instead of pushing the account buttons off a phone's screen (e2e/blog.spec.ts tries a
          long one).
        */}
        <Link
          href="/"
          className="flex min-w-0 items-center gap-1.5 font-heading text-sm font-semibold tracking-tight sm:gap-2.5 sm:text-[15px]"
        >
          <BrandMark className="size-6 sm:size-7" />
          <span className="truncate">{site.name}</span>
        </Link>
        <nav
          aria-label={t("label")}
          className="flex shrink-0 items-center gap-1 text-sm text-muted-foreground"
        >
          <Link
            href="/pricing"
            className="rounded-md px-1.5 py-1.5 text-xs whitespace-nowrap transition-colors hover:bg-muted/70 hover:text-foreground sm:px-2.5 sm:text-sm"
          >
            {t("pricing")}
          </Link>
          {/* Phones keep Pricing only, so the account buttons fit; the footer has every link. */}
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="hidden rounded-md px-2.5 py-1.5 whitespace-nowrap transition-colors hover:bg-muted/70 hover:text-foreground sm:inline"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        {/* Tighter on phones: at 375px the default gaps pushed "Get started" off the screen. */}
        <div className="ml-auto flex items-center gap-0.5 sm:gap-2">
          <LanguageSwitcher />
          {/* Phones follow the system's theme: with this button the product's name was cut off. */}
          <div className="hidden sm:block">
            <ThemeToggle />
          </div>
          {/*
            The same links for everyone, so public pages stay prerendered: src/proxy.ts sends a
            signed-in visitor from "Sign in" and "Get started" into the app. Only a public demo
            reads the cookie (request data, so it streams in) to offer its sandbox's dashboard.
          */}
          {env.DEMO_MODE ? (
            <Suspense fallback={<SignedOutActions />}>
              <DemoAccountActions />
            </Suspense>
          ) : (
            <SignedOutActions />
          )}
        </div>
      </div>
    </header>
  );
}

async function DemoAccountActions() {
  if (!(await mightBeSignedIn())) return <SignedOutActions />;
  const t = await getTranslations("marketing.nav");
  return (
    <Link href="/dashboard" className={buttonVariants({ size: "sm" })}>
      {t("dashboard")}
    </Link>
  );
}

async function SignedOutActions() {
  const t = await getTranslations("marketing.nav");
  // A public demo has no accounts to sign into, only sandboxes to start.
  if (env.DEMO_MODE) {
    const tDemo = await getTranslations("demo.nav");
    return (
      <Link href="/demo" className={buttonVariants({ size: "sm" })}>
        {tDemo("tryDemo")}
      </Link>
    );
  }
  return (
    <>
      <Link
        href="/sign-in"
        className={buttonVariants({
          variant: "ghost",
          size: "sm",
          className: "px-1.5 text-xs sm:px-3 sm:text-[0.8125rem]",
        })}
      >
        {t("signIn")}
      </Link>
      <Link
        href="/sign-up"
        className={buttonVariants({
          size: "sm",
          className: "px-2 text-xs sm:px-3 sm:text-[0.8125rem]",
        })}
      >
        {t("getStarted")}
      </Link>
    </>
  );
}
