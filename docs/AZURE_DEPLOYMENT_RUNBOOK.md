# Azure App Service release runbook (proposal)

**Status:** Release-candidate runbook; draft for review. Do not deploy from this document without separate authorization. The December 13–20, 2026 Azure trial concluded with separately authorized removal of the test app, plan and resource group; the public website remains on its current host. Do not recreate or reuse trial resources or ZIP.

## What the trial established

A Linux Basic B2 App Service with Node.js 22 ran a manually prepared standalone Next.js package. The initial Azure server-side build failed; its root cause is not established. The working package was based on commit `d660add` but included uncommitted trial adjustments: standalone output, cached Manrope font, request-time rendering for CMS pages/story routes/sitemap, and disabled Next.js image optimization. It is not a reproducible build of main as-is. The successful trial is evidence of runtime feasibility, not a production release.

## Proposed release architecture

Build a versioned, Linux-compatible artifact outside Azure from a reviewed commit; validate it before uploading to an explicitly authorized isolated App Service. Keep the source branch and production deployment approvals separate. Do not turn on automatic deployment or modify the live domain.

### 1. Close the build gaps on a feature branch

- Recover and review the exact trial patch. Prefer a minimal, versioned standalone configuration (`output: 'standalone'`) and a repeatable font build solution. Preserve the font license.
- Review why the offline build rendered fallback content; preserve the intended CMS revalidation and donation behavior instead of assuming all routes must permanently become dynamic.
- Restore or verify native image optimization on Linux and test the large images identified during the trial. Do not treat disabling image optimization as the permanent solution.
- Keep the existing rewrites, navigation, embedded Studio and Sanity image allowlist functional. Do not add write credentials for public content reads.
- Use the locked dependencies and a documented supported Node.js/npm version compatible with the Azure runtime. Investigate both full and production-only audit findings separately.

### 2. Build and validate an artifact without deployment credentials

Use a clean Linux workspace or CI runner with the approved public Sanity environment values set at build time. `NEXT_PUBLIC_SANITY_PROJECT_ID`, `NEXT_PUBLIC_SANITY_DATASET`, `NEXT_PUBLIC_SANITY_API_VERSION` and the safe donation fallback must match the intended environment. Synthetic settings are appropriate for CI tests but do not certify an artifact against the real dataset. Never put a token in a public environment variable.

The release candidate contains an opt-in standalone configuration and a Linux build-and-smoke-test script. Use the exact CI/build pins in `.nvmrc` and `package.json` (Node 24.24.0/npm 11.21.3 at this revision) with the locked dependencies. For a new Azure Linux x64 App Service, select the supported Node 24 LTS stack only after separate approval; verify its actual runtime patch is at least 24.24.0 within major 24, and repeat startup, cache, image, CMS and rollback checks there. Do not reuse the Node 22 trial ZIP or switch the runtime underneath an older package. The standard website CI runs locked installation, tests, type generation, TypeScript, lint and production build; the dependency/Studio workflow checks full and production audits and local schema extraction. The standalone CI job builds and checks an unpacked bundle. It uses synthetic CMS settings and is not a deployable production release.

```bash
# Build-only acceptance test with synthetic settings. Never deploy this package.
export HOPE_CMS_MODE=synthetic
export NEXT_PUBLIC_SANITY_PROJECT_ID=buildtest
export NEXT_PUBLIC_SANITY_DATASET=production
export NEXT_PUBLIC_DONATIONS_ENABLED=false DONATIONS_ENABLED=false
npm ci --no-audit
env -u HOPE_CMS_MODE node --test tests/*.test.mjs
npx --no-install next typegen
npx --no-install tsc --noEmit
npm run lint
npm audit
npm audit --omit=dev
bash scripts/check-azure-standalone.sh
```

The script checks the explicit mode before and after the build. Synthetic mode requires buildtest/production, serves local fixture/fallback content, makes no application CMS queries and refuses retained output. It does not authenticate Studio. The script opts into standalone output, records public build provenance in build-info.json (checkout commit, lockfile hash, toolchain, build ID, mode/project/dataset/API version), rejects symlinks and selected credential filenames, smoke-tests an unpacked ZIP on loopback including the actual support CTA and optimized images, then reports size and SHA-256. The scan is not a complete secrets scan; review contents and provenance before use.

For a separately authorized real-data preview, use a clean Linux checkout without previous .next output or local .env files. Use HOPE_CMS_MODE=release, the approved HOPE public project, NEXT_PUBLIC_SANITY_DATASET and independently confirmed HOPE_EXPECTED_SANITY_DATASET (must match), intended public API version, and both DONATIONS_ENABLED=false and NEXT_PUBLIC_DONATIONS_ENABLED=false. Preflight uses one read-only published Sanity query; requires the singleton siteSettings with donations OFF and published leadership/partner records. Zero CMS stories is valid: the three repository-managed foundational stories plus all distinct published CMS story slugs must appear on Our Work, in the sitemap and at working story routes (see [CMS content policy](CMS_CONTENT_POLICY.md)). Release-mode builds fail on relevant CMS query failures rather than accepting fallback silently. Legitimately missing optional content may still use approved local fallback. Use HOPE_PACKAGE_OUTPUT only for an authorized real build at a new absolute path outside the checkout; synthetic output is always discarded. Inspect actual CMS content and compare known published markers on the preview before approval. No tokens, live updates or payment submissions. Do not persist HOPE_CMS_MODE on the real app: runtime outage fallback remains available after release acceptance.

