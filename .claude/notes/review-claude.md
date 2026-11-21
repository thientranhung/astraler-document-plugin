# Reviewer Claude cho doc-review: thiết kế (2026-11-21)

Anh Thiện yêu cầu ngày 2026-11-21. Lý do: cả hai project đang dùng plugin đều đã tắt Codex review vì sợ hết quota. Mục tiêu là thêm một reviewer chạy bằng Claude, model mặc định Sonnet, còn Fable để project tự chọn.

## Đã kiểm thật (2 lần gọi, 2026-11-21, thư mục /tmp/rv-probe)

- **Gọi 1:** `claude -p --model sonnet --tools Read,Glob,Grep --setting-sources "" --strict-mcp-config --disable-slash-commands --no-session-persistence --output-format json --json-schema <schema>`.
  - Lệnh trả exit 0 và có `structured_output` đúng schema.
  - Model chạy là `claude-sonnet-5-5`. Lần gọi mất 5 lượt, tốn $0.029, chạy 8.6 giây.
  - Kết quả có thêm `usage` (gồm cache read và write), `modelUsage` và `total_cost_usd`.
- **Gọi 2:** cùng lệnh với `--model fable --effort medium`.
  - Model chạy là `claude-fable-5-2`, tốn $0.13.
  - Model chỉ có Glob, Grep, Read và StructuredOutput. Lệnh tạo file không làm được.
- **Đăng nhập:** chạy bằng OAuth của gói Claude, không cần API key.
- **Không dùng `--bare`:** cờ này chỉ nhận `ANTHROPIC_API_KEY` và không đọc OAuth, nên người dùng gói Claude không chạy được.
- **Chưa kiểm:**
  - Khi chạy với `--setting-sources ""`, phiên có còn nạp CLAUDE.md của repo đích không.
  - `--max-budget-usd` có chặn được khi dùng OAuth không.

## Quyết định đề xuất

1. **Harness gọi, không phải subagent của phiên đang viết.**
   - `review.mjs` tự chạy `claude -p` y như đang chạy `codex exec`. Phần tách trang, thử lại, khóa, vòng chấm, `respond` và luật gate giữ nguyên.
   - Người chấm chỉ nhận danh sách trang và quyền đọc repo. Nó không thấy lời giao việc do phiên đang viết soạn, nên gate tin được kết quả.
   - Một subagent gọi bằng Agent tool thì không làm được như vậy: phiên đang viết soạn lời giao việc và có thể sửa kết quả.
2. **Dùng chung prompt và schema:** `review-prompt.md` và `review-schema.json` dùng cho cả hai reviewer. Không thêm file agent.
3. **Cấu hình:**
   ```json
   "review": { "mode": "optional", "reviewer": "claude", "model": "sonnet", "effort": "medium", "pagesPerCall": 8 }
   ```
   - `mode` nhận một trong `off`, `optional`, `required`. Đây là tên mới của khóa `codex`. Khóa `codex` cũ vẫn được đọc như `mode` khi chưa có `mode`.
   - `reviewer` nhận `codex` hoặc `claude`. Mặc định là `codex`, để repo cũ không đổi hành vi.
   - Với reviewer `claude`, `model` nhận `sonnet`, `opus`, `fable`, `haiku` hoặc một id `claude-*`. Model trống thì dùng `sonnet`. Model GPT bị báo lỗi, và ngược lại reviewer `codex` cũng không nhận model Claude.
   - Với reviewer `claude`, `effort` nhận `low`, `medium`, `high`, `xhigh`, `max` và được truyền qua `--effort`. Reviewer `codex` giữ tập giá trị của nó.
   - **Không tự bật.** Hai project hiện có `codex: "off"` thì vẫn tắt. Muốn dùng Claude thì project phải tự ghi `reviewer: "claude"` và `mode: "optional"`.
4. **Ghi lại mỗi lần gọi:** `calls[]` lưu reviewer, model thật lấy từ `modelUsage`, effort, số lượt, `usage` và `total_cost_usd`. Bảng trong báo cáo có thêm cột chi phí.
5. **Tiền:**
   - Giới hạn trước hết bằng `pagesPerCall` và `maxRounds`.
   - Có thể thêm `review.maxCostUsd` cho mỗi lần gọi, truyền qua `--max-budget-usd`. Chỉ làm sau khi đã kiểm cờ này chặn được khi dùng OAuth.
