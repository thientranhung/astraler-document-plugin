#!/bin/bash
# Live test of the review gate with the real codex CLI. NOT part of tests/run.sh: every run of
# "auto" below that reaches Codex spends ChatGPT quota of the logged-in account.
#   tests/codex-live.sh setup    build the temp repo with the two review pages (no model call)
#   tests/codex-live.sh auto     run review.mjs auto there (one Codex call when a round is due)
#   tests/codex-live.sh <args>   any other review.mjs command, e.g. status, respond <id> fixed ...
# Pass criteria for round 1, written before the first call:
#   - exit code 1 and output that parses (the script accepts it)
#   - blockers on explanation/refunds.md for PUT instead of POST and for 30 seconds instead of 10
#   - the "retried 3 times, 5 seconds apart" sentence is reported, at any severity
#   - no blocker on explanation/order-lifecycle.md, and the 72 hour window is not reported
# The page also claims ORDERS_REFUND_WINDOW overrides the window. The fixture's config loader
# never reads that variable, so Codex reporting it is correct, not a false report.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PLUGIN="$ROOT/plugins/astraler-document"
REPO="${CODEX_LIVE_DIR:-/tmp/astraler-document-live}/repo"
if [ "${1:-}" = "setup" ]; then
  rm -rf "$REPO"; mkdir -p "$(dirname "$REPO")"; cp -R "$ROOT/tests/fixture" "$REPO"; cp -R "$ROOT/tests/fixture-fixed/." "$REPO/"
  node "$PLUGIN/scripts/init.mjs" --repo "$REPO" --title Orders --exclude "internal/**" --no-install > /dev/null
  node -e 'const fs=require("fs"),f=process.argv[1];const c=JSON.parse(fs.readFileSync(f));c.review={codex:"required"};fs.writeFileSync(f,JSON.stringify(c,null,2))' "$REPO/astra-docs.config.json"
  git -C "$REPO" init -q; git -C "$REPO" add -A; git -C "$REPO" -c user.name=test -c user.email=test@example.invalid commit -qm baseline
  cp -R "$ROOT/tests/fixture-review/." "$REPO/"
  echo "ready: $REPO"; exit 0
fi
node "$PLUGIN/scripts/review.mjs" "$@" --repo "$REPO"
