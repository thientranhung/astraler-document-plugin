#!/usr/bin/env node
// doc-check: the harness a docs change must pass before it is called done.
//
//   node check.mjs [--repo <dir>] [--config <file>] [--no-build] [--no-drift] [--no-review] [--no-codex] [--json]
//
//   1. lint    source pages in both languages (frontmatter, bare tags, duplicate headings, links),
//              the profiles in the config, and the rules of the design (design.mjs) and mobile-dev
//              (mobile.mjs) and product (product.mjs) profiles when they are on
//      i18n    every page has a translation with the same headings, ids and codes, and is not stale;
//              with missing translations, coverage by sidebar group and the reading-path pages left
//      terms   with "terms" set: map targets exist, terms used with no link to their definition (terms.mjs)
//   2. build   docusaurus build; a failed build or any Docusaurus warning is an error
//   3. links   every internal link and #anchor in the built HTML, in both languages
//      llms    llms.txt and llms-full.txt exist per language and list exactly the published pages
//      version docsVersion is shown on the built home page; warns when pages changed and it was not bumped
//      portal  the parts in "portal", Portal Home, the UI map against the requirement pages and the names table
//   4. drift   docs vs code, only when drift.enabled is true in astra-docs.config.json
//   5. review  a separate reviewer (a Claude session, or Codex when review.codex is on) reviews changed pages
//              against the code; runs only when steps 1 to 4 are clean and a reviewer is on. See review.mjs.
//
//   --no-review skips step 5. --no-codex runs it without ever calling the reviewer: the check passes when
//   every changed page was already reviewed in its current form, and reports review-pending otherwise.
//
// Exit code: 0 clean, 1 problems found, 2 could not run (also: review required but its CLI missing).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { activeReviewer, loadConfig } from '../templates/site/src/site-config.mjs';
import { excludeMatcher, parseArgs, parsePage, publishedPages } from './lib/util.mjs';
import { lint, checkHome } from './lint.mjs';
import { checkFreshness } from './freshness.mjs';
import { checkLinks, checkLlms, checkCategoryLabels } from './check-links.mjs';
import { drift } from './drift.mjs';
import { checkI18n, coverage } from './i18n.mjs';
import { checkConfigProfiles } from './profiles.mjs';
import { checkDesign } from './design.mjs';
import { checkMobile } from './mobile.mjs';
import { checkProduct } from './product.mjs';
import { checkVersion } from './version.mjs';
import { checkPortal } from './portal.mjs';
import { checkTerms } from './terms.mjs';
import { fileURLToPath } from 'node:url';

const opt = parseArgs(process.argv.slice(2), ['no-build', 'no-drift', 'no-review', 'no-codex', 'json']);
let cfg;
try { cfg = loadConfig(opt.repo || process.cwd(), opt.config); } catch (e) { console.error(e.message); process.exit(2); }
if (!fs.existsSync(path.join(cfg.siteDirAbs, 'node_modules'))) {
  console.error(`${cfg.siteDir}/node_modules is missing. Run doc-init (or npm install in ${cfg.siteDir}).`);
  process.exit(2);
}
const isExcluded = excludeMatcher(cfg);
const log = opt.json ? () => {} : (s) => console.log(s);
const all = [];
const section = (name, problems, note = '') => {
  log(`\n== ${name}: ${problems.length ? `${problems.length} problem(s)` : 'ok'}${note}`);
  for (const p of problems) log(`  [${p.rule}] ${p.file}${p.line ? `:${p.line}` : ''}  ${p.message}`);
  all.push(...problems.map((p) => ({ step: name, ...p })));
};

let translations = '';
section('lint', [...checkConfigProfiles(cfg), ...lint(cfg, isExcluded)]);
for (const w of [...checkHome(cfg, isExcluded), ...checkFreshness(cfg, isExcluded)]) log(`  warning: [${w.rule}] ${w.file}${w.line ? `:${w.line}` : ''}  ${w.message}`);
// Each role profile that has rules gets its own section, so a clean run still shows that its rules ran.
for (const [name, run] of [['design', checkDesign], ['mobile-dev', checkMobile], ['product', checkProduct]]) {
  const r = run(cfg, isExcluded);
  if (r) section(name, r, ` (${r.stats})`);
}
{
  const r = checkI18n(cfg, isExcluded);
  section('i18n', r.problems, ` (${r.summary})`);
  for (const w of r.warnings) log(`  warning: [${w.rule}] ${w.file}  ${w.message}`);
  for (const n of r.notes) log(`  warning: ${n}`);
  if (cfg.i18n.missing === 'warn') translations = `; translations: ${r.translated}/${r.total} pages`;
  if (r.translated < r.total) {
    const c = coverage(cfg, isExcluded, r);
    log(`  coverage by group: ${c.groups.map((g) => `${g.label} ${g.translated}/${g.total}`).join(', ')}`);
    const left = c.pages.filter((p) => p.readingPath && p.state === 'missing').map((p) => p.page);
    if (left.length) log(`  reading path, not translated yet: ${left.join(', ')}`);
  }
}
{
  const r = checkTerms(cfg, isExcluded);
  if (r) {
    section('terms', r.problems, ` (${r.summary})`);
    for (const w of r.warnings) log(`  warning: [${w.rule}] ${w.file}  ${w.message}`);
  }
}