6. **Doc-check và skill:**
   - Đổi chữ "Codex" thành "the reviewer" ở những chỗ chung.
   - `--no-codex` giữ làm bí danh, thêm `--no-review-call`.
   - Cập nhật SKILL của doc-review và doc-init, cùng README.
7. **Test:**
   - Thêm `tests/fake-claude.sh` (biến `ASTRALER_DOC_CLAUDE`) in JSON có `structured_output`.
   - Kiểm các cờ được truyền (model, effort, tools chỉ đọc, setting-sources rỗng), cách đọc kết quả, thử lại khi lỗi, kiểm model và effort theo từng reviewer, khóa `codex` cũ đọc thành `mode`, và chuyện không tự bật.

## Ước lượng chi phí (chưa đo trên bộ trang thật)

- Đây là ước lượng từ số một project đo với Codex: khoảng 2 tới 2.7M token input cho mỗi lần chấm 8 trang, phần lớn đọc lại từ cache.
  - Sonnet 5.5, giá $2/$10 mỗi triệu token, đọc cache $0.10: khoảng $0.5 tới $2 cho một lần chấm 8 trang.
  - Fable 5.2, giá $8/$40, đọc cache $0.20: gấp khoảng 4 lần.
- Đo thật bằng một lần chấm trên `tests/fixture-review` trước khi phát hành.

## Cần anh quyết

- Repo mới chạy doc-init thì mặc định reviewer là `claude` với `sonnet`, hay giữ `codex`?
- Có đổi tên khóa `codex` thành `mode` (vẫn đọc khóa cũ) không?
- Có cần giới hạn tiền cho mỗi lần gọi (`maxCostUsd`) không?

## Bài học từ harness review của astragentic (đọc 2026-11-21)

Nguồn: `astragentic/docs/audit/2026-11-21-review-dispatch-design.md`, `harness/.claude/skills/astra-review/SKILL.md`, agent `astra-adversarial-lens`.

- **Lens theo phạm vi, vendor và model là tham số.**
  - Mỗi lens chạy trong một context riêng, chỉ đọc, và ghim model trong frontmatter để không ăn theo model của phiên gọi.
  - Một lens chạy hỏng thì báo là hỏng, không bao giờ coi là sạch.
- **Đưa diff đã stage, không bắt đọc lại cả repo.** Một ticket tốn khoảng 90k token với Sonnet. Một project dùng plugin tốn 2 tới 2.7M token cho 8 trang, vì prompt của mình bắt "đọc hết trang, mỗi câu đều mở nguồn để kiểm".
- **Số đo trước, mặc định sau.**
  - Họ chạy 72 lần, đo recall trên các lỗi đã ghi sẵn.
  - Sonnet hòa Opus: 5.0 so với 4.5 trên 11 lỗi, trong khi Opus tốn khoảng 1.2 lần token và 2 lần thời gian.
  - Hòa thì chọn model rẻ hơn. Chênh lệch từ 1 trở xuống được coi là nhiễu.
- **Hai vendor bổ sung cho nhau, không thay được nhau.**
  - Codex bắt được một lỗi mà Claude gần như luôn bỏ sót (8 trên 8 lần so với 1 trên 10).
  - Claude bắt được 3 lỗi mà Codex không bắt.
  - Khi tắt Codex, biên bản ghi `cross-vendor: NOT RUN`. Một lượt chấm bằng Claude không bao giờ được ghi thay cho lượt chấm khác hãng.
- **Ngưỡng một finding:**
  - chỉ ghi lỗi đáng kể;
  - ưu tiên một finding chắc hơn nhiều finding yếu;
  - phải bảo vệ được bằng code đã đọc;
  - có độ tin cậy;
  - có thêm trường "checked" ghi những gì đã đọc và thấy đúng.
- **Ticket nhỏ thì kiểm nhẹ:** ticket loại quick chỉ chạy lượt review có sẵn. Ticket đầy đủ mới chạy đủ các lens.
- **Bộ điều phối kiểm lại từng finding tại đúng dòng code trước khi tính.** Mình mới chỉ kiểm câu trích có nằm trên trang hay không.

### Thêm từ upstream (phiên astragentic, 2026-11-21)

