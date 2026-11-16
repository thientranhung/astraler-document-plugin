// Writes the Astra Project Portal files after each language is built, when "portal" is set in
// astra-docs.config.json. They sit beside the build, not in it, because Portal Home is served above the
// docs site (the project's own staging copies them):
//   <siteDir>/portal/index.html, portal/vi/index.html             Portal Home per language
//   <siteDir>/portal/requirements.json, portal/vi/requirements.json   { "REQ-1": { requirement, acceptance } }
// requirements.json is read from the tables of the pages in portal.requirementPages (globs in the docs
// folder), in both languages; the build fails when the two languages hold different ids.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { renderPortalHome, pageRequirements, requirementsJson } from './portal.mjs';
import { pagePath } from './site-config.mjs';

// Published pages only (isExcluded), like doc-check, so both read the same pages.
export function portalRequirements(cfg, locale, isMatch, isExcluded = () => false) {
  const dir = cfg.localeDirs[locale];
  const out = {};
  if (!fs.existsSync(dir)) return out;
  const siteRel = path.relative(dir, cfg.siteDirAbs).split(path.sep).join('/');
  (function walk(d, rel) {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) { if (r !== siteRel && e.name !== 'node_modules') walk(path.join(d, e.name), r); }
      else if (/\.mdx?$/.test(e.name) && isMatch(r) && !isExcluded(r)) {
        const file = path.join(d, e.name);
        Object.assign(out, pageRequirements(cfg, locale, file, r, fs.readFileSync(file, 'utf8'), null, pagePath));
      }
    }
  })(dir, '');
  return out;
}

export function requirementMatcher(cfg, siteDir) {
  const globs = (cfg.portal && cfg.portal.requirementPages) || [];
  if (!globs.length) return null;
  const { createMatcher } = createRequire(path.join(siteDir, 'package.json'))('@docusaurus/utils');
  return createMatcher(globs);
}

export default function portalPlugin(context, { cfg, isExcluded }) {
  return {
    name: 'astra-document-portal',
    async postBuild() {
      if (!cfg.portal) return;
      const locale = context.i18n.currentLocale === 'vi' ? 'vi' : 'en';
      const out = path.join(cfg.siteDirAbs, 'portal', locale === 'vi' ? 'vi' : '');
      fs.mkdirSync(out, { recursive: true });
      fs.writeFileSync(path.join(out, 'index.html'), renderPortalHome(cfg, locale));
      const isMatch = requirementMatcher(cfg, cfg.siteDirAbs);
      if (!isMatch) return;
      const mine = portalRequirements(cfg, locale, isMatch, isExcluded);
      const theirs = portalRequirements(cfg, locale === 'vi' ? 'en' : 'vi', isMatch, isExcluded);
      const a = Object.keys(mine).sort().join(), b = Object.keys(theirs).sort().join();
      if (!Object.keys(mine).length) throw new Error(`portal.requirementPages matches no requirement row in the ${locale} pages`);
      if (a !== b) throw new Error(`portal requirements: the en and vi pages hold different requirement ids (${locale}: ${Object.keys(mine).length}, other: ${Object.keys(theirs).length})`);
      fs.writeFileSync(path.join(out, 'requirements.json'), requirementsJson(mine));
    },
  };
}
