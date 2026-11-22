---
name: doc-init
description: Set up a Docusaurus docs site in a repository that already has code and a docs folder. Builds in place from the existing Markdown, with search, redirects, Mermaid, a Copy page button and the doc-check harness. Use once per repository, or with --update to refresh the site files after a plugin upgrade.
argument-hint: "[docs folder] [--update]"
---

# doc-init

Sets up a Docusaurus 3 site that reads the repository's existing docs folder in place. Pages stay where they are; the site is a build of them. Everything the site and the harness need to know sits in one file, `astra-docs.config.json`, at the repo root.

## Steps

1. Read the target repo's `CLAUDE.md` and `AGENTS.md`. Their rules win over this skill. Look for two things: where new directories may be created (decides `siteDir`), and how sources may be cited (`citations`: `file-line` or `module`). The scaffold sets `citations` to `module` on its own when one of those files, `.claude/CLAUDE.md` or a project agent in `.claude/agents/` forbids file paths or line numbers, and prints the rule it found, or that it found none; pass `--citations` only when it read the rule wrong.

2. Decide the settings. Take them from the repo; ask the user only for a value you cannot find.

   | Setting | Flag | How to find it |
   |---|---|---|
   | Docs folder | `--source` | The argument, else the folder that holds the existing Markdown (default `docs`) |
   | Site directory | `--site-dir` | `astra-docs` unless the repo's rules name another place. It must sit outside the docs folder |
   | Title | `--title` | Product or service name from the README |
   | Missing translations | `--i18n-missing` | Leave it out: init picks `warn` for a repo with one language so far, `error` otherwise |
   | Base for new pages | `--i18n-base` | Leave it out: init picks origin's default branch, else `main` or `master`, else `HEAD`, and prints its choice. Pages new or changed against it must have a translation. The Codex review keeps comparing with `HEAD` (`review.base`) |
   | Original language | `--i18n-source` | `en` or `vi`: the language the existing pages are written in. The site always has both; the other one is the translation |
   | Repository URL | `--repo-url` | `git remote get-url origin` plus `/blob/<default branch>`. Links that leave the docs folder are rewritten to it. Leave it out when there is no remote: those links become plain text |
   | Unpublished parts | `--exclude` (repeatable) | Globs relative to the docs folder for drafts, archives, internal notes |
   | Public URL | `--url`, `--base-url` | Where the site will be served, when known |
   | Dev URL name | `--portless-name` | Short name; the dev server is `https://<name>.localhost` |
   | Required frontmatter | `--frontmatter-required` | Comma-separated keys every page must have; default `status,updated,owner`. Look at the keys most existing pages already use: init counts them and prints a note when the defaults are rare. A repo with its own convention (for example `last-reviewed`) keeps it |
   | Role profiles | `--profiles` | Comma-separated, from `${CLAUDE_PLUGIN_ROOT}/profiles/` (`node "${CLAUDE_PLUGIN_ROOT}/scripts/profiles.mjs" list`). Default `backend`. Pick from who will read the docs, as the user says it: backend developers, designers, and so on. A profile with settings is written as an entry to fill: for `design`, set `pages` (default `design/**`), `requirements` (required) and `prototype` with paths from the repo root; doc-check reports `config-profile` until `requirements` is set |

