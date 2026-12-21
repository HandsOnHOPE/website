#!/usr/bin/env bash
# Build an isolated, Linux-native package and smoke-test the unpacked ZIP.
# Requires the locked dependencies to have been installed with npm ci.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "$(uname -s)" != Linux ]]; then
  echo "Use a Linux build environment compatible with the intended App Service runtime." >&2
  exit 1
fi
: "${HOPE_CMS_MODE:?Select synthetic or release mode explicitly}"
# Synthetic check has no CMS network calls. Release check is a public read-only preflight.
if [[ "$HOPE_CMS_MODE" == release ]]; then
  [[ -z "$(git status --porcelain)" ]] || { echo "Release build requires a clean checkout." >&2; exit 1; }
  [[ ! -e .next ]] || { echo "Release build requires no previous Next build output." >&2; exit 1; }
  if find . -maxdepth 1 \( -name '.env' -o -name '.env.*' \) ! -name '.env.example' -print -quit | grep -q .; then
    echo "Release build uses explicitly provided public settings, not local .env files." >&2
    exit 1
  fi
fi
export HOPE_STANDALONE_BUILD=true NEXT_TELEMETRY_DISABLED=1
export NODE_ENV=production
work="$(mktemp -d "${TMPDIR:-/tmp}/hope-standalone.XXXXXXXX")"
server_pid=""
cleanup() {
  if [[ -n "$server_pid" ]]; then kill "$server_pid" 2>/dev/null || true; wait "$server_pid" 2>/dev/null || true; fi
  rm -rf "$work"
}
trap cleanup EXIT
node scripts/check-cms-build.mjs > "$work/cms-before.json"
cat "$work/cms-before.json"
# Use the repository's existing font, rendering and image settings.
npm run build
node scripts/check-cms-build.mjs > "$work/cms-after.json"
cat "$work/cms-after.json"
cmp "$work/cms-before.json" "$work/cms-after.json" || { echo 'CMS counts or story routes changed during the build; retry after editorial activity.' >&2; exit 1; }
test -f .next/standalone/server.js
mkdir -p "$work/package"
cp -a .next/standalone/. "$work/package/"
cp -a public "$work/package/"
cp -a .next/static "$work/package/.next/"
if find "$work/package" -type l -print -quit | grep -q .; then
  echo "Symlink found in standalone package; review its destination before packaging." >&2
  exit 1
fi
if find "$work/package" \( -name '.env' -o -name '.env.*' -o -name '.npmrc' -o -name '.git' -o -name '*.pem' -o -name '*.key' -o -name '*.pfx' -o -name '*.p12' \) -print -quit | grep -q .; then
  echo "Unexpected configuration or key file in the package; refusing to package." >&2
  exit 1
fi
# Record only approved public configuration and immutable input identities.
node --input-type=module - "$work/package/build-info.json" <<'NODE'
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim();
const manifest = {
  checkoutCommit: run('git', ['rev-parse', 'HEAD']),
  // A pull-request run normally builds GitHub's synthetic merge checkout, not the head alone.
  pullRequestHead: process.env.HOPE_PR_HEAD_SHA || null,
  lockfileSha256: createHash('sha256').update(readFileSync('package-lock.json')).digest('hex'),
  node: process.version,
  npm: run('npm', ['--version']),
  buildId: readFileSync('.next/BUILD_ID', 'utf8').trim(),
  cmsMode: process.env.HOPE_CMS_MODE,
  project: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID,
  dataset: process.env.NEXT_PUBLIC_SANITY_DATASET,
  apiVersion: process.env.NEXT_PUBLIC_SANITY_API_VERSION || '2026-11-05',
  donationFallback: 'off',
};
writeFileSync(process.argv[2], JSON.stringify(manifest, null, 2) + '\n');
console.log('Build provenance:', JSON.stringify(manifest));
NODE
# Keep the test archive outside the repository and verify the ZIP actually starts.
archive="$work/hope-website.zip"
( cd "$work/package" && zip -qry "$archive" . )
sha256sum "$archive"
echo "ZIP bytes: $(wc -c < "$archive")"
mkdir "$work/unpacked"
unzip -q "$archive" -d "$work/unpacked"
(
  cd "$work/unpacked"
  node -e 'console.log("Standalone sharp version:", require("sharp").versions.sharp)'
)
echo "Traced dependency package manifests (absence does not prove absence from bundles):"
for package in css-what css-select node-html-parser @sanity/cli @sanity/cli-build; do
  echo "--- $package"
  find "$work/unpacked" -path "*/node_modules/$package/package.json" -print
