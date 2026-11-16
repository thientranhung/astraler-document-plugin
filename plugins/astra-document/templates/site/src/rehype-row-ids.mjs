// Row ids, so other pages can link straight to a row of a table.
//
// Code tables: a row whose first cell is a code such as ERR-12 or ADR-3 gets that code as its id:
// [ERR-12](../reference/errors.md#ERR-12). The first row with a given code on a page wins.
//
// Numbered tables: in a table whose first header cell is "#" (open points, decisions), a row whose
// first cell is a number n gets an id made from the nearest heading above it (h2 or h3), by
// numberedRowIds in astra-docs.config.json:
//   heading  regular expression applied to the heading's id; its first group is {base}
//            (default "^(.*)$": the whole id)
//   format   the row id, with {base} and {n} (default "{base}-{n}")
// So under "## To confirm {#prd-mobile-7-to-confirm}" row 17 is #prd-mobile-7-to-confirm-17.
// A translation pins the original's heading ids, so its rows get the same ids.
// Set numberedRowIds to false to turn numbered rows off.
import { visit } from 'unist-util-visit';

const text = (n) => n.value ?? (n.children || []).map(text).join('');
const cells = (tr, tag) => tr.children.filter((c) => c.type === 'element' && c.tagName === tag);

export default function rehypeRowIds({ pattern, numbered = { heading: '^(.*)$', format: '{base}-{n}' } }) {
  const re = new RegExp(pattern);
  const headingRe = numbered ? new RegExp(numbered.heading || '^(.*)$') : null;
  const format = numbered ? numbered.format || '{base}-{n}' : '';
  return (tree) => {
    const seen = new Set();
    let base = null;
    visit(tree, 'element', (node) => {
      if (node.tagName === 'h2' || node.tagName === 'h3') {
        const m = headingRe && headingRe.exec(String(node.properties?.id || ''));
        base = m ? (m[1] ?? m[0]) : null;
        return;
      }
      if (node.tagName !== 'table') return;
      let numberedTable = false;
      visit(node, 'element', (tr) => {
        if (tr.tagName !== 'tr') return;
        const th = cells(tr, 'th');
        if (th.length) { numberedTable = text(th[0]).trim() === '#'; return; }
        const td = cells(tr, 'td')[0];
        if (!td) return;
        const first = text(td).trim();
        let id = null;
        if (re.test(first)) id = first;
        else if (numberedTable && base && /^\d+$/.test(first)) id = format.replaceAll('{base}', base).replaceAll('{n}', first);
        if (!id || seen.has(id)) return;
        seen.add(id);
        tr.properties = { ...tr.properties, id };
      });
      return 'skip';
    });
  };
}
