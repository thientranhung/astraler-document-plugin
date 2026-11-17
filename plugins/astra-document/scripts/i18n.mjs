#!/usr/bin/env node
// Bilingual checks. Every page exists in English and Vietnamese; i18n.source in the config says
// which one is the original, and the other is its translation.
//
//   node i18n.mjs status                    list what the checks find (what doc-check runs)
//   node i18n.mjs coverage [--pages <globs>] pages that need a translation (missing or stale), reading-path
//                                           pages first, and the count per sidebar group
//   node i18n.mjs stamp <page>... | --all   write source_sha256 into the translation's frontmatter,
//                                           after the translation has been brought up to date
//   common: [--repo <dir>] [--config <file>] [--json]
//
// Rules, each reported on the translation file:
//   translation-missing   original page without a translation
//   translation-orphan    translation without an original (Docusaurus does not build a page that
//                         is missing from the default language, so it would silently vanish)
//   translation-headings  number or level of headings differs from the original
//   translation-anchor    a heading's id differs from the original heading at the same position.
//                         An unpinned translated heading gets an id made from its own words, so a
//                         link to #the-original-id lands nowhere in that language, without any
//                         build warning. The fix is to pin the original's id: ## Tiêu đề {#the-original-id}
//   translation-stale     source_sha256 is missing or differs from the hash of the original's body
//   translation-codes     a code (ERR-12, ADR-3) in the original is absent from the translation
//   translation-markers   the open-point marker appears a different number of times in the two
//                         languages: (to confirm) in English, (cần chốt) in Vietnamese
//
// The hash covers the original's body plus title, sidebar_label and description. Changing
// status, updated or owner does not make a translation stale.
//
// i18n.missing: "warn" is for a repo that is still being translated. translation-missing becomes
// a warning for pages that are unchanged against i18n.base in git (the main branch, set by init); a new or changed page without
// a translation is still an error. Outside git every missing translation is a warning. Every other
// rule stays an error for pages that do have a translation.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { loadConfig, classifyLink } from '../templates/site/src/site-config.mjs';
import { changedPages, git } from './review.mjs';
import { excludeMatcher, makeMatcher, parseArgs, parsePage, publishedPages, toPosix } from './lib/util.mjs';

const bodyOf = (text) => text.replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---\n*/, '').trim();
// What a translation is a translation of: the body and the frontmatter a reader sees.
const HASHED_KEYS = ['title', 'sidebar_label', 'description'];
// An open-point marker: the opening words, then ")", ";", ":", "," or a space before any note.
export const MARKER_EN = /\(to confirm(?=[)\s;:,])/gi;
export const MARKER_VI = /\(cần chốt(?=[)\s;:,])/gi;

export function sourceHash(file) {
  const text = fs.readFileSync(file, 'utf8');
  const fm = parsePage(text.replace(/\r\n/g, '\n')).frontmatter;
  const head = HASHED_KEYS.filter((k) => fm[k]).map((k) => `${k}: ${fm[k]}\n`).join('');
  return crypto.createHash('sha256').update(`${head}\n${bodyOf(text)}`).digest('hex');
}

// Docusaurus' own slugger when the site is installed, so ids match what the build produces.
function makeSlugger(cfg) {
  try {
    return createRequire(path.join(cfg.siteDirAbs, 'package.json'))('@docusaurus/utils').createSlugger();
  } catch {
    const seen = new Map();
    return { slug(text) {
      const base = text.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      return n ? `${base}-${n}` : base;
    } };
  }
}

// The text of a heading as the build renders it, which is what its id is made from: link text without
// the URL, emphasis markers dropped, code spans kept as written (an underscore in `review_run` stays,
// as it does in Docusaurus; only an underscore that marks emphasis goes).
export function headingText(raw) {
  // Links first: their text may hold a code span ([`a_b.md`](a_b.md)).
  return raw.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').split(/(`+[^`]*`+)/).map((part, i) => {
    if (i % 2) return part.replace(/^`+|`+$/g, '');
    return part.replace(/\*/g, '')
      .replace(/(^|[^\p{L}\p{N}])_+(?=\S)/gu, '$1').replace(/(\S)_+(?=[^\p{L}\p{N}]|$)/gu, '$1');
  }).join('').trim();
}

