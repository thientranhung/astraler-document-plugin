// Links that point outside the published docs cannot resolve on the site:
//   - a file outside the docs source directory (../../deploy/x.yaml)
//   - an excluded docs page under an allowed prefix
// With repoUrl set they become links to the repository; without it they become plain text.
// Must run before Docusaurus' default remark plugins, which would treat the target as an asset.
// Links to excluded pages outside the allowed prefixes are left alone so doc-check reports them.
// It also keeps a translated page's link working when its target is not translated yet, keeps an
// untranslated page's link working (in the Vietnamese build) when its target is translated, and lets a
// translated page use the images and files of its original.
import { visit } from 'unist-util-visit';
import fs from 'node:fs';
import path from 'node:path';
import { classifyLink, pagePath } from './site-config.mjs';

export default function remarkRepoLinks({ cfg, isExcluded, locale = 'en' }) {
  return (tree, file) => {
    if (!file.path) return;
    visit(tree, ['link', 'definition', 'image'], (node, index, parent) => {
      const c = classifyLink(cfg, isExcluded, file.path, node.url);
      // An image or attached file that a translated page shares with its original: the translation
      // keeps the original's relative path, which does not exist beside the translated file, so
      // point it at the file in the docs folder.
      const shared = c.kind === 'inside' && c.local !== c.abs && !/\.mdx?$/.test(c.abs) && !fs.existsSync(c.local) && fs.existsSync(c.abs);
      if (shared) {
        node.url = `${path.relative(path.dirname(file.path), c.abs).split(path.sep).join('/')}${c.suffix}`;
        return;
      }
      if (node.type === 'image') return;
      // A translated page linking to a page that has no translation yet: Docusaurus cannot resolve
      // the file link, so point at the page's URL, where the original's text is served meanwhile.
      if (c.kind === 'inside' && c.local !== c.abs && /\.mdx?$/.test(c.abs) && !fs.existsSync(c.local) && fs.existsSync(c.abs)) {
        node.url = `${pagePath(c.abs, c.docPath)}${c.suffix}`;
        return;
      }
      // The reverse: in the Vietnamese build, a page with no translation is read from the docs folder,
      // and links to a page that has one. Docusaurus registered that page under its translated file, so
      // the docs-folder link no longer resolves; point at the page's URL instead.
      if (locale === 'vi' && c.kind === 'inside' && c.local === c.abs && /\.mdx?$/.test(c.abs) && file.path.startsWith(cfg.sourceDir + path.sep)) {
        const translated = path.join(cfg.localeDirs.vi, c.docPath);
        if (cfg.localeDirs.vi !== cfg.sourceDir && fs.existsSync(translated)) {
          node.url = `${pagePath(translated, c.docPath)}${c.suffix}`;
          return;
        }
      }
      const rewrite = c.kind === 'outside' || (c.kind === 'excluded' && c.allowed);
      if (!rewrite) return;
      if (cfg.repoUrl) {
        node.url = `${cfg.repoUrl}/${encodeURI(c.repoPath)}${c.suffix}`;
      } else if (node.type === 'link' && parent && index != null) {
        parent.children.splice(index, 1, ...node.children);
        return index;
      }
    });
  };
}
