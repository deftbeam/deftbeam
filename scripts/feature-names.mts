// Pure helpers for `pnpm new:feature`, kept apart from the file system work so they can be
// unit-tested (__tests__/feature-names.test.mts). Each takes the template's names last (`from`),
// Projects unless `--from` or `--replace` names another feature.

export type FeatureNames = {
  /** Lowercase plural: the route, folder and limit name ("reports"). */
  plural: string;
  /** Lowercase singular: the table and record name ("report"). */
  singular: string;
};

/** The example feature every copy of the kit starts with, and the default template. */
export const EXAMPLE: FeatureNames = { plural: "projects", singular: "project" };

/**
 * Validates the name given to `pnpm new:feature` and derives its singular. One lowercase word
 * keeps every derived name unambiguous; rename by hand afterwards for multi-word features.
 */
export function featureNames(input: string, singular?: string): FeatureNames {
  const plural = input.trim();
  if (!/^[a-z]{3,30}$/.test(plural)) {
    throw new Error(
      `"${input}" isn't one lowercase word of 3-30 letters. Use a plural like "reports" or ` +
        '"invoices", and rename by hand afterwards if you need more words.',
    );
  }
  if (singular !== undefined) {
    if (!/^[a-z]{2,30}$/.test(singular) || singular === plural) {
      throw new Error(`--singular must be one lowercase word, different from "${plural}".`);
    }
    return { plural, singular };
  }
  if (/ies$/.test(plural)) return { plural, singular: plural.replace(/ies$/, "y") };
  if (/(s|x|z|ch|sh)es$/.test(plural)) return { plural, singular: plural.replace(/es$/, "") };
  if (/[^s]s$/.test(plural)) return { plural, singular: plural.slice(0, -1) };
  throw new Error(`Can't tell the singular of "${plural}"; pass it with --singular.`);
}