done

# Test the built startup hook by simulating each Azure marker independently.
for marker in WEBSITE_SITE_NAME WEBSITE_INSTANCE_ID; do
  for invalid_mode in synthetic release "" unknown; do
    status=0
    (
      cd "$work/unpacked"
      timeout -k 2s 20s env -u WEBSITE_SITE_NAME -u WEBSITE_INSTANCE_ID "$marker=hope-ci-simulated" HOPE_CMS_MODE="$invalid_mode" HOSTNAME=127.0.0.1 PORT=18766 node server.js
    ) > "$work/guard.log" 2>&1 || status=$?
    if [[ "$status" != 1 ]] || ! grep -Fq 'HOPE_CMS_MODE must be unset on Azure App Service runtime' "$work/guard.log"; then
      echo "Azure startup guard did not reject a present build-only CMS mode." >&2
      cat "$work/guard.log"
      exit 1
    fi
  done
done
echo "Azure startup guard rejected all present CMS mode values with each Azure marker in the unpacked artifact."

# One shared suite for both strict build-mode and unflagged real-release runtime checks.
check_package_routes() {
  local base="$1" package_dir="$2" log="$3"
  local ready=false attempt
  for attempt in {1..40}; do
    if curl --silent --fail --max-time 10 "$base/" -o "$work/home.html"; then ready=true; break; fi
    kill -0 "$server_pid" 2>/dev/null || break
    sleep 1
  done
  if [[ "$ready" != true ]]; then cat "$log"; exit 1; fi
  # Check host-specific canonicalization without following external redirects.
  for host in handsonhope.ngo www.handsonhope.ngo hope-ci-simulated.azurewebsites.net; do
    code="$(curl --silent --show-error --max-time 10 -H "Host: $host" -D "$work/health.headers" -o "$work/health.json" -w '%{http_code}' "$base/api/healthz")"
    [[ "$code" == 200 ]]
    grep -Eiq '^cache-control:.*no-store' "$work/health.headers"
    node -e 'const a=JSON.parse(require("node:fs").readFileSync(process.argv[1],"utf8")); if (JSON.stringify(a)!==JSON.stringify({status:"ok"})) process.exit(1)' "$work/health.json"
  done
  for path in '/?from=quick' '/partners?source=trial&x=2'; do
    result="$(curl --silent --show-error --max-time 10 -H 'Host: handsonhope.ngo' -o /dev/null -w '%{http_code}|%{redirect_url}' "$base$path")"
    [[ "$result" == "308|https://www.handsonhope.ngo$path" ]] || { echo "Canonical redirect mismatch: $result" >&2; exit 1; }
  done
  for host in www.handsonhope.ngo hope-ci-simulated.azurewebsites.net handsonhopeXngo; do
    code="$(curl --silent --show-error --max-time 10 -H "Host: $host" -o /dev/null -w '%{http_code}' "$base/partners?source=trial")"
    [[ "$code" == 200 ]] || { echo "Unexpected redirect/status on non-apex host: $host $code" >&2; exit 1; }
  done
  echo "Canonical redirect and direct local readiness passed."
  # The unpublished policy pages intentionally have no footer destinations.
  if grep -Eq 'href="/(privacy|accessibility)(/|")' "$work/home.html"; then
    echo "A footer link points to an unpublished policy page." >&2
    exit 1
  fi
  echo "Unpublished policy links absent from rendered homepage."
  for route in / /history /about /alumni /our-work /contact /get-help /get-involved /partners /partners-and-collaborations /support /donate /studio /stories/elis-bike-arm /stories/ppe-response /stories/hands-on-beginnings /sitemap.xml; do
    code="$(curl --silent --show-error --max-time 45 -o "$work/response.html" -w '%{http_code}' "$base$route")"
    echo "$route HTTP $code"
    [[ "$code" == 200 ]] || { cat "$log"; exit 1; }
    if [[ "$route" == /support || "$route" == /donate ]]; then
      node scripts/check-support-preview.mjs "$work/response.html" || { echo "OFF support check failed: $route" >&2; cat "$log"; exit 1; }
    fi
  done
  node scripts/check-story-preview.mjs "$base" "$work/cms-after.json"
  # Check actual compressed responses for the two largest images identified during the trial.
  # Originals and their approved imagery are preserved.
  for name in 01_Eli_Bike_Arm_Detail.jpg 09_HOPE_Face_Shield_Frames.png; do
    source="/images/projects/$name"
    original="$(wc -c < "$package_dir/public$source")"
    for width in 640 1080; do
      type="$(curl --fail --silent --show-error --max-time 60 -H 'Accept: image/webp' --get --data-urlencode "url=$source" --data-urlencode "w=$width" --data-urlencode 'q=75' -o "$work/image.webp" -w '%{content_type}' "$base/_next/image")"
      bytes="$(wc -c < "$work/image.webp")"
      echo "Image $name width=$width original=$original optimized=$bytes type=$type"
      [[ "$type" == image/webp* && "$bytes" -gt 0 && "$bytes" -lt "$original" ]] || { echo "Image optimization check failed: $name width=$width type=$type bytes=$bytes" >&2; cat "$log"; exit 1; }
    done
  done
}

