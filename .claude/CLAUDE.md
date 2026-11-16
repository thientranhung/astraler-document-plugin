# astra-document (repo phát triển plugin)

Repo này là mã nguồn của Claude Code plugin `astra-document`. Phiên mở ở đây là phiên **phát triển plugin**: không phải phiên viết tài liệu cho một project. Vai mặc định là Builder, mô tả đầy đủ ở `.claude/agents/builder.md` (đọc file đó khi mở phiên, hoặc chạy `claude --agent builder`).

## Plugin làm gì

Giúp một project ĐÃ CÓ CODE (backend là chính) có bộ tài liệu kỹ thuật và site docs: viết trang theo Diátaxis từ code, dựng site Docusaurus 3 tại chỗ từ thư mục docs, kiểm bằng harness (lint, build, link, anchor, lệch code, kiểm chéo bằng Codex). Hướng đi (anh Thiện chốt 2026-11-15):
- Dùng được cho mọi loại project và mọi vai: backend, mobile dev, design (tài liệu giải thích UI/UX, wireframe), UA, PM. Vai là dữ liệu (role profile: bộ trang, đường đọc, nguồn sự thật, người đọc thử), không phải mỗi vai một agent.
- Chuẩn tài liệu: luật repo đích, rồi chuẩn công ty trên MCP `astraler-knowledge` (server do plugin `astraler-knowledge` khai, plugin này không khai lại; không bắt buộc; có thì theo đúng chuẩn), rồi khuôn có sẵn của plugin. Vai chưa có chuẩn (UA) thì dựa skill bên thứ ba hoặc hỏi người dùng.
- Hai kênh từ cùng một nguồn Markdown trong repo: site astra-docs (trực quan, không bó khung) và Confluence, đồng bộ hai chiều.
- Nội dung plugin (skill, agent, script, template, README, CHANGELOG, test) không nêu tên project hay đường dẫn cá nhân nào. Project thật chỉ để tham khảo khi thiết kế. Test chặn bằng danh sách tên ở `tests/private-names.txt` (không commit).

## Bản đồ repo

| Đường dẫn | Là gì |
|---|---|
| `plugins/astra-document/` | Thư mục plugin (thứ được cài): `.claude-plugin/plugin.json`, `skills/`, `agents/`, `scripts/`, `profiles/`, `templates/`. Các đường dẫn dưới đây nằm trong thư mục này, trừ `tests/` và `CHANGELOG.md` |
| `.claude-plugin/marketplace.json` | Marketplace cục bộ để thử (`source: "./plugins/astra-document"`). Bản phát hành nằm trong marketplace `astraler-plugins` |
| `skills/<tên>/SKILL.md` | Lệnh `/astra-document:<tên>`: doc-init, doc-write, doc-check, doc-drift, doc-review, doc-reader-test |
| `agents/` | Agent đi kèm plugin: `doc-writer`, `doc-reader` (người dùng plugin gọi, không phải Builder) |
| `profiles/<vai>/` | Role profile: `profile.md` (bộ trang, thứ tự, đường đọc, nguồn sự thật, người đọc thử, kiểm so với gì) và `page-templates.md`; `profiles/common.md` là khuôn dùng chung; `scripts/profiles.mjs` kiểm và resolve |
| `scripts/*.mjs` | Harness chạy bằng Node, gọi qua `${CLAUDE_PLUGIN_ROOT}`; `lib/util.mjs` dùng chung |
| `scripts/design.mjs` | Rule kiểm cho trang của profile design (mã yêu cầu, mã màn, ảnh có ngày, mục may-change và names) |
| `scripts/mobile.mjs`, `scripts/lib/requirements.mjs` | Rule kiểm cho dev spec của profile mobile-dev; hàm đọc mã `REQ-` dùng chung cho design và mobile-dev |
| `scripts/product.mjs` | Rule kiểm cho trang của profile product (mã yêu cầu có trong PRD, mỗi mã định nghĩa một chỗ) |
| `tests/fixture-product/` | App giả cho test profile product: PRD, decision log, trang yêu cầu hỏng và `fixed/` |
| `tests/fixture-mobile/` | App giả cho test profile mobile-dev: PRD, mã Swift, dev spec hỏng và `fixed/` |
| `tests/fixture-design/` | App giả (nhắc tưới cây) cho test profile design: PRD, prototype, trang hỏng và `fixed/` |
| `scripts/extractors/` | Extractor cho drift (go-routes, go-env, sql-tables, md-routes, md-code-idents) |
| `scripts/version.mjs` | Version của cả bộ tài liệu (`docsVersion`): `stamp` ghi hash từng trang vào `astra-docs.version.json`, doc-check cảnh báo khi trang đổi mà chưa tăng version |
| `scripts/portal.mjs`, `templates/site/src/portal.mjs`, `src/plugin-portal.mjs` | Astra Project Portal: kiểm khối `portal`, menu Project trên navbar, sinh Portal Home và `requirements.json` khi build. Ghi chú thiết kế ở `.claude/notes/portal.md` |
| `tests/fixture-portal/` | Trang yêu cầu, bảng tên, `ui-map` và catalog giả (bản hỏng và bản đúng) cho test portal |
| `scripts/terms.mjs` | Bản đồ thuật ngữ (`terms`): đích trong `map` phải tồn tại ở cả hai ngôn ngữ (`term-target`), cảnh báo trang dùng thuật ngữ mà không link tới định nghĩa (`term-unlinked`) |
| `scripts/i18n.mjs` | Kiểm song ngữ EN/VI (thiếu bản dịch, heading, anchor, sha cũ, mã, link), lệnh `stamp` và `coverage` (trang cần dịch theo nhóm, trang trên đường đọc trước) |
| `scripts/review.mjs`, `review-prompt.md`, `review-schema.json` | Codex gate: gọi codex CLI, lưu trạng thái ở `<siteDir>/reviews/`, luật gate |
| `tests/restamp-fixtures.sh` | Ghi lại `source_sha256` cho bản VI của các fixture sau khi sửa bản gốc |
| `tests/fake-codex.sh` | Codex giả cho `tests/run.sh`, không tốn quota |
| `tests/codex-live.sh`, `tests/codex-live-sample/` | Chạy gate với Codex thật (tốn quota) và biên bản một lần chạy |
| `tests/live-run-sample/` | Kết quả một lần chạy thật qua phiên Claude (doc-write, doc-review với Codex, doc-reader-test) |
| `tests/fixture-review/` | Hai trang cho test review: một sai cố ý, một đúng |
| `templates/site/` | Site Docusaurus chép vào repo đích khi `doc-init` (mặc định `astra-docs/`, cấu hình `astra-docs.config.json`); `src/plugin-export-md.mjs` xuất md từng trang, `llms.txt`, `llms-full.txt` cho mỗi ngôn ngữ |
| `tests/run.sh` | Bộ test end-to-end trên `tests/fixture` (lỗi cố ý) và `tests/fixture-fixed` |
| `tests/screens/` | Ảnh chụp kiểm bằng trình duyệt |
| `CHANGELOG.md` | Lịch sử phiên bản |

