---
name: doc-reader-test
description: Test the documentation with reader agents. Each agent plays one role with one goal, follows the reading path the docs give that role without looking at the code, and reports where it got stuck. Collects the reports into one file. Use as soon as the site has its frame and a few pages, and again after each batch of writing.
argument-hint: "[--locale vi] [role: goal; role: goal ...]"
---

# doc-reader-test

A reader test finds what the harness cannot: terms used before they are defined, a workflow spread over six pages, a step nobody could follow. Run it early, when the frame and a few pages exist, because the problems it finds are cheaper to fix before more pages copy them.

## Steps

1. Read the target repo's `CLAUDE.md` and `AGENTS.md`; their rules win over this skill, including where a report file may be written. Read `astra-docs.config.json` for `source` (the docs folder, English) and `siteDir`. Readers read the English pages by default. With `--locale vi` they read the Vietnamese pages in `<siteDir>/i18n/vi/docusaurus-plugin-content-docs/current/` instead; run that when the Vietnamese set is what people will read, or to compare the two. Read the home page and its "Read by role" table.

2. Choose the readers. Use the ones given as arguments. Otherwise take two or three from the `{#readers}` section of the repo's active profiles (`node "${CLAUDE_PLUGIN_ROOT}/scripts/profiles.mjs" resolve` lists them), covering each profile, each with a concrete task that has an end. For the backend profile, for example:
   - new backend developer: add a field to the response of one named endpoint
   - integrator: call the API to create one named resource and handle its errors
   - on-call operator: a named alert fired; find the cause and the fix

   Take the names (endpoint, screen, alert) from the docs themselves so the task is real for this project.

3. Spawn one `astraler-document:doc-reader` agent per reader, all in one message so they run in parallel. Give each agent only this:
   - its role and goal
   - the absolute path of the pages in the chosen language, and the excluded globs as paths it must skip
   - the language to report in (the user's language)

   Leave out your own view of the docs and what you expect it to find. A reader that knows the expected answer finds it.

4. When all agents have returned, write their reports, unedited, into one file: `<siteDir>/reader-tests/<YYYY-MM-DD>.md`, with a short summary on top:
   - findings that two or more readers hit, first
   - the count of page jumps per reader
   - each finding mapped to the page that has to change

   If the target repo's rules forbid a file there, put the summary and reports in your reply instead.

5. Report to the user: the outcome line of each reader, the shared findings, and a proposed order of fixes. Fixing is a separate task for the doc-writer agent; start it only when asked.

## Done when

Every reader has returned a report in the full structure, and the combined file (or reply) holds all of them plus the summary.