The trial's manual cached-font, request-time rendering and disabled optimizer adjustments are **not** reproduced in this candidate. CI validates synthetic and real-data packages in explicit build modes. For a real-data package it also runs the full route, story/SEO, support-OFF and image smoke suite on a freshly unpacked copy with both simulated Azure markers and HOPE_CMS_MODE absent. These are loopback package tests, not proof of real App Service settings, browser CORS, editorial freshness, or a no-fallback guarantee. Verify these separately in an authorized preview; the retired trial is not a target for this package.

Check that the archive contains the runtime entry point at its root, expected static assets and Linux-compatible native dependencies. Inspect the archive for accidental environment files or secrets; if any are present, stop and correct the packaging. Record commit SHA, lockfile hash, toolchain, build ID, artifact SHA-256, test/audit output and the public CMS target. Keep the artifact and previous approved release in restricted organizational storage.

### 3. Preview deployment (approval required)

Verify the HOPE tenant, intended resource group, app, budget and eligible grant coverage before any provisioning or upload. Use an isolated authorized preview. Proposed first preview: one Linux instance; upload an approved prebuilt ZIP via extracted ZIP deployment (skip server-side build); configure startup as `HOSTNAME=0.0.0.0 node server.js` and consume the platform-assigned PORT, not an arbitrary hardcoded port. Leave HOPE_CMS_MODE unset on the deployed runtime (do not set it to an empty string). Node instrumentation refuses startup when WEBSITE_SITE_NAME or WEBSITE_INSTANCE_ID identifies Azure and the mode is present. The unpacked artifact check simulates these markers with no cloud access. Verify the actual platform markers and unflagged startup in the approved preview. /api/healthz is local-only, direct HTTP 200 with no-store and no CMS dependency; configure Health Check separately. Only handsonhope.ngo redirects permanently to the fixed HTTPS www.handsonhope.ngo, preserving path/query; www is canonical and the exact health path and other hostnames remain exempt. Match the existing live Vercel direction to avoid opposing cached redirects during migration and rollback. Both hostnames must keep valid TLS, and both old/new mixed DNS combinations, cached redirects, path/query and rollback must be tested before public launch. Keep the intended public build variables consistent with build-info.json; public Next variables are built into the artifact. Do not use WEBSITE_RUN_FROM_PACKAGE=1 until a separate writable ISR/image cache design is tested: that mode mounts wwwroot read-only. Verify the actual assigned port, bind address, cache writability, cache regeneration after restart, and cold start on the separately authorized preview. Do not scale beyond one instance until a shared cache/invalidation design is validated. These are proposed runtime decisions, not observations from the retired trial.

The live legacy site uses a different Sanity project according to the advisory review. Compare current published content, assets, donation settings and editorial changes with the approved HOPE dataset; reconcile discrepancies through a separately approved content process before cutover. Confirm and separately authorize exact preview and intended public Studio origins in Sanity CORS, including both public hostnames if actually needed; no wildcard or token changes. Test authenticated Studio from the approved origins. No custom domain or automatic production deployment at this stage.

## Release acceptance and rollback

- All primary routes, story pages and rewrites render; no broken footer destinations.
- Public content is demonstrably from the intended Sanity project, not merely static fallback; approved CMS updates refresh as expected. Verify donation OFF and safe fallback with isolated fixtures. Do not submit real payments.
- Authenticated Studio works with an approved origin; no real content edits are needed for basic read/access checks.
- Desktop/mobile image loading, representative response time, error rate, resource usage, restarts and independent uptime checks are satisfactory.
- Full and runtime dependency findings reviewed; no unresolved unacceptable risk.
- Actual usage, credit deductions, alert coverage and cleanup obligations reconciled.
- Demonstrate rollback by retaining previous and new validated ZIPs, their SHA-256 digests, build-info.json, and the matching nonsecret app configuration in restricted HOPE storage. Deploy N, verify content and runtime; deploy N+1 and verify; redeploy N and its matching configuration and verify again. Record elapsed recovery time and post-rollback freshness. Keep the existing live host and DNS rollback details before a separately approved public cutover. A retained release build workflow, signed provenance/attestation and independent human authorization are still pending; do not deploy from synthetic CI.

## References

- [Next.js standalone output](https://nextjs.org/docs/app/api-reference/config/next-config-js/output)
- [Azure ZIP deployment](https://learn.microsoft.com/en-us/azure/app-service/deploy-zip)
- [App Service run-from-package considerations](https://learn.microsoft.com/en-us/azure/app-service/deploy-run-package)

This proposal does not provision services, modify the retired trial, change hosting settings or authorize deployment.