function capitalize(word: string): string {
  return word[0].toUpperCase() + word.slice(1);
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

/** Every written form of a feature's names, longest first so "projects" wins over "project". */
function forms(names: FeatureNames): string[] {
  return [names.plural, names.singular]
    .flatMap((word) => [word, capitalize(word), word.toUpperCase()])
    .sort((a, b) => b.length - a.length);
}

/** Rewrites every form of the template's names ("project(s)") to the new feature's. */
export function renameFeature(text: string, names: FeatureNames, from = EXAMPLE): string {
  const to: Record<string, string> = {
    [from.plural]: names.plural,
    [capitalize(from.plural)]: capitalize(names.plural),
    [from.plural.toUpperCase()]: names.plural.toUpperCase(),
    [from.singular]: names.singular,
    [capitalize(from.singular)]: capitalize(names.singular),
    [from.singular.toUpperCase()]: names.singular.toUpperCase(),
  };
  const pattern = new RegExp(forms(from).map(escape).join("|"), "g");
  return text.replace(pattern, (match) => to[match]);
}

/**
 * Inserts `addition` on a new line after the first line matching `anchor`, with the same
 * indentation. Undefined when no line matches, so the caller can list a manual step instead.
 */
export function insertAfterLine(
  text: string,
  anchor: RegExp,
  addition: string,
): string | undefined {
  const lines = text.split("\n");
  const index = lines.findIndex((line) => anchor.test(line));
  if (index === -1) return undefined;
  const indent = lines[index].match(/^\s*/)?.[0] ?? "";
  lines.splice(index + 1, 0, ...addition.split("\n").map((line) => indent + line));
  return lines.join("\n");
}

/**
 * Adds the feature's limit to src/config/plans.ts, starting from the template's values on
 * every plan. Undefined when the file no longer has the template's limit to copy.
 */
export function addPlanLimit(
  text: string,
  names: FeatureNames,
  from = EXAMPLE,
): string | undefined {
  const typed = insertAfterLine(
    text,
    new RegExp(`^\\s*${from.plural}: number;$`),
    `/** Limit for the "${capitalize(names.plural)}" feature. */\n${names.plural}: number;`,
  );
  if (!typed) return undefined;
  let plans = 0;
  // Right after the template's `<plural>: <value>` in each plan's limits, wherever it sits.
  const result = typed.replace(
    new RegExp(`(limits: \\{[^}]*?\\b${from.plural}: ([^,}\\s]+))`, "g"),
    (_, head: string, value: string) => {
      plans += 1;
      return `${head}, ${names.plural}: ${value}`;
    },
  );
  return plans > 0 ? result : undefined;
}

/**
 * Adds the feature's `<singular>.created` and `.deleted` events, and its record as an event
 * target, to src/lib/events/types.ts: the copied actions record both. Undefined when the file
 * no longer has the template's lines to copy.
 */
export function addEventTypes(
  text: string,
  names: FeatureNames,
  from = EXAMPLE,
): string | undefined {
  const typed = insertAfterLine(
    text,
    new RegExp(`^\\s*"${from.singular}\\.deleted",$`),
    `"${names.singular}.created",\n"${names.singular}.deleted",`,
  );
  const target = `| "${from.singular}" |`;
  if (!typed || !typed.includes(target)) return undefined;
  return typed.replace(target, `| "${from.singular}" | "${names.singular}" |`);
}

/**
 * Decides the feature's table for the data exports in src/lib/data-export/tables.ts, the same
 * way as the template's table, whose line it copies. Undefined when that line is gone.
 */
export function addTableExport(
  text: string,
  names: FeatureNames,
  from = EXAMPLE,
): string | undefined {
  const anchor = new RegExp(`^\\s*\\{ table: "${from.singular}",`);
  const line = text.split("\n").find((candidate) => anchor.test(candidate));
  if (!line) return undefined;
  return insertAfterLine(text, anchor, renameFeature(line.trim(), names, from));
}

/**
 * Adds the feature's section to `organizationExporters` in src/features/extensions.ts, after the
 * template's, with its import: the copied src/features/<name>/export.ts. Undefined when the
 * template's line or its import is gone.
 */
export function addOrganizationExporter(
  text: string,
  names: FeatureNames,
  from = EXAMPLE,
): string | undefined {
  const exporter = `${from.singular}Export`;
  const imported = `import { ${exporter} } from "@/features/${from.plural}/export";`;
  const withImport = insertAfterLine(
    text,
    new RegExp(`^${escape(imported)}$`),
    renameFeature(imported, names, from),
  );
  return (
    withImport &&
    insertAfterLine(withImport, new RegExp(`^\\s*${exporter},$`), `${names.singular}Export,`)
  );
}

/** The template's table definition in app-schema.ts, renamed, or undefined if it's gone. */
export function renamedTable(
  schema: string,
  names: FeatureNames,
  from = EXAMPLE,
): string | undefined {
  const table = schema.match(
    new RegExp(`export const ${from.singular} = pgTable\\([\\s\\S]*?\\n\\);\\n`),
  )?.[0];
  return table && renameFeature(table, names, from);
}

type Messages = { [key: string]: string | Messages };

/** The object at `key` in `messages`, created when it isn't there yet. */
function namespace(messages: Messages, key: string): Messages {
  const existing = messages[key];
  if (typeof existing === "object") return existing;
  const created: Messages = {};
  messages[key] = created;
  return created;
}

/**
 * Adds the feature's messages to the project's own messages file (`app.json`, which kit updates
 * never touch): a renamed copy of the template's namespace, its validation messages, and its
 * sidebar label, read from `template`, all of the language's messages merged. Keys are renamed as
 * well as texts, because the copied code asks for them by their renamed names (`allProjects`
 * becomes `allReports`). Undefined when the template has no namespace to copy.
 */
export function addFeatureMessages(
  json: string,
  template: Messages,
  names: FeatureNames,
  from = EXAMPLE,
): string | undefined {
  const source = template[from.plural];
  if (typeof source !== "object") return undefined;
  const messages = JSON.parse(json) as Messages;
  const rename = (node: Messages): Messages =>
    Object.fromEntries(
      Object.entries(node).map(([key, value]) => [
        renameFeature(key, names, from),
        typeof value === "string" ? renameFeature(value, names, from) : rename(value),
      ]),
    );
  messages[names.plural] = rename(source);
  const validation = template.validation;
  if (typeof validation === "object") {
    for (const [key, value] of Object.entries(validation)) {
      if (new RegExp(from.singular, "i").test(key) && typeof value === "string") {
        namespace(messages, "validation")[renameFeature(key, names, from)] = renameFeature(
          value,
          names,
          from,
        );
      }
    }
  }
  const shell = template.shell;
  if (typeof shell === "object" && typeof shell.nav === "object") {
    const label = shell.nav[from.plural];
    namespace(namespace(messages, "shell"), "nav")[names.plural] =
      typeof label === "string" ? renameFeature(label, names, from) : names.plural;
  }
  return `${JSON.stringify(messages, null, 2)}\n`;
}

// --- `--replace`: the template becomes the new feature, in place ---------------------------

/** Names a template file exports that carry its name (`listProjects`, `NewProjectDialog`). */
export function exportedNames(source: string, from = EXAMPLE): string[] {
  const named = new RegExp(forms(from).map(escape).join("|"));
  const found = [
    ...source.matchAll(
      /export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|class|type|interface|enum)\s+(\w+)/g,
    ),
  ].map((match) => match[1]);
  // A bare "Project" or "project" (the table) is too common a word to rename everywhere.
  return found.filter((name) => named.test(name) && !forms(from).includes(name));
}

