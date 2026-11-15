---
title: Configuration
sidebar_position: 2
status: draft
updated: 2026-11-14
owner: platform team
---

Environment variables read at startup. Source: `internal/config`.

## Variables {#variables}

| Variable | Meaning | Default |
|---|---|---|
| `ORDERS_PORT` | Port the HTTP server listens on | 8080 |
| `ORDERS_DATABASE_URL` | Postgres connection string | none, required |
| `PAYMENT_API_KEY` | Key for the payment provider | none, required |
| `ORDERS_REFUND_WINDOW` | How long after payment a refund is allowed | 72h |
| `ORDERS_LISTEN_ADDR` | Full listen address, overrides the port | none |
