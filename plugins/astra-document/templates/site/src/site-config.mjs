// Loads astra-docs.config.json (the one config file of the astra-document plugin).
// Used by the Docusaurus site and by the plugin's check/drift scripts, so both agree on
// what the source directory is and which pages are excluded. Node builtins only.
import fs from 'node:fs';
import path from 'node:path';

const toPosix = (p) => p.split(path.sep).join('/');

export const CONFIG_NAME = 'astra-docs.config.json';
// Name used before 0.3.0. Still read, so an existing repo keeps working until the file is renamed.
export const LEGACY_CONFIG_NAME = 'docs-site.config.json';

export const DEFAULTS = {
  source: 'docs',
  siteDir: 'astra-docs',
  title: 'Documentation',
  tagline: '',
  // The site always has English (default locale, served at /) and Vietnamese (served at /vi/).
  // source: the language pages are written in first; the other language is the translation.
  // missing: 'error' fails the check for a page without a translation; 'warn' only reports it,
  // for a repo that is still being translated.
  // base: git ref that decides which pages count as new or changed for the translation rule.
  // fallbackBanner: a note on Vietnamese pages that are still shown in English (no translation yet).
  i18n: { source: 'en', missing: 'error', base: 'HEAD', fallbackBanner: true },
  // One version label for the whole documentation set (not Docusaurus snapshot versioning), shown in the
  // navbar, the footer and llms files. Empty: no label. docsStatus: optional word after it (draft, approved).
  // docsChangelog: repo-relative file that must mention each version; empty: not checked. See scripts/version.mjs.
  docsVersion: '',
  docsStatus: '',
  docsChangelog: '',
  // Warn when a page links to a decision record (ADR) dated after the page was last reviewed. See scripts/freshness.mjs.
  freshness: { enabled: true, decisions: ['**/adr/**', '**/decisions/**', 'adr/**', 'decisions/**'], dateKeys: ['last-reviewed', 'updated'] },
  // Astra Project Portal: Portal Home and the project's parts (wireframe, catalog...). See src/portal.mjs.
  portal: null,
  // Term map: project terms and codes tied to where they are defined; doc-check warns about a term used with
  // no link to it. { from: [glossary pages, deepest pinned headings are terms], map: { term: 'page.md#anchor' } }. See scripts/terms.mjs.
  terms: null,
  url: 'http://localhost',
  baseUrl: '/',
  repoUrl: '',
  exclude: [],
  allowExcludedLinkPrefixes: [],
  portlessName: '',
  frontmatter: { required: ['status', 'updated', 'owner'] },
  rowIdPattern: '^[A-Z][A-Z0-9]*(-[A-Z0-9]+)*-\\d+$',
  // Rows of a table whose first header cell is "#": id from the nearest heading's id. See src/rehype-row-ids.mjs.
  numberedRowIds: { heading: '^(.*)$', format: '{base}-{n}' },
  citations: 'file-line',
  // Role profiles (plugin folder profiles/): which kinds of pages the writer plans and which readers test them.
  profiles: ['backend'],
  knowledge: null,
  drift: { enabled: false, ignoreFile: 'docs-drift.ignore', checks: [] },
  // Cross-check of changed pages by a separate reviewer (see scripts/review.mjs). The reviewer is a Claude
  // session the script starts (claude -p, read-only tools, model claudeModel), unless the repo turns Codex on.
  // codex: 'off' (default) | 'optional' | 'required'. When not 'off', the Codex CLI reviews instead of Claude:
  //   'optional' skips with a note when the codex CLI is missing or logged out, 'required' fails then.
  //   model and effort (minimal|low|medium|high|xhigh; empty: ~/.codex/config.toml decides) are Codex settings.
  // claude: 'optional' (default) | 'required' | 'off', the same for the Claude reviewer; 'off' with codex 'off'
  //   means no review. claudeModel: sonnet (default), opus, fable, haiku or a claude-* id. claudeEffort:
  //   low|medium|high|xhigh|max, empty for the model's default.
  // pagesPerCall: pages per reviewer call; a larger set goes in parts (0: all in one call).
  // scope: 'changes' (default) sends a page reviewed before with the diff since review.base, so the reviewer checks
  //   the changed lines; 'pages' reviews every page in full.
  review: { scope: 'changes', codex: 'off', claude: 'optional', claudeModel: 'sonnet', claudeEffort: '', maxRounds: 3, base: 'HEAD', model: '', timeoutMinutes: 20, pagesPerCall: 8, effort: '' },
};

// Docusaurus drops its own default excludes when `exclude` is set, so they are re-added here.
export const DOCUSAURUS_DEFAULT_EXCLUDE = [
  '**/_*.{js,jsx,ts,tsx,md,mdx}',
  '**/_*/**',
  '**/*.test.{js,jsx,ts,tsx}',
  '**/__tests__/**',
  '**/node_modules/**',
];

