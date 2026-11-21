---
name: doc-review
description: Have a separate reviewer (a Claude session the script starts, or the OpenAI Codex CLI when the repo turns it on) review changed documentation pages against their sources of truth (the code, or the requirement documents and prototype for design pages), then settle each finding as fixed, rejected with evidence, or escalated to a person. Use after doc-check is clean and before docs work is called done, or to continue a review that is still open.
argument-hint: "[pages to review]"
---

# doc-review

The model that wrote a page should not be the only one that approved it. This step gives the changed pages to a separate reviewer, which reads them and their sources of truth (named per page from its profile) with no notes or reasoning from the writer, and returns findings. The gate stays closed until every blocker is settled.

Only pages in the original language (`i18n.source`) are sent. Translations are checked mechanically by doc-check and never go to the reviewer.

The reviewer is Claude unless the repo sets `review.codex` to `optional` or `required`. `review.mjs` starts it as its own session (`claude -p` in the repo, with only the Read, Glob and Grep tools, no user or repo settings, hooks, MCP servers or skills, no saved session), so it sees the pages and the repository and nothing from the session that wrote them. Do not review the pages yourself or with a subagent instead: the gate counts only reviews that `review.mjs` ran.

A Claude call uses the Claude account of whoever runs it; a Codex call, the ChatGPT quota of whoever is logged in to the `codex` CLI. Say which to the user before the first call in a session. The review record lists each call with its model, tokens and, for Claude, its cost.

## Settings

`review` in `astra-docs.config.json`:

| Key | Default | Meaning |
|---|---|---|
| `claude` | `optional` | The Claude reviewer, used when `codex` is `off`. `required`: no `claude` CLI means the check cannot pass (exit 2). `optional`: no CLI means the review is skipped and the final line says NOT REVIEWED. `off`, with `codex` also `off`: no review |
| `claudeModel` | `sonnet` | Passed to `claude -p --model`: `sonnet`, `opus`, `fable`, `haiku` or a `claude-*` id. A Codex model name is refused |
| `claudeEffort` | empty | `low`, `medium`, `high`, `xhigh` or `max`, passed as `--effort`. Empty: the model's default |
| `codex` | `off` | Turn Codex on instead of Claude: `optional` or `required`, with the same meaning as for `claude`. `model` and `effort` below apply to Codex only |
| `scope` | `changes` | `changes`: a page that a closed review saw in an earlier form goes with its diff since `base`, and the reviewer checks the changed lines (unchanged ones only where a change makes them false); a page never reviewed, or one whose diff is half the page or more, goes in full. `pages`: every page in full |
| `maxRounds` | `3` | Reviewer calls per review: the first look, then up to two more at pages whose findings were answered |
| `base` | `HEAD` | Git ref the changed pages are compared with |
| `model` | Codex default | Codex only: passed to `codex exec -m` |
| `timeoutMinutes` | `20` | Per call; `0` or `null` for no limit |
| `effort` | empty | Codex only: reasoning effort for the review: `minimal`, `low`, `medium`, `high` or `xhigh`, passed as `-c model_reasoning_effort=...`. Empty: the effort in `~/.codex/config.toml`, which other projects share. The run log and each call in the review record name it |
| `pagesPerCall` | `8` | A round over more pages goes to the reviewer in parts of this size, so one long call does not end in an upstream error after most of the work. A part that fails is tried once more; a part that fails twice stops the round, and the next run sends the whole round again. Contradictions between pages are only seen within one part. `0`: all pages in one call |

## Steps

1. Read the target repo's `CLAUDE.md` and `AGENTS.md`; their rules win over this skill.

2. Make the mechanical checks pass first: `node "${CLAUDE_PLUGIN_ROOT}/scripts/check.mjs" --no-review` reports no problem other than `review-required`. The reviewer is not called on a tree that lint, build, links or drift still reject.

