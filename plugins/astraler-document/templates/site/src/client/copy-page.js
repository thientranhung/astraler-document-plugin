// Runs in the browser after every route change. Adds a "Copy page" split button opposite the
// page title, with a menu: Copy page / View as Markdown / Download .md / llms.txt / llms-full.txt.
// The Markdown files are written by src/plugin-export-md.mjs to <baseUrl>md/<page>.md.
import siteConfig from '@generated/docusaurus.config';

const LABELS = {
  en: { copy: 'Copy page', copyHint: 'Copy page as Markdown for LLMs', done: 'Copied', fail: 'Copy failed',
    view: 'View as Markdown', viewHint: 'View this page as plain text', dl: 'Download .md', dlHint: 'Save this page as a Markdown file', more: 'More options',
    llms: 'llms.txt', llmsHint: 'Index of all pages, for AI tools', full: 'llms-full.txt', fullHint: 'All pages in one Markdown file',
    note: 'For AI tools:', noteIndex: 'page index', noteFull: 'all pages in one file' },
  vi: { copy: 'Copy trang', copyHint: 'Copy trang dạng Markdown để dán cho AI', done: 'Đã copy', fail: 'Không copy được',
    view: 'Xem dạng Markdown', viewHint: 'Mở trang này dạng chữ thuần', dl: 'Tải .md', dlHint: 'Tải file Markdown của trang', more: 'Thêm lựa chọn',
    llms: 'llms.txt', llmsHint: 'Mục lục mọi trang, cho công cụ AI', full: 'llms-full.txt', fullHint: 'Toàn bộ tài liệu trong một file Markdown',
    note: 'Cho công cụ AI:', noteIndex: 'mục lục trang', noteFull: 'toàn bộ tài liệu trong một file' },
};
const ICON = {
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg>',
  md: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5.5" width="19" height="13" rx="2.5"/><path d="M6 15V9l2.5 3L11 9v6M15.5 9v6m0 0-2-2m2 2 2-2"/></svg>',
  dl: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14"/></svg>',
  chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  ext: '<svg class="copy-page-ext" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16 16 8M9 8h7v7"/></svg>',
};

function apply() {
  const header = document.querySelector('.theme-doc-markdown header') || document.querySelector('.theme-doc-markdown');
  if (!header || header.querySelector('.copy-page')) return;
  const h1 = header.querySelector('h1');
  if (!h1) return;
  const base = siteConfig.baseUrl;
  const rel = location.pathname.slice(base.length).replace(/^\/+|\/+$/g, '') || 'index';
  const url = `${base}md/${rel}.md`;
  // Labels follow the language of the page being read; baseUrl is /vi/ on Vietnamese pages.
  const t = LABELS[document.documentElement.lang] || LABELS.en;
  // The home page ends with a visible pointer to the two files for AI tools.
  const article = document.querySelector('.theme-doc-markdown');
  if (rel === 'index' && article && !article.querySelector('.llms-note')) {
    const note = document.createElement('p');
    note.className = 'llms-note';
    note.innerHTML = `${t.note} <a href="${base}llms.txt" target="_blank" rel="noopener">llms.txt</a> (${t.noteIndex}), <a href="${base}llms-full.txt" target="_blank" rel="noopener">llms-full.txt</a> (${t.noteFull}).`;
    article.append(note);
  }
  const getText = async () => {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok) throw new Error(String(res.status));
    return res.text();
  };
  const box = document.createElement('div');
  box.className = 'copy-page';
  box.innerHTML = `
    <div class="copy-page-split">
      <button type="button" class="copy-page-main">${ICON.copy}<span>${t.copy}</span></button>
      <button type="button" class="copy-page-toggle" aria-haspopup="menu" aria-expanded="false" aria-label="${t.more}">${ICON.chev}</button>
    </div>
    <div class="copy-page-menu" role="menu" hidden>
      <button type="button" role="menuitem" data-act="copy"><span class="copy-page-ico">${ICON.copy}</span><span><b>${t.copy}</b><small>${t.copyHint}</small></span></button>
      <a role="menuitem" data-act="view" href="${url}" target="_blank" rel="noopener"><span class="copy-page-ico">${ICON.md}</span><span><b>${t.view}${ICON.ext}</b><small>${t.viewHint}</small></span></a>
      <a role="menuitem" data-act="download" href="${url}" download="${rel.replace(/\//g, '-')}.md"><span class="copy-page-ico">${ICON.dl}</span><span><b>${t.dl}</b><small>${t.dlHint}</small></span></a>
      <a role="menuitem" data-act="llms" href="${base}llms.txt" target="_blank" rel="noopener"><span class="copy-page-ico">${ICON.md}</span><span><b>${t.llms}${ICON.ext}</b><small>${t.llmsHint}</small></span></a>
      <a role="menuitem" data-act="llms-full" href="${base}llms-full.txt" target="_blank" rel="noopener"><span class="copy-page-ico">${ICON.md}</span><span><b>${t.full}${ICON.ext}</b><small>${t.fullHint}</small></span></a>
    </div>`;
  const main = box.querySelector('.copy-page-main');
  const toggle = box.querySelector('.copy-page-toggle');
  const menu = box.querySelector('.copy-page-menu');
  const label = main.querySelector('span');
  const setOpen = (open) => { menu.hidden = !open; toggle.setAttribute('aria-expanded', String(open)); box.classList.toggle('open', open); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(await getText()); label.textContent = t.done; }
    catch { label.textContent = t.fail; }
    setTimeout(() => { label.textContent = t.copy; }, 1800);
  };
  main.onclick = copy;
  toggle.onclick = (e) => { e.stopPropagation(); setOpen(menu.hidden); };
  menu.querySelector('[data-act="copy"]').onclick = () => { setOpen(false); copy(); };
  menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
  box._close = () => setOpen(false);
  if (!window.__copyPageListeners) {
    window.__copyPageListeners = true;
    const closeAll = (keep) => document.querySelectorAll('.copy-page.open').forEach((b) => { if (b !== keep) b._close?.(); });
    document.addEventListener('click', (e) => closeAll(e.target.closest?.('.copy-page')));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(null); });
  }
  const row = document.createElement('div');
  row.className = 'copy-page-titlerow';
  h1.before(row);
  row.append(h1, box);
}

export function onRouteDidUpdate() {
  if (typeof window !== 'undefined') setTimeout(apply, 0);
}
