# Profile: design

## For {#for}

Designers who turn a wireframe or prototype into the final interface, and the PM and developers who check that the result still does what the product needs. The pages explain each screen: what it shows, in which states, why, and what the designer may change.

## Company standard {#standard}

When the `astraler-knowledge` MCP server answers, search it with scope `company` for a standard on UI and UX documentation for designers, and read the PRD Guideline and Template. Where the knowledge base has a design-doc standard, it replaces the page set and shapes below; the rules of the target repo still come first. When it has none or does not answer, use this profile as written.

What the company standard already fixes (PRD Guideline and Template): requirements are numbered `REQ-1`, `REQ-2` in the PRD's Scope section, and tickets and agents cite those ids; the PRD's Experience section is owned by design and holds the Figma links, one for the feature or one per requirement. Design pages cite the same `REQ-` ids and link to the same Figma frames; they never renumber a requirement.

## Page set {#page-set}

| Group | Page | Type | Read from |
|---|---|---|---|
| Start | How to read the design docs: what a designer may change and what must stay, with a `{#may-change}` section | explanation | requirements, prototype, the people who decide |
| Start | App structure: the screens and how they connect | explanation | prototype navigation, requirements |
| Concepts | Names: one name per state, with its UI label and API value, in a `{#names}` section | reference | prototype copy, API enums, requirements |
| Screens | One page per screen or per small group of screens that share a task | reference | prototype, requirements |
| Screens | Flows: the paths a user takes across screens for one task | explanation | prototype, requirements |
| Screens | Catalog: every screen and every state, side by side | reference | prototype |
| Project | Screen map: every screen code, its page, its requirements | reference | gathered from the screen pages |
| Project | Open points, changelog | reference | gathered from all pages |

A screen page carries `screen: <code>` in its frontmatter. Codes are fixed once published, like error codes.

Before planning, take stock of the sources: every screen and state in the prototype, every requirement id in the requirement documents, each with where it was found.

## Writing order {#order}

The frame first: home page, how to read the design docs, names, open points. Then app structure, the screen pages in the order a new user meets them, flows, the catalog, the screen map.

## Reading paths {#reading-paths}

| Role | Read in this order |
|---|---|
| Designer starting on the app | How to read the design docs → App structure → Names → the screen pages in order |
| PM checking a screen | Screen map → the screen page → its requirements |
| Mobile or web developer building a screen | The screen page → Names → Flows |

## Sources of truth {#sources}

The prototype, wireframe or Figma file for layout, copy and states. The requirement documents for behaviour, by requirement id. The design pages explain both and invent neither: a state, a button or a rule that is in neither source is marked to confirm. When the two sources disagree, record both on the open-points page.

Settings on the `design` entry of `profiles`: `pages` (globs under the docs folder), `requirements` (required: files in the repo holding the requirement documents; a PRD kept in Confluence is exported into the repo so the check can read it), `requirementPattern` (default `\bREQ-\d+\b`, the company PRD numbering), `prototype` (files of a prototype or wireframe in the repo, or URLs such as the Figma file).

## Readers {#readers}

- designer: restyle one named screen without breaking anything that must stay
- PM: check that one named screen covers every requirement it cites
- developer: build one named screen, with every state and the exact copy, from the docs alone

## Review against {#review}

The Codex review checks design pages against the requirement documents and the prototype named in the settings, not against code. doc-check runs the design rules: requirement ids exist (`design-requirement-unknown`), a screen page cites one (`design-screen-requirement`), screen codes are unique (`design-screen-duplicate`), every image is dated (`design-image-undated`), and the set has the may-change and names sections (`design-set-section`).
