# Profile "design": design notes

Pages that explain UI and UX to designers. Generic; no project's files are copied.

## Layers
Anatomy (numbered callouts on a screen), Annotation (notes beside a prototype), Flow (paths between screens), Catalog (every screen and state laid out). Not every project needs all four.

## Shape of a screen page
1. Title with a fixed screen code and a pinned anchor
2. Requirements: links to the requirement ids in the PRD
3. Try it: links into the wireframe or prototype, one per state
4. One image with the states of the screen, with the date it was taken
5. Per state: how it opens (full screen or sheet), order of information, exact button copy, one primary action, error / empty / loading / toast
6. Intent: what the user does here, why the screen exists, why a step is absent

Required in the set: a table of what the designer may change and what must stay; one shared names table (word in the docs, UI label, API value) for each state.

## Sources of truth
Wireframe or prototype: layout, copy, states. PRD: behaviour, by requirement id. The design pages explain both and invent neither.

## Candidate harness rules
- every requirement id on a page exists in the PRD
- every "Try it" link resolves
- button copy on the page matches the wireframe
- every screenshot carries a date or status
- a screen page and its requirement link both ways
- a page states nothing as settled that the PRD marks to confirm
- the may-change / must-keep table exists

## Mistakes to guard against
Three names for one state; a UX page far longer than its title; a button the PRD has and the UX page lacks; two words for one action; screen-map cells left empty; a navigation target with no screen code.
