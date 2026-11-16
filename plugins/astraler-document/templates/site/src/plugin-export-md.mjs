// Writes a clean Markdown copy of every published page to .md-export/md/<permalink>.md
// (served at <baseUrl>md/..., so /md/... for English and /vi/md/... for Vietnamese: the folder is
// rewritten for each language just before that language's static files are copied). The "Copy page" button reads these files, and developers
// can paste them straight into an AI tool: heading ids are stripped and links are absolute.
import fs from 'node:fs';
import path from 'node:path';
import { classifyLink, localeOf } from './site-config.mjs';

export function mdPathFor(baseUrl, permalink) {
  const rel = permalink.slice(baseUrl.length).replace(/^\/+|\/+$/g, '');
  return `md/${rel || 'index'}.md`;
}

export default function exportMarkdown(context, { cfg, isExcluded }) {
  const outDir = path.join(context.siteDir, '.md-export');
  const origin = cfg.url.replace(/\/+$/, '');
  return {
    name: 'astraler-export-md',
    async allContentLoaded({ allContent }) {
      const docs = Object.values(allContent['docusaurus-plugin-content-docs'] || {})
        .flatMap((instance) => instance.loadedVersions || [])
        .flatMap((version) => version.docs || []);
      const bySource = new Map();
      // Keyed by where the page would sit in the docs folder, which is how links are resolved.
      const logical = (f) => { const at = localeOf(cfg, f); return at ? path.join(cfg.sourceDir, at.rel) : f; };
      const files = new Map();
      const realOf = new Map();
      const locale = context.i18n.currentLocale;
      for (const d of docs) {
        const real = path.resolve(context.siteDir, d.source.replace(/^@site\//, ''));
        bySource.set(logical(real), d);
        files.set(real, d);
        realOf.set(d, real);
      }

      const cleanMarkdown = (file, doc) => {
        let body = fs.readFileSync(file, 'utf8').replace(/^---\n[\s\S]*?\n---\n*/, '');
        let fence = false;
        body = body.split('\n').map((line) => {
          if (/^\s*(```|~~~)/.test(line)) { fence = !fence; return line; }
          if (fence) return line;
          line = line.replace(/^(#{1,6}\s.*?)\s*\{#[\w-]+\}\s*$/, '$1');
          return line.replace(/(?<!!)\[([^\]]*)\]\(([^)\s]+)\)/g, (all, label, url) => {
            const c = classifyLink(cfg, isExcluded, file, url);
            if (c.kind === 'skip') return url.startsWith('/') && !url.startsWith('//') ? `[${label}](${origin}${url})` : all;
            if (c.kind === 'inside') {
              const target = bySource.get(c.abs);
              return target ? `[${label}](${origin}${target.permalink.replace(/\/?$/, '/')}${c.suffix})` : all;
            }
            if (cfg.repoUrl && (c.kind === 'outside' || c.allowed)) return `[${label}](${cfg.repoUrl}/${encodeURI(c.repoPath)}${c.suffix})`;
            return label;
          });
        }).join('\n');
        // Admonitions (:::note ... :::) become block quotes.
        body = body.replace(/^:::(\w+)[^\n]*\n+([\s\S]*?)\n+:::\s*$/gm, (_, kind, inner) =>
          inner.trim().split('\n').map((l) => `> ${l}`).join('\n'));
        if (!/^#\s/m.test(body.split('\n').find((l) => l.trim()) || '')) body = `# ${doc.title}\n\n${body}`;
        return body.trim();
      };
      fs.rmSync(outDir, { recursive: true, force: true });
      const bodies = new Map();
      for (const [file, doc] of files) {
        const body = cleanMarkdown(file, doc);
        bodies.set(doc, body);
        const out = path.join(outDir, mdPathFor(context.baseUrl, doc.permalink));
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, `${body}\n`);
      }

      // llms.txt (llmstxt.org): an index of every page for AI tools, and llms-full.txt: every page
      // in one file. Both follow the sidebar order and are written once per language.
      const byId = new Map(docs.map((d) => [d.id, d]));
      const groups = [];
      const general = { label: locale === 'vi' ? 'Tài liệu' : 'Docs', docs: [] };
      const collect = (items, group) => {
        for (const item of items || []) {
          if (item.type === 'doc' || item.type === 'ref') { const d = byId.get(item.id); if (d && files.has(realOf.get(d))) group.docs.push(d); }
          else if (item.type === 'category') {
            const g = group === general ? { label: item.label, docs: [] } : group;
            if (g !== group) groups.push(g);
            if (item.link?.type === 'doc') { const d = byId.get(item.link.id); if (d) g.docs.push(d); }
            collect(item.items, g);
          }
        }
      };
      const sidebars = Object.values(allContent['docusaurus-plugin-content-docs'] || {}).flatMap((i) => i.loadedVersions || []).map((v) => v.sidebars || {});
      for (const sb of sidebars) for (const items of Object.values(sb)) collect(items, general);
      const listed = new Set([general, ...groups].flatMap((g) => g.docs));
      for (const d of docs) if (!listed.has(d)) general.docs.push(d);
      const ordered = [general, ...groups].filter((g) => g.docs.length);
      const abs = (p) => `${origin}${p}`;
      const mdUrl = (d) => abs(`${context.baseUrl}${mdPathFor(context.baseUrl, d.permalink)}`);
      const oneLine = (t) => String(t || '').replace(/\s+/g, ' ').trim();
      const index = [`# ${context.siteConfig.title}`, ''];
      if (context.siteConfig.tagline) index.push(`> ${oneLine(context.siteConfig.tagline)}`, '');
      const version = cfg.docsVersion ? `${locale === 'vi' ? 'Phiên bản tài liệu' : 'Docs version'}: ${cfg.docsVersion}${cfg.docsStatus ? ` (${cfg.docsStatus})` : ''}` : '';
      if (version) index.push(version, '');
      for (const g of ordered) {
        index.push(`## ${g.label}`, '');
        for (const d of g.docs) index.push(`- [${String(d.title).replace(/[[\]\\]/g, '\\$&')}](${mdUrl(d)})${d.description ? `: ${oneLine(d.description)}` : ''}`);
        index.push('');
      }
      fs.writeFileSync(path.join(outDir, 'llms.txt'), `${index.join('\n').trim()}\n`);
      const full = ordered.flatMap((g) => g.docs).map((d) => {
        const text = bodies.get(d).replace(/^#\s.*\n+/, '');
        return `# ${d.title}\n\nSource: ${abs(d.permalink.replace(/\/?$/, '/'))}\n\n${text}`;
      });
      // With a version, a short head block comes first. It has no "Source:" line, so it is not counted as a page.
      if (version) full.unshift(`# ${context.siteConfig.title}\n\n${version}`);
      fs.writeFileSync(path.join(outDir, 'llms-full.txt'), `${full.join('\n\n---\n\n')}\n`);
    },
  };
}
