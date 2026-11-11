import type { CspSource } from "../security/csp";

// Error reporting's part of the Content Security Policy: browsers report what it blocks to
// /api/csp-report, which reports it like an error (docs/security.md).
export const CSP_REPORT_PATH = "/api/csp-report";

export const monitoringCsp: CspSource = () => ({ "report-uri": [CSP_REPORT_PATH] });
