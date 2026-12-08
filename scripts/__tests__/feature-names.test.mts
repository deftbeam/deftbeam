import { existsSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  addEventTypes,
  addOrganizationExporter,
  addTableExport,
  addFeatureMessages,
  addPlanLimit,
  exportedNames,
  featureNames,
  insertAfterLine,
  renamedTable,
  renameFeature,
  renameMessages,
  renameReferences,
  renameSpec,
} from "../feature-names.mjs";

// The tests that read the real files need the Projects example; once
// `pnpm new:feature <name> --replace projects` has turned it into your feature, they're skipped.
const hasExample = existsSync("src/features/projects");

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

describe.skipIf(!hasExample)("against the real template files", () => {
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
  const core = () => JSON.parse(readFileSync("src/i18n/messages/en/core.json", "utf8"));

  it.skipIf(!hasExample)(
    "copies the Projects messages and sidebar label under the new name",
    () => {
      const result = JSON.parse(addFeatureMessages("{}", core(), names) ?? "{}");
      expect(result.testwidgets.nameLabel).toBe("Testwidget name");
      expect(result.testwidgets.usage).toBe("{used} of {limit} testwidgets on the {plan} plan");
      expect(result.shell.nav.testwidgets).toBe("Testwidgets");
    },
  );

  it.skipIf(!hasExample)(
    "writes only the new feature's keys, so the kit's files stay as updates left them",
    () => {
      const result = JSON.parse(addFeatureMessages("{}", core(), names) ?? "{}");
      expect(Object.keys(result).sort()).toEqual(["shell", "testwidgets", "validation"]);
      expect(Object.keys(result.shell)).toEqual(["nav"]);
      expect(Object.keys(result.shell.nav)).toEqual(["testwidgets"]);
      expect(Object.keys(result.validation).every((key) => /testwidget/i.test(key))).toBe(true);
    },
  );

  it("keeps the project's own messages already in the file", () => {
    const own = JSON.stringify({
      invoices: { title: "Invoices" },
      validation: { invoiceNumberRequired: "Enter a number" },
      shell: { nav: { invoices: "Invoices" } },
    });
    const template = {
      projects: { title: "Projects" },
      validation: { projectNameTooLong: "Too long", emailInvalid: "Invalid" },
      shell: { nav: { projects: "Projects", dashboard: "Dashboard" } },
    };
    const result = JSON.parse(addFeatureMessages(own, template, names) ?? "{}");
    expect(result.invoices.title).toBe("Invoices");
    expect(result.testwidgets.title).toBe("Testwidgets");
    expect(result.validation).toEqual({
      invoiceNumberRequired: "Enter a number",
      testwidgetNameTooLong: "Too long",
    });
    expect(result.shell.nav).toEqual({ invoices: "Invoices", testwidgets: "Testwidgets" });
  });

  it("copies a template of the project's own, found among all the messages", () => {
    const template = {
      invoices: { allInvoices: "All invoices" },
      shell: { nav: { invoices: "Invoices" } },
    };
    const from = { plural: "invoices", singular: "invoice" };
    const result = JSON.parse(addFeatureMessages("{}", template, names, from) ?? "{}");
    expect(result.testwidgets.allTestwidgets).toBe("All testwidgets");
    expect(result.shell.nav.testwidgets).toBe("Testwidgets");
  });

  it.skipIf(!hasExample)(
    "renames keys too, so the copied code finds every message it asks for",
    () => {
      const result = JSON.parse(addFeatureMessages("{}", core(), names) ?? "{}");
      expect(result.testwidgets.allTestwidgets).toBe("All testwidgets");
      expect(Object.keys(result.testwidgets).some((key) => /project/i.test(key))).toBe(false);
      // The copied schemas.ts asks for a validation message under the new name.
      expect(result.validation.testwidgetNameTooLong).toBe("Use at most 80 characters");
      const copied = renameFeature(readFileSync("src/features/projects/schemas.ts", "utf8"), names);
      for (const [, key] of copied.matchAll(/"(\w*testwidget\w*)"/gi)) {
        expect(Object.keys(result.validation), key).toContain(key);
      }
    },
  );

  it("returns undefined without a Projects namespace", () => {
    expect(addFeatureMessages("{}", { common: {} }, names)).toBeUndefined();
  });
});

