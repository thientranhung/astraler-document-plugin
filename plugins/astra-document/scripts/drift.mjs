#!/usr/bin/env node
// doc-drift: compare what the code has with what the docs list, so stale docs fail a check.
//
//   node drift.mjs [--repo <dir>] [--config <file>] [--json]
//
// Each check in astra-docs.config.json pairs a code-side extractor with a doc-side extractor:
//
//   { "name": "routes",
//     "code": { "extractor": "go-routes", "include": ["**/*.go"], "exclude": ["**/*_test.go"] },
//     "docs": { "extractor": "md-routes", "include": ["reference/api.md"] },
//     "direction": "both" }
//
// An extractor is a module whose default export is `({ files, options }) => [{ key, file, line }]`.
// Built-in ones live in scripts/extractors/; a path starting with "./" loads one from the target
// repo. Code globs are relative to the repo root, docs globs to the docs source directory.
// direction: "both" (default) reports undocumented and stale items; "code-to-docs" only undocumented.
//
// The ignore file (drift.ignoreFile) holds one accepted difference per line, with its reason:
//   routes GET /healthz  # liveness probe, not part of the public API
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadConfig } from '../templates/site/src/site-config.mjs';
import { excludeMatcher, makeMatcher, parseArgs, publishedPages, walk } from './lib/util.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILTIN = Object.fromEntries(
  fs.readdirSync(path.join(HERE, 'extractors')).filter((f) => f.endsWith('.mjs')).map((f) => [f.replace(/\.mjs$/, ''), path.join(HERE, 'extractors', f)]),
);

async function loadExtractor(cfg, name) {
  const file = name.startsWith('.') || path.isAbsolute(name) ? path.resolve(cfg.repoRoot, name) : BUILTIN[name];
  if (!file || !fs.existsSync(file)) throw new Error(`unknown extractor "${name}" (built in: ${Object.keys(BUILTIN).join(', ')})`);
  const mod = await import(pathToFileURL(file).href);
  return mod.default;
}

function readIgnore(cfg) {
  const file = path.resolve(cfg.repoRoot, cfg.drift.ignoreFile);
  const entries = [];
  const problems = [];
  if (!fs.existsSync(file)) return { entries, problems };
  fs.readFileSync(file, 'utf8').split('\n').forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const m = /^(\S+)\s+(.+?)\s+#\s*(\S.*)$/.exec(line);
    if (!m) {
      problems.push({ rule: 'ignore-without-reason', file: cfg.drift.ignoreFile, line: i + 1, message: `"${line}" needs the form: <check> <key>  # reason` });
      return;
    }
    entries.push({ check: m[1], key: m[2].trim(), reason: m[3], line: i + 1, used: false });
  });
  return { entries, problems };
}

