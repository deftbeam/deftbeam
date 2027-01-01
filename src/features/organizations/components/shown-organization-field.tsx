"use client";

import { createContext, useContext } from "react";

import { SHOWN_ORGANIZATION_FIELD } from "@/lib/auth/shown-organization";

// Apart from ./shown-organization.tsx, which loads the auth client: the plan cards use this field,
// and public pages show them too.

export const ShownOrganizationContext = createContext<string | null>(null);

/** The organization the signed-in layout shows, for a link or an action that isn't a form's. */
export const useShownOrganization = () => useContext(ShownOrganizationContext);

/** In every form whose action works on the active organization; the action checks `isStaleTab()`. */
export function ShownOrganizationField() {
  const id = useShownOrganization();
  return id && <input type="hidden" name={SHOWN_ORGANIZATION_FIELD} value={id} />;
}
