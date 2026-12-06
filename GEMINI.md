# GEMINI.md

Google Antigravity loads this file and [`AGENTS.md`](AGENTS.md) as the project's rules, and
Gemini CLI reads this file by default. The rules are in `AGENTS.md`, for every coding agent:
change them there, not here. This file adds only what's particular to Gemini agents.

- **Read all of `AGENTS.md` before starting a task.** Antigravity cuts a rules file at 24,000
  bytes, and `AGENTS.md` is longer (it's kept under the 32 KiB Codex reads), so its last part
  doesn't reach you on its own: part of the rules, then "Pitfalls", "Code conventions", "Quality
  gates" and "How to work here". Open the file and read it from "## Rules" to the end;
  `scripts/__tests__/agent-instructions.test.mts` checks that the cut comes after that heading.
- **Before you've read it**, these from its end still apply: ask when a requirement is ambiguous;
  read `CLAUDE.local.md` (machine notes, gitignored) when it exists, and what it points to;
  commits, tags and pull requests are the repository's git user's, with no AI attribution (no
  `Co-Authored-By` trailer naming an AI assistant, no "Generated with" line); while developing,
  run `pnpm check` and the e2e specs of what a change reaches, and the full suite only when asked.
- **Never edit `.env`, `.env.local` or `.env.production`.** Claude Code's settings refuse it;
  Antigravity has no such setting here, so the rule is yours to keep.
- **Skills:** Antigravity finds the skills in `.agents/skills/<name>/SKILL.md` on its own (their
  `name` and `description` decide when one applies). Follow one whenever a task matches it.
- **Browser:** the `visual-qa` skill's steps work with Antigravity's own browser, as with
  Playwright.