Nguồn gốc: rút từ site tài liệu của một dự án thật và hướng dẫn viết tài liệu backend đi kèm. Đường dẫn, project cấm thử và tên phiên điều phối nằm ở `.claude/local.md` (không commit). Chỉ đọc tham khảo, không sửa ở đó.

## Lệnh hay dùng

```bash
bash tests/run.sh                          # test toàn bộ, phải ALL PASS
claude plugin validate . --strict && claude plugin validate plugins/astra-document --strict   # marketplace và plugin
claude --plugin-dir "$PWD/plugins/astra-document" -p "..."  # nạp thử plugin trong một phiên thật (tốn ít token, dùng --model haiku)
```

## Luật của repo

- Mọi thay đổi hành vi phải có test trong `tests/run.sh`. Phần gọi model (Codex, agent) thì test logic bằng output giả; chỉ gọi model thật khi cần chứng minh, và báo số lần gọi.
- Xong một thay đổi: `tests/run.sh` ALL PASS và `plugin validate --strict` qua, rồi mới báo xong.
- Đổi hành vi người dùng thấy: tăng `version` trong `plugin.json` theo semver, ghi `CHANGELOG.md`, cập nhật README và SKILL liên quan.
- Tài liệu plugin sinh ra luôn có hai bản EN và VI, EN là mặc định (`i18n.source` mặc định `en`).
- Nội dung plugin (skill, agent, README, script) viết tiếng Anh. Trao đổi với anh Thiện bằng tiếng Việt.
- Không cài plugin vào cấu hình máy (`~/.claude/settings.json`, marketplaces), không sửa `~/.claude/`. Thử bằng `--plugin-dir`.
- Không commit, push, publish khi anh Thiện chưa bảo.
- Không sửa repo của project khác. Thử trên project thật thì chép sang `/tmp` hoặc được anh cho phép rõ.
- Dev server qua portless (`portless.json`, đọc `PORT`/`HOST`), dọn bằng `portless prune` sau khi xong.
- Văn bản: không gạch ngang dài, không in đậm trang trí; rà bằng skill `humanizer:humanizer`.

## Phát hành

Version ghi ở 3 chỗ phải khớp: `plugins/astra-document/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, và entry `astra-document` trong repo marketplace `thientranhung/astraler-plugins` (chỉ sửa entry của mình, cập nhật bảng README bên đó). Các bước: test và validate; đổi version; thêm mục CHANGELOG; commit; push; `claude plugin tag --push plugins/astra-document` (tạo tag `astra-document--vX.Y.Z`, kiểm plugin.json khớp marketplace; đây là tag mà `dependencies` của plugin khác dùng để chọn version); `gh release create astra-document--vX.Y.Z --notes-file <mục changelog>`; sửa entry ở astraler-plugins, validate, commit, push. Các bản đến 0.6.1 có thêm tag cũ `vX.Y.Z`; các bản 0.6.2 và 0.7.0 dùng tên cũ `astraler-document--vX.Y.Z` (plugin đổi tên thành astra-document từ 0.8.0); giữ nguyên, không tạo thêm.
