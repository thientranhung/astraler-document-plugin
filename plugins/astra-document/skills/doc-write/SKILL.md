---
name: doc-write
description: Write or revise documentation pages from a project's sources of truth, using the page set and shapes of a role profile (backend by default) or the company standard from the astraler-knowledge MCP server when it has one. Use when asked to document a service or a part of a project, write a specific page, or plan a documentation set for a role.
argument-hint: "<page or area to document> [for <role>]"
---

# doc-write

Writes pages from the sources of truth, in the order a reader needs them. What to write comes from a role profile in `${CLAUDE_PLUGIN_ROOT}/profiles/`. The writing itself is done by the `astra-document:doc-writer` agent, whose rules cover sourcing, page types, pinned ids and the definition of done. This skill decides what to write and in what order.

## Steps

1. Read the target repo's `CLAUDE.md` and `AGENTS.md`; their rules win. Read `astra-docs.config.json`. If it is missing, run doc-init first.

2. Find the profiles. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/profiles.mjs" resolve` from the target repo. It prints each active profile (`profiles` in the config) with its folder, and `common.md`. A role named in the request (for example "for the designers") selects that profile; if it is not active, say so and propose adding it to `profiles`. Read `profile.md` of each profile you will write for, and `common.md`.

3. Look for the company standard. If tools from the `astraler-knowledge` MCP server are available (they come with the `astraler-knowledge` plugin: `search_knowledge`, `get_section`, `get_document`, `list_documents`), search with scope `company` for what the profile's `{#standard}` section names and read the sections it finds. Open a section only by an `id` a search returned; for a whole standard use `get_document` with the result's `document` path. Where the server has a standard, it replaces the profile's page set and shapes; the repo's rules still win over it. Say in one line which standard you are following. If the tools are missing or the call fails, say so in one line (install `astraler-knowledge` to read the company standard) and use the profile. Never stop because the server is absent.

4. Take stock of the sources of truth the profile names in `{#sources}` before writing anything, each item with the file it was found in. Keep the list in your reply or working notes. Create an inventory file only when the user asks for one.

5. Plan the set against the profile's `{#page-set}` and `{#order}`. Mark which pages exist, which are missing, and which existing pages mix types. Propose the plan and the order to the user in a short list, then proceed with the first page unless they object.

6. For each page, spawn the `astra-document:doc-writer` agent (Agent tool, `subagent_type: "astra-document:doc-writer"`) and give it one page or one section: the page type, the profile folder and the shape to follow from its `page-templates.md`, the standard from step 3 if there is one, and the source locations from step 4. This holds for a single small page too: the agent carries the rules on sourcing, pinned ids, translation and the definition of done. Only if the agent cannot be spawned, read `${CLAUDE_PLUGIN_ROOT}/agents/doc-writer.md` and follow it yourself, and say so in your report. One page per hand-off keeps each page checked before the next starts. A hand-off covers the page in both languages: the original, then its translation.

   When you run several doc-writer agents at once in one repo, tell each of them to run doc-check with `--no-codex`. A repo has one open review at a time and one review.mjs run at a time (a second run stops with "another review.mjs is running"), so agents that each start a review collide or wait on one another. When they are done, you run the review: `check.mjs` once, or `review.mjs run --pages <all their pages>` when the repo has no git, then answer the findings as doc-review describes. You alone close that review.

7. When the agent reports a page done, run the check yourself before you report anything:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/check.mjs"
   ```

   Add `--no-codex` when you were told not to call the reviewer. The page is done only when this run exits 0. The agent's own report of a clean check does not count: it may predate its last edit. If the run fails, send the problems back to the agent or fix them, and run it again.

8. After the frame and the first three or four pages exist, run doc-reader-test. Fix what it finds before writing the rest.

9. When a batch adds or renames a folder, give its sidebar label a translation: add `"sidebar.docs.category.<label>": { "message": "<translated label>" }` to `<siteDir>/i18n/vi/docusaurus-plugin-content-docs/current.json` (the `<label>` is the folder name, or the `label` in its `_category_.json`). Write that file by hand. Do not run `docusaurus write-translations` for the theme: it also writes `navbar.json` and `footer.json`, whose fixed text would override the labels the site builds from the config (the version, the Project menu). doc-check warns about labels that read the same in both languages (`translation-category`).

10. When a batch is finished, gather every *(to confirm)* into the open-points page and tell the user how many points wait for a decision.

11. If the config has `docsVersion`, doc-check warns `version-not-bumped` once pages changed since the last stamp. When the batch is ready to hand over, propose the new version to the user: major when an id or slug that others link to was changed or removed, minor when pages or requirements were added, patch for wording only. The repo's rules and the company standard on versions win over this default. After the user agrees, set `docsVersion`, add an entry to the file in `docsChangelog` when it is set, then run `node "${CLAUDE_PLUGIN_ROOT}/scripts/version.mjs" stamp`. Stamp last: after doc-check is clean and the review is settled, since review fixes change pages. The stamp refuses changed pages under the version already stamped. If that version has not been handed over to anyone yet, ask the user, then re-stamp it with `stamp --amend` instead of bumping.

## Translate a batch

When asked to translate a folder or a set of pages (`translate guides/**`, "translate the reading paths"):

1. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/i18n.mjs" coverage --pages "<globs>" --json` from the target repo. It lists the pages that need a translation, `missing` or `stale`, reading-path pages first. With no globs given, take the reading-path pages.
2. Tell the user how many pages that is and that each is one doc-writer hand-off. For more than five pages, wait for a yes before starting; offer to start with the reading-path pages.
3. Hand each page to `astra-document:doc-writer` as a translation only: the original stays as it is. The agent translates, pins every heading to the original's id, and runs `i18n.mjs stamp <page>`. In a batch, tell the agent to check its page with `node "${CLAUDE_PLUGIN_ROOT}/scripts/i18n.mjs" status` (no build, no reviewer call) instead of the full doc-check, which builds the whole site each time.
4. After the batch, run doc-check once (the build and the links in both languages) and report the new count (`translations: N/M pages`) and what is left.

## Done when

Every page in the agreed plan exists, your own last run of `check.mjs` exited 0, and the open-points page lists every *(to confirm)* in the set. Paste the real last line of that run in your report.
