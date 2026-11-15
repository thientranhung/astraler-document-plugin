// Doc side: identifiers written as inline code (`ORDERS_PORT`, `orders`) in the selected pages.
// options.pattern: regular expression an identifier must match (default: an UPPER_SNAKE name).
// options.where: "all" (default), "headings" or "first-cell" (first cell of a table row).
import { parsePage } from '../lib/util.mjs';

export default function mdCodeIdents({ files, options = {} }) {
  const re = new RegExp(options.pattern || '^[A-Z][A-Z0-9_]{2,}$');
  const where = options.where || 'all';
  const out = [];
  for (const f of files) {
    for (const l of parsePage(f.text).body) {
      if (l.code) continue;
      let text = l.raw;
      if (where === 'headings') { if (!/^#{1,6}\s/.test(text)) continue; }
      else if (where === 'first-cell') {
        const m = /^\s*\|([^|]*)\|/.exec(text);
        if (!m) continue;
        text = m[1];
      }
      for (const m of text.matchAll(/`([^`]+)`/g)) {
        const key = m[1].trim();
        if (re.test(key)) out.push({ key, file: f.path, line: l.n });
      }
    }
  }
  return out;
}
