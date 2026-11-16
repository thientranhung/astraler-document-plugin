// Term map: project terms and short codes (rule ids, signal names) tied to the place that defines them,
// so a reader can click a term to read what it means. Set "terms" in astra-docs.config.json:
//
//   "terms": {
//     "from": ["reference/glossary.md"],               pages whose deepest headings with a pinned id define
//                                                      terms (the heading text is the term; shallower
//                                                      headings group them), and whose table rows
//                                                      with a row id (rowIdPattern) define codes
//     "map": { "P7": "reference/rules.md#rule-p7" }    more terms or codes, or a different target
//   }
//
// Rules:
//   term-target     (error)   a map entry points to a page that does not exist, or to an anchor the page
//                             does not have in one of the languages
//   term-unlinked   (warning) a page uses a term in its prose and has no link to the term's definition;
//                             link the first use. Code spans, code blocks and headings are not uses, nor is
//                             the page that defines the term. A term with a lower-case letter matches
//                             whatever the case of its first letter; a code matches as written.
// Each language is read on its own: a Vietnamese page is checked against the terms of the Vietnamese
// pages in "from" (same anchors, translated headings) and the map.
//
//   node terms.mjs [--repo <dir>] [--config <file>]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyLink, loadConfig } from '../templates/site/src/site-config.mjs';
import { headingsOf } from './i18n.mjs';
import { excludeMatcher, parseArgs, parsePage, publishedPages, toPosix } from './lib/util.mjs';

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Anchors a page has: pinned and generated heading ids, and the row ids the site gives table rows
// (src/rehype-row-ids.mjs): a code in the first cell, or a number in a table whose first header is "#",
// made from the nearest h2 or h3 by numberedRowIds.
function anchorsOf(cfg, file) {
  const headings = headingsOf(cfg, file);
  const ids = new Set(headings.map((h) => h.id));
  const byLine = new Map(headings.map((h) => [h.line, h]));
  const rowId = new RegExp(cfg.rowIdPattern);
  const nr = cfg.numberedRowIds;
  const headingRe = nr ? new RegExp(nr.heading || '^(.*)$') : null;
  const format = nr ? nr.format || '{base}-{n}' : '';
  let base = null;
  let inTable = false;
  let numbered = false;
  let header = false;
  for (const l of parsePage(fs.readFileSync(file, 'utf8')).body) {
    const h = byLine.get(l.n);
    if (h && (h.level === 2 || h.level === 3)) { const m = headingRe && headingRe.exec(h.id); base = m ? (m[1] ?? m[0]) : null; }
    const m = !l.code && /^\s*\|\s*([^|]*?)\s*\|/.exec(l.raw);
    if (!m) { inTable = false; continue; }
    const first = m[1].replace(/[`*]/g, '').trim();
    if (!inTable) { inTable = true; header = true; numbered = first === '#'; continue; }
    if (header) { header = false; if (/^:?-+:?$/.test(first)) continue; }
    if (rowId.test(first)) ids.add(first);
    else if (numbered && base && /^\d+$/.test(first)) ids.add(format.replaceAll('{base}', base).replaceAll('{n}', first));
  }
  return ids;
}

// The terms of one language: term -> { page, anchor }.
function termsOf(cfg, isExcluded, locale) {
  const t = cfg.terms;
  const dir = cfg.localeDirs[locale];
  const out = new Map();
  const rowId = new RegExp(cfg.rowIdPattern);
  for (const rel of t.from || []) {
    const file = path.join(dir, rel);
    if (!fs.existsSync(file)) continue;
    // Glossary entries are the deepest headings below the title: on a page with ### entries grouped under
    // ## headings, the ## headings ("Orders", "Codes") are groups, not terms.
    const hs = headingsOf(cfg, file).filter((h) => h.level > 1 && h.pinned && h.text);
    const level = Math.max(0, ...hs.map((h) => h.level));
    for (const h of hs) if (h.level === level) out.set(h.text, { page: rel, anchor: h.id });
    for (const l of parsePage(fs.readFileSync(file, 'utf8')).body) {
      const m = !l.code && /^\s*\|\s*([^|]+?)\s*\|/.exec(l.raw);
      const code = m && m[1].replace(/`/g, '');
      if (code && rowId.test(code)) out.set(code, { page: rel, anchor: code });
    }
  }
  for (const [term, target] of Object.entries(t.map || {})) {
    const [page, anchor = ''] = String(target).split('#');
    out.set(term, { page, anchor });
  }
  return out;
}

