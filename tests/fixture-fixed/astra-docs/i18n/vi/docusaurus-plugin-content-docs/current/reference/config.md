---
title: Cấu hình
sidebar_position: 2
status: draft
updated: 2026-11-14
owner: platform team
source_sha256: ec8543873d480f979b4a90fdc0dc55ff69344dd542d1205c702f8c600642637c
---

Biến môi trường được đọc lúc khởi động. Nguồn: `internal/config`.

## Biến {#variables}

| Biến | Nghĩa | Mặc định |
|---|---|---|
| `ORDERS_PORT` | Port HTTP server nghe | 8080 |
| `ORDERS_DATABASE_URL` | Chuỗi kết nối Postgres | không có, bắt buộc |
| `PAYMENT_API_KEY` | Khoá của nhà cung cấp thanh toán | không có, bắt buộc |
| `ORDERS_REFUND_WINDOW` | Sau khi thanh toán bao lâu thì còn được hoàn tiền | 72h |
| `ORDERS_LISTEN_ADDR` | Địa chỉ nghe đầy đủ, ghi đè port | không có |
