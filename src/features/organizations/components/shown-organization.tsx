"use client";

import { useEffect, type ReactNode } from "react";

import { setShownOrganization } from "@/lib/auth/client";

import { ShownOrganizationContext } from "./shown-organization-field";

/**
 * Tells the forms below, and the auth client, which organization the signed-in layout shows. It's
 * the layout's, not the page's own: after a switch in another tab, following a link here renders
 * the page for the newly active organization under a header that still names the old one.
 */
export function ShownOrganization({ id, children }: { id: string; children: ReactNode }) {
  useEffect(() => {
    setShownOrganization(id);
    return () => setShownOrganization(null);
  }, [id]);
  return <ShownOrganizationContext value={id}>{children}</ShownOrganizationContext>;
}
