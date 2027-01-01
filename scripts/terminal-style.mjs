// Colors for the scripts' output (`pnpm dev:setup`, `pnpm dev:doctor`): green for done, yellow for
// what to look at, red for failed, cyan for what to type or sign in with. Only for a person at a
// terminal: CI logs, pipes and NO_COLOR get plain text, and FORCE_COLOR turns colors on anyway.
import { styleText } from "node:util";

const enabled = process.env.FORCE_COLOR
  ? process.env.FORCE_COLOR !== "0"
  : Boolean(process.stdout.isTTY) && !process.env.NO_COLOR && process.env.TERM !== "dumb";

/** @param {Parameters<typeof styleText>[0]} format */
const paint = (format) => (/** @type {unknown} */ text) =>
  // The check above decides; Node 22.13+ would otherwise check the stream again by itself.
  enabled ? styleText(format, String(text), { validateStream: false }) : String(text);

export const style = {
  /** A step finished, or everything did. */
  ok: paint("green"),
  /** Something to look at or do by hand, though nothing failed. */
  warn: paint("yellow"),
  /** Something failed and the script stops. */
  fail: paint("red"),
  /** A heading for the next step. */
  step: paint(["bold", "cyan"]),
  /** What to type or sign in with: a command, an address, a password. */
  value: paint("cyan"),
  /** Secondary detail. */
  dim: paint("dim"),
};
