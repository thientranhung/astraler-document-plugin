# Page shapes: backend

Shapes for the pages listed in [profile.md](profile.md). Frontmatter, the home page, open points and the changelog are in [../common.md](../common.md).

## Run locally (tutorial)

The reader ends with the service running and one real request answered. The page follows one path and offers no alternatives.

```markdown
## Before you start {#before-you-start}
<Tools and versions, taken from the repo: go.mod, .tool-versions, compose file.>

## Start the dependencies {#dependencies}
## Configure {#configure}
<Only the variables needed to start. Link to the configuration page for the rest.>

## Start the service {#start}
## Make one request {#first-request}
<The exact command and the response the reader should see.>

## When it does not start {#troubleshooting}
<Symptom → cause → fix, for failures that follow from the code: missing variable, port in use, migration not run.>
```

## One request, end to end (explanation)

Follows one representative request through every component.

```markdown
## The request {#request}
<Which request, and why this one shows the system best.>

## Path through the system {#path}
<One sequenceDiagram: caller, each service, each store, each third party.>

## Step by step {#steps}
<Numbered. For each step: what happens, which module does it, what is written or sent.>

## Where it can fail {#failures}
| Step | Failure | What the caller sees | Link to error code |
```

## State machine (reference)

One page per entity that has a status.

```markdown
## States {#states}
| State (value in code) | Meaning | Shown to users as |

## Transitions {#transitions}
<One stateDiagram-v2.>

| From | To | Triggered by | Condition | Side effects |

## Rules that always hold {#invariants}
```

The value in code is the name. When the UI or the team uses another word for the same state, the first table is where the names are tied together.

## Architecture (explanation)

Holds the only component diagram in the docs set. Other pages link here.

```markdown
## Components {#components}
<One flowchart. Each box is something deployed or a store.>

| Component | Responsibility | Code location |

## Data flow {#data-flow}
## Third-party services {#third-parties}
| Service | Used for | Called from | Failure behaviour |

## Decisions {#decisions}
<Links to the ADRs.>
```

## ADR (explanation)

One file per decision, numbered in order: `adr/0003-queue-per-tenant.md`. Numbers are never reused. An ADR written after the fact says so in its context.

```markdown
## Context {#context}
## Options considered {#options}
## Decision {#decision}
## Why {#why}
## Consequences {#consequences}
```

The reason for a past decision is rarely in the code. Write what the code shows, mark the reasoning *(to confirm)*, and ask the people who made it.

## API reference (reference)

If the repo has an OpenAPI file, generate the reference from it and keep this page for what the file does not say. Otherwise, group by caller, one section per endpoint:

```markdown
## Create an order {#create-order}

`POST /v1/orders`

| | |
|---|---|
| Who calls | Storefront |
| Auth | Bearer token with scope `orders:write` |
| Idempotency | `Idempotency-Key` header; a repeated key returns the first response |
| Pagination | none |

Sends

| Field | Type | Required | Meaning |

Receives

| Field | Type | Meaning |

Errors

| Code | When |
| [ERR-2](errors.md#ERR-2) | The body fails validation |
```

Write `METHOD /path` exactly as the router registers it; the drift check matches on it. Fill auth, pagination and idempotency for every endpoint, with "none" when the code has none.

## Data (reference)

```markdown
## Overview {#overview}
<One erDiagram.>

## `orders` {#orders}

| Field | Meaning | Why |
|---|---|---|
| `status` | Where the order is in its life | Cancel and refund depend on it |

Rules that always hold: <constraints, unique keys, what is never null>

## What is not stored {#not-stored}
## Retention {#retention}
```

The table name is the heading, in a code span. The Why column names the feature that needs the field. Column types stay in the migration.

## Error codes (reference)

```markdown
## Codes {#codes}

| Code | HTTP | Meaning | What the caller should do |
|---|---|---|---|
| ERR-12 | 409 | The order was already cancelled | Stop retrying; reload the order |
```

The code is alone in the first cell so the row gets a linkable id. Codes keep their numbers; a retired code stays in the table, marked retired.

## Configuration (reference)

```markdown
## Variables {#variables}

| Variable | Meaning | Default | Required |
|---|---|---|---|
| `ORDERS_PORT` | Port the HTTP server listens on | 8080 | no |
```

The variable name is in a code span in the first cell; the drift check reads it there. Defaults come from the code. Secrets are listed by name with no value.

## Jobs (reference)

```markdown
| Job | Trigger | What it does | Retries | On failure | How to tell it ran |
|---|---|---|---|---|---|
```

Trigger is the schedule or the queue, as written in the code. Retry counts and backoff come from the worker configuration. "How to tell it ran" is what an operator can look at: a log line, a row with a timestamp, a metric, a status endpoint. Write *(to confirm)* when the code leaves no trace.

## Runbook (how-to)

One page per incident type. The reader is on call and has not read the rest of the docs. Frontmatter has `type: runbook`; doc-check then requires the four sections below (`runbook-sections`). For a job, Check starts with how to tell whether it ran (see the Jobs page).

```markdown
## Symptom {#symptom}
<The alert text or what the user reports.>

## Check {#check}
<Numbered. Each step is a command or a place to look, and what a healthy result is.>

## Fix {#fix}
<Numbered. The command, then how to tell it worked.>

## When to call someone {#escalate}
<The condition, and who.>
```

## Dashboard screen (reference)

For a service with an admin or dashboard UI. One page per screen, so a developer who changes a field finds the screen, the route, the endpoint, the DTO and the column in one place. Frontmatter has `screen: <ui route>`.

```markdown
## Where {#where}
<The UI route (`/admin/featured`), the menu path, and who can open it (role or permission).>

## Data shown {#fields}
| On screen | API field | Endpoint | DTO | Table.column | Notes |
|---|---|---|---|---|---|
| Rank | `rank` | `GET /v1/featured-apps/now` | `FeaturedAppDTO` | `featured_apps.rank` | null before the first import |

## Actions {#actions}
| Action | Endpoint | Effect | Permission |
|---|---|---|---|

## States {#states}
<Loading, empty, error and stale data: what the screen shows, and when.>
```

Read the fields from the UI code (the API client call and the component that renders it), the handler and its DTO, and the query. A field computed on the way (a sum, a format) says where it is computed. To add a field, the reader walks the row from right to left: column, DTO, endpoint, screen.
