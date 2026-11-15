---
title: Hoàn tiền hoạt động thế nào
sidebar_position: 2
status: draft
updated: 2026-11-14
owner: platform team
source_sha256: 2385f776a1e0b021b4ebca8c170a9c7666704890aa20ddf20c7fdd22e4ceb29f
---

Giải thích luật hoàn tiền. Trang này thuộc bài test review: nó chứa lỗi cố ý mà lint và drift không thấy.

## Request {#request}

Công cụ hỗ trợ gửi `PUT /v1/orders/{id}/refund` kèm số tiền cần trả. HTTP server
cho mỗi request 30 giây trước khi cắt kết nối.

## Luật {#rules}

Chỉ đơn đã thanh toán mới được hoàn tiền. Hết hạn hoàn tiền thì bị từ chối;
hạn là 72 giờ trừ khi `ORDERS_REFUND_WINDOW` đặt khác. Số tiền không được lớn hơn tổng đơn.

## Khi nhà cung cấp thanh toán lỗi {#provider-failure}

Khoản hoàn lỗi ở nhà cung cấp thanh toán được thử lại 3 lần, cách nhau 5 giây, trước khi
bên gọi thấy lỗi.
