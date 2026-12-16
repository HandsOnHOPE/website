# Sanity dependency review — December 14–16, 2026

Baseline: commit d660add included Sanity 5.31.2 → @sanity/cli 6.7.2 → @sanity/cli-build 0.2.2 → node-html-parser 7.1.0 → css-select 5.2.2 → css-what 6.2.2. Full and production npm audits reported six moderate package findings, zero high/critical. The underlying advisories concern handling untrusted CSS selectors; this does not establish public route exploitability in HOPE.

The December 14 experiment (PR #11, Actions run 49324491447) tested a scoped override of node-html-parser to 9.0.20, resulting in css-select 7.0.0 and css-what 8.1.0. Both npm audits returned zero findings; website tests, type generation, TypeScript, lint, production build and Studio schema extraction passed. Do not apply npm audit fix --force or override css-what across major versions blindly.

The December 16 release candidate commits that exact scoped override in package.json and the npm-generated package-lock.json. Resolution used Node 22.23.1/npm 10.9.8 in a disposable Linux CI checkout without lifecycle scripts (run 49900268992). The reviewed diff changes 12 package entries, leaves top-level dependencies unchanged, and matches the generated lockfile SHA-256 2effd1658e8745fa86b090f90f847f75c6b0e4dd8afbec31c07f7e34309f8618. It does not upgrade Sanity or other direct dependencies. The audit/Studio workflow checks the committed lockfile, both audit scopes and schema extraction; website CI and portable ZIP smoke checks run independently. The resolved lockfile does not by itself establish compatibility: this is a cross-major transitive override outside the original parser range.

Before public use, review Sanity CLI and authenticated Studio behavior with the intended supported environment, verify actual content and freshness, and validate rollback. Track a supported upstream fix and remove the temporary compatibility override when it can be safely replaced. The standalone package manifest scan cannot prove vulnerable code is absent in bundles. A clean npm audit is point-in-time evidence, not a security certification.

Advisories: https://github.com/advisories/GHSA-4x64-245j-54h4 ; https://github.com/advisories/GHSA-2xp8-p559-r942 ; https://github.com/advisories/GHSA-9j36-46c5-8qff

No credentials, actual CMS writes or deployment are used in the release-candidate CI.
