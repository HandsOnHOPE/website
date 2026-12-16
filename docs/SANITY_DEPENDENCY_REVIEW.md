# Sanity dependency review — December 14–16, 2026

Baseline: commit d660add included Sanity 5.31.2 → @sanity/cli 6.7.2 → @sanity/cli-build 0.2.2 → node-html-parser 7.1.0 → css-select 5.2.2 → css-what 6.2.2. Full and production npm audits reported six moderate package findings, zero high/critical. The underlying advisories concern handling untrusted CSS selectors; this does not establish public route exploitability in HOPE.

The December 14 experiment (PR #11, Actions run 49324491447) tested a scoped override of node-html-parser to 9.0.20, resulting in css-select 7.0.0 and css-what 8.1.0. Both npm audits returned zero findings; website tests, type generation, TypeScript, lint, production build and Studio schema extraction passed. Do not apply npm audit fix --force or override css-what across major versions blindly.

The December 16 release candidate commits that exact scoped override in package.json and the npm-generated package-lock.json. Resolution used Node 22.23.1/npm 10.9.8 in a disposable Linux CI checkout without lifecycle scripts (run 49900268992). The reviewed diff changes 12 package entries, leaves top-level dependencies unchanged, and matches the generated lockfile SHA-256 2effd1658e8745fa86b090f90f847f75c6b0e4dd8afbec31c07f7e34309f8618. It does not upgrade Sanity or other direct dependencies. The audit/Studio workflow checks the committed lockfile, both audit scopes and schema extraction; website CI and portable ZIP smoke checks run independently. The resolved lockfile does not by itself establish compatibility: this is a cross-major transitive override outside the original parser range.

Before public use, review Sanity CLI and authenticated Studio behavior with the intended supported environment, verify actual content and freshness, and validate rollback. Track a supported upstream fix and remove the temporary compatibility override when it can be safely replaced. The standalone package manifest scan cannot prove vulnerable code is absent in bundles. A clean npm audit is point-in-time evidence, not a security certification.

Advisories: https://github.com/advisories/GHSA-4x64-245j-54h4 ; https://github.com/advisories/GHSA-2xp8-p559-r942 ; https://github.com/advisories/GHSA-9j36-46c5-8qff

No credentials, actual CMS writes or deployment are used in the release-candidate CI.

## December 16 advisory refresh

Integrated candidate 85641856 verified the parser fix: the former six findings are absent. Registry refresh nevertheless reported two distinct findings, SemVer (moderate, GHSA-rfgr-cjwv-66j6) and Vite (critical, GHSA-p4f5-76q4-ffq7). A separate base-lockfile audit in run 49901038483 confirmed **eight findings on unchanged main d660add** (seven moderate, one critical) versus two on the initial candidate in both audit scopes. Studio schema extraction passed independently. Vite's advisory concerns explicitly network-exposed development servers; nothing in this report demonstrates exploitation or that the production server exposes a Vite dev server. SemVer concerns processing untrusted range strings. Do not expose development servers to untrusted networks; keep the public production runtime and frozen Azure trial distinct.

The additional disposable resolution (run 49901378447) uses `npm update vite semver --package-lock-only --ignore-scripts --no-audit`, with no package.json changes. It changed exactly four package entries: Vite 7.3.7 → 7.3.8, root SemVer 6.3.1 → 6.3.2, and the two nested SemVer 7.7.4 copies under @typescript-eslint/typescript-estree and is-bun-module → 7.8.6. All versions remain in their existing dependency ranges. The regenerated lockfile SHA-256 is `b69daeb71dbdb10c5484fdab689a6556b0686fb3cfc9c7930b8d849cd7de3cce` (CI must verify this hash in the locked installation). These are in-range updates, not new overrides. The final candidate must pass both audits, schema extraction, website CI and portable package tests before it can advance. Maintain the no-merge/no-deployment boundary pending authorization, real-CMS/Studio and rollback checks.

Additional advisories: https://github.com/advisories/GHSA-p4f5-76q4-ffq7 ; https://github.com/advisories/GHSA-rfgr-cjwv-66j6
