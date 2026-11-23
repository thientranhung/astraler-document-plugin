# Changelog

## Later

- Per-language source folders (`i18n.dirs`), so a Vietnamese original does not live inside the site folder. Deferred: it changes how the site is built, and no project is blocked by it.
- Design rules that depend on the prototype's format: copy on a page matches the prototype word for word, and "Try it" links open the right state. To be built as extractors, like drift, once a real prototype shows the format.
- Profile `ua`. UA has no company standard yet: lean on a third-party skill or ask the user.
- Drift extractors for mobile code (Swift, Kotlin): screens, flag keys and analytics event names against the mobile-dev reference pages.
- The knowledge base has no standard yet for UI/UX docs for designers, a dev-spec template (2.2) or UA (3.1). Revisit the profiles when one appears.
- Confluence channel: follow the company rules for documents in the project space (the folder tree of the mobile project document structure, plain English, the PM approves before a page is filed, old versions move to Archive).
- Confluence channel, two-way. Confluence has no Mermaid and no MDX, so its pages are written for Confluence, not mirrored: a diagram or interactive part becomes a short summary plus a link to the same section on the online astra-docs site (or an image when there is no site). Edits made on Confluence come back as a change to review. When both sides changed a page, neither wins on its own: the user decides.
- Portal: a check that the design system uses only declared design tokens, once a project has tokens (no format chosen yet).
- Term map: show a term's definition when the reader hovers over its link, and link terms on the site without writing the link in the Markdown. Not built: links written in the Markdown reach every channel, and no reader has asked for hover yet.
- Term map: read a glossary kept as a table (`| Term | Meaning |`) as terms. Needs a row id per term that the Vietnamese row shares, which touches the site's row ids and the translation checks; the glossary shape with one heading per term works today.
- Term map: one line per page in doc-check output instead of one per term, when a large set has thousands of `term-unlinked` warnings.
- Portal: groups inside a system (Wireframe, Prototype, For developers, each with the same card positions), and the kinds a prototype brings (clickable prototype, screens and states, prototype explainer). Asked for by one project; waiting for a second one to settle the shape.
- Prototype Explainer template: the designer's prototype live in the middle of the UX Explainer layout, a selector to screen map in the docs repo, and a check that runs the page's own screen detection and exits 1 when it drifts. One project has a working version to draw from.
- A Codex review of translations is not built. Use `doc-reader-test --locale vi` first to judge translation quality.

## 0.20.0 (2026-11-23)

- With `portal.home` set, the site name in the docs navbar has a small home icon before it and the tooltip "Portal Home" ("Trang dự án" in Vietnamese), so a reader sees that it leads back to Portal Home. The icon takes the navbar's text colour, so it follows light and dark mode, and is hidden from screen readers, which read the link's name. A site without a portal is unchanged. The icon comes from the site's `src/theme/Logo`, so an existing site needs `doc-init --update`; a project that added the icon in its staging can drop that patch.

## 0.19.0 (2026-11-22)

- `portal.accent` gives Portal Home the project's colour: `"accent": "#e64a2e"` colours the section titles, the card border on hover and the keyboard focus ring, so a section title no longer looks like a card title. Without it the page stays as it was. doc-check fails on a value that is not a hex colour (`#rgb` or `#rrggbb`) and warns (`portal-accent-contrast`) when the colour has less than 3:1 contrast on the page background. The renderer lives in the site, so an existing site needs `doc-init --update`; a project that patched the colour into its staging can drop the patch afterwards.
- A system section can hide its "Not yet" cards: `"placeholders": false` shows only the parts the section declares, still in the order of the kinds and still one per kind. Until now the only way was to drop `"system": true`, which also dropped that check. A system with no parts and placeholders off is left out of Portal Home. doc-check fails when `system` or `placeholders` is not true or false, or when `placeholders` is set on a section that is not a system.
- `doc-writer`: a decision the owner left to the agent is written as a proposal, on the page, on the open-points page and in the changelog entry; moving a requirements document to a ready status is left to its owner. It does not revert, restore or delete changes it did not make, since another agent or the user may be working in the same tree.

## 0.18.0 (2026-11-21)

