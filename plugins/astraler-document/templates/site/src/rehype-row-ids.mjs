// Gives a table row an id when its first cell is a code such as ERR-12 or ADR-3,
// so other pages can link straight to the row: [ERR-12](../reference/errors.md#ERR-12).
// The first row with a given code on a page wins.
import { visit } from 'unist-util-visit';

const text = (n) => n.value ?? (n.children || []).map(text).join('');

export default function rehypeRowIds({ pattern }) {
  const re = new RegExp(pattern);
  return (tree) => {
    const seen = new Set();
    visit(tree, 'element', (node) => {
      if (node.tagName !== 'tr') return;
      const td = node.children.find((c) => c.type === 'element' && c.tagName === 'td');
      if (!td) return;
      const code = text(td).trim();
      if (!re.test(code) || seen.has(code)) return;
      seen.add(code);
      node.properties = { ...node.properties, id: code };
    });
  };
}
