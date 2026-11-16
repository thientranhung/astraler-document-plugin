// Source lint for published pages. Returns a list of { rule, file, line, message }.
//   frontmatter        required keys (status, updated, owner by default) are present
//   bare-tag           <word> outside a code span: CommonMark treats it as HTML and the text vanishes
//   duplicate-heading  two headings with the same text and no pinned {#id}: the second anchor is
//                      "<slug>-1" and silently changes when either heading moves
//   duplicate-id       the same {#id} pinned twice on one page
//   link-excluded      link to a docs page the site does not publish (outside allowed prefixes)
//   link-missing       relative link whose target file does not exist (in the page's own language)
//   link-folder        relative link to a folder of the docs that has no index page: the folder exists on
//                      disk but the site has no page at that address
//   home-roles         (warning, checkHome) the home page (slug: /) has no "Read by role" section ({#read-by-role}), so a human reader
//                      has no way in (checked in the source language; i18n.mjs keeps the ids of the
//                      translation the same)
//   runbook-sections   a page with "type: runbook" lacks one of the sections {#symptom} {#check} {#fix}
//                      {#escalate}: an operator on call needs all four
//   admonition-title   ":::note Title" (Docusaurus 2): Docusaurus 3 prints the line as text; the title goes in
//                      brackets, ":::note[Title]", with the body on the lines below
//   translation-link   a Vietnamese page links to the site by full URL without /vi/, so the reader
//                      lands on the English page
// Both language folders are linted; a problem is reported on the file it is in.
import fs from 'node:fs';
import path from 'node:path';
import { classifyLink } from '../templates/site/src/site-config.mjs';
import { publishedPages, parsePage, toPosix } from './lib/util.mjs';

const HTML_TAGS = new Set(`a abbr address area article aside audio b base bdi bdo blockquote body br button canvas caption
cite code col colgroup data datalist dd del details dfn dialog div dl dt em embed fieldset figcaption figure footer form h1
h2 h3 h4 h5 h6 head header hgroup hr html i iframe img input ins kbd label legend li link main map mark menu meta meter nav
noscript object ol optgroup option output p picture pre progress q rp rt ruby s samp script search section select slot small
source span strong style sub summary sup table tbody td template textarea tfoot th thead time title tr track u ul var video
wbr svg path g circle rect line polyline polygon text defs use center font`.split(/\s+/));

const RUNBOOK_SECTIONS = ['symptom', 'check', 'fix', 'escalate'];

