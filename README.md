# astra-document

A Claude Code plugin for documenting a project for the people who read it: backend developers, designers, and more roles to come. It writes Diátaxis pages from the project's sources of truth (the code for a backend, the requirement documents and prototype for design), builds a Docusaurus 3 site in place from the repository's docs folder, and checks its own work with a harness: build, links, anchors, drift between docs and code, and a review of changed pages by a separate reviewer (a Claude session the harness starts, or OpenAI Codex when a repo turns it on).

Profiles shipped: `backend`, `design`, `mobile-dev` and `product`. UA and a Confluence channel are planned; see the changelog.

## Install

From Astraler's marketplace (private repos: needs a GitHub account with access, `gh auth login`):

```
/plugin marketplace add thientranhung/astraler-plugins
/plugin install astra-document@astraler-plugins
```

To try a local checkout instead: `claude --plugin-dir plugins/astra-document`, or `/plugin marketplace add <path of this repository>` and `/plugin install astra-document@astra-document`.

The site needs Node 20 or newer. `portless` is optional and gives the dev server a named URL.

For Astraler's company documentation standards, also install `astraler-knowledge@astraler-plugins`. It brings the `astraler-knowledge` MCP server (`https://knowledge.astraler.com/mcp`, OAuth: authorize it once with `/mcp`). It is optional: when its tools are there, doc-write asks them for the standard of the role (`search_knowledge` with scope `company`) and follows it; without them the plugin's built-in page shapes apply.

## Layout

The plugin is the folder `plugins/astra-document/` (skills, agents, scripts, profiles, site template); that folder is what gets installed. Tests and fixtures stay in `tests/` at the repo root.

## The three main commands

| Command | What it does |
|---|---|
| `/astra-document:doc-init` | Reads the repo's rules, writes `astra-docs.config.json`, and scaffolds the site next to the existing docs folder. Pages stay where they are. |
| `/astra-document:doc-write <page or area>` | Takes stock of the code, plans the page set, and has the `doc-writer` agent write one page at a time from fixed page shapes. |
| `/astra-document:doc-check` | Lints the Markdown, builds the site, checks every link and anchor in the built HTML, runs drift checks when they are on, and ends with the review of changed pages by a separate reviewer. Exit code 0 means clean. |

Three more:

| Command | What it does |
|---|---|
| `/astra-document:doc-drift` | Compares routes, environment variables and tables in the code with what the docs list. Off until configured. |
| `/astra-document:doc-review` | Sends changed pages to a separate reviewer (a Claude session the script starts, or the Codex CLI when the repo turns it on), which checks them against the code without seeing the writer's notes. Each finding is then fixed, rejected with evidence, or escalated to a person. |
| `/astra-document:doc-reader-test` | Sends `doc-reader` agents through the docs, each as one role with one goal and no access to the code, and collects where they got stuck. |

The scripts also run without Claude, from anywhere inside the target repo (`<plugin>` is the installed plugin folder, `plugins/astra-document` in this repo):

```bash
node <plugin>/scripts/check.mjs     # the whole harness
node <plugin>/scripts/drift.mjs     # drift only
node <plugin>/scripts/review.mjs    # the review only
```

## What the site has

- Docusaurus 3 with its default theme, built from the docs folder in place, in English and Vietnamese
- `.md` files parsed as CommonMark, so `{...}` in prose does not break the build
- Offline search, client redirects for old slugs (`redirects.json`), Mermaid diagrams
- A Copy page button on every page, with View as Markdown and Download .md; the clean Markdown copies are served under `/md/`
- Row ids on code tables: a row whose first cell is `ERR-12` can be linked as `#ERR-12`
- Links that leave the docs folder rewritten to the repository URL
- `portless.json`, and a dev server that reads `PORT` and `HOST` from the environment

## Configuration

One file at the root of the target repo, `astra-docs.config.json`:

