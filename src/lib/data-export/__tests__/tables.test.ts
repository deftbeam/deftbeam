import { getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import * as schema from "../../db/schema";

import { tableExports } from "../tables";

const tables = (Object.values(schema) as unknown[])
  .filter((value): value is PgTable => is(value, PgTable))
  .map((table) => getTableName(table));

describe("table exports", () => {
  it("decide every table: which exports include it, or why none does", () => {
    const decided = new Set(tableExports.map((entry) => entry.table));
    const undecided = tables.filter((table) => !decided.has(table));
    expect(undecided, "add these to src/lib/data-export/tables.ts").toEqual([]);
  });

  it("name only tables that exist, once each", () => {
    const names = tableExports.map((entry) => entry.table);
    expect(names.filter((name) => !tables.includes(name))).toEqual([]);
    expect(new Set(names).size).toBe(names.length);
  });

  it("give a reason for every table no export includes", () => {
    for (const entry of tableExports) {
      if ("notExported" in entry) expect(entry.notExported.length, entry.table).toBeGreaterThan(10);
    }
  });
});
