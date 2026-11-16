# Astra Project Portal: ghi chú thiết kế (2026-11-16)

Yêu cầu do một project thật gửi, có PM duyệt. Project đó tự làm sẵn các phần: trang chủ dạng card, wireframe bấm thử, catalog màn và trạng thái, UX explainer nối giao diện với REQ. Plugin rút phần dùng chung ra; phần vẽ vẫn do từng project tự làm.

## Quyết định

- **Khối cấu hình `portal`, không phải profile.** Profile là một vai người đọc (bộ trang, lộ trình đọc, người đọc thử). Portal phủ mọi vai, là tính năng của site.
- **Portal Home là trang HTML riêng**, mỗi ngôn ngữ một trang, ghi vào `<siteDir>/portal/` khi build. Lý do: Portal Home nằm trên `baseUrl` của site docs, Docusaurus không ghi ra ngoài `baseUrl` được. Script stage của project chép sang chỗ phục vụ. Sinh lúc build vì script stage chạy ngoài Claude, không biết `${CLAUDE_PLUGIN_ROOT}`.
- **Link trên navbar là item `html`**: Docusaurus luôn gắn `baseUrl` vào trước đường dẫn trong `href`, kể cả `pathname://`.
- **Kiểm chéo đọc dữ liệu, không đọc markup.** Project kia để map màn → REQ trong JS dưới dạng số trần, còn catalog không đánh dấu trạng thái. Vì vậy phải có định dạng `ui-map.json` trước (project kia đồng ý chuyển sang). Trạng thái có `object` vì tên trạng thái lặp giữa các object.
- **Đối chiếu trạng thái theo cột "UI label"** của bảng `{#names}`: mỗi chuỗi trong backtick là một nhãn hợp lệ, nhãn còn *(to confirm)* chỉ cảnh báo.
- **requirements.json** sinh từ các dòng bảng có ô đầu là mã yêu cầu, theo `portal.requirementPages`. Build hỏng khi hai ngôn ngữ khác bộ mã.

## Chưa làm

- Kiểm Design System chỉ dùng token đã khai: chưa project nào có token (mục Later trong CHANGELOG).
- Ảnh chụp card tự động: project tự chụp, khai `image`.
