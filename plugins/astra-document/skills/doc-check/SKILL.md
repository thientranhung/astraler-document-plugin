---
name: doc-check
description: Run the documentation harness on the current repository and fix or report what it finds. Lints the Markdown source, builds the site, checks every link and anchor in the built HTML, runs drift checks when enabled, and finishes with a cross-check of changed pages by a separate reviewer (a Claude session, or Codex when the repo turns it on). Use after any docs change and before calling docs work done.
argument-hint: "[--no-build] [--no-drift] [--no-review] [--no-codex]"
---

# doc-check

Docs work is done when this check is clean. A build that passes with warnings is a failed check.

## Run

Read the target repo's `CLAUDE.md` and `AGENTS.md` before changing any page; their rules win over this skill. Then, from anywhere inside the target repo, run the mechanical checks:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check.mjs" --no-review
```

Fix what they report until none is left. Then, unless the review is off (`review.claude` and `review.codex` both `off`), tell the user that the next step sends the changed pages to the reviewer (a Claude session on their Claude account, or Codex on their ChatGPT quota when `review.codex` is on), and run the whole check:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check.mjs" --no-build
```

Exit code 0 is clean, 1 means problems were found, 2 means the check could not run (no `astra-docs.config.json` or no installed site: run doc-init). `--no-build` reuses the last build, `--no-drift` skips drift, `--no-review` skips the Codex review, `--json` prints the problems as JSON.

Each step prints a `== <step>: ok` or `== <step>: N problem(s)` line; each role profile with rules (design, mobile-dev, product) has its own step that says how many pages it checked. Each problem is one line: `[rule] file:line  message`. The last line counts the problems by rule, for example `doc-check: 2 problem(s): translation-stale x1, broken-link x1 (review: ...)`. Read the whole output before fixing, since one edit often causes a second problem elsewhere (a corrected sentence makes its translation stale).

## What each rule means and how to fix it

