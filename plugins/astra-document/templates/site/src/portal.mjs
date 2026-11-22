// Astra Project Portal: one entry point per project. The parts (docs site, clickable wireframe, screen
// catalog, UX explainer, design tokens, design system, or any other) and their status are declared in
// "portal" in astra-docs.config.json. The plugin frames, links and checks the parts; it does not draw them.
// Used by the site (navbar links), by scripts/portal.mjs (checks, Portal Home). Node builtins only.
//
//   "portal": {
//     "title": "Orders",                                   optional, defaults to the site title
//     "home": { "en": "/en/", "vi": "/" },                 where Portal Home is served, per language
//     "phase": "wireframe",                                optional, the phase the project is in
//     "parts": [{ "id": "catalog", "title": { "en": "Screen catalog", "vi": "Catalog màn hình" },
//                 "href": { "en": "/en/catalog.html", "vi": "/catalog.html" }, "status": "ready",
//                 "phase": "wireframe", "summary": { "en": "...", "vi": "..." }, "image": "/img/catalog.jpg",
//                 "version": "1.2" }]
//   }
// A text value is a string (both languages) or { "en": ..., "vi": ... }.
// A card shows the part's "version"; a part with none that links into the docs site (the docs home, or a part
// of kind "docs" under baseUrl) shows docsVersion, the version of the whole documentation set.
//
// Sections (optional): Portal Home in groups, in this order. A section with "system": true is one system of the
// project (the app, the backend dashboard, a web app) and always shows the full set of kinds below, in that
// order: a kind with no part is a "Not yet" card. Each part then names its "section", and in a system its
// "kind"; a part with no kind comes after the kinds. A part's title defaults to its kind's name.
//     "sections": [{ "id": "general", "title": { "en": "General", "vi": "Chung" } },
//                  { "id": "mobile", "title": "Mobile", "summary": { "en": "The app", "vi": "Ứng dụng" }, "system": true }],
//     "parts": [{ "id": "app-wireframe", "section": "mobile", "kind": "wireframe", "href": "/wireframe-app.html", "status": "draft" }]
// A system with "placeholders": false keeps the order and the one-part-per-kind rule but shows no "Not yet" card
// for a kind it lacks (a part declared "not-yet" still shows).
//
// "accent": "#e64a2e" (optional): the project colour for section titles, the card border on hover and the
// keyboard focus ring. Without it they stay as they were.

import path from 'node:path';

export const PART_STATUS = ['ready', 'draft', 'not-yet'];
export const LOCALES = ['en', 'vi'];
// The kinds of document every system of a project has, in the order Portal Home shows them.
export const SYSTEM_KINDS = {
  docs: { en: 'Docs', vi: 'Tài liệu' },
  wireframe: { en: 'Clickable Wireframe', vi: 'Wireframe bấm thử' },
  catalog: { en: 'Screen & State Catalog', vi: 'Catalog màn hình và trạng thái' },
  explainer: { en: 'UX Explainer', vi: 'UX Explainer' },
  tokens: { en: 'Design Tokens', vi: 'Design Tokens' },
  'design-system': { en: 'Design System', vi: 'Design System' },
};
// A part's title: its own, else the name of its kind.
export const partTitle = (part, locale) => pick(part.title, locale) || (SYSTEM_KINDS[part.kind] ? SYSTEM_KINDS[part.kind][locale] : '');
// The sections of Portal Home with their cards: a system gets one card per kind (the part, or a "Not yet"
// placeholder), then its parts without a kind. Without portal.sections, one unnamed section with every part.
export function portalSections(cfg) {
  const p = cfg.portal;
  const parts = Array.isArray(p.parts) ? p.parts.filter(Boolean) : [];
  if (!Array.isArray(p.sections) || !p.sections.length) return [{ id: '', title: '', parts }];
  const seen = new Set();
  return p.sections.filter((s) => s && s.id && !seen.has(s.id) && seen.add(s.id)).map((s) => {
    const own = parts.filter((x) => x.section === s.id);
    if (!s.system) return { ...s, parts: own };
    const byKind = Object.keys(SYSTEM_KINDS).map((kind) => own.find((x) => x.kind === kind) || (s.placeholders === false ? null : { id: `${s.id}-${kind}`, kind, status: 'not-yet', placeholder: true })).filter(Boolean);
    return { ...s, parts: [...byKind, ...own.filter((x) => !SYSTEM_KINDS[x.kind])] };
  }).filter((s) => (s.system && s.placeholders !== false) || s.parts.length);
}