- The review is now done by Claude, and Codex only when a repo turns it on. `review.mjs` starts a separate Claude session for each call: `claude -p` in the repo with only the Read, Glob and Grep tools, no user or repo settings, hooks, MCP servers or skills, and no saved session. It gets the same page list and rules Codex got and nothing from the session that wrote the pages. The answer is checked against the same schema, and the gate, rounds, parts, retries and lock are unchanged.
- Why Sonnet: on a fixture of three pages with seven planted mistakes, Sonnet, Opus, Fable and Codex each found all seven; Sonnet cost about $0.10 a run, Opus $0.23, Fable $0.55, and Codex read about twice the tokens. The stronger reviewers also found more of the fixture's other, unplanted mistakes, so a repo that wants a deeper pass can set `claudeModel` or turn Codex on.
- New keys in `review`: `claude` (`optional` by default, `required` or `off`), `claudeModel` (`sonnet` by default; `opus`, `fable`, `haiku` or a `claude-*` id) and `claudeEffort` (`low` to `max`, passed as `--effort`). A Codex model name in `claudeModel` or an unknown effort is refused.
- `review.codex` now defaults to `off`. A repo that sets it to `optional` or `required` keeps the Codex review as before, with `model` and `effort`. A repo with `codex: "off"` now gets the Claude review on doc-check; set `"claude": "off"` as well to have no review.
- Claude findings have `CL-` ids. The review record is titled by reviewer and lists each call with the reviewer, the model that ran, tokens (cached input included) and, for Claude, the cost in USD. `--no-review-call` is a new name for `--no-codex`; both apply to either reviewer.
- Fewer tokens per review. A page that a closed review saw in an earlier form goes with its diff since `review.base` (`review.scope: "changes"`, the default), and the reviewer checks the changed lines, and unchanged ones only where a change makes them false. A new page, or one whose diff is half the page or more, goes in full; `"pages"` sends every page in full as before. Measured on code review elsewhere: most of the cost of a call is context the reviewer reads, not what it writes.
- Severity is defined by what the reader is told: a behaviour, check, permission, log, retry, limit, default or number that a page states and the code does not have, or has differently, is a blocker. Measured on pages that promise behaviour the code lacks, the reviewer found every mistake either way, but without this rule it filed some of them as major, and the gate, which stops only on blockers, let the pages through.
- A stricter finding bar in the prompt: what a reader would act on wrongly, one proved finding over several suspected ones, a second pass over numbers, names, defaults and conditions before stopping with few findings. Each finding carries a `confidence`, and each call records what the reviewer `checked` and found right.
- A review passed by Claude alone says "Claude only, no cross-vendor pass" in its result. Measured on code review, Claude and Codex catch different mistakes, so a Claude pass is not reported as if two vendors had looked.
- doc-writer and the skills say plainly that a review the writer does itself, or gives to a subagent, does not count: only reviews that `review.mjs` ran pass the gate.

## 0.17.0 (2026-11-20)

- A version on each Portal Home card. A part's `version` (`"1.2"`, shown as `v1.2`) is for parts outside the docs site, such as a wireframe or a design system. A part with no `version` that links into the docs site (the docs home, or a part of kind `docs`) shows `docsVersion`. "Not yet" cards show none. doc-check fails on an empty `version` or one that is not text. Run `doc-init --update` (the site keeps its own copy of the Portal Home code), then build; until then doc-check reports `portal-home-stale`.

## 0.16.0 (2026-11-19)

- Portal Home in sections (`portal.sections`). A project with an app and a backend dashboard has a General section (the docs site, the PRD) and one section per system. Every system has the same six kinds of document: Docs, Clickable Wireframe, Screen & State Catalog, UX Explainer, Design Tokens, Design System. A section marked `"system": true` shows all six in that order, and a kind with no part is a "Not yet" card. Parts name their `section` and, in a system, their `kind`; a part's title defaults to its kind's name in each language. The Project menu in the docs navbar is grouped by section. doc-check reports per system how many kinds it has (`systems: mobile 3/6, backend 1/6`) and fails on a part with no section, an unknown section or kind, or a kind twice in one system. Without `sections` Portal Home is one grid, as before. Run `doc-init --update` for the menu style.

## 0.15.0 (2026-11-17)

- `review.effort`: the Codex reasoning effort for the review (`minimal`, `low`, `medium`, `high`, `xhigh`), passed to `codex exec` as `-c model_reasoning_effort=...`. Before, only `~/.codex/config.toml` decided it, a file every project on the machine shares, so changing it changed every project's reviews. Empty keeps that behaviour. An unknown value fails with a clear message. The run log ("Calling Codex ... (model ..., effort ...)") and the Codex calls table of each review record name the model and effort.

## 0.14.4 (2026-11-17)

- Fixed: a pinned heading id with letters outside ASCII (`{#worker-lớp-b}`) was not read as a pin, so the translation check made an id from the pin's text and reported `translation-anchor` on a correct Vietnamese heading. A pin now takes any characters up to the closing brace, as Docusaurus does, in the translation check, lint, the design and profile checks, and the Markdown export.

