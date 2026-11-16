# Profile: backend

## For {#for}

Developers who change or call a backend service, and the people on call for it. The pages describe a system that already runs; the code is the source of truth.

## Company standard {#standard}

When the `astraler-knowledge` MCP server answers, ask it for the documentation standard for backend services (page set, page shapes, naming). Where it has one, it replaces the page set and shapes below; the rules of the target repo still come first. When it has none or does not answer, use this profile as written.

## Page set {#page-set}

| Group | Page | Type | Read from |
|---|---|---|---|
| Start | What the system is, with reading paths by role | explanation | README, entry points |
| Start | Run locally | tutorial | compose files, Makefile, `.env.example` |
| Concepts | Glossary | reference | names in code and UI |
| Concepts | One request, end to end | explanation | router, handlers, clients |
| Concepts | State machine of each main entity | reference | status enums, transitions |
| Architecture | Components (the one system diagram), data flow, third parties | explanation | code, infrastructure files |
| Architecture | ADRs for decisions already made | explanation | code, git log, the people who decided |
| Reference | API | reference | routes, request validation |
| Reference | Data | reference | migrations, models |
| Reference | Error codes, configuration, jobs | reference | error definitions, config loading, workers |
| Reference | Dashboard screens, one page per screen (when the service has an admin or dashboard UI) | reference | UI routes, API client calls, handlers, DTOs, queries |
| Operations | Deploy, runbooks | how-to | CI files, alerts, past incidents |
| Project | Open points, changelog | reference | gathered from all pages |

Before planning, take stock of the code: services and entry points, routes, UI routes of a dashboard, tables and migrations, jobs and queues, environment variables, third-party services, state enums, error codes, each with the file it was found in.

## Writing order {#order}

The frame first and short: home page, glossary, open points. Then run locally, request end to end, API, data, error codes and configuration, operations, ADRs.

## Reading paths {#reading-paths}

| Role | Read in this order |
|---|---|
| New backend developer | Run locally → One request, end to end → API → Data (→ Dashboard screens, when there is a dashboard) |
| Integrator calling the API | API → Error codes |
| Operator on call | Deploy → Runbooks → Configuration |

## Sources of truth {#sources}

The code: routes, handlers, migrations, config loading, workers, CI and infrastructure files. Git history and the people who decided, for ADRs. A value the code does not hold is marked to confirm.

## Readers {#readers}

Readers for doc-reader-test, each with a task that has an end. Take the names from the docs so the task is real:

- new backend developer: add a field to the response of one named endpoint
- integrator: call the API to create one named resource and handle its errors
- on-call operator: a named alert fired; find the cause and the fix
- on-call operator, for a service with jobs: tell whether a named job ran last night, and rerun it if it did not

## Review against {#review}

The Codex review and doc-drift check these pages against the code. Drift extractors cover routes, environment variables and tables.
