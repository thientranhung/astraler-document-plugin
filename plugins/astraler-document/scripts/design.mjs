#!/usr/bin/env node
// Checks for pages of the design profile (pages that explain UI and UX to designers).
// Runs inside doc-check when "design" is in "profiles"; also on its own:
//
//   node design.mjs [--repo <dir>]
//
// Rules, on the pages of the original language that belong to the design profile:
//   design-requirement-unknown  a requirement id on the page is not in the requirement documents
//   design-screen-requirement   a screen page (frontmatter "screen: <code>") cites no requirement id
//   design-screen-duplicate     two pages claim the same screen code
//   design-image-undated        an image's alt text has no date (YYYY-MM-DD): a reader cannot tell
//                               whether the screenshot predates the last design change
//   design-set-section          no page in the set has the section that says what a designer may change
//                               and what must stay ({#may-change}), or the shared names table ({#names})
//
// Settings, on the "design" entry of "profiles":
//   requirements        paths (files or folders, from the repo root) of the requirement documents
//   requirementPattern  regular expression for a requirement id, default "\bREQ-\d+\b"
// Exit code: 0 clean, 1 problems found, 2 could not run.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../templates/site/src/site-config.mjs';
import { excludeMatcher, parseArgs, parsePage, publishedPages, toPosix, walk } from './lib/util.mjs';
import { pageProfile, profileEntry, profileNames } from './profiles.mjs';

// The company PRD template numbers requirements REQ-1, REQ-2 (PRD Guideline and Template, Scope).
const DEFAULT_PATTERN = '\\bREQ-\\d+\\b';

function readSources(cfg, paths) {
  let text = '';
  for (const p of paths || []) {
    const abs = path.resolve(cfg.repoRoot, p);
    if (!fs.existsSync(abs)) continue;
    const files = fs.statSync(abs).isDirectory() ? walk(abs).map((r) => path.join(abs, r)) : [abs];
    for (const f of files) if (/\.(md|mdx|html?|txt|json|ya?ml)$/i.test(f)) text += `\n${fs.readFileSync(f, 'utf8')}`;
  }
  return text;
}

export function checkDesign(cfg, isExcluded) {
  if (!profileNames(cfg).includes('design')) return [];
  const entry = profileEntry(cfg, 'design');
  const pattern = new RegExp(entry.requirementPattern || DEFAULT_PATTERN, 'g');
  const known = new Set(readSources(cfg, entry.requirements).match(pattern) || []);
  const problems = [];
  const screens = new Map();
  const sections = new Set();
  const pages = publishedPages(cfg, isExcluded, cfg.originalDir).filter((rel) => pageProfile(cfg, rel) === 'design');
  for (const rel of pages) {
    const file = path.join(cfg.originalDir, rel);
    const shown = toPosix(path.relative(cfg.repoRoot, file));
    const add = (rule, line, message) => problems.push({ rule, file: shown, line, message });
    const { frontmatter, body } = parsePage(fs.readFileSync(file, 'utf8'));
    const cited = new Set();
    for (const l of body) {
      const h = /^#{2,6}\s.*\{#([\w-]+)\}\s*$/.exec(l.raw);
      if (h && !l.code) sections.add(h[1]);
      if (l.code) continue;
      // Ids in code spans count too: a writer may put REQ-3 in backticks.
      for (const id of l.raw.match(pattern) || []) {
        cited.add(id);
        if (!known.has(id)) add('design-requirement-unknown', l.n, `${id} is not in the requirement documents (${(entry.requirements || []).join(', ')})`);
      }
      for (const m of l.prose.matchAll(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g)) {
        if (!/\b\d{4}-\d{2}-\d{2}\b/.test(m[1])) add('design-image-undated', l.n, `image ${m[2]} has no date in its alt text; write when it was captured, e.g. ![Sign-in, empty state (2026-11-15)](...)`);
      }
    }
    if (frontmatter.screen) {
      if (!cited.size) add('design-screen-requirement', 1, `screen ${frontmatter.screen} cites no requirement id; link the requirements it implements`);
      if (screens.has(frontmatter.screen)) add('design-screen-duplicate', 1, `screen ${frontmatter.screen} is also claimed by ${screens.get(frontmatter.screen)}`);
      else screens.set(frontmatter.screen, shown);
    }
  }
  if (pages.length) {
    const where = toPosix(path.relative(cfg.repoRoot, cfg.originalDir));
    if (!sections.has('may-change')) problems.push({ rule: 'design-set-section', file: where, message: 'no design page has a {#may-change} section: what a designer may change and what must stay' });
    if (!sections.has('names')) problems.push({ rule: 'design-set-section', file: where, message: 'no design page has a {#names} section: one name per state, with its UI label and API value' });
  }
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opt = parseArgs(process.argv.slice(2));
  let cfg;
  try { cfg = loadConfig(opt.repo || process.cwd()); } catch (e) { console.error(e.message); process.exit(2); }
  const problems = checkDesign(cfg, excludeMatcher(cfg));
  for (const p of problems) console.log(`[${p.rule}] ${p.file}${p.line ? `:${p.line}` : ''}  ${p.message}`);
  console.log(problems.length ? `${problems.length} problem(s)` : 'design: ok');
  process.exit(problems.length ? 1 : 0);
}
