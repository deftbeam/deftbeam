import type { ReactNode } from "react";
import { Suspense } from "react";

import { Link } from "@/i18n/navigation";
import { mightBeSignedIn } from "@/lib/auth/session";

/**
 * A "get started" button on public pages: sign-up for visitors, `signedInHref` for people who
 * are already signed in (they came back to use the product, not to make a second account). The
 * cookie is request data, so the signed-out link is prerendered and the other streams in, like
 * the header's (site-header.tsx). Use it for every such link instead of a plain "/sign-up".
 */
export function StartLink({
  signedInHref = "/dashboard",
  className,
  children,
}: {
  signedInHref?: string;
  className?: string;
  children: ReactNode;
}) {
  const signedOut = (
    <Link href="/sign-up" className={className}>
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