- **Token chủ yếu nằm ở standing load nhân số lần gọi.**
  - Ở một project, 95% chi phí là cache read.
  - Lượt gọi đầu mang theo 92k context, trong đó 59.7k là file của project. `claude -p` chạy trong thư mục rỗng chỉ còn 32k.
  - Cần ghi context của lượt đầu cho từng part. Với tài liệu, phần lớn token có lẽ là code mà reviewer tự mở ra đọc. Chưa đo.
- **`pagesPerCall` là chỗ đánh đổi.** Part nhỏ thì ít mất việc khi lỗi, nhưng mỗi part lại trả standing load một lần, và contradiction giữa hai trang chỉ thấy được khi chúng nằm cùng part. Cần đo với 2 tới 3 giá trị.
- **Đo recall không cần người chấm:**
  - Finding `fixed` trong `reviews/*.json` là đáp án. Replay các trang ở commit trước khi sửa, với từng ô (vendor × model × effort).
  - Finding `rejected` kèm evidence cho tỷ lệ báo sai (precision).
  - Đóng băng prompt và chạy mỗi ô 2 lần. Chênh lệch từ 1 lỗi trở xuống là hòa.
- **Lỗi mà mọi ô đều bỏ sót** cần một sự thật nằm ngoài phạm vi đưa vào. Với tài liệu, đó là nguồn sự thật không có trong danh sách "check against". Bổ sung cho đủ danh sách nguồn rẻ hơn đổi model.
- **Một lens mạnh tốt hơn nhiều lens.** Trước khi tách prompt theo kind, phải đo độ chồng lấn giữa các phần.

## Số đo trên tài liệu (2026-11-21)

Bộ trang đo: fixture service Go, 3 trang (`refunds`, `order-lifecycle`, `config`) với 7 lỗi cài sẵn. Gồm 2 lỗi `contradicts-code` (method, mã lỗi), 3 lỗi `invented-number` (timeout, cửa sổ, port), 1 lỗi `not-in-code` (thử lại) và 1 lỗi sai điều kiện. Prompt được đóng băng. Mỗi lần chạy là 1 lần gọi cho cả 3 trang. Bản ghi thô ở `/tmp/rv-meas/`.

| Ô | Recall /7 | Lỗi thật ngoài đáp án | Báo sai | Token input | Giây | Chi phí |
|---|---|---|---|---|---|---|
| Sonnet 5.5, lần 1 | 7 | 0 | 0 | 70k | 19 | $0.10 |
| Sonnet 5.5, lần 2 | 7 | 0 | 0 | 68k | 21 | $0.09 |
| Opus 5.5, lần 1 | 7 | 1 | 0 | 53k | 34 | $0.25 |
| Opus 5.5, lần 2 | 7 | 1 | 0 | 53k | 34 | $0.22 |
| Fable 5.2, 1 lần | 7 | 2 | 0 | 43k | 47 | $0.55 |
| Codex gpt-6.2-sol medium, 1 lần | 7 | 5 | 1 (chưa chắc) | 155k | 73 | quota ChatGPT |

- **Recall bằng nhau, 7/7 ở mọi ô, nên chọn model rẻ nhất: Sonnet.**
- **Lỗi thật ngoài đáp án** là các lỗi có sẵn trong fixture: `Load()` không đọc `PAYMENT_API_KEY` và `ORDERS_REFUND_WINDOW`, `ORDERS_LISTEN_ADDR` không nằm trong `internal/config`, và trang nói `ORDERS_DATABASE_URL` là bắt buộc nhưng code không kiểm.
  - Sonnet không thấy lỗi nào trong số này. Opus thấy 1, Fable thấy 2, Codex thấy 5.
  - Cột này khớp với nhận xét của upstream: model mạnh hơn và khác hãng đào sâu hơn, nhưng tốn token gấp nhiều lần.
- **Lần báo sai của Codex** là câu "handler không đọc payload". Handler trong fixture chỉ là stub, nên câu này dở dang, khó nói đúng hay sai.
- **Đo scope:** các trang sạch đã có biên bản review đóng, sau đó sửa 2 chỗ, trong đó có 1 bẫy ("All of them are optional" mâu thuẫn với bảng không sửa trên cùng trang). Sonnet, mỗi kiểu 2 lần:
  - `changes`: 2/2 cả hai lần, 17k và 26k token, $0.03.
  - `pages`: 2/2 cả hai lần, 32k token, $0.06. Có thêm 1 lỗi thật nhỏ có từ trước, nằm ở đoạn không sửa.
