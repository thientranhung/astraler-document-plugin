# Profile: product

## For {#for}

The PM, developers, designers and QA who need to know what the product must do, often before the code exists: requirements by area, non-functional requirements, the planned data model and architecture, and the decisions taken. The pages organise and explain the requirement documents; they do not replace them.

## Company standard {#standard}

When the `astraler-knowledge` MCP server answers, search it with scope `company` for the PRD standard and read it before writing. Where the knowledge base has a standard for requirement pages, it replaces the shapes below; the rules of the target repo still come first. When it has none or does not answer, use this profile as written.

What the company standard already fixes (PRD Guideline and Template): requirements are numbered `REQ-1`, `REQ-2` in the PRD's Scope, one or two sentences each; constraints that apply across a feature go in Technical Scope / Non-Functional Requirements; Non-goals say what is excluded and why; the Experience section holds the Figma links; the FAQ / Decision log records decisions and their reasons; a PRD moves through Drafting, Ready for dev, Handed off. The PRD itself lives in Confluence, so a repo keeps an exported copy for the check to read.

## Page set {#page-set}

| Group | Page | Type | Read from |
|---|---|---|---|
| Start | What the product is, its goals, and reading paths by role | explanation | PRD context and scope |
| Concepts | Glossary | reference | names in the PRD and the UI |
| Requirements | One page per area: its requirements, each defined once | reference | PRD scope, by `REQ-` id |
| Requirements | Non-functional requirements | reference | PRD technical scope |
| Requirements | Non-goals | reference | PRD non-goals |
| Planned system | Data model (planned) | reference | PRD, data model documents |
| Planned system | Architecture (planned) | explanation | architecture documents, decisions |
| Project | Decisions: settled, with date and reason | reference | decision log, PRD FAQ |
| Project | Open points, changelog | reference | gathered from all pages |

A requirement is defined on one page only: a table row whose first cell is its id, or a list item that starts with `REQ-n:`. Every other page links to that row.

When the code arrives, the planned pages hand over to the backend or mobile-dev profile; keep the requirement pages and link to the new ones.

## Writing order {#order}

The frame first: home page, glossary, open points, decisions. Then the requirement pages area by area, non-functional requirements, non-goals, the planned data model and architecture.

## Reading paths {#reading-paths}

| Role | Read in this order |
|---|---|
| PM checking scope | What the product is → Requirements by area → Non-goals → Open points |
| Developer estimating a feature | The area's requirements → Non-functional requirements → Data model (planned) → Decisions |
| Designer starting a screen | The area's requirements → Non-goals → Decisions |

## Sources of truth {#sources}

The requirement documents (the PRD and its exports) and the decision log. A page restates them and links back; it adds no requirement, number or reason of its own. Anything planned but not decided is marked to confirm. When two documents disagree, record both on the open-points page.

Settings on the `product` entry of `profiles`: `pages` (globs under the docs folder), `requirements` (required: files in the repo holding the requirement documents), `requirementPattern` (default `\bREQ-\d+\b`), `decisions` (files of the decision log).

## Readers {#readers}

- PM: check that one named area lists every requirement the PRD has for it, and nothing more
- developer: estimate one named feature from the requirement pages alone
- designer: find every requirement and decision that applies to one named screen

## Review against {#review}

The Codex review checks these pages against the requirement documents and the decision log, not against code. doc-check runs the product rules: every requirement id exists in the requirement documents (`product-requirement-unknown`) and is defined on one page only (`product-requirement-duplicate`).
