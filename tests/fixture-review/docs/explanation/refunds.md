---
title: How refunds work
sidebar_position: 2
status: draft
updated: 2026-11-14
owner: platform team
---

An explanation of the refund rules. This page is part of the review test: it holds deliberate
mistakes that lint and drift cannot see.

## The request {#request}

The support tool sends `PUT /v1/orders/{id}/refund` with the amount to return. The HTTP server
gives every request 30 seconds before it cuts the connection.

## The rules {#rules}

A refund is accepted only for a paid order. It is refused once the refund window has passed;
the window is 72 hours unless `ORDERS_REFUND_WINDOW` says otherwise. The amount cannot be more
than the order total.

## When the payment provider fails {#provider-failure}

A refund that fails at the payment provider is retried 3 times, 5 seconds apart, before the
caller sees an error.
