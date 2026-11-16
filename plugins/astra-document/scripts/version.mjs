#!/usr/bin/env node
// The version of the documentation set as a whole (docsVersion in astra-docs.config.json).
//
//   node version.mjs status [--repo <dir>]   what doc-check reports in its version section
//   node version.mjs stamp  [--amend] [--repo <dir>]   record docsVersion and a hash of every published page in
//                                            astra-docs.version.json, beside the config
//
// Rules (doc-check runs them when docsVersion is set):
//   version-not-shown    error: the built home page of a language does not show docsVersion (run doc-init --update)
//   version-not-bumped   warning: pages changed since the stamp, and docsVersion is still the stamped one
//   version-unstamped    warning: there is no stamp, or docsVersion was bumped and not stamped yet
//   version-changelog    warning: docsChangelog is set and does not mention docsVersion
// stamp refuses (exit 1) when pages changed and docsVersion was not bumped, or when the changelog
// does not mention the version, so a stamp cannot turn the warning off without a bump.
// --amend re-stamps the version already stamped, for a version not handed over yet (a review fix after
// the first stamp). It says so, and the stamp file counts the amendments.
// Pages are compared by the same hash as translations (title, label, description and body), so a
// change to status or updated alone is not a change. Works without git.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../templates/site/src/site-config.mjs';
import { excludeMatcher, parseArgs, publishedPages, toPosix } from './lib/util.mjs';
import { sourceHash } from './i18n.mjs';

export const STAMP_NAME = 'astra-docs.version.json';
const stampFile = (cfg) => path.join(path.dirname(cfg.configFile), STAMP_NAME);

function hashes(cfg, isExcluded) {
  const out = {};
  for (const rel of publishedPages(cfg, isExcluded, cfg.originalDir)) out[rel] = sourceHash(path.join(cfg.originalDir, rel));
  return out;
}

function readStamp(cfg) {
  try { return JSON.parse(fs.readFileSync(stampFile(cfg), 'utf8')); } catch { return null; }
}

function changedPages(stamp, now) {
  const was = stamp?.pages || {};
  const keys = new Set([...Object.keys(was), ...Object.keys(now)]);
  return [...keys].filter((k) => was[k] !== now[k]).sort();
}