/**
 * Renames what code elsewhere uses of the replaced feature, and nothing else that happens to say
 * "project" (a PostHog or Sentry project, a Vercel project URL): its import path, the names its
 * files export, its route, and quoted keys made of its name (the plan limit `"projects"`, the
 * table and record type `"project"`, events like `"project.created"`, message keys like
 * `"recentProjects"` or `"preview.navProjects"`), and its limit read as `limits.projects`.
 */
export function renameReferences(
  text: string,
  names: FeatureNames,
  identifiers: string[],
  from = EXAMPLE,
): string {
  const rename = (match: string) => renameFeature(match, names, from);
  // Its paths, file names included (`features/projects/components/new-project-dialog`).
  let out = text.replace(new RegExp(`(?:features|e2e)/${from.plural}\\b[\\w/.-]*`, "g"), rename);
  // Its table, where a file imports it by name from the schema, and `schema.project`.
  const table = new RegExp(
    `import\\s+(?:type\\s+)?\\{[^}]*\\b${from.singular}\\b[^}]*\\}\\s*from\\s*["'][^"']*db/(?:app-)?schema["']`,
  );
  if (table.test(out)) {
    out = out.replace(new RegExp(`\\b${from.singular}\\b`, "g"), names.singular);
  }
  out = out.replace(new RegExp(`\\bschema\\.${from.singular}\\b`, "g"), `schema.${names.singular}`);
  if (identifiers.length > 0) {
    const ids = identifiers.map(escape).join("|");
    // A key named after it whose value is one of its exports, as in a lookup by record type
    // (`project: getProject`): the type follows the rename the feature's own code makes.
    out = out.replace(
      new RegExp(`(^|[{,]\\s*|\\n\\s*)(${from.singular}|${from.plural}): (?=(?:${ids})\\b)`, "g"),
      (_, head: string, key: string) => `${head}${rename(key)}: `,
    );
    out = out.replace(new RegExp(`\\b(?:${ids})\\b`, "g"), rename);
  }
  // The route: "/projects", `/projects/${id}`, a regex's \/projects, a URL-encoded %2Fprojects.
  out = out.replace(
    new RegExp(`(?<![\\w.-])(\\\\?/|%2F)${from.plural}\\b`, "g"),
    (_, slash: string) => `${slash}${names.plural}`,
  );
  // A quoted key made only of letters, dots and underscores, with the feature's name in it.
  const word = forms(from).map(escape).join("|");
  out = out.replace(
    new RegExp(`(["'\`])([a-z][A-Za-z_.]*)?(${word})([A-Za-z_.]*)\\1`, "g"),
    (match: string, quote: string, head = "", name: string, tail: string) =>
      /^[A-Z]+$/.test(name) && !head && !tail
        ? match
        : `${quote}${head}${rename(name)}${tail}${quote}`,
  );
  return out.replace(new RegExp(`\\blimits\\.${from.plural}\\b`, "g"), `limits.${names.plural}`);
}

/**
 * Renames an end-to-end spec that walks through the replaced feature: every form of its name,
 * except Playwright's own `test.info().project`, which is about the browser configuration.
 */
export function renameSpec(text: string, names: FeatureNames, from = EXAMPLE): string {
  // A stand-in without the feature's name in it, or the rename would reach it too.
  const kept = "\u0000PLAYWRIGHT_CONFIG\u0000";
  return renameFeature(text.replaceAll("info().project", kept), names, from).replaceAll(
    kept,
    "info().project",
  );
}

/**
 * Renames the replaced feature in one messages file: every key with its name, in every language,
 * since code asks for keys by name; and, with `texts`, what the messages say too (the English
 * file). Placeholders such as `{projects}` stay as they are: code fills them in by that name.
 */
export function renameMessages(
  json: string,
  names: FeatureNames,
  texts: boolean,
  from = EXAMPLE,
): string {
  const renameText = (value: string) =>
    value
      .split(/(\{[^{}]*\})/)
      .map((part) => (part.startsWith("{") ? part : renameFeature(part, names, from)))
      .join("");
  const walk = (node: Messages): Messages =>
    Object.fromEntries(
      Object.entries(node).map(([key, value]) => [
        renameFeature(key, names, from),
        typeof value === "string" ? (texts ? renameText(value) : value) : walk(value),
      ]),
    );
  return `${JSON.stringify(walk(JSON.parse(json) as Messages), null, 2)}\n`;
}