## 0.14.3 (2026-11-17)

- A review round over many pages could fail after most of the work, when one long Codex call ended with an upstream error (`upstream_recovery_failed`), and the next run failed the same way. A round now goes to Codex in parts of `review.pagesPerCall` pages (default 8; `0` sends all pages in one call), and a part that fails is tried once more. A part that fails twice still stops the round. Contradictions between pages are only seen within one part.

## 0.14.2 (2026-11-17)

- `review.timeoutMinutes` set to `0` or `null` means no time limit for a Codex call. Before, `null` crashed review.mjs, and `0` let a second run take over the lock of a review still running after five minutes. With no limit, a lock is held as long as its process is alive. A value that is not a number fails with a clear message.

## 0.14.1 (2026-11-16)

- Fixed: two `review.mjs` runs at once in one repo (several writer agents, or two sessions) took the same review id and wrote the same Codex output file, so one set of findings was lost and its pages stayed unreviewed. A run that writes review state now holds `<siteDir>/reviews/.lock`; a second run stops at once (exit 2) and names the run that holds it. A lock left by a process that is gone is taken over. Run `doc-init --update` to add the lock file to the site's `.gitignore`.
- doc-write and doc-writer: when several writers work at once, each checks with `--no-codex`, and the session that handed out the work runs one review for all their pages and closes it.

## 0.14.0 (2026-11-16)

From the first use of the term map on a large set.

- `terms.ignore`: per term, phrases in which the word has another sense (`{ "release": ["first release"] }`). A use inside one does not count as a use of the term. A key that is no term, or a phrase that does not contain its term, fails the check (`term-target`).
- New warning `term-table`: a glossary page in `terms.from` with a table of terms directly under a heading. The rows are not read as terms, and the heading is no longer taken for one.
- A trailing parenthesis in a glossary heading (`### Payout run (batch)`) is not part of the term, so prose that says "payout run" matches.
- `term-unlinked` comes once per page and definition, also when the definition has two names (a heading and a `map` alias).
- A term linked by site URL (`/concepts/glossary/#tab`) still counts as unlinked, since that link leads a Vietnamese reader to the English page; the warning now says so and names the file path to link. doc-writer states the rule.

## 0.13.1 (2026-11-16)

- Fixed: the "Xem bản tiếng Anh" link on an untranslated Vietnamese page was built from the file name, so a page named with a date (`2026-07-03-incident.md`) or another number got a broken link. The note now comes from a theme component (`src/theme/DocItem/Content`) that takes the link from the page's own URL. The site's remark plugin for the note is gone. Run `doc-init --update`.
- Fixed: page URLs computed by the plugin (links from untranslated pages to translated ones, `url` in `requirements.json`) follow the docs plugin's rules: a date or version at the start of a file name stays, `id` and a relative `slug` in the frontmatter count, and a file named like its folder is the folder's page.
- New lint rule `admonition-title`: an admonition written `:::note Title` (Docusaurus 2 syntax) fails the check, since Docusaurus 3 prints that line as text and the build passes. doc-writer now states the v3 form, `:::note[Title]` with the body below.
- Fixed: the translation check gave a heading that holds a link the wrong id, counting the link text and its URL. The link now counts once, by its text, as on the site.

## 0.13.0 (2026-11-16)

From the first weeks on a backend and dashboard project.

- Term map (`terms` in the config): glossary pages whose headings carry pinned ids, table rows with row ids, and a `map` of more terms and codes. doc-check fails when a map target does not exist in a language (`term-target`) and warns about a page that uses a term with no link to its definition (`term-unlinked`). Links stay in the Markdown, so they also reach `llms-full.txt`, the exported pages and the Codex review.
- doc-writer has a formatting convention: UI labels in bold, glossary terms in italic and linked on first use, actors named one way, code and field names in code spans, warnings and preconditions in admonitions. Bold stays out of everything else.
- Translation coverage: while pages lack a translation, doc-check prints the count per sidebar group and the reading-path pages (linked from the "Read by role" section of the home page) not translated yet. New `i18n.mjs coverage [--pages <globs>] [--json]` lists the pages that need a translation, missing or stale.
- doc-write can translate a batch: a folder or glob, one doc-writer hand-off per page, stamped. It asks before more than five pages.
- The note on an untranslated Vietnamese page links to the same page on the English site. doc-check does not count that link as a translation slip. Run `doc-init --update` to get it in the site.
- Fixed: a heading whose code span holds an underscore (`` `review_run` ``) got an id without the underscore in the translation check, while Docusaurus keeps it, so a correct Vietnamese pin was reported as `translation-anchor`. Underscores now go only when they mark emphasis.
- Fixed: with a portal `href` or `home` given as one path, the Vietnamese pages and the Vietnamese Portal Home linked to the English pages, so a reader who chose Vietnamese landed in English. One path is now the English address: a page path of the docs site (under `baseUrl`, no file extension) gets the site's `vi/` prefix in Vietnamese, and a one-path `home` such as `/portal/` leads to `/portal/vi/` (the navbar Project menu and the site name). Full URLs, paths outside the docs site and files such as `/catalog.html` are used as written. Configs that give `{ "en": ..., "vi": ... }` are unchanged. Run `doc-init --update` to get the fix in the site.

