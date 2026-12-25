import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

// Public pages are built in advance, so an image built without these never counts a visit to them,
// and nothing says so (docs/analytics.md, "With Docker").
const BUILD_ARGS = { ANALYTICS_PROVIDER: "none", ANALYTICS_PAGE_VIEWS: "true" };

const read = (file: string) => readFileSync(file, "utf8").replaceAll("\r\n", "\n");

describe("image builds know the analytics settings", () => {
  it.each(Object.entries(BUILD_ARGS))("the Dockerfile gives %s to the build", (name, unset) => {
    // From the build stage's first line to the build itself, comments left out.
    const [, stage = ""] = read("Dockerfile").split("\nFROM deps AS build\n");
    const before = stage.split("pnpm build")[0]!.replaceAll(/^#.*$/gm, "");
    const [args, env = ""] = before.split("\nENV ");
    expect(`${args}\n`).toContain(`\nARG ${name}=${unset}\n`);
    expect(env).toContain(` ${name}=$${name} `);
  });

  it.each(["docker-compose.yml", "docker-compose.coolify.yml"])("%s passes them on", (file) => {
    // The lines indented below the app service's `args:`.
    const app = read(file).split("\n  app:\n")[1] ?? "";
    const args = /\n {6}args:\n((?: {8}.*\n)+)/.exec(app)?.[1] ?? "";
    for (const [name, unset] of Object.entries(BUILD_ARGS)) {
      expect(args).toContain(`        ${name}: \${${name}:-${unset}}\n`);
    }
  });
});
