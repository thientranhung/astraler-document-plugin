#!/bin/bash
# Rewrites source_sha256 in the Vietnamese fixture pages, layer by layer, after an English fixture
# page or the hash rule changes. Then plants the stale hash the broken fixture needs.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PLUGIN="$ROOT/plugins/astraler-document"
V=astra-docs/i18n/vi/docusaurus-plugin-content-docs/current
S="$(mktemp -d)"
echo '{"source":"docs","siteDir":"astra-docs","exclude":["internal/**"]}' > "$S/astra-docs.config.json"
for layer in fixture fixture-fixed fixture-review; do
  cp -R "$ROOT/tests/$layer/." "$S/"
  node "$PLUGIN/scripts/i18n.mjs" stamp --all --repo "$S" > /dev/null
  (cd "$ROOT/tests/$layer/$V" && find . -name '*.md') | while read -r f; do cp "$S/$V/$f" "$ROOT/tests/$layer/$V/$f"; done
  echo "stamped $layer"
done
sed -i '' 's/^source_sha256: .*/source_sha256: 0000000000000000000000000000000000000000000000000000000000000000/' "$ROOT/tests/fixture/$V/reference/data.md"
rm -rf "$S"
