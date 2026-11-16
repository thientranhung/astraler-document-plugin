// While a site is still being translated (i18n.missing "warn"), a page with no Vietnamese file is built
// under /vi/ from its English original. This puts a short note at the top of such a page, so a reader
// knows why the text is in English. Off with "i18n": { "fallbackBanner": false }.
import path from 'node:path';

export default function remarkFallbackBanner({ cfg, locale }) {
  const viDir = cfg.localeDirs.vi + path.sep;
  return (tree, file) => {
    if (locale !== 'vi' || cfg.i18n.source !== 'en' || cfg.i18n.fallbackBanner === false) return;
    const p = file.path || (file.history && file.history[0]) || '';
    if (!p || p.startsWith(viDir) || !p.startsWith(cfg.sourceDir)) return;
    tree.children.unshift({
      type: 'blockquote',
      data: { hProperties: { className: ['translation-fallback'] } },
      children: [{ type: 'paragraph', children: [{ type: 'text', value: 'Trang này chưa được dịch sang tiếng Việt; nội dung dưới đây là bản tiếng Anh.' }] }],
    });
  };
}
