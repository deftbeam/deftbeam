import { getTableName, is } from "drizzle-orm";
import { getTableConfig, PgTable, pgTable, text } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import { keptOnOrganizationDeletion } from "../organization-deletion";
import * as schema from "../schema";

// Every table that points at an organization decides what deleting the organization does to it
// (./organization-deletion.ts). A new table that keeps its rows, or forgets the foreign key,
// fails here until someone has written down why and what guards the deletion.

const organizationTable = getTableName(schema.organization);

/** "organization_id" and "organizationId" alike. */
const isOrganizationIdColumn = (name: string) =>
  name.replace(/_/g, "").toLowerCase() === "organizationid";

interface OrganizationLink {
  table: string;
  /** The foreign key's ON DELETE, or null for a column with no foreign key to `organization`. */
  onDelete: string | null;
}

/** The tables among `values` that point at `organization`, and what their deletion does. */
function organizationLinks(values: unknown[]): OrganizationLink[] {
  return values
    .filter((value): value is PgTable => is(value, PgTable))
    .flatMap((table): OrganizationLink[] => {
      const config = getTableConfig(table);
      if (config.name === organizationTable) return [];
      const keys = config.foreignKeys.filter(
        (key) => getTableName(key.reference().foreignTable) === organizationTable,
      );
      if (keys.length > 0) {
        return keys.map((key) => ({ table: config.name, onDelete: key.onDelete ?? "no action" }));
      }
      return config.columns.some((column) => isOrganizationIdColumn(column.name))
        ? [{ table: config.name, onDelete: null }]
        : [];
    });
}

/** The tables that would strand data, unless listed in `kept`. */
function undecided(links: OrganizationLink[], kept: Set<string>) {
  return links
    .filter((link) => link.onDelete !== "cascade" && !kept.has(link.table))
    .map((link) => `${link.table} (${link.onDelete ?? "no foreign key"})`);
}

const links = organizationLinks(Object.values(schema));
const keptTables = new Set(keptOnOrganizationDeletion.map((entry) => entry.table));

describe("deleting an organization", () => {
  it("finds the tables that point at organizations", () => {
    // Memberships and invitations at least. An empty list would mean the schema reading broke,
    // and every other check here would pass for nothing.
    expect(links.map((link) => link.table)).toEqual(
      expect.arrayContaining(["member", "invitation"]),
    );
  });

  it("removes their data, unless the table is listed with why it keeps it", () => {
    expect(
      undecided(links, keptTables),
      'use onDelete: "cascade", or list the table in src/lib/db/organization-deletion.ts',
    ).toEqual([]);
  });

  it("lists only tables that really keep their rows, once each", () => {
    const keeping = new Set(
      links.filter((link) => link.onDelete !== "cascade").map((link) => link.table),
    );
    const names = keptOnOrganizationDeletion.map((entry) => entry.table);
    expect(names.filter((name) => !keeping.has(name))).toEqual([]);
    expect(new Set(names).size).toBe(names.length);
  });

  it("says, for each kept table, why and what guards the deletion", () => {
    for (const entry of keptOnOrganizationDeletion) {
      expect(entry.reason.length, entry.table).toBeGreaterThan(20);
      expect(entry.guard.length, entry.table).toBeGreaterThan(20);
    }
  });

  it("catches a table that keeps its rows, and one with no foreign key", () => {
    // What a product adds that the kit doesn't have: a record of a sale kept after its
    // organization goes, and a table that stores the ID without a foreign key.
    const sale = pgTable("sale", {
      id: text().primaryKey(),
      organizationId: text().references(() => schema.organization.id, { onDelete: "set null" }),
    });
    const loose = pgTable("loose", { id: text().primaryKey(), organizationId: text() });
    const cascading = pgTable("cascading", {
      id: text().primaryKey(),
      organizationId: text()
        .notNull()
        .references(() => schema.organization.id, { onDelete: "cascade" }),
    });
    const found = organizationLinks([schema.organization, sale, loose, cascading]);

    expect(undecided(found, new Set())).toEqual(["sale (set null)", "loose (no foreign key)"]);
    expect(undecided(found, new Set(["sale", "loose"]))).toEqual([]);
  });
});
