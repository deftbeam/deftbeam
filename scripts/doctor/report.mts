import { style } from "../terminal-style.mjs";

import type { Report } from "./modules.mjs";

const indented = (text: string) => `    ${text.replaceAll("\n", "\n    ")}`;
const count = (number: number, noun: string) => `${number} ${noun}${number === 1 ? "" : "s"}`;

/** What `pnpm dev:doctor` prints: a line for each check, then one that counts what's above it. */
export function createReport(print: (text: string) => void = console.log) {
  let failures = 0;
  let warnings = 0;

  const report: Report = {
    ok(label, detail) {
      print(`${style.ok("✔")} ${label}${detail ? style.dim(` (${detail})`) : ""}`);
    },
    warn(label, fix) {
      warnings++;
      print(`${style.warn(`⚠ ${label}`)}\n${indented(fix)}`);
    },
    fail(label, fix) {
      failures++;
      print(`${style.fail(`✖ ${label}`)}\n${indented(fix)}`);
    },
  };

  /**
   * The last line, with the warnings counted: "Everything looks good" would hide them among the
   * checks that passed. Returns the exit code: only a problem makes the command fail.
   */
  function finish(next: { failed: string; warned: string; clean: string }) {
    if (failures > 0) {
      const also = warnings > 0 ? ` and ${count(warnings, "warning")}` : "";
      print(`\n${style.fail(`✖ ${count(failures, "problem")} to fix${also}.`)} ${next.failed}\n`);
      return 1;
    }
    if (warnings > 0) {
      const found = `⚠ No problems, but ${count(warnings, "warning")} to look at.`;
      print(`\n${style.warn(found)} ${next.warned}\n`);
    } else {
      print(`\n${style.ok("✔")} ${next.clean}\n`);
    }
    return 0;
  }

  return { ...report, finish };
}
