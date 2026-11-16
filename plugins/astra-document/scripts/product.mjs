#!/usr/bin/env node
// Checks for pages of the product profile (requirements and decisions, often before code exists).
// Runs inside doc-check when "product" is in "profiles"; also on its own:
//
//   node product.mjs [--repo <dir>]
//
// Rules, on the pages of the original language that belong to the product profile:
//   product-requirement-unknown    a requirement id on the page is not in the requirement documents
//   product-requirement-duplicate  a requirement id is defined on two pages. A definition is a table row
//                                  whose first cell is the id, a list item that starts with the id and
//                                  ":" or "(", or a heading that starts with the id. Any other mention is
//                                  a citation, and a requirement may be cited anywhere.
//
// Settings, on the "product" entry of "profiles":
//   requirements        required: files or folders (from the repo root) holding the requirement documents
//   requirementPattern  regular expression for a requirement id, default "\bREQ-\d+\b"
//   decisions           files of the decision log, given to the review as a source
// Exit code: 0 clean, 1 problems found, 2 could not run.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../templates/site/src/site-config.mjs';
import { excludeMatcher, parseArgs, parsePage, publishedPages, toPosix } from './lib/util.mjs';
import { citedOnLine, knownRequirements } from './lib/requirements.mjs';
import { pageProfile, profileEntry, profileNames } from './profiles.mjs';

const unformat = (s) => s.replace(/[`*_]/g, '').trim();

// The id a line defines, or null.
function definedOn(line, ids) {
  const raw = line.raw;
  let m;
  if ((m = /^\s*\|([^|]*)\|/.exec(raw))) { const c = unformat(m[1]); return ids.includes(c) ? c : null; }
  if ((m = /^\s*(?:[-*+]|\d+\.)\s+(.*)$/.exec(raw))) {
    const t = unformat(m[1]);
    return ids.find((id) => t.startsWith(id) && /^\s*[:(]/.test(t.slice(id.length))) || null;
  }
  if ((m = /^#{2,6}\s+(.*)$/.exec(raw))) { const t = unformat(m[1]); return ids.find((id) => t.startsWith(id) && !/[\w-]/.test(t[id.length] || '')) || null; }
  return null;
}

export function checkProduct(cfg, isExcluded) {
  if (!profileNames(cfg).includes('product')) return null;
  const entry = profileEntry(cfg, 'product');
  const known = knownRequirements(cfg, entry);
  const problems = [];
  const defined = new Map();
  const pages = publishedPages(cfg, isExcluded, cfg.originalDir).filter((rel) => pageProfile(cfg, rel) === 'product');
  for (const rel of pages) {
    const file = path.join(cfg.originalDir, rel);
    const shown = toPosix(path.relative(cfg.repoRoot, file));
    const { body } = parsePage(fs.readFileSync(file, 'utf8'));
    for (const l of body) {
      if (l.code) continue;
      const ids = citedOnLine(entry, l);
      for (const id of ids) if (!known.has(id)) problems.push({ rule: 'product-requirement-unknown', file: shown, line: l.n, message: `${id} is not in the requirement documents (${(entry.requirements || []).join(', ')})` });
      const def = definedOn(l, ids);
      if (!def) continue;
      if (defined.has(def)) problems.push({ rule: 'product-requirement-duplicate', file: shown, line: l.n, message: `${def} is also defined in ${defined.get(def)}; define a requirement on one page and link to it from the others` });
      else defined.set(def, `${shown}:${l.n}`);
    }
  }
  problems.stats = `${pages.length} page(s), ${defined.size} requirement(s) defined`;
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opt = parseArgs(process.argv.slice(2));
  let cfg;
  try { cfg = loadConfig(opt.repo || process.cwd()); } catch (e) { console.error(e.message); process.exit(2); }
  const problems = checkProduct(cfg, excludeMatcher(cfg)) || [];
  for (const p of problems) console.log(`[${p.rule}] ${p.file}${p.line ? `:${p.line}` : ''}  ${p.message}`);
  console.log(problems.length ? `${problems.length} problem(s)` : 'product: ok');
  process.exit(problems.length ? 1 : 0);
}
