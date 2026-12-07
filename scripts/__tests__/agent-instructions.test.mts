import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// The instructions coding agents read (AGENTS.md, CLAUDE.md, CLAUDE.md's "Claude Code"): one set
// of rules for every agent, in a form each of them actually loads.

const root = path.resolve(import.meta.dirname, "../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

const scripts = Object.keys(
  (JSON.parse(read("package.json")) as { scripts: Record<string, string> }).scripts,
);

/** Fails for a repository path or `pnpm` script that `text` (from `file`) names but doesn't exist. */
function expectNamesExist(file: string, text: string) {
  const code = [...text.matchAll(/`([^`\n]+)`/g)].map((match) => match[1]!);
  // A repository path, with no placeholder (`<name>`) or pattern in it; a line number or
  // trailing slash is dropped.
  const paths = code
    .filter((span) => /^(src|docs|e2e|scripts|drizzle|\.agents|\.claude)\//.test(span))
    .filter((span) => !/[<*{ ]/.test(span))
    .map((span) => span.replace(/:\d+$/, "").replace(/\/$/, ""));
  for (const target of paths) {
    expect(existsSync(path.join(root, target)), `${file} names ${target}`).toBe(true);
  }
  // `pnpm <script>` at the start of a code span or block; built-in commands are skipped.
  const commands = [...text.matchAll(/(?:^|`)pnpm ([a-z][\w:-]*)/gm)].map((m) => m[1]!);
  const builtIn = new Set(["install", "add", "exec", "dlx", "audit", "licenses"]);
  for (const command of commands.filter((name) => !builtIn.has(name))) {
    expect(scripts, `${file} runs pnpm ${command}`).toContain(command);
  }
}

/** A SKILL.md's `name` and `description`, from its frontmatter. */
function frontmatter(file: string) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(read(file));
  const field = (key: string) =>
    new RegExp(`^${key}:\\s*(.+)$`, "m").exec(match?.[1] ?? "")?.[1]?.trim();
  return { name: field("name"), description: field("description") };
}

