#!/usr/bin/env bash
# Rebuild the pilot CRX3 + Omaha XML for a base URL.
# Senior review 2026-12-17: CRX3 carries the update_url in its manifest — a
# staging CRX must never be served to prod users (and vice versa). Prod builds
# re-pack with https://nbrowserextstore.mptfire.de/updates/scrapper-wallet.xml.
#
# Usage: bash scripts/build-pilot-crx.sh <base-url> <out-dir> [--with-beta2]
#   base-url  https://staging.nbrowserextstore.mptfire.de | https://nbrowserextstore.mptfire.de
#   out-dir   directory that receives packages/ and updates/
# Sources (override with env):
#   BETA1_ZIP = the published 0.2.0-beta.1 chromium zip (default path below)
#   BETA2_ZIP = deterministic zip of the beta.2 dist build (pilot/…-src.zip)
set -euo pipefail
cd "$(dirname "$0")/.."

BASE="${1:?base url required}"; BASE="${BASE%/}"
OUT="${2:?out dir required}"
WITH_BETA2="${3:-}"
EXT_ID="bnfmgeghnkccmpfaecjapkclgkcdgndh"

BETA1_ZIP="${BETA1_ZIP:-/home/mynameissteve/pi-build/scrapper-wallet-beta/scrapper-wallet-0.2.0-beta.1-chromium.zip}"
BETA2_ZIP="${BETA2_ZIP:-pilot/scrapper-wallet-0.2.0.2-src.zip}"

KEY="$(billy-secret l1 'nBrowserExt CRX3 signing key (scrapper-wallet)')"
mkdir -p "$OUT/packages" "$OUT/updates"

# Clean any scrapper CRX/XML carried over from the source public dir (e.g. staging-only
# artifacts 0.2.0.2 / 0.2.0.3 must never leak into a prod re-pack).
rm -f "$OUT"/packages/scrapper-wallet-*.crx
rm -f "$OUT"/updates/scrapper-wallet.xml "$OUT"/updates/scrapper-wallet-*.xml

echo "== base: $BASE"
CRX_KEY_B64="$KEY" node scripts/pack-crx.mjs \
  --src "$BETA1_ZIP" \
  --out "$OUT/packages/scrapper-wallet-0.2.0.1.crx" \
  --version 0.2.0.1 \
  --update-url "$BASE/updates/scrapper-wallet.xml"
node scripts/build-update-xml.mjs --id "$EXT_ID" --version 0.2.0.1 \
  --codebase "$BASE/packages/scrapper-wallet-0.2.0.1.crx" \
  --out "$OUT/updates/scrapper-wallet.xml"

if [ "$WITH_BETA2" = "--with-beta2" ]; then
  CRX_KEY_B64="$KEY" node scripts/pack-crx.mjs \
    --src "$BETA2_ZIP" \
    --out "$OUT/packages/scrapper-wallet-0.2.0.2.crx" \
    --version 0.2.0.2 \
    --update-url "$BASE/updates/scrapper-wallet.xml"
  node scripts/build-update-xml.mjs --id "$EXT_ID" --version 0.2.0.2 \
    --codebase "$BASE/packages/scrapper-wallet-0.2.0.2.crx" \
    --out "$OUT/updates/scrapper-wallet-0.2.0.2.xml"
fi
