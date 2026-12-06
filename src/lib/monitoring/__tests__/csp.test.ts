import { describe, expect, it } from "vitest";

import { buildCsp } from "../../security/csp";
import { cspSources } from "../../security/csp-sources";

import { monitoringCsp } from "../csp";

describe("monitoringCsp", () => {
  it("has browsers report what the policy blocks to the error reporting route", () => {
    const policy = buildCsp(
      { NODE_ENV: "production", NEXT_PUBLIC_APP_URL: "https://app.test", BILLING_PROVIDER: "none" },
      [monitoringCsp],
    );
    expect(policy).toContain("report-uri /api/csp-report");
    expect(cspSources).toContain(monitoringCsp);
  });
});
