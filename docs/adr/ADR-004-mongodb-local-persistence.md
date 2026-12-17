# ADR-004: MongoDB local cho vertical slice MVP

**Date:** 2026-12-04  
**Status:** Accepted  
**Deciders:** Hupuna SEO team  
**Supersedes:** ADR-002, ADR-003

## Bối cảnh

Vertical slice cần chạy và kiểm thử ngay trên máy phát triển Windows hiện có MongoDB 8.2. Phiên bản trước mới giữ workflow trong bộ nhớ và tách demo mode khỏi API thật, nên dữ liệu mất khi khởi động lại và không chứng minh được luồng Research → Strategy → Content.

## Quyết định

MongoDB local là persistence bắt buộc cho vertical slice MVP. `DEMO_MODE` chỉ chọn provider fixture và demo identity; nó không thay persistence. Research run, keyword snapshot và content workflow đều được ghi vào MongoDB, luôn scope bằng `workspaceId`.

Các collection đang hoạt động:

- `research_runs`: metadata mỗi lần phân tích seed keyword.
- `research_keywords`: keyword record, metric provenance và liên kết `runId`.
- `content_items`: trạng thái hiện tại của content workflow.

## Các phương án đã xem xét

- PostgreSQL + Drizzle: mạnh cho quan hệ dài hạn nhưng chưa phù hợp yêu cầu test local ngay và tăng thời gian setup.
- Repository in-memory: nhanh cho unit test nhưng dữ liệu không bền và không kiểm thử được tích hợp thực tế.
- MongoDB local: đã có sẵn, phù hợp snapshot/provider document và giúp hoàn thành vertical slice nhanh.

## Hậu quả

### Tích cực

- Luồng nghiệp vụ chính chạy qua API và lưu dữ liệu thật sau khi restart.
- Integration test dùng database riêng, kiểm tra tenant isolation và idempotency.
- Provider fixture có thể thay bằng adapter thật mà không đổi workflow persistence.

### Trade-offs

- Workflow nhiều quan hệ/approval phức tạp cần thiết kế document và transaction cẩn thận khi mở rộng.
- Không được phụ thuộc collection scan; mọi truy vấn chính phải có compound index theo `workspaceId`.
- Nếu chọn lại PostgreSQL ở giai đoạn scale, phải có ADR và kế hoạch migration dữ liệu riêng.

## Implementation notes

- Local URI mặc định: `mongodb://127.0.0.1:27017`.
- Database ứng dụng: `hupuna_seo`; integration test tạo database có hậu tố UUID rồi tự xóa.
- API health phải báo `checks.persistence = mongodb` và tên database đang dùng.
