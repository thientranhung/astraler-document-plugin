// Requirement ids shared by the profiles that cite a PRD (design, mobile-dev).
import fs from 'node:fs';
import path from 'node:path';
import { walk } from './util.mjs';

// The company PRD template numbers requirements REQ-1, REQ-2 (PRD Guideline and Template, Scope).
export const DEFAULT_REQUIREMENT_PATTERN = '\\bREQ-\\d+\\b';

export const requirementPattern = (entry) => new RegExp(entry.requirementPattern || DEFAULT_REQUIREMENT_PATTERN, 'g');

// Every id the requirement documents hold. Paths are files or folders from the repo root.
export function knownRequirements(cfg, entry) {
  let text = '';
  for (const p of entry.requirements || []) {
    const abs = path.resolve(cfg.repoRoot, p);
    if (!fs.existsSync(abs)) continue;
    const files = fs.statSync(abs).isDirectory() ? walk(abs).map((r) => path.join(abs, r)) : [abs];
    for (const f of files) if (/\.(md|mdx|html?|txt|json|ya?ml)$/i.test(f)) text += `\n${fs.readFileSync(f, 'utf8')}`;
  }
  return new Set(text.match(requirementPattern(entry)) || []);
}

// Ids cited on one body line, code spans included (a writer may put REQ-3 in backticks).
export const citedOnLine = (entry, line) => line.raw.match(requirementPattern(entry)) || [];
