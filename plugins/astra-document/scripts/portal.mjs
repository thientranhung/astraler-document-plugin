#!/usr/bin/env node
// Astra Project Portal checks ("portal" in astra-docs.config.json; see templates/site/src/portal.mjs).
//
//   node portal.mjs [--repo <dir>]   the same checks doc-check runs in its portal section
//
// Rules:
//   portal-config                  a part lacks an id, a title or a known status; a ready or draft part has no
//                                  href; an href is neither a full URL nor a path from the site root; ids repeat;
//                                  with sections: a section id repeats, a part names no section or an unknown one,
//                                  a kind is unknown or appears twice in one system; "system" or "placeholders"
//                                  is not true or false; portal.accent is not a hex colour (#rgb or #rrggbb)
//   portal-accent-contrast         (warning) portal.accent has less than 3:1 contrast on the page background
//   portal-home-missing            the build ran and Portal Home was not written (the site template predates
//                                  the portal: run doc-init --update)
//   portal-home-stale              Portal Home or requirements.json differs from what the config and the
//                                  pages give now (the build is older)
//   portal-requirements            portal.requirementPages matches no requirement row, the two languages
//                                  hold different requirement ids, or an id is defined in two rows
//   portal-ui-map                  portal.uiMap is missing or not in the shape below
//   portal-ui-requirement          a requirement id in the UI map is not defined on the requirement pages
//   portal-ui-state                a state in the UI map is not in the {#names} table (its "UI label" column,
//                                  and its "Object" column when the table has one)
//   portal-ui-state-unconfirmed    (warning) the state matches only a label still marked (to confirm)
//   portal-part-requirement        a part's source file (a catalog, an explainer) cites an id that is not defined
//
// UI map (portal.uiMap, a JSON file from the repo root), shared by every project's UX explainer:
//   { "screens": { "<screen id>": { "title": "Sign in", "requirements": ["REQ-1"],
//                                   "states": [{ "object": "Generation", "label": "Waiting" }] } } }
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../templates/site/src/site-config.mjs';
import { PAGE_BACKGROUND, PART_STATUS, SYSTEM_KINDS, contrast, portalAccent, pageRequirements, partTitle, pick, renderPortalHome, requirementRegex, requirementsJson } from '../templates/site/src/portal.mjs';
import { pagePath } from '../templates/site/src/site-config.mjs';
import { excludeMatcher, makeMatcher, parseArgs, parsePage, publishedPages, toPosix } from './lib/util.mjs';

