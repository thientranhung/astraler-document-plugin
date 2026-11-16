// Warnings for pages that may have gone stale against a decision.
//   stale-vs-decision   a page links to a decision record (an ADR) dated after the page was last
//                       reviewed: the decision may have changed what the page says
// Decision pages: freshness.decisions (globs in the docs folder; default **/adr/** and **/decisions/**).
// A decision's date: its frontmatter "date", else a "Date: YYYY-MM-DD" line in its body. A record with
// neither is not compared (its updated date says when it was edited, not when it was decided). The
// index of a decision folder (README.md, index.md) is not a decision. A page's review date: the first of freshness.dateKeys it has (default last-reviewed,
// then updated). Pages whose status says they are history (superseded, deprecated, archived) are skipped,
// as are decision pages themselves. Only the original language is read; a translation follows it.
import fs from 'node:fs';
import path from 'node:path';
import { classifyLink } from '../templates/site/src/site-config.mjs';
import { makeMatcher, parsePage, publishedPages, toPosix } from './lib/util.mjs';

const DATE = /^\d{4}-\d{2}-\d{2}/;
const HISTORY = /superseded|deprecated|archived|historical|obsolete/i;

function decisionDate(text, dateKeys) {
  const { frontmatter, body } = parsePage(text);
  if (DATE.test(frontmatter.date || '')) return frontmatter.date.slice(0, 10);
  for (const l of body) {
    const m = !l.code && /^\s*[-*]?\s*\**(?:date|ngày)\**\s*:?\**\s*:?\s*(\d{4}-\d{2}-\d{2})/i.exec(l.raw);
    if (m) return m[1];
  }
  // No fallback to the review date: amending a record does not make the decision newer.
  return null;
}

export function checkFreshness(cfg, isExcluded) {
  const f = cfg.freshness || {};
  if (f.enabled === false) return [];
  const dateKeys = f.dateKeys || ['last-reviewed', 'updated'];
  const isDecision = makeMatcher(f.decisions || ['**/adr/**', '**/decisions/**', 'adr/**', 'decisions/**']);
  const dir = cfg.originalDir;
  const dates = new Map();
  const dateOf = (file) => {
    if (!dates.has(file)) dates.set(file, fs.existsSync(file) ? decisionDate(fs.readFileSync(file, 'utf8'), dateKeys) : null);
    return dates.get(file);
  };
  const warnings = [];
  for (const rel of publishedPages(cfg, isExcluded, dir)) {
    if (isDecision(rel)) continue;
    const file = path.join(dir, rel);
    const { frontmatter, body } = parsePage(fs.readFileSync(file, 'utf8'));
    if (HISTORY.test(frontmatter.status || '')) continue;
    const key = dateKeys.find((k) => DATE.test(frontmatter[k] || ''));
    if (!key) continue;
    const reviewed = frontmatter[key].slice(0, 10);
    const newer = new Map();
    for (const l of body) {
      if (l.code) continue;
      for (const m of l.prose.matchAll(/(?<!!)\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
        const c = classifyLink(cfg, isExcluded, file, m[1]);
        if (c.kind !== 'inside' || !isDecision(c.docPath) || /(^|\/)(README|index)\.mdx?$/i.test(c.docPath)) continue;
        const target = [c.local, c.abs].find((p) => p && fs.existsSync(p) && fs.statSync(p).isFile());
        const d = target && dateOf(target);
        if (d && d > reviewed && !newer.has(c.docPath)) newer.set(c.docPath, { d, line: l.n });
      }
    }
    for (const [doc, { d, line }] of newer) {
      warnings.push({ rule: 'stale-vs-decision', file: toPosix(path.relative(cfg.repoRoot, file)), line, message: `${key} is ${reviewed}, older than ${doc} (${d}), which this page links to; check the page against that decision, then update ${key} (or set status to superseded)` });
    }
  }
  return warnings;
}
