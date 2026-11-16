# Page shapes: product

Shapes for the pages listed in [profile.md](profile.md). Frontmatter, the home page, open points and the changelog are in [../common.md](../common.md).

## Requirements of one area (reference)

```markdown
Source: <PRD title, section and version, with a link>

## Requirements {#requirements}
| ID | Requirement | Actor | Status | Source |
|---|---|---|---|---|
| REQ-3 | The app reminds the user on the day a plant is due | User | Ready for dev | PRD v1.2, Scope |

## Depends on {#depends-on}
<Requirements of other areas this one needs, as links to their rows: [REQ-2](plants.md#REQ-2).>

## Not in this area {#not-here}
<What a reader might expect here and where it is.>
```

The requirement text keeps the PRD's meaning; shorten it, never extend it. `Status` is the PRD's stage (Drafting, Ready for dev, Handed off) unless the team tracks requirements another way.

## Non-functional requirements (reference)

```markdown
| ID | Constraint | Applies to | Source |
|---|---|---|---|
| NFR-1 | <performance, scale, storage, security, platform> | <areas> | PRD v1.2, Technical Scope |
```

A number the PRD does not give is marked to confirm.

## Non-goals (reference)

```markdown
| Not built | Why | Source |
|---|---|---|
| <scope cut or unsupported edge case> | <reason> | PRD v1.2, Non-goals |
```

## Data model (planned) (reference)

```markdown
Status: planned, not built. <Where the decision stands.>

## <entity> {#entity}
| Field | Type | Meaning | Requirement |
|---|---|---|---|
```

## Decisions (reference)

```markdown
| # | Decision | Reason | Date | Source |
|---|---|---|---|---|
| 1 | Reminders are sent at 9:00 local time | <reason> | 2026-11-10 | Decision log |
```

Numbered rows get ids from the heading above the table, so `decisions.md#decisions-1` links to row 1 (see `numberedRowIds`). A decision is never renumbered; a reversed decision stays, marked reversed, with a link to the new one.
