# Role profiles

A profile says what to write for one kind of reader. The writer, the harness and the site are shared; only the profile changes. A repo names its profiles in `astra-docs.config.json` (`"profiles": ["backend"]` by default) and may use several.

Each profile is a folder with two files:

- `profile.md`, with these sections, each pinned to its id: `{#for}` who reads the pages, `{#standard}` what to ask the `astraler-knowledge` MCP server for, `{#page-set}` the pages, `{#order}` the order to write them in, `{#reading-paths}` rows for the home page's reading table, `{#sources}` the sources of truth, `{#readers}` readers for doc-reader-test, `{#review}` what the review and drift check against.
- `page-templates.md`, the shape of each page in the set.
- `profile.json` (optional): `review` is `"code"` or the settings that name the sources of truth, `required` the settings that must be filled, `entry` the config entry doc-init writes for it.

`common.md` holds what every profile shares: frontmatter, the home page, open points, the changelog.

The standard that applies is chosen in this order: the target repo's own rules (`CLAUDE.md`, `AGENTS.md`), then the company standard from `astraler-knowledge` when it answers, then the profile. `node scripts/profiles.mjs validate` checks that every profile has its sections; `tests/run.sh` runs it.
