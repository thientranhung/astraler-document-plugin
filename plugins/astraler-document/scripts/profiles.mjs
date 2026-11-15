#!/usr/bin/env node
// Role profiles: what to write for one kind of reader (backend, design, ...).
//
//   node profiles.mjs validate [--dir <profiles dir>]   every profile has the required sections
//   node profiles.mjs resolve  [--repo <dir>]           the repo's active profiles and their folders
//   node profiles.mjs list                              the profiles that ship with the plugin
//
// A profile is a folder under profiles/ with profile.md (the sections below), page-templates.md, and
// optionally profile.json: { "review": "code" } or { "review": ["code" | "<setting>", ...], "required": ["<setting>"] },
// naming the settings that hold the profile's sources of truth.
//
// In astra-docs.config.json an entry of "profiles" is a name, or an object with "name", "pages" (globs
// under the docs folder that belong to it) and the profile's settings, e.g.
//   { "name": "design", "pages": ["design/**"], "requirements": ["product/prd.md"], "prototype": ["prototype"] }
// A page belongs to the first profile whose "pages" match it, else to the first profile without "pages".
// Exit code: 0 ok, 1 problems found, 2 could not run.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG_NAME, loadConfig } from '../templates/site/src/site-config.mjs';
import { makeMatcher, parseArgs } from './lib/util.mjs';

export const PROFILES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../profiles');

// Pinned ids every profile.md must carry, in this order of reading.
export const REQUIRED = ['for', 'standard', 'page-set', 'order', 'reading-paths', 'sources', 'readers', 'review'];

export function listProfiles(dir = PROFILES_DIR) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && fs.existsSync(path.join(dir, e.name, 'profile.md')))
      .map((e) => e.name).sort();
  } catch { return []; }
}

export function validateProfiles(dir = PROFILES_DIR) {
  const problems = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    const file = path.join(dir, e.name, 'profile.md');
    if (!fs.existsSync(file)) { problems.push(`${e.name}: missing profile.md`); continue; }
    const ids = new Set([...fs.readFileSync(file, 'utf8').matchAll(/^##\s.*\{#([\w-]+)\}\s*$/gm)].map((m) => m[1]));
    for (const id of REQUIRED) if (!ids.has(id)) problems.push(`${e.name}/profile.md: missing section {#${id}}`);
    if (!fs.existsSync(path.join(dir, e.name, 'page-templates.md'))) problems.push(`${e.name}: missing page-templates.md`);
  }
  return problems;
}

export const profileEntries = (cfg) => (Array.isArray(cfg.profiles) ? cfg.profiles : [cfg.profiles])
  .filter(Boolean).map((e) => (typeof e === 'string' ? { name: e } : e));
export const profileNames = (cfg) => profileEntries(cfg).map((e) => e.name);
export const profileEntry = (cfg, name) => profileEntries(cfg).find((e) => e.name === name);

export function profileMeta(name) {
  try { return { review: 'code', required: [], ...JSON.parse(fs.readFileSync(path.join(PROFILES_DIR, name, 'profile.json'), 'utf8')) }; }
  catch { return { review: 'code', required: [] }; }
}

// The profile a page (path relative to the docs folder) belongs to.
export function pageProfile(cfg, rel) {
  const entries = profileEntries(cfg);
  for (const e of entries) if (e.pages && makeMatcher(e.pages)(rel)) return e.name;
  return (entries.find((e) => !e.pages) || entries[0] || { name: 'backend' }).name;
}

// Sources of truth a reviewer checks a page of this profile against, as a phrase.
export function reviewSources(cfg, name) {
  const meta = profileMeta(name);
  const e = profileEntry(cfg, name) || {};
  // "code" stands for the repository's code; any other key names a setting that lists source paths.
  const parts = [].concat(meta.review).flatMap((k) => (k === 'code' ? ['the code in this repository'] : (e[k] || []).map((p) => `${p} (${k})`)));
  return parts.length ? parts.join(', ') : 'no source configured';
}

// Problems with the "profiles" key of a loaded config, in the shape doc-check reports.
export function checkConfigProfiles(cfg) {
  const available = listProfiles();
  const names = profileNames(cfg);
  const problems = [];
  if (!names.length) problems.push('"profiles" is empty; name at least one');
  for (const n of names) if (!available.includes(n)) problems.push(`unknown profile "${n}"; available: ${available.join(', ')}`);
  for (const e of profileEntries(cfg)) {
    if (!available.includes(e.name)) continue;
    for (const k of profileMeta(e.name).required) {
      const v = e[k];
      if (!Array.isArray(v) || !v.length) { problems.push(`profile "${e.name}" needs "${k}": a list of paths from the repo root`); continue; }
      for (const p of v) {
        if (/^[a-z]+:\/\//i.test(p)) problems.push(`profile "${e.name}": ${k} must be files in the repo, and "${p}" is a URL; the check cannot read it. Export the document into the repo (for example as Markdown) and list that file`);
        else if (!fs.existsSync(path.resolve(cfg.repoRoot, p))) problems.push(`profile "${e.name}": ${k} path "${p}" does not exist`);
      }
    }
  }
  return problems.map((message) => ({ rule: 'config-profile', file: CONFIG_NAME, message }));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  const opt = parseArgs(rest);
  if (cmd === 'validate') {
    const problems = validateProfiles(opt.dir ? path.resolve(opt.dir) : PROFILES_DIR);
    for (const p of problems) console.log(`[profile] ${p}`);
    console.log(problems.length ? `${problems.length} problem(s)` : `ok: ${listProfiles(opt.dir ? path.resolve(opt.dir) : PROFILES_DIR).join(', ')}`);
    process.exit(problems.length ? 1 : 0);
  } else if (cmd === 'resolve') {
    let cfg;
    try { cfg = loadConfig(opt.repo || process.cwd()); } catch (e) { console.error(e.message); process.exit(2); }
    const problems = checkConfigProfiles(cfg);
    for (const n of profileNames(cfg)) if (listProfiles().includes(n)) console.log(`${n}  ${path.join(PROFILES_DIR, n)}`);
    for (const p of problems) console.log(`[${p.rule}] ${p.file}  ${p.message}`);
    console.log(`common  ${path.join(PROFILES_DIR, 'common.md')}`);
    process.exit(problems.length ? 1 : 0);
  } else if (cmd === 'list') {
    console.log(listProfiles().join('\n'));
  } else {
    console.error('Usage: profiles.mjs validate [--dir <dir>] | resolve [--repo <dir>] | list');
    process.exit(2);
  }
}