| Rule | Meaning | Fix |
|---|---|---|
| `frontmatter` | A required key is missing (`status`, `updated`, `owner` unless the config says otherwise) | Add the key. Ask who owns the page if it is unknown |
| `bare-tag` | `<word>` outside a code span. The build reads it as an HTML tag and the text vanishes from the page | Wrap it in backticks |
| `duplicate-heading` | Two headings with the same text and no pinned id. The second gets `-1`, which changes when either moves | Pin a distinct `{#id}` on each |
| `duplicate-id` | The same `{#id}` twice on a page | Rename the newer one; update links to it |
| `link-excluded` | Link to a docs page the site does not publish | Point the link at a published page or remove it. If the excluded part is meant to be linked, add its prefix to `allowExcludedLinkPrefixes`; the link then goes to the repository |
| `link-missing` | Relative link to a file that does not exist | Correct the path |
| `runbook-sections` | A page with `type: runbook` lacks one of `{#symptom}`, `{#check}`, `{#fix}`, `{#escalate}` | Add the section (backend profile, Runbook). For a job, Check starts with how to tell whether it ran |
| `stale-vs-decision` (warning) | The page links to a decision record dated after the page's review date (`last-reviewed`, else `updated`) | Read the decision, correct the page if it no longer holds, then update the review date. A page kept as history gets `status: superseded` |
| `link-folder` | Relative link to a folder that has no index page; the folder exists on disk, but the site has no page at that address | Link to a page inside the folder, or give the folder an `index.md` |
| `build-error`, `build-warning` | Docusaurus failed or warned | Read the message; it names the source file |
| `broken-link` | A link or `#anchor` in the built HTML has no target | Fix the link in the source page. For a renamed heading, restore its old `{#id}`. For a moved page, add a redirect to `redirects.json` in the site directory |
| `no-home` | No page is served at the site root | Give the index page `slug: /` |
| `home-roles` (warning) | The home page (`slug: /`) has no "Read by role" section, so a human reader has no way in | Add `## Read by role {#read-by-role}` with a reading path per role (`profiles/common.md`). If the index is a page for agents, give `slug: /` to a new home page instead. A home page that already sends each role to a reading-paths page may keep it that way |
| `portal-config` | A part in `portal` lacks an id, a title or a known status, a ready or draft part has no `href`, an `href` is relative, or a `source` file is missing | Fix the part in the config; `href` is a full URL or a path from the site root |
| `portal-home-missing` | The build wrote no Portal Home | Build again; if the site template predates the portal, run doc-init with `--update` first |
| `portal-home-stale` | Portal Home or `requirements.json` differs from what the config and pages give now | Build again |
| `portal-requirements` | `portal.requirementPages` matches no requirement row, the languages define different ids, or an id is defined in two rows | Point the globs at the requirement pages; add the missing rows to the translation |
| `portal-ui-requirement`, `portal-part-requirement` | The UI map or a part's source file cites an id no requirement page defines | Correct the id, or ask the PM whether the requirement is missing; never add one to silence the rule |
| `portal-ui-state` | A state in the UI map is not a UI label of its object in the `{#names}` table, or has no `object` when the table has an Object column | Use the label from the table, or add the state to the table after the user agrees. When the table's headers are not recognised, set `portal.namesColumns` |
| `portal-ui-state-unconfirmed` (warning) | The state matches only a label still marked to confirm | Leave it until the open point is decided |
| `version-not-shown` | `docsVersion` is set and the built home page of a language does not show it | Run doc-init with `--update` so the site template shows it, then build again |
| `version-not-bumped` (warning) | Pages changed since the version was stamped and `docsVersion` is the same | Propose a bump to the user (major: ids or slugs changed or removed; minor: new pages or requirements; patch: wording), add the changelog entry, then `version.mjs stamp`. If the stamped version has not been handed over yet, `stamp --amend` re-stamps it with the user's agreement |
| `version-unstamped`, `version-changelog` (warnings) | No stamp yet, or the version was bumped and not stamped; or `docsChangelog` has no entry for the version | Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/version.mjs" stamp`; add the entry first |
| `translation-missing`, `translation-orphan` | A page exists in one language only | Write the missing translation, or remove the orphan |
| `translation-headings` | The translation's headings differ in number or level from the original | Make the translation follow the original heading for heading |
| `translation-anchor` | A translated heading has another id than the original heading at that position; links to `#id` break in that language and the build does not warn | Pin the original's id on the translated heading: `## Tiêu đề {#original-id}` |
| `translation-stale` | The original changed after the translation was made | Update the translation, then `node "${CLAUDE_PLUGIN_ROOT}/scripts/i18n.mjs" stamp <page>` |
| `translation-codes` | A code (`ERR-12`) in the original is missing from the translation | Put the code back; codes are never translated |
| `translation-markers` | The English page and the Vietnamese page mark a different number of open points | Mark each open point in both: *(to confirm* in English and *(cần chốt* in Vietnamese, then `)` or a note after `;`, `:`, `,` or a space |
| `translation-link` | A Vietnamese page links into the English site | Link to the page file with the same relative link as the original |
| `admonition-title` | An admonition written `:::note Title` (Docusaurus 2): Docusaurus 3 prints the line as text, and the build passes | Write `:::note[Title]` and put the body on the lines below |
| `term-target` | A `terms.map` entry points to a page that does not exist, or to an anchor the page lacks in one language; or a `terms.ignore` key is no term, or one of its phrases does not contain the term | Correct the target, or pin the anchor on the defining page in both languages; correct the ignore entry |
| `term-unlinked` (warning) | A page uses a term or code from the term map with no link to its definition | Link the first use on the page to the definition by file path (doc-writer, formatting). When the word is used in another sense ("first release" against the term "Release"), add the phrase to `terms.ignore` instead of linking it |
| `term-table` (warning) | A glossary page in `terms.from` has a table of terms directly under a heading: its rows are not read as terms and the heading is not one | Give each term a pinned heading (glossary shape in `profiles/common.md`), or list the terms in `terms.map` |
| `translation-category` (warning) | Sidebar category labels read the same in Vietnamese as in English | Add the Vietnamese labels to `<siteDir>/i18n/vi/docusaurus-plugin-content-docs/current.json` by hand (doc-write step 9). A label that is the same word in both languages gets an entry with that word, and the warning stops |
| `llms` | `llms.txt` or `llms-full.txt` is missing for a language, lists a file that was not built, or lists a different number of pages than the site publishes | Rebuild; if it persists the export plugin in the site is out of date: run doc-init with `--update` |
| `config-profile` | `profiles` in the config names a profile that does not exist, or a profile entry lacks a setting it needs (`requirements` for design) or points at a path that does not exist | Fix the name (`profiles.mjs list`), or fill the setting with paths from the repo root |
| `design-requirement-unknown` | A requirement id on a design page is not in the requirement documents | Correct the id, or ask the PM whether the requirement is missing from the documents; do not remove a real need to silence the rule |
| `design-screen-requirement` | A screen page (`screen:` in its frontmatter) cites no requirement id | Cite the requirements the screen serves; if none exists, add the screen to the open-points page |
| `design-screen-duplicate` | Two pages claim the same screen code | Keep one page per code; give a different screen the next free code |
| `design-image-undated` | An image on a design page has no date in its alt text | Add the date it was captured: `![Sign in, empty (2026-11-15)](...)`. Retake it if the screen changed since |
| `design-set-section` | No design page has the `{#may-change}` section or the `{#names}` table | Add them to the how-to-read and names pages (see `profiles/design/page-templates.md`) |
| `mobile-dev-requirement-unknown` | A requirement id on a mobile-dev page is not in the requirement documents | Correct the id, or ask the PM whether the PRD lacks it |
| `mobile-spec-platform` | A dev spec (`spec:` in its frontmatter) has no `platform`, or one other than `ios`, `android`, `both` | Set the platform; two native apps get one spec each |
| `mobile-spec-requirement` | A dev spec cites no requirement id, and the profile has requirement documents | Cite the `REQ-` ids the spec implements |
| `mobile-spec-duplicate` | Two dev specs for the same feature and platform | Merge them, or give the second its own feature name |
| `product-requirement-unknown` | A requirement id on a product page is not in the requirement documents | Correct the id, or ask the PM whether the PRD lacks it; never add a requirement the PRD does not have |
| `product-requirement-duplicate` | A requirement id is defined on two pages (a table row starting with it, a `REQ-n:` list item, or a heading) | Keep the definition on one page and link to its row from the other: `[REQ-2](plants.md#REQ-2)` |
| `*-undocumented`, `*-stale` | Drift between code and docs | See the doc-drift skill |
| `review-blocker`, `review-pending` | A second model found a problem on a changed page, or answers wait for its next look | See the doc-review skill |
| `review-required` | `review.claude` or `review.codex` is `required` and the run used `--no-review` | Run the check without the flag |

Anchors are checked against the built HTML because Docusaurus' own anchor warning is wrong for row ids such as `#ERR-12`; that warning is switched off in the site config and this check replaces it.

## Two languages

Pages exist in English (the docs folder) and Vietnamese (`<siteDir>/i18n/vi/docusaurus-plugin-content-docs/current/`). `i18n.source` in the config names the original; a problem in a translation is reported on the translation file. While `i18n.missing` is `warn` (a repo still being translated), `translation-missing` is a warning for pages unchanged against `i18n.base` in git (the main branch; committing a page on a working branch does not make it old), and an error for a page that is new or was edited, untracked files included: translate that page. Outside git every missing translation is a warning. With only warnings left the check can still be clean, the review still runs, and the last line ends with `translations: N/M pages`. Report that count; a clean check in this mode does not mean the set is translated. The i18n step then also prints `coverage by group:` and `reading path, not translated yet:`; propose translating those reading-path pages first (doc-write, translate a batch). With English as the original, a translated page that links to an untranslated one keeps working: the link goes to that page under `/vi/`, which shows the English text until it is translated. With Vietnamese as the original, a page without an English file is not built in either language and links to it fail the check, because Docusaurus builds only pages that exist in English. The warning for that page lists the links that point at it; translate the page, or take those links out until it is.

A translation is stale when the original's body, `title`, `sidebar_label` or `description` changed after it was stamped; `status`, `updated` and `owner` do not count. Fix a stale translation by translating what changed in the original. Stamp it only after that: the stamp is the statement that the translation is current.

## The review step

When lint, build, links and drift are all clean and a reviewer is on, the check ends by sending changed pages to it (the doc-review skill). The reviewer is a Claude session that `review.mjs` starts, or Codex when `review.codex` is `optional` or `required`. Translation problems (`translation-*`) do not hold the review back: the originals are reviewed first, and translating after the review means translating once. The check still fails until the translations are done. A Claude review uses the Claude account of whoever runs the check; a Codex review, the ChatGPT quota of the logged-in account. Pages that were already reviewed in their current form are not sent again.

The last line always says what happened to the review: `passed`, `off`, `not run`, or `NOT REVIEWED` with the reason when the reviewer's CLI is missing and its setting is `optional`. With `required` and no CLI the check exits 2, and with `required` and `--no-review` it reports `review-required` and exits 1.

When no reviewer call is approved, run the whole check with `--no-codex` (it applies to the Claude reviewer too). It never calls a reviewer: it is clean when every changed page was already reviewed in its current form, and reports `review-pending` with the pages that still need a review otherwise. Use it to finish a check after a review, instead of stopping at `--no-review`.

## Fixing

Fix problems in the Markdown source, never in the site's `build/` directory. Keep the meaning of the page. If a fix would change a fact, leave the fact and ask the page's owner. After fixing, run the check again. Repeat until it exits 0.

## Done when

The last line of the output starts with `doc-check: clean`. Quote the whole line in your reply, including what it says about the review. A line that says NOT REVIEWED means the pages were checked mechanically only; say so. If problems remain that need a decision from the user, list each with its file and line and say what the decision is.
