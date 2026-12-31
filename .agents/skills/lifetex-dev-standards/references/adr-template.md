# Architecture Decision Record (ADR) Template

> Dùng để ghi lại mọi quyết định kiến trúc quan trọng trong dự án.
> Tại sao ADR? Vì 6 tháng sau, không ai nhớ tại sao chọn MongoDB thay vì PostgreSQL.

---

## Tại sao cần ADR?

Mỗi dự án tích lũy hàng chục quyết định kiến trúc: chọn database nào, cách xử lý auth, monorepo hay multi-repo, REST hay GraphQL... Nếu không ghi lại, team sẽ:
- Tranh luận lại cùng một vấn đề nhiều lần
- Dev mới không hiểu tại sao code lại như vậy
- Refactor sai vì không biết constraint gốc

ADR giải quyết điều này: **ghi lại quyết định + context + reasoning**, ngay cả khi quyết định đó sau này bị thay đổi.

---

## Cách sử dụng

1. Tạo thư mục `docs/adr/` trong dự án
2. Mỗi quyết định = 1 file: `docs/adr/ADR-NNN-short-title.md`
3. Đánh số tăng dần: `ADR-001`, `ADR-002`...
4. **Không xóa hoặc sửa ADR cũ** — nếu thay đổi, tạo ADR mới ghi "supersedes ADR-XXX"
5. Commit ADR cùng với code implement quyết định đó

---

## Template

```markdown
# ADR-NNN: [Tiêu đề ngắn gọn — quyết định gì]

**Date**: YYYY-MM-DD
**Status**: [Proposed | Accepted | Deprecated | Superseded by ADR-XXX]
**Author(s)**: [Tên người đề xuất]
**Deciders**: [Tech Lead, CTO, toàn team...]
**Supersedes**: [ADR-XXX nếu có]
**Superseded by**: [ADR-XXX nếu bị thay thế sau này]

---

## Bối cảnh (Context)

[Mô tả tình huống dẫn đến quyết định này. Đây là thực tế kỹ thuật, không phải ý kiến.
- Dự án đang ở giai đoạn nào?
- Vấn đề/nhu cầu cụ thể là gì?
- Constraints nào đang có? (timeline, team size, budget, tech stack đang dùng...)
]

## Quyết định (Decision)

[Phát biểu rõ ràng quyết định:
"Chúng tôi sẽ dùng X để giải quyết Y"
"Chúng tôi sẽ KHÔNG dùng Z"
]

## Các phương án đã xem xét (Options Considered)

### Option A: [Tên phương án]
**Mô tả**: ...
**Ưu điểm**:
- ...
**Nhược điểm**:
- ...

### Option B: [Tên phương án]
**Mô tả**: ...
**Ưu điểm**:
- ...
**Nhược điểm**:
- ...

### Option C (Được chọn): [Tên phương án]
**Mô tả**: ...
**Ưu điểm**:
- ...
**Nhược điểm / Trade-offs chấp nhận được**:
- ...

## Lý do chọn (Rationale)

[Giải thích tại sao chọn phương án C thay vì A và B.
Phải nói đến trade-offs được chấp nhận và tại sao chúng là hợp lý trong bối cảnh này.
]

## Hậu quả (Consequences)

### Tích cực
- ...

### Tiêu cực / Trade-offs phải chấp nhận
- ...

### Rủi ro cần theo dõi
- [Rủi ro X] — Mitigation: [cách giảm thiểu]

## Implementation Notes (nếu có)

[Ghi chú kỹ thuật quan trọng để implement quyết định này]

## References

- [Link tài liệu tham khảo]
- [Link issue/discussion liên quan]
```

---

## Ví dụ ADR thực tế

```markdown
# ADR-001: Sử dụng MongoDB thay vì PostgreSQL cho hệ thống tin nhắn

**Date**: 2026-08-01
**Status**: Accepted
**Author(s)**: Nguyễn Văn A (Tech Lead)
**Deciders**: Toàn team backend

---

## Bối cảnh

Hệ thống inbox cần lưu trữ tin nhắn chat giữa doanh nghiệp và khách hàng Facebook.
- Mỗi tin nhắn có cấu trúc khác nhau: text, image, video, sticker, reaction, quick reply...
- Mỗi workspace có thể có hàng triệu tin nhắn
- Cần query theo threadId và pageId thường xuyên
- Team đang dùng MongoDB cho các module khác của dự án

## Quyết định

Sử dụng MongoDB với Mongoose để lưu trữ tin nhắn (FacebookMessageRaw).

## Các phương án đã xem xét

### Option A: PostgreSQL với JSONB
- Ưu: 1 database duy nhất, ACID transaction
- Nhược: Cần migration mỗi khi thêm message type mới, JSONB queries chậm hơn native fields

### Option B (Được chọn): MongoDB
- Ưu: Schema linh hoạt phù hợp với nhiều loại message, horizontal scaling tốt, team đã có kinh nghiệm
- Nhược: Không có JOIN, transaction phức tạp hơn SQL

### Option C: Tách riêng Message Service
- Ưu: Isolated, dễ scale riêng
- Nhược: Quá phức tạp cho giai đoạn MVP, team nhỏ chưa sẵn sàng

## Lý do chọn Option B

Message schema thay đổi thường xuyên khi Facebook API cập nhật. MongoDB cho phép lưu raw payload mà không cần migration. Trade-off thiếu JOIN được chấp nhận vì message query luôn theo threadId (không cần cross-collection join phức tạp).

## Hậu quả

### Tích cực
- Schema flexible, dễ mở rộng khi thêm message type mới
- Hiệu năng read/write tốt theo threadId

### Trade-offs
- Không có ACID transaction multi-document (chấp nhận eventual consistency)
- Cần thêm index cẩn thận để tránh collection scan

## References
- Facebook Messenger API webhook events: https://developers.facebook.com/docs/messenger-platform/webhook/
- Issue #123: Thảo luận database selection
```

---

## Index ADR (docs/adr/README.md)

Tạo file index để dễ tìm kiếm:

```markdown
# Architecture Decision Records

| # | Tiêu đề | Trạng thái | Ngày |
|---|---------|-----------|------|
| [ADR-001](./ADR-001-mongodb-for-messages.md) | Dùng MongoDB cho tin nhắn | ✅ Accepted | 2026-08-01 |
| [ADR-002](./ADR-002-nextjs-app-router.md) | Dùng Next.js App Router | ✅ Accepted | 2026-08-03 |
| [ADR-003](./ADR-003-monorepo-turborepo.md) | Monorepo với Turborepo | ✅ Accepted | 2026-08-05 |
| [ADR-004](./ADR-004-jwt-refresh-rotation.md) | JWT Refresh Token Rotation | ✅ Accepted | 2026-08-07 |
```
