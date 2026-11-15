---
title: Deploy
sidebar_position: 1
status: draft
updated: 2026-11-14
owner: platform team
source_sha256: 0da00dad4e10186b247bcd1277e7c5716e50da2bdee84e42ebdffba82efd1e16
---

Cách làm: đưa một phiên bản mới của dịch vụ lên.

## Cài đặt {#setup}

Manifest là [deploy/x.yaml](../../deploy/x.yaml). Thay `<service>` bằng tên deployment
trước khi apply. Trong code span, `kubectl rollout status deploy/<service>` thì không sao.

## Đưa lên {#roll-out}

Làm theo checklist phát hành của đội platform, và xem [mục cài đặt](#setup).
Xem thêm [Cấu hình](http://localhost/reference/config/#variables).

## Cài đặt {#setup-1}

Chạy lại các bước trên cho vùng thứ hai.
