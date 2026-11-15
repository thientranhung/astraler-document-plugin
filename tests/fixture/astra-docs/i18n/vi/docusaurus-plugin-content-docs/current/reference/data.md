---
title: Dữ liệu
sidebar_position: 3
status: draft
updated: 2026-11-14
owner: platform team
source_sha256: 0000000000000000000000000000000000000000000000000000000000000000
---

Các bảng do migration trong `migrations/` tạo ra.

![Sơ lược các bảng](../img/box.svg)

## `orders` {#orders}

| Trường | Nghĩa | Vì |
|---|---|---|
| `id` | Định danh đơn | Mọi route gọi đơn theo nó |
| `customer_id` | Ai đặt đơn | Liệt kê đơn theo khách |
| `status` | Đơn đang ở đâu trong vòng đời | Huỷ và hoàn tiền phụ thuộc vào nó |
| `total_cents` | Số tiền đã thu | Hoàn tiền không được vượt quá |

## Trạng thái đơn {#order-states}

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> paid
    paid --> refunded
    pending --> cancelled
```

## `order_items` {#order-items}

| Trường | Nghĩa | Vì |
|---|---|---|
| `order_id` | Đơn cha | Dòng hàng thuộc về một đơn |
| `sku` | Mã sản phẩm | Giao hàng |
| `quantity` | Số lượng đặt | Giao hàng |
