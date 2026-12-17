#!/usr/bin/env bash
# Deploy the PRODUCTION storefront to ecoblu (178.254.39.208).
# Only after: pilot staging test green + senior sign-off (owner order: prod AFTER PILOT).
#
# Prod specifics (senior review 2026-12-17):
#  - CRX3 are re-packed with the PROD update_url (never `staging.` inside a prod CRX3)
#  - beta.2 artifacts (0.2.0.2 crx + xml) are EXCLUDED by default (staging-test-only
#    pending the owner's beta.2 decision); set PROD_INCLUDE_BETA2=1 to include them
#  - the catalog copy is updated to the prod CRX3 sha256s and re-signed before ship
#  - banner: BETA (public-beta copy) — site.features.betaBanner + prod host
#  - requires the prod Caddy block (caddy/nbrowserext-store.caddy) already in place
set -euo pipefail
cd "$(dirname "$0")/.."

HOST="${DEPLOY_HOST:-billy@178.254.39.208}"
KEY="${DEPLOY_KEY:-$HOME/.ssh/oracle_key}"
TARGET="${DEPLOY_TARGET:-/srv/nbrowserextstore.mptfire.de}"
BASE="https://nbrowserextstore.mptfire.de"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

cp -r website/public/. "$TMP/"

if [ "${PROD_INCLUDE_BETA2:-0}" = "1" ]; then
  bash scripts/build-pilot-crx.sh "$BASE" "$TMP" --with-beta2
else
  bash scripts/build-pilot-crx.sh "$BASE" "$TMP"
fi

# guard: no staging. update_url inside any prod CRX3
for crx in "$TMP"/packages/*.crx; do
  URL=$(npx tsx scripts/inspect-crx.mjs "$crx" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).update_url||""))')
  case "$URL" in
    https://nbrowserextstore.mptfire.de/*) ;;
    *) echo "REFUSING: $crx has update_url '$URL' (not prod)"; exit 1 ;;
  esac
done

# prod catalog: update artifact shas to the prod-repacked CRX3 and re-sign
cp catalog/catalog.json "$TMP/catalog.json"
node scripts/update-catalog-artifacts.mjs "$TMP/catalog.json" "$TMP/packages" "$BASE"
CATALOG_NSEC="$(billy-secret l1 'nBrowserExt catalog signing nsec')" npx tsx scripts/sign-catalog.mjs "$TMP/catalog.json"

ssh -i "$KEY" -o BatchMode=yes "$HOST" "sudo mkdir -p $TARGET && sudo chown \$(id -un):\$(id -gn) $TARGET"

(cd website && PUBLIC_DIR="$TMP" PUBLIC_BASE_URL="$BASE" npm run build)

rsync -a --delete --exclude=_headers \
  -e "ssh -i $KEY -o BatchMode=yes" \
  website/dist/ "$HOST:$TARGET/"

echo "deployed to $HOST:$TARGET"
for p in / /catalog.json /security /privacy /post-quantum; do
  printf '%s -> %s\n' "$p" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE$p")"
done
