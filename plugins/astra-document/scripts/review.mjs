#!/usr/bin/env node
// doc-review: a separate reviewer checks changed pages against the code, so the session that wrote a page
// is not the only one that approved it. The reviewer is a Claude session this script starts (claude -p with
// read-only tools and review.claudeModel), or the OpenAI Codex CLI when the repo turns review.codex on.
//
//   node review.mjs auto                      what doc-check runs: continue the open review, or
//                                             start one for changed pages that were never reviewed
//   node review.mjs auto --no-codex           the same decision without ever calling the reviewer (also --no-review-call): passes
//                                             when nothing needs a call, fails with review-pending otherwise
//   node review.mjs run --pages a.md b.md     start a new review of the given pages (paths under source)
//   node review.mjs run --all                 start a new review of every published page
//   node review.mjs respond <id> fixed|rejected|escalated --reason "..." [--evidence "..."]
//   node review.mjs respond <id> deferred --ticket <key> --by "<who decided>" --reason "..."
//                                             the owner put the fix off to a ticket: allowed in any round,
//                                             once the id is on a published page (the open-points page)
//   node review.mjs gate                      evaluate the open review without calling Codex
//   node review.mjs status                    print the open review
//   common: [--repo <dir>] [--config <file>] [--json]
//
// Exit code: 0 passed or skipped, 1 gate failed, 2 could not run (also: another run holds the lock).
//
// Only pages in the original language (i18n.source) are reviewed; translations are checked
// mechanically by i18n.mjs. The reviewer gets the list of pages and read access to the repository, nothing else: no notes,
// plans or reasoning from the writer. State lives in <siteDir>/reviews/<date>-<sha>.json with a readable
// <date>-<sha>.md beside it. A Claude call uses the Claude account of whoever runs it; a Codex call, the ChatGPT quota.
import { pageProfile, reviewSources } from './profiles.mjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { activeReviewer, loadConfig } from '../templates/site/src/site-config.mjs';
import { excludeMatcher, parseArgs, publishedPages, toPosix } from './lib/util.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CODEX = process.env.ASTRALER_DOC_CODEX || 'codex';
const CLAUDE = process.env.ASTRALER_DOC_CLAUDE || 'claude';
// The reviewer of this repo: its name in messages, the id prefix of its findings, and its CLI.
const REVIEWERS = {
  codex: { name: 'Codex', prefix: 'CX' },
  claude: { name: 'Claude', prefix: 'CL' },
};
const reviewer = (cfg) => REVIEWERS[activeReviewer(cfg)] || REVIEWERS.claude;
const KINDS = ['contradicts-code', 'not-in-code', 'invented-number', 'cross-page-contradiction', 'undefined-term', 'mixed-diataxis', 'missing-to-confirm'];
const SEVERITIES = ['blocker', 'major', 'minor'];

class Stop extends Error { constructor(code, message) { super(message); this.code = code; } }

// ---------- state ----------

const reviewsDir = (cfg) => path.join(cfg.siteDirAbs, 'reviews');
const hashOf = (cfg, page) => {
  const f = path.join(cfg.originalDir, page);
  return fs.existsSync(f) ? crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 16) : 'missing';
};

function loadStates(cfg) {
  const dir = reviewsDir(cfg);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
    .map((f) => ({ file: path.join(dir, f), ...JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }))
    .sort((a, b) => a.created.localeCompare(b.created));
}

function saveState(cfg, state) {
  const { file, ...data } = state;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
  fs.writeFileSync(file.replace(/\.json$/, '.md'), renderReport(cfg, state));
}

function renderReport(cfg, s) {
  const cell = (t) => String(t || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const lines = [
    `# ${s.reviewer === 'claude' ? 'Claude' : 'Codex'} review ${path.basename(s.file, '.json')}`,
    '',
    `Status: ${s.closed ? `closed, ${s.result}` : 'open'}. Round ${s.round} of ${s.maxRounds}. Reviewer calls: ${s.calls.length}.`,
    '',
    `Pages: ${Object.keys(s.pages).map((p) => `\`${cfg.originalRel}/${p}\``).join(', ')}`,
    '',
    '## Findings',
    '',
  ];
  if (!s.findings.length) lines.push('None.', '');
  for (const f of s.findings) {
    lines.push(`### ${f.id} (${f.severity}, ${f.kind}, round ${f.round}${typeof f.confidence === 'number' ? `, confidence ${f.confidence}` : ''})`, '',
      `Page: \`${cfg.originalRel}/${f.page}\`${f.repeatOf ? `. Raised again after ${f.repeatOf} was rejected.` : ''}`, '',
      `> ${f.quote.replace(/\n/g, ' ')}`, '',
      `Problem: ${f.problem}`, '', `Evidence: ${f.evidence}`, '',
      `Response: ${f.status}${f.ticket ? ` to ${f.ticket}, decided by ${f.by}` : ''}${f.reason ? `. ${f.reason}` : ''}${f.replyEvidence ? ` Evidence: ${f.replyEvidence}` : ''}${f.confirmedInRound ? ` (not raised again in round ${f.confirmedInRound})` : ''}`, '');
  }
  if (s.dropped.length) {
    lines.push('## Dropped by the script', '', 'Reviewer output that failed a mechanical check and was not counted.', '', '| Round | Page | Quote | Why dropped |', '|---|---|---|---|');
    for (const d of s.dropped) lines.push(`| ${d.round} | ${cell(d.page)} | ${cell(d.quote)} | ${cell(d.why)} |`);
    lines.push('');
  }
  lines.push('## Reviewer calls', '', '| Round | Reviewer | Pages | Model, effort | Seconds | Tokens (in / out) | Cost (USD) |', '|---|---|---|---|---|---|---|');
  for (const c of s.calls) lines.push(`| ${c.round} | ${c.reviewer || 'codex'} | ${c.pages.length} | ${c.model || 'default'}, ${c.effort || 'default'} | ${Math.round(c.durationMs / 1000)} | ${c.usage ? `${c.usage.input} / ${c.usage.output}` : 'not reported'} | ${typeof c.costUsd === 'number' ? c.costUsd.toFixed(2) : '-'} |`);
  return `${lines.join('\n')}\n`;
}

