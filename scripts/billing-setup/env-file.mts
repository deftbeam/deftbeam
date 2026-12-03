// `pnpm billing:setup --write`: adds variables to .env without changing any that already has a
// value, except the ones named in `overwrite` (prices the provider refuses: keeping them only
// keeps checkout broken).

export type EnvChanges = {
  text: string;
  /** Filled in (empty before) or added (missing before). */
  written: string[];
  /** Already set to something else: left as it is. */
  kept: { name: string; current: string; wanted: string }[];
};

const LINE = /^\s*([A-Z][A-Z0-9_]*)\s*=(.*)$/;

/** The value of an .env line, without quotes. */
function valueOf(raw: string) {
  const value = raw.trim();
  return /^(["']).*\1$/.test(value) ? value.slice(1, -1) : value;
}

export function withVariables(
  text: string,
  values: Record<string, string>,
  overwrite: string[] = [],
): EnvChanges {
  const lines = text.split("\n");
  const seen = new Set<string>();
  const written: string[] = [];
  const kept: EnvChanges["kept"] = [];

  for (const [index, line] of lines.entries()) {
    const match = LINE.exec(line);
    if (!match) continue;
    const [, name, raw] = match;
    if (!(name! in values) || seen.has(name!)) continue;
    seen.add(name!);
    const current = valueOf(raw!);
    if (current === "" || (current !== values[name!] && overwrite.includes(name!))) {
      lines[index] = `${name}=${values[name!]}`;
      written.push(name!);
    } else if (current !== values[name!]) {
      kept.push({ name: name!, current, wanted: values[name!]! });
    }
  }

  const missing = Object.keys(values).filter((name) => !seen.has(name));
  if (missing.length) {
    while (lines.length && lines.at(-1) === "") lines.pop();
    lines.push(
      "",
      "# Added by pnpm billing:setup",
      ...missing.map((name) => `${name}=${values[name]}`),
    );
    written.push(...missing);
  }
  const result = lines.join("\n");
  return { text: result.endsWith("\n") ? result : `${result}\n`, written, kept };
}