export async function driftAsync(cfg) {
  const isExcluded = excludeMatcher(cfg);
  const { entries: ignore, problems } = readIgnore(cfg);
  const warnings = [];
  const counts = [];
  const siteRel = path.relative(cfg.repoRoot, cfg.siteDirAbs).split(path.sep).join('/');
  const repoFiles = walk(cfg.repoRoot, (r) => r === siteRel || r === 'vendor');
  const docFiles = publishedPages(cfg, isExcluded);
  const read = (root, list) => list.map((p) => ({ path: p, text: fs.readFileSync(path.join(root, p), 'utf8') }));

  for (const check of cfg.drift.checks) {
    const pick = (side, list) => {
      const inc = makeMatcher(side.include || ['**']);
      const exc = makeMatcher(side.exclude || []);
      return list.filter((p) => inc(p) && !exc(p));
    };
    let codeItems, docItems;
    try {
      const codeFiles = pick(check.code, repoFiles);
      const docsPicked = pick(check.docs, docFiles);
      if (!docsPicked.length) problems.push({ rule: 'drift-config', file: path.basename(cfg.configFile), line: 0, message: `check "${check.name}": no published docs page matches ${JSON.stringify(check.docs.include)}` });
      codeItems = (await loadExtractor(cfg, check.code.extractor))({ files: read(cfg.repoRoot, codeFiles), options: check.code });
      docItems = (await loadExtractor(cfg, check.docs.extractor))({ files: read(cfg.sourceDir, docsPicked), options: check.docs })
        .map((d) => ({ ...d, file: `${cfg.source}/${d.file}` }));
    } catch (e) {
      problems.push({ rule: 'drift-config', file: path.basename(cfg.configFile), line: 0, message: `check "${check.name}": ${e.message}` });
      continue;
    }
    const ignored = (key) => {
      const hit = ignore.find((x) => x.check === check.name && x.key === key);
      if (hit) hit.used = true;
      return Boolean(hit);
    };
    // A code item with match "any-method" (a handler registered without a method) is satisfied
    // by a doc entry for the same path under any method.
    const tail = (k) => k.replace(/^\S+\s+/, '');
    const docKeys = new Set(docItems.map((d) => d.key));
    const docTails = new Set(docItems.map((d) => tail(d.key)));
    const codeKeys = new Set(codeItems.map((c) => c.key));
    const anyTails = new Set(codeItems.filter((c) => c.anyMethod).map((c) => tail(c.key)));
    const seen = new Set();
    let undocumented = 0, stale = 0;
    for (const c of codeItems) {
      if (seen.has(c.key)) continue;
      seen.add(c.key);
      const found = docKeys.has(c.key) || (c.anyMethod && docTails.has(tail(c.key)));
      if (found || ignored(c.label || c.key)) continue;
      undocumented++;
      problems.push({ rule: `${check.name}-undocumented`, file: c.file, line: c.line, message: `${c.label || c.key} is in the code but not in the docs` });
    }
    if ((check.direction || 'both') === 'both') {
      for (const d of docItems) {
        if (seen.has(`doc:${d.key}`)) continue;
        seen.add(`doc:${d.key}`);
        if (codeKeys.has(d.key) || anyTails.has(tail(d.key)) || ignored(d.label || d.key)) continue;
        stale++;
        problems.push({ rule: `${check.name}-stale`, file: d.file, line: d.line, message: `${d.label || d.key} is in the docs but not in the code` });
      }
    }
    counts.push(`${check.name}: ${codeKeys.size} in code, ${docKeys.size} in docs, ${undocumented} undocumented, ${stale} stale`);
  }
  for (const x of ignore.filter((i) => !i.used)) warnings.push(`${cfg.drift.ignoreFile}:${x.line} "${x.check} ${x.key}" no longer matches anything; remove it`);
  if (!cfg.drift.checks.length) warnings.push('drift.checks is empty; nothing was compared');
  return { problems, warnings, summary: counts.join('; ') || 'no checks' };
}

// Synchronous wrapper used by check.mjs: runs this file as a child process and reads its JSON.
export function drift(cfg) {
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--config', cfg.configFile, '--json'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  try { return JSON.parse(r.stdout); } catch {
    return { problems: [{ rule: 'drift-config', file: 'drift', line: 0, message: (r.stderr || r.stdout || 'drift failed').trim() }], warnings: [], summary: 'failed' };
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opt = parseArgs(process.argv.slice(2), ['json']);
  let cfg;
  try { cfg = loadConfig(opt.repo || process.cwd(), opt.config); } catch (e) { console.error(e.message); process.exit(2); }
  const r = await driftAsync(cfg);
  if (opt.json) console.log(JSON.stringify(r));
  else {
    if (!cfg.drift.enabled) console.log('note: drift.enabled is false, so doc-check skips this; running it anyway.');
    for (const p of r.problems) console.log(`[${p.rule}] ${p.file}${p.line ? `:${p.line}` : ''}  ${p.message}`);
    for (const w of r.warnings) console.log(`note: ${w}`);
    console.log(`\ndoc-drift: ${r.problems.length ? `${r.problems.length} problem(s)` : 'clean'} (${r.summary})`);
  }
  process.exit(r.problems.length ? 1 : 0);
}
