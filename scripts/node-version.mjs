// The Node.js versions this project runs on, read from package.json's "engines" so the range is
// written in one place: `pnpm install` (pnpm checks "engines"), `pnpm dev:setup` and
// `pnpm dev:doctor` all go by it. "engines" follows what the dependencies in pnpm-lock.yaml
// declare. Before raising it for an update, look for a version of that dependency that keeps it:
// jsdom stays on 28 because 30 needs Node.js 22.22.2, which many machines don't have yet.
import { readFileSync } from "node:fs";

/** package.json's `engines.node`, e.g. `^22.12.0 || ^24.0.0 || >=26.0.0`. */
export function requiredNode(packageJsonPath = "package.json") {
  const range = JSON.parse(readFileSync(packageJsonPath, "utf8")).engines?.node;
  if (typeof range !== "string") throw new Error('package.json has no "engines.node"');
  return range;
}

/** `^X.Y.Z` (X.Y.Z or a newer X.x) and `>=X.Y.Z`, joined by `||`: the forms "engines" uses here. */
function parseRange(range) {
  return range.split("||").map((part) => {
    const match = /^\s*(\^|>=)\s*(\d+)\.(\d+)\.(\d+)\s*$/.exec(part);
    // Fails loudly on any other form, rather than letting every version through.
    if (!match) {
      throw new Error(
        `package.json "engines.node" has a form this check can't read: "${part.trim()}"`,
      );
    }
    return {
      sameMajor: match[1] === "^",
      min: [Number(match[2]), Number(match[3]), Number(match[4])],
    };
  });
}

/**
 * Whether `version` (such as `process.versions.node`) is inside `range`. As in semver, which
 * `pnpm install` goes by, a prerelease or nightly ("26.0.0-nightly...") comes before its release:
 * it passes a floor below it, not the floor itself.
 */
export function nodeSatisfies(version, range) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(-\S+)?$/.exec(version.trim());
  if (!match) return false;
  const v = [Number(match[1]), Number(match[2]), Number(match[3])];
  const prerelease = match[4] !== undefined;
  return parseRange(range).some(({ sameMajor, min }) => {
    if (sameMajor && v[0] !== min[0]) return false;
    for (let i = 0; i < 3; i++) if (v[i] !== min[i]) return v[i] > min[i];
    return !prerelease;
  });
}

/** The range in words: "22.12.0 or a newer 22.x, 24.0.0 or a newer 24.x, or 26.0.0 or newer". */
export function describeNodeRange(range) {
  const parts = parseRange(range).map(({ sameMajor, min }) =>
    sameMajor ? `${min.join(".")} or a newer ${min[0]}.x` : `${min.join(".")} or newer`,
  );
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")}, or ${parts.at(-1)}` : parts[0];
}
