# Azure App Service release runbook (proposal)

**Status:** Release-candidate runbook; draft for review. Do not deploy from this document without separate authorization. The December 13–20, 2026 Azure trial is frozen for measurement; the public website remains on its current host.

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

The release candidate contains an opt-in standalone configuration and a Linux build-and-smoke-test script. Use Node 22.23.1/npm 10.9.8 (the validated CI toolchain) with the locked dependencies. The standard website CI runs locked installation, tests, type generation, TypeScript, lint and production build; the dependency/Studio workflow checks full and production audits and local schema extraction. The standalone CI job builds and checks an unpacked bundle. It uses synthetic CMS settings and is not a deployable production release.

```bash
# Build-only acceptance test with synthetic settings. Never deploy this package.
export NEXT_PUBLIC_SANITY_PROJECT_ID=buildtest
export NEXT_PUBLIC_SANITY_DATASET=production
export NEXT_PUBLIC_DONATIONS_ENABLED=false DONATIONS_ENABLED=false
npm ci --no-audit
node --test tests/*.test.mjs
npx --no-install next typegen
npx --no-install tsc --noEmit
npm run lint
npm audit
npm audit --omit=dev
bash scripts/check-azure-standalone.sh
```

The script opts into Next.js standalone output, copies public and static files into a temporary Linux archive, starts the unpacked server on loopback, checks routes, donation fallback and rendered policy links, and tests optimized WebP responses. It reports ZIP size and SHA-256 and deletes the temporary ZIP by default. Only for a separately authorized retained build, set HOPE_PACKAGE_OUTPUT to a new absolute path. Use the intended public CMS variables (including the intended API version) for an actual preview build rather than the synthetic settings. The script requires donation fallback OFF; ensure the CMS's actual setting is appropriate separately. No write token is necessary for public reads.

The trial's manual cached-font, request-time rendering and disabled optimizer adjustments are **not** reproduced in this candidate. The standard CI proves a network-capable build and synthetic runtime. It does not prove the artifact will fetch fresh real content or resolve every real deployment/runtime constraint. Verify these separately in an authorized preview; the running trial is not a target for this package.

Check that the archive contains the runtime entry point at its root, expected static assets and Linux-compatible native dependencies. Inspect the archive for accidental environment files or secrets; if any are present, stop and correct the packaging. Record commit SHA, lockfile hash, toolchain, build ID, artifact SHA-256, test/audit output and the public CMS target. Keep the artifact and previous approved release in restricted organizational storage.

### 3. Preview deployment (approval required)

Verify the HOPE tenant, intended resource group, app, budget and eligible grant coverage before any provisioning or upload. Use an isolated authorized preview. Upload the approved prebuilt ZIP without Azure build automation, configure the Node startup entry point (`node server.js`, binding to the assigned port and appropriate interface), and keep configuration separate from the artifact. Do not assume a read-only package mount will support all Next.js cache behavior. Verify the actual startup and write requirements in the preview.

Confirm the exact preview origin and required Studio CORS settings separately; no token or CORS changes without approval. No custom domain or automatic production deployment at this stage.

## Release acceptance and rollback

- All primary routes, story pages and rewrites render; no broken footer destinations.
- Public content is demonstrably from the intended Sanity project, not merely static fallback; approved CMS updates refresh as expected. Verify donation OFF and safe fallback with isolated fixtures. Do not submit real payments.
- Authenticated Studio works with an approved origin; no real content edits are needed for basic read/access checks.
- Desktop/mobile image loading, representative response time, error rate, resource usage, restarts and independent uptime checks are satisfactory.
- Full and runtime dependency findings reviewed; no unresolved unacceptable risk.
- Actual usage, credit deductions, alert coverage and cleanup obligations reconciled.
- Demonstrate rollback by restoring a previous validated artifact and matching configuration in preview. Preserve the existing live host and DNS rollback details before a separately approved public cutover.

## References

- [Next.js standalone output](https://nextjs.org/docs/app/api-reference/config/next-config-js/output)
- [Azure ZIP deployment](https://learn.microsoft.com/en-us/azure/app-service/deploy-zip)
- [App Service run-from-package considerations](https://learn.microsoft.com/en-us/azure/app-service/deploy-run-package)

This proposal does not provision services, modify the running trial, change hosting settings or authorize deployment.
