---
title: Mã lỗi
sidebar_position: 4
status: draft
updated: 2026-11-14
owner: platform team
source_sha256: 571f0764d52edb317cae24e12cbd0ca5f8ae581cb018c96f1203ce6b9cfee800
---

Các mã trả về trong trường `code` của phản hồi lỗi. Mã không bao giờ được đánh số lại.

## Danh sách mã {#codes}

| Mã | HTTP | Nghĩa | Bên gọi nên làm gì |
|---|---|---|---|
| ERR-1 | 401 | Query không hợp lệ (trường hợp 1) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-2 | 402 | Body đơn không hợp lệ (trường hợp 2) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-3 | 403 | Không tìm thấy đơn (trường hợp 3) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-4 | 404 | Hết hạn hoàn tiền (trường hợp 4) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-5 | 405 | Đơn đã huỷ (trường hợp 5) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-6 | 406 | Nhà cung cấp thanh toán không phản hồi (trường hợp 6) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-7 | 407 | Trùng idempotency key (trường hợp 7) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-8 | 408 | Số lượng ngoài khoảng (trường hợp 8) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-9 | 409 | SKU không tồn tại (trường hợp 9) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-10 | 410 | Khách bị chặn (trường hợp 10) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-11 | 411 | Query không hợp lệ (trường hợp 11) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-12 | 412 | Body đơn không hợp lệ (trường hợp 12) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-13 | 413 | Không tìm thấy đơn (trường hợp 13) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-14 | 414 | Hết hạn hoàn tiền (trường hợp 14) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-15 | 415 | Đơn đã huỷ (trường hợp 15) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-16 | 416 | Nhà cung cấp thanh toán không phản hồi (trường hợp 16) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-17 | 417 | Trùng idempotency key (trường hợp 17) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-18 | 418 | Số lượng ngoài khoảng (trường hợp 18) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-19 | 419 | SKU không tồn tại (trường hợp 19) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-20 | 420 | Khách bị chặn (trường hợp 20) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-21 | 421 | Query không hợp lệ (trường hợp 21) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-22 | 422 | Body đơn không hợp lệ (trường hợp 22) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-23 | 423 | Không tìm thấy đơn (trường hợp 23) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-24 | 424 | Hết hạn hoàn tiền (trường hợp 24) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-25 | 425 | Đơn đã huỷ (trường hợp 25) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-26 | 426 | Nhà cung cấp thanh toán không phản hồi (trường hợp 26) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-27 | 427 | Trùng idempotency key (trường hợp 27) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-28 | 428 | Số lượng ngoài khoảng (trường hợp 28) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-29 | 429 | SKU không tồn tại (trường hợp 29) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-30 | 400 | Khách bị chặn (trường hợp 30) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-31 | 401 | Query không hợp lệ (trường hợp 31) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-32 | 402 | Body đơn không hợp lệ (trường hợp 32) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-33 | 403 | Không tìm thấy đơn (trường hợp 33) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-34 | 404 | Hết hạn hoàn tiền (trường hợp 34) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-35 | 405 | Đơn đã huỷ (trường hợp 35) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-36 | 406 | Nhà cung cấp thanh toán không phản hồi (trường hợp 36) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-37 | 407 | Trùng idempotency key (trường hợp 37) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-38 | 408 | Số lượng ngoài khoảng (trường hợp 38) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-39 | 409 | SKU không tồn tại (trường hợp 39) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
| ERR-40 | 410 | Khách bị chặn (trường hợp 40) | Sửa request rồi thử lại, hoặc báo đội platform kèm request id |