| Key | Default | Meaning |
|---|---|---|
| `source` | `docs` | Folder that holds the Markdown |
| `siteDir` | `astra-docs` | Where the Docusaurus site lives; must be outside `source` |
| `title`, `tagline` | repo name | Shown in the navbar and page titles |
| `i18n.source` | `en` | The language pages are written in first: `en` or `vi`. The other language is the translation |
| `i18n.base` | main branch | Git ref that decides which pages are new or changed for the translation rule. doc-init picks origin's default branch, else `main` or `master`, else `HEAD`. A ref that does not exist falls back to `HEAD` with a warning. Separate from `review.base`, which stays `HEAD` |
| `i18n.missing` | `error` | `error`: a page without a translation fails the check. `warn`, for a repo still being translated: only a new or changed page without a translation fails, older untouched ones are listed. doc-init sets `warn` when it finds one language only |
| `docsVersion`, `docsStatus` | empty | One version for the whole documentation set, for example `4.0.0` and `draft`. Shown in the navbar, the footer and `llms.txt`/`llms-full.txt`, in both languages. Empty: no label. This is not Docusaurus versioning; there is one current set. `scripts/version.mjs stamp` records the version and a hash of each page in `astra-docs.version.json`, and doc-check warns when pages changed since without a bump |
| `freshness` | on | Warn (`stale-vs-decision`) when a page links to a decision record dated after the page was last reviewed. `decisions`: globs of decision pages (default `adr` and `decisions` folders); `dateKeys`: the review-date keys, first found wins (default `last-reviewed`, `updated`); `enabled: false` turns it off. A decision's date is its `date` frontmatter, else a `Date: YYYY-MM-DD` line in its body; a decision with neither is not compared, and a folder's `README.md` or `index.md` is not a decision. Pages whose status is superseded, deprecated or archived are skipped |
| `portal` | `null` | Astra Project Portal: Portal Home and the project's parts, with a Project menu in the docs navbar. See the section below |
| `terms` | `null` | Term map: `from` (glossary pages: each heading with a pinned id defines a term, each table row with a row id a code), `map` (`{ "P7": "reference/rules.md#rule-p7" }`) and `ignore` (phrases in which a term's word has another sense, `{ "release": ["first release"] }`). doc-check fails on a map target that does not exist (`term-target`) and warns about a page that uses a term with no link to its definition (`term-unlinked`). See "Terms and codes" below |
| `docsChangelog` | empty | File, from the repo root, that must have an entry for each `docsVersion`; doc-check warns and `stamp` refuses when it does not. Empty: not checked |
| `url`, `baseUrl` | `http://localhost`, `/` | Where the site is served |
| `repoUrl` | empty | For example `https://github.com/org/repo/blob/main`. Links that leave `source` point here; when empty they become plain text |
| `exclude` | `[]` | Globs relative to `source` that are not published |
| `allowExcludedLinkPrefixes` | `[]` | Path prefixes under `source` whose excluded pages may still be linked; those links go to `repoUrl` |
| `frontmatter.required` | `status`, `updated`, `owner` | Keys every published page must have. doc-init takes `--frontmatter-required` and, when most pages lack the defaults, prints the keys they do use |
| `rowIdPattern` | codes like `ERR-12` | Regular expression for first cells that get a row id |
| `numberedRowIds` | `{ "heading": "^(.*)$", "format": "{base}-{n}" }` | Ids for the rows of a table whose first header cell is `#` (open points, decisions): row 17 under the heading `{#to-confirm}` is `#to-confirm-17`. `heading` is a regular expression on the heading's id whose first group is `{base}`; `false` turns it off |
| `citations` | `file-line` | How the writer cites code: `file-line` or `module`. doc-init sets `module` when the repo's `CLAUDE.md` or `AGENTS.md` forbids file paths or line numbers in docs, and prints the rule it found |
| `profiles` | `["backend"]` | Role profiles the docs are written for, from the plugin's `profiles/` folder. Each names the page set, reading paths, sources of truth and test readers for one kind of reader. doc-init takes `--profiles`; doc-check fails on a name that does not exist |
| `portlessName` | `<repo>-docs` | Dev URL is `https://<name>.localhost` |
| `drift` | off | `enabled`, `ignoreFile`, `checks`; see `skills/doc-drift/SKILL.md` |
| `review` | `claude: optional`, `claudeModel: sonnet`, `codex: off`, `maxRounds: 3` | Cross-check by a separate reviewer, on by default. Claude reviews unless `codex` is `optional` or `required`: `claude` is `required`, `optional` or `off` (with `codex` also `off`, no review), `claudeModel` (`sonnet`, `opus`, `fable`, `haiku` or a `claude-*` id), `claudeEffort` (`low` to `max`; empty: the model's default). For Codex: `model`, `effort` (Codex reasoning effort, e.g. `medium`; empty: the one in `~/.codex/config.toml`). Both: `scope` (`changes`, default: a page reviewed before goes with its diff since `base`; `pages`: every page in full), `maxRounds`, `base`, `timeoutMinutes` (`0` or `null`: no limit), `pagesPerCall` (default 8: a larger set goes to the reviewer in parts, each tried once more if it fails). See `skills/doc-review/SKILL.md` |
| `knowledge` | `null` | Reserved, unused. The company standard is read from the `astraler-knowledge` MCP server directly |

The target repo's `CLAUDE.md` and `AGENTS.md` are read first by every skill, and their rules win.

## Role profiles

What to write depends on who reads it. A profile, in `profiles/<name>/`, holds the page set, the writing order, the reading paths for the home page, the sources of truth, the readers for doc-reader-test, and what the review checks against, plus the shape of each page. The writer agent, the harness and the site are the same for every profile. Shipped: `backend`, `design`, `mobile-dev` and `product`.

A profile entry in the config is a name, or an object that says which pages belong to it and where its sources are:

```json
"profiles": ["backend", { "name": "design", "pages": ["design/**"], "requirements": ["product/prd.md"], "prototype": ["prototype/app.html"] }]
```

A page belongs to the first profile whose `pages` match it, else to the first profile without `pages`. The review is told each page's sources: the code for a backend page, the requirement documents and prototype for a design page.

With `design` on, doc-check also runs the design rules (`scripts/design.mjs`): every requirement id on a design page exists in the requirement documents (`design-requirement-unknown`), a screen page (`screen: <code>` in its frontmatter) cites at least one (`design-screen-requirement`), screen codes are unique (`design-screen-duplicate`), every image has a date in its alt text (`design-image-undated`), and the set has a `{#may-change}` section and a `{#names}` table (`design-set-section`).

With `mobile-dev` on, doc-check runs its rules (`scripts/mobile.mjs`) on dev specs, the pages with `spec: <feature>` and `platform: ios | android | both` in their frontmatter: requirement ids exist (`mobile-dev-requirement-unknown`), the platform is one of the three (`mobile-spec-platform`), a spec cites a requirement when the profile lists requirement documents (`mobile-spec-requirement`), and there is one spec per feature and platform (`mobile-spec-duplicate`). Its settings are all optional; the review checks its pages against the code and the requirement documents.

`product` is for requirement docs, often before code exists: requirements by area, non-functional requirements, non-goals, the planned data model and architecture, decisions. It needs `requirements` (files in the repo) and takes `decisions`; the review checks its pages against those documents, not against code. doc-check runs its rules (`scripts/product.mjs`): every requirement id exists in the requirement documents (`product-requirement-unknown`), and each is defined on one page only (`product-requirement-duplicate`).

The standard that applies is chosen in this order: the target repo's `CLAUDE.md` and `AGENTS.md`, then the company standard from the `astraler-knowledge` MCP server when it answers, then the profile.

## Astra Project Portal

One entry point per project, for every role: Portal Home holds one card per part of the project (docs site, clickable wireframe, screen and state catalog, UX explainer, design tokens, design system, or any other), each with its status. A part the project has not reached yet keeps its card, marked "Not yet". The plugin frames, links and checks the parts; it does not draw wireframes or UI.

Declare the parts in `portal` in `astra-docs.config.json`. A text value is a string or `{ "en": ..., "vi": ... }`; an `href` is a full URL or a path from the site root, since the parts usually live outside the docs site:

```json
"portal": {
  "title": { "en": "Orders project", "vi": "Dự án Orders" },
  "home": { "en": "/en/", "vi": "/" },
  "phase": "Wireframe",
  "requirementPages": ["product/**"],
  "uiMap": "prototype/ui-map.json",
  "parts": [
    { "id": "docs", "title": "Docs site", "href": { "en": "/docs/", "vi": "/docs/vi/" }, "status": "ready" },
    { "id": "catalog", "title": "Screen catalog", "href": "/catalog.html", "status": "ready", "source": "prototype/catalog.html", "image": "/assets/catalog.jpg" },
    { "id": "tokens", "title": "Design tokens", "status": "not-yet", "phase": "UI design" }
  ]
}
```

`status` is `ready`, `draft` or `not-yet`; a ready or draft part needs an `href`. A plain `href` is the English address. When it is a page path of the docs site (it starts with `baseUrl` and has no file extension), Vietnamese pages and the Vietnamese Portal Home link to the same path under the site's `vi/` prefix, so a reader stays in their language; a full URL, a path outside the docs site or a file such as `/catalog.html` is used as written in both languages (that suits a part served at one address for both, by a cookie, say). A part with its own page per language gives `{ "en": "/en/catalog.html", "vi": "/catalog.html" }`. Likewise a plain `home` such as `"/portal/"` is the English Portal Home, and Vietnamese pages lead to `/portal/vi/`, where the build writes the Vietnamese one. The docs part is left off the docs navbar whichever form it uses. `phase` (of the portal or a part) is text, or one of the ids `prd`, `wireframe`, `ui-design`, `dev-handoff`, which are shown as a label in each language. Optional per part: `summary`, `phase`, `image`, and `source` (repo files, such as the catalog's HTML, whose requirement ids are checked).

What the site does with it:

A project with more than one system (an app and a backend dashboard, say) groups Portal Home in sections. Each system has its own set of documents, and every system has the same kinds: Docs, Clickable Wireframe, Screen & State Catalog, UX Explainer, Design Tokens, Design System. A section marked `"system": true` always shows all six, in that order; a kind with no part is a "Not yet" card, so a reader sees what each system still lacks. Other sections (a General one for the docs site and the PRD) show the parts they hold.

```json
"sections": [
  { "id": "general", "title": { "en": "General", "vi": "Chung" } },
  { "id": "mobile", "title": "Mobile", "summary": { "en": "The app", "vi": "Ứng dụng" }, "system": true },
  { "id": "backend", "title": "Backend", "system": true }
],
"parts": [
  { "id": "docs", "section": "general", "title": "Docs Site", "href": "/docs/", "status": "ready" },
  { "id": "app-docs", "section": "mobile", "kind": "docs", "href": "/docs/mobile/", "status": "ready" },
  { "id": "app-wireframe", "section": "mobile", "kind": "wireframe", "href": "/wireframe-app.html", "status": "draft" },
  { "id": "dash-wireframe", "section": "backend", "kind": "wireframe", "title": "Dashboard Wireframe", "href": "/wireframe-dashboard.html", "status": "draft" }
]
```

With `sections`, every part names its `section`. In a system, `kind` is one of `docs`, `wireframe`, `catalog`, `explainer`, `tokens`, `design-system`, each at most once; the title defaults to the kind's name in each language. A part with no kind comes after the six. Sections and parts appear in the order of the config, and the Project menu is grouped the same way. Without `sections` Portal Home is one grid, as before.

A system that is still being set up can hide its empty kinds: with `"placeholders": false` the section shows only the parts it declares (a part declared `not-yet` included), still in the order of the kinds and still one per kind.

`"accent": "#e64a2e"` in `portal` gives Portal Home the project's colour: the section titles, the card border on hover and the keyboard focus ring. It is a hex colour (`#rgb` or `#rrggbb`); doc-check warns when it has less than 3:1 contrast on the page background, where a title becomes hard to read. Without it the page keeps its dark grey. A site made before 0.19.0 needs `doc-init --update` for the colour to show.

Each card can show a version. A part's `version` (`"version": "1.2"`, shown as `v1.2`; text that does not start with a digit is shown as written) is for parts outside the docs site, such as a wireframe or a design system, whose version the plugin cannot read. A part with no `version` that links into the docs site (the docs home, or a part of kind `docs`) shows `docsVersion`. A part with neither, and a "Not yet" card, shows no version.

- The docs navbar gets a Project menu: Portal Home and every part that has a page, in the reader's language. Parts not reached yet stay off the menu. With `home` set, the site name in the navbar leads to Portal Home, with a small home icon before it and "Portal Home" ("Trang dự án") as its tooltip so a reader sees it is a link, and a Docs item leads to the docs home. The site template overrides `src/theme/Logo` for this; a project with its own Logo override keeps it only if it stops using `doc-init --update` for that file.
- Each build writes, beside the build folder, `<siteDir>/portal/index.html` and `portal/vi/index.html` (Portal Home, with the phase and `docsVersion`), and, when `requirementPages` is set, `portal/requirements.json` and `portal/vi/requirements.json` (`{ "REQ-1": { "requirement": ..., "acceptance": ..., "page": "docs/prd/feed.md", "url": "/docs/prd/feed/#REQ-1" } }`, `url` in the file's language, from the table rows of those pages that start with a requirement id). The build fails when the two languages define different ids. The project's own staging copies these files to where Portal Home is served.

The UI map (`uiMap`) ties the UI to requirements and states, one file shared by the catalog and the UX explainer:

```json
{ "screens": { "orders": { "title": "Orders", "requirements": ["REQ-1"], "states": [{ "object": "Order", "label": "Waiting" }] } } }
```

doc-check's `portal` section checks the parts and sections (`portal-config`: a part with no section or an unknown one, a kind that is unknown or twice in one system), says how many of the six kinds each system has (`systems: mobile 3/6, backend 1/6`), that the build wrote Portal Home (`portal-home-missing`) and that it and `requirements.json` match the config and pages as they are now (`portal-home-stale`, so a stale page is caught without a build), that both languages define the same requirement ids and each id once (`portal-requirements`), that every id in the UI map and in a part's `source` is defined on the requirement pages (`portal-ui-requirement`, `portal-part-requirement`), and that every state is a UI label of its object in the `{#names}` table (`portal-ui-state`; a label still marked *(to confirm)* is a warning). The names tables of both languages are read, so the object may be written in either; the columns are found by header (`Object` or `Đối tượng`, `UI label` or `Chữ trên app`), or set with `portal.namesColumns`, for example `{ "object": 0, "label": 2 }`. Links to Portal Home and the parts are not checked as pages of the docs site. `requirementPattern` in `portal` replaces the default `REQ-n` ids.

## Two languages

Every site has English at `/` and Vietnamese at `/vi/`, with a language switch in the navbar. English pages are the docs folder. Vietnamese pages mirror it, file for file, under `<siteDir>/i18n/vi/docusaurus-plugin-content-docs/current/`. `i18n.source` says which language is written first; the other is its translation.

doc-check fails when the two drift apart:

| Rule | Meaning |
|---|---|
| `translation-missing`, `translation-orphan` | A page exists in one language only |
| `translation-headings` | The translation has a different number or level of headings |
| `translation-anchor` | A translated heading has a different id from the original heading at the same position, so `#anchor` links break in that language. Pin the original's id: `## Tiêu đề {#the-original-id}` |
| `translation-stale` | The original's body, `title`, `sidebar_label` or `description` changed after the translation was made (`source_sha256` in the translation's frontmatter no longer matches). `status`, `updated` and `owner` do not count |
| `translation-codes` | A code such as `ERR-12` in the original is missing from the translation |
| `translation-markers` | An open point is marked *(to confirm)* in English and *(cần chốt)* in Vietnamese; the two pages must have the same number of them |
| `translation-link` | A Vietnamese page links into the English site |
| `translation-category` (warning) | Sidebar category labels read the same in Vietnamese as in English; their translations go in `<siteDir>/i18n/vi/docusaurus-plugin-content-docs/current.json` |

While English is the original, a Vietnamese page that has no translation yet is built from the English text with a short note at the top saying so, and a link to the same page on the English site, taken from the page's own URL (`i18n.fallbackBanner`, on by default). The site template overrides `src/theme/DocItem/Content` for this note.

While pages are missing a translation, doc-check prints the coverage per sidebar group (`guides 3/20, reference 10/40`) and lists the pages linked from the "Read by role" section of the home page (the whole home page when it has none) that are not translated yet, so the reading paths can be translated first. `node <plugin>/scripts/i18n.mjs coverage [--pages <globs>] [--json]` lists every page that needs a translation (`missing` or `stale`), reading-path pages first; doc-write uses it to translate a folder in one batch.

A repo that is still being translated sets `i18n.missing` to `warn`. A missing translation is then a warning for a page that is unchanged against `i18n.base` in git (the repo's main branch, chosen by doc-init, so a page stays new after it is committed on a working branch), and still an error for a page that is new or was just edited (untracked files count as new). Outside a git repository every missing translation is a warning, and the check says it could not tell new pages from old. In this mode the last line of doc-check ends with `translations: N/M pages`, and the review still runs. Every other rule keeps failing for pages that are translated.

With English as the original, the Vietnamese site shows a page's English text until it is translated, and links to it from translated pages keep working. With Vietnamese as the original this does not hold: Docusaurus builds only pages that exist in English, so a Vietnamese page without an English file is not published in either language, and links to it break. The warning for such a page lists every link that points at it.

A translation keeps the same relative links as its original. After updating a translation, record it with `node <plugin>/scripts/i18n.mjs stamp <page>`.

## Terms and codes

A reader should be able to click a project term or a short code (a rule id, a signal name) and read what it means. Set `terms` in the config:

```json
"terms": {
  "from": ["reference/glossary.md"],
  "map": { "P7": "reference/rules.md#rule-p7" },
  "ignore": { "release": ["first release"] }
}
```

On a `from` page the deepest pinned headings define the terms (the heading text, `### Hold window {#hold-window}`; a trailing parenthesis such as `(batch)` is not part of the term); shallower headings only group them (the glossary shape is in `profiles/common.md`). Every table row whose first cell is a row id (`rowIdPattern`) defines a code. A glossary kept as a table gives no anchor per term: give each term a heading, or list it in `map`; a heading that sits directly over such a table is a group, not a term, and doc-check says so (`term-table`). A heading that names a term two ways ("Producer, Operator") is matched as written: add the other names to `map`. `ignore` lists, per term, phrases in which the word has another sense (`"first release"` for the term "Release"); a use inside one does not count. Keys and phrases are checked: a key that is no term, or a phrase without its term, fails. A `map` target can be a heading, a code row or a numbered row (`index.md#open-points-1`). The Vietnamese pages are read from the translated `from` pages, so a Vietnamese page is checked against the Vietnamese terms. `map` adds terms or codes defined elsewhere. The writer links the first use on each page in the Markdown, so the link is also in the exported Markdown, `llms-full.txt` and what the Codex review reads. doc-check then:

- fails (`term-target`) when a `map` entry points to a page that does not exist or to an anchor the page lacks in one of the languages;
- warns (`term-unlinked`) when a page uses a term in its prose with no link to its definition, once per page and definition. Code spans, code blocks, headings and the defining page are not uses. A term with a lower-case letter matches whatever the case of its first letter; a code matches as written. A link by site URL (`/concepts/glossary/#hold-window`) does not count: it leads a Vietnamese reader to the English page and breaks in the exported Markdown, so the warning names the file path to link instead;
- warns (`term-table`) when a `from` page has a table of terms directly under a heading.

## Files for AI tools

Each build writes, per language, the files proposed at llmstxt.org:

- `/llms.txt` and `/vi/llms.txt`: the site title and a list of every page by sidebar group, each linking to the page's clean Markdown copy with a one-line description.
- `/llms-full.txt` and `/vi/llms-full.txt`: every published page in one Markdown file, in sidebar order, each starting with its title and source URL. Internal links are absolute and excluded pages are left out.

The footer and the Copy page menu link to both. If the site sits behind a password, an outside AI tool cannot fetch these files itself: download the file and hand it to the tool.

## The review

Lint, build, link and drift checks cannot tell whether a sentence is true. For that, doc-check ends by handing the changed pages to a separate reviewer. By default that is a Claude session `review.mjs` starts on its own: `claude -p` in the repo with only the Read, Glob and Grep tools, without the user's or the repo's settings, hooks, MCP servers or skills, and without a saved session. The reviewer gets the page list and the repository, nothing from the session that wrote the pages, and returns findings that each quote the page and cite the code. The script drops any finding whose quote is not on the page. The writer then answers each blocker: fix it, reject it with evidence, or, after the reviewer has raised it twice, escalate it to the open-points page for a person. Records are kept in `<siteDir>/reviews/`, with the model, tokens and cost of each call, what the reviewer checked and found right, and a confidence on each finding. A page a closed review saw in an earlier form goes with its diff since `review.base`, so a small edit does not pay for a full re-read. A pass by Claude alone says so in the result ("Claude only, no cross-vendor pass"): Claude and Codex catch different mistakes, and a repo that wants both can run a Codex review as well.

The review is on by default (`review.claude: optional`, model `sonnet`) and uses the Claude account of whoever runs the check. Set `claudeModel` to `fable` or `opus` for a stronger, dearer reviewer. A review the writer does itself, or gives to a subagent, does not count: the gate reads only the records `review.mjs` writes. Codex reviews instead only when a repo sets `review.codex` to `optional` or `required`; each Codex call uses the logged-in account's ChatGPT quota. To turn the review off for one repo, set `"review": { "claude": "off" }` (with `codex` left `off`). Set `claude` to `required` to make the review mandatory. To finish a check without any further reviewer call, run it with `--no-codex`: it passes when every changed page was already reviewed in its current form and reports `review-pending` otherwise. A review takes at most three reviewer calls (`maxRounds`).

## License

There is no LICENSE file on purpose: the plugin is for internal use. `claude plugin validate` lists the missing license among its directory notes; that is expected.

## Tests

```bash
tests/run.sh
```

Copies `tests/fixture` (a small Go service with deliberately broken docs) to a temp directory, runs init, check and drift, and asserts that each planted mistake is reported and that the corrected docs in `tests/fixture-fixed` pass. Nothing is installed inside the plugin, and every reviewer call in the suite goes to `tests/fake-claude.sh` or `tests/fake-codex.sh`, so it spends no quota. `tests/codex-live.sh` runs the review against the real CLI; `tests/codex-live-sample/` holds the record of one such run. Screenshots of the built fixture site are in `tests/screens/`.

## Limits

- Drift compares names only: method and path, variable names, table names. Parameters, columns, state enums and error codes are not compared. Extractors exist for Go and SQL migrations; others plug in per repo.
- Exactly two languages, English and Vietnamese. The dev server shows one language at a time (`npm run dev -- --locale vi`); the build has both.
- Vietnamese pages live inside the site directory, because Docusaurus reads translations only from its `i18n/` folder.
- A page without an English file is not published at all, in either language. For a repo whose original language is Vietnamese, the transition mode (`i18n.missing: warn`) therefore helps little until the English files exist.
- A translated page linking to an untranslated one gets a URL worked out from the file path or its `slug`; a `slug` written as a relative path gives a wrong URL, which doc-check reports as `broken-link`.
- The translation hash reads single-line frontmatter values; a `description` spread over several lines is only partly covered.
- `i18n.mjs stamp` records that a translation matches its original. It cannot tell whether the translation was really updated, and translations are not sent to the review.
- Sidebar folder labels are not translated by the plugin; give folders a `_category_.json`, then run `npm run write-translations -- --locale vi` in the site directory and fill in `i18n/vi/docusaurus-plugin-content-docs/current.json`.
- With a `baseUrl` other than `/`, search does not work in the local preview (`npm run serve`): Docusaurus' preview server redirects the request for the search index. A real host serves it correctly; preview search with `baseUrl` set to `/`.
- When Vietnamese is the original, drift checks still read the docs folder (the English pages).
- `llms.txt` group names are the sidebar labels, so they are folder names unless a folder has a `_category_.json`; the description line is left out when `tagline` is empty.
- No OpenAPI page generation and no deploy step.
- The reviewer is told to ignore earlier review records, but its read-only tools do not hide them.
- The review gate guards the process and cannot stop a writer that sets out to cheat: the writer can still edit the review records in `<siteDir>/reviews/` or point the script at another `claude` or `codex` binary.
- The harness lives in the plugin, so CI without the plugin needs a checkout of this repository.
