// While a site is still being translated (i18n.missing "warn"), a page with no Vietnamese file is built
// under /vi/ from its English original. This puts a short note at the top of such a page, so a reader
// knows why the text is in English, with a link to the same page on the English site. Off with
// "i18n": { "fallbackBanner": false }.
import path from 'node:path';
import { pagePath } from './site-config.mjs';

// The English page, relative to this one: /<base>/vi/<route> -> /<base>/<route>. "pathname://" makes the
// site render a plain link, so the browser loads the English site instead of routing inside this one.
export function englishHref(file, docPath) {
  const route = pagePath(file, docPath);
  const depth = route.split('/').filter(Boolean).length;
  return `pathname://${'../'.repeat(depth + 1)}${route.slice(1)}`;
}

export default function remarkFallbackBanner({ cfg, locale }) {
  const viDir = cfg.localeDirs.vi + path.sep;
  return (tree, file) => {
    if (locale !== 'vi' || cfg.i18n.source !== 'en' || cfg.i18n.fallbackBanner === false) return;
    const p = file.path || (file.history && file.history[0]) || '';
    if (!p || p.startsWith(viDir) || !p.startsWith(cfg.sourceDir)) return;
    tree.children.unshift({
      type: 'blockquote',
      data: { hProperties: { className: ['translation-fallback'] } },
      children: [{ type: 'paragraph', children: [
        { type: 'text', value: 'Trang này chưa được dịch sang tiếng Việt; nội dung dưới đây là bản tiếng Anh. ' },
        { type: 'link', url: englishHref(p, path.relative(cfg.sourceDir, p).split(path.sep).join('/')), children: [{ type: 'text', value: 'Xem bản tiếng Anh' }] },
      ] }],
    });
  };
}