describe("a template other than Projects (--from)", () => {
  const invoices = { plural: "invoices", singular: "invoice" };
  const reports = { plural: "reports", singular: "report" };

  it("renames the template's names, not project's", () => {
    expect(renameFeature("listInvoices(invoice.id); INVOICES; projects", reports, invoices)).toBe(
      "listReports(report.id); REPORTS; projects",
    );
  });

  it("anchors on the template's lines", () => {
    expect(addPlanLimit("  invoices: number;\nlimits: { invoices: 5 }", reports, invoices)).toBe(
      '  invoices: number;\n  /** Limit for the "Reports" feature. */\n  reports: number;\nlimits: { invoices: 5, reports: 5 }',
    );
    expect(
      addEventTypes(
        '  "invoice.deleted",\ntarget?: { type: "user" | "invoice" | "x" }',
        reports,
        invoices,
      ),
    ).toContain('"invoice.deleted",\n  "report.created",\n  "report.deleted",');
  });
});

describe("--replace", () => {
  const names = { plural: "invoices", singular: "invoice" };

  it("finds the names a template file exports, but not a bare Project", () => {
    const source =
      "export async function listProjects() {}\nexport const NewProjectDialog = () => null;\n" +
      "export type Project = {};\nexport function unrelated() {}";
    expect(exportedNames(source)).toEqual(["listProjects", "NewProjectDialog"]);
  });

  it("renames what code uses of the feature", () => {
    const ids = ["listProjects", "NewProjectDialog"];
    const rename = (text: string) => renameReferences(text, names, ids);
    expect(
      rename(
        'import { NewProjectDialog } from "@/features/projects/components/new-project-dialog";',
      ),
    ).toBe('import { NewInvoiceDialog } from "@/features/invoices/components/new-invoice-dialog";');
    expect(rename("const rows = await listProjects();")).toBe("const rows = await listInvoices();");
    expect(rename('href="/projects" `/projects/${id}` /\\/projects$/ "%2Fprojects"')).toBe(
      'href="/invoices" `/invoices/${id}` /\\/invoices$/ "%2Finvoices"',
    );
    expect(
      rename('can(plan, "projects", used); t("recentProjects"); t("items.project.title")'),
    ).toBe('can(plan, "invoices", used); t("recentInvoices"); t("items.invoice.title")');
    expect(rename('case "project.created": return "project_created"; plan.limits.projects')).toBe(
      'case "invoice.created": return "invoice_created"; plan.limits.invoices',
    );
    expect(
      rename('import { member, project } from "@/lib/db/schema";\ndb.select().from(project)'),
    ).toBe('import { member, invoice } from "@/lib/db/schema";\ndb.select().from(invoice)');
    // A lookup by record type keeps matching the type the renamed code records.
    expect(rename("const ATTACHABLE = {\n  project: listProjects,\n};")).toBe(
      "const ATTACHABLE = {\n  invoice: listInvoices,\n};",
    );
    expect(rename("{ project: other, title: project }")).toBe("{ project: other, title: project }");
  });

  it("leaves every other project alone", () => {
    const unrelated = [
      'throw new Error("SENTRY_DSN has no key or project ID");',
      "const projectId = segments.pop();",
      "source.VERCEL_PROJECT_PRODUCTION_URL",
      "// The project API key from PostHog's project settings",
      "test.info().project.use.baseURL",
      'import { member } from "@/lib/db/schema"; // a project of yours',
    ];
    for (const line of unrelated)
      expect(renameReferences(line, names, ["listProjects"])).toBe(line);
  });

  it("renames a spec that walks through the feature, but not Playwright's project", () => {
    expect(
      renameSpec(
        'await page.goto("/projects"); getByLabel("Project name"); test.info().project.use',
        names,
      ),
    ).toBe('await page.goto("/invoices"); getByLabel("Invoice name"); test.info().project.use');
  });

  it("renames message keys in every language and texts only where asked, keeping placeholders", () => {
    const json = '{"projects": {"title": "Projects", "usage": "{projects} projects"}, "a": "项目"}';
    expect(JSON.parse(renameMessages(json, names, true))).toEqual({
      invoices: { title: "Invoices", usage: "{projects} invoices" },
      a: "项目",
    });
    expect(JSON.parse(renameMessages(json, names, false))).toEqual({
      invoices: { title: "Projects", usage: "{projects} projects" },
      a: "项目",
    });
  });
});
