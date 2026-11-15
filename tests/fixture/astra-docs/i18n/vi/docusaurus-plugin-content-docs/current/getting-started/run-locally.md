---
title: Chạy local
sidebar_position: 1
status: draft
updated: 2026-11-14
owner: platform team
source_sha256: 89ac4775cea8165c1b264c343c6f95969157c34b4affbf0cd29db9526c46c025
---

Hướng dẫn: khởi động dịch vụ trên máy của bạn và đặt một đơn hàng.

## Khởi động dịch vụ {#start}

```bash
export ORDERS_DATABASE_URL=postgres://localhost/orders
go run ./cmd/server
```

Server nghe ở port trong `ORDERS_PORT`. Xem [Cấu hình](../reference/config.md#variables).

## Đặt một đơn hàng {#place-an-order}

Gửi JSON body dạng {"sku": "A-1", "quantity": 2} tới `POST /v1/orders`.
Một tập hợp viết kiểu {...} trong câu văn không được làm hỏng build.

Nếu lời gọi lỗi, tra mã trong [Mã lỗi](../reference/errors.md#ERR-2).
