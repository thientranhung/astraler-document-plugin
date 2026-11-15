#!/usr/bin/env node
// Checks for pages of the mobile-dev profile (dev specs and docs for app developers).
// Runs inside doc-check when "mobile-dev" is in "profiles"; also on its own:
//
//   node mobile.mjs [--repo <dir>]
//
// A dev spec is a page with "spec: <feature>" and "platform: ios | android | both" in its frontmatter.
// Rules, on the pages of the original language that belong to the mobile-dev profile:
//   mobile-dev-requirement-unknown  a requirement id on the page is not in the requirement documents
//   mobile-spec-platform            a dev spec has no platform, or one that is not ios, android or both
//   mobile-spec-requirement         a dev spec cites no requirement id (only when "requirements" is set)
//   mobile-spec-duplicate           two dev specs for the same feature and platform
//
// Settings, on the "mobile-dev" entry of "profiles" (all optional):
//   requirements        paths (files or folders, from the repo root) of the requirement documents
//   requirementPattern  regular expression for a requirement id, default "\bREQ-\d+\b"
// Exit code: 0 clean, 1 problems found, 2 could not run.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../templates/site/src/site-config.mjs';
import { excludeMatcher, parseArgs, parsePage, publishedPages, toPosix } from './lib/util.mjs';
import { citedOnLine, knownRequirements } from './lib/requirements.mjs';
import { pageProfile, profileEntry, profileNames } from './profiles.mjs';

const PLATFORMS = ['ios', 'android', 'both'];

export function checkMobile(cfg, isExcluded) {
  if (!profileNames(cfg).includes('mobile-dev')) return null;
  const entry = profileEntry(cfg, 'mobile-dev');
  const hasRequirements = Array.isArray(entry.requirements) && entry.requirements.length > 0;
  const known = hasRequirements ? knownRequirements(cfg, entry) : null;
  const problems = [];
  const specs = new Map();
  const pages = publishedPages(cfg, isExcluded, cfg.originalDir).filter((rel) => pageProfile(cfg, rel) === 'mobile-dev');
  for (const rel of pages) {
    const file = path.join(cfg.originalDir, rel);
    const shown = toPosix(path.relative(cfg.repoRoot, file));
    const add = (rule, line, message) => problems.push({ rule, file: shown, line, message });
    const { frontmatter, body } = parsePage(fs.readFileSync(file, 'utf8'));
    const cited = new Set();
    for (const l of body) {
      if (l.code) continue;
      for (const id of citedOnLine(entry, l)) {
        cited.add(id);
        if (known && !known.has(id)) add('mobile-dev-requirement-unknown', l.n, `${id} is not in the requirement documents (${entry.requirements.join(', ')})`);
      }
    }
    if (!frontmatter.spec) continue;
    const platform = (frontmatter.platform || '').toLowerCase();
    if (!PLATFORMS.includes(platform)) add('mobile-spec-platform', 1, `platform "${frontmatter.platform || ''}" for spec ${frontmatter.spec}; use ios, android or both`);
    if (hasRequirements && !cited.size) add('mobile-spec-requirement', 1, `spec ${frontmatter.spec} cites no requirement id; name the requirements it implements`);
    const key = `${frontmatter.spec}|${platform}`;
    if (specs.has(key)) add('mobile-spec-duplicate', 1, `spec ${frontmatter.spec} for ${platform} is also written in ${specs.get(key)}`);
    else specs.set(key, shown);
  }
  problems.stats = `${pages.length} page(s), ${specs.size} spec(s)`;
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opt = parseArgs(process.argv.slice(2));
  let cfg;
  try { cfg = loadConfig(opt.repo || process.cwd()); } catch (e) { console.error(e.message); process.exit(2); }
  const problems = checkMobile(cfg, excludeMatcher(cfg)) || [];
  for (const p of problems) console.log(`[${p.rule}] ${p.file}${p.line ? `:${p.line}` : ''}  ${p.message}`);
  console.log(problems.length ? `${problems.length} problem(s)` : 'mobile-dev: ok');
  process.exit(problems.length ? 1 : 0);
}