let built = fs.existsSync(path.join(cfg.siteDirAbs, 'build'));
if (!opt['no-build']) {
  const r = spawnSync('npm', ['run', 'build', '--silent'], { cwd: cfg.siteDirAbs, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' } });
  const out = `${r.stdout || ''}\n${r.stderr || ''}`.replace(/\x1b\[[0-9;]*m/g, '');
  const problems = [];
  // A Docusaurus message runs from its [WARNING]/[ERROR] tag to the next tagged line.
  const blocks = out.split(/\n(?=\[(?:WARNING|ERROR|INFO|SUCCESS)\])/);
  for (const b of blocks) {
    const m = /^\[(WARNING|ERROR)\]\s*([\s\S]*)$/.exec(b.trim());
    if (!m) continue;
    // Stack frames are dropped so the cause ("[cause]: Error: ...") stays in view.
    const text = m[2].split('\n').map((l) => l.trim()).filter((l) => l && !/^\(node:\d+\)|^\(Use `node |^at |^\}$/.test(l)).slice(0, 12).join(' | ');
    problems.push({ rule: m[1] === 'ERROR' ? 'build-error' : 'build-warning', file: cfg.siteDir, line: 0, message: text });
  }
  built = r.status === 0;
  if (!built && !problems.some((p) => p.rule === 'build-error')) {
    problems.push({ rule: 'build-error', file: cfg.siteDir, line: 0, message: `build exited with ${r.status}: ${out.trim().split('\n').slice(-12).join(' | ')}` });
  }
  section('build', problems);
}

if (built) {
  const r = checkLinks(cfg);
  if (Array.isArray(r)) section('links', r);
  else section('links', r.problems, ` (${r.pageCount} pages)`);
  // Pages with draft: true are left out of a production build.
  const built = publishedPages(cfg, isExcluded).filter((p) => parsePage(fs.readFileSync(path.join(cfg.sourceDir, p), 'utf8')).frontmatter.draft !== 'true');
  section('llms', checkLlms(cfg, built.length));
  for (const w of checkCategoryLabels(cfg)) log(`  warning: [${w.rule}] ${w.file}  ${w.message}`);
} else {
  log('\n== links: skipped, there is no build to read');
}

// The version of the documentation set, only when docsVersion is set. Stamp findings are warnings: a
// wording fix need not wait for a version bump. The label missing from a built page is an error.
{
  const r = checkVersion(cfg, isExcluded, built);
  if (r) {
    section('version', r.problems, ` (${r.summary})`);
    for (const w of r.warnings) log(`  warning: [${w.rule}] ${w.file}  ${w.message}`);
  }
}
// Astra Project Portal, only when "portal" is set: the parts, Portal Home, the UI map against the
// requirement pages and the names table. See portal.mjs.
{
  const r = checkPortal(cfg, isExcluded, built);
  if (r) {
    section('portal', r.problems, ` (${r.summary})`);
    for (const w of r.warnings) log(`  warning: [${w.rule}] ${w.file}  ${w.message}`);
  }
}

if (cfg.drift.enabled && !opt['no-drift']) {
  const r = drift(cfg);
  section('drift', r.problems, ` (${r.summary})`);
  for (const w of r.warnings) log(`  note: ${w}`);
} else if (!cfg.drift.enabled) {
  log('\n== drift: off (set drift.enabled in astra-docs.config.json)');
}

// The model review costs quota, so it runs last and only on a mechanically clean tree.
let review = 'off';
const reviewerName = activeReviewer(cfg);
if (reviewerName) {
  if (opt['no-review']) {
    review = 'not run (--no-review)';
    // With "required", skipping the review cannot count as a clean check.
    if (cfg.review[reviewerName] === 'required' && !all.length) section('review', [{ rule: 'review-required', file: path.basename(cfg.configFile), line: 0, message: `review.${reviewerName} is "required" and the review was skipped with --no-review; run the check without the flag` }]);
  }
  // Translations do not block the review of the originals: translating after the review means translating once.
  else if (all.some((p) => !p.rule.startsWith('translation-'))) review = 'not run, the checks above have to pass first';
  else {
    const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review.mjs');
    const r = spawnSync(process.execPath, [script, 'auto', '--config', cfg.configFile, '--json', ...(opt['no-codex'] ? ['--no-codex'] : [])], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] });
    let res;
    try { res = JSON.parse(r.stdout); } catch { res = { status: 'error', summary: (r.stdout || 'review failed').trim(), problems: [], notes: [] }; }
    if (res.status === 'error') {
      log(`\n== review: could not run\n  ${res.summary}`);
      if (opt.json) console.log(JSON.stringify({ ok: false, review: res.summary, problems: all }, null, 2));
      else console.log(`\ndoc-check: mechanical checks clean, review could not run`);
      process.exit(2);
    }
    section('review', res.problems, ` (${res.summary})`);
    for (const n of res.notes) log(`  note: ${n}`);
    if (res.report) log(`  report: ${res.report}`);
    review = res.status === 'skipped' ? `NOT REVIEWED, ${res.summary}` : res.summary;
  }
}

if (opt.json) console.log(JSON.stringify({ ok: all.length === 0, review, translations: translations.replace(/^; translations: /, ''), problems: all }, null, 2));
else {
  // The last line names the failing rules, so it still tells the truth when the output is cut short.
  const counts = new Map();
  for (const p of all) counts.set(p.rule, (counts.get(p.rule) || 0) + 1);
  const rules = [...counts].map(([r, n]) => `${r} x${n}`).join(', ');
  console.log(`\ndoc-check: ${all.length ? `${all.length} problem(s): ${rules}` : 'clean'} (review: ${review}${translations})`);
}
process.exit(all.length ? 1 : 0);
