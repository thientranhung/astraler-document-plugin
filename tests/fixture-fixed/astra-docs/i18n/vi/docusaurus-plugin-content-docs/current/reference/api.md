---
title: Tra cứu API
sidebar_position: 1
status: draft
updated: 2026-11-14
owner: platform team
source_sha256: ae1bdbb1d1670161210ea2511835dc069f41af491ffd09a27623d965e699d936
---

Mọi route dịch vụ mở ra. Nguồn: router trong `cmd/server`.

## Đơn hàng {#orders}

| Route | Ai gọi | Gửi | Nhận | Lỗi |
|---|---|---|---|---|
| `GET /v1/orders` | Storefront | query `customer_id` | Danh sách đơn | ERR-1 |
| `POST /v1/orders` | Storefront | `sku`, `quantity` | Đơn mới | ERR-2 |
| `GET /v1/orders/{id}` | Storefront, công cụ hỗ trợ | Không | Một đơn | ERR-3 |
| `DELETE /v1/orders/{id}` | Storefront | Không | Đơn đã huỷ | ERR-3, ERR-5 |
| `POST /v1/orders/{id}/refund` | Công cụ hỗ trợ | `amount_cents` | Khoản hoàn | ERR-3, ERR-4 |

## Quản trị {#admin}

| Route | Ai gọi | Gửi | Nhận | Lỗi |
|---|---|---|---|---|
| `GET /admin/stats` | Trang quản trị | Không | Số đơn | không |
| `POST /admin/reports/{report_id}/rerun` | Trang quản trị | Không | Lượt chạy mới | không |
| `GET /internal/metrics` | Bộ thu metrics | Không | Văn bản Prometheus | không |
| `POST /internal/debug` | Đội platform | Không | Bản dump debug | không |
