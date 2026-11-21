#!/usr/bin/env node
// doc-init: scaffold a Docusaurus 3 site that builds in place from an existing docs directory.
//
//   node init.mjs [--repo <dir>] [--source docs] [--site-dir astra-docs] [--title "..."]
//                 [--i18n-source en|vi] [--i18n-missing error|warn] [--i18n-base <git ref>] [--repo-url https://github.com/org/repo/blob/main]
//                 [--url https://docs.example.com] [--base-url /] [--exclude "internal/**"]...
//                 [--portless-name name] [--citations file-line|module] [--profiles backend,design] [--update] [--no-install]
//
// Writes astra-docs.config.json at the repo root (kept if it already exists) and copies
// templates/site into <site-dir>. Existing site files are kept unless --update is given;
// redirects.json and static/ are never overwritten.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CONFIG_NAME, LEGACY_CONFIG_NAME, DEFAULTS, VI_DIR } from '../templates/site/src/site-config.mjs';
import { listProfiles, profileMeta } from './profiles.mjs';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATE = path.join(PLUGIN, 'templates/site');

const USAGE = `Usage: node init.mjs [--repo <dir>] [--source docs] [--site-dir astra-docs] [--title "..."] [--tagline "..."]
                    [--i18n-source en|vi] [--i18n-missing error|warn] [--i18n-base <git ref>]
                    [--repo-url https://github.com/org/repo/blob/main] [--url https://docs.example.com] [--base-url /]
                    [--exclude "internal/**"]... [--portless-name name] [--citations file-line|module]
                    [--profiles backend,design,mobile-dev,product] [--frontmatter-required status,updated,owner]
                    [--update] [--no-install]

Writes astra-docs.config.json at the repo root (default: the current directory; kept if it exists)
and copies the Docusaurus site into the site directory. --help prints this and writes nothing.`;
const VALUE_FLAGS = new Set(['repo', 'source', 'site-dir', 'title', 'tagline', 'i18n-source', 'i18n-missing', 'i18n-base',
  'repo-url', 'url', 'base-url', 'portless-name', 'citations', 'profiles', 'frontmatter-required']);

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) { console.log(USAGE); process.exit(0); }
const opt = { exclude: [] };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  const name = a.slice(2);
  if (a === '--update' || a === '--no-install') opt[name] = true;
  else if (a === '--exclude') opt.exclude.push(args[++i]);
  else if (a.startsWith('--') && VALUE_FLAGS.has(name)) {
    if (i + 1 >= args.length || args[i + 1].startsWith('--')) { console.error(`${a} needs a value\n\n${USAGE}`); process.exit(2); }
    opt[name] = args[++i];
  } else if (a.startsWith('-')) { console.error(`Unknown flag: ${a}\n\n${USAGE}`); process.exit(2); }
  else { console.error(`Unknown argument: ${a}\n\n${USAGE}`); process.exit(2); }
}

const repo = path.resolve(opt.repo || process.cwd());
const legacyFile = path.join(repo, LEGACY_CONFIG_NAME);
const hasLegacy = !fs.existsSync(path.join(repo, CONFIG_NAME)) && fs.existsSync(legacyFile);
const configFile = hasLegacy ? legacyFile : path.join(repo, CONFIG_NAME);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'docs';

// A repo that already has pages in one language and none in the other starts in "warn", so the
// check is not red for every page until the set is translated. A repo starting from scratch, or
// one that already has both, starts in "error".
function adoptionMode() {
  const count = (dir) => { try { return fs.readdirSync(dir, { recursive: true }).filter((f) => /\.mdx?$/.test(String(f))).length; } catch { return 0; } };
  const en = count(path.resolve(repo, opt.source || DEFAULTS.source));
  const vi = count(path.join(path.resolve(repo, opt['site-dir'] || DEFAULTS.siteDir), VI_DIR));
  return (en > 1 && vi === 0) || (vi > 1 && en === 0) ? 'warn' : 'error';
}

