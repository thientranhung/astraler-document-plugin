# Record of one live run

Output of `tests/codex-live.sh setup` and two `auto` runs against the real `codex` CLI (0.167.2) on 2026-11-14.

- `2026-11-14-694df58.md` and `.json`: the review record as the script wrote it.
- `*-r1.out.json`, `*-r2.out.json`: what Codex returned in each round, unedited.

Round 1 took 61 seconds and round 2 took 49 seconds. Codex found the three planted mistakes on `explanation/refunds.md` as blockers, plus a fourth real one (the page says `ORDERS_REFUND_WINDOW` overrides the window; the config loader never reads it). No finding was dropped by the script and no blocker was raised on `explanation/order-lifecycle.md`.

The two major findings on `order-lifecycle.md` were real at the time: the fixture's error table gave ERR-4 and ERR-5 the wrong meanings. The table has been corrected since, so a new run should not report them.
