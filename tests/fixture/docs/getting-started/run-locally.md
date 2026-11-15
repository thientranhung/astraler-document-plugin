---
title: Run locally
sidebar_position: 1
status: draft
updated: 2026-11-14
owner: platform team
---

A tutorial: start the service on your machine and place one order.

## Start the service {#start}

```bash
export ORDERS_DATABASE_URL=postgres://localhost/orders
go run ./cmd/server
```

The server listens on the port in `ORDERS_PORT`. See [Configuration](../reference/config.md#variables).

## Place an order {#place-an-order}

Send a JSON body such as {"sku": "A-1", "quantity": 2} to `POST /v1/orders`.
A set literal like {...} in prose must not break the build.

If the call fails, look the code up in [Error codes](../reference/errors.md#ERR-2).