## 0.12.1 (2026-11-16)

From the first deferrals on a real project.

- A point deferred to a ticket (or escalated) that Codex raises again in a later round, under a new id, now keeps that answer by itself. It counts once in the result line, and the report says which answer it kept. Before, each deferral had to be repeated and listed again every round. Codex is still not told about the deferrals, so its look stays unbiased.
- `fixed` was refused when the quote was a label that stays on the page, such as a table row's first cell whose row was corrected. A finding now records the line its quote stood in, and `fixed` is accepted once that line has changed.

## 0.12.0 (2026-11-16)

- New response `review.mjs respond <id> deferred --ticket <key> --by "<who decided>" --reason "..."`: the owner of the docs puts a blocker's fix off to a ticket. It is allowed in any round, needs the ticket, the person and the finding id on a published page (the open-points page), and the review then passes as "passed with N blocker(s) deferred to tickets (IN-417, ...)". The report records the ticket and who decided. Before, a review with blockers the owner had sent to tickets could neither close nor advance, and it blocked every new review.

## 0.11.1 (2026-11-16)

- Fixed: on a site still being translated, an untranslated page (built under /vi/ from the English file) that linked to a page that does have a Vietnamese file got an unresolved-link warning and a dead link (`/vi/.../page.md/`), because Docusaurus registers that page under its translated file. The link now goes to the page's URL. The reverse case, a translated page linking to an untranslated one, already worked. Run `doc-init --update` to get the fix.
- `translation-category` no longer warns about a label that has its own entry in `current.json`, even when the Vietnamese word is the same as the English one (Dashboard, API). Only labels with no entry are listed.

## 0.11.0 (2026-11-16)

From QA on a live site that is still being translated.

- A Vietnamese page that has no translation yet, and so shows the English original, carries a short note at the top saying so. `i18n.fallbackBanner: false` turns it off.
- New warning `translation-category`: sidebar category labels that read the same in Vietnamese as in English, read from the built home pages. doc-write now says to add the Vietnamese labels to `current.json` by hand, and not to run `write-translations` for the theme. That command's `navbar.json` and `footer.json` would freeze the labels the site builds from the config.
- Portal Home has a small header: a link to the docs home and a link to the other language. When `portal.home` is one path for both languages, the language link points to the file beside it (`vi/` and `../`). Before, it was missing.
- A page with no Vietnamese file cannot have a Vietnamese sidebar label; create its translation to give it one. No change.

## 0.10.1 (2026-11-16)

Fixes from a large backend repo on 0.10.0.

- Translation problems (`translation-missing`, `translation-stale` and the rest of `translation-*`) no longer hold back the Codex review in doc-check. The originals are reviewed first; translating after the review means translating once. The check still fails until the translations are done.
- `review.mjs run --pages` accepts a quoted or comma-separated list as well as separate arguments. When it refuses pages, it names each one with the reason (no such file, excluded from the site, not a Markdown page) instead of one joined list.
- `stale-vs-decision` is quieter: the index of a decision folder (`README.md`, `index.md`) is not a decision, and a decision is dated only by its `date` frontmatter or a `Date:` line. Its `updated` date says when the record was edited, so amending an ADR no longer flags every page that links to it.

## 0.10.0 (2026-11-16)

For backend and dashboard projects, from reader tests on a real one.

