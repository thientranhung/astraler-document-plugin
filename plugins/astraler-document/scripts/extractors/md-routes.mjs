// Doc side: every "METHOD /path" written in the selected pages (tables, headings, code spans).
// Fenced code blocks are skipped, so a curl example does not count as documenting a route.
import { parsePage } from '../lib/util.mjs';
import { normalizePath } from './go-routes.mjs';

export default function mdRoutes({ files }) {
  const out = [];
  for (const f of files) {
    for (const l of parsePage(f.text).body) {
      if (l.code) continue;
      for (const m of l.raw.matchAll(/\b(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|ANY)\s+(\/[^\s`"'|)<,]*)/g)) {
        const p = m[2].replace(/[?#].*$/, '');
        out.push({ key: `${m[1]} ${normalizePath(p)}`, label: `${m[1]} ${p}`, file: f.path, line: l.n });
      }
    }
  }
  return out;
}
