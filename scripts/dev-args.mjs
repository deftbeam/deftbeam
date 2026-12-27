// Parses optional dev-server startup flags (`--seed`, `--seed=minimal`, `--no-seed`) and the
// matching `DEV_SEED` environment variable, stripping them before arguments reach `next dev`.

const FULL_VALUES = new Set(["1", "true", "yes", "full"]);
const OFF_VALUES = new Set(["", "0", "false", "no"]);

/**
 * Splits `argv` into the seed mode (`"full"`, `"minimal"`, or `null`) and the remaining arguments
 * to forward to `next dev`. CLI flags override `env.DEV_SEED`, which applies to every
 * start and so seeds only a database without the data (`onlyIfMissing`).
 *
 * @param {readonly string[]} argv
 * @param {Record<string, string | undefined>} [env]
 * @returns {{ error: string | null, seed: "full" | "minimal" | null, onlyIfMissing: boolean, nextArgs: string[] }}
 */
export function parseDevArgs(argv, env = {}) {
  /** @type {"full" | "minimal" | null | undefined} */
  let seed;
  const nextArgs = [];

  for (const arg of argv) {
    if (arg === "--seed" || arg === "--seed=full") {
      seed = "full";
    } else if (arg === "--seed=minimal") {
      seed = "minimal";
    } else if (arg === "--no-seed") {
      seed = null;
    } else if (arg.startsWith("--seed=")) {
      return {
        error: `Unknown value for --seed: "${arg.slice("--seed=".length)}". Use --seed, --seed=full, --seed=minimal, or --no-seed.`,
        seed: null,
        onlyIfMissing: false,
        nextArgs: [],
      };
    } else {
      nextArgs.push(arg);
    }
  }

  const onlyIfMissing = seed === undefined;
  if (seed === undefined) {
    const raw = (env.DEV_SEED ?? "").trim().toLowerCase();
    if (FULL_VALUES.has(raw)) seed = "full";
    else if (raw === "minimal") seed = "minimal";
    else if (OFF_VALUES.has(raw)) seed = null;
    else {
      return {
        error: `Invalid DEV_SEED="${env.DEV_SEED}". Use 1/true/full, minimal, or 0/false.`,
        seed: null,
        onlyIfMissing: false,
        nextArgs: [],
      };
    }
  }

  return { error: null, seed, onlyIfMissing: onlyIfMissing && seed !== null, nextArgs };
}