// The repo's main branch, as the reference for "new or changed page" in the translation rule:
// origin's default branch, else a local main or master, else HEAD.
function mainBranch() {
  const git = (...a) => { try { return execFileSync('git', a, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };
  const head = git('symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD');
  if (head) return head;
  for (const b of ['main', 'master']) if (git('rev-parse', '--verify', '--quiet', `refs/heads/${b}`) !== null) return b;
  return 'HEAD';
}

// A rule in the repo's CLAUDE.md or AGENTS.md against citing file paths with line numbers means
// docs cite by module and behaviour instead.
function citationRule() {
  const ban = /\b(never|no|not|don't|do not|without|avoid|forbid\w*|cấm|không|đừng)\b/i;
  const what = /(line numbers?|file:line|file and line|file paths?|path and line|số dòng|file:dòng|đường dẫn file)/i;
  let agents = [];
  try { agents = fs.readdirSync(path.join(repo, '.claude/agents')).filter((f) => f.endsWith('.md')).sort().map((f) => `.claude/agents/${f}`); } catch { /* none */ }
  for (const name of ['CLAUDE.md', 'AGENTS.md', '.claude/CLAUDE.md', ...agents]) {
    let text;
    try { text = fs.readFileSync(path.join(repo, name), 'utf8'); } catch { continue; }
    const line = text.split('\n').find((l) => ban.test(l) && what.test(l));
    if (line) {
      console.log(`note    citations set to "module": ${name} says "${line.replace(/^[\s>*-]+/, '').trim()}"`);
      return 'module';
    }
  }
  console.log(`note    citations: "${DEFAULTS.citations}" (no rule against file paths or line numbers in CLAUDE.md, AGENTS.md, .claude/CLAUDE.md, .claude/agents/); pass --citations module if the repo has one elsewhere`);
  return DEFAULTS.citations;
}

const profiles = opt.profiles ? opt.profiles.split(',').map((s) => s.trim()).filter(Boolean) : DEFAULTS.profiles;
{
  const available = listProfiles();
  const unknown = profiles.filter((n) => !available.includes(n));
  if (unknown.length) {
    for (const n of unknown) console.error(`unknown profile "${n}"; available: ${available.join(', ')}`);
    process.exit(1);
  }
}

// The keys every page must have. When most existing pages lack the default keys, say which keys they do use.
function frontmatterNote() {
  const dir = path.resolve(repo, opt.source || DEFAULTS.source);
  let files = [];
  try { files = fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => /\.mdx?$/.test(f)); } catch { return DEFAULTS.frontmatter; }
  if (!files.length) return DEFAULTS.frontmatter;
  const keys = new Map();
  for (const f of files) {
    const m = /^---\n([\s\S]*?)\n---/.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
    for (const k of new Set([...(m ? m[1] : '').matchAll(/^([A-Za-z_][\w-]*):/gm)].map((x) => x[1]))) keys.set(k, (keys.get(k) || 0) + 1);
  }
  const req = DEFAULTS.frontmatter.required;
  if (req.every((k) => (keys.get(k) || 0) * 2 >= files.length)) return DEFAULTS.frontmatter;
  const used = [...keys].filter(([k]) => !req.includes(k)).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => `${k} (${n})`).join(', ');
  console.log(`note    frontmatter.required is ${req.join(', ')}, and of ${files.length} page(s) ${req.map((k, i) => `${keys.get(k) || 0}${i ? ` ${k}` : ` have ${k}`}`).join(', ')}. Keys the pages use: ${used || 'none'}. Every page without a required key fails doc-check; set the keys with --frontmatter-required or in ${CONFIG_NAME}.`);
  return DEFAULTS.frontmatter;
}

let cfg;
if (fs.existsSync(configFile)) {
  cfg = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(configFile, 'utf8')) };
  console.log(`kept    ${path.basename(configFile)}`);
  if (hasLegacy) console.log(`note    ${LEGACY_CONFIG_NAME} is the old name and is still read. Rename it: git mv ${LEGACY_CONFIG_NAME} ${CONFIG_NAME}`);
} else {
  const name = path.basename(repo);
  cfg = {
    source: opt.source || DEFAULTS.source,
    siteDir: opt['site-dir'] || DEFAULTS.siteDir,
    title: opt.title || name,
    tagline: opt.tagline || '',
    i18n: { source: opt['i18n-source'] || DEFAULTS.i18n.source, missing: opt['i18n-missing'] || adoptionMode(), base: opt['i18n-base'] || mainBranch() },
    url: opt.url || DEFAULTS.url,
    baseUrl: opt['base-url'] || DEFAULTS.baseUrl,
    repoUrl: opt['repo-url'] || '',
    exclude: opt.exclude,
    allowExcludedLinkPrefixes: [],
    portlessName: opt['portless-name'] || `${slug(name)}-docs`,
    frontmatter: opt['frontmatter-required'] ? { required: opt['frontmatter-required'].split(',').map((k) => k.trim()).filter(Boolean) } : frontmatterNote(),
    rowIdPattern: DEFAULTS.rowIdPattern,
    citations: opt.citations || citationRule(),
    // A profile with settings starts as an entry to fill in (profile.json "entry"), not a bare name.
    profiles: profiles.map((n) => (profileMeta(n).entry ? { name: n, ...profileMeta(n).entry } : n)),
    knowledge: null,
    drift: DEFAULTS.drift,
    review: DEFAULTS.review,
  };
  fs.writeFileSync(configFile, `${JSON.stringify(cfg, null, 2)}\n`);
  console.log(`created ${CONFIG_NAME}`);
}