const MARKER = /\((?:to confirm|cần chốt)/i;
const cellsOf = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

function requirementsIn(cfg, isExcluded, locale, isMatch, dups) {
  const dir = cfg.localeDirs[locale];
  const out = {};
  for (const rel of publishedPages(cfg, isExcluded, dir)) {
    if (!isMatch(rel)) continue;
    const shown = toPosix(path.relative(cfg.repoRoot, path.join(dir, rel)));
    const rows = pageRequirements(cfg, locale, path.join(dir, rel), rel, fs.readFileSync(path.join(dir, rel), 'utf8'), (id) => dups.push(`${id} twice in ${shown}`), pagePath);
    for (const id of Object.keys(rows)) if (id in out) dups.push(`${id} again in ${shown}`);
    Object.assign(out, rows);
  }
  return out;
}

// Rows of the {#names} table: accepted UI labels (each backticked string, else the cell text), the object
// when the table has an Object column, and whether the label is still to be confirmed. Both languages are
// read, since the original may be either and the Object column is often translated; a state matches a row
// of either table. Columns are found by their header (English or Vietnamese), or by portal.namesColumns
// ({ "object": 0, "label": 2 }, counted from 0).
const LABEL_HEAD = /ui label|nhãn|chữ trên app/;
const OBJECT_HEAD = /^(object|đối tượng|thứ)$/;
function namesTableIn(cfg, isExcluded, dir) {
  const p = cfg.portal;
  const pages = p.names ? [p.names] : publishedPages(cfg, isExcluded, dir);
  for (const rel of pages) {
    const file = path.join(dir, rel);
    if (!fs.existsSync(file)) return { error: `portal.names is "${rel}", which is not a page in ${toPosix(path.relative(cfg.repoRoot, dir))}` };
    const { body } = parsePage(fs.readFileSync(file, 'utf8'));
    const at = body.findIndex((l) => !l.code && /^#{2,6}\s.*\{#names\}\s*$/.test(l.raw));
    if (at < 0) { if (p.names) return { error: `${rel} has no {#names} section` }; continue; }
    const lines = [];
    for (const l of body.slice(at + 1)) {
      if (/^#{1,6}\s/.test(l.raw)) break;
      if (/^\s*\|/.test(l.raw)) lines.push(l.raw);
      else if (lines.length) break;
    }
    const shown = toPosix(path.relative(cfg.repoRoot, file));
    if (lines.length < 3) return { error: `the {#names} section of ${shown} has no table` };
    const head = cellsOf(lines[0]).map((h) => h.toLowerCase());
    const cols = p.namesColumns || {};
    const labelCol = Number.isInteger(cols.label) ? cols.label : head.findIndex((h) => LABEL_HEAD.test(h));
    const objectCol = Number.isInteger(cols.object) ? cols.object : head.findIndex((h) => OBJECT_HEAD.test(h));
    if (labelCol < 0) return { error: `the {#names} table of ${shown} has no "UI label" column; name it, or set portal.namesColumns` };
    const rows = lines.slice(2).map((line) => {
      const c = cellsOf(line);
      const cell = c[labelCol] || '';
      const ticks = [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1].trim());
      return { object: objectCol >= 0 ? (c[objectCol] || '').replace(/[*_`]/g, '').trim().toLowerCase() : null, labels: ticks.length ? ticks : [cell.replace(MARKER, '').replace(/[*_]/g, '').trim()], unconfirmed: MARKER.test(cell) };
    });
    return { rel: shown, hasObject: objectCol >= 0, rows };
  }
  return null;
}

function namesTable(cfg, isExcluded) {
  const order = [cfg.i18n.source, cfg.i18n.source === 'en' ? 'vi' : 'en'];
  const found = order.map((l) => namesTableIn(cfg, isExcluded, cfg.localeDirs[l])).filter(Boolean);
  const first = found[0];
  if (!first) return { error: 'no page has a {#names} section; set portal.names or add the names table (profiles/design/page-templates.md)' };
  if (first.error) return first;
  const tables = found.filter((t) => !t.error);
  return { rel: first.rel, hasObject: tables.some((t) => t.hasObject), rows: tables.flatMap((t) => t.rows) };
}

// null when there is no portal.
export function checkPortal(cfg, isExcluded, built) {
  const p = cfg.portal;
  if (!p) return null;
  const problems = [];
  const warnings = [];
  const cfgShown = path.basename(cfg.configFile);
  const add = (rule, file, message) => problems.push({ rule, file, line: 0, message });
  const parts = Array.isArray(p.parts) ? p.parts : [];
  if (!Array.isArray(p.parts)) add('portal-config', cfgShown, 'portal.parts must be a list of parts');
  const isPath = (h) => /^[a-z][a-z0-9+.-]*:\/\//i.test(h) || h.startsWith('/');
  const seen = new Set();
  for (const [i, part] of parts.entries()) {
    const name = part && part.id ? `part "${part.id}"` : `part ${i + 1}`;
    if (!part || !part.id) add('portal-config', cfgShown, `${name} has no id`);
    else if (seen.has(part.id)) add('portal-config', cfgShown, `${name} is declared twice`);
    else seen.add(part.id);
    if (!part) continue;
    if (!partTitle(part, 'en')) add('portal-config', cfgShown, `${name} has no title`);
    if (part.version != null && !((typeof part.version === 'string' && part.version.trim()) || typeof part.version === 'number')) add('portal-config', cfgShown, `${name} has version ${JSON.stringify(part.version)}; use a text such as "1.2"`);
    if (!PART_STATUS.includes(part.status)) add('portal-config', cfgShown, `${name} has status "${part.status ?? ''}"; use ${PART_STATUS.join(', ')}`);
    for (const locale of ['en', 'vi']) {
      const href = pick(part.href, locale);
      if (!href && part.status !== 'not-yet') add('portal-config', cfgShown, `${name} is ${part.status} and has no href (${locale})`);
      else if (href && !isPath(href)) add('portal-config', cfgShown, `${name}: href "${href}" must be a full URL or a path from the site root`);
    }
  }
  // Sections: each part in one declared section; in a system, each kind at most once.
  const systems = [];
  if (p.sections != null) {
    if (!Array.isArray(p.sections)) add('portal-config', cfgShown, 'portal.sections must be a list of sections');
    const ids = new Map();
    for (const [i, s] of (Array.isArray(p.sections) ? p.sections : []).entries()) {
      if (!s || !s.id) { add('portal-config', cfgShown, `section ${i + 1} has no id`); continue; }
      if (ids.has(s.id)) { add('portal-config', cfgShown, `section "${s.id}" is declared twice`); continue; }
      if (!pick(s.title, 'en')) add('portal-config', cfgShown, `section "${s.id}" has no title`);
      for (const key of ['system', 'placeholders']) if (s[key] != null && typeof s[key] !== 'boolean') add('portal-config', cfgShown, `section "${s.id}" has ${key} ${JSON.stringify(s[key])}; use true or false`);
      if (s.placeholders != null && !s.system) add('portal-config', cfgShown, `section "${s.id}" sets placeholders but is not a system ("system": true); only a system shows "Not yet" cards`);
      ids.set(s.id, s);
    }
    const kinds = Object.keys(SYSTEM_KINDS);
    const taken = new Map();
    for (const part of parts) {
      if (!part || !part.id) continue;
      const name = `part "${part.id}"`;
      if (!part.section) { add('portal-config', cfgShown, `${name} has no section; with portal.sections every part names one`); continue; }
      const s = ids.get(part.section);
      if (!s) { add('portal-config', cfgShown, `${name} names section "${part.section}", which is not in portal.sections`); continue; }
      if (part.kind == null) continue;
      if (!kinds.includes(part.kind)) { add('portal-config', cfgShown, `${name} has kind "${part.kind}"; use ${kinds.join(', ')}`); continue; }
      const key = `${s.id}/${part.kind}`;
      if (taken.has(key)) add('portal-config', cfgShown, `${name}: section "${s.id}" already has a ${part.kind} (part "${taken.get(key)}")`);
      else taken.set(key, part.id);
    }
    for (const s of ids.values()) if (s.system) systems.push(`${s.id} ${kinds.filter((k) => taken.has(`${s.id}/${k}`) && parts.find((x) => x?.id === taken.get(`${s.id}/${k}`))?.status !== 'not-yet').length}/${kinds.length}`);
  }
  if (p.accent != null) {
    if (!portalAccent(cfg)) add('portal-config', cfgShown, `portal.accent is ${JSON.stringify(p.accent)}; use a hex colour such as "#e64a2e"`);
    else if (contrast(portalAccent(cfg), PAGE_BACKGROUND) < 3) warnings.push({ rule: 'portal-accent-contrast', file: cfgShown, message: `portal.accent ${portalAccent(cfg)} has ${contrast(portalAccent(cfg), PAGE_BACKGROUND).toFixed(2)}:1 contrast on the page background ${PAGE_BACKGROUND}; section titles need at least 3:1, pick a darker colour` });
  }
  for (const locale of ['en', 'vi']) {
    const home = pick(p.home, locale);
    if (home && !isPath(home)) add('portal-config', cfgShown, `portal.home "${home}" must be a full URL or a path from the site root`);
  }


  // Requirements: defined on the requirement pages, the same ids in both languages.
  let known = null;
  let reqsBy = null;
  const stats = [];
  if ((p.requirementPages || []).length) {
    const isMatch = makeMatcher(p.requirementPages);
    const dups = [];
    const by = Object.fromEntries(['en', 'vi'].map((l) => [l, requirementsIn(cfg, isExcluded, l, isMatch, l === cfg.i18n.source ? dups : [])]));
    for (const d of dups.slice(0, 10)) add('portal-requirements', cfgShown, `requirement ${d}; define each id in one row`);
    reqsBy = by;
    known = new Set(Object.keys(by[cfg.i18n.source]));
    stats.push(`${known.size} requirement(s)`);
    if (!known.size) add('portal-requirements', cfgShown, `portal.requirementPages (${p.requirementPages.join(', ')}) matches no table row that starts with a requirement id`);
    const other = cfg.i18n.source === 'en' ? 'vi' : 'en';
    const missing = [...known].filter((id) => !(id in by[other]));
    const extra = Object.keys(by[other]).filter((id) => !known.has(id));
    if (known.size && (missing.length || extra.length)) {
      add('portal-requirements', cfgShown, `the ${other} requirement pages ${missing.length ? `lack ${missing.slice(0, 8).join(', ')}` : ''}${missing.length && extra.length ? ' and ' : ''}${extra.length ? `add ${extra.slice(0, 8).join(', ')}` : ''}; both languages must define the same ids`);
    }
  }
  const unknownIds = (text) => (known ? [...new Set(text.match(new RegExp(requirementRegex(cfg).source, 'g')) || [])].filter((id) => !known.has(id)) : []);

  // The UI map.
  if (p.uiMap) {
    const file = path.join(cfg.repoRoot, p.uiMap);
    let map = null;
    try { map = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { add('portal-ui-map', p.uiMap, fs.existsSync(file) ? `is not valid JSON: ${e.message}` : 'does not exist'); }
    if (map && (typeof map.screens !== 'object' || Array.isArray(map.screens) || !map.screens)) { add('portal-ui-map', p.uiMap, 'has no "screens" object'); map = null; }
    if (map) {
      if (!known) add('portal-ui-map', p.uiMap, 'set portal.requirementPages so the requirement ids in the UI map can be checked');
      const names = Object.values(map.screens).some((s) => (s.states || []).length) ? namesTable(cfg, isExcluded) : null;
      if (names?.error) add('portal-ui-state', p.uiMap, names.error);
      let reqs = 0, states = 0;
      for (const [id, s] of Object.entries(map.screens)) {
        if (!Array.isArray(s.requirements || [])) { add('portal-ui-map', p.uiMap, `screen "${id}": requirements must be a list`); continue; }
        for (const r of s.requirements || []) {
          reqs++;
          if (known && !known.has(r)) add('portal-ui-requirement', p.uiMap, `screen "${id}" cites ${r}, which no requirement page defines`);
        }
        for (const st of s.states || []) {
          states++;
          if (!names || names.error) continue;
          const label = typeof st === 'string' ? st : st.label;
          const object = typeof st === 'string' ? null : st.object;
          if (names.hasObject && !object) { add('portal-ui-state', p.uiMap, `screen "${id}": state "${label}" has no "object", and the names table has an Object column`); continue; }
          const rows = names.rows.filter((r) => r.labels.includes(label) && (!names.hasObject || r.object === String(object).trim().toLowerCase()));
          if (!rows.length) add('portal-ui-state', p.uiMap, `screen "${id}": state "${label}"${object ? ` of ${object}` : ''} is not a UI label in the names table (${names.rel})`);
          else if (rows.every((r) => r.unconfirmed)) warnings.push({ rule: 'portal-ui-state-unconfirmed', file: p.uiMap, message: `screen "${id}": state "${label}"${object ? ` of ${object}` : ''} matches a label still marked to confirm in ${names.rel}` });
        }
      }
      stats.push(`UI map: ${Object.keys(map.screens).length} screen(s), ${reqs} requirement link(s), ${states} state(s)`);
    }
  }

  // The files the build writes beside it: present, and the same as the config and pages give now.
  if (built) {
    for (const locale of ['en', 'vi']) {
      const dir = path.join(cfg.siteDirAbs, 'portal', locale === 'vi' ? 'vi' : '');
      const home = path.join(dir, 'index.html');
      const shown = toPosix(path.relative(cfg.repoRoot, home));
      if (!fs.existsSync(home)) {
        add('portal-home-missing', shown, fs.existsSync(path.join(cfg.siteDirAbs, 'src', 'plugin-portal.mjs')) ? 'the build wrote no Portal Home; build again' : 'the build wrote no Portal Home; the site template predates the portal: run doc-init --update, then build again');
        continue;
      }
      if (fs.readFileSync(home, 'utf8') !== renderPortalHome(cfg, locale)) add('portal-home-stale', shown, 'Portal Home is older than the config (parts, status, version) or the plugin; build again, and run doc-init --update if it persists');
      const reqFile = path.join(dir, 'requirements.json');
      if (reqsBy && known.size && (!fs.existsSync(reqFile) || fs.readFileSync(reqFile, 'utf8') !== requirementsJson(reqsBy[locale]))) {
        add('portal-home-stale', toPosix(path.relative(cfg.repoRoot, reqFile)), 'requirements.json is missing or older than the requirement pages; build again');
      }
    }
  }

  // Parts with a source file in the repo (a catalog, an explainer): every id they cite is defined.
  for (const part of parts) {
    for (const src of [].concat(part?.source || [])) {
      const file = path.join(cfg.repoRoot, src);
      if (!fs.existsSync(file)) { add('portal-config', cfgShown, `part "${part.id}": source "${src}" does not exist`); continue; }
      if (!known) { add('portal-config', cfgShown, `part "${part.id}" has a source, and portal.requirementPages is not set, so its requirement ids cannot be checked`); continue; }
      const bad = unknownIds(fs.readFileSync(file, 'utf8'));
      for (const id of bad.slice(0, 20)) add('portal-part-requirement', src, `cites ${id}, which no requirement page defines`);
    }
  }

  const summary = [`${parts.length} part(s): ${PART_STATUS.map((s) => `${parts.filter((x) => x?.status === s).length} ${s}`).join(', ')}`, ...(systems.length ? [`systems: ${systems.join(', ')}`] : []), ...stats].join('; ');
  return { problems, warnings, summary };
}

function main() {
  const opt = parseArgs(process.argv.slice(2));
  let cfg;
  try { cfg = loadConfig(opt.repo || process.cwd(), opt.config); } catch (e) { console.error(e.message); process.exit(2); }
  const r = checkPortal(cfg, excludeMatcher(cfg), false);
  if (!r) { console.log('portal is not set in the config'); process.exit(0); }
  console.log(`portal: ${r.problems.length ? `${r.problems.length} problem(s)` : 'ok'} (${r.summary})`);
  for (const x of r.problems) console.log(`  [${x.rule}] ${x.file}  ${x.message}`);
  for (const w of r.warnings) console.log(`  warning: [${w.rule}] ${w.file}  ${w.message}`);
  process.exit(r.problems.length ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
