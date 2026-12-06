import type { ExportRow } from "@/lib/data-export/types";

// The fields an organization's export takes from its projects, chosen one by one: when you add
// a column to the table, decide here whether it goes in the export. Plain functions, tested in
// ./__tests__/export-rows.test.ts.

export function projectRows(
  projects: {
    name: string;
    description: string | null;
    /** The creator's email, or null when their account was deleted. */
    createdBy: string | null;
    createdAt: Date;
    updatedAt: Date;
  }[],
): ExportRow[] {
  return projects.map((project) => ({
    name: project.name,
    description: project.description,
    createdBy: project.createdBy,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  }));
}