describe("agent instructions", () => {
  it("keep AGENTS.md within what Codex reads (32 KiB by default)", () => {
    const bytes = Buffer.byteLength(read("AGENTS.md"));
    // Past this, Codex silently stops reading: move reference material to docs/ instead.
    expect(bytes).toBeLessThanOrEqual(32 * 1024);
  });

  it("keep the Next.js block that `next dev` maintains in AGENTS.md", () => {
    const agents = read("AGENTS.md");
    expect(agents).toContain("<!-- BEGIN:nextjs-agent-rules -->");
    expect(agents).toContain("<!-- END:nextjs-agent-rules -->");
  });

  it("give Claude Code the same rules: CLAUDE.md imports AGENTS.md", () => {
    expect(read("CLAUDE.md")).toMatch(/^@AGENTS\.md$/m);
  });

  it("point GitHub Copilot and Cursor at AGENTS.md", () => {
    expect(read(".github/copilot-instructions.md")).toContain("AGENTS.md");
    const cursor = read(".cursor/rules/project.mdc");
    expect(cursor).toContain("alwaysApply: true");
    expect(cursor).toContain("AGENTS.md");
  });

  it("list every shared skill for Claude Code too, with the same name and description", () => {
    const skills = readdirSync(path.join(root, ".agents/skills"));
    expect(skills.length).toBeGreaterThan(0);
    for (const skill of skills) {
      const shared = frontmatter(`.agents/skills/${skill}/SKILL.md`);
      expect(shared.name, `.agents/skills/${skill}`).toBe(skill);
      expect(shared.description?.length ?? 0).toBeGreaterThan(20);
      const pointer = `.claude/skills/${skill}/SKILL.md`;
      expect(existsSync(path.join(root, pointer)), pointer).toBe(true);
      expect(frontmatter(pointer)).toEqual(shared);
      expect(read(pointer)).toContain(`.agents/skills/${skill}/SKILL.md`);
    }
  });

  it("name only files and pnpm scripts that exist in each skill", () => {
    for (const skill of readdirSync(path.join(root, ".agents/skills"))) {
      const file = `.agents/skills/${skill}/SKILL.md`;
      expectNamesExist(file, read(file));
    }
  });

  // The table of where each change goes is the first thing an owner reads: a renamed file would
  // send them nowhere. Only up to the first subsection, whose walkthrough names files to create.
  it('name only files and pnpm scripts that exist in README\'s "Make it yours"', () => {
    const section = /\n## Make it yours\n([\s\S]*?)\n#{2,3} /.exec(read("README.md"))?.[1];
    expect(section, 'README.md has "## Make it yours"').toBeDefined();
    expect(section).toContain("src/config/plans.ts");
    expectNamesExist("README.md", section!);
  });

  it('name only skills that exist in README\'s "With an AI coding agent"', () => {
    const section = /\n### With an AI coding agent\n([\s\S]*?)\n## /.exec(read("README.md"))?.[1];
    expect(section, 'README.md has "### With an AI coding agent"').toBeDefined();
    const skills = new Set(readdirSync(path.join(root, ".agents/skills")));
    const mentioned = new Set([
      ...[...section!.matchAll(/`\/?([a-z]+(?:-[a-z]+)+)`/g)].map((m) => m[1]!),
      ...[...section!.matchAll(/\bFollow the ([a-z]+(?:-[a-z]+)+) skill\b/g)].map((m) => m[1]!),
    ]);
    expect(mentioned.size).toBeGreaterThan(0);
    for (const skill of mentioned) {
      expect(skills, `README.md names skill "${skill}"`).toContain(skill);
    }
  });

  // `pnpm dev:setup` ends by naming the first files to edit: the first thing a new owner follows.
  it("name only files and pnpm scripts that exist at the end of pnpm dev:setup", () => {
    const message = /✔ Setup complete([\s\S]*?)`\);/.exec(read("scripts/setup.mjs"))?.[1];
    expect(message, "scripts/setup.mjs ends with its closing message").toBeDefined();
    expect(message).toContain("src/config/plans.ts");
    const paths = [
      ...message!.matchAll(/(?<![\w/.])((?:src|docs|scripts|\.agents)\/[\w./-]*\w|README\.md)/g),
    ].map((match) => match[1]!);
    expect(paths.length).toBeGreaterThan(3);
    for (const target of paths) {
      expect(existsSync(path.join(root, target)), `scripts/setup.mjs names ${target}`).toBe(true);
    }
    for (const [, command] of message!.matchAll(/\bpnpm ([a-z][\w:-]*)/g)) {
      expect(scripts, `scripts/setup.mjs runs pnpm ${command}`).toContain(command);
    }
  });

  it("point only at files that exist", () => {
    const linked = [...read("AGENTS.md").matchAll(/\]\(([^)#]+)\)/g)].map((match) => match[1]!);
    for (const target of linked.filter((href) => !href.startsWith("http"))) {
      expect(existsSync(path.join(root, target)), target).toBe(true);
    }
  });

  // Antigravity loads GEMINI.md and AGENTS.md as rules but cuts each file at 24,000 bytes, so
  // GEMINI.md sends it to read AGENTS.md from a heading that comes before the cut.
  it("give Antigravity the part of AGENTS.md past its 24,000-byte cut, through GEMINI.md", () => {
    const cap = 24_000;
    const gemini = read("GEMINI.md");
    expect(Buffer.byteLength(gemini)).toBeLessThanOrEqual(cap);
    const from = /read it from "(#{2,3} [^"]+)" to the end/.exec(gemini)?.[1];
    expect(from, "GEMINI.md names the heading to read AGENTS.md from").toBeDefined();
    const agents = Buffer.from(read("AGENTS.md"));
    const start = agents.indexOf(`\n${from}\n`);
    expect(start, `AGENTS.md has the heading "${from}"`).toBeGreaterThan(-1);
    // Everything from that heading on is read from the file, so it must start before the cut.
    expect(start, `"${from}" starts before Antigravity's cut`).toBeLessThan(cap);
  });
});
