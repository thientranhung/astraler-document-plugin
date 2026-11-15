---
title: Trạng thái đơn hàng
sidebar_position: 5
status: draft
updated: 2026-11-14
owner: platform team
source_sha256: e15fb226cd7c9e0d123b30c2b9f8710a320b18afe522da04e33e08f405afdd17
---

Mỗi đơn hàng có một trạng thái tại một thời điểm. Các quy tắc đổi trạng thái nằm trong package `orders`; trang này mô tả những gì package đó làm hiện nay.

## Các trạng thái {#states}

| Trạng thái (giá trị trong code) | Nghĩa | Hiển thị cho người dùng là |
|---|---|---|
| `pending` | Đơn đã được tạo và chưa thanh toán. Đây là giá trị mặc định của đơn mới. | *(cần xác nhận)* |
| `paid` | Đơn đã được thanh toán. Thời điểm thanh toán được lưu lại và là mốc bắt đầu của thời hạn hoàn tiền. | *(cần xác nhận)* |
| `refunded` | Một yêu cầu hoàn tiền đã được chấp nhận. Trạng thái cuối. | *(cần xác nhận)* |
| `cancelled` | Đơn đã bị huỷ trước khi thanh toán. Trạng thái cuối. | *(cần xác nhận)* |

## Chuyển trạng thái {#transitions}

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> paid: thanh toán
    pending --> cancelled: huỷ
    paid --> refunded: hoàn tiền
    refunded --> [*]
    cancelled --> [*]
```

| Từ | Đến | Do | Điều kiện | Tác dụng phụ |
|---|---|---|---|---|
| (mới) | `pending` | Tạo đơn | Luôn đúng; `pending` là giá trị mặc định của cột trạng thái | Không có trong package `orders` |
| `pending` | `paid` | Thanh toán | Package `orders` không có quy tắc cho bước này nên chưa biết điều kiện *(cần xác nhận)* | Thời điểm thanh toán được lưu vào đơn *(cần xác nhận)* |
| `pending` | `cancelled` | Huỷ | Đơn đang ở `pending` | Không có |
| `paid` | `refunded` | Hoàn tiền | Đơn đang ở `paid`; yêu cầu hoàn tiền được gửi không muộn hơn thời hạn hoàn tiền kể từ lúc thanh toán; số tiền không vượt quá tổng đơn | Không có. Không có thử lại: bên gọi nhận lỗi và tự quyết định bước tiếp theo |

Thời hạn hoàn tiền là một khoảng thời gian do bên gọi Refund truyền vào; package orders không đọc nó từ biến môi trường và không áp giá trị mặc định khi khoảng thời gian bằng không. Package có khai báo một hằng số 72 giờ, nhưng hiện chưa có chỗ nào trong dịch vụ dùng đến. Yêu cầu hoàn tiền gửi đúng vào lúc hết hạn vẫn được chấp nhận; chậm hơn một chút thì bị từ chối.

### Các yêu cầu bị từ chối {#refused}

Yêu cầu bị từ chối thì trạng thái giữ nguyên.

| Yêu cầu | Đơn đang ở | Kết quả |
|---|---|---|
| Huỷ | `cancelled` | [ERR-5](errors.md#ERR-5) |
| Huỷ | `paid` hoặc `refunded` | Bị từ chối với thông báo "only a pending order can be cancelled", không có mã lỗi. Đơn đã thanh toán phải được hoàn tiền thay vì huỷ |
| Hoàn tiền | không phải `paid` | Bị từ chối với thông báo "only a paid order can be refunded", không có mã lỗi |
| Hoàn tiền | `paid`, đã quá hạn | [ERR-4](errors.md#ERR-4) |
| Hoàn tiền | `paid`, số tiền lớn hơn tổng đơn | Bị từ chối với thông báo "refund exceeds the order total", không có mã lỗi |

Các kiểm tra khi hoàn tiền chạy theo thứ tự: trạng thái, thời hạn, số tiền.

## Quy tắc luôn đúng {#invariants}

- `refunded` và `cancelled` không có đường ra; không quy tắc nào trong package đưa đơn ra khỏi hai trạng thái này.
- Chỉ đơn `pending` mới huỷ được, và chỉ đơn `paid` mới hoàn tiền được.
- Một yêu cầu không bao giờ hoàn tiền nhiều hơn tổng đơn.
- Hoàn tiền với bất kỳ số tiền nào được chấp nhận, kể cả ít hơn tổng đơn, đều đặt trạng thái thành `refunded`. Package không có trạng thái hoàn tiền một phần.
- Package không kiểm tra số tiền hoàn lớn hơn 0 *(cần xác nhận)*.
