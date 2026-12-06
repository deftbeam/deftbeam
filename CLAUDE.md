# CLAUDE.md

@AGENTS.md

## Claude Code

The rules above come from [`AGENTS.md`](AGENTS.md), which every coding agent reads: change them
there, not here. This file adds only what's particular to Claude Code.

- **Skills:** each skill in `.agents/skills/` has a pointer at `.claude/skills/<name>/SKILL.md`
  with the same name and description, so Claude Code lists it while its steps stay in one place.
  A new skill gets both; `scripts/__tests__/agent-instructions.test.mts` checks that they match.
- **Settings:** `.claude/settings.json` lets the project's checks (`pnpm check` and its parts, in
  Bash or PowerShell) and read-only git commands run without asking, and refuses edits to `.env`,
  `.env.local` and `.env.production`. Personal additions go in `.claude/settings.local.json`,
  which is gitignored.
- **The desktop app's preview:** `.claude/launch.json` starts `pnpm dev` for the browser pane.
- **Machine notes:** `CLAUDE.local.md` (gitignored) is loaded on its own; other agents are told to
  read it.
