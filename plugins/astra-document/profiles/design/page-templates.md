# Page shapes: design

Shapes for the pages listed in [profile.md](profile.md). Frontmatter, the home page, open points and the changelog are in [../common.md](../common.md).

Four layers can explain a screen. Use the ones the project needs:

- Anatomy: the screen with numbered callouts on its parts, and a list that says what each part is.
- Annotation: notes beside the screen on behaviour and intent.
- Flow: the path between screens for one task.
- Catalog: every screen and every state laid out side by side.

UI copy is written exactly as the prototype shows it, in a code span: `` `Continue` ``. Code spans stay unchanged in the translation, so the copy is the same in both languages.

## How to read the design docs (explanation)

```markdown
## What the design docs cover {#scope}
## What you may change {#may-change}
| Area | May change | Must stay | Why |
|---|---|---|---|
| Colour, type, spacing | yes | | |
| Order of information on a screen | | yes | <requirement id or reason> |
| Copy of a primary action | | yes | |

## Where the sources are {#sources}
<The prototype and the requirement documents, with links.>
```

## Names (reference)

```markdown
## Names {#names}
| Object | State | UI label | API value | Defined in |
|---|---|---|---|---|
| Order | Waiting | `Waiting` | `pending` | REQ-12 |
```

One name per state across every page. A second word for the same thing is a finding. The Object column tells apart a state name that two objects share. The UI label column holds each label exactly as the user sees it, in backticks; a state with two labels (photo or video) lists both. The portal check matches the states of the UI map against this column.

## Screen (reference)

Frontmatter also has `screen: <code>`. One screen, or a small group that serves one task; a page that grows past one task is split.

```markdown
Requirements: [REQ-3](<link to the requirement>), [REQ-4](...)

Try it: [default](https://<where the prototype is served>/#<state>), [empty](...)

![<Screen name>, all states (YYYY-MM-DD)](img/<screen>.png)

## Default {#default}
- Opens as: full screen | sheet | dialog
- Order of information: <top to bottom>
- Primary action: `<exact copy>` (exactly one)
- Secondary actions: `<exact copy>`, ...

## Empty {#empty}
## Loading {#loading}
## Error {#error}
<Message copy, what the user can do next.>

## Why it is like this {#intent}
<What the user does here, why the screen exists, why a step is absent. A reason the sources do not give is marked to confirm.>
```

Try it links point at the address where the prototype runs, as full URLs, one per state. A link to the prototype's file in the repository opens its source code, not the running prototype: the site turns links that leave the docs folder into repository links. Leave the line out when the prototype is not served anywhere, and say so on the open-points page.

Every state the prototype has gets its section; a state the page names and the prototype lacks is marked to confirm. A requirement marked to confirm stays to confirm on the screen page too.

## Flow (explanation)

```markdown
## <Task> {#<task>}
<One flowchart: screens as nodes, user actions as edges.>
<Steps in order, each linking to its screen page.>
```

## Catalog (reference)

```markdown
| Screen | State | Image | Page |
|---|---|---|---|
| S-1 Sign in | Default | ![Sign in, default (YYYY-MM-DD)](img/s1-default.png) | [Sign in](screens/sign-in.md#default) |
```

## Screen map (reference)

```markdown
| Code | Screen | Page | Requirements | Status |
|---|---|---|---|---|
| S-1 | Sign in | [Sign in](screens/sign-in.md) | REQ-1, REQ-2 | described |
```

A screen with no page yet has status `not described`; the open-points page counts them.
