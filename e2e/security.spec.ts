import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { expect, test } from "./support/fixtures";

// The security headers (src/lib/security, docs/security.md). Every other test also fails on
// anything the Content Security Policy blocks (e2e/support/fixtures.ts).

test("pages and other responses carry the security headers", async ({ request }) => {
  for (const address of ["/", "/zh/pricing", "/sign-in", "/dashboard"]) {
    const response = await request.get(address, { maxRedirects: 0 });
    const headers = response.headers();
    expect(headers["x-content-type-options"], address).toBe("nosniff");
    expect(headers["x-frame-options"], address).toBe("DENY");
    expect(headers["referrer-policy"], address).toBe("strict-origin-when-cross-origin");
    expect(headers["strict-transport-security"], address).toContain("max-age=");
    const csp = headers["content-security-policy"] ?? "";
    expect(csp, address).toContain("default-src 'self'");
    expect(csp, address).toContain("frame-ancestors 'none'");
    expect(csp, address).toContain("report-uri /api/csp-report");
    expect(headers["x-powered-by"], address).toBeUndefined();
  }

  const api = (await request.get("/api/health")).headers();
  expect(api["x-content-type-options"]).toBe("nosniff");
  expect(api["x-frame-options"]).toBe("DENY");
});

test("a script from another site is blocked, and reported", async ({ browser }) => {
  // A context of its own: this test causes the violation the shared fixture would fail on.
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const page = await context.newPage();
  const marker = `csp-${Date.now()}`;
  await page.goto("/pricing");
  const blocked = page.waitForEvent("console", (message) =>
    /Content Security Policy/.test(message.text()),
  );
  await page.evaluate((src) => {
    const script = document.createElement("script");
    script.src = src;
    document.head.append(script);
  }, `https://scripts.example.com/${marker}.js`);
  await blocked;

  // The browser's report reaches error reporting (ERROR_REPORTING=outbox for the tests).
  const dir = path.join(process.cwd(), ".outbox", "errors");
  await expect
    .poll(async () => {
      for (const name of (await readdir(dir).catch(() => [] as string[]))
        .sort()
        .reverse()
        .slice(0, 100)) {
        const text = await readFile(path.join(dir, name), "utf8").catch(() => "");
        if (text.includes("scripts.example.com") && text.includes("CspViolation")) return text;
      }
      return "";
    })
    .toContain("script-src");
  await context.close();
});

test("CSP reports for other sites or from extensions are ignored", async ({ request }) => {
  const report = (documentUri: string, blocked: string) =>
    request.post("/api/csp-report", {
      headers: { "content-type": "application/csp-report" },
      data: JSON.stringify({
        "csp-report": {
          "document-uri": documentUri,
          "blocked-uri": blocked,
          "effective-directive": "script-src-elem",
        },
      }),
    });
  const own = new URL(test.info().project.use.baseURL!).origin;
  expect((await report("https://elsewhere.example/", "https://x.example/a.js")).status()).toBe(204);
  expect((await report(`${own}/`, "chrome-extension://abc/script.js")).status()).toBe(204);
  expect((await request.post("/api/csp-report", { data: "not json" })).status()).toBe(400);
});
