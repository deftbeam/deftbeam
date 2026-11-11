# Choosing a dependency

[`AGENTS.md`](../AGENTS.md) ("Dependencies") has the short version of this rule.

Products built from this codebase are often commercial, so every open-source library added (or
proposed as a replacement) must be all four of these. If no candidate meets them, ask instead of
compromising.

- **Stable:** a stable release (no alpha, beta, canary or release-candidate versions), actively
  maintained (a release or meaningful commit in the last 6 months) and widely used in production.
- **Secure:** no unpatched high or critical advisories (`pnpm audit --prod`), a maintainer who
  responds to security reports, and compatible with pnpm's supply-chain policy for the lockfile.
- **Commercially usable:** a permissive license (MIT, MIT-0, Apache-2.0, BSD-2/3-Clause, ISC or
  similar), checked with `pnpm licenses list --prod`. Never GPL, AGPL, SSPL, BSL, "non-commercial"
  or unknown licenses; ask before adding LGPL or MPL code.
- **Highly extensible:** supports providers through adapters, transports or plugins and standard
  protocols, so adding a provider is configuration or a small adapter, not a rewrite. Avoid
  libraries locked to one vendor's service. The library is still imported only in its own
  `src/lib/<area>/` folder (principle 2).

When reporting the change, name the library and version you chose, its license, and why it meets
these criteria better than the alternatives.
