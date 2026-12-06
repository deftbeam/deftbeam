import { describe, expect, it } from "vitest";

import { cleanRows } from "@/lib/data-export/write";

import { projectRows } from "../export-rows";

const at = new Date("2026-01-02T03:04:05Z");

describe("projects in an organization's export", () => {
  it("gives each project's fields and its creator's email, not internal IDs", () => {
    const stored = {
      id: "project_1",
      organizationId: "org_1",
      createdById: "user_1",
      name: "Launch",
      description: null,
      createdBy: "ada@example.com",
      createdAt: at,
      updatedAt: at,
    };
    const rows = cleanRows(projectRows([stored]));
    expect(rows).toEqual([
      {
        name: "Launch",
        description: null,
        createdBy: "ada@example.com",
        createdAt: at.toISOString(),
        updatedAt: at.toISOString(),
      },
    ]);
    expect(JSON.stringify(rows)).not.toMatch(/project_1|org_1|user_1/);
  });
});
