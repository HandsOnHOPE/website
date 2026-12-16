#!/usr/bin/env bash
# Build an isolated, Linux-native package and smoke-test the unpacked ZIP.
# Requires the locked dependencies to have been installed with npm ci.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "$(uname -s)" != Linux ]]; then
  echo "Use a Linux build environment compatible with the intended App Service runtime." >&2
  exit 1
fi
: "${NEXT_PUBLIC_SANITY_PROJECT_ID:?Set the intended public Sanity project ID}"
: "${NEXT_PUBLIC_SANITY_DATASET:?Set the intended public Sanity dataset}"
: "${NEXT_PUBLIC_DONATIONS_ENABLED:?Set the safe fallback explicitly}"
[[ "$NEXT_PUBLIC_DONATIONS_ENABLED" == false ]] || { echo "This preview check requires donations OFF." >&2; exit 1; }
export HOPE_STANDALONE_BUILD=true NEXT_TELEMETRY_DISABLED=1
export NODE_ENV=production
work="$(mktemp -d "${TMPDIR:-/tmp}/hope-standalone.XXXXXXXX")"
server_pid=""
cleanup() {
  if [[ -n "$server_pid" ]]; then kill "$server_pid" 2>/dev/null || true; wait "$server_pid" 2>/dev/null || true; fi
  rm -rf "$work"
}
trap cleanup EXIT
# Use the repository's existing font, rendering and image settings.
npm run build
test -f .next/standalone/server.js
mkdir -p "$work/package"
cp -a .next/standalone/. "$work/package/"
cp -a public "$work/package/"
cp -a .next/static "$work/package/.next/"
if find "$work/package" -type f \( -name '.env' -o -name '.env.*' -o -name '*.pem' -o -name '*.key' \) -print -quit | grep -q .; then
  echo "Unexpected configuration or key file in the package; refusing to package." >&2
  exit 1
fi
# Keep the test archive outside the repository and verify the ZIP actually starts.
archive="$work/hope-website.zip"
( cd "$work/package" && zip -qr "$archive" . )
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
(
  cd "$work/unpacked"
  exec env HOSTNAME=127.0.0.1 PORT=18765 node server.js
) > "$work/server.log" 2>&1 &
server_pid=$!
base=http://127.0.0.1:18765
ready=false
for attempt in {1..40}; do
  if curl --silent --fail --max-time 10 "$base/" -o "$work/home.html"; then ready=true; break; fi
  kill -0 "$server_pid" 2>/dev/null || break
  sleep 1
done
if [[ "$ready" != true ]]; then cat "$work/server.log"; exit 1; fi
# The unpublished policy pages intentionally have no footer destinations.
if grep -Eq 'href="/(privacy|accessibility)(/|")' "$work/home.html"; then
  echo "A footer link points to an unpublished policy page." >&2
  exit 1
fi
echo "Unpublished policy links absent from rendered homepage."
for route in / /history /about /partners /partners-and-collaborations /support /donate /studio /stories/elis-bike-arm; do
  code="$(curl --silent --show-error --max-time 45 -o "$work/response.html" -w '%{http_code}' "$base$route")"
  echo "$route HTTP $code"
  [[ "$code" == 200 ]] || { cat "$work/server.log"; exit 1; }
  if [[ "$route" == /support || "$route" == /donate ]]; then
    grep -q 'Support Inquiry' "$work/response.html"
  fi
done
# Check actual compressed responses for the two largest images identified during the trial.
# Originals and their approved imagery are preserved.
for name in 01_Eli_Bike_Arm_Detail.jpg 09_HOPE_Face_Shield_Frames.png; do
  source="/images/projects/$name"
  original="$(wc -c < "$work/unpacked/public$source")"
  for width in 640 1080; do
    type="$(curl --fail --silent --show-error --max-time 60 -H 'Accept: image/webp' --get --data-urlencode "url=$source" --data-urlencode "w=$width" --data-urlencode 'q=75' -o "$work/image.webp" -w '%{content_type}' "$base/_next/image")"
    bytes="$(wc -c < "$work/image.webp")"
    echo "Image $name width=$width original=$original optimized=$bytes type=$type"
    [[ "$type" == image/webp* && "$bytes" -gt 0 && "$bytes" -lt "$original" ]]
  done
done
echo "Unpacked standalone smoke checks passed. No deployment performed."
# Keep only the reportable hash by default; retain ZIP explicitly for an authorized build.
if [[ -n "${HOPE_PACKAGE_OUTPUT:-}" ]]; then
  output="$(realpath -m "$HOPE_PACKAGE_OUTPUT")"
  if [[ -e "$output" ]]; then echo "Output already exists: $output" >&2; exit 1; fi
  cp "$archive" "$output"
  echo "Validated package saved to $output"
fi
