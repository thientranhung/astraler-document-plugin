---
title: Deploy
sidebar_position: 1
status: draft
updated: 2026-11-14
owner: platform team
source_sha256: 0e8b793a5001e0fda6ed1dd5424470af0cf72404e5067df6e56e8f1849912b61
---

Cách làm: đưa một phiên bản mới của dịch vụ lên.

## Cài đặt {#setup}

Manifest là [deploy/x.yaml](../../deploy/x.yaml). Thay `<service>` bằng tên deployment
trước khi apply. Trong code span, `kubectl rollout status deploy/<service>` thì không sao.

## Đưa lên {#roll-out}

Làm theo checklist phát hành của đội platform, và xem [mục cài đặt](#setup).
Xem thêm [Cấu hình](../reference/config.md#variables).

## Vùng thứ hai {#second-region}

Chạy lại các bước trên cho vùng thứ hai.
