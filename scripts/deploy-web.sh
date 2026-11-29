#!/usr/bin/env bash
# Build the web editor and publish it to marq.lol (served from the Compute host).
#
#   scripts/deploy-web.sh            # deploy the current checkout
#
# Each deploy uploads to ~/marq-site/releases/<commit> on the host and then
# switches the ~/marq-site/current symlink, so a deploy is atomic and a rollback
# is re-pointing `current` at an earlier release. One-time host setup is in
# deploy/compute/README.md.
set -euo pipefail

HOST="${MARQ_DEPLOY_HOST:-deej@100.90.71.54}"
SITE=marq-site   # relative to the deploy user's home
KEEP=5

cd "$(dirname "$0")/.."
if [ -n "$(git status --porcelain)" ]; then
  echo "deploy-web: commit or stash your changes first" >&2
  exit 1
fi
REV="$(git rev-parse --short=12 HEAD)"

npm run build:web
ssh "$HOST" "mkdir -p $SITE/releases/$REV"
rsync -a --delete dist-web/ "$HOST:$SITE/releases/$REV/"
ssh "$HOST" "cd $SITE && ln -sfn releases/$REV current.new && mv -T current.new current \
  && ls -1dt releases/* | grep -vx "releases/$REV" | tail -n +$KEEP | xargs -r rm -rf"

echo "deploy-web: $REV is live; checking https://marq.lol/"
code="$(curl -s -o /dev/null -w '%{http_code}' https://marq.lol/ || true)"
[ "$code" = 200 ] && echo "deploy-web: OK" || { echo "deploy-web: marq.lol returned $code" >&2; exit 1; }