3. Run the scaffold from the repo root:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/init.mjs" --source docs --title "Orders" \
     --repo-url https://github.com/org/repo/blob/main --exclude "internal/**"
   ```

   It writes `astra-docs.config.json`, copies the site into the site directory and runs `npm install`. An existing config and existing site files are kept. With `--update` the site files are replaced by the plugin's current version; `redirects.json` and `static/` are always kept.

4. Give the site a home page for a human reader: one paragraph on what the system is and a "Read by role" section (`## Read by role {#read-by-role}`) holding a reading path per role (see `${CLAUDE_PLUGIN_ROOT}/profiles/common.md`; the roles come from the reading paths of the active profiles). If no page in the docs folder has `slug: /`, give it to the existing index page and add the section there, or create `index.md` when there is none. If the existing index is written for another purpose (a folder map for agents, a changelog), leave it as it is and create a new home page with `slug: /` instead. doc-check warns about a home page without the section (`home-roles`). The sidebar shows folder names as they are on disk; give a folder a readable label and a position with a `_category_.json` file inside it: `{ "label": "Reference", "position": 3 }`.

   If the documentation set has a version people refer to (a PM approving "version 4"), set `docsVersion` in the config, and `docsStatus` (for example `draft`) when useful. The site then shows it in the navbar, the footer and the llms files. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/version.mjs" stamp` once it is set. Do not copy a version string from an old source page; ask the user which version the set is at.

   When the project has more than the docs site (a clickable wireframe, a screen catalog, a UX explainer, design tokens, a design system), offer the Astra Project Portal: declare the parts and their status in `portal` in the config (README, "Astra Project Portal"). Ask the user which parts exist, where each is served, and which phase the project is in. When the project has more than one system (an app and a backend dashboard, a web app), put the parts in `sections`: a General section for what all share (the docs site, the PRD), and one section with `"system": true` per system, whose parts each give a `kind` (`docs`, `wireframe`, `catalog`, `explainer`, `tokens`, `design-system`); Portal Home shows the kinds a system lacks as "Not yet". For a system that is still being set up and would show mostly empty cards, `"placeholders": false` hides the "Not yet" cards and keeps the order. Ask for the project's colour: `portal.accent` (`"#e64a2e"`) colours the section titles and the card border on hover; doc-check warns when it has less than 3:1 contrast on the page. Ask for each part outside the docs site whether it has a version to show (`"version": "1.2"`); cards that link into the docs site show `docsVersion` on their own. List the parts not reached yet as `not-yet`: they keep a card on Portal Home. A part (or `home`) given as one path is the English address; Vietnamese pages add the `vi/` prefix themselves when the path is a page of the docs site (no file extension), so give `{ "en": ..., "vi": ... }` only when a part's Vietnamese address differs in another way. Tell the user that each build writes Portal Home to `<siteDir>/portal/` and that their staging has to copy it to where the portal is served.

5. Run the check and deal with what it finds in the pages that were already there:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/check.mjs" --no-review
   ```

   `--no-review` keeps this first run from sending pages to the reviewer; the review belongs to doc-check, after the user has been told it uses their Claude account (or their ChatGPT quota, with Codex). Fix the mechanical problems yourself: missing frontmatter keys, bare `<tags>` (wrap them in a code span), duplicate headings (pin `{#id}`). List the rest for the user: dead links, links into excluded parts. For a link into an excluded part that should stay, add its path prefix to `allowExcludedLinkPrefixes` in the config.

6. Start the dev server and confirm the routing. With portless installed, run `portless` in the site directory, then compare the port in `portless list` with the port Docusaurus prints. They must be equal; a mismatch shows up only as a 502. Without portless, run `npm run dev` there.

7. Tell the user what to add to the repo's `CLAUDE.md`, and add it only if they agree: the docs folder, the check command, and who approves pages.

## Done when

`check.mjs --no-review` reports no problem other than `review-required`, or every remaining problem is listed in your reply with its file and line. Report the site directory, the dev URL, and the settings you chose that the user did not give you.

## Two languages

The site always has English (at `/`) and Vietnamese (at `/vi/`). English pages are the docs folder; Vietnamese pages go in `<siteDir>/i18n/vi/docusaurus-plugin-content-docs/current/`, one file per English file at the same relative path. If the existing pages are Vietnamese, set `--i18n-source vi` and move them there, so the docs folder is free for the English translation; ask the user before moving files.

On a repo that has pages in one language only, init sets `i18n.missing` to `warn`: an older page without a translation is listed as a warning and does not fail the check, while a page that is new or edited from now on must have one, and every other rule still applies to pages that are translated. A repo set up from scratch, or one that already has both languages, gets `error`. Report the number of untranslated pages (the check's last line gives `translations: N/M pages`) and stop there. Translating the set is a separate job the user has to ask for (the doc-write skill). Tell the user to set `i18n.missing` to `error` once it is done.

When the existing pages are Vietnamese (`--i18n-source vi`), say this plainly before going on: the site builds only pages that have an English file, so until a page is translated it is missing from both languages and links to it fail the check. `warn` does not change that. The site is usable once the pages people link to have English files.

## The review is on by default

After init, doc-check has a separate Claude session (`claude -p` with read-only tools, model `review.claudeModel`, default `sonnet`) review changed pages, on the Claude account of whoever runs the check. Codex is used only when the repo turns it on with `"review": { "codex": "optional" }`. Tell the user this when you report, with the way to turn the review off for the repo: set `"review": { "claude": "off" }` in `astra-docs.config.json`.

## Optional: drift checks

Drift checks compare the docs with the code and are off after init. To turn them on, use the doc-drift skill.
