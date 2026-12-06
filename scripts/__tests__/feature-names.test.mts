import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  addEventTypes,
  addOrganizationExporter,
  addTableExport,
  addFeatureMessages,
  addPlanLimit,
  featureNames,
  insertAfterLine,
  renamedTable,
  renameFeature,
} from "../feature-names.mjs";

describe("featureNames", () => {
  it("derives the singular of regular plurals", () => {
    expect(featureNames("reports")).toEqual({ plural: "reports", singular: "report" });
    expect(featureNames("companies").singular).toBe("company");
    expect(featureNames("boxes").singular).toBe("box");
    expect(featureNames("searches").singular).toBe("search");
    expect(featureNames("invoices").singular).toBe("invoice");
  });

  it("takes an explicit singular", () => {
    expect(featureNames("people", "person")).toEqual({ plural: "people", singular: "person" });
  });

  it("refuses names that aren't one lowercase plural word", () => {
    expect(() => featureNames("Reports")).toThrow(/lowercase/);
    expect(() => featureNames("support-tickets")).toThrow(/lowercase/);
    expect(() => featureNames("ab")).toThrow(/3-30/);
    expect(() => featureNames("people")).toThrow(/--singular/);
    expect(() => featureNames("glass")).toThrow(/--singular/);
    expect(() => featureNames("reports", "reports")).toThrow(/different/);
  });
});

describe("renameFeature", () => {
  const names = { plural: "invoices", singular: "invoice" };

  it("renames every form of project, plural first", () => {
    expect(
      renameFeature(
        'createProject(project.id); listProjects(); "No projects yet"; <h1>Projects</h1>; PROJECT',
        names,
      ),
    ).toBe(
      'createInvoice(invoice.id); listInvoices(); "No invoices yet"; <h1>Invoices</h1>; INVOICE',
    );
  });

  it("renames file paths", () => {
    expect(renameFeature("src/features/projects/components/create-project-form.tsx", names)).toBe(
      "src/features/invoices/components/create-invoice-form.tsx",
    );
  });
});

describe("insertAfterLine", () => {
  it("inserts with the anchor's indentation", () => {
    expect(insertAfterLine('  a: [\n    "/projects",\n  ]', /"\/projects",$/, '"/reports",')).toBe(
      '  a: [\n    "/projects",\n    "/reports",\n  ]',
    );
  });

  it("returns undefined when the anchor is gone", () => {
    expect(insertAfterLine("nothing here", /projects/, "x")).toBeUndefined();
  });
});

describe("against the real template files", () => {
  it("adds the limit to the type and every plan, wherever projects sits", () => {
    const widgets = { plural: "testwidgets", singular: "testwidget" };
    const source = readFileSync("src/config/plans.ts", "utf8");
    const plans = addPlanLimit(source, widgets) ?? "";
    expect(plans).toContain("  testwidgets: number;");
    const limits = [...plans.matchAll(/limits: \{([^}]*)\}/g)].map((match) => match[1]);
    // One per plan, however many config/plans.ts has.
    expect(limits).toHaveLength([...source.matchAll(/^ {4}id: "/gm)].length);
    for (const entry of limits) {
      const projects = entry.match(/projects: ([^,\s]+)/)?.[1];
      expect(entry).toContain(`projects: ${projects}, testwidgets: ${projects}`);
    }
    // Not only when projects comes last.
    expect(
      addPlanLimit("  projects: number;\nlimits: { projects: 3, reports: 3 }", widgets),
    ).toContain("limits: { projects: 3, testwidgets: 3, reports: 3 }");
  });

  it("adds the feature's event types and target", () => {
    const widgets = { plural: "testwidgets", singular: "testwidget" };
    const source = readFileSync("src/lib/events/types.ts", "utf8");
    const result = addEventTypes(source, widgets) ?? "";
    expect(result).toContain(
      '"project.deleted",\n  "testwidget.created",\n  "testwidget.deleted",',
    );
    expect(result).toContain('| "project" | "testwidget" |');
    expect(
      addEventTypes('export const EVENT_TYPES = ["member.invited"];', widgets),
    ).toBeUndefined();
  });

  it("decides the feature's table for the data exports like the project table", () => {
    const widgets = { plural: "testwidgets", singular: "testwidget" };
    const source = readFileSync("src/lib/data-export/tables.ts", "utf8");
    const result = addTableExport(source, widgets) ?? "";
    expect(result).toContain(
      '  { table: "project", in: ["organization"] },\n  { table: "testwidget", in: ["organization"] },',
    );
    expect(addTableExport("const kitTables = [];", widgets)).toBeUndefined();
  });

  it("adds the feature's section to the organization's export after the projects one", () => {
    const widgets = { plural: "testwidgets", singular: "testwidget" };
    const source = readFileSync("src/features/extensions.ts", "utf8");
    const result = addOrganizationExporter(source, widgets) ?? "";
    expect(result).toContain(
      'import { projectExport } from "@/features/projects/export";\nimport { testwidgetExport } from "@/features/testwidgets/export";',
    );
    // Features generated before it may follow; the new one goes right after Projects.
    expect(result).toContain("  projectExport,\n  testwidgetExport,\n");
    expect(
      addOrganizationExporter("export const organizationExporters = [];", widgets),
    ).toBeUndefined();
  });

  it("copies the project table", () => {
    const names = { plural: "testwidgets", singular: "testwidget" };
    const table = renamedTable(readFileSync("src/lib/db/app-schema.ts", "utf8"), names);
    expect(table).toMatch(/^export const testwidget = pgTable\(\n {2}"testwidget",/);
    expect(table).toContain('index("testwidget_organization_id_idx")');
    expect(table).not.toMatch(/project/i);
  });
});

describe("addFeatureMessages", () => {
  const names = { plural: "testwidgets", singular: "testwidget" };

  it("copies the Projects messages and sidebar label under the new name", () => {
    const result = JSON.parse(
      addFeatureMessages(readFileSync("src/i18n/messages/en/core.json", "utf8"), names) ?? "{}",
    );
    expect(result.testwidgets.nameLabel).toBe("Testwidget name");
    expect(result.testwidgets.usage).toBe("{used} of {limit} testwidgets on the {plan} plan");
    expect(result.shell.nav.testwidgets).toBe("Testwidgets");
    expect(result.projects.nameLabel).toBe("Project name");
  });

  it("renames keys too, so the copied code finds every message it asks for", () => {
    const en = readFileSync("src/i18n/messages/en/core.json", "utf8");
    const result = JSON.parse(addFeatureMessages(en, names) ?? "{}");
    expect(result.testwidgets.allTestwidgets).toBe("All testwidgets");
    expect(Object.keys(result.testwidgets).some((key) => /project/i.test(key))).toBe(false);
    // The copied schemas.ts asks for a validation message under the new name.
    expect(result.validation.testwidgetNameTooLong).toBe("Use at most 80 characters");
    const copied = renameFeature(readFileSync("src/features/projects/schemas.ts", "utf8"), names);
    for (const [, key] of copied.matchAll(/"(\w*testwidget\w*)"/gi)) {
      expect(Object.keys(result.validation), key).toContain(key);
    }
  });

  it("returns undefined without a Projects namespace", () => {
    expect(addFeatureMessages('{"common": {}}', names)).toBeUndefined();
  });
});
