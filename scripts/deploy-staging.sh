#!/usr/bin/env bash
# Deploy the staging storefront to ecoblu (178.254.39.208) — canonical deploy.
# Builds the staging variant (PUBLIC_STAGING=true + staging PUBLIC_BASE_URL),
# copies the signed catalog into public/, rsyncs website/dist, then verifies.
# Files shipped: landing, /security, /privacy, /post-quantum, catalog.json,
# reports/, packages/*.crx, updates/*.xml, og/, fonts/.
set -euo pipefail
cd "$(dirname "$0")/.."

HOST="${DEPLOY_HOST:-billy@178.254.39.208}"
KEY="${DEPLOY_KEY:-$HOME/.ssh/oracle_key}"
TARGET="${DEPLOY_TARGET:-/srv/staging.nbrowserextstore.mptfire.de}"
BASE="${DEPLOY_BASE:-https://staging.nbrowserextstore.mptfire.de}"

cp catalog/catalog.json website/public/catalog.json

(cd website && PUBLIC_STAGING=true PUBLIC_BASE_URL="$BASE" npm run build)

rsync -a --delete --exclude=_headers \
  -e "ssh -i $KEY -o BatchMode=yes" \
  website/dist/ "$HOST:$TARGET/"

echo "deployed to $HOST:$TARGET"
for p in / /catalog.json /updates/scrapper-wallet.xml /security /privacy /post-quantum; do
  printf '%s -> %s\n' "$p" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE$p")"
done
