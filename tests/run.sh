#!/bin/bash
# End-to-end test of the harness on tests/fixture.
#   1. copy the fixture to a temp directory (nothing is installed inside the plugin)
#   2. doc-init, then doc-check: the build passes and each deliberate mistake is reported
#   3. doc-drift reports the route, env var and table missing from the docs
#   4. overlay tests/fixture-fixed: doc-check is clean; llms.txt and llms-full.txt per language
#   5. variants: no repoUrl (outside link becomes plain text), allowed prefix for excluded links
#   6. review gate (Codex cross-check) against a fake codex binary: modes, rounds, gate rules
#   8. bilingual checks: hash scope, Vietnamese as the original, legacy config name, base URL /docs/
#   7. more gate rules: a rejection that stands, the default limit of three rounds, a blocker first raised in the last round
# Usage: tests/run.sh [workdir]   (default /tmp/astra-document-test; reuses node_modules there)
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PLUGIN="$ROOT/plugins/astra-document"
WORK="${1:-/tmp/astra-document-test}"
REPO="$WORK/repo"
fail=0
ok()   { echo "  PASS  $1"; }
bad()  { echo "  FAIL  $1"; fail=1; }
has()  { if grep -qF -- "$2" "$WORK/$1"; then ok "$3"; else bad "$3 (expected: $2)"; fi; }
hasnt(){ if grep -qF -- "$2" "$WORK/$1"; then bad "$3 (unexpected: $2)"; else ok "$3"; fi; }
setcfg() { node -e '
  const fs = require("fs"); const [file, key, value] = process.argv.slice(1);
  const c = JSON.parse(fs.readFileSync(file, "utf8")); c[key] = JSON.parse(value);
  fs.writeFileSync(file, JSON.stringify(c, null, 2) + "\n");' "$REPO/astra-docs.config.json" "$1" "$2"; }

mkdir -p "$WORK"
# Every codex call in this script goes to a stand-in, so the suite never spends model quota.
export ASTRALER_DOC_CODEX="$ROOT/tests/fake-codex.sh"
export FAKE_CODEX_CALLS="$WORK/codex-calls"; rm -f "$FAKE_CODEX_CALLS"
# The Claude reviewer too: a stand-in that answers with no findings unless FAKE_CLAUDE_OUT says otherwise.
export ASTRALER_DOC_CLAUDE="$ROOT/tests/fake-claude.sh"
export FAKE_CLAUDE_CALLS="$WORK/claude-calls"; rm -f "$FAKE_CLAUDE_CALLS"
# Answers of an earlier, interrupted run would be read first (codex-out.json.<call number>).
rm -f "$WORK"/codex-out.json*
calls() { cat "$FAKE_CODEX_CALLS" 2>/dev/null || echo 0; }
VI="astra-docs/i18n/vi/docusaurus-plugin-content-docs/current"
# Stand-in for translating: copy the English page over the Vietnamese one and stamp it.
syncvi() { for p in "$@"; do cp "$REPO/docs/$p" "$REPO/$VI/$p"; done; node "$PLUGIN/scripts/i18n.mjs" stamp "$@" --repo "$REPO" > /dev/null; }
if [ -d "$REPO/astra-docs/node_modules" ]; then mv "$REPO/astra-docs/node_modules" "$WORK/.node_modules"; fi
rm -rf "$REPO"; cp -R "$ROOT/tests/fixture" "$REPO"
INSTALL=""
if [ -d "$WORK/.node_modules" ]; then mkdir -p "$REPO/astra-docs"; mv "$WORK/.node_modules" "$REPO/astra-docs/node_modules"; INSTALL="--no-install"; fi

echo "0. plugin manifest"
# The astraler-knowledge plugin declares the knowledge MCP server; declaring it here too would give users two servers.
node -e 'const p=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.exit(p.mcpServers?1:0)' "$PLUGIN/.claude-plugin/plugin.json" && [ ! -e "$PLUGIN/.mcp.json" ] \
  && ok "the plugin declares no MCP server of its own" || bad "the plugin declares no MCP server of its own"
grep -q 'astraler-knowledge@astraler-plugins' "$ROOT/README.md" && ok "README says to install astraler-knowledge for the company standard" || bad "README says to install astraler-knowledge"
[ ! -e "$PLUGIN/tests" ] && [ ! -e "$PLUGIN/.claude" ] && ok "the installed folder carries no tests and no dev-session files" || bad "the installed folder carries no tests and no dev-session files"
grep -q '"source": "./plugins/astra-document"' "$ROOT/.claude-plugin/marketplace.json" && ok "the repo marketplace points at the plugin folder" || bad "the repo marketplace points at the plugin folder"
v=$(node -p 'require(process.argv[1]).version' "$PLUGIN/.claude-plugin/plugin.json"); mv_=$(node -p 'require(process.argv[1]).plugins[0].version' "$ROOT/.claude-plugin/marketplace.json")
[ "$v" = "$mv_" ] && grep -q "^## $v " "$ROOT/CHANGELOG.md" && ok "plugin.json, marketplace.json and CHANGELOG agree on version $v" || bad "versions agree (plugin $v, marketplace $mv_, or no CHANGELOG entry)"

# Shipped content is shared by every user: no home paths, no names of the projects it was learned from.
# Project names to keep out are listed one per line in tests/private-names.txt (git-ignored, local only).
SHARED=("$PLUGIN" "$ROOT/README.md" "$ROOT/CHANGELOG.md" "$ROOT/.claude-plugin" "$ROOT/.claude" "$ROOT/tests/run.sh" "$ROOT"/tests/fixture*)
leak=$(grep -rnE --exclude=local.md --exclude-dir=node_modules '/Use[r]s/|/hom[e]/[a-z]' "${SHARED[@]}" 2>/dev/null)
if [ ! -f "$ROOT/tests/private-names.txt" ]; then echo "  skipped  project-name check: tests/private-names.txt is missing (local only)"; fi
if [ -f "$ROOT/tests/private-names.txt" ]; then
  leak="$leak$(grep -rniF --exclude=local.md --exclude-dir=node_modules -f "$ROOT/tests/private-names.txt" "${SHARED[@]}" 2>/dev/null)"
fi
[ -z "$leak" ] && ok "shipped files name no person's path and no source project" || { bad "shipped files name no person's path and no source project"; echo "$leak" | cut -c1-200; }

echo "1. doc-init"
node "$PLUGIN/scripts/init.mjs" --repo "$REPO" --title "Orders" --exclude "internal/**" \
  --repo-url https://github.com/example/orders/blob/main --portless-name astra-document-fixture $INSTALL > "$WORK/init.log" 2>&1 \
  && ok "init exits 0" || bad "init exits 0"
has init.log "created astra-docs.config.json" "config file written"
grep -q '"missing": "error"' "$REPO/astra-docs.config.json" && ok "init: a repo that has both languages starts with i18n.missing error" || bad "init: i18n.missing error"
rm -rf "$WORK/adopt"; mkdir -p "$WORK/adopt"; cp -R "$ROOT/tests/fixture/docs" "$WORK/adopt/docs"
node "$PLUGIN/scripts/init.mjs" --repo "$WORK/adopt" --no-install > "$WORK/init-adopt.log" 2>&1
grep -q '"missing": "warn"' "$WORK/adopt/astra-docs.config.json" && ok "init: a repo with pages in one language only starts with i18n.missing warn" || bad "init: i18n.missing warn"
has init-adopt.log 'only warn for now' "init says so"
grep -q '"citations": "file-line"' "$WORK/adopt/astra-docs.config.json" && ok "init: no repo rule on citations, so file-line stays" || bad "init: citations file-line by default"
rm -rf "$WORK/adopt-rule"; mkdir -p "$WORK/adopt-rule"; cp -R "$ROOT/tests/fixture/docs" "$WORK/adopt-rule/docs"
printf '# Rules\n\n- Keep commits small.\n- Documentation cites code by package and behaviour, never by file path or line number.\n' > "$WORK/adopt-rule/AGENTS.md"
node "$PLUGIN/scripts/init.mjs" --repo "$WORK/adopt-rule" --no-install > "$WORK/init-adopt-rule.log" 2>&1
grep -q '"citations": "module"' "$WORK/adopt-rule/astra-docs.config.json" && ok "init: AGENTS.md forbids file and line citations, so citations is module" || bad "init: citations module from AGENTS.md"
has init-adopt-rule.log 'citations set to "module": AGENTS.md says "Documentation cites code by package and behaviour, never by file path or line number."' "init prints the reason and quotes the rule"
has init-adopt.log 'judged against "HEAD" (i18n.base)' "init outside git: i18n.base is HEAD"
rm -rf "$WORK/adopt-git"; mkdir -p "$WORK/adopt-git"; cp -R "$ROOT/tests/fixture/docs" "$WORK/adopt-git/docs"
git -C "$WORK/adopt-git" init -q -b main; git -C "$WORK/adopt-git" add -A; git -C "$WORK/adopt-git" -c user.name=test -c user.email=test@example.invalid commit -qm base
node "$PLUGIN/scripts/init.mjs" --repo "$WORK/adopt-git" --no-install > "$WORK/init-adopt-git.log" 2>&1
grep -q '"base": "main"' "$WORK/adopt-git/astra-docs.config.json" && ok "init in a git repo: i18n.base is the main branch" || bad "init in a git repo: i18n.base is the main branch"
has init-adopt-git.log 'judged against "main" (i18n.base)' "init prints the base it chose"
[ "$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1])).review.base)' "$WORK/adopt-git/astra-docs.config.json")" = "HEAD" ] && ok "init: review.base stays HEAD" || bad "init: review.base stays HEAD"
node "$PLUGIN/scripts/i18n.mjs" status --repo "$WORK/adopt" > "$WORK/adopt-status.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "warn outside git: missing translations only warn" || bad "warn outside git: exit 0 (got $code)"
has adopt-status.log 'not a git repository, so new pages cannot be told from old ones' "warn outside git: says changed pages are unknown"
[ -f "$REPO/astra-docs/portless.json" ] && ok "portless.json written" || bad "portless.json written"
setcfg drift "$(cat "$ROOT/tests/fixture-drift.json")"

echo "1b. role profiles"
grep -A2 '"profiles"' "$WORK/adopt/astra-docs.config.json" | grep -q '"backend"' && ok "init: profiles defaults to backend" || bad "init: profiles defaults to backend"
node "$PLUGIN/scripts/profiles.mjs" validate > "$WORK/profiles.log" 2>&1 && ok "every shipped profile has the required sections" || { bad "every shipped profile has the required sections"; cat "$WORK/profiles.log"; }
rm -rf "$WORK/bad-profiles"; mkdir -p "$WORK/bad-profiles/thin"; printf '# Thin\n\n## For {#for}\nSomeone.\n' > "$WORK/bad-profiles/thin/profile.md"
node "$PLUGIN/scripts/profiles.mjs" validate --dir "$WORK/bad-profiles" > "$WORK/profiles-bad.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "a profile missing sections fails validation" || bad "a profile missing sections fails validation (exit $code)"
has profiles-bad.log 'thin/profile.md: missing section {#page-set}' "validation names the missing section"
has profiles-bad.log 'thin: missing page-templates.md' "validation names the missing page shapes"
node "$PLUGIN/scripts/profiles.mjs" resolve --repo "$WORK/adopt" > "$WORK/profiles-resolve.log" 2>&1
has profiles-resolve.log "backend  $PLUGIN/profiles/backend" "resolve prints each active profile and its folder"
rm -rf "$WORK/adopt-nope"; mkdir -p "$WORK/adopt-nope"; cp -R "$ROOT/tests/fixture/docs" "$WORK/adopt-nope/docs"
node "$PLUGIN/scripts/init.mjs" --repo "$WORK/adopt-nope" --profiles backend,nope --no-install > "$WORK/init-nope.log" 2>&1; code=$?
[ $code -ne 0 ] && ok "init rejects an unknown profile" || bad "init rejects an unknown profile"
has init-nope.log 'unknown profile "nope"; available: backend' "init lists the profiles that exist"
[ -f "$WORK/adopt-nope/astra-docs.config.json" ] && bad "init writes no config for an unknown profile" || ok "init writes no config for an unknown profile"
cp "$REPO/astra-docs.config.json" "$WORK/config.saved"; setcfg profiles '["backend","nope"]'
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-nope.log" 2>&1
has check-nope.log '[config-profile] astra-docs.config.json  unknown profile "nope"; available: backend' "doc-check reports an unknown profile"
cp "$WORK/config.saved" "$REPO/astra-docs.config.json"
rm -rf "$WORK/helpdir"; mkdir -p "$WORK/helpdir"
(cd "$WORK/helpdir" && node "$PLUGIN/scripts/init.mjs" --help > "$WORK/init-help.log" 2>&1); code=$?
[ $code -eq 0 ] && ok "init --help exits 0" || bad "init --help exits 0 (got $code)"
has init-help.log 'Usage: node init.mjs' "init --help prints the usage"
[ -z "$(ls -A "$WORK/helpdir")" ] && ok "init --help writes nothing" || bad "init --help writes nothing (found: $(ls -A "$WORK/helpdir"))"
(cd "$WORK/helpdir" && node "$PLUGIN/scripts/init.mjs" -h > /dev/null 2>&1) && [ -z "$(ls -A "$WORK/helpdir")" ] && ok "init -h prints usage and writes nothing" || bad "init -h prints usage and writes nothing"
(cd "$WORK/helpdir" && node "$PLUGIN/scripts/init.mjs" --bogus x > "$WORK/init-bogus.log" 2>&1); code=$?
[ $code -eq 2 ] && ok "init rejects an unknown flag with exit 2" || bad "init rejects an unknown flag (exit $code)"
has init-bogus.log 'Unknown flag: --bogus' "init names the unknown flag"
[ -z "$(ls -A "$WORK/helpdir")" ] && ok "an unknown flag writes nothing" || bad "an unknown flag writes nothing"
# Open-point markers may carry a note: "(cần chốt; đề xuất 200 MB)" counts as one marker.
MK="$WORK/markers"; rm -rf "$MK"; mkdir -p "$MK/docs" "$MK/astra-docs/i18n/vi/docusaurus-plugin-content-docs/current"
printf '{ "source": "docs", "siteDir": "astra-docs", "i18n": { "missing": "error" } }\n' > "$MK/astra-docs.config.json"
printf -- '---\ntitle: Limits\nstatus: draft\nupdated: 2026-11-15\nowner: team\n---\n\nUpload limit *(to confirm: proposal 200 MB)*. Retry count *(to confirm)*. Window *(to confirm, see [open points](x.md))*.\n' > "$MK/docs/limits.md"
printf -- '---\ntitle: Giới hạn\nstatus: draft\nupdated: 2026-11-15\nowner: team\n---\n\nGiới hạn tải lên *(cần chốt; đề xuất 200 MB)*. Số lần thử lại *(cần chốt số)*. Khung giờ *(cần chốt: xem điểm mở)*.\n' > "$MK/astra-docs/i18n/vi/docusaurus-plugin-content-docs/current/limits.md"
node "$PLUGIN/scripts/i18n.mjs" stamp limits.md --repo "$MK" > /dev/null 2>&1
node "$PLUGIN/scripts/i18n.mjs" status --repo "$MK" > "$WORK/markers.log" 2>&1
hasnt markers.log 'translation-markers' "a marker with a note after it counts, in both languages"
printf 'Extra (to confirm). Not a marker: (to confirmed) and (cần chốtx).\n' >> "$MK/docs/limits.md"; node "$PLUGIN/scripts/i18n.mjs" stamp limits.md --repo "$MK" > /dev/null 2>&1
node "$PLUGIN/scripts/i18n.mjs" status --repo "$MK" > "$WORK/markers2.log" 2>&1
has markers2.log 'the English page has 4 open-point markers and the Vietnamese page has 3' "an extra marker on one side is still reported, and look-alike words do not count"
node "$PLUGIN/scripts/init.mjs" --repo "$WORK/adopt" --update --no-install > "$WORK/init-update.log" 2>&1
has init-update.log 'updated astra-docs/docusaurus.config.js' "init --update lists the files it replaced"
hasnt init-update.log 'the Codex review is on' "init --update does not repeat the first-init notes"
hasnt init-update.log 'judged against' "init --update does not repeat the base note"
# Frontmatter keys: init says which keys the pages already use when the default ones are rare.
FM="$WORK/adopt-fm"; rm -rf "$FM"; mkdir -p "$FM/docs"
for i in 1 2 3; do printf -- '---\ntitle: Page %s\nlast-reviewed: 2026-11-01\n---\n\nText.\n' $i > "$FM/docs/p$i.md"; done
node "$PLUGIN/scripts/init.mjs" --repo "$FM" --no-install > "$WORK/init-fm.log" 2>&1
has init-fm.log 'frontmatter.required is status, updated, owner, and of 3 page(s) 0 have status, 0 updated, 0 owner' "init counts how many pages have the required keys"
has init-fm.log 'last-reviewed (3)' "init names the keys the pages already use"
has init-fm.log '--frontmatter-required' "init says how to change it"
rm -rf "$FM/astra-docs" "$FM/astra-docs.config.json"
node "$PLUGIN/scripts/init.mjs" --repo "$FM" --frontmatter-required last-reviewed --no-install > /dev/null 2>&1
grep -A2 '"required"' "$FM/astra-docs.config.json" | grep -q '"last-reviewed"' && ok "--frontmatter-required sets frontmatter.required" || bad "--frontmatter-required sets frontmatter.required"
# Citations: the decision is always printed, and a rule in a project agent file counts.
has init-adopt.log 'citations: "file-line" (no rule against file paths or line numbers in CLAUDE.md, AGENTS.md, .claude/CLAUDE.md, .claude/agents/)' "init says why citations is file-line"
CA="$WORK/adopt-agent"; rm -rf "$CA"; mkdir -p "$CA/docs" "$CA/.claude/agents"; cp "$ROOT/tests/fixture/docs/index.md" "$CA/docs/"
printf -- '---\nname: docs-writer\n---\n\nNever cite line numbers in the docs.\n' > "$CA/.claude/agents/docs-writer.md"
node "$PLUGIN/scripts/init.mjs" --repo "$CA" --no-install > "$WORK/init-agent.log" 2>&1
grep -q '"citations": "module"' "$CA/astra-docs.config.json" && ok "a rule in .claude/agents/ sets citations to module" || bad "a rule in .claude/agents/ sets citations to module"
has init-agent.log '.claude/agents/docs-writer.md says "Never cite line numbers in the docs."' "init quotes the agent file's rule"
# Every ${CLAUDE_PLUGIN_ROOT}/path a skill or agent names must exist.
missing=$(grep -rhoE '\$\{CLAUDE_PLUGIN_ROOT\}/[A-Za-z0-9_./-]+' "$PLUGIN/skills" "$PLUGIN/agents" "$PLUGIN/profiles" 2>/dev/null | sort -u | sed 's|^\${CLAUDE_PLUGIN_ROOT}/||; s|[.]$||' | while read -r p; do [ -e "$PLUGIN/$p" ] || echo "$p"; done)
[ -z "$missing" ] && ok "every plugin path named in skills and agents exists" || bad "plugin paths that do not exist: $missing"

echo "2. doc-check on the broken fixture"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" > "$WORK/check-broken.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "exit code 1" || bad "exit code 1 (got $code)"
[ -f "$REPO/astra-docs/build/index.html" ] && ok "build still produced a site" || bad "build still produced a site"
has check-broken.log '[frontmatter] docs/guides/deploy.md:1  frontmatter is missing "owner"' "missing owner"
tail -1 "$WORK/check-broken.log" | grep -q 'problem(s): .*translation-stale x1.*bare-tag x1\|problem(s): .*bare-tag x1.*translation-stale x1' && ok "the last line names the failing rules with counts" || bad "the last line names the failing rules ($(tail -1 "$WORK/check-broken.log" | cut -c1-200))"
has check-broken.log '[bare-tag] docs/guides/deploy.md:12' "bare <service>"
has check-broken.log '[link-excluded] docs/guides/deploy.md:17' "link to excluded page"
has check-broken.log '[duplicate-heading] docs/guides/deploy.md:10' "duplicate heading"
has check-broken.log '[build-warning]' "Docusaurus warning counted"
has check-broken.log 'link to /guides/internal/notes.md/ has no page' "dead link in built HTML"
has check-broken.log 'has no anchor "#roll-back-missing"' "dead anchor in built HTML"
hasnt check-broken.log 'run-locally' "braces and row-id anchors raise nothing"
hasnt check-broken.log 'deploy/x.yaml' "link outside docs raises nothing"
has repo/astra-docs/build/guides/deploy/index.html 'href=https://github.com/example/orders/blob/main/deploy/x.yaml' "outside link rewritten to repo URL"
has repo/astra-docs/build/reference/errors/index.html '<tr id=ERR-12>' "row id on code table"
has repo/astra-docs/build/md/guides/deploy.md '](https://github.com/example/orders/blob/main/deploy/x.yaml)' "md export has absolute links"
has check-broken.log "[translation-missing] $VI/reference/changelog.md" "bilingual: page without a translation"
has check-broken.log "[translation-headings] $VI/reference/config.md" "bilingual: heading structure differs"
has check-broken.log "[translation-stale] $VI/reference/data.md" "bilingual: translation older than its original"
has check-broken.log "[translation-link] $VI/guides/deploy.md:20" "bilingual: Vietnamese page links to the English site"
has check-broken.log 'gets the id "đơn-hàng", the original is "orders"' "bilingual: unpinned translated heading gets an id from its own words (nothing links to it)"
has check-broken.log 'codes in the original are missing here: ERR-4' "bilingual: code dropped in translation"
hasnt check-broken.log "$VI/getting-started/run-locally.md" "bilingual: a correct translation raises nothing"
[ -f "$REPO/astra-docs/build/vi/reference/api/index.html" ] && ok "Vietnamese site built under /vi/" || bad "Vietnamese site built under /vi/"
has repo/astra-docs/build/vi/guides/deploy/index.html 'href=https://github.com/example/orders/blob/main/deploy/x.yaml' "translated page: link leaving docs still becomes the repo link"
has repo/astra-docs/build/vi/reference/data/index.html 'alt="Sơ lược các bảng"' "translated page: a relative image shared with the original builds"
has repo/astra-docs/build/md/guides/deploy.md 'A how-to: roll out' "md export at /md/ is English"
has repo/astra-docs/build/vi/md/guides/deploy.md 'Cách làm: đưa một phiên bản mới' "md export at /vi/md/ is Vietnamese"
has repo/astra-docs/build/vi/md/guides/deploy.md '](https://github.com/example/orders/blob/main/deploy/x.yaml)' "Vietnamese md export has the repo link"
[ -f "$REPO/astra-docs/build/internal/notes/index.html" ] && bad "excluded page not built" || ok "excluded page not built"
[ -s "$REPO/astra-docs/build/search-index.json" ] && ok "search index built" || bad "search index built"

echo "3. doc-drift on the broken fixture"
node "$PLUGIN/scripts/drift.mjs" --repo "$REPO" > "$WORK/drift-broken.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "exit code 1" || bad "exit code 1 (got $code)"
has drift-broken.log '[routes-undocumented] cmd/server/main.go:24  DELETE /v1/orders/{id}' "route in code, missing in docs"
has drift-broken.log '[routes-stale] docs/reference/api.md:19  GET /v1/orders/{id}/invoice' "route in docs, missing in code"
has drift-broken.log '[env-undocumented] cmd/server/main.go:30  ORDERS_LISTEN_ADDR' "env var missing in docs"
has drift-broken.log '[tables-undocumented] migrations/0001_init.sql:17  refunds' "table missing in docs"
has drift-broken.log '[routes-undocumented] internal/admin/routes.go:15  POST /admin/reports/:id/rerun' "gin nested Group route, missing in docs"
hasnt drift-broken.log 'admin/stats' "gin Group route matched"
hasnt drift-broken.log 'internal/metrics' "net/http method pattern matched"
hasnt drift-broken.log 'internal/debug' "net/http pattern without method matches any documented method"
hasnt drift-broken.log 'healthz' "ignore file honoured"

echo "4. doc-check after the fixes"
cp -R "$ROOT/tests/fixture-fixed/." "$REPO/"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" > "$WORK/check-fixed.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "exit code 0" || bad "exit code 0 (got $code)"
has check-fixed.log 'doc-check: clean' "reports clean"
B="repo/astra-docs/build"
has $B/llms.txt '- [API reference](http://localhost/md/reference/api.md): Every route the service exposes' "llms.txt: English index with absolute .md URLs and descriptions"
has $B/llms.txt '## reference' "llms.txt: pages grouped by sidebar category"
has $B/vi/llms.txt '- [Tra cứu API](http://localhost/vi/md/reference/api.md)' "llms.txt: Vietnamese index at /vi/llms.txt"
has $B/llms-full.txt 'Source: http://localhost/reference/api/' "llms-full.txt: each page starts with its source URL"
has $B/vi/llms-full.txt 'Source: http://localhost/vi/reference/errors/' "llms-full.txt: Vietnamese file at /vi/llms-full.txt"
has $B/llms-full.txt '](http://localhost/reference/config/#variables)' "llms-full.txt: internal links are absolute"
hasnt $B/llms-full.txt 'Internal notes' "llms-full.txt: excluded pages are left out"
has $B/index.html 'href=/llms.txt' "footer links to llms.txt"
has $B/vi/index.html 'href=/vi/llms-full.txt' "Vietnamese footer links to /vi/llms-full.txt"
has $B/vi/index.html 'toàn bộ tài liệu' "footer label follows the language"
sed -i '' '/reference\/config.md/d' "$REPO/astra-docs/build/vi/llms.txt"
echo "- [Ghost](http://localhost/md/ghost.md)" >> "$REPO/astra-docs/build/llms.txt"
rm "$REPO/astra-docs/build/vi/llms-full.txt"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-llms.log" 2>&1
has check-llms.log 'llms.txt  lists http://localhost/md/ghost.md, which is not a file in the build' "harness: llms.txt URL without a built file"
has check-llms.log 'build/vi/llms.txt  lists 7 page(s), the site publishes 8' "harness: llms.txt page count"
has check-llms.log 'build/vi/llms-full.txt  was not built' "harness: missing llms-full.txt"

echo "5. variants"
setcfg repoUrl '""'
setcfg allowExcludedLinkPrefixes '["internal/"]'
cp "$ROOT/tests/fixture/docs/guides/deploy.md" "$REPO/docs/guides/deploy.md"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-drift > "$WORK/check-variant.log" 2>&1
hasnt check-variant.log '[link-excluded]' "allowed prefix: excluded link accepted"
hasnt check-variant.log 'notes.md' "allowed prefix: no dead link in HTML"
hasnt repo/astra-docs/build/guides/deploy/index.html 'x.yaml target' "no repoUrl: outside link is plain text"
has repo/astra-docs/build/guides/deploy/index.html 'The manifest is deploy/x.yaml.' "no repoUrl: link text kept"
echo "routes GET /nothing" >> "$REPO/docs-drift.ignore"
node "$PLUGIN/scripts/drift.mjs" --repo "$REPO" > "$WORK/drift-ignore.log" 2>&1
has drift-ignore.log '[ignore-without-reason]' "ignore line without a reason is an error"

echo "6. review gate, with a fake codex"
[ "$(calls)" = "0" ] && ok "no codex call so far (not a git repo: review skipped)" || bad "no codex call so far (got $(calls))"
has check-fixed.log 'NOT REVIEWED' "a skipped review shows in the final line"
cp -R "$ROOT/tests/fixture-fixed/." "$REPO/"
setcfg repoUrl '"https://github.com/example/orders/blob/main"'
setcfg allowExcludedLinkPrefixes '[]'
sed -i '' '$d' "$REPO/docs-drift.ignore"
G() { git -C "$REPO" -c user.name=test -c user.email=test@example.invalid "$@"; }
G init -q; G add -A; G commit -qm baseline
cp -R "$ROOT/tests/fixture-review/." "$REPO/"
RV() { node "$PLUGIN/scripts/review.mjs" "$@" --repo "$REPO"; }
expect() { local want=$1 name=$2; shift 2; "$@" > "$WORK/review.log" 2>&1; local got=$?; [ $got -eq $want ] && ok "$name" || { bad "$name (exit $got, wanted $want)"; cat "$WORK/review.log"; }; }
cat > "$WORK/codex-out.json" <<'JSON'
{"summary":"fake","pages_reviewed":["docs/explanation/refunds.md","docs/explanation/order-lifecycle.md"],"findings":[
 {"page":"docs/explanation/refunds.md","quote":"The support tool sends PUT /v1/orders/{id}/refund","kind":"contradicts-code","severity":"blocker","problem":"The router registers POST.","evidence":"cmd/server/main.go:26"},
 {"page":"docs/explanation/refunds.md","quote":"gives every request 30 seconds","kind":"invented-number","severity":"blocker","problem":"The server timeout is 10 seconds.","evidence":"internal/server/server.go:15"},
 {"page":"docs/explanation/refunds.md","quote":"retried 3 times, 5 seconds apart","kind":"not-in-code","severity":"major","problem":"There is no retry.","evidence":"internal/orders/refund.go:49"},
 {"page":"docs/explanation/refunds.md","quote":"this sentence is not on the page at all","kind":"not-in-code","severity":"blocker","problem":"Made up.","evidence":"nowhere"},
 {"page":"docs/reference/api.md","quote":"Every route the service exposes","kind":"mixed-diataxis","severity":"blocker","problem":"Not in this review.","evidence":"x"},
 {"page":"docs/explanation/order-lifecycle.md","quote":"Only a pending order can be cancelled","kind":"not-in-code","severity":"blocker","problem":"No evidence given.","evidence":""}]}
JSON
export FAKE_CODEX_OUT="$WORK/codex-out.json"

setcfg review '{"codex":"off","claude":"off"}'
expect 0 "off: exit 0" RV auto; has review.log 'doc-review: off' "off: says off"
setcfg review '{"codex":"optional"}'
ASTRALER_DOC_CODEX=/nonexistent/codex expect 0 "optional, codex missing: exit 0" RV auto; has review.log 'skipped' "optional, codex missing: says skipped"
setcfg review '{"codex":"required"}'
ASTRALER_DOC_CODEX=/nonexistent/codex expect 2 "required, codex missing: exit 2" RV auto; has review.log 'npm install -g @openai/codex' "required, codex missing: says how to install"
FAKE_CODEX_LOGIN=1 expect 2 "required, not logged in: exit 2" RV auto; has review.log 'codex login' "required, not logged in: says how to log in"
[ "$(calls)" = "0" ] && ok "still no codex call" || bad "still no codex call (got $(calls))"

expect 1 "round 1 with blockers: exit 1" RV auto
[ "$(calls)" = "1" ] && ok "one codex call" || bad "one codex call (got $(calls))"
REPORT="$(ls "$REPO"/astra-docs/reviews/*.md)"; STATE="${REPORT%.md}.json"
id() { node -e 'const s=JSON.parse(require("fs").readFileSync(process.argv[1]));console.log(s.findings.filter(f=>f.quote.includes(process.argv[2])).pop().id)' "$STATE" "$1"; }
count() { node -e 'const s=JSON.parse(require("fs").readFileSync(process.argv[1]));console.log(s[process.argv[2]].length)' "$STATE" "$1"; }
[ "$(count findings)" = "3" ] && ok "three findings accepted" || bad "three findings accepted (got $(count findings))"
[ "$(count dropped)" = "3" ] && ok "three findings dropped: quote not on page, page not in review, no evidence" || bad "three dropped (got $(count dropped))"
grep -qF 'quoted passage is not on the page' "$REPORT" && ok "dropped findings are in the report" || bad "dropped findings are in the report"
expect 1 "second run without answers: exit 1" RV auto
[ "$(calls)" = "1" ] && ok "second run made no codex call" || bad "second run made no codex call (got $(calls))"
PUT=$(id PUT); SEC=$(id "30 seconds"); RETRY=$(id retried)
expect 2 "fixed while the passage is still on the page is refused" RV respond "$PUT" fixed --reason "changed to POST"; has review.log 'still on' "refusal names the passage"
sed -i '' 's#PUT /v1/orders/{id}/refund#POST /v1/orders/{id}/refund#' "$REPO/docs/explanation/refunds.md"
expect 0 "respond fixed is recorded once the page is corrected" RV respond "$PUT" fixed --reason "changed to POST"
expect 2 "reject without evidence is refused" RV respond "$SEC" rejected --reason "it is 30"
expect 2 "escalate before a second opinion is refused" RV respond "$SEC" escalated --reason "disagree"
expect 0 "reject with evidence is recorded" RV respond "$SEC" rejected --reason "30 is right" --evidence "deploy/x.yaml"
has review.log 'next: "review.mjs auto" sends 1 page(s) to Codex again (round 2 of 3, one Codex call)' "respond says the next step costs a Codex call"
expect 1 "gate without a call: answers wait for round 2" RV gate; has review.log 'review-pending' "gate asks for the next round"

cat > "$WORK/codex-out.json.3" <<'JSON'
{"summary":"clean","pages_reviewed":["docs/index.md"],"findings":[]}
JSON
cat > "$WORK/codex-out.json.2" <<'JSON'
{"summary":"fake round 2","pages_reviewed":["docs/explanation/refunds.md"],"findings":[
 {"page":"docs/explanation/refunds.md","quote":"gives every request 30 seconds","kind":"invented-number","severity":"blocker","problem":"Still 10 seconds in code.","evidence":"internal/server/server.go:15"}]}
JSON
expect 1 "round 2 raises the rejected blocker again: exit 1" RV auto
[ "$(calls)" = "2" ] && ok "round 2 was one codex call" || bad "round 2 was one codex call (got $(calls))"
has review.log 'needs a response' "the repeated finding is open"
SEC2=$(id "30 seconds")
expect 0 "second rejection is recorded" RV respond "$SEC2" rejected --reason "still 30" --evidence "deploy/x.yaml"
expect 1 "a blocker rejected twice does not pass" RV auto; has review.log "repeats $SEC" "says it repeats the first finding"
[ "$(calls)" = "2" ] && ok "a repeated blocker blocks without another call" || bad "a repeated blocker blocks without another call (got $(calls))"
expect 0 "escalation is recorded" RV respond "$SEC2" escalated --reason "writer and reviewer disagree on the timeout"
expect 1 "escalated but not on the open-points page: exit 1" RV auto; has review.log 'open-points page' "asks for the open-points entry"
printf '\n## Open points {#open-points}\n\n| # | Point | Proposal | Where |\n|---|---|---|---|\n| 1 | %s: request timeout, 30 or 10 seconds | Use the value in the code | [Refunds](explanation/refunds.md#request) |\n' "$SEC2" >> "$REPO/docs/index.md"
expect 0 "escalated and listed: gate passes" RV auto; has review.log 'escalated to a human decision' "pass names the escalation"
has review.log 'no response yet' "unanswered major finding is noted, not blocking"

[ "$(calls)" = "3" ] && ok "the same run reviewed index.md, changed since round 1: one more call" || bad "one call for the newly changed page (got $(calls))"
syncvi index.md explanation/refunds.md
expect 0 "a change to translations only: review passes" RV auto
[ "$(calls)" = "3" ] && ok "a change to translations only makes no codex call" || bad "translation-only change made a call (got $(calls))"
before=$(calls)
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" > "$WORK/check-review.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "doc-check with review: exit 0" || { bad "doc-check with review: exit 0 (got $code)"; tail -20 "$WORK/check-review.log"; }
has check-review.log 'doc-check: clean (review: passed' "final line reports the review"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-codex > "$WORK/check-nocodex.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "--no-codex: clean when every changed page was already reviewed" || bad "--no-codex clean (got $code)"
echo "A new sentence." >> "$REPO/docs/explanation/order-lifecycle.md"; syncvi explanation/order-lifecycle.md
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-codex > "$WORK/check-nocodex2.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "--no-codex: a page changed since its review fails the check" || bad "--no-codex pending (got $code)"
has check-nocodex2.log '[review-pending]' "--no-codex: reported as review-pending"
has check-nocodex2.log 'explanation/order-lifecycle.md' "--no-codex: names the page"
[ "$(calls)" = "$before" ] && ok "--no-codex made no codex call" || bad "--no-codex made a call (got $(calls))"
G checkout -q -- docs/explanation/order-lifecycle.md 2>/dev/null || sed -i '' '$d' "$REPO/docs/explanation/order-lifecycle.md"; syncvi explanation/order-lifecycle.md
has check-review.log 'already reviewed' "says the pages were already reviewed"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build > /dev/null 2>&1
[ "$(calls)" = "$before" ] && ok "two doc-check runs with nothing changed: no codex call" || bad "no call when nothing changed (got $(calls))"

expect 0 "a major finding can still be answered after the review closed" RV respond "$RETRY" rejected --reason "kept for now" --evidence "internal/orders/refund.go"
expect 2 "a blocker in a closed review cannot be re-answered" RV respond "$PUT" rejected --reason "x" --evidence "y"

echo "more" >> "$REPO/docs/explanation/order-lifecycle.md"
echo "this is not json" > "$WORK/codex-out.json.4"; cp "$WORK/codex-out.json.4" "$WORK/codex-out.json.5"
expect 2 "unparseable codex output, also when tried once more: exit 2" RV auto
echo '{"summary":"ok","pages_reviewed":[],"findings":[]}' > "$WORK/codex-out.json.6"
expect 0 "a failed call is not counted as a review: the next run calls again and passes" RV auto
[ "$(calls)" = "$((before + 3))" ] && ok "retry made a fresh call" || bad "retry made a fresh call (got $(calls))"
sed -i '' 's/gives every request 30 seconds/gives every request 99 seconds/' "$REPO/docs/explanation/refunds.md"
setcfg review '{"codex":"optional"}'
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-noreview.log" 2>&1
has check-noreview.log 'review: not run (--no-review)' "--no-review skips the call and says so"
[ "$(calls)" = "$((before + 3))" ] && ok "--no-review made no call" || bad "--no-review made no call (got $(calls))"

echo "7. review gate: rejection that stands, late blocker, required with --no-review"
setcfg review '{"codex":"required"}'
n=$(calls)
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-codex > "$WORK/check-stale.log" 2>&1
has check-stale.log '[translation-stale]' "an edited original makes its translation stale"
hasnt check-stale.log 'review: not run, the checks above have to pass first' "a stale translation does not hold back the review of the originals"
has check-stale.log '[review-pending]' "the review goes on (here without a call, so it is pending)"
[ "$(calls)" = "$n" ] && ok "no codex call with --no-codex" || bad "no codex call with --no-codex (got $(calls))"
syncvi explanation/refunds.md explanation/order-lifecycle.md
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-required-noreview.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "required with --no-review: exit 1" || bad "required with --no-review: exit 1 (got $code)"
has check-required-noreview.log '[review-required]' "required with --no-review: reported"
n=$(calls)
cat > "$WORK/codex-out.json.$((n + 1))" <<'JSON'
{"summary":"r1","pages_reviewed":[],"findings":[
 {"page":"docs/explanation/refunds.md","quote":"The amount cannot be more","kind":"contradicts-code","severity":"blocker","problem":"Claims the code allows more.","evidence":"internal/orders/refund.go:55"}]}
JSON
cat > "$WORK/codex-out.json.$((n + 2))" <<'JSON'
{"summary":"r2","pages_reviewed":[],"findings":[
 {"page":"docs/explanation/refunds.md","quote":"A refund is accepted only for a paid order","kind":"not-in-code","severity":"blocker","problem":"New in round 2.","evidence":"internal/orders/refund.go:49"}]}
JSON
expect 1 "new review: blocker in round 1" RV auto
STATE="$(ls -t "$REPO"/astra-docs/reviews/*.json | head -1)"
A=$(id "cannot be more")
expect 0 "rejected with evidence" RV respond "$A" rejected --reason "the code refuses a larger amount" --evidence "internal/orders/refund.go:55"
expect 1 "round 2: the rejection stands, but a new blocker appears" RV auto
has review.log 'needs a response' "the new blocker is open"
hasnt review.log "$A" "the rejected blocker was not raised again, so it no longer blocks"
B=$(id "accepted only for a paid order")
expect 0 "second blocker rejected" RV respond "$B" rejected --reason "it is in the code" --evidence "internal/orders/refund.go:49"
cat > "$WORK/codex-out.json.$((n + 3))" <<'JSON'
{"summary":"r3","pages_reviewed":[],"findings":[
 {"page":"docs/explanation/refunds.md","quote":"It is refused once the refund window has passed","kind":"not-in-code","severity":"blocker","problem":"New in round 3.","evidence":"internal/orders/refund.go:52"}]}
JSON
expect 1 "round 3 (the default limit): a new blocker appears" RV auto
[ "$(calls)" = "$((n + 3))" ] && ok "three rounds, three calls" || bad "three rounds, three calls (got $(calls), wanted $((n + 3)))"
C=$(id "refused once the refund window")
expect 0 "last-round blocker rejected" RV respond "$C" rejected --reason "it is in the code" --evidence "internal/orders/refund.go:52"
expect 1 "a blocker first raised in the last round cannot be closed by rejection" RV auto; has review.log 'rejected in the last round' "says why"
[ "$(calls)" = "$((n + 3))" ] && ok "round limit holds: no fourth call" || bad "round limit holds (got $(calls), wanted $((n + 3)))"
sed -i '' 's/It is refused once the refund window has passed/A refund after the window has passed is refused/' "$REPO/docs/explanation/refunds.md"
expect 0 "last-round blocker fixed" RV respond "$C" fixed --reason "reworded"
has review.log 'run "review.mjs gate" to close the review (no Codex call)' "respond points to gate when nothing blocks and no call is needed"
has review.log 'i18n.mjs stamp' "respond fixed reminds to update and stamp the translation"
expect 0 "gate passes on the fix alone" RV auto
has review.log 'doc-review: passed' "reports passed"
[ "$(calls)" = "$((n + 3))" ] && ok "closing made no extra call" || bad "closing made no extra call (got $(calls))"
node -e 'const c=require("fs").readFileSync(process.argv[1],"utf8");process.exit(JSON.parse(c).maxRounds===3?0:1)' "$STATE" && ok "the record carries maxRounds 3 from the defaults" || bad "the record carries maxRounds 3"

echo "8. bilingual: hash scope, vi as the original, legacy config name, base URL"
I18N() { node "$PLUGIN/scripts/i18n.mjs" "$@" --repo "$REPO"; }
syncvi explanation/refunds.md
expect 0 "bilingual check is clean" I18N status
sed -i '' -e 's/^updated: .*/updated: 2027-01-01/' -e 's/^status: .*/status: approved/' -e 's/^owner: .*/owner: someone else/' "$REPO/docs/reference/config.md"
expect 0 "changing updated, status or owner of the original does not make the translation stale" I18N status
sed -i '' 's/^title: Configuration$/title: Configuration and secrets/' "$REPO/docs/reference/config.md"
expect 1 "changing the original's title does" I18N status; has review.log "[translation-stale] $VI/reference/config.md" "title change: names the stale translation"
sed -i '' 's/^title: Configuration and secrets$/title: Configuration/' "$REPO/docs/reference/config.md"
expect 0 "title restored: clean" I18N status
echo "One more sentence." >> "$REPO/docs/reference/config.md"
expect 1 "changing the original's body does" I18N status; has review.log "[translation-stale] $VI/reference/config.md" "names the stale translation"
expect 0 "stamp records the new hash" I18N stamp reference/config.md
expect 0 "clean again after stamping" I18N status
printf '\nThe retry count is 3 (to confirm).\n' >> "$REPO/docs/reference/config.md"
printf '\nSố lần thử lại là 3 (to confirm).\n' >> "$REPO/$VI/reference/config.md"; I18N stamp reference/config.md > /dev/null
expect 1 "open-point marker: the Vietnamese page must use (cần chốt), not the English words" I18N status
has review.log "[translation-markers] $VI/reference/config.md" "reported as translation-markers"
has review.log 'the English page has 1 open-point markers and the Vietnamese page has 0' "the message gives both counts"
sed -i '' 's/Số lần thử lại là 3 (to confirm)\./Số lần thử lại là 3 (cần chốt)./' "$REPO/$VI/reference/config.md"
expect 0 "open-point marker: one (to confirm) and one (cần chốt) match" I18N status
mv "$REPO/$VI/reference/data.md" "$WORK/data.vi.md"
expect 1 "a removed translation is reported" I18N status; has review.log '[translation-missing]' "as translation-missing"
mv "$WORK/data.vi.md" "$REPO/$VI/reference/data.md"

# Transition mode: a repo still being translated. errors.md is linked from two Vietnamese pages.
setcfg i18n '{"source":"en","missing":"warn"}'
setcfg review '{"codex":"required"}'
mv "$REPO/$VI/reference/errors.md" "$WORK/errors.vi.md"
G add -A; G commit -qm "before transition test"
echo "One more line." >> "$REPO/docs/reference/changelog.md"; syncvi reference/changelog.md
n=$(calls); echo '{"summary":"ok","pages_reviewed":[],"findings":[]}' > "$WORK/codex-out.json.$((n + 1))"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" > "$WORK/check-warn.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "i18n.missing warn: a missing translation does not fail doc-check" || { bad "i18n.missing warn: exit 0 (got $code)"; grep -n "^\s*\[" "$WORK/check-warn.log" | head; }
has check-warn.log "warning: [translation-missing] $VI/reference/errors.md" "warn: the missing page is listed"
has check-warn.log '; translations: 9/10 pages)' "warn: the last line gives translated/total"
[ "$(calls)" = "$((n + 1))" ] && ok "warn: the Codex review still runs" || bad "warn: the Codex review still runs (calls $(calls), wanted $((n + 1)))"
has repo/astra-docs/build/vi/getting-started/run-locally/index.html 'href=/vi/reference/errors/#ERR-2' "warn: a translated page's link to an untranslated page goes to that page under /vi/"
printf -- '---\ntitle: New page\nstatus: draft\nupdated: 2026-11-14\nowner: platform team\n---\n\nWritten today.\n' > "$REPO/docs/reference/new-page.md"
expect 1 "warn: a new page without a translation is an error" I18N status
has review.log "[translation-missing] $VI/reference/new-page.md" "warn: the new page is reported as a problem"
has review.log 'It is new or changed' "warn: the message says why it cannot wait"
has review.log "warning: [translation-missing] $VI/reference/errors.md" "warn: the untouched older page is still only a warning"
rm "$REPO/docs/reference/new-page.md"
echo "A sentence added today." >> "$REPO/docs/reference/errors.md"
expect 1 "warn: an older untranslated page that was just edited is an error" I18N status; has review.log "[translation-missing] $VI/reference/errors.md" "warn: reported as a problem once edited"
G checkout -q -- docs/reference/errors.md
echo "Another line." >> "$REPO/docs/reference/api.md"
expect 1 "warn: editing a translated original without updating the translation is stale, as before" I18N status; has review.log "[translation-stale] $VI/reference/api.md" "warn: translation-stale"
G checkout -q -- docs/reference/api.md
expect 0 "warn: back to warnings only" I18N status
# i18n.base: a page stays new after it is committed, when the base is the main branch.
G branch docs-base
printf -- '---\ntitle: Committed page\nstatus: draft\nupdated: 2026-11-14\nowner: platform team\n---\n\nCommitted without a translation.\n' > "$REPO/docs/reference/committed-page.md"
G add -A; G commit -qm "new page, no translation"
expect 0 "i18n.base HEAD (default): a committed untranslated page is old, so only a warning" I18N status
setcfg i18n '{"source":"en","missing":"warn","base":"docs-base"}'
expect 1 "i18n.base on the main branch: the page is still new after the commit" I18N status
has review.log "[translation-missing] $VI/reference/committed-page.md" "i18n.base: reported as a problem"
n=$(calls); expect 0 "review.base stays HEAD: nothing changed since the commit" RV auto
[ "$(calls)" = "$n" ] && ok "review sends nothing for pages changed only against i18n.base" || bad "review made a call (got $(calls), wanted $n)"
setcfg i18n '{"source":"en","missing":"warn","base":"no-such-branch"}'
expect 0 "i18n.base that does not exist: the check still runs" I18N status
has review.log 'i18n.base "no-such-branch" does not exist in this repository; comparing with HEAD instead' "says it fell back to HEAD"
G rm -q docs/reference/committed-page.md; G commit -qm "remove test page"
setcfg i18n '{"source":"en","missing":"warn"}'
sed -i '' 's/^## Biến {#variables}$/## Biến/' "$REPO/$VI/reference/config.md"
expect 1 "warn: other rules still fail for pages that have a translation" I18N status; has review.log '[translation-anchor]' "warn: translation-anchor is still an error"
sed -i '' 's/^## Biến$/## Biến {#variables}/' "$REPO/$VI/reference/config.md"
setcfg i18n '{"source":"en","missing":"error"}'
expect 1 "i18n.missing error: the same missing page fails" I18N status; has review.log "[translation-missing] $VI/reference/errors.md" "error mode: reported as a problem"
mv "$WORK/errors.vi.md" "$REPO/$VI/reference/errors.md"
expect 0 "translation back: clean" I18N status
setcfg i18n '{"source":"en","missing":"warn"}'
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-warn-full.log" 2>&1
has check-warn-full.log '; translations: 10/10 pages)' "warn: the count is shown even when nothing is missing, as the cue to switch to error"
setcfg i18n '{"source":"en","missing":"error"}'

setcfg i18n '{"source":"vi"}'
expect 1 "vi as the original: English pages are now the translations and carry no hash" I18N status
has review.log '[translation-stale] docs/reference/api.md' "problems are reported on the English files"
expect 0 "stamp writes the hash of the Vietnamese original into the English pages" I18N stamp --all
expect 0 "vi as the original: clean" I18N status
grep -q '^source_sha256:' "$REPO/docs/reference/api.md" && ok "English page carries source_sha256" || bad "English page carries source_sha256"
# A mistake seen on a real site: the English translation of a Vietnamese original loses its pin,
# so its id is made from the English words and #orders no longer exists on the English page.
sed -i '' 's/^## Orders {#orders}$/## Order routes/' "$REPO/docs/reference/api.md"
expect 1 "vi as the original: an unpinned English heading is reported" I18N status
has review.log '[translation-anchor] docs/reference/api.md' "reported on the English file"
has review.log 'gets the id "order-routes", the original is "orders"' "names the id made from the English words and the id it should have"
sed -i '' 's/^## Order routes$/## Orders {#orders}/' "$REPO/docs/reference/api.md"
expect 0 "pinned again: clean" I18N status
G add -A; G commit -qm "vi original"
setcfg i18n '{"source":"vi","missing":"warn"}'
mv "$REPO/docs/reference/errors.md" "$WORK/errors.en.md"
expect 0 "vi as the original, warn: a missing English page is a warning" I18N status
has review.log 'not published in either language' "the warning says the page is not published until the English file exists"
has review.log "Links to it are broken: $VI/getting-started/run-locally.md:" "the warning lists the links that point at the unpublished page"
has review.log "docs/index.md:" "links in the English pages are listed too"
mv "$WORK/errors.en.md" "$REPO/docs/reference/errors.md"
setcfg i18n '{"source":"vi"}'
echo "Thêm một câu." >> "$REPO/$VI/explanation/order-lifecycle.md"
n=$(calls); echo '{"summary":"ok","pages_reviewed":[],"findings":[]}' > "$WORK/codex-out.json.$((n + 1))"
setcfg review '{"codex":"required"}'
expect 0 "vi as the original: review runs" RV auto
grep -qF -- "- $VI/explanation/order-lifecycle.md" "$FAKE_CODEX_CALLS.prompt" && ok "Codex is sent the Vietnamese original" || bad "Codex is sent the Vietnamese original"
grep -qF -- "- docs/" "$FAKE_CODEX_CALLS.prompt" && bad "Codex is not sent the English translation" || ok "Codex is not sent the English translation"
setcfg i18n '{"source":"en"}'

mv "$REPO/astra-docs.config.json" "$REPO/docs-site.config.json"
expect 0 "the old config file name is still read" I18N stamp --all
node "$PLUGIN/scripts/init.mjs" --repo "$REPO" --no-install > "$WORK/init-legacy.log" 2>&1
has init-legacy.log 'git mv docs-site.config.json astra-docs.config.json' "init suggests renaming the old config file"
[ -f "$REPO/astra-docs.config.json" ] && bad "init does not create a second config file" || ok "init does not create a second config file"
mv "$REPO/docs-site.config.json" "$REPO/astra-docs.config.json"

printf -- '---\ntitle: Draft note\ndraft: true\nstatus: draft\nupdated: 2026-11-14\nowner: platform team\n---\n\nNot ready.\n' > "$REPO/docs/reference/draft-note.md"
syncvi reference/draft-note.md
setcfg baseUrl '"/docs/"'
setcfg review '{"codex":"off","claude":"off"}'
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" > "$WORK/check-baseurl.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "base URL /docs/: doc-check clean in both languages" || { bad "base URL /docs/: doc-check clean (got $code)"; tail -15 "$WORK/check-baseurl.log"; }
has check-baseurl.log '== llms: ok' "a page with draft: true is not expected in the llms files"
[ -f "$REPO/astra-docs/build/vi/md/reference/api.md" ] && ok "base URL /docs/: Vietnamese md export in place" || bad "base URL /docs/: Vietnamese md export in place"
has repo/astra-docs/build/vi/md/index.md '](http://localhost/docs/vi/reference/api/)' "base URL /docs/: exported links are absolute and stay in Vietnamese"

echo "9. design profile"
D="$WORK/design"; rm -rf "$D"; cp -R "$ROOT/tests/fixture-design" "$D"; rm -rf "$D/fixed"
node "$PLUGIN/scripts/design.mjs" --repo "$D" > "$WORK/design.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "design rules fail the broken design pages" || bad "design rules fail the broken design pages (exit $code)"
has design.log '[design-requirement-unknown] docs/design/screens/plants.md:9  REQ-9 is not in the requirement documents (product/prd.md)' "a requirement id missing from the PRD is reported with its line"
has design.log '[design-image-undated] docs/design/screens/plants.md:11  image img/plants.png has no date' "an undated screenshot is reported"
has design.log '[design-screen-duplicate] docs/design/screens/plants.md:1  screen S-2 is also claimed by docs/design/screens/plants-copy.md' "two pages for one screen code are reported"
has design.log '[design-screen-requirement] docs/design/screens/plants-copy.md:1  screen S-2 cites no requirement id' "a screen page without requirements is reported"
has design.log 'no design page has a {#may-change} section' "a set without the may-change section is reported"
has design.log 'no design page has a {#names} section' "a set without the names table is reported"
hasnt design.log 'docs/index.md' "pages of another profile are left to their own rules"
hasnt design.log 'sign-in.md' "a correct screen page has no problem"
cp -R "$ROOT/tests/fixture-design/fixed/." "$D/"
node "$PLUGIN/scripts/design.mjs" --repo "$D" > "$WORK/design-fixed.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "design rules pass the fixed pages (a requirement id in a code span counts)" || { bad "design rules pass the fixed pages (exit $code)"; cat "$WORK/design-fixed.log"; }
# A team that numbers requirements FR-x sets its own pattern.
node -e 'const fs=require("fs"),f=process.argv[1],c=JSON.parse(fs.readFileSync(f));c.profiles[1].requirementPattern="\\bFR-\\d+\\b";fs.writeFileSync(f,JSON.stringify(c))' "$D/astra-docs.config.json"
printf -- '- FR-7: legacy numbering.\n' >> "$D/product/prd.md"; printf -- '\nAlso FR-7 and FR-8.\n' >> "$D/docs/design/screens/sign-in.md"
node "$PLUGIN/scripts/design.mjs" --repo "$D" > "$WORK/design-fr.log" 2>&1
has design-fr.log 'FR-8 is not in the requirement documents' "requirementPattern replaces the default REQ-x ids"
hasnt design-fr.log 'FR-7 is not' "an FR id that is in the documents passes under the custom pattern"
# The prototype may be a Figma file: a URL, not a path.
node -e 'const fs=require("fs"),f=process.argv[1],c=JSON.parse(fs.readFileSync(f));c.profiles[1].prototype=["https://www.figma.com/design/abc/app"];fs.writeFileSync(f,JSON.stringify(c))' "$D/astra-docs.config.json"
node "$PLUGIN/scripts/profiles.mjs" resolve --repo "$D" > "$WORK/design-figma.log" 2>&1 && ok "a Figma URL is a valid prototype source" || { bad "a Figma URL is a valid prototype source"; cat "$WORK/design-figma.log"; }
node -e 'const fs=require("fs"),f=process.argv[1],c=JSON.parse(fs.readFileSync(f));c.profiles[1].requirements=["https://example.atlassian.net/wiki/spaces/APP/pages/1"];fs.writeFileSync(f,JSON.stringify(c))' "$D/astra-docs.config.json"
node "$PLUGIN/scripts/profiles.mjs" resolve --repo "$D" > "$WORK/design-requrl.log" 2>&1
has design-requrl.log 'requirements must be files in the repo' "a requirement document given as a URL is refused with the reason"
node -e 'const fs=require("fs"),f=process.argv[1],c=JSON.parse(fs.readFileSync(f));delete c.profiles[1].requirements;fs.writeFileSync(f,JSON.stringify(c))' "$D/astra-docs.config.json"
node "$PLUGIN/scripts/profiles.mjs" resolve --repo "$D" > "$WORK/design-noreq.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "a design profile without requirement documents is a config problem" || bad "a design profile without requirements (exit $code)"
has design-noreq.log 'profile "design" needs "requirements": a list of paths from the repo root' "the problem names the missing setting"
node -e 'const fs=require("fs"),f=process.argv[1],c=JSON.parse(fs.readFileSync(f));c.profiles[1].requirements=["product/gone.md"];fs.writeFileSync(f,JSON.stringify(c))' "$D/astra-docs.config.json"
node "$PLUGIN/scripts/profiles.mjs" resolve --repo "$D" > "$WORK/design-gone.log" 2>&1
has design-gone.log 'profile "design": requirements path "product/gone.md" does not exist' "a requirement path that does not exist is reported"
node "$PLUGIN/scripts/init.mjs" --repo "$WORK/adopt-nope" --profiles backend,design --no-install > "$WORK/init-design.log" 2>&1
node -e 'const c=JSON.parse(require("fs").readFileSync(process.argv[1]));const d=c.profiles.find(e=>e.name==="design");process.exit(d&&d.pages&&d.pages[0]==="design/**"&&Array.isArray(d.requirements)?0:1)' "$WORK/adopt-nope/astra-docs.config.json" \
  && ok "init writes the design entry with its pages and settings to fill" || bad "init writes the design entry with its pages and settings to fill"
has init-design.log 'profile "design" needs "requirements"' "init says which setting to fill"
# The review prompt names each page's sources of truth: code for backend pages, the documents for design pages.
mkdir -p "$REPO/docs/design" "$REPO/product"; cp "$ROOT/tests/fixture-design/product/prd.md" "$REPO/product/prd.md"
cp "$ROOT/tests/fixture-design/fixed/docs/design/how-to-read.md" "$REPO/docs/design/how-to-read.md"
cp "$WORK/config.saved" "$WORK/config.before-design"; cp "$REPO/astra-docs.config.json" "$WORK/config.before-design"
setcfg profiles '["backend",{"name":"design","pages":["design/**"],"requirements":["product/prd.md"]}]'
echo "Another sentence." >> "$REPO/docs/reference/config.md"
n=$(calls); echo '{"summary":"ok","pages_reviewed":[],"findings":[]}' > "$WORK/codex-out.json.$((n + 1))"
setcfg review '{"codex":"required"}'
expect 0 "review with a design page runs" RV auto
grep -A1 -F -- "- docs/design/how-to-read.md" "$FAKE_CODEX_CALLS.prompt" | grep -qF "check against: product/prd.md (requirements)" && ok "Codex checks a design page against the requirement documents" || { bad "Codex checks a design page against the requirement documents"; grep -- '^- ' "$FAKE_CODEX_CALLS.prompt"; }
grep -A1 -F -- "- docs/reference/config.md" "$FAKE_CODEX_CALLS.prompt" | grep -qF "check against: the code in this repository" && ok "Codex checks a backend page against the code" || bad "Codex checks a backend page against the code"
# A finding whose page carries the sources line copied from the prompt still counts.
echo "Yet another sentence." >> "$REPO/docs/reference/config.md"
n=$(calls); cat > "$WORK/codex-out.json.$((n + 1))" <<'JSON'
{"summary":"one","pages_reviewed":["docs/reference/config.md"],"findings":[
 {"page":"docs/reference/config.md  (check against: the code in this repository)","quote":"Yet another sentence.","kind":"not-in-code","severity":"blocker","problem":"Not in the code.","evidence":"searched internal/"}]}
JSON
expect 1 "a finding with the sources suffix copied into its page still blocks the gate" RV auto
cp "$ROOT/tests/fixture-design/docs/design/screens/plants-copy.md" "$REPO/docs/design/plants-copy.md"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-design.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "doc-check fails on a broken design page" || bad "doc-check fails on a broken design page (exit $code)"
has check-design.log '[design-screen-requirement] docs/design/plants-copy.md:1' "doc-check runs the design rules"
has check-design.log '== design: ' "doc-check gives the design rules a section of their own"
# End to end: design pages with images, translations and a "Try it" link build and check clean.
rm -f "$REPO/docs/design/plants-copy.md"; mkdir -p "$REPO/docs/design/screens/img" "$REPO/prototype"
cp "$ROOT/tests/fixture-design/prototype/app.html" "$REPO/prototype/app.html"
cp "$ROOT/tests/fixture-design/docs/design/screens/sign-in.md" "$ROOT/tests/fixture-design/fixed/docs/design/screens/plants.md" "$ROOT/tests/fixture-design/fixed/docs/design/screens/plants-copy.md" "$REPO/docs/design/screens/"
for i in sign-in plants; do printf '\x89PNG\r\n\x1a\n\0\0\0\rIHDR\0\0\0\1\0\0\0\1\x08\x06\0\0\0\x1f\x15\xc4\x89\0\0\0\rIDATx\x9cc\xf8\x0f\0\0\x01\x01\0\x05\x18\xd8N\0\0\0\0IEND\xaeB`\x82' > "$REPO/docs/design/screens/img/$i.png"; done
setcfg profiles '["backend",{"name":"design","pages":["design/**"],"requirements":["product/prd.md"],"prototype":["prototype/app.html"]}]'
setcfg review '{"codex":"off","claude":"off"}'
mkdir -p "$REPO/$VI/design/screens"; mkdir -p "$REPO/docs/project"
printf -- '---\ntitle: Decisions\nstatus: draft\nupdated: 2026-11-15\nowner: team\n---\n\n## Mobile PRD, 7. To confirm {#prd-mobile-app-7-to-confirm}\n\n| # | Point |\n|---|---|\n| 17 | Upload limit |\n| 18 | Retries |\n' > "$REPO/docs/project/decisions.md"
printf -- '---\ntitle: Uses\nstatus: draft\nupdated: 2026-11-15\nowner: team\n---\n\nSee [point 17](decisions.md#prd-mobile-app-7-to-confirm-17).\n' > "$REPO/docs/project/uses.md"
mkdir -p "$REPO/$VI/project"; syncvi project/decisions.md project/uses.md
syncvi design/how-to-read.md design/screens/sign-in.md design/screens/plants.md design/screens/plants-copy.md
sed -i '' '/^Another sentence\.$/d; /^Yet another sentence\.$/d' "$REPO/docs/reference/config.md"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" > "$WORK/check-design-e2e.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "design pages build and check clean in both languages" || { bad "design pages build and check clean (exit $code)"; grep '^  \[' "$WORK/check-design-e2e.log" | head; }
ls "$REPO/astra-docs/build/vi/design/screens/sign-in/index.html" > /dev/null 2>&1 && ok "the Vietnamese design page is built" || bad "the Vietnamese design page is built"
has repo/astra-docs/build/design/screens/sign-in/index.html 'href=https://proto.example.com/app.html#sign-in' "a Try it link to the served prototype is kept as it is"
has repo/astra-docs/build/project/decisions/index.html 'id=prd-mobile-app-7-to-confirm-17' "a row of a numbered table gets <heading id>-<n>"
has repo/astra-docs/build/vi/project/decisions/index.html 'id=prd-mobile-app-7-to-confirm-17' "the translated row gets the same id"
node --input-type=module -e "
import r from '$REPO/astra-docs/src/rehype-row-ids.mjs';
const td=(t)=>({type:'element',tagName:'td',properties:{},children:[{type:'text',value:t}]});
const tree={type:'root',children:[{type:'element',tagName:'h2',properties:{id:'prd-mobile-app-7-iem-can-chot'},children:[]},
 {type:'element',tagName:'table',properties:{},children:[{type:'element',tagName:'tr',properties:{},children:[{type:'element',tagName:'th',properties:{},children:[{type:'text',value:'#'}]}]},{type:'element',tagName:'tr',properties:{},children:[td('17')]}]}]};
r({pattern:'^ERR-\\\\d+\$',numbered:{heading:'^(.*?)-\\\\d+-',format:'{base}-chot-{n}'}})(tree);
console.log(tree.children[1].children[1].properties.id)" > "$WORK/rows-custom.log" 2>&1
has rows-custom.log 'prd-mobile-app-chot-17' "numberedRowIds can derive the id from part of the heading id"
rm -rf "$REPO/docs/project" "$REPO/$VI/project"
rm -rf "$REPO/$VI/design" "$REPO/prototype"
cp "$WORK/config.before-design" "$REPO/astra-docs.config.json"; rm -rf "$REPO/docs/design" "$REPO/product"

echo "10. mobile-dev profile"
M="$WORK/mobile"; rm -rf "$M"; cp -R "$ROOT/tests/fixture-mobile" "$M"; rm -rf "$M/fixed"
node "$PLUGIN/scripts/profiles.mjs" validate > /dev/null && grep -qx 'mobile-dev' <(node "$PLUGIN/scripts/profiles.mjs" list) && ok "the mobile-dev profile ships and validates" || bad "the mobile-dev profile ships and validates"
node "$PLUGIN/scripts/mobile.mjs" --repo "$M" > "$WORK/mobile.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "mobile rules fail the broken dev specs" || bad "mobile rules fail the broken dev specs (exit $code)"
has mobile.log '[mobile-dev-requirement-unknown] docs/mobile/specs/add-plant-ios.md:10  REQ-5 is not in the requirement documents' "an unknown requirement id on a dev spec is reported"
has mobile.log '[mobile-spec-platform] docs/mobile/specs/sign-in.md:1  platform "web"' "a dev spec with an unknown platform is reported"
has mobile.log '[mobile-spec-requirement] docs/mobile/specs/sign-in.md:1' "a dev spec that cites no requirement is reported"
has mobile.log '[mobile-spec-duplicate] docs/mobile/specs/add-plant-ios.md:1  spec add-plant for ios is also written in docs/mobile/specs/add-plant-ios-copy.md' "two specs for one feature and platform are reported"
hasnt mobile.log 'docs/index.md' "backend pages are left alone"
cp -R "$ROOT/tests/fixture-mobile/fixed/." "$M/"
node "$PLUGIN/scripts/mobile.mjs" --repo "$M" > "$WORK/mobile-fixed.log" 2>&1 && ok "mobile rules pass the fixed specs (one spec per platform)" || { bad "mobile rules pass the fixed specs"; cat "$WORK/mobile-fixed.log"; }
node -e 'const fs=require("fs"),f=process.argv[1],c=JSON.parse(fs.readFileSync(f));delete c.profiles[1].requirements;fs.writeFileSync(f,JSON.stringify(c))' "$M/astra-docs.config.json"
printf -- '---\ntitle: Notes\nspec: notes\nplatform: ios\nstatus: draft\nupdated: 2026-11-15\nowner: app team\n---\n\nNo requirement here.\n' > "$M/docs/mobile/specs/notes.md"
node "$PLUGIN/scripts/mobile.mjs" --repo "$M" > "$WORK/mobile-noreq.log" 2>&1 && ok "without requirement documents, a spec need not cite one" || { bad "without requirement documents, a spec need not cite one"; cat "$WORK/mobile-noreq.log"; }
node "$PLUGIN/scripts/profiles.mjs" resolve --repo "$M" > /dev/null 2>&1 && ok "mobile-dev needs no setting to start" || bad "mobile-dev needs no setting to start"
node -e 'const s=require(process.argv[1]);' 2>/dev/null
node --input-type=module -e "import {reviewSources} from '$PLUGIN/scripts/profiles.mjs'; const c={repoRoot:'.',profiles:[{name:'mobile-dev',requirements:['product/prd.md']}]}; console.log(reviewSources(c,'mobile-dev'))" > "$WORK/mobile-sources.log" 2>&1
has mobile-sources.log 'the code in this repository, product/prd.md (requirements)' "the review checks dev specs against the code and the requirements"

cp "$REPO/astra-docs.config.json" "$WORK/config.before-mobile"; mkdir -p "$REPO/docs/mobile"
cp "$ROOT/tests/fixture-mobile/docs/mobile/specs/sign-in.md" "$REPO/docs/mobile/sign-in.md"
setcfg profiles '["backend",{"name":"mobile-dev","pages":["mobile/**"]}]'
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-mobile.log" 2>&1
has check-mobile.log '[mobile-spec-platform] docs/mobile/sign-in.md:1' "doc-check runs the mobile-dev rules"
has check-mobile.log '== mobile-dev: 1 problem(s) (1 page(s), 1 spec(s))' "doc-check gives the mobile-dev rules a section of their own"
cp "$WORK/config.before-mobile" "$REPO/astra-docs.config.json"; rm -rf "$REPO/docs/mobile"

echo "11. product profile"
P_="$WORK/product"; rm -rf "$P_"; cp -R "$ROOT/tests/fixture-product" "$P_"; rm -rf "$P_/fixed"
grep -qx 'product' <(node "$PLUGIN/scripts/profiles.mjs" list) && node "$PLUGIN/scripts/profiles.mjs" validate > /dev/null && ok "the product profile ships and validates" || bad "the product profile ships and validates"
node "$PLUGIN/scripts/product.mjs" --repo "$P_" > "$WORK/product.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "product rules fail the broken requirement pages" || bad "product rules fail the broken requirement pages (exit $code)"
has product.log '[product-requirement-unknown] docs/product/requirements/plants.md:11  REQ-9 is not in the requirement documents (product/prd.md)' "a requirement id missing from the PRD is reported"
has product.log '[product-requirement-duplicate] docs/product/requirements/reminders.md:8  REQ-2 is also defined in docs/product/requirements/plants.md:10' "a requirement defined on two pages is reported"
hasnt product.log 'REQ-3' "a requirement defined once and cited elsewhere is fine"
cp -R "$ROOT/tests/fixture-product/fixed/." "$P_/"
node "$PLUGIN/scripts/product.mjs" --repo "$P_" > "$WORK/product-fixed.log" 2>&1 && ok "product rules pass the fixed pages (a citation is not a definition)" || { bad "product rules pass the fixed pages"; cat "$WORK/product-fixed.log"; }
node -e 'const fs=require("fs"),f=process.argv[1],c=JSON.parse(fs.readFileSync(f));delete c.profiles[0].requirements;fs.writeFileSync(f,JSON.stringify(c))' "$P_/astra-docs.config.json"
node "$PLUGIN/scripts/profiles.mjs" resolve --repo "$P_" > "$WORK/product-noreq.log" 2>&1
has product-noreq.log 'profile "product" needs "requirements"' "the product profile needs requirement documents"
node --input-type=module -e "import {reviewSources} from '$PLUGIN/scripts/profiles.mjs'; console.log(reviewSources({profiles:[{name:'product',requirements:['product/prd.md'],decisions:['product/decisions.md']}]},'product'))" > "$WORK/product-sources.log" 2>&1
has product-sources.log 'product/prd.md (requirements), product/decisions.md (decisions)' "the review checks product pages against the requirements and the decisions, not the code"
hasnt product-sources.log 'the code' "product pages are not checked against code"
cp "$REPO/astra-docs.config.json" "$WORK/config.before-product"; mkdir -p "$REPO/docs/product" "$REPO/product"
cp "$ROOT/tests/fixture-product/product/prd.md" "$REPO/product/prd.md"; cp "$ROOT/tests/fixture-product/docs/product/requirements/plants.md" "$REPO/docs/product/plants.md"
setcfg profiles '["backend",{"name":"product","pages":["product/**"],"requirements":["product/prd.md"]}]'
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-product.log" 2>&1
has check-product.log '[product-requirement-unknown] docs/product/plants.md:11' "doc-check runs the product rules"
has check-product.log '== product: 1 problem(s) (1 page(s), 2 requirement(s) defined)' "doc-check gives the product rules a section of their own"
cp "$ROOT/tests/fixture-product/fixed/docs/product/requirements/plants.md" "$REPO/docs/product/plants.md"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-product-ok.log" 2>&1
has check-product-ok.log '== product: ok (1 page(s), 1 requirement(s) defined)' "a clean product profile still says it ran"
cp "$WORK/config.before-product" "$REPO/astra-docs.config.json"; rm -rf "$REPO/docs/product" "$REPO/product"

echo "12. review: escalating a contradiction, answers after the close"
rm -rf "$REPO/astra-docs/reviews"; G add -A; G commit -qm "before review 12"
printf '\nRefunds close after 72 hours.\n\nThe worker retries twice.\n' >> "$REPO/docs/reference/config.md"
n=$(calls); cat > "$WORK/codex-out.json.$((n + 1))" <<'JSON'
{"summary":"two","pages_reviewed":["docs/reference/config.md"],"findings":[
 {"page":"docs/reference/config.md","quote":"Refunds close after 72 hours.","kind":"cross-page-contradiction","severity":"blocker","problem":"The errors page says 48 hours.","evidence":"docs/reference/errors.md"},
 {"page":"docs/reference/config.md","quote":"The worker retries twice.","kind":"not-in-code","severity":"major","problem":"No retry in the worker.","evidence":"internal/"}]}
JSON
setcfg review '{"codex":"required"}'
expect 1 "review 12: a contradiction between pages blocks the gate" RV auto
S12="$(ls -t "$REPO"/astra-docs/reviews/*.json | head -1)"; R12="${S12%.json}.md"
fid() { node -e 'const s=JSON.parse(require("fs").readFileSync(process.argv[1]));console.log(s.findings.find(f=>f.quote.includes(process.argv[2])).id)' "$S12" "$1"; }
C=$(fid "72 hours"); MJ=$(fid "retries twice")
expect 2 "escalating before the id is on a page is refused" RV respond "$C" escalated --reason "the PM decides between 72 and 48 hours"
has review.log "add a row that contains $C to the open-points page first" "the refusal says where the id must go"
printf '\n| # | Point |\n|---|---|\n| 1 | %s: refund window, 72 or 48 hours |\n' "$C" >> "$REPO/docs/reference/errors.md"
expect 0 "a contradiction between pages can be escalated at once, without a second Codex call" RV respond "$C" escalated --reason "the PM decides between 72 and 48 hours"
expect 0 "the gate passes with the contradiction escalated" RV gate
has review.log '1 major or minor finding(s) without a response' "the pass says a major finding is still unanswered"
sed -i '' '/^The worker retries twice\.$/d' "$REPO/docs/reference/config.md"
expect 0 "a major finding can be answered after the review closed" RV respond "$MJ" fixed --reason "removed the retry sentence"
has review.log "$MJ recorded as fixed in" "the answer says where it was recorded"
has review.log 'the review closed earlier; its result stays' "the answer says the closed result does not change"
grep -A12 -F "### $MJ" "$R12" | grep -q "^Response: fixed" && ok "the report shows the late answer" || bad "the report shows the late answer"
setcfg review '{"codex":"off","claude":"off"}'

echo "13. llms counts, sidebar keys, build causes, folder links"
setcfg review '{"codex":"off","claude":"off"}'; G checkout -q HEAD -- docs/reference/config.md docs/reference/errors.md
mkdir -p "$REPO/docs/services/a/tests" "$REPO/docs/services/b/tests" "$REPO/$VI/services/a/tests" "$REPO/$VI/services/b/tests"
printf -- '---\ntitle: Finding - [WITHDRAWN] old idea\nstatus: draft\nupdated: 2026-11-15\nowner: team\n---\n\nSource: `docs/x.md`.\n' > "$REPO/docs/services/a/tests/finding.md"
printf -- '---\ntitle: B tests\nstatus: draft\nupdated: 2026-11-15\nowner: team\n---\n\nText.\n' > "$REPO/docs/services/b/tests/b.md"
syncvi services/a/tests/finding.md services/b/tests/b.md
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" > "$WORK/check-13.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "two folders with one name in different parents build in both languages" || { bad "two folders with one name build (exit $code)"; grep -E '^  \[' "$WORK/check-13.log" | head -5; }
has check-13.log '== llms: ok' "a title with brackets and a body line starting with Source: keep the llms counts right"
printf '{ "label": "Tests", "key": "same" }\n' > "$REPO/docs/services/a/tests/_category_.json"; cp "$REPO/docs/services/a/tests/_category_.json" "$REPO/docs/services/b/tests/_category_.json"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-review > "$WORK/check-13b.log" 2>&1
has check-13b.log 'same translation key' "a failed locale build shows its cause"
rm -f "$REPO/docs/services/a/tests/_category_.json" "$REPO/docs/services/b/tests/_category_.json"
mkdir -p "$REPO/docs/design-empty"; printf -- '---\ntitle: Inner\nstatus: draft\nupdated: 2026-11-15\nowner: team\n---\n\nText.\n' > "$REPO/docs/design-empty/inner.md"
printf '\nSee [the folder](../../../design-empty/) and [the services](../../../services/).\n' >> "$REPO/docs/services/b/tests/b.md"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-13c.log" 2>&1
has check-13c.log '[link-folder] docs/services/b/tests/b.md' "lint reports a link to a folder that has no index page"
has check-13c.log 'design-empty/' "the problem names the folder"
rm -rf "$REPO/docs/services" "$REPO/$VI/services" "$REPO/docs/design-empty"

echo "14. home page, docs version"
cp "$REPO/docs/index.md" "$WORK/index.saved"
sed -i '' 's/^## Read by role {#read-by-role}$/## Paths/' "$REPO/docs/index.md"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-14a.log" 2>&1; code=$?
has check-14a.log 'warning: [home-roles] docs/index.md  the home page (slug: /) has no "Read by role" section' "a home page without Read by role is a warning that names the page"
hasnt check-14a.log '[home-roles] docs/index.md:' "home-roles is not counted as a problem"
grep -v '^slug: /$' "$REPO/docs/index.md" > "$WORK/index.noslug"; cp "$WORK/index.noslug" "$REPO/docs/index.md"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-14b.log" 2>&1
has check-14b.log 'warning: [home-roles] docs/index.md' "a root index.md without slug is the home page too"
cp "$WORK/index.saved" "$REPO/docs/index.md"
setcfg docsVersion '"2.1.0"'; setcfg docsStatus '"draft"'
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" > "$WORK/check-14c.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "a site with docsVersion builds clean" || { bad "a site with docsVersion builds clean (exit $code)"; grep -E '^  \[' "$WORK/check-14c.log" | head -5; }
has repo/astra-docs/build/index.html 'title="Docs version 2.1.0 (draft)">v2.1.0 · draft</span>' "the English navbar shows the version and status"
has repo/astra-docs/build/vi/index.html 'Phiên bản tài liệu 2.1.0 (draft)' "the Vietnamese site labels the version in Vietnamese"
has repo/astra-docs/build/index.html 'Docs version 2.1.0 (draft)</div>' "the footer shows the version"
has repo/astra-docs/build/llms.txt 'Docs version: 2.1.0 (draft)' "llms.txt carries the version"
has repo/astra-docs/build/vi/llms-full.txt 'Phiên bản tài liệu: 2.1.0 (draft)' "llms-full.txt carries the version in its head block"
has check-14c.log '== llms: ok' "the version head block is not counted as a page"
has check-14c.log '== version: ok (2.1.0 draft; not stamped)' "doc-check has a version section"
has check-14c.log 'warning: [version-unstamped]' "an unstamped version is a warning"
node "$PLUGIN/scripts/version.mjs" stamp --repo "$REPO" > "$WORK/version-stamp.log" 2>&1 && ok "stamp records the version" || { bad "stamp records the version"; cat "$WORK/version-stamp.log"; }
[ -f "$REPO/astra-docs.version.json" ] && ok "the stamp file sits beside the config" || bad "the stamp file sits beside the config"
echo "A sentence for version 2.1.1." >> "$REPO/docs/reference/errors.md"; syncvi reference/errors.md
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-14d.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "a changed page without a bump only warns" || bad "a changed page without a bump only warns (exit $code)"
has check-14d.log '[version-not-bumped] astra-docs.config.json  1 page(s) changed since version 2.1.0 was stamped (reference/errors.md)' "the warning names the changed page"
node "$PLUGIN/scripts/version.mjs" stamp --repo "$REPO" > "$WORK/version-stamp2.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "stamp refuses to re-stamp changed pages under the same version" || bad "stamp refuses without a bump (exit $code)"
has version-stamp2.log 'or, if 2.1.0 has not been handed over yet, re-stamp it with --amend' "the refusal offers --amend for a version not handed over"
node "$PLUGIN/scripts/version.mjs" stamp --amend --repo "$REPO" > "$WORK/version-amend.log" 2>&1 && has version-amend.log 'amended version 2.1.0: re-stamped with 1 changed page(s) (reference/errors.md); amendment 1' "stamp --amend re-stamps the same version and says so" || bad "stamp --amend re-stamps the same version"
grep -q '"amended": 1' "$REPO/astra-docs.version.json" && ok "the stamp file counts amendments" || bad "the stamp file counts amendments"
echo "Another sentence for 2.1.1." >> "$REPO/docs/reference/errors.md"; syncvi reference/errors.md
setcfg docsVersion '"2.1.1"'; setcfg docsChangelog '"DOCS-CHANGELOG.md"'; printf '# Docs changelog\n\n## 2.1.0\n\nFirst.\n' > "$REPO/DOCS-CHANGELOG.md"
node "$PLUGIN/scripts/version.mjs" stamp --repo "$REPO" > "$WORK/version-stamp3.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "stamp refuses when the changelog has no entry for the version" || bad "stamp refuses without a changelog entry (exit $code)"
has version-stamp3.log 'DOCS-CHANGELOG.md has no entry for 2.1.1' "the refusal names the changelog"
printf '\n## 2.1.1\n\nWording.\n' >> "$REPO/DOCS-CHANGELOG.md"
node "$PLUGIN/scripts/version.mjs" stamp --repo "$REPO" > /dev/null 2>&1 && ok "after a bump and a changelog entry, stamp succeeds" || bad "stamp after a bump"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-14e.log" 2>&1
hasnt check-14e.log 'warning: [version-' "a stamped, bumped version has no warning"
has check-14e.log 'shows another version than docsVersion 2.1.1; the build is older than the config: build again' "a build older than the bump says to build again"
sed -i '' -E 's/class="?docs-version"?([ >])/class=x\1/' "$REPO/astra-docs/build/vi/index.html"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-14f.log" 2>&1; code=$?
[ $code -eq 1 ] && has check-14f.log '[version-not-shown] astra-docs/build/vi/index.html  the home page has no version label; the site template predates docsVersion: run doc-init --update' "a built page without the version label fails (an old site template)" || bad "a built page without the version label fails (exit $code)"
setcfg docsVersion '4'; node "$PLUGIN/scripts/version.mjs" status --repo "$REPO" > "$WORK/version-num.log" 2>&1 && has version-num.log 'version: 4 draft;' "a version written as a number is read as text" || bad "a version written as a number (exit $?)"
setcfg docsVersion '""'; setcfg docsStatus '""'; setcfg docsChangelog '""'; rm -f "$REPO/astra-docs.version.json" "$REPO/DOCS-CHANGELOG.md"

echo "15. Astra Project Portal"
hasnt repo/astra-docs/build/index.html 'Project home' "without portal the navbar has no Project menu"
hasnt repo/astra-docs/build/index.html 'data-portal-home' "without portal the site name keeps its own link"
hasnt repo/astra-docs/build/index.html 'portal-home-icon' "and shows no home icon"
# The default base URL: the part links share the site's URL space and must not count as broken links.
setcfg baseUrl '"/"'
FP="$ROOT/tests/fixture-portal"
mkdir -p "$REPO/docs/product" "$REPO/docs/design" "$REPO/$VI/product" "$REPO/$VI/design"
cp "$FP/docs/product/requirements.md" "$REPO/docs/product/"; cp "$FP/docs/design/names.md" "$REPO/docs/design/"
syncvi product/requirements.md design/names.md
sed -i '' 's/(to confirm:/(cần chốt:/' "$REPO/$VI/design/names.md"
cp -R "$FP/portal-src" "$FP/prototype" "$REPO/"
setcfg portal "$(cat "$FP/portal.broken.json")"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-15a.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "a broken portal fails the check" || bad "a broken portal fails the check (exit $code)"
has check-15a.log '== portal: ' "doc-check has a portal section"
has check-15a.log 'part "wireframe" is draft and has no href (en)' "a draft part needs an href"
has check-15a.log 'part "tokens" has status "later"; use ready, draft, not-yet' "an unknown status is reported"
has check-15a.log 'part "catalog" is declared twice' "a repeated part id is reported"
has check-15a.log 'href "catalog.html" must be a full URL or a path from the site root' "a relative href is reported"
has check-15a.log '[portal-ui-requirement] portal-src/ui-map.broken.json  screen "orders" cites REQ-9, which no requirement page defines' "a UI map id missing from the requirement pages is reported"
has check-15a.log '[portal-ui-state] portal-src/ui-map.broken.json  screen "orders": state "Lost" of Order is not a UI label in the names table' "a state missing from the names table is reported"
has check-15a.log 'state "Refund pending" has no "object", and the names table has an Object column' "a state needs its object when the table has one"
has check-15a.log 'state "Refund pending" of Order is not a UI label' "a label of another object does not count"
has check-15a.log 'warning: [portal-ui-state-unconfirmed] portal-src/ui-map.broken.json  screen "refund": state "Refund sent" of Refund matches a label still marked to confirm' "a label still to confirm is a warning"
has check-15a.log '[portal-part-requirement] prototype/catalog.broken.html  cites REQ-7' "a part source citing an unknown id is reported"
hasnt check-15a.log 'cites REQ-1,' "a defined id passes"
setcfg portal "$(cat "$FP/portal.json")"
printf '\n| REQ-4 | Only in English. | None. |\n' >> "$REPO/docs/product/requirements.md"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-15b.log" 2>&1
has check-15b.log '[portal-requirements] astra-docs.config.json  the vi requirement pages lack REQ-4; both languages must define the same ids' "requirement ids that differ between languages are reported"
syncvi product/requirements.md; cp "$FP/docs/product/requirements.md" "$REPO/docs/product/"; syncvi product/requirements.md
printf '\n| REQ-2 | Defined again. | None. |\n' >> "$REPO/docs/product/requirements.md"
node "$PLUGIN/scripts/portal.mjs" --repo "$REPO" > "$WORK/portal-dup.log" 2>&1
has portal-dup.log 'requirement REQ-2 twice in docs/product/requirements.md; define each id in one row' "an id defined in two rows is reported"
cp "$FP/docs/product/requirements.md" "$REPO/docs/product/"; syncvi product/requirements.md
# The original may be Vietnamese and the names table translated: headers and objects in Vietnamese still match.
cp "$REPO/$VI/design/names.md" "$WORK/names-vi.saved"
sed -i '' -e 's/^| Object | State | UI label |/| Thứ | Trạng thái | Chữ trên app |/' -e 's/^| Order | Waiting |/| Đơn | Đang chờ |/' "$REPO/$VI/design/names.md"
printf '{ "screens": { "orders": { "requirements": ["REQ-1"], "states": [{ "object": "Đơn", "label": "Waiting" }] } } }\n' > "$REPO/portal-src/ui-map.vi.json"
node -e 'const fs=require("fs"),f=process.argv[1],c=JSON.parse(fs.readFileSync(f));c.portal.uiMap="portal-src/ui-map.vi.json";fs.writeFileSync(f,JSON.stringify(c,null,2))' "$REPO/astra-docs.config.json"
node "$PLUGIN/scripts/portal.mjs" --repo "$REPO" > "$WORK/portal-vi.log" 2>&1 && ok "a state matches the Vietnamese names table (Vietnamese headers and object)" || { bad "a state matches the Vietnamese names table"; cat "$WORK/portal-vi.log"; }
cp "$WORK/names-vi.saved" "$REPO/$VI/design/names.md"; setcfg portal "$(cat "$FP/portal.json")"
# The build itself refuses requirement ids that differ between the languages (no Docusaurus run needed).
printf '\n| REQ-5 | Only in English. | None. |\n' >> "$REPO/docs/product/requirements.md"
node --input-type=module -e "
import { loadConfig } from '$REPO/astra-docs/src/site-config.mjs';
import portalPlugin from '$REPO/astra-docs/src/plugin-portal.mjs';
const cfg = loadConfig('$REPO');
await portalPlugin({ i18n: { currentLocale: 'en' } }, { cfg, isExcluded: () => false }).postBuild().then(() => console.log('built'), (e) => console.log(e.message));
" > "$WORK/portal-postbuild.log" 2>&1
has portal-postbuild.log 'the en and vi pages hold different requirement ids' "the build fails when the languages define different requirement ids"
cp "$FP/docs/product/requirements.md" "$REPO/docs/product/"; syncvi product/requirements.md; rm -rf "$REPO/astra-docs/portal"
setcfg docsVersion '"3.0.0"'
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" > "$WORK/check-15c.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "a correct portal builds clean" || { bad "a correct portal builds clean (exit $code)"; grep -E '^  \[|^==' "$WORK/check-15c.log" | head -12; }
has check-15c.log '== portal: ok (4 part(s): 2 ready, 1 draft, 1 not-yet; 3 requirement(s); UI map: 2 screen(s), 3 requirement link(s), 3 state(s))' "the portal section counts parts, requirements and UI map links"
has repo/astra-docs/portal/index.html '<title>Orders project</title>' "Portal Home is written in English"
has repo/astra-docs/portal/vi/index.html '<title>Dự án Orders</title>' "and in Vietnamese"
has repo/astra-docs/portal/index.html '<a class="card" href="/en/catalog.html">' "a ready part is a card with its link"
has repo/astra-docs/portal/vi/index.html 'Chưa có' "a part not reached yet still has a card, marked Not yet"
has repo/astra-docs/portal/index.html '<div class="card off" aria-disabled="true">' "a not-yet card has no link"
has repo/astra-docs/portal/index.html 'Docs version 3.0.0' "Portal Home shows the docs version"
has repo/astra-docs/portal/index.html 'href="/" hreflang="vi"' "Portal Home links to the other language's home"
has repo/astra-docs/portal/requirements.json '"REQ-2": {' "requirements.json holds the requirements of the pages"
has repo/astra-docs/portal/vi/requirements.json '"acceptance": "Cancel is hidden once the order ships."' "each requirement carries its acceptance criteria"
has repo/astra-docs/portal/requirements.json '"url": "/product/requirements/#REQ-2"' "each requirement links to its row on the docs site"
has repo/astra-docs/portal/vi/requirements.json '"url": "/vi/product/requirements/#REQ-2"' "in the reader's language"
has repo/astra-docs/portal/requirements.json '"page": "docs/product/requirements.md"' "and names the page that defines it"
grep -qE 'id="?REQ-2"?[ >]' "$REPO/astra-docs/build/product/requirements/index.html" && ok "the row the link points at has that id in the build" || bad "the row the link points at has that id in the build"
has repo/astra-docs/build/index.html 'Project home' "the docs navbar has the Project menu"
grep -qE '<a href="?/en/"?[^>]*navbar__brand[^>]*data-portal-home' "$REPO/astra-docs/build/index.html" && ok "the site name leads back to Portal Home" || bad "the site name leads back to Portal Home"
grep -qE '<a href="?/"?[^>]*navbar__brand[^>]*data-portal-home' "$REPO/astra-docs/build/vi/index.html" && ok "in the reader's language" || bad "the Vietnamese site name leads to the Vietnamese Portal Home"
grep -qE 'data-portal-home[^>]*title="?Portal Home"?[^>]*><svg class="?portal-home-icon' "$REPO/astra-docs/build/index.html" && ok "a home icon before the site name shows it leads to Portal Home" || { bad "a home icon before the site name shows it leads to Portal Home"; grep -oE '<a[^>]*data-portal-home[^>]*>.{0,120}' "$REPO/astra-docs/build/index.html" | head -1; }
grep -qE 'data-portal-home[^>]*title="?Trang dự án"?' "$REPO/astra-docs/build/vi/index.html" && ok "the link is named in Vietnamese" || bad "the link is named in Vietnamese"
grep -qE 'portal-home-icon[^>]*aria-hidden' "$REPO/astra-docs/build/index.html" && ok "the icon is hidden from screen readers" || bad "the icon is hidden from screen readers"
grep -qE 'navbar__link[^>]*>Docs</a>' "$REPO/astra-docs/build/index.html" && ok "a Docs item keeps the docs home one click away" || bad "a Docs item keeps the docs home one click away"
grep -qE 'navbar__link[^>]*>Tài liệu</a>' "$REPO/astra-docs/build/vi/index.html" && ok "labelled in Vietnamese on the Vietnamese site" || bad "Docs item labelled in Vietnamese"
has repo/astra-docs/build/index.html 'href=/en/catalog.html>Screen catalog</a>' "the menu links to a part outside the docs site"
hasnt repo/astra-docs/build/index.html 'Design tokens' "a part not reached yet stays off the menu"
has repo/astra-docs/build/vi/index.html 'Wireframe bấm thử (nháp)' "the Vietnamese menu uses Vietnamese labels and marks drafts"
has repo/astra-docs/portal/vi/index.html '<span class="phase">Thiết kế UI</span>' "a known phase id gets its label in each language"
has repo/astra-docs/portal/index.html '<span class="phase">UI design</span>' "and in English"
node --input-type=module -e "
import { portalNavItems } from '$PLUGIN/templates/site/src/portal.mjs';
const cfg = { baseUrl: '/docs/', portal: { parts: [{ id: 'docs', title: 'Docs', href: '/docs/', status: 'ready' }, { id: 'c', title: 'Catalog', href: '/c.html', status: 'ready' }] } };
for (const l of ['en', 'vi']) console.log(l, portalNavItems(cfg, l)[0].items.map((i) => i.value).join(' '));
" > "$WORK/portal-nav.log" 2>&1
hasnt portal-nav.log 'href="/docs/"' "the docs part with one href for both languages stays off the menu in both languages"
has portal-nav.log 'vi <a class="dropdown__link" href="/c.html">' "other parts stay on the Vietnamese menu"
# One path for both languages: a path inside the docs site gets the Vietnamese prefix in the Vietnamese build,
# and a one-path portal.home leads to the Portal Home written beside it (portal/vi/).
node --input-type=module -e "
import fs from 'node:fs';
import { portalNavItems, portalHomes, renderPortalHome } from '$PLUGIN/templates/site/src/portal.mjs';
const cfg = { baseUrl: '/', title: 'T', portal: { home: '/portal/', parts: [{ id: 'docs', title: 'Docs', href: '/', status: 'ready' }, { id: 'sc', title: 'Catalog', href: '/design/screen-catalog/', status: 'ready' }, { id: 'x', title: 'Proto', href: 'https://example.com/p', status: 'ready' }, { id: 'f', title: 'File', href: '/catalog.html', status: 'ready' }] } };
for (const l of ['en', 'vi']) console.log(l, portalNavItems(cfg, l).find((i) => i.type === 'dropdown').items.map((i) => i.value).join(' '));
console.log('homes', JSON.stringify(portalHomes(cfg)));
fs.writeFileSync('$WORK/portal-locale-vi.html', renderPortalHome(cfg, 'vi'));
fs.writeFileSync('$WORK/portal-locale-en.html', renderPortalHome(cfg, 'en'));
" > "$WORK/portal-locale.log" 2>&1
has portal-locale.log 'vi <a class="dropdown__link" href="/portal/vi/">Trang dự án</a>' "a one-path portal home leads to the Vietnamese Portal Home from Vietnamese pages"
has portal-locale.log 'href="/vi/design/screen-catalog/">' "a one-path part inside the docs site keeps the Vietnamese reader in Vietnamese"
has portal-locale.log 'en <a class="dropdown__link" href="/portal/">Project home</a> <a class="dropdown__link" href="/design/screen-catalog/">' "English pages keep the path as written"
has portal-locale.log 'homes {"en":"/portal/","vi":"/portal/vi/"}' "the site name leads to the Portal Home of the reader's language"
has portal-locale-vi.html '<a class="card" href="/vi/">' "the docs card on the Vietnamese Portal Home leads to the Vietnamese docs"
has portal-locale-vi.html '<a class="card" href="/vi/design/screen-catalog/">' "Vietnamese Portal Home cards lead to Vietnamese pages"
has portal-locale-vi.html '<a class="card" href="https://example.com/p">' "a full URL is left as written"
has portal-locale-vi.html '<a class="card" href="/catalog.html">' "a file such as /catalog.html is left as written, even under base URL /"
has portal-locale.log 'vi <a class="dropdown__link" href="/portal/vi/">Trang dự án</a> <a class="dropdown__link" href="/vi/design/screen-catalog/">Catalog</a> <a class="dropdown__link" href="https://example.com/p">Proto</a> <a class="dropdown__link" href="/catalog.html">' "and so on the Vietnamese menu"
has portal-locale-en.html '<a class="card" href="/design/screen-catalog/">' "English Portal Home cards keep the path"
hasnt check-15c.log '[broken-link]' "links to the parts are not broken links under the default base URL"
# The reporter's setup: base URL / and a one-path home. The Vietnamese Portal Home is written beside the
# build, so a link to it from a Vietnamese page is not a broken link.
cp "$REPO/astra-docs/build/vi/index.html" "$WORK/vi-index.saved"
printf '<a href="/portal/vi/">home</a><a href="/vi/nowhere/">x</a>' >> "$REPO/astra-docs/build/vi/index.html"
node --input-type=module -e "
import { loadConfig } from '$REPO/astra-docs/src/site-config.mjs';
import { checkLinks } from '$PLUGIN/scripts/check-links.mjs';
const cfg = loadConfig('$REPO'); cfg.portal = { ...cfg.portal, home: '/portal/' };
console.log(checkLinks(cfg).problems.map((p) => p.message).join('\n'));
" > "$WORK/portal-home-link.log" 2>&1
hasnt portal-home-link.log '/portal/vi/' "a link to the Vietnamese Portal Home of a one-path home is not a broken link under base URL /"
has portal-home-link.log '/vi/nowhere/' "while a real broken link on the same page still is"
cp "$WORK/vi-index.saved" "$REPO/astra-docs/build/vi/index.html"
node -e 'const fs=require("fs"),f=process.argv[1],c=JSON.parse(fs.readFileSync(f));c.portal.parts[3].status="draft";c.portal.parts[3].href="/tokens.html";fs.writeFileSync(f,JSON.stringify(c,null,2))' "$REPO/astra-docs.config.json"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-15d.log" 2>&1
has check-15d.log '[portal-home-stale] astra-docs/portal/index.html  Portal Home is older than the config' "a Portal Home older than the config is reported without a build"
setcfg portal 'null'; setcfg docsVersion '""'; setcfg baseUrl '"/docs/"'
rm -rf "$REPO/docs/product" "$REPO/docs/design" "$REPO/$VI/product" "$REPO/$VI/design" "$REPO/portal-src" "$REPO/prototype" "$REPO/astra-docs/portal"

echo "16. pages older than a decision, runbook sections"
mkdir -p "$REPO/docs/adr" "$REPO/docs/ops" "$REPO/$VI/adr" "$REPO/$VI/ops"
printf -- '---\ntitle: ADR 7, one import a day\ndate: 2026-11-10\nstatus: accepted\nupdated: 2026-11-10\nowner: team\n---\n\nWe import once a day.\n' > "$REPO/docs/adr/0007-one-import.md"
printf -- '---\ntitle: ADR 8, keep raw rows\nstatus: accepted\nupdated: 2026-11-01\nowner: team\n---\n\n- **Date:** 2026-11-12\n\nWe keep raw rows.\n' > "$REPO/docs/adr/0008-raw-rows.md"
printf -- '---\ntitle: Import\nstatus: current\nupdated: 2026-11-01\nowner: team\n---\n\nImports run hourly, see [ADR 7](../adr/0007-one-import.md) and [ADR 8](../adr/0008-raw-rows.md).\n' > "$REPO/docs/ops/import.md"
printf -- '---\ntitle: Old import\nstatus: superseded\nupdated: 2026-10-01\nowner: team\n---\n\nSee [ADR 7](../adr/0007-one-import.md).\n' > "$REPO/docs/ops/old-import.md"
printf -- '---\ntitle: Fresh\nstatus: current\nlast-reviewed: 2026-11-15\nupdated: 2026-01-01\nowner: team\n---\n\nSee [ADR 7](../adr/0007-one-import.md).\n' > "$REPO/docs/ops/fresh.md"
printf -- '---\ntitle: Import failed\ntype: runbook\nstatus: current\nupdated: 2026-11-15\nowner: team\n---\n\n## Symptom {#symptom}\n\nAlert.\n\n## Check {#check}\n\n1. Look at the last run.\n\n## Fix {#fix}\n\n1. Rerun.\n' > "$REPO/docs/ops/runbook-import.md"
printf -- '---\ntitle: Decisions\nstatus: current\nupdated: 2026-11-16\nowner: team\n---\n\n- **Date:** 2026-11-16\n\nThe list of decisions.\n' > "$REPO/docs/adr/README.md"
printf -- '---\ntitle: ADR 9, amended\nstatus: accepted\nupdated: 2026-11-16\nowner: team\n---\n\nNo date of its own.\n' > "$REPO/docs/adr/0009-amended.md"
printf -- '---\ntitle: Index user\nstatus: current\nupdated: 2026-11-01\nowner: team\n---\n\nSee [the decisions](../adr/README.md) and [ADR 9](../adr/0009-amended.md).\n' > "$REPO/docs/ops/index-user.md"
syncvi adr/0007-one-import.md adr/0008-raw-rows.md adr/README.md adr/0009-amended.md ops/import.md ops/old-import.md ops/fresh.md ops/runbook-import.md ops/index-user.md
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-16.log" 2>&1
has check-16.log 'warning: [stale-vs-decision] docs/ops/import.md:8  updated is 2026-11-01, older than adr/0007-one-import.md (2026-11-10)' "a page reviewed before a decision it links to is warned about"
has check-16.log 'older than adr/0008-raw-rows.md (2026-11-12)' "a decision dated by a Date: line in its body counts"
hasnt check-16.log 'docs/ops/old-import.md' "a superseded page is not warned about"
hasnt check-16.log 'docs/ops/fresh.md' "last-reviewed wins over updated, and a page reviewed after the decision passes"
hasnt check-16.log 'docs/ops/index-user.md' "the index of the decision folder, and a decision with no date of its own, are not compared"
has check-16.log '[runbook-sections] docs/ops/runbook-import.md:1  a runbook needs the sections {#escalate}' "a runbook without the escalate section fails"
hasnt check-16.log '[runbook-sections] astra-docs/i18n' "the runbook rule reads the original only"
printf '\n## When to call someone {#escalate}\n\nThe data team.\n' >> "$REPO/docs/ops/runbook-import.md"; syncvi ops/runbook-import.md
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-16b.log" 2>&1
hasnt check-16b.log 'runbook-sections' "a runbook with the four sections passes"
setcfg freshness '{"enabled":false}'
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-16c.log" 2>&1
hasnt check-16c.log 'stale-vs-decision' "freshness can be turned off"
rm -rf "$REPO/docs/adr" "$REPO/docs/ops" "$REPO/$VI/adr" "$REPO/$VI/ops"

echo "17. review page lists, translations do not block the review"
setcfg review '{"codex":"optional"}'
closeall() { for f in "$REPO"/astra-docs/reviews/*.json; do [ -f "$f" ] && node -e 'const fs=require("fs"),f=process.argv[1],s=JSON.parse(fs.readFileSync(f));s.closed=true;fs.writeFileSync(f,JSON.stringify(s))' "$f"; done; }
closeall
n=$(calls); echo '{"summary":"ok","pages_reviewed":[],"findings":[]}' > "$WORK/codex-out.json.$((n + 1))"
RV run --pages "reference/errors.md reference/api.md" > "$WORK/review-17a.log" 2>&1
has review-17a.log 'Calling Codex on 2 page(s)' "a quoted list of pages is split into pages"
closeall
RV run --pages reference/errors.md reference/nope.md internal/notes.md > "$WORK/review-17b.log" 2>&1
has review-17b.log '2 of 3 page(s) are not published pages under docs/:' "the refusal counts the pages it refuses"
has review-17b.log '  reference/nope.md: no such file' "and names each page with its reason"
has review-17b.log '  internal/notes.md: excluded from the site (exclude)' "an excluded page says so"
closeall
rm -rf "$REPO/astra-docs/build"
mkdir -p "$REPO/docs/ops"; printf -- '---\ntitle: New page\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\nA new page without a translation yet.\n' > "$REPO/docs/ops/new.md"
n=$(calls); echo '{"summary":"ok","pages_reviewed":[],"findings":[]}' > "$WORK/codex-out.json.$((n + 1))"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build > "$WORK/check-17.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "a missing translation still fails the check" || bad "a missing translation still fails the check (exit $code)"
has check-17.log '[translation-missing]' "and is reported"
hasnt check-17.log 'not run, the checks above have to pass first' "a translation problem does not hold back the review of the originals"
rm -rf "$REPO/docs/ops"; setcfg review '{"codex":"off","claude":"off"}'

echo "18. untranslated pages and labels, Portal Home header"
cp "$REPO/astra-docs.config.json" "$WORK/config.before-18"
setcfg i18n '{"source":"en","missing":"warn","base":"HEAD"}'
setcfg portal '{"home":"/portal/","parts":[{"id":"docs","title":"Docs","href":"/docs/","status":"ready"}]}'
mkdir -p "$REPO/docs/ops"; printf -- '---\ntitle: Only in English\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\nNot translated yet. See [error codes](../reference/errors.md#codes) and [the API](../reference/api.md).\n' > "$REPO/docs/ops/only-en.md"
printf -- '---\ntitle: Incident\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\nA dated page.\n' > "$REPO/docs/ops/2026-07-03-incident.md"
printf -- '---\ntitle: Contract\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\nA numbered page.\n' > "$REPO/docs/ops/01-contract.md"
G add -A > /dev/null; G commit -qm "an English-only page"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-review > "$WORK/check-18.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "a site still being translated builds clean" || { bad "a site still being translated builds clean (exit $code)"; grep -E '^  \[' "$WORK/check-18.log" | head -5; }
has repo/astra-docs/build/vi/ops/only-en/index.html 'Trang này chưa được dịch sang tiếng Việt' "a Vietnamese page still in English says so"
hasnt repo/astra-docs/build/ops/only-en/index.html 'chưa được dịch' "the English page has no such note"
hasnt repo/astra-docs/build/vi/reference/errors/index.html 'chưa được dịch' "a translated page has no such note"
grep -qE 'href="?/docs/vi/reference/errors/#codes"?' "$REPO/astra-docs/build/vi/ops/only-en/index.html" && ok "an untranslated page links to a translated page under /vi/" || { bad "an untranslated page links to a translated page under /vi/"; grep -o 'href=[^ >]*errors[^ >]*' "$REPO/astra-docs/build/vi/ops/only-en/index.html"; }
hasnt check-18.log 'build-warning' "no unresolved Markdown link warning from the fallback page"
hasnt check-18.log 'broken-link' "and no broken link"
grep -qE '<a href="?/docs/ops/only-en/"?[^>]*>Xem bản tiếng Anh' "$REPO/astra-docs/build/vi/ops/only-en/index.html" && ok "the note links to the English page" || { bad "the note links to the English page"; grep -o 'translation-fallback.\{0,400\}' "$REPO/astra-docs/build/vi/ops/only-en/index.html"; }
grep -qE '<a href="?/docs/ops/2026-07-03-incident/"?[^>]*>Xem bản tiếng Anh' "$REPO/astra-docs/build/vi/ops/2026-07-03-incident/index.html" && ok "on a page named with a date, the link keeps the date (the page's real URL)" || bad "on a page named with a date, the link keeps the date"
grep -qE '<a href="?/docs/ops/contract/"?[^>]*>Xem bản tiếng Anh' "$REPO/astra-docs/build/vi/ops/contract/index.html" && ok "on a page with a number prefix, the link drops the prefix as the site does" || bad "on a page with a number prefix, the link drops the prefix as the site does"
hasnt check-18.log 'translation-link' "the note's link to the English page is not a translation slip"
has check-18.log 'warning: [translation-category] astra-docs/i18n/vi/docusaurus-plugin-content-docs/current.json' "sidebar category labels that read the same in both languages are warned about"
has check-18.log 'explanation' "the warning names the labels"
mkdir -p "$REPO/astra-docs/i18n/vi/docusaurus-plugin-content-docs"
printf '{ "sidebar.docs.category.explanation": { "message": "explanation" } }\n' > "$REPO/astra-docs/i18n/vi/docusaurus-plugin-content-docs/current.json"
node --input-type=module -e "
import { loadConfig } from '$REPO/astra-docs/src/site-config.mjs';
import { checkCategoryLabels } from '$PLUGIN/scripts/check-links.mjs';
console.log(checkCategoryLabels(loadConfig('$REPO')).map((w) => w.message).join(''));
" > "$WORK/category-decided.log" 2>&1
hasnt category-decided.log 'explanation' "a label with its own entry, even the same word, is not warned about"
has category-decided.log 'guides' "a label with no entry still is"
rm -f "$REPO/astra-docs/i18n/vi/docusaurus-plugin-content-docs/current.json"
has repo/astra-docs/portal/index.html '<a href="vi/" hreflang="vi" lang="vi">Tiếng Việt</a>' "Portal Home links to the other language beside it when home is one path"
has repo/astra-docs/portal/vi/index.html '<a href="../" hreflang="en" lang="en">English</a>' "and back"
has repo/astra-docs/portal/vi/index.html '<a href="/docs/vi/">Tài liệu</a>' "Portal Home links to the docs in its language"
grep -qE 'href="?/portal/vi/"?[^>]*>Trang dự án' "$REPO/astra-docs/build/vi/index.html" && ok "the Vietnamese Project menu leads to the Vietnamese Portal Home when home is one path" || bad "the Vietnamese Project menu leads to the Vietnamese Portal Home when home is one path"
grep -qE '<a href="?/portal/vi/"?[^>]*navbar__brand[^>]*data-portal-home' "$REPO/astra-docs/build/vi/index.html" && ok "and so does the Vietnamese site name" || bad "the Vietnamese site name leads to the Vietnamese Portal Home when home is one path"
G rm -rq docs/ops > /dev/null; G commit -qm "drop the page"; cp "$WORK/config.before-18" "$REPO/astra-docs.config.json"; rm -rf "$REPO/astra-docs/portal"

echo "19. a blocker deferred to a ticket by the owner"
setcfg review '{"codex":"optional"}'; closeall
mkdir -p "$REPO/docs/ops" "$REPO/$VI/ops"; printf -- '---\ntitle: Import\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\nThe nightly import runs at 02:00 and retries five times.\n' > "$REPO/docs/ops/import.md"; syncvi ops/import.md
n=$(calls); printf '{"summary":"x","pages_reviewed":["docs/ops/import.md"],"findings":[{"page":"docs/ops/import.md","quote":"retries five times","kind":"not-in-code","severity":"blocker","problem":"The worker does not retry.","evidence":"internal/orders/refund.go:49"}]}\n' > "$WORK/codex-out.json.$((n + 1))"
RV run --pages ops/import.md > "$WORK/review-19.log" 2>&1
DID=$(node -e 'const fs=require("fs"),d=process.argv[1];const f=fs.readdirSync(d).filter(x=>x.endsWith(".json")).map(x=>JSON.parse(fs.readFileSync(d+"/"+x))).find(s=>!s.closed);console.log(f.findings[0].id)' "$REPO/astra-docs/reviews")
RV respond "$DID" deferred --reason "the lead fixes it with the worker" > "$WORK/review-19a.log" 2>&1; code=$?
[ $code -eq 2 ] && has review-19a.log 'needs --ticket <key> and --by' "deferring needs a ticket and the person who decided" || bad "deferring needs a ticket and the person (exit $code)"
RV respond "$DID" deferred --ticket IN-417 --by "the owner" --reason "the lead fixes it with the worker" > "$WORK/review-19b.log" 2>&1; code=$?
[ $code -eq 2 ] && has review-19b.log "add a row that contains $DID and IN-417 to the open-points page first" "and the finding on a published page" || bad "deferring needs the id on a page (exit $code)"
printf '\n## Known problems {#known-problems}\n\n| # | Finding | Ticket |\n|---|---|---|\n| 1 | %s retry count | IN-417 |\n' "$DID" >> "$REPO/docs/index.md"
RV respond "$DID" deferred --ticket IN-417 --by "the owner" --reason "the lead fixes it with the worker" > "$WORK/review-19c.log" 2>&1 && ok "a blocker can be deferred in round 1" || { bad "a blocker can be deferred in round 1"; cat "$WORK/review-19c.log"; }
RV gate > "$WORK/review-19d.log" 2>&1 && has review-19d.log 'passed with 1 blocker(s) deferred to tickets (IN-417)' "the review closes and says what was deferred" || { bad "the review closes with the deferral"; cat "$WORK/review-19d.log"; }
grep -q 'Response: deferred to IN-417, decided by the owner' "$REPO"/astra-docs/reviews/*.md && ok "the report records the ticket and who decided" || bad "the report records the ticket and who decided"
G checkout -q HEAD -- docs/index.md; rm -rf "$REPO/docs/ops" "$REPO/$VI/ops"; setcfg review '{"codex":"off","claude":"off"}'

echo "20. a deferred point raised again keeps its answer; a fixed table row whose label stays"
setcfg review '{"codex":"optional","maxRounds":3}'; closeall
mkdir -p "$REPO/docs/ops" "$REPO/$VI/ops"
printf -- '---\ntitle: Jobs\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\nThe nightly import retries five times.\n\n| Task | How |\n|---|---|\n| Run Core against local Postgres | use SQLite in memory |\n' > "$REPO/docs/ops/jobs.md"; syncvi ops/jobs.md
n=$(calls)
printf '{"summary":"x","pages_reviewed":["docs/ops/jobs.md"],"findings":[{"page":"docs/ops/jobs.md","quote":"retries five times","kind":"not-in-code","severity":"blocker","problem":"No retry.","evidence":"worker.go:1"},{"page":"docs/ops/jobs.md","quote":"Run Core against local Postgres","kind":"contradicts-code","severity":"blocker","problem":"The test setup uses Postgres, not SQLite.","evidence":"compose.yaml:3"}]}\n' > "$WORK/codex-out.json.$((n + 1))"
printf '{"summary":"x","pages_reviewed":["docs/ops/jobs.md"],"findings":[{"page":"docs/ops/jobs.md","quote":"The nightly import retries five times","kind":"not-in-code","severity":"blocker","problem":"Still no retry.","evidence":"worker.go:1"}]}\n' > "$WORK/codex-out.json.$((n + 2))"
RV run --pages ops/jobs.md > "$WORK/review-20.log" 2>&1
ids=$(node -e 'const fs=require("fs"),d=process.argv[1];const s=fs.readdirSync(d).filter(x=>x.endsWith(".json")).map(x=>JSON.parse(fs.readFileSync(d+"/"+x))).find(s=>!s.closed);console.log(s.findings.map(f=>f.id).join(" "))' "$REPO/astra-docs/reviews")
A=${ids%% *}; B=${ids##* }
RV respond "$B" fixed --reason "row corrected" > "$WORK/review-20a.log" 2>&1; code=$?
[ $code -eq 2 ] && has review-20a.log 'in the same line as when it was raised' "fixed is refused while the row is unchanged" || bad "fixed refused while the row is unchanged (exit $code)"
sed -i '' 's/use SQLite in memory/docker compose up postgres/' "$REPO/docs/ops/jobs.md"; syncvi ops/jobs.md
RV respond "$B" fixed --reason "row corrected" > "$WORK/review-20b.log" 2>&1 && ok "fixed is accepted once the row changed, though its label stays" || { bad "fixed accepted once the row changed"; cat "$WORK/review-20b.log"; }
printf '\n## Known problems {#known-problems}\n\n| # | Finding | Ticket |\n|---|---|---|\n| 1 | %s | IN-420 |\n' "$A" >> "$REPO/docs/index.md"
RV respond "$A" deferred --ticket IN-420 --by "the owner" --reason "later" > /dev/null 2>&1
RV auto > "$WORK/review-20c.log" 2>&1; code=$?
[ $code -eq 0 ] && has review-20c.log 'passed with 1 blocker(s) deferred to tickets (IN-420)' "a deferred point raised again under a new id keeps its answer and counts once" || { bad "a deferred point raised again keeps its answer (exit $code)"; cat "$WORK/review-20c.log"; }
grep -q "raised again; keeps the answer of $A" "$REPO"/astra-docs/reviews/*.md && ok "the report says which answer it kept" || bad "the report says which answer it kept"
G checkout -q HEAD -- docs/index.md; rm -rf "$REPO/docs/ops" "$REPO/$VI/ops"; setcfg review '{"codex":"off","claude":"off"}'

echo "21. a term map: terms used with no link to their definition, targets that do not exist"
mkdir -p "$REPO/$VI/guides"
printf -- '---\ntitle: Glossary\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\n## Hold window {#hold-window}\n\nThe days a payout waits. A hold window ends at midnight.\n\n## Settlement batch {#settlement-batch}\n\nPayouts sent together.\n\n## Rule P7 {#rule-p7}\n\nA payout over the limit waits for review.\n' > "$REPO/docs/reference/glossary.md"
printf -- '---\ntitle: Thuật ngữ\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\n## Thời gian giữ {#hold-window}\n\nSố ngày một khoản chi chờ.\n\n## Lô quyết toán {#settlement-batch}\n\nCác khoản chi gửi cùng nhau.\n\n## Luật P7 {#rule-p7}\n\nKhoản chi vượt hạn mức chờ duyệt.\n' > "$REPO/$VI/reference/glossary.md"
printf -- '---\ntitle: Payouts\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\n## Settlement batch timing {#timing}\n\nA payout waits for the hold window, then P7 applies. It joins a [settlement batch](../reference/glossary.md#settlement-batch). Code such as `Hold window` is not prose.\n' > "$REPO/docs/guides/payouts.md"
printf -- '---\ntitle: Khoản chi\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\n## Thời điểm lô quyết toán {#timing}\n\nKhoản chi chờ hết thời gian giữ, rồi áp dụng [P7](../reference/glossary.md#rule-p7). Nó vào một [lô quyết toán](../reference/glossary.md#settlement-batch).\n' > "$REPO/$VI/guides/payouts.md"
node "$PLUGIN/scripts/i18n.mjs" stamp reference/glossary.md guides/payouts.md --repo "$REPO" > /dev/null
setcfg terms '{"from":["reference/glossary.md"],"map":{"P7":"reference/glossary.md#rule-p7","P8":"reference/glossary.md#rule-p8","P9":"reference/gone.md#x"}}'
node "$PLUGIN/scripts/terms.mjs" --repo "$REPO" > "$WORK/terms.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "a term map with a target that does not exist fails (exit 1)" || bad "a term map with a target that does not exist fails (exit $code)"
has terms.log '[term-target] astra-docs.config.json  terms.map "P8" points to reference/glossary.md#rule-p8, which has no such anchor' "a map entry whose anchor is missing is reported"
has terms.log '[term-target] astra-docs.config.json  terms.map "P9" points to reference/gone.md, which is not a page' "a map entry whose page is missing is reported"
has terms.log 'warning: [term-unlinked] docs/guides/payouts.md:10  uses "hold window" with no link to its definition (reference/glossary.md#hold-window)' "a glossary term used with no link is a warning, whatever the case of its first letter"
has terms.log 'warning: [term-unlinked] docs/guides/payouts.md:10  uses "P7" with no link to its definition (reference/glossary.md#rule-p7)' "a mapped code used with no link is a warning"
hasnt terms.log '"settlement batch" with no link' "a term linked on the page is not reported, even when a heading uses it first"
hasnt terms.log '"Hold window"' "a term inside a code span is not a use"
hasnt terms.log 'docs/reference/glossary.md:' "the page that defines a term is not reported"
has terms.log "warning: [term-unlinked] $VI/guides/payouts.md:11  uses \"thời gian giữ\" with no link to its definition" "terms are read from the Vietnamese glossary for Vietnamese pages"
hasnt terms.log "$VI/guides/payouts.md:11  uses \"P7\"" "a code linked on the Vietnamese page is not reported"
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-21.log" 2>&1; code=$?
[ $code -eq 1 ] && has check-21.log '== terms: 2 problem(s)' "doc-check has a terms section that fails on a missing target" || bad "doc-check has a terms section that fails on a missing target (exit $code)"
has check-21.log 'warning: [term-unlinked]' "and lists the unlinked terms as warnings"
setcfg terms '{"from":["reference/glossary.md"],"map":{"P7":"reference/glossary.md#rule-p7","OP1":"index.md#open-points-1","E3":"reference/errors.md#ERR-3"}}'
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-21b.log" 2>&1
has check-21b.log '== terms: ok (6 term(s)' "a correct term map passes, unlinked uses stay warnings"
hasnt check-21b.log 'OP1' "a target on a numbered row (open points) is an anchor"
hasnt check-21b.log '"E3" points' "a target on a code row is an anchor"
mkdir -p "$REPO/docs/concepts" "$REPO/$VI/concepts"
printf -- '---\ntitle: Terms\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\n## Codes {#codes}\n\n### Batch window {#batch-window}\n\nWhen batches close.\n' > "$REPO/docs/concepts/terms.md"; syncvi concepts/terms.md
printf -- '---\ntitle: Notes\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\nThe codes are listed below. The batch window closes at noon.\n' > "$REPO/docs/concepts/notes.md"; syncvi concepts/notes.md
setcfg terms '{"from":["concepts/terms.md"]}'
node "$PLUGIN/scripts/terms.mjs" --repo "$REPO" > "$WORK/terms-group.log" 2>&1
hasnt terms-group.log 'uses "codes"' "a heading that groups glossary entries is not a term"
has terms-group.log 'docs/concepts/notes.md:8  uses "batch window"' "the entries under it are"
# A word with a second meaning: "release" (a held payout sent) also appears in "first release" (of the app).
printf -- '---\ntitle: Terms\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\n## Payouts {#payouts}\n\n### Release {#release}\n\nA held payout is sent.\n\n### Payout run (batch) {#payout-run}\n\nThe nightly job.\n' > "$REPO/docs/concepts/terms.md"; syncvi concepts/terms.md
printf -- '---\ntitle: Notes\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\nThe first release of the app came in May.\n\nAfter review, staff release the payout. The payout run starts at midnight.\n\nSee the [payout run](/concepts/terms/#payout-run).\n' > "$REPO/docs/concepts/notes.md"
printf -- '---\ntitle: History\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\nThe First Release of the app came in May.\n' > "$REPO/docs/concepts/history.md"; syncvi concepts/notes.md concepts/history.md
setcfg terms '{"from":["concepts/terms.md"],"ignore":{"release":["first release"]}}'
node "$PLUGIN/scripts/terms.mjs" --repo "$REPO" > "$WORK/terms-ignore.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "terms.ignore is accepted (exit 0)" || { bad "terms.ignore is accepted (exit $code)"; cat "$WORK/terms-ignore.log"; }
has terms-ignore.log 'docs/concepts/notes.md:10  uses "release"' "a use inside an ignored phrase does not count; the next use does"
hasnt terms-ignore.log 'docs/concepts/history.md' "a page with the term only inside an ignored phrase has no warning, whatever the case"
has terms-ignore.log 'uses "payout run" with no link' "a trailing parenthesis is not part of the term"
has terms-ignore.log 'links to it by site URL (/concepts/terms/#payout-run); link the file path (terms.md#payout-run)' "a link by site URL is named, with the file path to use"
setcfg terms '{"from":["concepts/terms.md"],"ignore":{"relase":["first release"],"release":["first edition"]}}'
node "$PLUGIN/scripts/terms.mjs" --repo "$REPO" > "$WORK/terms-ignore2.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "a wrong terms.ignore fails (exit 1)" || bad "a wrong terms.ignore fails (exit $code)"
has terms-ignore2.log 'terms.ignore names "relase", which is not a term' "an ignore key that is no term is reported"
has terms-ignore2.log 'terms.ignore "release": "first edition" does not contain the term' "an ignored phrase without its term is reported"
setcfg terms '{"from":["concepts/terms.md"],"map":{"PR":"concepts/terms.md#payout-run"}}'
printf -- '---\ntitle: Notes\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\nThe PR job and the payout run.\n' > "$REPO/docs/concepts/notes.md"; syncvi concepts/notes.md
node "$PLUGIN/scripts/terms.mjs" --repo "$REPO" > "$WORK/terms-alias.log" 2>&1
[ "$(grep -c 'docs/concepts/notes.md:8' "$WORK/terms-alias.log")" = 1 ] && ok "two names for one definition give one warning per page" || { bad "two names for one definition give one warning per page"; cat "$WORK/terms-alias.log"; }
# A glossary kept as tables under pinned group headings: the group headings are not terms, and the writer is told.
printf -- '---\ntitle: Terms\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\n## Payouts {#payouts}\n\n| Term | Meaning |\n|---|---|\n| Release | A held payout is sent |\n| Payout run | The nightly job |\n\n## Errors {#errors}\n\n| Code | Meaning |\n|---|---|\n| ERR-1 | Bad input |\n\n## Hold window {#hold-window}\n\nThe days a payout waits.\n\n| Day | Rule |\n|---|---|\n| 1 | Wait |\n' > "$REPO/docs/concepts/terms.md"; syncvi concepts/terms.md
printf -- '---\ntitle: Notes\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\nPayouts wait for the hold window.\n' > "$REPO/docs/concepts/notes.md"; syncvi concepts/notes.md
setcfg terms '{"from":["concepts/terms.md"]}'
node "$PLUGIN/scripts/terms.mjs" --repo "$REPO" > "$WORK/terms-table.log" 2>&1
has terms-table.log 'warning: [term-table] docs/concepts/terms.md:10  the table under "Payouts" lists terms that are not read as terms' "a table of terms under a heading is named"
hasnt terms-table.log 'uses "Payouts"' "and that heading is not taken as a term"
hasnt terms-table.log 'under "Errors"' "a code table is not a table of terms"
hasnt terms-table.log 'under "Hold window"' "a term whose definition goes on to a table is still a term"
has terms-table.log 'uses "hold window"' "and is matched"
rm -rf "$REPO/docs/concepts" "$REPO/$VI/concepts"
setcfg terms 'null'
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-21c.log" 2>&1
hasnt check-21c.log '== terms' "without terms there is no terms section"
rm -f "$REPO/docs/reference/glossary.md" "$REPO/$VI/reference/glossary.md" "$REPO/docs/guides/payouts.md" "$REPO/$VI/guides/payouts.md"

echo "21b. heading ids keep the underscores of a code span, as Docusaurus does"
mkdir -p "$REPO/docs/ops" "$REPO/$VI/ops"
printf -- '---\ntitle: Tables\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\n## `review_run` table (append-only) *(new)*\n\nRows.\n' > "$REPO/docs/ops/tables.md"
printf -- '---\ntitle: Bảng\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\n## Bảng `review_run` {#review_run-table-append-only-new}\n\nCác dòng.\n' > "$REPO/$VI/ops/tables.md"
node "$PLUGIN/scripts/i18n.mjs" stamp ops/tables.md --repo "$REPO" > /dev/null
node "$PLUGIN/scripts/i18n.mjs" status --repo "$REPO" > "$WORK/i18n-21b.log" 2>&1
hasnt i18n-21b.log 'ops/tables.md' "a translation pinned to the id Docusaurus gives a heading with a code span is not reported"
sed -i '' 's/{#review_run-table-append-only-new}/{#reviewrun-table-append-only-new}/' "$REPO/$VI/ops/tables.md"
node "$PLUGIN/scripts/i18n.mjs" status --repo "$REPO" > "$WORK/i18n-21c.log" 2>&1
has i18n-21c.log 'review_run-table-append-only-new' "a pin without the underscore is reported, naming the id Docusaurus gives"
# A pin may hold letters outside ASCII, as Docusaurus allows: the id is the pin, not a slug of it.
printf -- '---\ntitle: Decisions\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\n## DP-1 · Độ hạt của job: 1 job = 1 surface\n\nOne job per surface.\n\n## Worker {#worker-lớp-b}\n\nResumable.\n' > "$REPO/docs/ops/decisions.md"
printf -- '---\ntitle: Quyết định\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\n## DP-1 · Độ hạt của job {#dp-1--độ-hạt-của-job-1-job--1-surface}\n\nMỗi job một surface.\n\n## Worker {#worker-lớp-b}\n\nChạy tiếp được.\n' > "$REPO/$VI/ops/decisions.md"
node "$PLUGIN/scripts/i18n.mjs" stamp ops/decisions.md --repo "$REPO" > /dev/null
node "$PLUGIN/scripts/i18n.mjs" status --repo "$REPO" > "$WORK/i18n-21d.log" 2>&1
hasnt i18n-21d.log 'ops/decisions.md' "a pin with letters outside ASCII is read as the id, in both languages"
node --input-type=module -e "
import { headingText } from '$PLUGIN/scripts/i18n.mjs';
import { pagePath } from '$PLUGIN/templates/site/src/site-config.mjs';
import fs from 'node:fs';
console.log('heading', headingText('Values in [\\\`product/thresholds.md\\\`](product/thresholds.md)'));
const f = '$WORK/pp.md'; fs.writeFileSync(f, '---\\ntitle: x\\n---\\n');
for (const d of ['findings/2026-07-03-rank.md', 'dc/DC-X-001.md', '01-start/02-intro.md', 'guides/guides.md', 'v/1.2-notes.md']) console.log('path', d, pagePath(f, d));
" > "$WORK/paths-21b.log" 2>&1
has paths-21b.log 'heading Values in product/thresholds.md' "a heading's link counts once, by its text"
has paths-21b.log 'path findings/2026-07-03-rank.md /findings/2026-07-03-rank/' "a page URL keeps a date at the start of the file name"
has paths-21b.log 'path dc/DC-X-001.md /dc/DC-X-001/' "and a number at its end"
has paths-21b.log 'path 01-start/02-intro.md /start/intro/' "and drops number prefixes, as the site does"
has paths-21b.log 'path guides/guides.md /guides/' "a file named like its folder is the folder's page"
has paths-21b.log 'path v/1.2-notes.md /v/1.2-notes/' "a version at the start stays"
rm -rf "$REPO/docs/ops" "$REPO/$VI/ops"

echo "21c. Docusaurus 2 admonition titles"
mkdir -p "$REPO/docs/ops" "$REPO/$VI/ops"
printf -- '---\ntitle: Filters\nstatus: draft\nupdated: 2026-11-16\nowner: team\n---\n\n:::note Pre-filter\nRuns first.\n:::\n\n:::tip[Fine]\nA v3 title.\n:::\n\n:::caution\nNo title.\n:::\n\n```md\n:::note In a code block\n```\n' > "$REPO/docs/ops/filters.md"; syncvi ops/filters.md
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-21c.log" 2>&1; code=$?
[ $code -eq 1 ] && has check-21c.log '[admonition-title] docs/ops/filters.md:8  ":::note Pre-filter" is Docusaurus 2 syntax' "a Docusaurus 2 admonition title fails the check" || bad "a Docusaurus 2 admonition title fails the check (exit $code)"
hasnt check-21c.log 'filters.md:12' "a bracketed title passes"
hasnt check-21c.log 'In a code block' "an admonition inside a code block is not read"
rm -rf "$REPO/docs/ops" "$REPO/$VI/ops"

echo "22. translation coverage by sidebar group, reading-path pages first"
cp "$REPO/astra-docs.config.json" "$WORK/config.before-22"
setcfg i18n '{"source":"en","missing":"warn"}'
for p in guides/deploy.md reference/config.md explanation/refunds.md; do mv "$REPO/$VI/$p" "$WORK/vi-saved-$(echo $p | tr / _)"; done
node "$PLUGIN/scripts/check.mjs" --repo "$REPO" --no-build --no-review > "$WORK/check-22.log" 2>&1
has check-22.log '  coverage by group: ' "doc-check reports translation coverage by sidebar group"
has check-22.log 'guides 0/1' "with the count of translated pages per group"
has check-22.log 'explanation 1/2' "for each group"
has check-22.log '  reading path, not translated yet: guides/deploy.md, reference/config.md' "pages the home page links to are listed first"
hasnt check-22.log 'not translated yet: guides/deploy.md, reference/config.md, explanation' "a page the home page links to outside Read by role (an open point) is not in that list"
node "$PLUGIN/scripts/i18n.mjs" coverage --repo "$REPO" --pages 'reference/**' > "$WORK/coverage-22.log" 2>&1
has coverage-22.log 'reference/config.md  missing  reading path' "i18n.mjs coverage lists the pages a glob selects that need a translation"
hasnt coverage-22.log 'explanation/refunds.md' "and only those"
sed -i '' 's/^The nightly/The daily/; s/ten seconds/eleven seconds/' "$REPO/docs/reference/data.md"; printf '\nOne more line.\n' >> "$REPO/docs/reference/data.md"
node "$PLUGIN/scripts/i18n.mjs" coverage --repo "$REPO" --pages 'reference/**' > "$WORK/coverage-22b.log" 2>&1
has coverage-22b.log 'reference/data.md  stale' "and translations older than their original"
node "$PLUGIN/scripts/i18n.mjs" coverage --repo "$REPO" --pages 'reference/**' --json > "$WORK/coverage-22.json" 2>&1
has coverage-22.json '"page": "reference/config.md"' "with a JSON form for doc-write"
G checkout -q HEAD -- docs/reference/data.md
for p in guides/deploy.md reference/config.md explanation/refunds.md; do mv "$WORK/vi-saved-$(echo $p | tr / _)" "$REPO/$VI/$p"; done
cp "$WORK/config.before-22" "$REPO/astra-docs.config.json"

echo "23. two reviews started at once in one repo"
setcfg review '{"codex":"optional"}'; closeall
before=$(ls "$REPO"/astra-docs/reviews/*.json | wc -l | tr -d ' ')
n=$(calls); printf '{"summary":"clean","pages_reviewed":["docs/index.md"],"findings":[]}\n' > "$WORK/codex-out.json.$((n + 1))"; cp "$WORK/codex-out.json.$((n + 1))" "$WORK/codex-out.json.$((n + 2))"
FAKE_CODEX_SLEEP=3 RV run --pages index.md > "$WORK/review-23a.log" 2>&1 & pa=$!
sleep 1
FAKE_CODEX_SLEEP=3 RV run --pages guides/deploy.md > "$WORK/review-23b.log" 2>&1; cb=$?
wait $pa; ca=$?
[ $ca -eq 0 ] && ok "the first review runs" || { bad "the first review runs (exit $ca)"; cat "$WORK/review-23a.log"; }
[ $cb -eq 2 ] && has review-23b.log 'another review.mjs is running in this repository' "a second review started meanwhile stops and says why" || { bad "a second review started meanwhile stops (exit $cb)"; cat "$WORK/review-23b.log"; }
after=$(ls "$REPO"/astra-docs/reviews/*.json | wc -l | tr -d ' ')
[ "$after" = "$((before + 1))" ] && ok "only one review record was written" || bad "only one review record was written ($before -> $after)"
[ ! -e "$REPO/astra-docs/reviews/.lock" ] && ok "the lock is gone when the run ends" || bad "the lock is gone when the run ends"
closeall
printf '{"pid":999999,"command":"auto","started":"2026-11-16T00:00:00.000Z"}\n' > "$REPO/astra-docs/reviews/.lock"
RV run --pages index.md > "$WORK/review-23c.log" 2>&1 && ok "a lock left by a process that is gone does not block" || { bad "a lock left by a process that is gone does not block"; cat "$WORK/review-23c.log"; }
# No time limit: null or 0. A lock held by a live process is not taken over for its age then.
closeall; setcfg review '{"codex":"optional","timeoutMinutes":null}'
RV run --pages index.md > "$WORK/review-23d.log" 2>&1 && ok "timeoutMinutes null means no limit" || { bad "timeoutMinutes null means no limit"; cat "$WORK/review-23d.log"; }
closeall; setcfg review '{"codex":"optional","timeoutMinutes":0}'
printf '{"pid":%s,"command":"auto","started":"2026-11-16T00:00:00.000Z"}\n' "$$" > "$REPO/astra-docs/reviews/.lock"
RV run --pages index.md > "$WORK/review-23e.log" 2>&1; code=$?
[ $code -eq 2 ] && has review-23e.log 'another review.mjs is running' "with no limit, an old lock of a live process still holds" || { bad "with no limit, an old lock of a live process still holds (exit $code)"; cat "$WORK/review-23e.log"; }
rm -f "$REPO/astra-docs/reviews/.lock"
# A large set is sent in parts (pagesPerCall), and a call that fails is tried once more.
closeall; setcfg review '{"codex":"optional","pagesPerCall":2}'
n=$(calls)
printf '{"summary":"x","pages_reviewed":[],"findings":[{"page":"docs/guides/deploy.md","quote":"roll out a new version of the service","kind":"not-in-code","severity":"minor","problem":"p","evidence":"e"}]}\n' > "$WORK/codex-out.json.$((n + 1))"
printf '{"summary":"x","pages_reviewed":[],"findings":[]}\n' > "$WORK/codex-out.json.$((n + 2))"; cp "$WORK/codex-out.json.$((n + 2))" "$WORK/codex-out.json.$((n + 3))"
FAKE_CODEX_FAIL="$((n + 2))" RV run --pages index.md guides/deploy.md reference/config.md > "$WORK/review-23g.log" 2>&1; code=$?
[ $code -le 1 ] && ok "three pages, two per call, one failed call tried again: the review runs" || { bad "three pages in parts with a retry (exit $code)"; cat "$WORK/review-23g.log"; }
[ "$(calls)" = "$((n + 3))" ] && ok "that is two parts and one retry: three Codex calls" || bad "two parts and one retry: three Codex calls (got $(( $(calls) - n )))"
has review-23g.log 'part 2 of 2' "each call says which part it is"
has review-23g.log 'trying once more' "the retry is announced"
grep -lq '"page": "guides/deploy.md"' $(ls -t "$REPO"/astra-docs/reviews/*.json | head -1) && ok "a finding from the first part is kept" || bad "a finding from the first part is kept"
closeall; n=$(calls)
FAKE_CODEX_FAIL="$((n + 1)) $((n + 2))" RV run --pages index.md > "$WORK/review-23h.log" 2>&1; code=$?
[ $code -eq 2 ] && has review-23h.log 'Codex did not finish' "a call that fails twice stops the review" || { bad "a call that fails twice stops the review (exit $code)"; cat "$WORK/review-23h.log"; }
closeall
# The reasoning effort can be set per repo, so the shared ~/.codex/config.toml does not decide it.
closeall; setcfg review '{"codex":"optional","model":"m1","effort":"medium"}'
RV run --pages index.md > "$WORK/review-23i.log" 2>&1
grep -qF -- '-m m1 -c model_reasoning_effort="medium"' "$FAKE_CODEX_CALLS.args" && ok "review.effort is passed to codex exec" || { bad "review.effort is passed to codex exec"; cat "$FAKE_CODEX_CALLS.args"; }
has review-23i.log 'model m1, effort medium' "and named in the run log"
grep -qF '| m1, medium |' "$(ls -t "$REPO"/astra-docs/reviews/*.md | head -1)" && ok "and in the review record" || bad "and in the review record"
closeall; setcfg review '{"codex":"optional"}'
RV run --pages index.md > "$WORK/review-23j.log" 2>&1
grep -q 'model_reasoning_effort' "$FAKE_CODEX_CALLS.args" && bad "without review.effort no effort is passed" || ok "without review.effort no effort is passed"
closeall; setcfg review '{"codex":"optional","effort":"max"}'
RV gate > "$WORK/review-23k.log" 2>&1; code=$?
[ $code -eq 2 ] && has review-23k.log 'review.effort must be one of' "an unknown effort is refused" || { bad "an unknown effort is refused (exit $code)"; cat "$WORK/review-23k.log"; }
closeall
setcfg review '{"codex":"optional","timeoutMinutes":"long"}'
RV gate > "$WORK/review-23f.log" 2>&1; code=$?
[ $code -eq 2 ] && has review-23f.log 'timeoutMinutes must be' "a timeout that is not a number is refused" || { bad "a timeout that is not a number is refused (exit $code)"; cat "$WORK/review-23f.log"; }
closeall; setcfg review '{"codex":"off","claude":"off"}'

echo "24. Portal Home in sections: general, and one per system with the full set of kinds"
cp "$REPO/astra-docs.config.json" "$WORK/config.before-24"
cat > "$WORK/portal-24.json" <<'JSON'
{ "home": "/portal/",
  "sections": [
    { "id": "general", "title": { "en": "General", "vi": "Chung" } },
    { "id": "mobile", "title": "Mobile", "summary": { "en": "The app", "vi": "Ứng dụng" }, "system": true },
    { "id": "backend", "title": "Backend", "system": true },
    { "id": "web", "title": "Web", "system": true }
  ],
  "parts": [
    { "id": "docs", "section": "general", "title": "Docs Site", "href": "/", "status": "ready" },
    { "id": "app-wireframe", "section": "mobile", "kind": "wireframe", "href": "/wireframe-app.html", "status": "draft" },
    { "id": "app-docs", "section": "mobile", "kind": "docs", "href": "/mobile/", "status": "ready" },
    { "id": "app-api-notes", "section": "mobile", "title": "Push setup", "href": "/mobile/push/", "status": "ready" },
    { "id": "dash-wireframe", "section": "backend", "kind": "wireframe", "title": "Dashboard Wireframe", "href": "/wireframe-dashboard.html", "status": "draft" }
  ] }
JSON
setcfg portal "$(cat "$WORK/portal-24.json")"
node "$PLUGIN/scripts/portal.mjs" --repo "$REPO" > "$WORK/portal-24.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "a portal in sections passes" || { bad "a portal in sections passes (exit $code)"; cat "$WORK/portal-24.log"; }
has portal-24.log 'systems: mobile 2/6, backend 1/6, web 0/6' "the check says how many kinds each system has"
node --input-type=module -e "
import { loadConfig } from '$PLUGIN/templates/site/src/site-config.mjs';
import { renderPortalHome, portalNavItems } from '$PLUGIN/templates/site/src/portal.mjs';
const cfg = loadConfig('$REPO');
console.log(renderPortalHome(cfg, 'en'));
console.log('VI', renderPortalHome(cfg, 'vi'));
console.log('NAV', JSON.stringify(portalNavItems(cfg, 'en')));
" > "$WORK/home-24.html" 2>&1
order=$(grep -oE '<h2 class="section"[^>]*>[^<]+' "$WORK/home-24.html" | head -4 | sed 's/.*>//' | tr '\n' ',')
[ "$order" = "General,Mobile,Backend,Web," ] && ok "sections come in the order of the config; a system with no part yet is shown too" || bad "sections come in the order of the config (got $order)"
has home-24.html '<p class="section-summary">The app</p>' "a section can carry a summary"
mob=$(awk '/>Mobile</{f=1} />Backend</{exit} f' "$WORK/home-24.html" | grep -oE '<h3>[^<]+' | sed 's/<h3>//' | tr '\n' ',')
[ "$mob" = "Docs,Clickable Wireframe,Screen &#38; State Catalog,UX Explainer,Design Tokens,Design System,Push setup," ] && ok "a system shows every kind in a fixed order, then its other parts" || bad "a system shows every kind in a fixed order (got $mob)"
[ "$(awk '/>Backend</{f=1} />Web</{exit} f' "$WORK/home-24.html" | grep -c 'card off')" = 5 ] && ok "kinds a system lacks are Not yet cards" || bad "kinds a system lacks are Not yet cards"
has home-24.html '<h3>Dashboard Wireframe</h3>' "a part may name its kind its own way"
has home-24.html '<h3>Wireframe bấm thử</h3>' "kind names are translated"
has home-24.html '"value":"<span class=\"dropdown__link portal-menu-section\">Mobile</span>"' "the Project menu is grouped by section"
cat > "$WORK/portal-24b.json" <<'JSON'
{ "sections": [ { "id": "mobile", "title": "Mobile", "system": true }, { "id": "mobile", "title": "Again" } ],
  "parts": [
    { "id": "a", "section": "mobile", "kind": "wireframe", "href": "/a.html", "status": "draft" },
    { "id": "b", "section": "mobile", "kind": "wireframe", "href": "/b.html", "status": "draft" },
    { "id": "c", "section": "mobile", "kind": "storybook", "title": "C", "href": "/c.html", "status": "draft" },
    { "id": "d", "section": "nowhere", "title": "D", "href": "/d.html", "status": "draft" },
    { "id": "e", "title": "E", "href": "/e.html", "status": "draft" } ] }
JSON
setcfg portal "$(cat "$WORK/portal-24b.json")"
node "$PLUGIN/scripts/portal.mjs" --repo "$REPO" > "$WORK/portal-24b.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "a wrong portal in sections fails" || bad "a wrong portal in sections fails (exit $code)"
has portal-24b.log 'section "mobile" is declared twice' "a repeated section id is reported"
has portal-24b.log 'part "b": section "mobile" already has a wireframe (part "a")' "a kind twice in one system is reported"
has portal-24b.log 'part "c" has kind "storybook"; use docs, wireframe, catalog, explainer, tokens, design-system' "an unknown kind is reported"
has portal-24b.log 'part "d" names section "nowhere", which is not in portal.sections' "a part in an unknown section is reported"
has portal-24b.log 'part "e" has no section; with portal.sections every part names one' "a part without a section is reported"
cp "$WORK/config.before-24" "$REPO/astra-docs.config.json"

echo "25. A version on each Portal card: docsVersion on docs cards, a declared version elsewhere"
cp "$REPO/astra-docs.config.json" "$WORK/config.before-25"
setcfg docsVersion '"2.3"'
cat > "$WORK/portal-25.json" <<'JSON'
{ "home": "/portal/",
  "sections": [
    { "id": "general", "title": "General" },
    { "id": "mobile", "title": "Mobile", "system": true } ],
  "parts": [
    { "id": "docs", "section": "general", "title": "Docs Site", "href": "/docs/", "status": "ready" },
    { "id": "app-docs", "section": "mobile", "kind": "docs", "href": "/docs/mobile/", "status": "ready" },
    { "id": "app-wireframe", "section": "mobile", "kind": "wireframe", "href": "/wireframe-app.html", "status": "draft", "version": "0.4" },
    { "id": "old-docs", "section": "general", "title": "Old Docs", "href": "/archive/", "status": "ready" },
    { "id": "app-catalog", "section": "mobile", "kind": "catalog", "href": "/catalog.html", "status": "draft" },
    { "id": "app-tokens", "section": "mobile", "kind": "tokens", "href": "/tokens.html", "status": "ready", "version": "build 12" } ] }
JSON
setcfg portal "$(cat "$WORK/portal-25.json")"
node "$PLUGIN/scripts/portal.mjs" --repo "$REPO" > "$WORK/portal-25.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "a portal with versions passes" || { bad "a portal with versions passes (exit $code)"; cat "$WORK/portal-25.log"; }
node --input-type=module -e "
import { loadConfig } from '$PLUGIN/templates/site/src/site-config.mjs';
import { renderPortalHome } from '$PLUGIN/templates/site/src/portal.mjs';
const cfg = loadConfig('$REPO');
for (const l of ['en', 'vi']) console.log(renderPortalHome(cfg, l));
" > "$WORK/home-25.html" 2>&1
cardv() { grep "<h3>$1</h3>" "$WORK/home-25.html" | head -1 | grep -oE '<span class="version"[^>]*>[^<]*' | sed 's/.*>//'; }
[ "$(cardv 'Docs Site')" = "v2.3" ] && ok "the docs site card shows docsVersion" || bad "the docs site card shows docsVersion (got $(cardv 'Docs Site'))"
[ "$(cardv 'Docs')" = "v2.3" ] && ok "a system's docs card shows docsVersion" || bad "a system's docs card shows docsVersion (got $(cardv 'Docs'))"
[ "$(cardv 'Clickable Wireframe')" = "v0.4" ] && ok "a declared version is shown with a v" || bad "a declared version is shown with a v (got $(cardv 'Clickable Wireframe'))"
[ "$(cardv 'Design Tokens')" = "build 12" ] && ok "a version that is not a number is shown as written" || bad "a version that is not a number is shown as written (got $(cardv 'Design Tokens'))"
[ -z "$(cardv 'Screen &#38; State Catalog')" ] && ok "a part with no version shows none" || bad "a part with no version shows none"
[ -z "$(cardv 'Old Docs')" ] && ok "a part outside the docs site does not take docsVersion" || bad "a part outside the docs site does not take docsVersion"
[ -z "$(cardv 'Design System')" ] && ok "a Not yet card shows no version" || bad "a Not yet card shows no version"
has home-25.html 'title="Version">v0.4' "the version tag is named for a reader"
has home-25.html 'title="Phiên bản">v0.4' "the version tag is named in Vietnamese"
setcfg portal '{"parts":[{"id":"a","title":"A","href":"/a.html","status":"draft","version":""},{"id":"b","title":"B","href":"/b.html","status":"draft","version":{"x":1}}]}'
node "$PLUGIN/scripts/portal.mjs" --repo "$REPO" > "$WORK/portal-25b.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "a wrong version fails" || bad "a wrong version fails (exit $code)"
has portal-25b.log 'part "a" has version ""; use a text such as "1.2"' "an empty version is reported"
has portal-25b.log 'part "b" has version {"x":1}; use a text such as "1.2"' "a version that is not text is reported"
cp "$WORK/config.before-25" "$REPO/astra-docs.config.json"

echo "26. The Claude reviewer: the default when Codex is not turned on"
cp "$REPO/astra-docs.config.json" "$WORK/config.before-26"
ccalls() { cat "$FAKE_CLAUDE_CALLS" 2>/dev/null || echo 0; }
lastrec() { ls -t "$REPO"/astra-docs/reviews/*.md | head -1; }
cat > "$WORK/claude-out.json" <<'JSON'
{"summary":"fake","pages_reviewed":["docs/index.md"],"findings":[
 {"page":"docs/index.md","quote":"cancels and refunds customer orders","kind":"not-in-code","severity":"minor","problem":"Cancel is not in the code.","evidence":"internal/orders"}]}
JSON
export FAKE_CLAUDE_OUT="$WORK/claude-out.json"
closeall; setcfg review '{"claudeModel":"fable","claudeEffort":"high"}'
n=$(ccalls); nc=$(calls)
RV run --pages index.md > "$WORK/review-26a.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "with codex off by default, Claude reviews (exit 0, one minor finding)" || { bad "with codex off by default, Claude reviews (exit $code)"; cat "$WORK/review-26a.log"; }
[ "$(ccalls)" = "$((n + 1))" ] && ok "one Claude call" || bad "one Claude call (got $(( $(ccalls) - n )))"
[ "$(calls)" = "$nc" ] && ok "and no Codex call" || bad "and no Codex call"
args=$(cat "$FAKE_CLAUDE_CALLS.args")
case "$args" in *"-p --model fable --tools Read,Glob,Grep --setting-sources  --strict-mcp-config --disable-slash-commands --no-session-persistence --output-format stream-json --verbose --json-schema"*) ok "claude runs headless with read-only tools and no user or repo settings" ;; *) bad "claude runs headless with read-only tools (got: $args)" ;; esac
case "$args" in *"--effort high"*) ok "review.claudeEffort is passed as --effort" ;; *) bad "review.claudeEffort is passed as --effort" ;; esac
[ "$(cat "$FAKE_CLAUDE_CALLS.cwd")" = "$(cd "$REPO" && pwd -P)" ] || [ "$(cat "$FAKE_CLAUDE_CALLS.cwd")" = "$REPO" ] && ok "claude runs in the repository" || bad "claude runs in the repository (got $(cat "$FAKE_CLAUDE_CALLS.cwd"))"
grep -qF 'docs/index.md' "$FAKE_CLAUDE_CALLS.prompt" && ok "the prompt names the page" || bad "the prompt names the page"
has review-26a.log 'Calling Claude on 1 page(s), round 1 (model fable, effort high)' "the run log names the reviewer, model and effort"
grep -q '"id": "CL-' "$(ls -t "$REPO"/astra-docs/reviews/*.json | head -1)" && ok "Claude findings have CL- ids" || bad "Claude findings have CL- ids"
grep -qF '| claude | 1 | claude-fable-fake, high |' "$(lastrec)" && ok "the record names the reviewer and the model that ran" || { bad "the record names the reviewer and the model that ran"; tail -3 "$(lastrec)"; }
grep -qF '| 6010 / 300 | 0.25 |' "$(lastrec)" && ok "the record counts cached input and the cost" || { bad "the record counts cached input and the cost"; tail -2 "$(lastrec)"; }
grep -qF '# Claude review' "$(lastrec)" && ok "the record is titled Claude review" || bad "the record is titled Claude review"
grep -qF '"firstTurnInput": 4002' "$(ls -t "$REPO"/astra-docs/reviews/*.json | head -1)" && ok "the context of the first turn is recorded per call" || bad "the context of the first turn is recorded per call"
closeall; setcfg review '{}'
RV run --pages index.md > "$WORK/review-26b.log" 2>&1
args=$(cat "$FAKE_CLAUDE_CALLS.args")
case "$args" in *"--model sonnet "*) ok "the default Claude model is sonnet" ;; *) bad "the default Claude model is sonnet (got: $args)" ;; esac
case "$args" in *"--effort"*) bad "no effort is passed by default" ;; *) ok "no effort is passed by default" ;; esac
closeall; setcfg review '{"codex":"optional"}'; n=$(ccalls)
printf '{"summary":"clean","pages_reviewed":["docs/index.md"],"findings":[]}\n' > "$WORK/codex-out.json.$(( $(calls) + 1 ))"
RV run --pages index.md > "$WORK/review-26c.log" 2>&1
[ "$(ccalls)" = "$n" ] && has review-26c.log 'Calling Codex' "with review.codex on, Codex reviews instead of Claude" || bad "with review.codex on, Codex reviews instead of Claude"
closeall; setcfg review '{"claude":"required"}'
ASTRALER_DOC_CLAUDE=/nonexistent/claude expect 2 "claude required and missing: exit 2" RV run --pages index.md; has review.log 'the claude CLI was not found' "says the claude CLI is missing"
setcfg review '{}'
ASTRALER_DOC_CLAUDE=/nonexistent/claude expect 0 "claude optional and missing: exit 0" RV auto
closeall; n=$(ccalls)
FAKE_CLAUDE_FAIL="$((n + 1))" RV run --pages index.md > "$WORK/review-26d.log" 2>&1; code=$?
[ $code -eq 0 ] && has review-26d.log 'trying once more' "a failed Claude call is tried once more" || { bad "a failed Claude call is tried once more (exit $code)"; cat "$WORK/review-26d.log"; }
closeall; n=$(ccalls)
FAKE_CLAUDE_FAIL="$((n + 1)) $((n + 2))" RV run --pages index.md > "$WORK/review-26e.log" 2>&1; code=$?
[ $code -eq 2 ] && has review-26e.log 'Claude did not finish (error_during_execution: API Error: overloaded)' "a Claude call that fails twice stops the review and says why" || { bad "a Claude call that fails twice stops the review (exit $code)"; cat "$WORK/review-26e.log"; }
closeall; setcfg review '{"claudeModel":"gpt-6-astra"}'
expect 2 "a Codex model name for Claude is refused" RV gate; has review.log 'is not a Claude model' "and says which key is the Codex model"
setcfg review '{"claudeEffort":"minimal"}'
expect 2 "an effort Claude does not have is refused" RV gate; has review.log 'review.claudeEffort must be one of low, medium, high, xhigh, max' "and lists the efforts"
setcfg review '{"claude":"sometimes"}'
expect 2 "an unknown review.claude is refused" RV gate; has review.log 'review.claude must be "off", "optional" or "required"' "and lists the values"
setcfg review '{"codex":"off","claude":"off"}'
expect 2 "run with both reviewers off says so" RV run --pages index.md; has review.log 'review.claude and review.codex are both "off"' "and names both keys"
unset FAKE_CLAUDE_OUT
cp "$WORK/config.before-26" "$REPO/astra-docs.config.json"

echo "27. A page reviewed before goes with its changes; findings carry a confidence"
cp "$REPO/astra-docs.config.json" "$WORK/config.before-27"
closeall; setcfg review '{}'
RV run --pages index.md > "$WORK/review-27a.log" 2>&1 || { bad "a first review of index.md closes"; cat "$WORK/review-27a.log"; }
printf '\nThe service also exports invoices.\n' >> "$REPO/docs/index.md"
mkdir -p "$REPO/docs/guides"; printf -- '---\ntitle: Brand new\n---\n\nA page nobody reviewed.\n' > "$REPO/docs/guides/brand-new.md"
RV auto > "$WORK/review-27b.log" 2>&1
grep -A2 '^- docs/index.md$' "$FAKE_CLAUDE_CALLS.prompt" | grep -q 'scope: changes' && ok "a page reviewed before is sent with scope: changes" || { bad "a page reviewed before is sent with scope: changes"; grep -A2 'docs/index.md' "$FAKE_CLAUDE_CALLS.prompt" | head; }
grep -q '^## Changes since HEAD' "$FAKE_CLAUDE_CALLS.prompt" && grep -qF '+The service also exports invoices.' "$FAKE_CLAUDE_CALLS.prompt" && ok "its diff since review.base is in the prompt" || bad "its diff since review.base is in the prompt"
grep -A2 '^- docs/guides/brand-new.md$' "$FAKE_CLAUDE_CALLS.prompt" | grep -q 'scope: page' && ok "a page never reviewed is sent in full" || { bad "a page never reviewed is sent in full"; cat "$WORK/review-27b.log"; }
has review-27b.log 'Claude only, no cross-vendor pass' "the result says no second vendor looked"
closeall; setcfg review '{"scope":"pages"}'
printf '\nAnd credit notes.\n' >> "$REPO/docs/index.md"
RV auto > "$WORK/review-27c.log" 2>&1
grep -A2 '^- docs/index.md$' "$FAKE_CLAUDE_CALLS.prompt" | grep -q 'scope: page' && ! grep -q '^## Changes since' "$FAKE_CLAUDE_CALLS.prompt" && ok "review.scope pages sends every page in full" || bad "review.scope pages sends every page in full"
G checkout -q HEAD -- docs/index.md; rm -f "$REPO/docs/guides/brand-new.md"
cat > "$WORK/claude-out-27.json" <<'JSON'
{"summary":"fake","pages_reviewed":["docs/index.md"],"checked":"index.md: the role table matches the pages","findings":[
 {"page":"docs/index.md","quote":"cancels and refunds customer orders","kind":"not-in-code","severity":"minor","problem":"p","evidence":"e","confidence":0.7}]}
JSON
closeall; setcfg review '{}'
FAKE_CLAUDE_OUT="$WORK/claude-out-27.json" RV run --pages index.md > "$WORK/review-27d.log" 2>&1
grep -qF '(minor, not-in-code, round 1, confidence 0.7)' "$(lastrec)" && ok "a finding's confidence is in the record" || bad "a finding's confidence is in the record"
grep -qF '"checked": "index.md: the role table matches the pages"' "$(ls -t "$REPO"/astra-docs/reviews/*.json | head -1)" && ok "what the reviewer checked and found right is kept" || bad "what the reviewer checked and found right is kept"
grep -qF '"confidence"' "$PLUGIN/scripts/review-schema.json" && grep -qF '"checked"' "$PLUGIN/scripts/review-schema.json" && ok "the schema asks for confidence and checked" || bad "the schema asks for confidence and checked"
setcfg review '{"scope":"some"}'
expect 2 "an unknown review.scope is refused" RV gate; has review.log 'review.scope must be "changes" or "pages"' "and lists the values"
closeall
cp "$WORK/config.before-27" "$REPO/astra-docs.config.json"

echo "28. portal.accent colours the section titles; a system can hide its Not yet cards"
cp "$REPO/astra-docs.config.json" "$WORK/config.before-28"
cat > "$WORK/portal-28.json" <<'JSON'
{ "home": "/portal/", "accent": "#e64a2e",
  "sections": [
    { "id": "general", "title": "General" },
    { "id": "mobile", "title": "Mobile", "system": true },
    { "id": "dash", "title": "Dashboard", "system": true, "placeholders": false },
    { "id": "empty", "title": "Empty", "system": true, "placeholders": false } ],
  "parts": [
    { "id": "docs", "section": "general", "title": "Docs Site", "href": "/docs/", "status": "ready" },
    { "id": "dash-tokens", "section": "dash", "kind": "tokens", "title": "Dash Tokens", "href": "/dash-tokens.html", "status": "ready" },
    { "id": "dash-wireframe", "section": "dash", "kind": "wireframe", "title": "Dash Wireframe", "href": "/dash-wf.html", "status": "draft" },
    { "id": "dash-ds", "section": "dash", "kind": "design-system", "title": "Dash DS", "status": "not-yet" } ] }
JSON
setcfg portal "$(cat "$WORK/portal-28.json")"
node "$PLUGIN/scripts/portal.mjs" --repo "$REPO" > "$WORK/portal-28.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "a portal with an accent and placeholders false passes" || { bad "a portal with an accent and placeholders false passes (exit $code)"; cat "$WORK/portal-28.log"; }
! grep -q 'portal-accent-contrast' "$WORK/portal-28.log" && ok "an accent with enough contrast gives no warning" || bad "an accent with enough contrast gives no warning"
node --input-type=module -e "
import { loadConfig } from '$PLUGIN/templates/site/src/site-config.mjs';
import { renderPortalHome } from '$PLUGIN/templates/site/src/portal.mjs';
console.log(renderPortalHome(loadConfig('$REPO'), 'en'));
" > "$WORK/home-28.html" 2>&1
has home-28.html 'h2.section{color:#e64a2e}' "the accent colours the section titles"
has home-28.html 'a.card:hover{border-color:#e64a2e}' "and the card border on hover"
has home-28.html 'a.card:focus-visible{outline-color:#e64a2e}' "and the focus ring"
dash=$(awk '/<h2 class="section">Dashboard</,/<\/section>/' "$WORK/home-28.html")
[ "$(printf '%s\n' "$dash" | grep -o '<h3>[^<]*</h3>' | tr -d '\n')" = "<h3>Dash Wireframe</h3><h3>Dash Tokens</h3><h3>Dash DS</h3>" ] && ok "placeholders false shows only declared parts, in kind order" || { bad "placeholders false shows only declared parts, in kind order"; printf '%s\n' "$dash" | grep -o '<h3>[^<]*</h3>'; }
[ "$(awk '/<h2 class="section">Mobile</,/<\/section>/' "$WORK/home-28.html" | grep -c 'card off')" = "6" ] && ok "a system without the option still shows every kind as Not yet" || bad "a system without the option still shows every kind as Not yet"
! grep -q '<h2 class="section">Empty</h2>' "$WORK/home-28.html" && ok "a system with no parts and placeholders false is left out" || bad "a system with no parts and placeholders false is left out"
setcfg portal '{"accent":"#ffcc00","parts":[{"id":"a","title":"A","href":"/a.html","status":"draft"}]}'
node "$PLUGIN/scripts/portal.mjs" --repo "$REPO" > "$WORK/portal-28b.log" 2>&1; code=$?
[ $code -eq 0 ] && ok "a pale accent is only a warning" || bad "a pale accent is only a warning (exit $code)"
has portal-28b.log 'portal.accent #ffcc00 has 1.41:1 contrast' "a pale accent is warned about with its ratio"
setcfg portal '{"accent":"red","sections":[{"id":"g","title":"G","placeholders":false},{"id":"s","title":"S","system":"yes"}],"parts":[{"id":"a","section":"g","title":"A","href":"/a.html","status":"draft"}]}'
node "$PLUGIN/scripts/portal.mjs" --repo "$REPO" > "$WORK/portal-28c.log" 2>&1; code=$?
[ $code -eq 1 ] && ok "a wrong accent or section flag fails" || bad "a wrong accent or section flag fails (exit $code)"
has portal-28c.log 'portal.accent is "red"; use a hex colour such as "#e64a2e"' "an accent that is not hex is reported"
has portal-28c.log 'section "g" sets placeholders but is not a system' "placeholders outside a system is reported"
has portal-28c.log 'section "s" has system "yes"; use true or false' "a system flag that is not true or false is reported"
node --input-type=module -e "
import { loadConfig } from '$PLUGIN/templates/site/src/site-config.mjs';
import { renderPortalHome } from '$PLUGIN/templates/site/src/portal.mjs';
console.log(renderPortalHome(loadConfig('$REPO'), 'en'));
" > "$WORK/home-28c.html" 2>&1
! grep -q 'color:red' "$WORK/home-28c.html" && ok "an accent that is not hex never reaches the page" || bad "an accent that is not hex never reaches the page"
cp "$WORK/config.before-28" "$REPO/astra-docs.config.json"

echo
[ $fail -eq 0 ] && echo "ALL PASS (logs in $WORK)" || echo "FAILED (logs in $WORK)"
exit $fail
