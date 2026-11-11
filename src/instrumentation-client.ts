import { config } from "zod/v4/core";

// Runs in the browser before the app becomes interactive.

// Zod checks once per page whether it may compile validators with `new Function`. The Content
// Security Policy refuses that (no 'unsafe-eval', docs/security.md), so the check failed quietly
// and every page load sent a CSP report. Zod validates the same without it.
config({ jitless: true });