export function findConfig(startDir) {
  let dir = path.resolve(startDir);
  for (;;) {
    for (const name of [CONFIG_NAME, LEGACY_CONFIG_NAME]) {
      const file = path.join(dir, name);
      if (fs.existsSync(file)) return file;
    }
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

export function loadConfig(startDir = process.cwd(), explicitFile) {
  const file = explicitFile ? path.resolve(explicitFile) : findConfig(startDir);
  if (!file || !fs.existsSync(file)) {
    throw new Error(`${CONFIG_NAME} not found from ${startDir}. Run doc-init first.`);
  }
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const cfg = {
    ...DEFAULTS,
    ...raw,
    frontmatter: { ...DEFAULTS.frontmatter, ...(raw.frontmatter || {}) },
    drift: { ...DEFAULTS.drift, ...(raw.drift || {}) },
    review: { ...DEFAULTS.review, ...(raw.review || {}) },
    i18n: { ...DEFAULTS.i18n, ...(raw.i18n || {}) },
    freshness: { ...DEFAULTS.freshness, ...(raw.freshness || {}) },
  };
  if (!cfg.baseUrl.startsWith('/')) cfg.baseUrl = `/${cfg.baseUrl}`;
  // "docsVersion": 4 is read as "4".
  cfg.docsVersion = cfg.docsVersion == null ? '' : String(cfg.docsVersion).trim();
  cfg.docsStatus = cfg.docsStatus == null ? '' : String(cfg.docsStatus).trim();
  if (!cfg.baseUrl.endsWith('/')) cfg.baseUrl += '/';
  cfg.repoUrl = String(cfg.repoUrl || '').replace(/\/+$/, '');
  if (!['error', 'warn'].includes(cfg.i18n.missing)) throw new Error(`i18n.missing must be "error" or "warn" in ${path.basename(file)}`);
  // review.timeoutMinutes: minutes per Codex call; null, false or 0 means no limit (stored as 0).
  { const t = cfg.review.timeoutMinutes; if (t == null || t === false) cfg.review.timeoutMinutes = 0; else if (typeof t !== 'number' || !(t >= 0)) throw new Error(`review.timeoutMinutes must be a number of minutes, or 0 or null for no limit, in ${path.basename(file)}`); }
  cfg.review.effort = cfg.review.effort == null ? '' : String(cfg.review.effort).trim();
  if (cfg.review.effort && !['minimal', 'low', 'medium', 'high', 'xhigh'].includes(cfg.review.effort)) throw new Error(`review.effort must be one of minimal, low, medium, high, xhigh (or empty) in ${path.basename(file)}`);
  if (!['changes', 'pages'].includes(cfg.review.scope)) throw new Error(`review.scope must be "changes" or "pages" in ${path.basename(file)}`);
  for (const k of ['codex', 'claude']) if (!['off', 'optional', 'required'].includes(cfg.review[k])) throw new Error(`review.${k} must be "off", "optional" or "required" in ${path.basename(file)}`);
  cfg.review.claudeModel = String(cfg.review.claudeModel ?? '').trim() || 'sonnet';
  if (/^(gpt|o\d|codex)/i.test(cfg.review.claudeModel)) throw new Error(`review.claudeModel "${cfg.review.claudeModel}" is not a Claude model; use sonnet, opus, fable, haiku or a claude-* id (review.model is the Codex model) in ${path.basename(file)}`);
  cfg.review.claudeEffort = cfg.review.claudeEffort == null ? '' : String(cfg.review.claudeEffort).trim();
  if (cfg.review.claudeEffort && !['low', 'medium', 'high', 'xhigh', 'max'].includes(cfg.review.claudeEffort)) throw new Error(`review.claudeEffort must be one of low, medium, high, xhigh, max (or empty) in ${path.basename(file)}`);
  if (!Number.isInteger(cfg.review.pagesPerCall) || cfg.review.pagesPerCall < 0) throw new Error(`review.pagesPerCall must be a whole number of pages (0: all in one call) in ${path.basename(file)}`);
  if (!['en', 'vi'].includes(cfg.i18n.source)) throw new Error(`i18n.source must be "en" or "vi" in ${path.basename(file)}`);
  const repoRoot = path.dirname(file);
  const sourceDir = path.resolve(repoRoot, cfg.source);
  const siteDirAbs = path.resolve(repoRoot, cfg.siteDir);
  // English pages are the docs folder (Docusaurus' default locale). Vietnamese pages sit where
  // Docusaurus reads translations from; it has no setting to read them from anywhere else.
  const localeDirs = { en: sourceDir, vi: path.join(siteDirAbs, VI_DIR) };
  const translation = cfg.i18n.source === 'en' ? 'vi' : 'en';
  const rel = (d) => toPosix(path.relative(repoRoot, d));
  return {
    ...cfg,
    configFile: file,
    repoRoot,
    sourceDir,
    siteDirAbs,
    localeDirs,
    originalLocale: cfg.i18n.source,
    translationLocale: translation,
    originalDir: localeDirs[cfg.i18n.source],
    translationDir: localeDirs[translation],
    originalRel: rel(localeDirs[cfg.i18n.source]),
    translationRel: rel(localeDirs[translation]),
    excludeAll: [...DOCUSAURUS_DEFAULT_EXCLUDE, ...cfg.exclude],
  };
}

export const VI_DIR = 'i18n/vi/docusaurus-plugin-content-docs/current';

// Which language a page file belongs to, and its path relative to that language's folder.
export function localeOf(cfg, file) {
  for (const locale of ['vi', 'en']) {
    const dir = cfg.localeDirs[locale];
    if (file === dir || file.startsWith(dir + path.sep)) return { locale, dir, rel: toPosix(path.relative(dir, file)) };
  }
  return null;
}


// Classifies a relative link found in a source page.
//   outside  -> target is outside the docs source directory (repoPath is set)
//   excluded -> target is a docs file that the site does not publish
//   inside   -> a normal docs page or asset
//   skip     -> not a relative file link (external URL, absolute path, bare #anchor)
export function classifyLink(cfg, isExcluded, fromFile, url) {
  if (!url || /^([a-z][a-z0-9+.-]*:|\/\/|\/|#|\?)/i.test(url)) return { kind: 'skip' };
  const m = /^([^#?]*)(.*)$/.exec(url);
  let rel;
  try { rel = decodeURI(m[1]); } catch { rel = m[1]; }
  // A translated page keeps the links of its original, so the link is resolved as if the page sat
  // at the same place in the docs folder. `local` is the target inside the page's own language.
  const at = localeOf(cfg, fromFile);
  const logicalFrom = at ? path.join(cfg.sourceDir, at.rel) : fromFile;
  const abs = path.resolve(path.dirname(logicalFrom), rel);
  const suffix = m[2];
  const repoPath = toPosix(path.relative(cfg.repoRoot, abs));
  const inSource = abs === cfg.sourceDir || abs.startsWith(cfg.sourceDir + path.sep);
  if (!inSource) return { kind: 'outside', abs, repoPath, suffix };
  const docPath = toPosix(path.relative(cfg.sourceDir, abs));
  if (isExcluded(docPath)) {
    const allowed = cfg.allowExcludedLinkPrefixes.some((p) => docPath.startsWith(p));
    return { kind: 'excluded', abs, repoPath, docPath, suffix, allowed };
  }
  return { kind: 'inside', abs, docPath, suffix, local: at ? path.join(at.dir, docPath) : abs };
}

// URL path (without baseUrl) of a docs page, for linking to a page that has no translation yet:
// Docusaurus still serves it under the other language with the original's text. Follows the docs plugin's
// own rules (slug.js, numberPrefix.js): "slug" from the frontmatter, absolute or relative to the folder;
// else "id" or the file name; a number prefix ("01-intro") is dropped, a date or version ("2026-07-03-x",
// "1.2-x") is not; index, README or a file named like its folder is the folder's page.
const IGNORED_PREFIX = /^\d+[-_.]\d+/;
const NUMBER_PREFIX = /^(?<n>\d+)\s*[-_.]+\s*(?<rest>[^-_.\s].*)$/;
export const stripNumberPrefix = (name) => (IGNORED_PREFIX.test(name) ? name : NUMBER_PREFIX.exec(name)?.groups.rest ?? name);
export function pagePath(file, docPath) {
  const m = /^---\n([\s\S]*?)\n---/.exec(fs.readFileSync(file, 'utf8'));
  const fm = (key) => { const x = m && new RegExp(`^${key}:\\s*(.+?)\\s*$`, 'm').exec(m[1]); return x ? x[1].replace(/^['"]|['"]$/g, '') : undefined; };
  const segs = docPath.replace(/\.mdx?$/, '').split('/');
  const fileName = segs.pop();
  const dirSlug = segs.length ? `/${segs.map(stripNumberPrefix).join('/')}/` : '/';
  const slug = fm('slug');
  const clean = (p) => `/${p.replace(/^\/+|\/+$/g, '')}/`.replace('//', '/');
  if (slug && slug.startsWith('/')) return clean(slug);
  if (!slug && ['index', 'readme', (segs[segs.length - 1] || '').toLowerCase()].includes(fileName.toLowerCase())) return dirSlug;
  const base = slug ?? fm('id') ?? stripNumberPrefix(fileName);
  return clean(path.posix.normalize(`${dirSlug}${base}`));
}

// Who reviews changed pages: 'codex' when the repo turned Codex on, else 'claude' unless that is off too, else ''.
export const activeReviewer = (cfg) => (cfg.review.codex !== 'off' ? 'codex' : cfg.review.claude !== 'off' ? 'claude' : '');