// The background of Portal Home; an accent needs 3:1 contrast on it.
export const PAGE_BACKGROUND = '#f6f7f8';
// portal.accent when it is a hex colour (#rgb or #rrggbb), else ''.
export const ACCENT = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
export const portalAccent = (cfg) => (typeof cfg.portal?.accent === 'string' && ACCENT.test(cfg.portal.accent.trim()) ? cfg.portal.accent.trim() : '');

// WCAG contrast ratio of two hex colours.
export function contrast(a, b) {
  const lum = (hex) => {
    let h = hex.slice(1);
    if (h.length === 3) h = h.replace(/./g, '$&$&');
    const [r, g, bl] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

const T = {
  en: { menu: 'Project', home: 'Project home', docs: 'Docs', draft: 'draft', ready: 'Ready', 'not-yet': 'Not yet', phase: 'Phase', docsVersion: 'Docs version', version: 'Version' },
  vi: { menu: 'Dự án', home: 'Trang dự án', docs: 'Tài liệu', draft: 'nháp', ready: 'Sẵn sàng', 'not-yet': 'Chưa có', phase: 'Giai đoạn', docsVersion: 'Phiên bản tài liệu', version: 'Phiên bản' },
};
export const portalText = (locale) => T[locale] || T.en;
T.en.draftStatus = 'Draft';
T.vi.draftStatus = 'Bản nháp';

// The value of a text field in one language: a string, or the language's entry, else English.
export function pick(v, locale) {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  return v[locale] ?? v.en ?? Object.values(v)[0] ?? '';
}

// An href for one language. One path for both languages is read as the English address: in the Vietnamese
// build a page path of the docs site (under baseUrl, no file extension) gets the site's Vietnamese prefix
// (baseUrl + "vi/"), so the reader stays in Vietnamese. Full URLs, paths outside the site and files such as
// /catalog.html (often served beside the docs, in one copy) are left as written.
const isFile = (h) => /\.[a-z0-9]+$/i.test(h.split(/[?#]/)[0]);
export function localHref(cfg, v, locale) {
  const h = pick(v, locale);
  if (locale !== 'vi' || typeof v !== 'string' || !h.startsWith(cfg.baseUrl) || h.startsWith('//') || isFile(h)) return h;
  const rest = h.slice(cfg.baseUrl.length);
  return rest === 'vi' || rest.startsWith('vi/') ? h : `${cfg.baseUrl}vi/${rest}`;
}

// Portal Home for one language. One path names the English Portal Home; the Vietnamese one is written beside
// it (portal/vi/index.html), so the Vietnamese address is that path plus "vi/".
export function localHome(v, locale) {
  const h = pick(v, locale);
  if (locale !== 'vi' || typeof v !== 'string' || !h) return h;
  if (h.endsWith('/')) return `${h}vi/`;
  if (h.endsWith('/index.html')) return `${h.slice(0, -'index.html'.length)}vi/index.html`;
  return h;
}

// The site's own addresses, so the docs part is not linked from its own navbar in either language, whether
// its href names one address for both languages or one per language.
const ownPaths = (cfg) => [cfg.baseUrl, `${cfg.baseUrl}vi/`];

// The version a card shows: the part's own, else docsVersion for a part that links into the docs site.
// "1.2" is shown as v1.2; a version that does not start with a digit is shown as written.
export function partVersion(cfg, part, locale) {
  if (part.status === 'not-yet') return '';
  let v = part.version != null ? String(part.version).trim() : '';
  if (!v && cfg.docsVersion) {
    const href = localHref(cfg, part.href, locale);
    if (href && (ownPaths(cfg).includes(href) || (part.kind === 'docs' && href.startsWith(cfg.baseUrl) && !href.startsWith('//')))) v = String(cfg.docsVersion);
  }
  return v && /^\d/.test(v) ? `v${v}` : v;
}

// Phases the portal knows by id get a label in each language; any other value is shown as written.
const PHASES = {
  prd: { en: 'PRD', vi: 'PRD' },
  wireframe: { en: 'Wireframe', vi: 'Wireframe' },
  'ui-design': { en: 'UI design', vi: 'Thiết kế UI' },
  'dev-handoff': { en: 'Dev handoff', vi: 'Bàn giao dev' },
};
export const phaseLabel = (v, locale) => { const s = pick(v, locale); return PHASES[s] ? PHASES[s][locale] || PHASES[s].en : s; };
const escHtml = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// A raw link: Docusaurus would put its baseUrl in front of a path in a navbar href, and the parts live
// outside the docs site (above its baseUrl).
const linkItem = (label, href) => ({ type: 'html', value: `<a class="dropdown__link" href="${escHtml(href)}">${escHtml(label)}</a>` });

// Portal Home per language, for the navbar brand (src/theme/Logo): null without a portal home.
export function portalHomes(cfg) {
  const p = cfg.portal;
  if (!p || !p.home) return null;
  return Object.fromEntries(LOCALES.map((l) => [l, localHome(p.home, l)]).filter(([, h]) => h));
}

// Navbar items for one language: a "Project" menu with Portal Home and every part that has a page.
// Parts that are "not-yet" stay off the menu (Portal Home shows them). Empty when there is no portal.
export function portalNavItems(cfg, locale) {
  const p = cfg.portal;
  if (!p || !Array.isArray(p.parts)) return [];
  const t = portalText(locale);
  const items = [];
  const home = localHome(p.home, locale);
  if (home) items.push(linkItem(t.home, home));
  for (const section of portalSections(cfg)) {
    const links = [];
    for (const part of section.parts) {
      const href = localHref(cfg, part.href, locale);
      if (!href || part.status === 'not-yet' || ownPaths(cfg).includes(href)) continue;
      links.push(linkItem(`${partTitle(part, locale)}${part.status === 'draft' ? ` (${t.draft})` : ''}`, href));
    }
    // A section's links come under its name, which is not a link.
    if (links.length && section.title) items.push({ type: 'html', value: `<span class="dropdown__link portal-menu-section">${escHtml(pick(section.title, locale))}</span>` });
    items.push(...links);
  }
  // With a Portal Home the site name leads there, so the docs home gets its own item.
  const docs = home ? [{ to: '/', label: t.docs, position: 'left', activeBaseRegex: '^$' }] : [];
  return items.length ? [...docs, { type: 'dropdown', label: pick(p.menuLabel, locale) || t.menu, position: 'left', items }] : docs;
}

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const DEFAULT_REQUIREMENT_PATTERN = '\\bREQ-\\d+\\b';
export const requirementRegex = (cfg) => new RegExp((cfg.portal && cfg.portal.requirementPattern) || DEFAULT_REQUIREMENT_PATTERN);

// Requirements defined on a page: table rows whose first cell is exactly an id. The second cell is the
// requirement, the third (when there is one) its acceptance criteria. Code fences are skipped.
// onDup(id) is called for an id defined a second time on the page.
export function requirementRows(text, idRegex, onDup) {
  const out = {};
  const whole = new RegExp(`^(?:${idRegex.source.replace(/^\\b|\\b$/g, '')})$`);
  let fence = false;
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) { fence = !fence; continue; }
    if (fence || !/^\s*\|/.test(line)) continue;
    const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
    const id = cells[0].replace(/^`|`$/g, '').replace(/^\*\*|\*\*$/g, '');
    if (cells.length >= 2 && whole.test(id)) {
      if (id in out && onDup) onDup(id);
      out[id] = { requirement: cells[1], acceptance: cells[2] || '' };
    }
  }
  return out;
}

// Requirements of one page, each with where it is defined: `page` (the file, from the repo root) and `url`
// (the page on the docs site in that language, with the row's anchor, which the site gives every row
// whose first cell is an id). pagePath comes from site-config.mjs; it reads the page's slug.
export function pageRequirements(cfg, locale, file, docPath, text, onDup, pagePath) {
  const rows = requirementRows(text, requirementRegex(cfg), onDup);
  const page = path.relative(cfg.repoRoot, file).split(path.sep).join('/');
  const url = `${cfg.baseUrl}${locale === 'vi' ? 'vi/' : ''}${pagePath(file, docPath).replace(/^\//, '')}`;
  for (const [id, r] of Object.entries(rows)) rows[id] = { ...r, page, url: `${url}#${id}` };
  return rows;
}

// requirements.json text: ids in natural order (REQ-2 before REQ-10), so the build and the check agree.
export function requirementsJson(reqs) {
  const keys = Object.keys(reqs).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  return `${JSON.stringify(Object.fromEntries(keys.map((k) => [k, reqs[k]])), null, 2)}\n`;
}

// Portal Home for one language: a standalone page with one card per part, "Not yet" parts included.
export function renderPortalHome(cfg, locale) {
  const p = cfg.portal;
  const t = portalText(locale);
  const title = pick(p.title, locale) || cfg.title;
  const other = locale === 'vi' ? 'en' : 'vi';
  // The other language's Portal Home: from portal.home per language, else the file beside this one
  // (portal/index.html and portal/vi/index.html), which holds when the two are staged side by side.
  const otherHome = (typeof p.home === 'object' && p.home && p.home[other]) || (locale === 'vi' ? '../' : 'vi/');
  const docsHome = `${cfg.baseUrl}${locale === 'vi' ? 'vi/' : ''}`;
  const meta = [
    p.phase ? `${t.phase}: ${esc(phaseLabel(p.phase, locale))}` : '',
    cfg.docsVersion ? `${t.docsVersion} ${esc(cfg.docsVersion)}${cfg.docsStatus ? ` (${esc(cfg.docsStatus)})` : ''}` : '',
  ].filter(Boolean).join(' · ');
  const statusLabel = { ready: t.ready, draft: t.draftStatus, 'not-yet': t['not-yet'] };
  const sections = portalSections(cfg);
  const accent = portalAccent(cfg);
  // Without sections the cards are the page's second level; in sections, the third.
  const h = sections[0].title ? 'h3' : 'h2';
  const card = (part) => {
    const href = localHref(cfg, part.href, locale);
    const live = part.status !== 'not-yet' && href;
    const version = partVersion(cfg, part, locale);
    const img = part.image ? `<div class="shot" style="background-image:url('${esc(pick(part.image, locale))}')"></div>` : '';
    const body = `${img}<div class="text"><${h}>${esc(partTitle(part, locale))}</${h}>${part.summary ? `<p>${esc(pick(part.summary, locale))}</p>` : ''}<div class="tags"><span class="status ${esc(part.status)}">${esc(statusLabel[part.status] || part.status)}</span>${part.phase ? `<span class="phase">${esc(phaseLabel(part.phase, locale))}</span>` : ''}${version ? `<span class="version" title="${esc(t.version)}">${esc(version)}</span>` : ''}</div></div>`;
    return live ? `<a class="card" href="${esc(href)}">${body}</a>` : `<div class="card off" aria-disabled="true">${body}</div>`;
  };
  const main = sections[0].title
    ? `<main>\n${sections.map((s) => `  <section>\n    <h2 class="section">${esc(pick(s.title, locale))}</h2>${s.summary ? `\n    <p class="section-summary">${esc(pick(s.summary, locale))}</p>` : ''}\n    <div class="grid">\n    ${s.parts.map(card).join('\n    ')}\n    </div>\n  </section>`).join('\n')}\n  </main>`
    : `<main class="grid">\n    ${sections[0].parts.map(card).join('\n    ')}\n  </main>`;
  return `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="astra-document portal">
<title>${esc(title)}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:${PAGE_BACKGROUND};color:#1c1e21;line-height:1.5}
  .wrap{max-width:1080px;margin:0 auto;padding:40px 24px}
  header{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:28px}
  h1{font-size:30px}
  .meta{color:#525860;font-size:14px;margin-top:4px}
  .links{display:flex;gap:16px;font-size:14px;white-space:nowrap}
  .links a{color:#1c1e21}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:20px}
  .card{display:flex;flex-direction:column;background:#fff;border:1px solid #dadde1;border-radius:12px;overflow:hidden;color:inherit;text-decoration:none}
  a.card:hover{border-color:#1c1e21}
  a.card:focus-visible{outline:2px solid #2e8555;outline-offset:2px}
  .card.off{opacity:.6}
  .shot{aspect-ratio:16/9;background:#eceef0 center/cover no-repeat;border-bottom:1px solid #dadde1}
  .text{padding:14px 16px 16px}
  .text h2,.text h3{font-size:18px;margin-bottom:4px}
  section{margin-bottom:40px}
  h2.section{font-size:22px;margin-bottom:14px}
  .section-summary{margin:-10px 0 14px}
  p{font-size:14px;color:#525860}
  .tags{display:flex;gap:8px;margin-top:10px;font-size:12px}
  .tags span{border:1px solid #dadde1;border-radius:999px;padding:1px 8px;color:#525860}
  .tags .version{margin-left:auto;border-color:transparent;font-variant-numeric:tabular-nums}
  .status.ready{border-color:#2e8555;color:#2e8555}
  .status.draft{border-color:#a96b00;color:#a96b00}${accent ? `
  h2.section{color:${accent}}
  a.card:hover{border-color:${accent}}
  a.card:focus-visible{outline-color:${accent}}` : ''}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div><h1>${esc(title)}</h1>${meta ? `<p class="meta">${meta}</p>` : ''}</div>
    <nav class="links"><a href="${esc(docsHome)}">${t.docs}</a><a href="${esc(otherHome)}" hreflang="${other}" lang="${other}">${other === 'vi' ? 'Tiếng Việt' : 'English'}</a></nav>
  </header>
  ${main}
</div>
</body>
</html>
`;
}
