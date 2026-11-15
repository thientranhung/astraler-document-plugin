---
title: Order states
sidebar_position: 5
status: draft
updated: 2026-11-14
owner: platform team
---

An order has one status at a time. The rules for changing it live in the `orders` package; this page describes what that package does today.

## States {#states}

| State (value in code) | Meaning | Shown to users as |
|---|---|---|
| `pending` | The order exists and is not paid. It is the default for a new order. | *(to confirm)* |
| `paid` | The order has been paid. The time of payment is kept and starts the refund window. | *(to confirm)* |
| `refunded` | A refund was accepted. Final. | *(to confirm)* |
| `cancelled` | The order was cancelled before payment. Final. | *(to confirm)* |

## Transitions {#transitions}

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> paid: payment
    pending --> cancelled: cancel
    paid --> refunded: refund
    refunded --> [*]
    cancelled --> [*]
```

| From | To | Triggered by | Condition | Side effects |
|---|---|---|---|---|
| (new) | `pending` | Order creation | Always; `pending` is the default value of the status column | None in the `orders` package |
| `pending` | `paid` | Payment | The `orders` package has no rule for this step, so the condition is unknown *(to confirm)* | The payment time is stored on the order *(to confirm)* |
| `pending` | `cancelled` | Cancel | The order is `pending` | None |
| `paid` | `refunded` | Refund | The order is `paid`; the refund is requested no later than the refund window after payment; the amount does not exceed the order total | None. There is no retry: the caller receives the error and decides what to do |

The refund window is a duration that the caller of Refund passes in; the orders package does not read it from the environment and applies no default when the duration is zero. The package declares a 72-hour constant, but nothing in the service uses it yet. A refund requested exactly at the end of the window is still accepted; one moment later is refused.

### Requests that are refused {#refused}

A refused request leaves the status unchanged.

| Request | Order is | Result |
|---|---|---|
| Cancel | `cancelled` | [ERR-5](errors.md#ERR-5) |
| Cancel | `paid` or `refunded` | Refused with the message "only a pending order can be cancelled" and no error code. A paid order has to be refunded instead |
| Refund | not `paid` | Refused with the message "only a paid order can be refunded" and no error code |
| Refund | `paid`, window over | [ERR-4](errors.md#ERR-4) |
| Refund | `paid`, amount above total | Refused with the message "refund exceeds the order total" and no error code |

Refund checks run in this order: status, window, amount.

## Rules that always hold {#invariants}

- `refunded` and `cancelled` have no way out; no rule in the package moves an order out of them.
- Only a `pending` order can be cancelled, and only a `paid` order can be refunded.
- An order is never refunded for more than its total in one request.
- A refund of any accepted amount, including less than the total, sets the status to `refunded`. The package does not have a partly refunded state.
- The package does not check that a refund amount is above zero *(to confirm)*.
