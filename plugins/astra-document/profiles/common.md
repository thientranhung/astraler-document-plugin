# Page shapes shared by every profile

One shape per page. Headings are shown in English; in the Vietnamese page translate the heading text and keep the same pinned id. Every page starts with this frontmatter (a translation also carries `source_sha256`, written by `i18n.mjs stamp`):

```yaml
---
title: <page title>
status: draft        # draft | in review | approved
updated: 2026-01-31
owner: <person or team>
---
```

A row or sentence whose value is not in the sources of truth of its profile ends with *(to confirm)* in English and *(cần chốt)* in Vietnamese, and gets a row on the open-points page. A marker may carry a note after `;`, `:`, `,` or a space: *(to confirm: proposal 200 MB)*, *(cần chốt; đề xuất 200 MB)*. The check counts markers by their opening words, and the two languages must have the same count on each page.

## What the system is (home page, explanation)

Frontmatter also has `slug: /`. Keep it to half a page.

```markdown
<Two or three sentences: what the system does, for whom, and what it depends on.>

## Read by role {#read-by-role}

| Role | Read in this order |
|---|---|
| New backend developer | [Run locally](...) → [One request, end to end](...) → [API](...) → [Data](...) |
| Integrator calling the API | [API](...) → [Error codes](...) |
| Operator on call | [Deploy](...) → [Runbooks](...) → [Configuration](...) |

## What it does not do {#out-of-scope}
```

The table holds the rows of every profile the repo uses (`profiles` in the config), one row per reader role. Adding a profile adds its rows; the rows of the other profiles stay. Each path has five to eight pages, in order. A role whose path cannot be filled yet shows the pages that exist.

## Open points (reference)

```markdown
| # | Point | Proposal | Where |
|---|---|---|---|
| 7 | Refund window is 72h in config but the handler rejects after 48h | Keep 72h, fix the handler | [Configuration](reference/config.md#variables) |
```

Numbers are never reused. A settled point moves to the changelog with its date and decision.

In a table whose first header cell is `#`, each numbered row gets an id from the heading above it: under `## To confirm {#prd-mobile-7-to-confirm}`, row 7 is `open-points.md#prd-mobile-7-to-confirm-7`. Pin the heading id so the row ids stay put; `numberedRowIds` in the config changes the format.

## Glossary (reference)

One heading per term, pinned, so each term has its own anchor and the term map (`terms.from` in the config) can read it. Group the terms under `##` headings when there are many; the deepest headings are the terms.

```markdown
## Payouts {#payouts}

### Settlement batch {#settlement-batch}

The payouts sent to the bank together, once a day. Vietnamese: lô quyết toán. In code: `SettlementBatch`.
```

The Vietnamese glossary pins the same ids on its translated headings (`### Lô quyết toán {#settlement-batch}`). A glossary written as a table gives no anchor per term, and doc-check warns about it (`term-table`); move the terms to headings, or list them in `terms.map`. A parenthesis at the end of the heading (`### Payout run (batch) {#payout-run}`) is not part of the term; other names for the term go in `terms.map`. Short codes defined in a code table (a rule id in the first cell) get their row id as anchor when they match `rowIdPattern`.

## Changelog (reference)

Newest first. One line per change to the docs or a decision taken, with its date. This is where history, removed features and settled open points go.
