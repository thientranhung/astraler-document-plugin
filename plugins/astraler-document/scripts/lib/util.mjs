// Shared helpers for the check and drift scripts. Node builtins only: the plugin has no
// node_modules of its own. Docusaurus' matcher is borrowed from the target site when installed.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

export const toPosix = (p) => p.split(path.sep).join('/');

// Minimal glob: **, *, ?, {a,b}. Paths are posix and relative.
export function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        i++;
        if (glob[i + 1] === '/') { i++; re += '(?:.*/)?'; } else re += '.*';
      } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else if (c === '{') {
      const end = glob.indexOf('}', i);
      if (end === -1) { re += '\\{'; continue; }
      re += `(?:${glob.slice(i + 1, end).split(',').map((s) => globToRegExp(s).source.slice(1, -1)).join('|')})`;
      i = end;
    } else re += c.replace(/[.+^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

export function makeMatcher(globs) {
  const res = (globs || []).map(globToRegExp);
  return (p) => res.some((r) => r.test(p));
}

// Same matcher Docusaurus uses for `exclude`, so lint and build agree on what is published.
export function excludeMatcher(cfg) {
  try {
    const req = createRequire(path.join(cfg.siteDirAbs, 'package.json'));
    return req('@docusaurus/utils').createMatcher(cfg.excludeAll);
  } catch {
    return makeMatcher(cfg.excludeAll);
  }
}

export function walk(dir, skip = () => false, rel = '') {
  const out = [];
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.name === 'node_modules' || e.name === '.git' || skip(r)) continue;
    if (e.isDirectory()) out.push(...walk(dir, skip, r));
    else out.push(r);
  }
  return out;
}

// Published pages: Markdown files under a language folder (the docs folder by default) that are not excluded.
export function publishedPages(cfg, isExcluded, dir = cfg.sourceDir) {
  if (!fs.existsSync(dir)) return [];
  const site = toPosix(path.relative(dir, cfg.siteDirAbs));
  return walk(dir, (r) => r === site)
    .filter((r) => /\.mdx?$/.test(r) && !isExcluded(r))
    .sort();
}

// Splits a page into frontmatter and body lines. Each body line carries its 1-based line
// number, whether it is inside a code fence, and a `prose` copy with code spans and HTML
// comments blanked out, so checks do not fire on examples.
export function parsePage(text) {
  const lines = text.split('\n');
  const frontmatter = {};
  let start = 0;
  if (lines[0] === '---') {
    const end = lines.indexOf('---', 1);
    if (end > 0) {
      for (const l of lines.slice(1, end)) {
        const m = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(l);
        if (m) frontmatter[m[1]] = m[2].trim().replace(/^(['"])(.*)\1$/, '$2');
      }
      start = end + 1;
    }
  }
  const body = [];
  let fence = null;
  let comment = false;
  for (let i = start; i < lines.length; i++) {
    const raw = lines[i];
    const f = /^\s*(```+|~~~+)/.exec(raw);
    if (f && !comment) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      body.push({ n: i + 1, raw, code: true, prose: '' });
      continue;
    }
    if (fence) { body.push({ n: i + 1, raw, code: true, prose: '' }); continue; }
    let prose = raw.replace(/(`+)(?:(?!\1).)+\1/g, (m) => ' '.repeat(m.length));
    if (comment) {
      const end = prose.indexOf('-->');
      if (end === -1) prose = '';
      else { prose = ' '.repeat(end + 3) + prose.slice(end + 3); comment = false; }
    }
    prose = prose.replace(/<!--[\s\S]*?-->/g, (m) => ' '.repeat(m.length));
    const open = prose.indexOf('<!--');
    if (open !== -1) { prose = prose.slice(0, open); comment = true; }
    body.push({ n: i + 1, raw, code: false, prose });
  }
  return { frontmatter, body };
}

export function parseArgs(argv, flags = []) {
  const opt = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) opt._.push(a);
    else if (flags.includes(a.slice(2))) opt[a.slice(2)] = true;
    else opt[a.slice(2)] = argv[++i];
  }
  return opt;
}