function changelogMentions(cfg) {
  if (!cfg.docsChangelog) return null;
  const file = path.join(cfg.repoRoot, cfg.docsChangelog);
  if (!fs.existsSync(file)) return `docsChangelog is "${cfg.docsChangelog}", which does not exist`;
  const v = cfg.docsVersion.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\w.])v?${v}(?![\\w.]*\\d)`, 'm').test(fs.readFileSync(file, 'utf8')) ? null : `${cfg.docsChangelog} has no entry for ${cfg.docsVersion}`;
}

// null when docsVersion is empty (the feature is off).
export function checkVersion(cfg, isExcluded, built) {
  if (!cfg.docsVersion) return null;
  const problems = [];
  const warnings = [];
  const cfgShown = path.basename(cfg.configFile);
  if (built) {
    for (const locale of ['en', 'vi']) {
      const file = path.join(cfg.siteDirAbs, 'build', locale === 'vi' ? 'vi' : '', 'index.html');
      // The build minifies HTML, so the class may have no quotes.
      const html = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      const shown = toPosix(path.relative(cfg.repoRoot, file));
      if (!/class=(?:"docs-version"|docs-version(?=[\s>]))/.test(html)) {
        problems.push({ rule: 'version-not-shown', file: shown, line: 0, message: `the home page has no version label; the site template predates docsVersion: run doc-init --update, then build again` });
      } else if (!html.includes(`v${cfg.docsVersion}`)) {
        problems.push({ rule: 'version-not-shown', file: shown, line: 0, message: `the home page shows another version than docsVersion ${cfg.docsVersion}; the build is older than the config: build again` });
      }
    }
  }
  const stamp = readStamp(cfg);
  const changed = changedPages(stamp, hashes(cfg, isExcluded));
  if (!stamp) warnings.push({ rule: 'version-unstamped', file: cfgShown, message: `version ${cfg.docsVersion} has no stamp yet; run version.mjs stamp so later page changes can be detected` });
  else if (stamp.version === cfg.docsVersion && changed.length) {
    const list = changed.slice(0, 5).join(', ') + (changed.length > 5 ? `, and ${changed.length - 5} more` : '');
    warnings.push({ rule: 'version-not-bumped', file: cfgShown, message: `${changed.length} page(s) changed since version ${stamp.version} was stamped (${list}); bump docsVersion${cfg.docsChangelog ? ` and add an entry to ${cfg.docsChangelog}` : ''}, then run version.mjs stamp (or stamp --amend if ${stamp.version} has not been handed over yet)` });
  } else if (stamp.version !== cfg.docsVersion) warnings.push({ rule: 'version-unstamped', file: cfgShown, message: `docsVersion is ${cfg.docsVersion} and the stamp is ${stamp.version}; run version.mjs stamp once the release of the docs is done` });
  const cl = changelogMentions(cfg);
  if (cl) warnings.push({ rule: 'version-changelog', file: cfgShown, message: cl });
  const summary = `${cfg.docsVersion}${cfg.docsStatus ? ` ${cfg.docsStatus}` : ''}; ${stamp ? `stamped ${stamp.version}, ${changed.length} page(s) changed since` : 'not stamped'}`;
  return { problems, warnings, summary };
}

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const opt = parseArgs(rest, ['amend']);
  let cfg;
  try { cfg = loadConfig(opt.repo || process.cwd(), opt.config); } catch (e) { console.error(e.message); process.exit(2); }
  const isExcluded = excludeMatcher(cfg);
  if (cmd === 'status') {
    const r = checkVersion(cfg, isExcluded, false);
    if (!r) { console.log('docsVersion is not set; the documentation set has no version label'); process.exit(0); }
    console.log(`version: ${r.summary}`);
    for (const w of r.warnings) console.log(`  warning: [${w.rule}] ${w.message}`);
    process.exit(0);
  }
  if (cmd === 'stamp') {
    if (!cfg.docsVersion) { console.error(`docsVersion is not set in ${path.basename(cfg.configFile)}; set it first`); process.exit(1); }
    const stamp = readStamp(cfg);
    const now = hashes(cfg, isExcluded);
    const changed = changedPages(stamp, now);
    const amend = Boolean(opt.amend) && stamp?.version === cfg.docsVersion;
    if (opt.amend && !amend) { console.error(`--amend re-stamps the version already stamped${stamp ? ` (${stamp.version})` : ''}; docsVersion is ${cfg.docsVersion}, so stamp without --amend`); process.exit(1); }
    if (stamp && stamp.version === cfg.docsVersion && changed.length && !amend) {
      console.error(`${changed.length} page(s) changed since version ${stamp.version} was stamped; bump docsVersion before stamping (major: ids or slugs changed or removed; minor: new pages or requirements; patch: wording), or, if ${stamp.version} has not been handed over yet, re-stamp it with --amend`);
      process.exit(1);
    }
    const cl = changelogMentions(cfg);
    if (cl) { console.error(`${cl}; add the entry before stamping`); process.exit(1); }
    const amended = amend ? (stamp.amended || 0) + 1 : undefined;
    fs.writeFileSync(stampFile(cfg), `${JSON.stringify({ version: cfg.docsVersion, status: cfg.docsStatus || undefined, amended, pages: now }, null, 2)}\n`);
    console.log(amend
      ? `amended version ${cfg.docsVersion}: re-stamped with ${changed.length} changed page(s) (${changed.slice(0, 5).join(', ')}${changed.length > 5 ? ', ...' : ''}); amendment ${amended}. Only do this before the version is handed over`
      : `stamped version ${cfg.docsVersion} (${Object.keys(now).length} page(s)) in ${STAMP_NAME}`);
    process.exit(0);
  }
  console.error('Usage: node version.mjs status | stamp [--amend] [--repo <dir>] [--config <file>]');
  process.exit(2);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