- New warning `stale-vs-decision`: a page links to a decision record (an ADR) dated after the page was last reviewed, so the decision may have changed what the page says. Config `freshness` (on by default): the globs of decision pages, the review-date keys (`last-reviewed`, then `updated`), or `enabled: false`. Pages whose status is superseded, deprecated or archived are skipped.
- New rule `runbook-sections`: a page with `type: runbook` must have the symptom, check, fix and escalate sections.
- Portal: when `portal.home` is set, the site name in the docs navbar leads back to Portal Home in the reader's language (a PM could not find the way back through the Project menu), and a "Docs" item ("Tài liệu") keeps the docs home one click away. This comes from a small override, `src/theme/Logo`, in the site template; run `doc-init --update` to get it.
- Portal: each entry of `requirements.json` now has `url`, the docs page and row that define it in that language (`/docs/vi/mobile-app/feed/#REQ-1`), and `page`, the source file. An explainer can link a requirement to its definition.
- Backend profile: a "Dashboard screen" page shape for services with an admin or dashboard UI. One page per screen holds the UI route, who can open it, a table from each field on screen to its API field, endpoint, DTO and column, the actions and the states. The Jobs table gains "How to tell it ran", and the readers include an operator who checks that a job ran.

## 0.9.1 (2026-11-16)

Fixes from the first portal trial on a real project.

- The docs part stayed on the Vietnamese Project menu when its `href` was one path for both languages. It is now left off in both.
- The phase ids `prd`, `wireframe`, `ui-design` and `dev-handoff` show as labels in each language on Portal Home ("UI design", "Thiết kế UI"). Any other value shows as written.
- The README says that a plain `href` serves both languages and that `{ "en": ..., "vi": ... }` gives a page per language.

## 0.9.0 (2026-11-16)

Astra Project Portal: one entry point per project, for every role. The plugin frames, links and checks the parts; it does not draw wireframes or UI.

- New config block `portal`: Portal Home's title, where it is served per language, the project's phase, and the parts (docs site, clickable wireframe, screen catalog, UX explainer, design tokens, design system, or any other), each with a title, an `href`, a status (`ready`, `draft`, `not-yet`) and optionally a phase, a summary, an image and a source file. It is a config block, not a role profile: a profile describes readers and their pages, and the portal spans every role.
- The docs navbar gets a Project menu with Portal Home and every part that has a page, in both languages. Parts not reached yet stay off the menu. A project could not add these links before, because `doc-init --update` replaces `docusaurus.config.js`.
- Each build writes Portal Home to `<siteDir>/portal/index.html` and `portal/vi/index.html`, beside the build: one card per part, "Not yet" cards included, with the phase and `docsVersion`. The project's staging copies them to where the portal is served.
- `portal.requirementPages` (globs in the docs folder): each build writes `requirements.json` per language from the table rows that start with a requirement id, with the requirement and its acceptance criteria. The build fails when the languages define different ids.
- A shared UI map format (`portal.uiMap`): screens with their requirement ids and their states (`object` and `label`), for the catalog and the UX explainer of any project.
- doc-check gets a `portal` section: `portal-config`, `portal-home-missing`, `portal-home-stale` (Portal Home or `requirements.json` older than the config and pages, caught without a build), `portal-requirements` (also an id defined twice), `portal-ui-requirement`, `portal-part-requirement`, `portal-ui-state`, and the warning `portal-ui-state-unconfirmed` for a label still to confirm. States are matched against the names tables of both languages, so a Vietnamese original with translated headers and objects works. Links to Portal Home and the parts are not reported as broken links of the docs site.
- The design profile's names table gains an Object column, since two objects can share a state name. The UI label column is what the portal check reads.

## 0.8.0 (2026-11-16)

The plugin is renamed `astra-document` (it was `astraler-document`). Commands are now `/astra-document:doc-init`, `/astra-document:doc-write` and so on, and the agents are `astra-document:doc-writer` and `astra-document:doc-reader`. Nothing else changes: the config file is still `astra-docs.config.json` and the site folder is still `astra-docs`.

To move an installed project to the new name: `/plugin uninstall astraler-document@astraler-plugins`, `/plugin marketplace update astraler-plugins`, `/plugin install astra-document@astraler-plugins` (with the same `--scope` as before), then `doc-init --update`.

- `version.mjs stamp --amend` re-stamps the version already stamped, for a set that has not been handed over yet: a review fix after the first stamp no longer forces a bump. It says how many pages changed, and the stamp file counts the amendments. A plain stamp still refuses changed pages under the same version and now points to `--amend`.
- doc-write says to stamp last, after doc-check is clean and the review is settled.

## 0.7.0 (2026-11-16)

A version for the documentation set, and a home page a human reader can start from.