const matcher = (term) => {
  const lower = /\p{Ll}/u.test(term);
  const head = lower ? `[${escRe(term[0].toLowerCase())}${escRe(term[0].toUpperCase())}]${escRe(term.slice(1))}` : escRe(term);
  return new RegExp(`(?<![\\p{L}\\p{N}_-])${head}(?![\\p{L}\\p{N}_-])`, 'u');
};

export function checkTerms(cfg, isExcluded) {
  const t = cfg.terms;
  if (!t) return null;
  const problems = [];
  const warnings = [];
  const cfgShown = path.basename(cfg.configFile);
  // Map targets exist in every language that has the page.
  for (const [term, target] of Object.entries(t.map || {})) {
    const [page, anchor] = String(target).split('#');
    const files = Object.values(cfg.localeDirs).map((d) => path.join(d, page)).filter((f) => fs.existsSync(f));
    if (!fs.existsSync(path.join(cfg.sourceDir, page)) || isExcluded(page)) { problems.push({ rule: 'term-target', file: cfgShown, line: 0, message: `terms.map "${term}" points to ${page}, which is not a page` }); continue; }
    if (anchor && files.some((f) => !anchorsOf(cfg, f).has(anchor))) problems.push({ rule: 'term-target', file: cfgShown, line: 0, message: `terms.map "${term}" points to ${target}, which has no such anchor${files.length > 1 ? ' in every language' : ''}` });
  }
  for (const rel of t.from || []) {
    if (!fs.existsSync(path.join(cfg.sourceDir, rel))) problems.push({ rule: 'term-target', file: cfgShown, line: 0, message: `terms.from names ${rel}, which is not a page` });
  }
  let termCount = 0;
  let pagesWith = 0;
  for (const locale of Object.keys(cfg.localeDirs)) {
    const dir = cfg.localeDirs[locale];
    const terms = [...termsOf(cfg, isExcluded, locale)].map(([term, target]) => ({ term, target, re: matcher(term) }));
    if (locale === cfg.i18n.source) termCount = terms.length;
    for (const rel of publishedPages(cfg, isExcluded, dir)) {
      const file = path.join(dir, rel);
      const { body } = parsePage(fs.readFileSync(file, 'utf8'));
      const linked = new Set();
      for (const l of body) {
        if (l.code) continue;
        for (const m of l.prose.matchAll(/(?<!!)\[[^\]]*\]\(\s*<?([^)\s>]+)/g)) {
          const c = classifyLink(cfg, isExcluded, file, m[1]);
          if (c.kind === 'inside') linked.add(`${c.docPath}${c.suffix.split('?')[0]}`);
          else if (m[1].startsWith('#')) linked.add(`${rel}${m[1]}`);
        }
      }
      let any = false;
      for (const { term, target, re } of terms) {
        if (target.page === rel) continue;
        const key = `${target.page}${target.anchor ? `#${target.anchor}` : ''}`;
        if (linked.has(key)) continue;
        // Prose without headings and without link text-and-URL: a linked mention is a link, not a use.
        const use = body.find((l) => !l.code && !/^\s*#{1,6}\s/.test(l.raw) && re.test(l.prose.replace(/\[[^\]]*\]\([^)]*\)/g, ' ')));
        if (!use) continue;
        const found = re.exec(use.prose.replace(/\[[^\]]*\]\([^)]*\)/g, ' '))[0];
        warnings.push({ rule: 'term-unlinked', file: `${toPosix(path.relative(cfg.repoRoot, file))}:${use.n}`, line: use.n, message: `uses "${found}" with no link to its definition (${key}); link the first use` });
        any = true;
      }
      if (any) pagesWith++;
    }
  }
  return { problems, warnings, summary: `${termCount} term(s) from ${(t.from || []).length} page(s) and the map; ${pagesWith} page(s) use a term with no link to it` };
}

function main() {
  const opt = parseArgs(process.argv.slice(2));
  let cfg;
  try { cfg = loadConfig(opt.repo || process.cwd(), opt.config); } catch (e) { console.error(e.message); process.exit(2); }
  const r = checkTerms(cfg, excludeMatcher(cfg));
  if (!r) { console.log('terms is not set in the config'); process.exit(0); }
  console.log(`terms: ${r.problems.length ? `${r.problems.length} problem(s)` : 'ok'} (${r.summary})`);
  for (const x of r.problems) console.log(`  [${x.rule}] ${x.file}  ${x.message}`);
  for (const w of r.warnings) console.log(`  warning: [${w.rule}] ${w.file}  ${w.message}`);
  process.exit(r.problems.length ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