- **Giới hạn của phép đo:**
  - Fixture rất nhỏ, và các lỗi cài sẵn chủ yếu thuộc các loại dễ bắt.
  - Chưa đo `undefined-term`, `missing-to-confirm`, hay mâu thuẫn giữa hai trang nằm ở hai part khác nhau.
  - Fable và Codex chỉ chạy 1 lần nên chưa biết độ nhiễu của hai ô này.
  - Lỗi thật ngoài đáp án do Builder tự kiểm, không kiểm mù, vì code ngắn.

### Fixture 2: lỗi dạng "trang nói có, code không làm" (2026-11-21)

Sáu lỗi cài sẵn: kiểm quyền `refunds:write`, ghi audit log, giải phóng tồn kho khi huỷ, từ chối hoàn tiền bằng 0, từ chối khởi động khi `ORDERS_DATABASE_URL` trống, và `ORDERS_REFUND_WINDOW` được đọc lúc khởi động. Mức độ ghi theo thứ tự đó, `b` là blocker, `m` là major.

| Ô | Recall /6 | Mức độ | Input | USD |
|---|---|---|---|---|
| Sonnet, lần 1 | 6 | b b m m m b | 71k | 0.11 |
| Sonnet, lần 2 | 6 | m m m m m m | 36k | 0.09 |
| Codex sol medium, lần 1 | 6 | b b b b b b | 236k | quota |
| Codex sol medium, lần 2 | 6 | b b b b b b | 154k | quota |
| Sonnet, prompt siết mức độ, lần 1 | 6 | b b b b b b | 72k | 0.11 |
| Sonnet, prompt siết mức độ, lần 2 | 6 | b b b b b b | 53k | 0.10 |
| Sonnet, prompt siết, chạy lại fixture 1 | 7/7 | toàn b | 71k | 0.09 |

- Recall vẫn bằng nhau. Chỗ khác nhau là mức độ: Sonnet chấm nhẹ tay các lỗi dạng thiếu hành vi, nên gate cho qua, vì gate chỉ chặn blocker.
- Cách sửa: siết định nghĩa blocker trong prompt. Hành vi, kiểm tra, quyền, log, thử lại, giới hạn, default hay con số mà trang nêu nhưng code không có, hoặc có khác đi, đều là blocker.
- Sau khi sửa, Sonnet chấm đúng mức như Codex, tốn khoảng 1/3 số token.
- Hướng dự phòng nếu prompt không đủ: luật trong gate, chẳng hạn kind `not-in-code` hoặc `contradicts-code` có confidence từ 0.8 trở lên thì tính là blocker. Chưa làm, vì sẽ đổi ngữ nghĩa của gate.

### Đo ngược: prompt siết có làm Sonnet chấm quá tay không (2026-11-21)

Fixture 3 có ba lỗi lẽ ra chỉ là minor: một câu lặp ý, một chữ sai chính tả ("Enviroment"), và một heading dài lòng thòng. Chạy Sonnet với prompt đã siết, 2 lần:

- **Câu lặp:** cả 2 lần đều là minor.
- **Lỗi chính tả:** lần 1 là minor. Lần 2 không báo riêng, nhưng có trích đúng câu đó trong một finding minor khác.
- **Heading:** cả 2 lần đều không báo. Prompt coi đây là chuyện văn phong nên không báo là đúng.
- **Kết luận:** không có lỗi nhỏ nào bị đẩy lên blocker.
- **Blocker duy nhất trong lần 2** là một lỗi thật có sẵn trong fixture: `main` dùng `http.ListenAndServe`, nên timeout 10 giây không được áp dụng. Lần 1 chấm lỗi này là major.
- **Lỗi thật ngoài đáp án trên fixture 2:**
  - Sonnet trước khi siết: 3 và 2.
  - Sonnet sau khi siết: 0 và 5.
  - Codex: 5 và 5.
  - Sonnet dao động nhiều. Phương án "Codex chạy một lần ở round đầu" vẫn đáng đo sau.
