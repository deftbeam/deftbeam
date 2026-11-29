import type { ReactNode } from "react";
import { Suspense } from "react";

import { Link } from "@/i18n/navigation";
import { DEFAULT_SIGNED_IN_PATH, signUpHref } from "@/lib/auth/callback-url";
import { mightBeSignedIn } from "@/lib/auth/session";
import { env } from "@/lib/env";

/**
 * A "get started" button on public pages: sign-up for visitors, `signedInHref` for people who
 * are already signed in (they came back to use the product, not to make a second account). Use
 * it for every such link instead of a plain "/sign-up".
 *
 * It reads nothing from the request, so the pages that show it stay prerendered: the link is
 * `/sign-up` for everyone, carrying `signedInHref`, and src/proxy.ts sends a visitor with a
 * session cookie on from there before any page renders.
 */
export function StartLink({
  signedInHref = DEFAULT_SIGNED_IN_PATH,
  className,
  children,
}: {
  signedInHref?: string;
  className?: string;
  children: ReactNode;
}) {
  if (env.DEMO_MODE) {
    return (
      <DemoStartLink signedInHref={signedInHref} className={className}>
        {children}
      </DemoStartLink>
    );
  }
  return (
    <Link href={signUpHref(signedInHref)} className={className}>
      {children}
    </Link>
  );
}

/**
 * A public demo (DEMO_MODE) has no sign-up: visitors start a sandbox at /demo, which replaces the
 * session, so someone already in one is sent back to it instead. That takes the cookie, read as
 * request data: the signed-out link is prerendered and the other streams in.
 */
function DemoStartLink({
  signedInHref,
  className,
  children,
}: {
  signedInHref: string;
  className?: string;
  children: ReactNode;
}) {
  const signedOut = (
    <Link href="/demo" className={className}>
      {children}
    </Link>
  );
  return (
    <Suspense fallback={signedOut}>
      <ForVisitor signedInHref={signedInHref} signedOut={signedOut} className={className}>
        {children}
      </ForVisitor>
    </Suspense>
  );
}

async function ForVisitor({
  signedInHref,
  signedOut,
  className,
  children,
}: {
  signedInHref: string;
  signedOut: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  if (!(await mightBeSignedIn())) return signedOut;
  return (
    <Link href={signedInHref} className={className}>
      {children}
    </Link>
  );
}
