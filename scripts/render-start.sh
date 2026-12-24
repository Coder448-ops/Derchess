#!/bin/sh
# Render start command (also usable on any Linux host):
#   1. restore the SQLite database from Backblaze B2 if the local disk is
#      empty (Render's free instances have an ephemeral filesystem, so every
#      redeploy/restart starts with no local file);
#   2. run the app under Litestream so every write is replicated off-box
#      within seconds, and flushed on shutdown.
# If B2_* env vars are not set, it just runs the app (local/dev behaviour).
set -eu
cd "$(dirname "$0")/.."
mkdir -p data

if [ -z "${B2_BUCKET:-}" ]; then
  echo "[backup] B2_BUCKET not set — running without remote replication"
  exec npm start
fi

LS="./node_modules/.bin/litestream"
if [ ! -x "$LS" ]; then
  echo "[backup] litestream missing — installing..."
  npm install --no-save --no-audit --no-fund @flydotio/litestream
fi

# Derive the S3 region from the B2 endpoint when not provided:
#   https://s3.us-west-004.backblazeb2.com -> us-west-004
if [ -z "${B2_REGION:-}" ]; then
  B2_HOST=$(printf '%s' "${B2_ENDPOINT:-}" | sed -E 's#^https?://##; s#/$##; s#/.*$##')
  B2_REGION=$(printf '%s' "$B2_HOST" | sed -E 's#^s3\.##; s#\.backblazeb2\.com$##')
  export B2_REGION
fi

echo "[backup] restoring database from B2 if missing..."
# -if-db-not-exists: never clobber a local database
# -if-replica-exists: succeed when the bucket has no backup yet (first deploy)
"$LS" restore -config ./litestream.yml -if-db-not-exists -if-replica-exists data/derchess.db \
  || echo "[backup] restore skipped (will start with a fresh database)"

echo "[backup] starting app with Litestream replication -> ${B2_BUCKET} (${B2_REGION})"
exec "$LS" replicate -config ./litestream.yml -exec "npm start"