3. Run the review from the target repo:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/review.mjs" auto
   ```

   `auto` reviews pages that changed against `base` and have not been reviewed in their current form. To review named pages instead, in a repo without git or after a commit: `review.mjs run --pages reference/api.md guides/deploy.md`, or `run --all`.

   Exit code 0 means passed or skipped, 1 means findings block the gate, 2 means it could not run. The record is `<siteDir>/reviews/<date>-<sha>.md`, with a `.json` beside it that the script reads.

4. Settle every blocker. Each finding has an id (`CL-1a2b-1.3` from Claude, `CX-...` from Codex), the page, a quoted passage, what is wrong, and the evidence the reviewer found in the sources. Open the source it names and decide:

   - The finding is right. Correct the page so the quoted passage is gone, make the same correction in its translation and run `node "${CLAUDE_PLUGIN_ROOT}/scripts/i18n.mjs" stamp <page>`, then:
     `review.mjs respond <id> fixed --reason "what changed"`
   - The page is right. Find the source that supports it, then:
     `review.mjs respond <id> rejected --reason "..." --evidence "<the source that supports the page>"`

   Cite evidence in the style `citations` in the config asks for. `fixed` is refused while the quoted passage is still on the page. Answer major and minor findings the same way; they are listed as notes, do not block, and can still be answered after the review has closed.

5. See what is left. `review.mjs respond` prints the next step, and `review.mjs gate` evaluates the review without calling the reviewer: use it whenever another call is not wanted or no round remains. When answers wait for another look and a round remains, run `review.mjs auto` again; that is one more reviewer call. The reviewer looks again at the pages whose blockers were answered, and this repeats until the gate passes or `maxRounds` is used up. A blocker marked fixed passes if the reviewer does not raise it again. A rejected blocker passes only if the reviewer, looking again without seeing the rejection, does not raise it again.

6. Some findings need a person. Add a row to the open-points page that contains the finding id, both positions and the evidence for each, then:
   `review.mjs respond <id> escalated --reason "..."`

   That is allowed:
   - at once, for a contradiction between two pages or sources (`cross-page-contradiction`): the writer may not pick a side, the owner decides;
   - at once, for a major or minor finding, and for any finding of a review that has closed;
   - for another blocker, only when the reviewer raises a rejected blocker a second time, or the blocker is still disputed after the last round.

   An escalation that may happen at once is refused until the id is on a published page. The gate then passes and its result line names the escalation. Tell the user which points wait for them.

   When the owner of the docs decides that a blocker will be fixed later (by someone else, under a ticket), defer it instead. Add a row with the finding id and the ticket to the open-points page (or a known-problems section), then:
   `review.mjs respond <id> deferred --ticket <key> --by "<who decided>" --reason "..."`

   When the reviewer raises a deferred or escalated point again in a later round, under a new id, the new finding keeps that answer by itself (the report says so); do not answer it again. It is allowed in any round, but only on the owner's decision: ask the user, and never defer on your own to get past the gate. The gate then passes, its result line names the tickets, and the row tells readers the page has a known problem until the ticket is done.

   A review passes when no blocker is left. Major and minor findings do not block it; the pass line counts the ones still without a response. Answer them, also after the close: the answer is written into the review's report, and the result of the closed review stays as it was.

Old pages that were never reviewed tend to yield new findings each time the reviewer reads them again. For such pages, review each page once, settle its blockers, answer or escalate its major findings, and move on; do not rerun Codex on the same page in search of a clean result.

## What the script enforces

| Rule | Why |
|---|---|
| A finding is dropped unless it names a reviewed page, quotes text that is on that page, and gives evidence. Dropped findings are listed in the record | A reviewer can misquote or wander off the pages it was given |
| `fixed` fails while the quoted passage is still on the page in the same line as when it was raised. A quote that is only a label (a table row's first cell) passes once the rest of its line has changed | A response is checked against the page |
| `rejected` needs `--evidence`, and holds only after the reviewer has looked again | The writer cannot overrule the reviewer alone |
| `escalated` needs the finding id on a published page, and is accepted only after a repeat or the last round | The disagreement is written where a person will read it |
| `deferred` needs `--ticket`, `--by` and the finding id on a published page | A fix put off by the owner stays traceable and visible to readers |
| Unchanged pages are not sent twice, and the round count is kept in the record | Quota |
| One review.mjs run at a time per repo (`<siteDir>/reviews/.lock`); a second run stops with exit 2 and names the one that holds the lock. A lock left by a process that is gone is taken over | Two runs at once took the same review id and wrote the same Codex output file, and one set of findings was lost |

The prompt tells the reviewer to stay out of `<siteDir>/reviews/` so that earlier answers do not influence it. Its read-only tools do not hide that folder, so this depends on the reviewer following the instruction.

## Done when

`review.mjs gate` (or `auto`) exits 0 and its last line starts with `doc-review: passed`, and doc-check, run after it, is clean (`check.mjs --no-build --no-codex` finishes the check without any further reviewer call). Run that check yourself after your last edit, also when a subagent made the fixes, and paste the real last line of both commands in your report. If it says `skipped`, report that the pages were not reviewed and why.
