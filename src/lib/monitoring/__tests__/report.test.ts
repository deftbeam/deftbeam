import { describe, expect, it } from "vitest";

import { untrustedInputs } from "../../url/untrusted-input-samples";
import { buildReport, parseStack, scrubPath, scrubText } from "../report";

const settings = { pii: false, environment: "production", release: "abc123" };

describe("scrubPath", () => {
  it("hides the values of parameters that may hold secrets, and keeps the others", () => {
    expect(scrubPath("/reset-password?token=s3cret&callbackUrl=%2Fdashboard")).toBe(
      "/reset-password?token=[filtered]&callbackUrl=%2Fdashboard",
    );
    expect(scrubPath("/api/auth/callback/google?code=x&state=y")).toBe(
      "/api/auth/callback/google?code=[filtered]&state=[filtered]",
    );
    expect(scrubPath("/projects/p_1")).toBe("/projects/p_1");
  });

  it("reads a path a browser sent as a path, even one that looks like another host", () => {
    // It used to throw on this one (/api/errors), losing the report.
    expect(scrubPath("// evil.example?token=s3cret")).toBe("//%20evil.example?token=[filtered]");
    expect(scrubPath("//evil.example/x?code=1")).toBe("//evil.example/x?code=[filtered]");
  });

  // Error reports carry the path a browser sent (/api/errors): a path that throws loses the
  // report, and one that keeps a token sends a secret to the error service.
  it("never throws, and never keeps a secret's value, whatever the path", () => {
    for (const input of untrustedInputs()) {
      // The generated part stays out of the query, where `?` or `&` would make the token a value.
      const path = `/${input.replace(/[?&]/g, "")}?token=SECRET-VALUE&page=2`;
      let scrubbed = "";
      expect(() => (scrubbed = scrubPath(path)), JSON.stringify(path)).not.toThrow();
      expect(scrubbed, JSON.stringify(path)).not.toContain("SECRET-VALUE");
    }
  });
});

describe("scrubText", () => {
  it("hides email addresses unless reports may include them", () => {
    expect(scrubText("no user ada@example.com here", false)).toBe("no user [email] here");
    expect(scrubText("no user ada@example.com here", true)).toBe("no user ada@example.com here");
  });
});

describe("parseStack", () => {
  it("reads Node.js and Chromium stacks, oldest call first", () => {
    const frames = parseStack(
      [
        "TypeError: boom",
        "    at load (/app/.next/server/chunks/page.js:10:5)",
        "    at async render (/app/node_modules/next/dist/server.js:20:3)",
        "    at node:internal/process/task_queues:95:5",
      ].join("\n"),
    );
    expect(frames).toEqual([
      {
        function: undefined,
        filename: "node:internal/process/task_queues",
        lineno: 95,
        colno: 5,
        inApp: false,
      },
      {
        function: "render",
        filename: "/app/node_modules/next/dist/server.js",
        lineno: 20,
        colno: 3,
        inApp: false,
      },
      {
        function: "load",
        filename: "/app/.next/server/chunks/page.js",
        lineno: 10,
        colno: 5,
        inApp: true,
      },
    ]);
  });

  it("reads Firefox and Safari stacks", () => {
    expect(
      parseStack(
        "onClick@https://app.test/_next/static/chunks/a.js:1:200\n@https://app.test/b.js:2:3",
      ),
    ).toEqual([
      { function: undefined, filename: "https://app.test/b.js", lineno: 2, colno: 3, inApp: true },
      {
        function: "onClick",
        filename: "https://app.test/_next/static/chunks/a.js",
        lineno: 1,
        colno: 200,
        inApp: true,
      },
    ]);
  });

  it("keeps at most 50 frames, those nearest the error", () => {
    const stack = Array.from({ length: 80 }, (_, i) => `    at f${i} (/app/a.js:${i + 1}:1)`).join(
      "\n",
    );
    const frames = parseStack(stack);
    expect(frames).toHaveLength(50);
    expect(frames.at(-1)!.function).toBe("f0");
  });
});

describe("buildReport", () => {
  it("never includes an email address without ERROR_REPORTING_PII", () => {
    const report = buildReport(
      new Error("no account for ada@example.com"),
      {
        source: "request",
        request: { method: "POST", path: "/sign-in?email=ada@example.com" },
        userId: "u_1",
        organizationId: "o_1",
        email: "ada@example.com",
      },
      settings,
    );
    expect(JSON.stringify(report)).not.toContain("ada@example.com");
    expect(report.user).toEqual({ id: "u_1", organizationId: "o_1", email: undefined });
    expect(report.request!.path).toBe("/sign-in?email=[filtered]");
  });

  it("includes the email address when allowed", () => {
    const report = buildReport(
      new Error("x"),
      { source: "browser", userId: "u_1", email: "ada@example.com" },
      { ...settings, pii: true },
    );
    expect(report.user!.email).toBe("ada@example.com");
  });

  it("reports the error's causes, the oldest first, and values that aren't errors", () => {
    const report = buildReport(
      new Error("sending failed", { cause: new TypeError("socket closed") }),
      { source: "job", level: "warning" },
      settings,
    );
    expect(report.exceptions.map((e) => `${e.type}: ${e.message}`)).toEqual([
      "TypeError: socket closed",
      "Error: sending failed",
    ]);
    expect(report).toMatchObject({
      level: "warning",
      release: "abc123",
      environment: "production",
    });
    expect(report.id).toMatch(/^[0-9a-f]{32}$/);

    expect(buildReport("plain string", { source: "browser" }, settings).exceptions).toEqual([
      { type: "Error", message: "plain string", frames: [] },
    ]);
  });
});
