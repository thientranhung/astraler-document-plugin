---
title: Data
sidebar_position: 3
status: draft
updated: 2026-11-14
owner: platform team
---

Tables created by the migrations in `migrations/`.

![Tables at a glance](../img/box.svg)

## `orders` {#orders}

| Field | Meaning | Why |
|---|---|---|
| `id` | Order identifier | Every route addresses an order by it |
| `customer_id` | Who placed the order | Listing orders per customer |
| `status` | Where the order is in its life | Cancel and refund depend on it |
| `total_cents` | Amount charged | Refund cannot exceed it |

## Order states {#order-states}

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> paid
    paid --> refunded
    pending --> cancelled
```

## `order_items` {#order-items}

| Field | Meaning | Why |
|---|---|---|
| `order_id` | Parent order | Lines belong to one order |
| `sku` | Product code | Fulfilment |
| `quantity` | Units ordered | Fulfilment |

## `refunds` {#refunds}

| Field | Meaning | Why |
|---|---|---|
| `order_id` | Refunded order | A refund belongs to one order |
| `amount_cents` | Amount returned | Cannot exceed the order total |