// ---------- pages ----------

export function git(cfg, args) {
  const r = spawnSync('git', args, { cwd: cfg.repoRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : null;
}

// Pages changed against a git ref (review.base unless another is given), plus untracked ones.
// null when not a git repo.
export function changedPages(cfg, published, base = cfg.review.base) {
  if (git(cfg, ['rev-parse', '--is-inside-work-tree']) === null) return null;
  const names = new Set();
  const add = (out) => (out || '').split('\0').filter(Boolean).forEach((n) => names.add(n));
  // --relative and ls-files both print paths relative to the repo root used as cwd.
  if (git(cfg, ['rev-parse', '--verify', '--quiet', base]) !== null) {
    add(git(cfg, ['diff', '--name-only', '--relative', '-z', base, '--', cfg.originalRel]));
  } else {
    add(git(cfg, ['ls-files', '-z', '--', cfg.originalRel]));   // no commits yet: every tracked page is new
  }
  add(git(cfg, ['ls-files', '-z', '--others', '--exclude-standard', '--', cfg.originalRel]));
  const set = new Set(published);
  return [...names].map((n) => toPosix(path.relative(cfg.originalDir, path.resolve(cfg.repoRoot, n)))).filter((p) => set.has(p)).sort();
}

// ---------- codex ----------

function claudeAvailable() {
  const v = spawnSync(CLAUDE, ['--version'], { encoding: 'utf8' });
  if (v.error || v.status !== 0) return { ok: false, why: `the claude CLI was not found (${CLAUDE}). Install Claude Code, or set review.claude to "off"` };
  return { ok: true };
}

function codexAvailable() {
  const v = spawnSync(CODEX, ['--version'], { encoding: 'utf8' });
  if (v.error || v.status !== 0) return { ok: false, why: `the codex CLI was not found (${CODEX}). Install it: npm install -g @openai/codex` };
  const l = spawnSync(CODEX, ['login', 'status'], { encoding: 'utf8' });
  if (l.status !== 0) return { ok: false, why: 'the codex CLI is not logged in. Run: codex login' };
  return { ok: true };
}

const normalize = (s) => String(s).replace(/[`*_|>#]/g, ' ').replace(/\\/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

function quoteOnPage(cfg, page, quote) {
  const f = path.join(cfg.originalDir, page);
  if (!fs.existsSync(f)) return false;
  const text = normalize(fs.readFileSync(f, 'utf8'));
  const q = normalize(quote);
  return q.length >= 8 && text.includes(q);
}

// The page line that held the quote when Codex raised it. A quote that is only a label (a table row's
// first cell) stays on the page after the row is corrected; the finding counts as fixed once that line
// has changed. Null when the quote spans lines.
function contextOf(cfg, page, quote) {
  const f = path.join(cfg.originalDir, page);
  if (!fs.existsSync(f)) return null;
  const q = normalize(quote);
  const line = fs.readFileSync(f, 'utf8').split('\n').find((l) => normalize(l).includes(q));
  return line ? normalize(line) : null;
}

// Still unfixed: the quote is on the page, and so is the line it stood in (when that was recorded).
function stillOnPage(cfg, f) {
  if (!quoteOnPage(cfg, f.page, f.quote)) return false;
  if (!f.context) return true;
  return normalize(fs.readFileSync(path.join(cfg.originalDir, f.page), 'utf8')).includes(f.context);
}

// The lines of a page changed since review.base, as a unified diff; '' when git has no earlier version.
function pageDiff(cfg, page) {
  const rel = toPosix(path.relative(cfg.repoRoot, path.join(cfg.originalDir, page)));
  return (git(cfg, ['diff', '--no-color', '-U2', cfg.review.base, '--', rel]) || '').trim();
}

// Which pages go with only their changes. A page qualifies when review.scope is "changes", a closed review has
// seen an earlier form of it, and the diff since review.base is less than about half the page: past that, the
// reviewer reads the page in full anyway.
function scopeOf(cfg, pages, seenBefore) {
  const out = {};
  for (const p of pages) {
    let scope = 'page';
    if (cfg.review.scope === 'changes' && seenBefore.has(p)) {
      const d = pageDiff(cfg, p);
      const lines = fs.readFileSync(path.join(cfg.originalDir, p), 'utf8').split('\n').length;
      if (d && d.split('\n').filter((l) => /^[+-][^+-]/.test(l)).length < lines * 0.5) scope = 'changes';
    }
    out[p] = scope;
  }
  return out;
}

function reviewPrompt(cfg, pages, state) {
  const scope = (p) => (state && state.scope && state.scope[p]) || 'page';
  const diffs = pages.filter((p) => scope(p) === 'changes').map((p) => `\n### ${cfg.originalRel}/${p}\n\n\`\`\`diff\n${pageDiff(cfg, p)}\n\`\`\`\n`);
  return fs.readFileSync(path.join(HERE, 'review-prompt.md'), 'utf8')
    .replace('{{PAGES}}', pages.map((p) => `- ${cfg.originalRel}/${p}\n  check against: ${reviewSources(cfg, pageProfile(cfg, p))}\n  scope: ${scope(p)}`).join('\n'))
    .replace('{{DIFFS}}', () => (diffs.length ? `\n## Changes since ${cfg.review.base}\n${diffs.join('')}` : ''))
    .replaceAll('{{SOURCE}}', cfg.originalRel)
    .replace('{{REVIEWS_DIR}}', toPosix(path.relative(cfg.repoRoot, reviewsDir(cfg))))
    .replace('{{CITATION_RULE}}', cfg.citations === 'module'
      ? 'named by package or module and the behaviour, with no file path and no line number (a rule of this repository)'
      : 'with the file path and line number')
    .replace('{{LANGUAGE}}', cfg.originalLocale === 'vi' ? 'Vietnamese' : 'English');
}

function rawStem(cfg, state, part) {
  const raw = path.join(reviewsDir(cfg), '.raw');
  fs.mkdirSync(raw, { recursive: true });
  return path.join(raw, `${path.basename(state.file, '.json')}-r${state.round}${part ? part.suffix : ''}`);
}

// One call to the repo's reviewer on some pages: the findings that pass the mechanical checks.
function callReviewer(cfg, state, pages, part = null) {
  return activeReviewer(cfg) === 'codex' ? callCodex(cfg, state, pages, part) : callClaude(cfg, state, pages, part);
}

// A Claude session started for the review alone: read-only tools, no settings, hooks, MCP servers or skills of
// the user or the repo, no saved session. The page list and the rules come on stdin; the answer is validated
// against review-schema.json by the CLI and comes back as structured_output.
function callClaude(cfg, state, pages, part = null) {
  const stem = rawStem(cfg, state, part);
  const { claudeModel: model, claudeEffort: effort } = cfg.review;
  const args = ['-p', '--model', model, '--tools', 'Read,Glob,Grep', '--setting-sources', '', '--strict-mcp-config', '--disable-slash-commands',
    '--no-session-persistence', '--output-format', 'stream-json', '--verbose', '--json-schema', fs.readFileSync(path.join(HERE, 'review-schema.json'), 'utf8')];
  if (effort) args.push('--effort', effort);
  console.error(`Calling Claude on ${pages.length} page(s), round ${state.round}${part ? `, ${part.label}` : ''} (model ${model}, effort ${effort || 'default'}). This uses the Claude account of whoever runs it.`);
  const started = Date.now();
  const r = spawnSync(CLAUDE, args, { cwd: cfg.repoRoot, input: reviewPrompt(cfg, pages, state), encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: cfg.review.timeoutMinutes > 0 ? cfg.review.timeoutMinutes * 60000 : undefined });
  const durationMs = Date.now() - started;
  fs.writeFileSync(`${stem}.events.jsonl`, r.stdout || '');
  fs.writeFileSync(`${stem}.stderr.txt`, r.stderr || '');
  // One JSON event per line: the result is the last "result" event; the first assistant message tells what
  // context every call pays before it reads a page (system prompt, tools, the review prompt).
  let out = null;
  let firstTurn = null;
  for (const line of (r.stdout || '').split('\n')) {
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    if (e.type === 'result') out = e;
    else if (e.type === 'assistant' && firstTurn === null && e.message && e.message.usage) {
      const fu = e.message.usage;
      firstTurn = (fu.input_tokens || 0) + (fu.cache_creation_input_tokens || 0) + (fu.cache_read_input_tokens || 0);
    }
  }
  const u = out && out.usage;
  const usage = u && typeof u.input_tokens === 'number'
    ? { input: u.input_tokens + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0), output: u.output_tokens ?? 0, cacheRead: u.cache_read_input_tokens || 0 } : null;
  const ran = out && out.modelUsage ? Object.keys(out.modelUsage).join(', ') : '';
  state.calls.push({ round: state.round, reviewer: 'claude', pages, at: new Date().toISOString(), durationMs, usage, model: ran || model, effort: effort || 'default', ...(firstTurn !== null ? { firstTurnInput: firstTurn } : {}),
    ...(out && typeof out.total_cost_usd === 'number' ? { costUsd: out.total_cost_usd } : {}), ...(out && out.num_turns ? { turns: out.num_turns } : {}), scoped: pages.filter((p) => state.scope && state.scope[p] === 'changes').length });
  const shown = toPosix(path.relative(cfg.repoRoot, stem));
  if (r.error || r.status !== 0 || !out || out.is_error) {
    const why = r.error ? r.error.message : !out ? `exit ${r.status}, output is not JSON` : out.is_error ? `${out.subtype || 'error'}${out.result ? `: ${String(out.result).slice(0, 200)}` : ''}` : `exit ${r.status}`;
    throw new Stop(2, `Claude did not finish (${why}). Raw output: ${shown}.*`);
  }
  const data = out.structured_output;
  if (!data || !Array.isArray(data.findings)) throw new Stop(2, `Claude output has no "findings" list: ${shown}.events.jsonl`);
  if (data.checked) state.calls[state.calls.length - 1].checked = String(data.checked);
  return acceptFindings(cfg, state, pages, data.findings);
}

function callCodex(cfg, state, pages, part = null) {
  const prompt = reviewPrompt(cfg, pages, state);
  const raw = path.join(reviewsDir(cfg), '.raw');
  fs.mkdirSync(raw, { recursive: true });
  const stem = path.join(raw, `${path.basename(state.file, '.json')}-r${state.round}${part ? part.suffix : ''}`);
  const outFile = `${stem}.out.json`;
  fs.rmSync(outFile, { force: true });
  const args = ['exec', '-s', 'read-only', '--ephemeral', '--skip-git-repo-check', '--json', '-C', cfg.repoRoot,
    '--output-schema', path.join(HERE, 'review-schema.json'), '-o', outFile];
  if (cfg.review.model) args.push('-m', cfg.review.model);
  if (cfg.review.effort) args.push('-c', `model_reasoning_effort="${cfg.review.effort}"`);
  args.push('-');
  console.error(`Calling Codex on ${pages.length} page(s), round ${state.round}${part ? `, ${part.label}` : ''} (model ${cfg.review.model || 'default'}, effort ${cfg.review.effort || 'default'}). This uses the ChatGPT quota of the logged-in account.`);
  const started = Date.now();
  const r = spawnSync(CODEX, args, { input: prompt, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: cfg.review.timeoutMinutes > 0 ? cfg.review.timeoutMinutes * 60000 : undefined });
  const durationMs = Date.now() - started;
  fs.writeFileSync(`${stem}.events.jsonl`, r.stdout || '');
  fs.writeFileSync(`${stem}.stderr.txt`, r.stderr || '');
  let usage = null;
  for (const line of (r.stdout || '').split('\n')) {
    try {
      const u = JSON.parse(line).usage;
      if (u && typeof u.input_tokens === 'number') usage = { input: u.input_tokens, output: u.output_tokens ?? 0 };
    } catch { /* not a JSON event */ }
  }
  state.calls.push({ round: state.round, reviewer: 'codex', pages, at: new Date().toISOString(), durationMs, usage, model: cfg.review.model || 'default', effort: cfg.review.effort || 'default' });
  if (r.error || r.status !== 0 || !fs.existsSync(outFile)) {
    throw new Stop(2, `Codex did not finish (${r.error ? r.error.message : `exit ${r.status}`}). Raw output: ${toPosix(path.relative(cfg.repoRoot, stem))}.*`);
  }
  let data;
  try { data = JSON.parse(fs.readFileSync(outFile, 'utf8')); } catch { throw new Stop(2, `Codex output is not JSON: ${toPosix(path.relative(cfg.repoRoot, outFile))}`); }
  if (!data || !Array.isArray(data.findings)) throw new Stop(2, `Codex output has no "findings" list: ${toPosix(path.relative(cfg.repoRoot, outFile))}`);
  if (data.checked) state.calls[state.calls.length - 1].checked = String(data.checked);
  return acceptFindings(cfg, state, pages, data.findings);
}

function acceptFindings(cfg, state, pages, findings) {
  // Mechanical checks on what the reviewer returned. A finding has to name a reviewed page, quote text
  // that is really on it, and carry evidence; anything else is recorded as dropped, not counted.
  const accepted = [];
  for (const f of findings) {
    // A model may copy the sources line along with the path; only the path counts.
    const page = toPosix(String(f.page || '').replace(/\s+\(?check against:.*$/s, '').trim()).replace(new RegExp(`^(\\./)?${cfg.originalRel}/`), '');
    const drop = (why) => state.dropped.push({ round: state.round, page: f.page, quote: f.quote, severity: f.severity, problem: f.problem, why });
    if (!pages.includes(page)) drop('page was not in this review');
    else if (!KINDS.includes(f.kind) || !SEVERITIES.includes(f.severity)) drop('unknown kind or severity');
    else if (!String(f.evidence || '').trim()) drop('no evidence given');
    else if (!String(f.problem || '').trim()) drop('no problem statement');
    else if (!f.kind.startsWith('mixed') && !quoteOnPage(cfg, page, f.quote)) drop('quoted passage is not on the page');
    else accepted.push({ ...f, page });
  }
  return accepted;
}

// ---------- rounds and gate ----------

function newState(cfg, pages) {
  const sha = (git(cfg, ['rev-parse', '--short', 'HEAD']) || '').trim() || 'nogit';
  const now = new Date();
  const stamp = now.toISOString().slice(0, 10);
  let file = path.join(reviewsDir(cfg), `${stamp}-${sha}.json`);
  for (let i = 2; fs.existsSync(file); i++) file = path.join(reviewsDir(cfg), `${stamp}-${sha}-${i}.json`);
  return {
    file, version: 1, created: now.toISOString(), sha, reviewer: activeReviewer(cfg), tag: crypto.randomBytes(2).toString('hex'),
    round: 0, maxRounds: cfg.review.maxRounds, closed: false, result: '',
    pages: Object.fromEntries(pages.map((p) => [p, ''])), scope: {}, calls: [], findings: [], dropped: [],
  };
}

function runRound(cfg, state, pages) {
  state.round += 1;
  // A large set goes in parts of review.pagesPerCall pages: one long reviewer call over many pages can end with
  // an upstream error after most of the work. Each part is tried once more when it fails. Cross-page
  // contradictions are only seen between pages of the same part.
  const size = cfg.review.pagesPerCall > 0 ? cfg.review.pagesPerCall : pages.length;
  const parts = [];
  for (let i = 0; i < pages.length; i += size) parts.push(pages.slice(i, i + size));
  let found = [];
  try {
    parts.forEach((chunk, k) => {
      const part = parts.length > 1 ? { label: `part ${k + 1} of ${parts.length}`, suffix: `-p${k + 1}` } : null;
      try { found.push(...callReviewer(cfg, state, chunk, part)); } catch (e) {
        if (!(e instanceof Stop)) throw e;
        console.error(`${e.message}\n${reviewer(cfg).name} did not finish ${part ? part.label : 'the call'}; trying once more.`);
        found.push(...callReviewer(cfg, state, chunk, part ? { ...part, suffix: `${part.suffix}-retry` } : { label: 'retry', suffix: '-retry' }));
      }
    });
  } catch (e) {
    // A failed call is not a round: nothing was reviewed, so the next run tries again.
    state.round -= 1;
    if (state.round > 0) saveState(cfg, state);
    throw e;
  }
  // Answers from earlier rounds on these pages have now been looked at again.
  const earlier = state.findings.filter((f) => pages.includes(f.page) && f.round < state.round && ['fixed', 'rejected'].includes(f.status) && !f.confirmedInRound);
  // A point already deferred to a ticket or escalated to a person, raised again under a new id: it keeps
  // that answer, so it is not answered and listed twice. The reviewer is not told about it, so its next look
  // stays unbiased.
  const settled = state.findings.filter((f) => pages.includes(f.page) && f.round < state.round && ['deferred', 'escalated'].includes(f.status));
  const same = (e, f) => normalize(e.quote) === normalize(f.quote) || (e.kind === f.kind && overlap(e.quote, f.quote) >= 0.5);
  let n = 0;
  for (const f of found) {
    const repeat = earlier.find((e) => e.status === 'rejected' && same(e, f));
    const carry = !repeat && settled.find((e) => same(e, f));
    const root = carry ? (carry.carriedFrom || carry.id) : '';
    state.findings.push({
      id: `${reviewer(cfg).prefix}-${state.tag}-${state.round}.${++n}`, round: state.round, page: f.page, quote: f.quote, kind: f.kind, severity: f.severity,
      problem: f.problem, evidence: f.evidence, ...(typeof f.confidence === 'number' ? { confidence: f.confidence } : {}), status: carry ? carry.status : 'open', reason: carry ? `raised again; keeps the answer of ${root}` : '', replyEvidence: '', repeatOf: repeat ? repeat.id : '',
      context: contextOf(cfg, f.page, f.quote),
      ...(carry ? { carriedFrom: root, ...(carry.ticket ? { ticket: carry.ticket, by: carry.by } : {}) } : {}),
    });
    if (repeat) repeat.raisedAgain = true;
  }
  for (const e of earlier) if (!e.raisedAgain) e.confirmedInRound = state.round;
  for (const p of pages) state.pages[p] = hashOf(cfg, p);
  saveState(cfg, state);
}

function overlap(a, b) {
  const A = new Set(normalize(a).split(' ').filter((w) => w.length > 3));
  const B = new Set(normalize(b).split(' ').filter((w) => w.length > 3));
  if (!A.size || !B.size) return 0;
  return [...A].filter((w) => B.has(w)).length / Math.min(A.size, B.size);
}

// What still stands between this review and a pass.
function evaluate(cfg, state) {
  const problems = [];
  const notes = [];
  const rerun = new Set();
  const last = state.round >= state.maxRounds;
  const openPoints = () => publishedPages(cfg, excludeMatcher(cfg), cfg.originalDir).map((p) => fs.readFileSync(path.join(cfg.originalDir, p), 'utf8')).join('\n');
  let pointsText = null;
  for (const f of state.findings) {
    const where = `${cfg.originalRel}/${f.page}`;
    const add = (message) => problems.push({ rule: `review-${f.severity}`, file: where, line: 0, message: `${f.id} ${message}` });
    if (f.status === 'fixed' && stillOnPage(cfg, f)) { add(`is marked fixed but the quoted passage is still on the page, in an unchanged line: "${f.quote}"`); continue; }
    if (f.severity !== 'blocker') {
      if (f.status === 'open') notes.push(`${f.id} (${f.severity}) on ${where} has no response yet: ${f.problem}`);
      continue;
    }
    if (f.raisedAgain) continue;   // superseded by the finding that repeats it
    if (f.status === 'open') add(`needs a response: ${f.problem} | quote: "${f.quote}" | evidence: ${f.evidence}`);
    else if (f.status === 'escalated' || f.status === 'deferred') {
      pointsText ??= openPoints();
      // A point raised again keeps the answer of the first finding, whose id is the one on the page.
      if (!pointsText.includes(f.carriedFrom || f.id)) add(`is marked ${f.status} but its id is not on any published page; add it to the open-points page`);
      else notes.push(f.status === 'deferred' ? `${f.id} is deferred to ${f.ticket} by ${f.by}` : `${f.id} is escalated to a human decision`);
    } else if (f.status === 'rejected') {
      if (!f.replyEvidence.trim()) add('was rejected without evidence; give the code that supports the page with --evidence');
      else if (f.confirmedInRound) continue;
      else if (f.repeatOf) add(`repeats ${f.repeatOf}, which was already rejected once. Fix it, or escalate it to the open-points page`);
      else if (last) add(`was rejected in the last round, so ${reviewer(cfg).name} cannot look again. Fix it, or escalate it to the open-points page`);
      else rerun.add(f.page);
    } else if (f.status === 'fixed') {
      if (!f.confirmedInRound && !last) rerun.add(f.page);
    }
  }
  return { problems, notes, rerun: [...rerun].sort() };
}

function finish(cfg, state, evaluation) {
  // A point raised again under a new id counts once, under its first id.
  const points = (status) => state.findings.filter((f) => f.status === status && f.severity === 'blocker' && !f.carriedFrom);
  const escalated = points('escalated').length;
  const deferred = points('deferred');
  state.closed = true;
  const parts = [
    escalated ? `${escalated} blocker(s) escalated to a human decision` : '',
    deferred.length ? `${deferred.length} blocker(s) deferred to tickets (${[...new Set(deferred.map((f) => f.ticket))].join(', ')})` : '',
  ].filter(Boolean);
  state.result = parts.length ? `passed with ${parts.join(' and ')}` : 'passed';
  for (const p of Object.keys(state.pages)) state.pages[p] = hashOf(cfg, p);
  saveState(cfg, state);
  const unanswered = state.findings.filter((f) => f.severity !== 'blocker' && f.status === 'open').length;
  return { status: 'passed', summary: `${state.result} (${state.findings.length} finding(s), ${state.calls.length} ${reviewer(cfg).name} call(s)${activeReviewer(cfg) === 'claude' ? '; Claude only, no cross-vendor pass' : ''})${unanswered ? `; ${unanswered} major or minor finding(s) without a response: answer them with review.mjs respond, also after the close` : ''}`, notes: evaluation.notes, problems: [], report: reportPath(cfg, state) };
}

const reportPath = (cfg, state) => toPosix(path.relative(cfg.repoRoot, state.file.replace(/\.json$/, '.md')));

function requireReviewer(cfg) {
  const who = activeReviewer(cfg);
  const a = who === 'codex' ? codexAvailable() : claudeAvailable();
  if (a.ok) return null;
  if (cfg.review[who] === 'required') throw new Stop(2, `review.${who} is "required" but ${a.why}`);
  return { status: 'skipped', summary: `skipped: ${a.why}`, notes: [], problems: [] };
}

// Continue an open review: gate it, and run the next round when the answers call for one.
function advance(cfg, state, allowCall) {
  let ev = evaluate(cfg, state);
  if (!ev.problems.length && ev.rerun.length && allowCall) {
    const skipped = requireReviewer(cfg);
    if (skipped) return skipped;
    runRound(cfg, state, ev.rerun);
    ev = evaluate(cfg, state);
  }
  if (ev.problems.length) return { status: 'failed', summary: `${ev.problems.length} finding(s) block the gate, round ${state.round} of ${state.maxRounds}`, notes: ev.notes, problems: ev.problems, report: reportPath(cfg, state) };
  if (ev.rerun.length) return { status: 'failed', summary: `answers are waiting for the next ${reviewer(cfg).name} round`, notes: ev.notes, report: reportPath(cfg, state),
    problems: [{ rule: 'review-pending', file: cfg.siteDir, line: 0, message: `run review.mjs auto to have ${reviewer(cfg).name} look again at: ${ev.rerun.join(', ')}` }] };
  return finish(cfg, state, ev);
}

function start(cfg, pages, seenBefore = new Set()) {
  const skipped = requireReviewer(cfg);
  if (skipped) return skipped;
  const state = newState(cfg, pages);
  state.scope = scopeOf(cfg, pages, seenBefore);
  runRound(cfg, state, pages);
  return advance(cfg, state, false);
}

export function auto(cfg, { allowCall = true } = {}) {
  if (!activeReviewer(cfg)) return { status: 'off', summary: 'off', notes: [], problems: [] };
  const states = loadStates(cfg);
  const open = states.filter((s) => !s.closed).pop();
  let earlier = null;
  if (open) {
    earlier = advance(cfg, open, allowCall);
    if (earlier.status !== 'passed') return earlier;
  }
  // Pages changed since, or never reviewed, come next. The result keeps what the open review said.
  const merge = (r) => (earlier ? { ...r, summary: `${earlier.summary}; then ${r.summary}`, notes: [...earlier.notes, ...r.notes], report: r.report || earlier.report } : r);
  const published = publishedPages(cfg, excludeMatcher(cfg), cfg.originalDir);
  const changed = changedPages(cfg, published);
  if (changed === null) {
    if (cfg.review[activeReviewer(cfg)] === 'required') throw new Stop(2, `review.${activeReviewer(cfg)} is "required" but this is not a git repository, so changed pages are unknown. Run: review.mjs run --pages <page>...`);
    return earlier || { status: 'skipped', summary: 'skipped: not a git repository, so changed pages are unknown (use review.mjs run --pages)', notes: [], problems: [] };
  }
  const reviewed = new Map();
  for (const s of loadStates(cfg).filter((x) => x.closed)) for (const [p, h] of Object.entries(s.pages)) reviewed.set(p, h);
  const todo = changed.filter((p) => reviewed.get(p) !== hashOf(cfg, p));
  if (!todo.length) return earlier || { status: 'passed', summary: changed.length ? `passed: ${changed.length} changed page(s) already reviewed` : `passed: no page changed against ${cfg.review.base}`, notes: [], problems: [] };
  if (!allowCall) {
    return { status: 'failed', summary: `${todo.length} page(s) wait for a ${reviewer(cfg).name} review, and --no-codex forbids the call`, notes: earlier ? earlier.notes : [], report: earlier?.report,
      problems: [{ rule: 'review-pending', file: cfg.siteDir, line: 0, message: `not reviewed in their current form: ${todo.join(', ')}. Run review.mjs auto (one ${reviewer(cfg).name} call) when a call is approved` }] };
  }
  return merge(start(cfg, todo, new Set(reviewed.keys())));
}

function respond(cfg, opt) {
  const [id, status] = opt._.slice(1);
  if (!id || !['fixed', 'rejected', 'escalated', 'deferred'].includes(status)) throw new Stop(2, 'usage: review.mjs respond <id> fixed|rejected|escalated --reason "..." [--evidence "..."], or respond <id> deferred --ticket <key> --by "<who decided>" --reason "..."');
  // Newest record first. A closed review still takes answers to its major and minor findings.
  const state = loadStates(cfg).reverse().find((s) => s.findings.some((x) => x.id === id));
  const f = state?.findings.find((x) => x.id === id);
  if (!f) throw new Stop(2, `no review record has a finding ${id}`);
  if (state.closed && f.severity === 'blocker') throw new Stop(2, `${id} is a blocker in a review that is already closed`);
  if (status === 'fixed' && stillOnPage(cfg, f)) throw new Stop(2, `${id} cannot be marked fixed: the quoted passage is still on ${cfg.originalRel}/${f.page}, in the same line as when it was raised: "${f.quote}"`);
  if (!opt.reason) throw new Stop(2, 'a response needs --reason');
  if (status === 'rejected' && !opt.evidence) throw new Stop(2, 'rejecting a finding needs --evidence: the code that supports what the page says');
  if (status === 'escalated') {
    // A disagreement between the two models goes to a person only after the reviewer has looked again. A contradiction
    // between two pages or sources, a major or minor finding, or a finding of a closed review is a decision
    // the writer cannot take, so it can go to a person at once, once its id is on a published page.
    const atOnce = f.kind === 'cross-page-contradiction' || f.severity !== 'blocker' || state.closed;
    if (!(f.repeatOf || state.round >= state.maxRounds || atOnce)) {
      throw new Stop(2, `${id} can be escalated only after ${reviewer(cfg).name} has raised it again or the last round is over. Fix it, or reject it with evidence first`);
    }
    if (atOnce && !publishedPages(cfg, excludeMatcher(cfg), cfg.originalDir).some((p) => fs.readFileSync(path.join(cfg.originalDir, p), 'utf8').includes(id))) {
      throw new Stop(2, `add a row that contains ${id} to the open-points page first, with both positions and the evidence for each; then escalate it`);
    }
  }
  if (status === 'deferred') {
    // The owner decided to fix it later. Allowed in any round, since it is not the writer's call; it must
    // name the ticket and the person, and stay visible on a published page until the ticket is done.
    if (state.closed) throw new Stop(2, `${id} is in a review that is already closed`);
    if (!opt.ticket || !opt.by) throw new Stop(2, 'deferring a finding needs --ticket <key> and --by "<who decided>": only the owner of the docs can put a fix off');
    if (!publishedPages(cfg, excludeMatcher(cfg), cfg.originalDir).some((p) => fs.readFileSync(path.join(cfg.originalDir, p), 'utf8').includes(id))) {
      throw new Stop(2, `add a row that contains ${id} and ${opt.ticket} to the open-points page first, so readers know the page has a known problem; then defer it`);
    }
  }
  Object.assign(f, { status, reason: opt.reason, replyEvidence: opt.evidence || '', ...(status === 'deferred' ? { ticket: opt.ticket, by: opt.by } : {}) });
  delete f.confirmedInRound;
  saveState(cfg, state);
  // Say what is left, and which next step costs a reviewer call.
  const ev = state.closed ? null : evaluate(cfg, state);
  const left = ev ? ev.problems.length : 0;
  const next = !ev ? `the review closed earlier; its result stays "${state.result}"`
    : left ? `${left} finding(s) still block the gate`
      : ev.rerun.length ? `next: "review.mjs auto" sends ${ev.rerun.length} page(s) to ${reviewer(cfg).name} again (round ${state.round + 1} of ${state.maxRounds}, one ${reviewer(cfg).name} call)`
        : `nothing blocks the gate now; run "review.mjs gate" to close the review (no ${reviewer(cfg).name} call), then doc-check`;
  return { status: 'recorded', summary: `${id} recorded as ${status}${state.closed ? ` in ${reportPath(cfg, state)}` : ''}; ${next}`, notes: status === 'fixed' ? ['if the page has a translation, update it and run "i18n.mjs stamp <page>", or doc-check reports translation-stale'] : [], problems: [] };
}

// ---------- one run at a time ----------

// Every command that writes review state holds <siteDir>/reviews/.lock while it runs, so two writers in
// one repo cannot take the same review id or write the same reviewer output file. The file is created with
// "wx" (fails when it exists), so only one process can hold it. A lock whose process is gone, or older than
// the reviewer timeout (when there is one), is left over from a crash and is taken over.
function takeLock(cfg, command) {
  const file = path.join(reviewsDir(cfg), '.lock');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      fs.writeFileSync(file, `${JSON.stringify({ pid: process.pid, command, started: new Date().toISOString() })}\n`, { flag: 'wx' });
      return () => { try { if (JSON.parse(fs.readFileSync(file, 'utf8')).pid === process.pid) fs.rmSync(file); } catch { /* already gone */ } };
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
    let held = {};
    try { held = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* half written: read as stale */ }
    let alive = false;
    try { process.kill(held.pid, 0); alive = true; } catch (e) { alive = e.code === 'EPERM'; }
    const age = Date.now() - Date.parse(held.started || 0);
    // With a time limit, a lock older than it is stale even if its pid was reused; with none, only the pid counts.
    if (alive && (!(cfg.review.timeoutMinutes > 0) || age < (cfg.review.timeoutMinutes + 5) * 60000)) {
      throw new Stop(2, `another review.mjs is running in this repository ("${held.command}", pid ${held.pid}, started ${held.started}). Only one review runs at a time: wait until it ends, then run this again. When several writers work at once, one of them (or the session that handed out the work) runs the review for all their pages.`);
    }
    fs.rmSync(file, { force: true });
  }
  throw new Stop(2, 'could not take the review lock');
}

// ---------- command line ----------

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const pagesAt = argv.indexOf('--pages');
  let pages = [];
  if (pagesAt !== -1) {
    const end = argv.findIndex((a, i) => i > pagesAt && a.startsWith('--'));
    // Pages may also come as one quoted list ("a.md b.md") or comma-separated.
    pages = argv.splice(pagesAt, (end === -1 ? argv.length : end) - pagesAt).slice(1).flatMap((a) => a.split(/[\s,]+/)).filter(Boolean);
  }
  const opt = parseArgs(argv, ['json', 'all', 'no-codex', 'no-review-call']);
  const cmd = opt._[0] || 'auto';
  let result;
  let code = 0;
  let release = () => {};
  try {
    let cfg;
    try { cfg = loadConfig(opt.repo || process.cwd(), opt.config); } catch (e) { throw new Stop(2, e.message); }
    if (cmd !== 'status') release = takeLock(cfg, cmd);
    if (cmd === 'auto') result = auto(cfg, { allowCall: !opt['no-codex'] && !opt['no-review-call'] });
    else if (cmd === 'run') {
      const published = publishedPages(cfg, excludeMatcher(cfg), cfg.originalDir);
      const want = opt.all ? published : pages.map((p) => toPosix(p).replace(new RegExp(`^(\\./)?${cfg.originalRel}/`), ''));
      const unknown = want.filter((p) => !published.includes(p));
      const why = (p) => {
        const abs = path.join(cfg.originalDir, p);
        if (!fs.existsSync(abs)) return fs.existsSync(path.resolve(p)) ? `give it as a path under ${cfg.originalRel}/` : 'no such file';
        if (excludeMatcher(cfg)(p)) return 'excluded from the site (exclude)';
        if (!/\.mdx?$/.test(p)) return 'not a Markdown page';
        return 'not a published page';
      };
      if (!want.length || unknown.length) throw new Stop(2, unknown.length ? `${unknown.length} of ${want.length} page(s) are not published pages under ${cfg.originalRel}/:\n${unknown.map((p) => `  ${p}: ${why(p)}`).join('\n')}` : 'give --pages <page>... or --all');
      if (loadStates(cfg).some((s) => !s.closed)) throw new Stop(2, 'a review is still open; finish it (review.mjs status) before starting another');
      if (!activeReviewer(cfg)) throw new Stop(2, 'the review is off: review.claude and review.codex are both "off" in astra-docs.config.json');
      result = start(cfg, want);
    } else if (cmd === 'respond') result = respond(cfg, opt);
    else if (cmd === 'gate' || cmd === 'status') {
      const state = loadStates(cfg).filter((s) => !s.closed).pop();
      if (!state) result = { status: 'passed', summary: 'no open review', notes: [], problems: [] };
      else if (cmd === 'gate') result = advance(cfg, state, false);
      else {
        const ev = evaluate(cfg, state);
        result = { status: 'open', summary: `round ${state.round} of ${state.maxRounds}, ${state.findings.length} finding(s)`, notes: ev.notes, problems: ev.problems, report: reportPath(cfg, state),
          findings: state.findings.map(({ id, severity, kind, page, quote, problem, evidence, status }) => ({ id, severity, kind, page, quote, problem, evidence, status })) };
      }
    } else throw new Stop(2, `unknown command "${cmd}"`);
    code = result.status === 'failed' ? 1 : 0;
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
    result = { status: 'error', summary: e.message, notes: [], problems: [] };
    code = e.code;
  } finally {
    release();
  }
  if (opt.json) console.log(JSON.stringify(result));
  else {
    for (const p of result.problems) console.log(`[${p.rule}] ${p.file}  ${p.message}`);
    for (const n of result.notes) console.log(`note: ${n}`);
    if (result.findings) for (const f of result.findings) console.log(`${f.id} ${f.severity} ${f.status}  ${f.page}  "${f.quote}"  ${f.problem}`);
    if (result.report) console.log(`report: ${result.report}`);
    console.log(`\ndoc-review: ${result.summary}`);
  }
  process.exit(code);
}
