---
title: API reference
sidebar_position: 1
status: draft
updated: 2026-11-14
owner: platform team
---

Every route the service exposes. Source: the router in `cmd/server`.

## Orders {#orders}

| Route | Who calls | Sends | Receives | Errors |
|---|---|---|---|---|
| `GET /v1/orders` | Storefront | `customer_id` query | List of orders | ERR-1 |
| `POST /v1/orders` | Storefront | `sku`, `quantity` | The new order | ERR-2 |
| `GET /v1/orders/{id}` | Storefront, support tool | Nothing | One order | ERR-3 |
| `DELETE /v1/orders/{id}` | Storefront | Nothing | The cancelled order | ERR-3, ERR-5 |
| `POST /v1/orders/{id}/refund` | Support tool | `amount_cents` | The refund | ERR-3, ERR-4 |

## Admin {#admin}

| Route | Who calls | Sends | Receives | Errors |
|---|---|---|---|---|
| `GET /admin/stats` | Admin console | Nothing | Order counts | none |
| `POST /admin/reports/{report_id}/rerun` | Admin console | Nothing | The new run | none |
| `GET /internal/metrics` | Metrics scraper | Nothing | Prometheus text | none |
| `POST /internal/debug` | Platform team | Nothing | Debug dump | none |
