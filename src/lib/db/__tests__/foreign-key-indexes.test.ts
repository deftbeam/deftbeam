import { is } from "drizzle-orm";
import { getTableConfig, PgTable, pgTable, text } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import * as schema from "../schema";

// Postgres indexes a primary key, not the columns that point at it. Without an index of their own,
// deleting one user or organization reads the whole of every table that references it. So each
// foreign key column comes first in an index, unless its table stays small.

/** "table.column" of foreign keys left without an index, and why that's fine. */
const SMALL_TABLES: Record<string, string> = {
  "invitation.inviter_id": "the daily cleanup deletes invitations 30 days after they expire",
  "organization_deletion.requested_by_id": "only the organizations waiting to be deleted",
  "demo_sandbox.organization_id": "only a hosted demo has rows, each for a few hours",
  "demo_email.invitation_id": "only a hosted demo has rows, each for a few hours",
};

/** The name in the database: columns the schema doesn't name are stored in snake_case. */
const stored = (name: string) => name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

/** The foreign keys among `values` whose column no index, key or unique constraint starts with. */
function unindexed(values: unknown[]): string[] {
  return values
    .filter((value): value is PgTable => is(value, PgTable))
    .flatMap((table) => {
      const { name, columns, foreignKeys, indexes, primaryKeys, uniqueConstraints } =
        getTableConfig(table);
      const leading = new Set<unknown>([
        ...columns.filter((column) => column.primary || column.isUnique).map(({ name }) => name),
        ...primaryKeys.map((key) => key.columns[0]?.name),
        ...uniqueConstraints.map((key) => key.columns[0]?.name),
        ...indexes.map(({ config: { columns } }) => {
          const [first] = columns;
          return first && "name" in first ? first.name : undefined;
        }),
      ]);
      return foreignKeys
        .map((key) => key.reference().columns[0]!.name)
        .filter((column) => !leading.has(column))
        .map((column) => `${name}.${stored(column)}`);
    });
}

describe("foreign keys", () => {
  it("have an index, unless the table stays small", () => {
    expect(
      unindexed(Object.values(schema)).filter((key) => !(key in SMALL_TABLES)),
      "add an index that starts with the column, or list it in SMALL_TABLES with the reason",
    ).toEqual([]);
  });

  it("are found when they have none", () => {
    const loose = pgTable("loose", {
      id: text("id").primaryKey(),
      userId: text("user_id").references(() => schema.user.id),
    });
    expect(unindexed([loose])).toEqual(["loose.user_id"]);
  });
});
