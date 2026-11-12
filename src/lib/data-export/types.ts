// The parts of a data export (docs/privacy-and-data.md). Plain TypeScript, so the writer and each
// section's field mapping can be unit-tested without a database.

/** A value in an export: what JSON can hold. Dates are written as ISO 8601 text. */
export type ExportValue =
  string | number | boolean | null | Date | ExportValue[] | { [key: string]: ExportValue };

export type ExportRow = { [key: string]: ExportValue };

/** One part of an export: the person's sessions, their memberships, ... */
export type ExportSection = { name: string; rows: ExportRow[] };

/**
 * A feature's part of a person's export (listed in `accountExporters` in
 * src/features/extensions.ts): its rows for that user only, with the fields chosen one by one.
 */
export type AccountExporter = {
  /** The section's key in the file, in camelCase (`sessions`, `notificationPreferences`). */
  name: string;
  rows: (userId: string) => Promise<ExportRow[]>;
};

/**
 * A feature's part of an organization's export (listed in `organizationExporters` in
 * src/features/extensions.ts): its rows for that organization only, with the fields chosen one
 * by one.
 */
export type OrganizationExporter = {
  /** The section's key in the file, in camelCase (`members`, `projects`). */
  name: string;
  rows: (organizationId: string) => Promise<ExportRow[]>;
};

/** The two exports: a person's (/account) and an organization's (Settings > Organization). */
export type ExportKind = "account" | "organization";

/** Where one table's data goes in the data exports (listed in ./tables.ts). */
export type TableExport = { table: string } & (
  | {
      /** The exports that include its rows (only the person's, or only the organization's). */
      in: ExportKind[];
    }
  | {
      /** Why no export includes it. */
      notExported: string;
    }
);
