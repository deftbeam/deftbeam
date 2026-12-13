import "server-only";

import type { ComponentType } from "react";

import { accountExports } from "@/features/account/export";
import { AnalyticsPreference } from "@/features/analytics/components/analytics-preference";
import { analyticsExport } from "@/features/analytics/export";
import type { UserMenuLink } from "@/features/auth/components/user-menu";
import { billingExports } from "@/features/billing/export";
import { DeletionBanner } from "@/features/organizations/components/deletion-banner";
import { DemoBanner } from "@/features/demo/components/demo-banner";
import { DemoBillingNotice } from "@/features/demo/components/demo-billing-notice";
import { DemoTryList } from "@/features/demo/components/demo-try-list";
import type { DemoSandbox } from "@/features/demo/types";
import { notificationExports } from "@/features/notifications/export";
import { organizationExports } from "@/features/organizations/export";
import { projectExport } from "@/features/projects/export";
import type { SettingsLink } from "@/features/shell/components/settings-nav";
import type { User } from "@/lib/auth/server";
import type { AccountExporter, OrganizationExporter } from "@/lib/data-export/types";

// What features add to pages and actions they don't own. Each list is shown or run in order, and
// adding a feature means adding lines here, not editing the pages. Components here read what they
// need themselves (requireUser(), requireOrg(); both are cached for the request) and render
// nothing when they don't apply. Browser-side additions to the sign-in form are in
// src/features/auth/sign-in-extensions.ts; what features add to every page and to the public site
// (page views, the marketing header and footer, the sitemap) is in src/features/site-extensions.ts,
// which public pages read instead of this file so they don't download these lists' components.
//
// The public demo (src/features/demo) is listed in a fresh copy: its parts render nothing unless
// DEMO_MODE is on. Remove its lines and the folder if your product will never run a demo.

/** More usage against the plan, in the list on Settings > Billing (each a `<div>` of dt and dd). */
export const billingUsage: ComponentType[] = [];

/** Notices above the plans on Settings > Billing. */
export const billingNotices: ComponentType[] = [DemoBillingNotice];

/** Panels on the dashboard, after the welcome line. */
export const dashboardPanels: ComponentType[] = [DemoTryList];

/** A feature's record, like a project: its type and ID. */
export type RecordRef = { type: string; id: string };

/** Above the signed-in pages of the (app) and (setup) layouts, inside Suspense. */
export const signedInBanners: ComponentType[] = [DemoBanner, DeletionBanner];

/** Links in the account menu, between "Account settings" and "Sign out". */
export const userMenuLinks: ((user: User) => Promise<UserMenuLink | null>)[] = [];

/** Fields at the top of the profile section of /account. */
export const accountProfileFields: ComponentType[] = [];

/**
 * Sections of a person's data export ("Download my data" on /account), in order. Each reads
 * only that user's rows and names its fields one by one (docs/privacy-and-data.md); a feature's
 * table also gets its line in src/lib/data-export/tables.ts.
 */
export const accountExporters: AccountExporter[] = [
  ...accountExports,
  ...notificationExports,
  analyticsExport,
];

/**
 * Sections of an organization's export (Settings > Organization, owners only), in order. Each
 * reads only that organization's rows and names its fields one by one; a new feature's line goes
 * after the projects one (src/lib/data-export/__tests__/exporters.test.ts checks it's here).
 */
export const organizationExporters: OrganizationExporter[] = [
  ...organizationExports,
  ...billingExports,
  projectExport,
];

/** Sections of /account after the password, before account deletion. */
export const accountSections: ComponentType[] = [AnalyticsPreference];

/**
 * More pages under Settings, after Billing: each gives its link (with the label already
 * translated, and the side menu's `group`: "organization", the default, "developers" or
 * "security"), or null when the current member shouldn't see it.
 */
export const organizationSettingsLinks: (() => Promise<SettingsLink | null>)[] = [];

/** Fields at the top of an organization's general settings. */
export const organizationSettingsFields: ComponentType[] = [];

/** Panels under a record's details, such as a project's page. */
export const recordPanels: ComponentType<{ record: RecordRef }>[] = [];

/** Runs after a record is deleted, to delete what belongs to it. */
export const recordDeleted: ((record: RecordRef & { organizationId: string }) => Promise<void>)[] =
  [];

/**
 * Sample data for a new sandbox of the public demo (DEMO_MODE), added after the organization, its
 * members and the kit's own sample projects exist. Write it in the sandbox's language (`t`).
 */
export const demoSeeders: ((sandbox: DemoSandbox) => Promise<void>)[] = [];
