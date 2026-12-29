"use client";

import type { ReactNode } from "react";

import { useShownOrganization } from "./shown-organization-field";

/**
 * A link that downloads something of the active organization. It says which organization the header
 * shows, and its route refuses another (docs/organizations.md, "Several tabs"). Without `download`:
 * the route's answer already says it's a file, and a refusal then opens as text to read, not as a
 * failed download.
 */
export function OrganizationExportLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const shownId = useShownOrganization();
  const separator = href.includes("?") ? "&" : "?";
  return (
    <a href={shownId ? `${href}${separator}organization=${shownId}` : href} className={className}>
      {children}
    </a>
  );
}
