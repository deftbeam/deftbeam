import "server-only";

import type { ComponentType } from "react";

import type { UserMenuLink } from "@/features/auth/components/user-menu";
import type { User } from "@/lib/auth/server";

// What features add to pages and actions they don't own. Each list is shown or run in order, and
// adding a feature means adding lines here, not editing the pages. Components here read what they
// need themselves (requireUser(), requireOrg(); both are cached for the request) and render
// nothing when they don't apply. Browser-side additions to the sign-in form are in
// src/features/auth/sign-in-extensions.ts.

/** More usage against the plan, in the list on Settings > Billing (each a `<div>` of dt and dd). */
export const billingUsage: ComponentType[] = [];

/** A feature's record, like a project: its type and ID. */
export type RecordRef = { type: string; id: string };

/** Above the signed-in pages of the (app) and (setup) layouts, inside Suspense. */
export const signedInBanners: ComponentType[] = [];

/** Links in the account menu, between "Account settings" and "Sign out". */
export const userMenuLinks: ((user: User) => Promise<UserMenuLink | null>)[] = [];

/** Fields at the top of the profile section of /account. */
export const accountProfileFields: ComponentType[] = [];

/** Sections of /account after the password, before account deletion. */
export const accountSections: ComponentType[] = [];

/**
 * More pages under Settings > Organization, after Billing: each gives its link (with the label
 * already translated), or null when the current member shouldn't see it.
 */
export const organizationSettingsLinks: (() => Promise<{ href: string; label: string } | null>)[] =
  [];

/** Fields at the top of an organization's general settings. */
export const organizationSettingsFields: ComponentType[] = [];

/** Panels under a record's details, such as a project's page. */
export const recordPanels: ComponentType<{ record: RecordRef }>[] = [];

/** Runs after a record is deleted, to delete what belongs to it. */
export const recordDeleted: ((record: RecordRef & { organizationId: string }) => Promise<void>)[] =
  [];
