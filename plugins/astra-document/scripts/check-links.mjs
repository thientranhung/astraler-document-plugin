// Checks every internal link and #anchor in the built site against the HTML that was built.
// Docusaurus' own anchor check cannot see ids added by rehype plugins (row ids), so it is off
// and this runs instead. Returns a list of { rule, file, line, message }.
import fs from 'node:fs';
import path from 'node:path';
import { pick, localHome } from '../templates/site/src/portal.mjs';

const ASSET = /\.(svg|png|jpe?g|gif|webp|ico|json|xml|css|js|txt|pdf|woff2?)$/i;
const attr = (name) => new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'g');
const unescape = (s) => s.replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"');

export function checkLinks(cfg) {
  const build = path.join(cfg.siteDirAbs, 'build');
  const problems = [];
  if (!fs.existsSync(path.join(build, 'index.html'))) {
    return [{ rule: 'no-home', file: cfg.source, line: 0, message: 'the build has no home page; give one page "slug: /" in its frontmatter' }];
  }
  const pages = new Map();
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.html')) pages.set(p, fs.readFileSync(p, 'utf8'));
    }
  })(build);
  const ids = new Map();
  for (const [p, html] of pages) {
    ids.set(p, new Set([...html.matchAll(attr('id'))].map((m) => unescape(m[1] ?? m[2] ?? m[3]))));
  }
  const origin = 'http://site.invalid';
  // Portal Home and the parts are served by the project beside the docs site, not built by it.
  const portalPaths = new Set();
  // Portal Home is written beside the site, so its addresses (English and the Vietnamese one beside it) are not
  // build pages. A part's address is exempt as written; its Vietnamese form inside the site is checked like a page.
  for (const v of cfg.portal ? [cfg.portal.home, ...(cfg.portal.parts || []).map((x) => x && x.href)] : []) {
    for (const l of ['en', 'vi']) { const h = pick(v, l); if (h && h.startsWith('/')) portalPaths.add(h.split('#')[0]); }
  }
  for (const l of ['en', 'vi']) { const h = cfg.portal && localHome(cfg.portal.home, l); if (h && h.startsWith('/')) portalPaths.add(h.split('#')[0]); }
  const seen = new Set();
  for (const [p, html] of pages) {
    const relPage = path.relative(build, p).split(path.sep).join('/');
    if (relPage.endsWith('404.html')) continue;
    const pageUrl = new URL(cfg.baseUrl + relPage.replace(/index\.html$/, ''), origin);
    // Inside a Vietnamese page's article, a link back into the English site is a translation slip.
    const viPage = relPage.startsWith('vi/');
    const articleStart = html.indexOf('<article');
    const articleEnd = html.indexOf('</article>');
    // The note on a page still in English links to the English page on purpose.
    const noteStart = viPage ? html.indexOf('translation-fallback') : -1;
    const noteEnd = noteStart >= 0 ? html.indexOf('</blockquote>', noteStart) : -1;
    for (const m of html.matchAll(attr('href'))) {
      const href = unescape(m[1] ?? m[2] ?? m[3]);
      if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) continue;
      let url;
      try { url = new URL(href, pageUrl); } catch { continue; }
      if (!url.pathname.startsWith(cfg.baseUrl) || portalPaths.has(url.pathname)) continue;
      let rel;
      try { rel = decodeURIComponent(url.pathname.slice(cfg.baseUrl.length)); } catch { rel = url.pathname.slice(cfg.baseUrl.length); }
      const add = (why) => {
        const key = `${relPage} -> ${href}`;
        if (seen.has(key)) return;
        seen.add(key);
        problems.push({ rule: 'broken-link', file: `${cfg.siteDir}/build/${relPage}`, line: 0, message: `link to ${href} ${why}` });
      };
      if (ASSET.test(rel)) continue;
      if (viPage && m.index > articleStart && m.index < articleEnd && !(m.index > noteStart && m.index < noteEnd) && !rel.startsWith('vi/') && rel !== 'vi') {
        const key = `${relPage} => ${href}`;
        if (!seen.has(key)) {
          seen.add(key);
          problems.push({ rule: 'translation-link', file: `${cfg.siteDir}/build/${relPage}`, line: 0, message: `link to ${href} leaves the Vietnamese site and lands on the English page` });
        }
        continue;
      }
      let target = path.join(build, rel);
      if (rel === '' || rel.endsWith('/')) target = path.join(target, 'index.html');
      else if (!pages.has(target) && pages.has(path.join(target, 'index.html'))) target = path.join(target, 'index.html');
      if (!pages.has(target)) {
        // Non-HTML files (the exported .md copies) only need to exist.
        if (!/\.html?$/.test(rel) && fs.existsSync(target) && fs.statSync(target).isFile()) continue;
        add('has no page');
        continue;
      }
      const anchor = url.hash ? decodeURIComponent(url.hash.slice(1)) : '';
      if (anchor && !ids.get(target).has(anchor)) add(`has no anchor "#${anchor}" on the target page`);
    }
  }
  return { problems, pageCount: pages.size };
}