stop_server() {
  kill "$server_pid" 2>/dev/null || true
  wait "$server_pid" 2>/dev/null || true
  server_pid=""
}

# Preserve all existing checks in explicit build-only mode off Azure.
(
  cd "$work/unpacked"
  exec env -u WEBSITE_SITE_NAME -u WEBSITE_INSTANCE_ID HOSTNAME=127.0.0.1 PORT=18765 node server.js
) > "$work/server.log" 2>&1 &
server_pid=$!
check_package_routes http://127.0.0.1:18765 "$work/unpacked" "$work/server.log"
stop_server
echo "Explicit $HOPE_CMS_MODE build-mode unpacked package smoke checks passed."

# Fresh extraction avoids reusing ISR or image caches from the strict test above.
# Azure runtime must not have HOPE_CMS_MODE present, even as an empty string.
mkdir "$work/runtime-unpacked"
unzip -q "$archive" -d "$work/runtime-unpacked"
(
  cd "$work/runtime-unpacked"
  exec env -u HOPE_CMS_MODE WEBSITE_SITE_NAME=hope-ci-simulated WEBSITE_INSTANCE_ID=hope-ci-instance HOSTNAME=127.0.0.1 PORT=18766 node server.js
) > "$work/azure-runtime.log" 2>&1 &
server_pid=$!
ready=false
for attempt in {1..40}; do
  if curl --silent --fail --max-time 2 http://127.0.0.1:18766/api/healthz -o "$work/health.json"; then ready=true; break; fi
  kill -0 "$server_pid" 2>/dev/null || break
  sleep 1
done
if [[ "$ready" != true ]]; then cat "$work/azure-runtime.log"; exit 1; fi
node -e 'const a=JSON.parse(require("node:fs").readFileSync(process.argv[1],"utf8")); if (JSON.stringify(a)!==JSON.stringify({status:"ok"})) process.exit(1)' "$work/health.json"
echo "Unflagged simulated Azure startup and local readiness passed."
if [[ "$HOPE_CMS_MODE" == release ]]; then
  echo "Testing real release with HOPE_CMS_MODE unset and simulated Azure markers."
  check_package_routes http://127.0.0.1:18766 "$work/runtime-unpacked" "$work/azure-runtime.log"
  # Known CMS error/fallback logs are test failures, not a change to runtime outage behavior.
  if grep -Eiq 'Failed to fetch .*from Sanity' "$work/azure-runtime.log"; then
    echo "Real runtime smoke detected a CMS fetch error or fallback." >&2
    cat "$work/azure-runtime.log"
    exit 1
  fi
  echo "Unflagged real-release full runtime smoke checks passed."
fi
stop_server
echo "Unpacked standalone smoke checks passed. No deployment performed."
# Keep only the reportable hash by default; retain ZIP explicitly for an authorized build.
if [[ -n "${HOPE_PACKAGE_OUTPUT:-}" ]]; then
  [[ "$HOPE_CMS_MODE" == release && "$HOPE_PACKAGE_OUTPUT" == /* ]] || { echo "Only a real release may be retained at an absolute path." >&2; exit 1; }
  output="$(realpath -m "$HOPE_PACKAGE_OUTPUT")"
  if [[ -e "$output" ]]; then echo "Output already exists: $output" >&2; exit 1; fi
  cp "$archive" "$output"
  echo "Validated package saved to $output"
fi