- New config keys `docsVersion` and `docsStatus`: one version label for the whole set (not Docusaurus snapshot versioning). The site shows it in the navbar next to the title and in the footer, in both languages, and `llms.txt` and `llms-full.txt` carry it. The label is built from the config for each language, so a translation file cannot keep an old one.
- New script `scripts/version.mjs`. `stamp` records the version and a hash of every published page in `astra-docs.version.json`, beside the config. It needs no git. It refuses to stamp changed pages under the version already stamped, and, when `docsChangelog` is set, a version the changelog has no entry for.
- doc-check gets a `version` section when `docsVersion` is set: `version-not-shown` (error) when a built home page lacks the label, which also catches a site that has not run `doc-init --update`; warnings `version-not-bumped`, `version-unstamped` and `version-changelog`.
- doc-write says how to propose a bump (major: ids or slugs changed or removed; minor: new pages or requirements; patch: wording) as the plugin default. The repo's rules and a company standard win over it. The knowledge base has none yet.
- New warning `home-roles` in doc-check's lint section: the home page (`slug: /`, or a root `index.md` without a slug) has no "Read by role" section (`{#read-by-role}`). It is a warning, because a home page may instead link each role to a reading-paths page. doc-init no longer stops at adding `slug: /` to an existing index. When that index is written for another purpose, such as a folder map for agents, it creates a separate home page.

To get the label, run `doc-init --update` after updating the plugin, then set `docsVersion`.

## 0.6.2 (2026-11-16)

Fixes from the first Codex reviews on a real project.