// Headings of a page in order, each with the id the build will give it.
export function headingsOf(cfg, file) {
  const slugger = makeSlugger(cfg);
  const out = [];
  for (const l of parsePage(fs.readFileSync(file, 'utf8')).body) {
    if (l.code) continue;
    const h = /^(#{1,6})\s+(.*?)\s*$/.exec(l.raw);
    if (!h) continue;
    const pin = /\s*\{#([^{}]+)\}$/.exec(h[2]);
    const text = headingText(pin ? h[2].slice(0, pin.index) : h[2]);
    out.push({ level: h[1].length, text, pinned: Boolean(pin), id: pin ? pin[1].trim() : slugger.slug(text), line: l.n });
  }
  return out;
}

export function checkI18n(cfg, isExcluded) {
  const problems = [];
  const warnings = [];
  const notes = [];
  let translated = 0;
  const originals = publishedPages(cfg, isExcluded, cfg.originalDir);
  const translations = new Set(publishedPages(cfg, isExcluded, cfg.translationDir));
  const codeRe = new RegExp(`(?<![\\w-])(?:${cfg.rowIdPattern.replace(/^\^|\$$/g, '')})(?![\\w-])`, 'g');
  const shown = (p) => `${cfg.translationRel}/${p}`;
  const warn = cfg.i18n.missing === 'warn';
  // Pages that are new or changed against i18n.base (untracked files included).
  let changed = null;
  if (warn) {
    // i18n.base is usually the main branch, so a page stays "new" after it is committed on a
    // working branch. A ref that does not exist (deleted branch, shallow clone) falls back to HEAD.
    let base = cfg.i18n.base;
    if (base !== 'HEAD' && git(cfg, ['rev-parse', '--is-inside-work-tree']) !== null && git(cfg, ['rev-parse', '--verify', '--quiet', `${base}^{commit}`]) === null) {
      notes.push(`i18n.base "${base}" does not exist in this repository; comparing with HEAD instead`);
      base = 'HEAD';
    }
    const list = changedPages(cfg, originals, base);
    if (list === null) notes.push('not a git repository, so new pages cannot be told from old ones: every missing translation is only a warning');
    else changed = new Set(list);
  }
  // With Vietnamese as the original, a page without an English file is not built: find who links to it.
  const linkedFrom = new Map();
  if (cfg.originalLocale === 'vi') {
    const unbuilt = new Set(originals.filter((p) => !translations.has(p)));
    for (const [dir, rel] of [[cfg.originalDir, cfg.originalRel], [cfg.translationDir, cfg.translationRel]]) {
      for (const p of publishedPages(cfg, isExcluded, dir)) {
        if (unbuilt.has(p)) continue;
        const file = path.join(dir, p);
        for (const l of parsePage(fs.readFileSync(file, 'utf8')).body) {
          if (l.code) continue;
          for (const m of l.prose.matchAll(/(?<!!)\[[^\]]*\]\(\s*<?([^)\s>]+)/g)) {
            const c = classifyLink(cfg, isExcluded, file, m[1]);
            if (c.kind === 'inside' && unbuilt.has(c.docPath)) linkedFrom.set(c.docPath, [...(linkedFrom.get(c.docPath) || []), `${rel}/${p}:${l.n}`]);
          }
        }
      }
    }
  }

  for (const page of originals) {
    const add = (rule, line, message) => problems.push({ rule, file: shown(page), line, message });
    const orig = path.join(cfg.originalDir, page);
    const tran = path.join(cfg.translationDir, page);
    if (!translations.has(page)) {
      let message = `${cfg.originalRel}/${page} has no ${cfg.translationLocale} translation`;
      if (cfg.originalLocale === 'vi') {
        const from = linkedFrom.get(page) || [];
        message += `; the site builds only pages that exist in English, so this page is not published in either language. ${from.length ? `Links to it are broken: ${from.join(', ')}` : 'Nothing links to it'}`;
      }
      // In transition mode only pages that were already there and have not been touched may wait.
      const isNew = warn && changed && changed.has(page);
      if (isNew) message += '. It is new or changed, so it needs a translation now (only untouched older pages may wait while i18n.missing is "warn")';
      (warn && !isNew ? warnings : problems).push({ rule: 'translation-missing', file: shown(page), line: 0, message });
      continue;
    }
    translated++;
    translations.delete(page);
    const tranText = fs.readFileSync(tran, 'utf8');

    const stamped = parsePage(tranText).frontmatter.source_sha256;
    if (!stamped) add('translation-stale', 1, 'frontmatter has no source_sha256; bring the translation up to date, then run i18n.mjs stamp');
    else if (stamped !== sourceHash(orig)) add('translation-stale', 1, `${cfg.originalRel}/${page} changed after this translation was made; update the translation, then run i18n.mjs stamp`);

    const a = headingsOf(cfg, orig);
    const b = headingsOf(cfg, tran);
    if (a.length !== b.length) {
      add('translation-headings', 0, `has ${b.length} heading(s), the original has ${a.length}; the two must have the same headings in the same order`);
    } else {
      a.forEach((h, i) => {
        const t = b[i];
        if (h.level !== t.level) add('translation-headings', t.line, `heading "${t.text}" is level ${t.level}, the original "${h.text}" is level ${h.level}`);
        else if (h.id !== t.id) add('translation-anchor', t.line, `heading "${t.text}" gets the id "${t.id}", the original is "${h.id}"; pin it: {#${h.id}}`);
      });
    }

    // Open points are marked (to confirm) in English and (cần chốt) in Vietnamese; one for one.
    const count = (file, re) => (bodyOf(fs.readFileSync(file, 'utf8')).match(re) || []).length;
    // A marker may carry a note: "(to confirm: proposal 200 MB)", "(cần chốt; đề xuất 200 MB)", "(cần chốt số)".
    const en = count(path.join(cfg.localeDirs.en, page), MARKER_EN);
    const vi = count(path.join(cfg.localeDirs.vi, page), MARKER_VI);
    if (en !== vi) add('translation-markers', 0, `the English page has ${en} open-point markers and the Vietnamese page has ${vi}; every open point is marked in both, starting with "(to confirm" in English and "(cần chốt" in Vietnamese, optionally followed by a note`);

    const codes = new Set(bodyOf(fs.readFileSync(orig, 'utf8')).match(codeRe) || []);
    const missing = [...codes].filter((c) => !tranText.includes(c));
    if (missing.length) add('translation-codes', 0, `codes in the original are missing here: ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? ` and ${missing.length - 8} more` : ''}`);
  }
  for (const page of translations) {
    problems.push({ rule: 'translation-orphan', file: shown(page), line: 0, message: `has no ${cfg.originalLocale} original at ${cfg.originalRel}/${page}` });
  }
  return {
    problems, warnings, notes, translated, total: originals.length,
    summary: `${translated}/${originals.length} page(s) translated, original ${cfg.originalLocale}, translation ${cfg.translationLocale}${cfg.i18n.missing === 'warn' ? ', missing translations only warn' : ''}`,
  };
}

// Translation coverage, for choosing what to translate first. Groups are the top folders of the docs (the
// sidebar groups; label from _category_.json when it has one), pages at the root are "(top level)". A page
// is on the reading path when the home page (slug: /, or a root index or README) links to it from its
// "Read by role" section, or from anywhere on the page when it has no such section.
// state: "missing" (no translation) or "stale" (the original changed since the translation was stamped).
export function coverage(cfg, isExcluded, r = checkI18n(cfg, isExcluded)) {
  const dir = cfg.originalDir;
  const originals = publishedPages(cfg, isExcluded, dir);
  const strip = (f) => f.replace(`${cfg.translationRel}/`, '');
  const state = new Map();
  for (const p of [...r.problems, ...r.warnings]) {
    if (p.rule === 'translation-missing') state.set(strip(p.file), 'missing');
    else if (p.rule === 'translation-stale' && !state.has(strip(p.file))) state.set(strip(p.file), 'stale');
  }
  const reading = [];
  for (const rel of originals) {
    const file = path.join(dir, rel);
    const { frontmatter, body } = parsePage(fs.readFileSync(file, 'utf8'));
    if (!(frontmatter.slug === '/' || (frontmatter.slug === undefined && /^(index|README)\.mdx?$/i.test(rel)))) continue;
    // The "Read by role" section when the home page has one (its other links, such as open points, are not
    // reading paths), else the whole page.
    const at = body.findIndex((l) => !l.code && /^#{2,3}\s.*\{#read-by-role\}\s*$/.test(l.raw));
    let lines = body;
    if (at >= 0) {
      const level = /^(#+)/.exec(body[at].raw)[1].length;
      const end = body.findIndex((l, i) => i > at && !l.code && new RegExp(`^#{1,${level}}\\s`).test(l.raw));
      lines = body.slice(at, end < 0 ? undefined : end);
    }
    for (const l of lines) {
      if (l.code) continue;
      for (const m of l.prose.matchAll(/(?<!!)\[[^\]]*\]\(\s*<?([^)\s>]+)/g)) {
        const c = classifyLink(cfg, isExcluded, file, m[1]);
        if (c.kind === 'inside' && !reading.includes(c.docPath)) reading.push(c.docPath);
      }
    }
  }
  const groupOf = (rel) => (rel.includes('/') ? rel.split('/')[0] : '');
  const meta = (g) => {
    if (!g) return { label: '(top level)', position: -Infinity };
    try { const c = JSON.parse(fs.readFileSync(path.join(dir, g, '_category_.json'), 'utf8')); return { label: c.label || g, position: c.position ?? Infinity }; } catch { return { label: g, position: Infinity }; }
  };
  const groups = new Map();
  for (const rel of originals) {
    const g = groupOf(rel);
    if (!groups.has(g)) groups.set(g, { ...meta(g), folder: g, total: 0, translated: 0 });
    const x = groups.get(g);
    x.total++;
    if (state.get(rel) !== 'missing') x.translated++;
  }
  const pages = originals.filter((p) => state.has(p)).map((page) => ({ page, state: state.get(page), group: meta(groupOf(page)).label, readingPath: reading.includes(page) }));
  pages.sort((a, b) => (b.readingPath - a.readingPath) || (a.readingPath ? reading.indexOf(a.page) - reading.indexOf(b.page) : a.page.localeCompare(b.page)));
  return { groups: [...groups.values()].sort((a, b) => a.position - b.position || a.folder.localeCompare(b.folder)), pages };
}

// Writes the original's hash into the translation. Returns the pages it stamped.
export function stamp(cfg, pages) {
  const done = [];
  for (const page of pages) {
    const orig = path.join(cfg.originalDir, page);
    const tran = path.join(cfg.translationDir, page);
    if (!fs.existsSync(orig) || !fs.existsSync(tran)) throw new Error(`${page}: needs both ${cfg.originalRel}/${page} and ${cfg.translationRel}/${page}`);
    const hash = sourceHash(orig);
    let text = fs.readFileSync(tran, 'utf8');
    if (!text.startsWith('---\n')) text = `---\nsource_sha256: ${hash}\n---\n\n${text}`;
    else if (/^source_sha256:.*$/m.test(text.slice(0, text.indexOf('\n---', 4)))) text = text.replace(/^source_sha256:.*$/m, `source_sha256: ${hash}`);
    else text = text.replace(/\n---/, `\nsource_sha256: ${hash}\n---`);
    fs.writeFileSync(tran, text);
    done.push(page);
  }
  return done;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opt = parseArgs(process.argv.slice(2), ['json', 'all']);
  let cfg;
  try { cfg = loadConfig(opt.repo || process.cwd(), opt.config); } catch (e) { console.error(e.message); process.exit(2); }
  const isExcluded = excludeMatcher(cfg);
  const cmd = opt._[0] || 'status';
  if (cmd === 'stamp') {
    const both = publishedPages(cfg, isExcluded, cfg.originalDir).filter((p) => fs.existsSync(path.join(cfg.translationDir, p)));
    const strip = new RegExp(`^(\\./)?(${cfg.translationRel}|${cfg.originalRel})/`);
    const pages = opt.all ? both : opt._.slice(1).map((p) => toPosix(p).replace(strip, ''));
    if (!pages.length) { console.error('usage: i18n.mjs stamp <page>... | --all'); process.exit(2); }
    try { for (const p of stamp(cfg, pages)) console.log(`stamped ${cfg.translationRel}/${p}`); } catch (e) { console.error(e.message); process.exit(2); }
    process.exit(0);
  }
  if (cmd === 'coverage') {
    const c = coverage(cfg, isExcluded);
    const pick = opt.pages ? makeMatcher(String(opt.pages).split(/[\s,]+/).filter(Boolean)) : () => true;
    const pages = c.pages.filter((p) => pick(p.page));
    if (opt.json) console.log(JSON.stringify({ groups: c.groups, pages }, null, 2));
    else {
      console.log(`coverage by group: ${c.groups.map((g) => `${g.label} ${g.translated}/${g.total}`).join(', ')}`);
      for (const p of pages) console.log(`${p.page}  ${p.state}${p.readingPath ? '  reading path' : ''}`);
      console.log(`\n${pages.length} page(s) need a translation${opt.pages ? ` in ${opt.pages}` : ''}`);
    }
    process.exit(0);
  }
  const r = checkI18n(cfg, isExcluded);
  if (opt.json) console.log(JSON.stringify(r));
  else {
    for (const p of r.problems) console.log(`[${p.rule}] ${p.file}${p.line ? `:${p.line}` : ''}  ${p.message}`);
    for (const w of r.warnings) console.log(`warning: [${w.rule}] ${w.file}  ${w.message}`);
    for (const n of r.notes) console.log(`warning: ${n}`);
    console.log(`\ndoc-i18n: ${r.problems.length ? `${r.problems.length} problem(s)` : 'clean'} (${r.summary})`);
  }
  process.exit(r.problems.length ? 1 : 0);
}
