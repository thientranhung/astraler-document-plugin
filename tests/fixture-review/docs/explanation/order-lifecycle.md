---
title: Order lifecycle
sidebar_position: 1
status: draft
updated: 2026-11-14
owner: platform team
---

An explanation of how an order moves between states. Source: the `orders` package.

## States {#states}

An order is `pending`, `paid`, `refunded` or `cancelled`.

## Cancelling {#cancelling}

Only a pending order can be cancelled. Cancelling an order that is already cancelled returns
ERR-5. A paid order is refunded instead of cancelled.

## Refunding {#refunding}

Only a paid order can be refunded. The refund is refused with ERR-4 when the refund window has
passed, and the amount cannot exceed the order total. A successful refund moves the order to
`refunded`.