const sourceDir = path.resolve(repo, cfg.source);
const siteDir = path.resolve(repo, cfg.siteDir);
if (!fs.existsSync(sourceDir)) {
  console.error(`Source directory ${cfg.source}/ does not exist. Create it (with an index.md) or set "source" in ${CONFIG_NAME}.`);
  process.exit(1);
}
if (siteDir === sourceDir || sourceDir.startsWith(siteDir + path.sep)) {
  console.error('siteDir must not be or contain the docs source directory.');
  process.exit(1);
}

const KEEP_ALWAYS = new Set(['redirects.json', 'static/.gitkeep']);
const subst = (text) => text
  .replaceAll('__PORTLESS_NAME__', cfg.portlessName || `${slug(path.basename(repo))}-docs`)
  .replaceAll('__PACKAGE_NAME__', `${slug(path.basename(repo))}-astra-docs`);

(function copy(rel) {
  for (const e of fs.readdirSync(path.join(TEMPLATE, rel), { withFileTypes: true })) {
    const r = path.join(rel, e.name);
    if (e.isDirectory()) { copy(r); continue; }
    // The template ships "gitignore" so the plugin's own repo does not apply it.
    const dest = path.join(siteDir, r === 'gitignore' ? '.gitignore' : r);
    const exists = fs.existsSync(dest);
    if (exists && (!opt.update || KEEP_ALWAYS.has(r))) { console.log(`kept    ${path.relative(repo, dest)}`); continue; }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, subst(fs.readFileSync(path.join(TEMPLATE, r), 'utf8')));
    console.log(`${exists ? 'updated' : 'created'} ${path.relative(repo, dest)}`);
  }
})('');

// Vietnamese pages live here, mirroring the docs folder.
const viDir = path.join(siteDir, VI_DIR);
if (!fs.existsSync(viDir)) { fs.mkdirSync(viDir, { recursive: true }); console.log(`created ${path.relative(repo, viDir)}/`); }
if ('locale' in cfg) console.log(`note    "locale" in ${path.basename(configFile)} is no longer used: the site always has English and Vietnamese. Set "i18n": { "source": "en" | "vi" } to say which one is written first.`);

const hasHome = ['index.md', 'index.mdx', 'README.md', 'README.mdx'].some((f) => fs.existsSync(path.join(sourceDir, f)));
if (!hasHome) console.log(`note    ${cfg.source}/ has no index.md; the site needs one page with "slug: /" as its home.`);

if (!opt['no-install']) {
  console.log('npm install (this takes a minute)...');
  execFileSync('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: siteDir, stdio: 'inherit' });
}
if (!opt.update) {
{
  const rv = { ...DEFAULTS.review, ...(cfg.review || {}) };
  if (rv.codex !== 'off') console.log(`note    the Codex review is on (review.codex: "${rv.codex}"): doc-check sends changed pages to the codex CLI when it is installed and logged in, on that account's ChatGPT quota. Set review.codex to "off" in ${CONFIG_NAME} to have Claude review instead.`);
  else if (rv.claude !== 'off') console.log(`note    the review is on (review.claude: "${rv.claude}", model ${rv.claudeModel || 'sonnet'}): doc-check has a separate Claude session (claude -p, read-only tools) review changed pages, on the Claude account of whoever runs it. Set review.claude to "off" in ${CONFIG_NAME} to turn it off, or review.codex to "optional" to use Codex.`);
  else console.log(`note    the review is off (review.claude and review.codex are "off"): no second reader checks pages against the code.`);
}
console.log(`note    the site is bilingual: English pages in ${cfg.source}/, Vietnamese pages in ${path.relative(repo, viDir)}/. The original language is "${cfg.i18n?.source ?? DEFAULTS.i18n.source}" (i18n.source).${(cfg.i18n?.missing ?? DEFAULTS.i18n.missing) === 'warn' ? ' Pages without a translation only warn for now (i18n.missing: "warn"); set it to "error" once the set is translated.' : ''}`);
console.log(`note    new or changed pages are judged against "${cfg.i18n?.base ?? DEFAULTS.i18n.base}" (i18n.base) for the translation rule; the review compares with "${cfg.review?.base ?? DEFAULTS.review.base}" (review.base).`);
for (const e of (cfg.profiles || []).filter((x) => typeof x === 'object')) {
  for (const k of profileMeta(e.name).required || []) {
    if (!Array.isArray(e[k]) || !e[k].length) console.log(`note    profile "${e.name}" needs "${k}" in ${CONFIG_NAME}: ${k === 'requirements' ? 'the paths of the requirement documents' : 'a list of paths'}, from the repo root. doc-check reports config-profile until it is set.`);
  }
}
console.log(`note    role profiles: ${(cfg.profiles || DEFAULTS.profiles).map((e) => (typeof e === 'string' ? e : e.name)).join(', ')} (profiles). doc-write plans pages from them; add one with --profiles or in ${CONFIG_NAME}.`);
}
console.log(`\nSite ready in ${path.relative(repo, siteDir) || '.'}/. Next: run doc-check.`);
