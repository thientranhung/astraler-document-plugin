---
name: doc-drift
description: Compare the documentation with the code and report what is in one and missing from the other (routes, environment variables, database tables). Use to turn drift checks on for a repository, to run them, or to add an extractor for a language or framework the built-in ones do not cover.
argument-hint: "[setup | run]"
---

# doc-drift

A drift check pairs two extractors. The code-side extractor lists what the code has (routes, env vars, tables). The doc-side extractor lists what the docs mention. Anything on one side only is reported, so a route or variable added in code shows up as a failed check until the docs list it. Version 1 compares names only: a route's method and path, not its parameters or response.

## Run

Read the target repo's `CLAUDE.md` and `AGENTS.md` first; their rules win over this skill.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/drift.mjs"
```

Exit code 0 is clean, 1 means drift. With `drift.enabled: true` in `astra-docs.config.json`, doc-check runs these checks too.

- `<check>-undocumented`: in the code, not in the docs. Document it. The report gives the file and line where the code defines it; cite that in the style `citations` in the config asks for.
- `<check>-stale`: in the docs, not in the code. Open the code to confirm it is gone, then remove it from the reference page and note the removal in the changelog page.
- A difference that is intended goes in the ignore file with its reason.

## Set up

1. Find what the repo has: the router file or files, where configuration is read, the migrations folder. Find which docs pages list routes, configuration and tables.

2. Add checks to `drift` in `astra-docs.config.json`. Code globs are relative to the repo root, docs globs to the docs folder.

   ```json
   "drift": {
     "enabled": true,
     "ignoreFile": "docs-drift.ignore",
     "checks": [
       { "name": "routes",
         "code": { "extractor": "go-routes", "include": ["**/*.go"], "exclude": ["**/*_test.go"] },
         "docs": { "extractor": "md-routes", "include": ["reference/api.md"] } },
       { "name": "env",
         "code": { "extractor": "go-env", "include": ["**/*.go"], "exclude": ["**/*_test.go"] },
         "docs": { "extractor": "md-code-idents", "include": ["reference/config.md"], "where": "first-cell" } },
       { "name": "tables",
         "code": { "extractor": "sql-tables", "include": ["migrations/**/*.sql"] },
         "docs": { "extractor": "md-code-idents", "include": ["reference/data.md"], "pattern": "^[a-z][a-z0-9_]*$", "where": "headings" },
         "direction": "code-to-docs" }
     ]
   }
   ```

   `direction` is `both` by default. Use `code-to-docs` when the docs page legitimately mentions more names than the code side lists.

3. Run it. Read every reported item before acting on it: an item can be real drift, or a limit of the extractor. For a limit, add a line to the ignore file or write an extractor for the project.

## Built-in extractors

| Name | Side | Finds |
|---|---|---|
| `go-routes` | code | `METHOD /path` from chi (`r.Get`, `r.Method`, nested `r.Route`), gin and echo (`r.GET`, `Group`), net/http (`HandleFunc("GET /x")`, and patterns without a method, which match any documented method). Not resolved: `Mount` of a router built elsewhere, paths built from variables |
| `go-env` | code | `os.Getenv`, `os.LookupEnv`, struct tags `envconfig:"X"` and `env:"X"`. Option `prefix` for `envconfig.Process("PREFIX", ...)` |
| `sql-tables` | code | Tables left after running the migrations in file-name order (`CREATE`, `DROP`, `RENAME`); down migrations are skipped |
| `md-routes` | docs | Every `METHOD /path` in prose, tables and headings; fenced code blocks are skipped |
| `md-code-idents` | docs | Inline code that matches `pattern`. `where`: `all`, `headings`, or `first-cell` of a table row |

Path parameters compare equal whatever their name: `/orders/{id}`, `/orders/:id` and `/orders/{orderID}` are one route.

## Ignore file

One accepted difference per line: the check name, the item exactly as reported, and the reason after `#`. A line without a reason fails the check. A line that matches nothing any more is reported as a note; remove it.

```
routes GET /healthz  # liveness probe, not part of the public API
```

## Writing an extractor

For another language, framework, or kind of item (state enums, error codes, queue names), add a module to the target repo and name it in the check by a path starting with `./`:

```js
// tools/docs/ts-routes.mjs
export default function extract({ files, options }) {
  // files: [{ path, text }] for every file the check's include/exclude selected
  // options: the "code" or "docs" object of the check, for extractor settings
  return [{ key: 'GET /v1/orders', file: files[0].path, line: 12 }];
}
```

`key` is what is compared, so both sides of a check must produce the same form. Return an optional `label` to show something more readable than the key. The built-in extractors in `${CLAUDE_PLUGIN_ROOT}/scripts/extractors/` are short examples.

## Done when

`drift.mjs` exits 0 and every line in the ignore file has a reason a reviewer would accept.