- A finding can go to a person at once when it is a contradiction between two pages or sources (`cross-page-contradiction`), a major or minor finding, or part of a closed review, once its id is on a published page. Before, such a finding could be escalated only after Codex raised it again, and a closed review had no round left, so it could be neither fixed, rejected nor escalated.
- A review that passes with major or minor findings still unanswered says how many in its result line.
- An answer given after a review has closed says where it was recorded (the review's report) and that the closed result stays. Before, it only said "the review is already closed".
- The review report labels Codex's evidence "Evidence", since design and product pages are checked against documents, not code.
- doc-review: advice for old pages, which yield new findings on every reread: review each once, settle its blockers, answer its major findings, move on.

Fixes from a first run on a 217-page repo:

- `llms-full.txt` is counted by the page headers the exporter writes, so a page whose body has a line starting with `Source:` no longer adds a page. `llms.txt` escapes brackets in titles and the check reads them, so a title such as `Finding - [WITHDRAWN] ...` is counted.
- Folders with the same name under different parents (`services/a/tests`, `services/b/tests`) get a sidebar key from their path, so the Vietnamese build no longer fails on a duplicate translation key. Existing sites need `doc-init --update`.
- A failed build shows its cause: stack frames are dropped from the message, so the `[cause]` line is in view.
- New lint rule `link-folder`: a relative link to a docs folder that has no index page. Before, only the build caught it.
- doc-init counts the frontmatter keys the pages already use and says so when the defaults (`status`, `updated`, `owner`) are rare; new flag `--frontmatter-required`. It always prints why `citations` is what it is, and also reads the rule from project agents in `.claude/agents/`.

## 0.6.1 (2026-11-15)

- doc-check gives each role profile that has rules (design, mobile-dev, product) a section of its own, with what it covered: `== product: ok (12 page(s), 140 requirement(s) defined)`. Before, those rules were folded into lint, and a clean run did not show that they ran.
- `init --update` lists the files it replaced and kept, without repeating the notes of a first init.

## 0.6.0 (2026-11-15)

- Profile `product`: requirement docs for the PM, developers, designers and QA, often before code exists (requirements by area, non-functional requirements, non-goals, planned data model and architecture, decisions). It follows the company PRD standard (`REQ-` ids, Technical Scope, Non-goals, Decision log). The review checks its pages against the requirement documents and the decision log, not against code. New rules in doc-check: `product-requirement-unknown`, and `product-requirement-duplicate` for a requirement defined on two pages. `requirements` is required; `decisions` is optional.

## 0.5.1 (2026-11-15)

Fixes from the first run on a real project.

- `init.mjs --help` (or `-h`) prints the usage and writes nothing. An unknown flag, or a flag without its value, exits 2 and writes nothing. Before, `--help` wrote a config file into the current directory.
- Open-point markers may carry a note: *(to confirm: proposal 200 MB)*, *(cần chốt; đề xuất 200 MB)*, *(cần chốt số)*. `translation-markers` counts a marker by its opening words followed by `)`, `;`, `:`, `,` or a space. Before, only the bare marker counted.
- Rows of a table whose first header cell is `#` get ids from the nearest heading: `#<heading id>-<n>`, the same in both languages, so links to one open point work. New config key `numberedRowIds` (`heading` regex, `format` with `{base}` and `{n}`) for another id format. Existing sites need `doc-init --update` to get the new row ids.

## 0.5.0 (2026-11-15)

- Profile `mobile-dev`: docs for app developers and QA (build and run, architecture, screens, backend calls, feature flags and remote config, analytics events, one dev spec per feature and platform, release), checked against the code and the PRD. It follows what the company standard fixes: dev specs per platform, citing the PRD's `REQ-` ids. New rules in doc-check: `mobile-dev-requirement-unknown`, `mobile-spec-platform`, `mobile-spec-requirement`, `mobile-spec-duplicate`. Its settings are optional.
- A profile's review sources may combine the code and named documents (`"review": ["code", "requirements"]` in `profile.json`).

## 0.4.1 (2026-11-15)

Design profile aligned with the company PRD standard, read from `astraler-knowledge` (PRD Guideline and Template v1.0).

- Requirement ids default to `REQ-1`, `REQ-2` (`requirementPattern` default `\bREQ-\d+\b`), as the company PRD numbers them. A team that uses another numbering sets `requirementPattern`.
- `prototype` may list URLs, such as the Figma file the PRD's Experience section links to.
- `requirements` must be files in the repo: a URL is a `config-profile` problem that says to export the PRD into the repo, since the check cannot read it.
- doc-write opens a knowledge section only by an id a search returned, and reads a whole standard with `get_document`; a guessed id finds nothing.
- The design profile names what the company standard fixes: `REQ-` ids from the PRD's Scope, Figma links from its Experience section.

## 0.4.0 (2026-11-15)

- Role profiles. What to write now comes from a profile in `profiles/<name>/` (page set, writing order, reading paths, sources of truth, test readers, what the review checks against, page shapes). New config key `profiles`, default `["backend"]`, so existing repos behave as before. doc-init takes `--profiles`; doc-check reports `config-profile` for a name that does not exist. `scripts/profiles.mjs` lists, validates and resolves profiles.
- Profile `design`: pages that explain UI and UX to designers (how to read the design docs with what may change, names, app structure, screens, flows, catalog, screen map), checked against the requirement documents and the prototype. New rules in doc-check: `design-requirement-unknown`, `design-screen-requirement`, `design-screen-duplicate`, `design-image-undated`, `design-set-section`. A design entry without `requirements` is a `config-profile` problem.
- An entry of `profiles` may be an object with `pages` and the profile's settings; each page belongs to one profile. The Codex review prompt names each page's sources of truth, so a design page is no longer checked against code.
- The review prompt gives each page's sources on a line of its own under the path. A finding whose `page` still carries that line is matched to its page, so it cannot slip past the gate.
- doc-init writes a profile that has settings as an entry to fill (for design: `pages`, `requirements`, `prototype`) and says which setting is still empty.
- Design pages link to the running prototype by full URL. A link to the prototype's file in the repo becomes a repository link and opens the source.
- The page shapes moved from `skills/doc-write/page-templates.md` to `profiles/backend/page-templates.md`, and the shared ones to `profiles/common.md`.
- doc-write asks the `astraler-knowledge` MCP server for the company standard when its tools are available and follows it over the profile; without the server it uses the profile and says so.
- The plugin moved to `plugins/astraler-document/` in its repo, so installing it no longer copies tests and dev-session files. It is listed in the `astraler-plugins` marketplace.
- The company standard comes from the `astraler-knowledge` MCP server, which the `astraler-knowledge` plugin provides; this plugin declares no server of its own, so users who install both sign in once. Optional: without it the built-in profiles apply.

## 0.3.5 (2026-11-14)

- Open points are marked *(to confirm)* in English pages and *(cần chốt)* in Vietnamese pages. New rule `translation-markers`: the two pages must carry the same number of markers.
- doc-init sets `citations: module` when the repo's `CLAUDE.md` or `AGENTS.md` forbids file paths or line numbers in docs, and prints the rule it found. New flag `--citations`.
- `doc-write` and `doc-review`: the main session runs the check itself after the last edit and reports the real last line; a subagent's report of a clean check does not count.

## 0.3.4 (2026-11-14)

Fixes from running the skills in real sessions on a copy of the test fixture.

- `doc-write` now names the `astraler-document:doc-writer` agent and its `subagent_type`, for a single page too. Before, a session wrote the page itself and skipped the agent's rules.
- The last line of `doc-check` counts problems by rule (`2 problem(s): translation-stale x1, broken-link x1`). Before, a session that cut the output short reported the wrong reason for a red check.
- New flag `--no-codex` for `check.mjs` and `review.mjs auto`: the review step runs without ever calling Codex, passes when every changed page was already reviewed in its current form, and reports `review-pending` otherwise. Before, a session that was told not to call Codex could not finish a check under `review.codex: required`.
- The `doc-writer` agent links a new page from the reading path on the home page.
- `doc-review`: fixing a finding includes updating and stamping the translation; `review.mjs respond` prints the next step and whether it costs a Codex call; the skill points to `review.mjs gate` for closing a review without one. Before, a session left the review open and the translation stale.

## 0.3.3 (2026-11-14)

- New config key `i18n.base`: the git ref that decides which pages are new or changed for the translation rule. doc-init sets it to the repo's main branch (origin's default branch, else `main` or `master`, else `HEAD`) and prints it, so a new page without a translation stays an error after it is committed on a working branch. A ref that does not exist falls back to `HEAD` with a warning.
- `review.base` is unchanged (`HEAD`): the Codex review still sees only pages changed since the last commit.

