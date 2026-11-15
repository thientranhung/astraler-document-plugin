---
title: Cấu hình
sidebar_position: 2
status: draft
updated: 2026-11-14
owner: platform team
source_sha256: 80057a30722ad9b06825aaf6a07423da1d80c9da11e86d045ed5f7697d5f6e3b
---

Biến môi trường được đọc lúc khởi động. Nguồn: `internal/config`.

## Biến {#variables}

| Biến | Nghĩa | Mặc định |
|---|---|---|
| `ORDERS_PORT` | Port HTTP server nghe | 8080 |
| `ORDERS_DATABASE_URL` | Chuỗi kết nối Postgres | không có, bắt buộc |
| `PAYMENT_API_KEY` | Khoá của nhà cung cấp thanh toán | không có, bắt buộc |
| `ORDERS_REFUND_WINDOW` | Sau khi thanh toán bao lâu thì còn được hoàn tiền | 72h |

## Ghi chú thêm {#notes}

Mục này không có trong bản gốc.
