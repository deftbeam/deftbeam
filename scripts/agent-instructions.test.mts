import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// The instructions coding agents read (AGENTS.md, CLAUDE.md, CLAUDE.md's "Claude Code"): one set
// of rules for every agent, in a form each of them actually loads.

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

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
    const scripts = Object.keys(
      (JSON.parse(read("package.json")) as { scripts: Record<string, string> }).scripts,
    );
    for (const skill of readdirSync(path.join(root, ".agents/skills"))) {
      const file = `.agents/skills/${skill}/SKILL.md`;
      const code = [...read(file).matchAll(/`([^`\n]+)`/g)].map((match) => match[1]!);
      // A repository path, with no placeholder (`<name>`) or pattern in it; a line number or
      // trailing slash is dropped.
      const paths = code
        .filter((text) => /^(src|docs|e2e|scripts|drizzle|\.agents|\.claude)\//.test(text))
        .filter((text) => !/[<*{ ]/.test(text))
        .map((text) => text.replace(/:\d+$/, "").replace(/\/$/, ""));
      for (const target of paths) {
        expect(existsSync(path.join(root, target)), `${file} names ${target}`).toBe(true);
      }
      // `pnpm <script>` at the start of a code span or block; built-in commands are skipped.
      const commands = [...read(file).matchAll(/(?:^|`)pnpm ([a-z][\w:-]*)/gm)].map((m) => m[1]!);
      const builtIn = new Set(["install", "add", "exec", "dlx", "audit", "licenses"]);
      for (const command of commands.filter((name) => !builtIn.has(name))) {
        expect(scripts, `${file} runs pnpm ${command}`).toContain(command);
      }
    }
  });

  it("point only at files that exist", () => {
    const linked = [...read("AGENTS.md").matchAll(/\]\(([^)#]+)\)/g)].map((match) => match[1]!);
    for (const target of linked.filter((href) => !href.startsWith("http"))) {
      expect(existsSync(path.join(root, target)), target).toBe(true);
    }
  });

  // Antigravity loads GEMINI.md and AGENTS.md as rules but cuts each file at 24,000 bytes, so
  // GEMINI.md sends it to read the rest of AGENTS.md, from the section the cut falls in.
  it("give Antigravity the part of AGENTS.md past its 24,000-byte cut, through GEMINI.md", () => {
    const cap = 24_000;
    const gemini = read("GEMINI.md");
    expect(Buffer.byteLength(gemini)).toBeLessThanOrEqual(cap);
    expect(gemini).toContain("AGENTS.md");
    const agents = Buffer.from(read("AGENTS.md"));
    if (agents.length <= cap) return;
    const seen = agents.subarray(0, cap).toString("utf8").split("\n");
    seen.pop(); // The cut ends inside this line, which then doesn't arrive whole.
    const lastHeading = seen.filter((line) => /^#{2,3} /.test(line)).at(-1)!;
    expect(gemini, `GEMINI.md must say to read AGENTS.md from "${lastHeading}"`).toContain(
      `"${lastHeading}"`,
    );
  });
});
