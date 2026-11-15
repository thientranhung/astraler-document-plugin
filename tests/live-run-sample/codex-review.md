# Codex review 2026-11-14-e67da65

Status: closed, passed. Round 1 of 1. Codex calls: 1.

Pages: `docs/reference/http-server.md`, `docs/reference/order-states.md`

## Findings

### CX-8c05-1.1 (blocker, contradicts-code, round 1)

Page: `docs/reference/order-states.md`

> The refund window is set by `ORDERS_REFUND_WINDOW` (see [Configuration](config.md#variables)).

Problem: The environment variable does not configure refunds; Refund uses a duration supplied directly by its caller.

Evidence from the code: internal/config/config.go:10 declares an environment tag, but Load at lines 13–19 only loads the port and database URL. internal/orders/refund.go:48–52 uses the window argument directly, and cmd/server/main.go:41 contains an empty refund handler with no configuration wiring.

Response: fixed. Removed the claim that ORDERS_REFUND_WINDOW sets the window; Refund takes the duration from its caller

### CX-8c05-1.2 (blocker, contradicts-code, round 1)

Page: `docs/reference/order-states.md`

> When the setting is empty the package falls back to 72 hours.

Problem: The package declares a 72-hour constant but never applies it as a fallback, so Refund enforces the supplied duration even when it is zero.

Evidence from the code: internal/orders/refund.go:18–19 declares DefaultRefundWindow, but Refund at lines 48–59 never references it and compares elapsed time directly against window at line 52. Searching internal/, cmd/, migrations/, and deploy/ found no use of DefaultRefundWindow beyond its declaration.

Response: fixed. Removed the 72-hour fallback claim; the constant is declared but unused

## Codex calls

| Round | Pages | Seconds | Tokens (in / out) |
|---|---|---|---|
| 1 | 2 | 64 | 245977 / 1109 |
