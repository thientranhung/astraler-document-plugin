---
title: State names
status: draft
updated: 2026-11-16
owner: design team
---

One name for each state, used on every page.

## Names {#names}

| Object | State | UI label | API value | Defined in |
|---|---|---|---|---|
| Order | Waiting | `Waiting` | `pending` | REQ-1 |
| Order | Shipped | `On its way` / `Shipped`, with the date | `shipped` | REQ-2 |
| Refund | Paid | `Refund sent` *(to confirm: the prototype says Money back)* | `paid` | REQ-3 |
| Refund | Waiting | `Refund pending` | `pending` | REQ-3 |