## 0.3.2 (2026-11-14)

- With `i18n.missing: warn`, a page that is new or changed against `review.base` in git (untracked files included) must have a translation: `translation-missing` is an error for it. Only older, untouched pages are warnings. Outside git all missing translations are warnings and the check says so.
- With Vietnamese as the original, the warning for a page that has no English file lists the links that point at it, since that page is not published in either language.

## 0.3.1 (2026-11-14)

- New config key `i18n.missing` (`error` or `warn`, default `error`). With `warn`, a page without a translation is a warning: doc-check can be clean, the Codex review still runs, and the last line ends with `translations: N/M pages`. All other bilingual rules stay errors for translated pages. doc-init sets `warn` for a repo that has pages in one language only.
- A translated page that links to a page with no translation yet now links to that page's URL in the same language, where the original's text is served, so the build no longer warns about it.
- `source_sha256` now covers the original's body plus `title`, `sidebar_label` and `description`. Existing translations need `i18n.mjs stamp` once after upgrading.
- A translated page can use the images and attached files of its original through the same relative path; before, a relative image in a translated page failed the build.
- `tests/restamp-fixtures.sh` rewrites the hashes in the Vietnamese fixture pages.

## 0.3.0 (2026-11-14)

Breaking for sites set up with an earlier version: run doc-init with `--update` after upgrading.

- The site is always bilingual: English at `/`, Vietnamese at `/vi/`, with a language switch. Vietnamese pages live in `<siteDir>/i18n/vi/docusaurus-plugin-content-docs/current/`. New config key `i18n.source` (`en` or `vi`, default `en`) names the original language. The `locale` key is no longer used.
- New script `scripts/i18n.mjs` and a bilingual step in doc-check: `translation-missing`, `translation-orphan`, `translation-headings`, `translation-anchor`, `translation-stale` (`source_sha256` in the translation's frontmatter), `translation-codes`, `translation-link`. `i18n.mjs stamp` records that a translation is current.
- Links in a translated page resolve as if the page sat in the docs folder, so a translation keeps its original's relative links.
- Copy page labels, the Markdown copies (`/md/` and `/vi/md/`) and the search index follow the language of the page.
- `llms.txt` and `llms-full.txt` are built for each language, linked from the footer and the Copy page menu, and checked by doc-check (rule `llms`).
- The Codex review covers pages in the original language only.
- Default site directory is `astra-docs/` (was `docs-site/`) and the config file is `astra-docs.config.json`. `docs-site.config.json` is still read, and init suggests renaming it. A repo whose config names another `siteDir` is unaffected.
- No LICENSE file, on purpose: internal use.

## 0.2.1 (2026-11-14)

- `review.maxRounds` now defaults to 3 (was 2): a review may call Codex up to three times.
- README, `doc-init` and the output of `init.mjs` state that the Codex review is on by default, that it uses ChatGPT quota, and how to turn it off for one repo.
- README lists the limit of the gate: it guards the process and does not stop a writer that edits the review records.

## 0.2.0 (2026-11-14)

- New skill `doc-review` and script `scripts/review.mjs`: changed pages are reviewed against the code by the OpenAI Codex CLI, and each finding is settled as fixed, rejected with evidence, or escalated to the open-points page.
- `doc-check` runs the review as its last step when the mechanical checks are clean. New config key `review` (`codex`: `required`, `optional`, `off`; default `optional`) and new flag `--no-review`. The last line of `doc-check` now says what happened to the review.
- The `doc-writer` agent's definition of done includes settling review blockers.
- Site template: `reviews/.raw` is ignored by git.
- Tests: the review gate is covered in `tests/run.sh` with a fake `codex`; `tests/codex-live.sh` runs it against the real CLI.

## 0.1.0 (2026-11-14)

- First version: `doc-init`, `doc-write`, `doc-check`, `doc-drift`, `doc-reader-test`, agents `doc-writer` and `doc-reader`, Docusaurus site template, Go and SQL drift extractors.
