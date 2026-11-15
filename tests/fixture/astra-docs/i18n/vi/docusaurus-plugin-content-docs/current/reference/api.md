---
title: Tra cứu API
sidebar_position: 1
status: draft
updated: 2026-11-14
owner: platform team
source_sha256: f8bd9fc31115bdb330119b5970cd410de501b9c215bd66ba8e9c2893d58f9912
---

Mọi route dịch vụ mở ra. Nguồn: router trong `cmd/server`.

## Đơn hàng

| Route | Ai gọi | Gửi | Nhận | Lỗi |
|---|---|---|---|---|
| `GET /v1/orders` | Storefront | query `customer_id` | Danh sách đơn | ERR-1 |
| `POST /v1/orders` | Storefront | `sku`, `quantity` | Đơn mới | ERR-2 |
| `GET /v1/orders/{id}` | Storefront, công cụ hỗ trợ | Không | Một đơn | ERR-3 |
| `POST /v1/orders/{id}/refund` | Công cụ hỗ trợ | `amount_cents` | Khoản hoàn | ERR-3 |
| `GET /v1/orders/{id}/invoice` | Storefront | Không | Hoá đơn PDF | ERR-3 |

## Quản trị {#admin}

| Route | Ai gọi | Gửi | Nhận | Lỗi |
|---|---|---|---|---|
| `GET /admin/stats` | Trang quản trị | Không | Số đơn | không |
| `GET /internal/metrics` | Bộ thu metrics | Không | Văn bản Prometheus | không |
| `POST /internal/debug` | Đội platform | Không | Bản dump debug | không |
