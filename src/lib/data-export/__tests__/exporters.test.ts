import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

// A feature's export section only reaches the files people download once it's listed in
// `organizationExporters` or `accountExporters` (src/features/extensions.ts). This test reads the
// source instead of importing it (those files load the database and React): every exporter
// declared under src/ must be in its list, so a new feature can't leave its records out of the
// exports by forgetting that line. Which tables go in which export is ./tables.test.ts's check.

type Kind = "organization" | "account";

const LISTS: Record<Kind, string> = {
  organization: "organizationExporters",
  account: "accountExporters",
};
const REGISTRY = "src/features/extensions.ts";
const TYPES = "src/lib/data-export/types.ts";

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const file = path.posix.join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sourceFiles(file);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [file] : [];
  });
}

function parse(file: string): ts.SourceFile {
  return ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
}

/**
 * The kind an `OrganizationExporter`/`AccountExporter` type names, also as an array in any
 * spelling (`X[]`, `readonly X[]`, `Array<X>`, `ReadonlyArray<X>`).
 */
function kindOf(type: ts.TypeNode | undefined): Kind | undefined {
  if (!type) return undefined;
  if (ts.isTypeOperatorNode(type) || ts.isParenthesizedTypeNode(type)) return kindOf(type.type);
  if (ts.isArrayTypeNode(type)) return kindOf(type.elementType);
  if (!ts.isTypeReferenceNode(type) || !ts.isIdentifier(type.typeName)) return undefined;
  const name = type.typeName.text;
  if (name === "Array" || name === "ReadonlyArray") return kindOf(type.typeArguments?.[0]);
  if (name === "OrganizationExporter") return "organization";
  if (name === "AccountExporter") return "account";
  return undefined;
}

/** The type a `satisfies` gives, through any `as const` in between. */
function satisfiedType(init: ts.Expression | undefined): ts.TypeNode | undefined {
  if (!init) return undefined;
  if (ts.isSatisfiesExpression(init)) return init.type;
  if (ts.isAsExpression(init) || ts.isParenthesizedExpression(init)) {
    return satisfiedType(init.expression);
  }
  return undefined;
}

/** Every exported `const` typed (or `satisfies`) as an exporter, outside the registry. */
function declaredExporters(): { name: string; kind: Kind; file: string }[] {
  const found: { name: string; kind: Kind; file: string }[] = [];
  for (const file of sourceFiles("src")) {
    if (file === REGISTRY || file === TYPES) continue;
    if (!readFileSync(file, "utf8").includes("Exporter")) continue;
    const source = parse(file);
    for (const statement of source.statements) {
      if (!ts.isVariableStatement(statement)) continue;
      const exported = statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
      if (!exported) continue;
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name)) continue;
        const kind = kindOf(declaration.type) ?? kindOf(satisfiedType(declaration.initializer));
        if (kind) found.push({ name: declaration.name.text, kind, file });
      }
    }
  }
  return found;
}

/** The names each list in the registry holds, spread or not; comments don't count. */
function listed(): Record<Kind, string[]> {
  const source = parse(REGISTRY);
  const names = (list: string): string[] => {
    let elements: ts.NodeArray<ts.Expression> | undefined;
    source.forEachChild(function visit(node) {
      if (
        ts.isVariableDeclaration(node) &&
        ts.isIdentifier(node.name) &&
        node.name.text === list &&
        node.initializer &&
        ts.isArrayLiteralExpression(node.initializer)
      ) {
        elements = node.initializer.elements;
      }
      node.forEachChild(visit);
    });
    expect(elements, `${REGISTRY} defines ${list} as an array`).toBeDefined();
    return elements!.map((element) =>
      (ts.isSpreadElement(element) ? element.expression : element).getText(source),
    );
  };
  return { organization: names(LISTS.organization), account: names(LISTS.account) };
}

describe("data exporters", () => {
  it("are each listed in organizationExporters or accountExporters", () => {
    const lists = listed();
    const missing = declaredExporters()
      .filter(({ name, kind }) => !lists[kind].includes(name))
      .map(({ name, kind, file }) => `${name} (${file}) in ${LISTS[kind]}`);
    expect(missing, `add these to ${REGISTRY}`).toEqual([]);
  });

  it("are found where the kit's own are declared", () => {
    // The sections no copy of the app goes without: if these aren't found, the scan is broken.
    const names = declaredExporters().map(({ name }) => name);
    expect(names).toEqual(
      expect.arrayContaining([
        "organizationExports",
        "billingExports",
        "accountExports",
        "notificationExports",
      ]),
    );
  });
});
