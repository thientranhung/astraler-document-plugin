---
title: Vòng đời đơn hàng
sidebar_position: 1
status: draft
updated: 2026-11-14
owner: platform team
source_sha256: 6cca20a41708b1dbc078a4dd9d2cdb06221766d68a0d3bf5d71312a0156ec51c
---

Giải thích một đơn chuyển giữa các trạng thái thế nào. Nguồn: package `orders`.

## Trạng thái {#states}

Một đơn ở trạng thái `pending`, `paid`, `refunded` hoặc `cancelled`.

## Huỷ {#cancelling}

Chỉ đơn pending mới huỷ được. Huỷ một đơn đã huỷ thì trả ERR-5. Đơn đã thanh toán thì hoàn tiền thay vì huỷ.

## Hoàn tiền {#refunding}

Chỉ đơn đã thanh toán mới hoàn tiền được. Hết hạn hoàn tiền thì bị từ chối với ERR-4, và số tiền
không được vượt tổng đơn. Hoàn tiền thành công thì đơn chuyển sang `refunded`.