const slugText = (t) => t.replace(/[`*_]/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim().toLowerCase();

export function lint(cfg, isExcluded) {
  const problems = [];
  const siteUrl = `${cfg.url.replace(/\/+$/, '')}${cfg.baseUrl}`;
  const pages = ['en', 'vi'].flatMap((locale) => publishedPages(cfg, isExcluded, cfg.localeDirs[locale]).map((rel) => ({ locale, rel })));
  for (const { locale, rel } of pages) {
    const file = path.join(cfg.localeDirs[locale], rel);
    const shown = toPosix(path.relative(cfg.repoRoot, file));
    const add = (rule, line, message) => problems.push({ rule, file: shown, line, message });
    const { frontmatter, body } = parsePage(fs.readFileSync(file, 'utf8'));
    const isMdx = rel.endsWith('.mdx');

    for (const key of cfg.frontmatter.required) {
      if (!frontmatter[key]) add('frontmatter', 1, `frontmatter is missing "${key}"`);
    }

    const headings = new Map();
    const ids = new Map();
    const pinned = new Set(body.filter((l) => !l.code).map((l) => /^#{2,6}\s.*\{#([\w-]+)\}\s*$/.exec(l.raw)?.[1]).filter(Boolean));
    if (locale === cfg.i18n.source && frontmatter.type === 'runbook') {
      const missing = RUNBOOK_SECTIONS.filter((id) => !pinned.has(id));
      if (missing.length) add('runbook-sections', 1, `a runbook needs the sections ${missing.map((id) => `{#${id}}`).join(' ')} (symptom, check, fix, when to call someone; see the backend profile's page templates)`);
    }
    for (const l of body) {
      if (l.code) continue;

      const h = /^(#{1,6})\s+(.*?)\s*$/.exec(l.raw);
      if (h) {
        const pin = /\s*\{#([\w-]+)\}$/.exec(h[2]);
        if (pin) {
          if (ids.has(pin[1])) add('duplicate-id', l.n, `heading id "${pin[1]}" is already used on line ${ids.get(pin[1])}`);
          else ids.set(pin[1], l.n);
        }
        const key = slugText(pin ? h[2].slice(0, pin.index) : h[2]);
        const group = headings.get(key) || [];
        group.push({ n: l.n, pinned: Boolean(pin), text: key });
        headings.set(key, group);
      }

      const adm = /^\s*(:{3,})\s*(note|tip|info|caution|warning|danger|important|success|secondary)[ \t]+([^\s[{].*?)\s*$/.exec(l.raw);
      if (adm) add('admonition-title', l.n, `"${adm[1]}${adm[2]} ${adm[3]}" is Docusaurus 2 syntax: Docusaurus 3 prints it as text and the build does not warn. Write ${adm[1]}${adm[2]}[${adm[3]}] and put the body on the lines below`);

      for (const m of l.prose.matchAll(/<\/?([A-Za-z][A-Za-z0-9-]*)(?=[\s>/])[^<>]*>/g)) {
        const tag = m[1];
        if (HTML_TAGS.has(tag.toLowerCase()) || (isMdx && /^[A-Z]/.test(tag))) continue;
        add('bare-tag', l.n, `bare ${m[0]} is read as an HTML tag and its text disappears; write \`${m[0]}\``);
      }

      const urls = [...l.prose.matchAll(/(?<!!)\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)].map((m) => m[1]);
      const def = /^\s*\[[^\]]+\]:\s*(\S+)/.exec(l.prose);
      if (def) urls.push(def[1]);
      for (const url of urls) {
        const c = classifyLink(cfg, isExcluded, file, url);
        if (c.kind === 'skip') {
          if (locale === 'vi' && url.startsWith(siteUrl) && !url.startsWith(`${siteUrl}vi/`)) {
            add('translation-link', l.n, `link to ${url} leaves the Vietnamese site; link to the page file instead, as the original does`);
          }
          continue;
        }
        if (c.kind === 'excluded') {
          if (!c.allowed) add('link-excluded', l.n, `link to ${url} points at a page excluded from the site (${c.docPath})`);
        } else if (!fs.existsSync(c.local || c.abs) && !fs.existsSync(c.abs)) {
          // (a target that exists only in the other language is a missing translation, reported by i18n.mjs)
          add('link-missing', l.n, `link to ${url} points at a file that does not exist`);
        } else {
          const dir = [c.local, c.abs].find((p) => p && fs.existsSync(p));
          if (dir && fs.statSync(dir).isDirectory() && dir.startsWith(cfg.sourceDir)
            && !['index.md', 'index.mdx', 'README.md', 'README.mdx'].some((f) => fs.existsSync(path.join(dir, f)))) {
            add('link-folder', l.n, `link to ${url} points at a folder with no index page, so the site has no page there; link to a page in it, or give it an index.md`);
          }
        }
      }
    }
    for (const group of headings.values()) {
      if (group.length < 2) continue;
      for (const g of group.filter((x) => !x.pinned)) {
        add('duplicate-heading', g.n, `heading "${g.text}" appears ${group.length} times on this page; pin a distinct {#id} on each`);
      }
    }
  }
  return problems;
}

// Warnings, not problems: a home page may point readers to a separate reading-paths page instead.
export function checkHome(cfg, isExcluded) {
  const warnings = [];
  const src = cfg.i18n.source;
  const dir = cfg.localeDirs[src];
  // The home page: slug: /, or a root index or README without a slug of its own (Docusaurus serves it at /).
  // No home page at all is reported on the build as no-home.
  const homes = publishedPages(cfg, isExcluded, dir).filter((rel) => {
    const slug = parsePage(fs.readFileSync(path.join(dir, rel), 'utf8')).frontmatter.slug;
    return slug === '/' || (slug === undefined && /^(index|README)\.mdx?$/i.test(rel));
  });
  for (const rel of homes) {
    const file = path.join(dir, rel);
    const { body } = parsePage(fs.readFileSync(file, 'utf8'));
    if (!body.some((l) => !l.code && /^#{2,3}\s.*\{#read-by-role\}\s*$/.test(l.raw))) {
      warnings.push({ rule: 'home-roles', file: toPosix(path.relative(cfg.repoRoot, file)), message: 'the home page (slug: /) has no "Read by role" section ({#read-by-role}); add one with a reading path per role (profiles/common.md), unless the page already sends each role to its reading path' });
    }
  }
  return warnings;
}