// llms.txt and llms-full.txt, once per language: both exist, every URL in llms.txt is a Markdown
// file that was built, and both list exactly the published pages.
export function checkLlms(cfg, expectedPages) {
  const problems = [];
  const site = `${cfg.url.replace(/\/+$/, '')}${cfg.baseUrl}`;
  for (const locale of ['en', 'vi']) {
    const root = path.join(cfg.siteDirAbs, 'build', locale === 'vi' ? 'vi' : '');
    const shown = (f) => `${cfg.siteDir}/build/${locale === 'vi' ? 'vi/' : ''}${f}`;
    const add = (f, message) => problems.push({ rule: 'llms', file: shown(f), line: 0, message });
    const read = (f) => (fs.existsSync(path.join(root, f)) ? fs.readFileSync(path.join(root, f), 'utf8') : null);
    const index = read('llms.txt');
    const full = read('llms-full.txt');
    if (index === null) add('llms.txt', 'was not built');
    if (full === null) add('llms-full.txt', 'was not built');
    if (index !== null) {
      // Titles may hold brackets; the exporter escapes them (\[ \]).
      const urls = [...index.matchAll(/^- \[(?:\\.|[^\\\]])*\]\(([^)\s]+)\)/gm)].map((m) => m[1]);
      for (const u of urls) {
        const file = u.startsWith(site) ? path.join(cfg.siteDirAbs, 'build', decodeURIComponent(u.slice(site.length))) : null;
        if (!file || !fs.existsSync(file)) add('llms.txt', `lists ${u}, which is not a file in the build`);
        else if (locale === 'vi' && !u.startsWith(`${site}vi/`)) add('llms.txt', `lists ${u}, which is not a Vietnamese page`);
      }
      if (urls.length !== expectedPages) add('llms.txt', `lists ${urls.length} page(s), the site publishes ${expectedPages}`);
    }
    if (full !== null) {
      // Count the page headers the exporter writes (a title, then "Source: <page URL>"), not any body line that starts with "Source:".
      const n = [...full.matchAll(/(?:^|\n\n---\n\n)# [^\n]*\n\nSource: (\S+)\n/g)].filter((m) => m[1].startsWith(site)).length;
      if (n !== expectedPages) add('llms-full.txt', `holds ${n} page(s), the site publishes ${expectedPages}`);
    }
  }
  return problems;
}

// Sidebar category labels that are the same in both languages: the folder names and _category_.json
// labels are English, and the Vietnamese ones live in
// <siteDir>/i18n/vi/docusaurus-plugin-content-docs/current.json. Read from the built home page of each
// language (top-level categories). A label that has an entry in current.json is taken as decided, even
// when it is the same word in both languages (API, Dashboard).
export function checkCategoryLabels(cfg) {
  const read = (l) => {
    const f = path.join(cfg.siteDirAbs, 'build', l === 'vi' ? 'vi' : '', 'index.html');
    if (!fs.existsSync(f)) return null;
    return [...fs.readFileSync(f, 'utf8').matchAll(/menu__link--sublist[^>]*>(?:<span[^>]*>)?([^<]+)</g)].map((m) => unescape(m[1]).trim());
  };
  const en = read('en');
  const vi = read('vi');
  if (!en || !vi || !en.length) return [];
  // A label with its own entry in current.json was decided on, even when it is the same word in both.
  let entries = {};
  try { entries = JSON.parse(fs.readFileSync(path.join(cfg.siteDirAbs, 'i18n', 'vi', 'docusaurus-plugin-content-docs', 'current.json'), 'utf8')); } catch { entries = {}; }
  const decided = (label) => Object.keys(entries).some((k) => /^sidebar\.[^.]+\.category\./.test(k) && k.replace(/^sidebar\.[^.]+\.category\./, '') === label);
  const same = [...new Set(vi.filter((label) => en.includes(label) && !decided(label)))];
  if (!same.length) return [];
  return [{ rule: 'translation-category', file: `${cfg.siteDir}/i18n/vi/docusaurus-plugin-content-docs/current.json`, message: `${same.length} of ${new Set(vi).size} sidebar category label(s) read the same in Vietnamese as in English: ${same.slice(0, 12).join(', ')}${same.length > 12 ? ', ...' : ''}. Add "sidebar.docs.category.<label>": { "message": "<Vietnamese label>" } entries to this file (a label that is the same word in both languages gets an entry with that word)` }];
}
