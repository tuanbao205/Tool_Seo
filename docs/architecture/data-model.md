# Hupuna SEO — Data model MongoDB

## Collection đang hoạt động

- `research_runs`: một document cho mỗi lần phân tích, gồm seed, market, locale, trạng thái, tổng keyword và summary của từng provider (`status`, `dataKind`, `itemCount`, `fetchedAt`, `detail`).
- `research_keywords`: một document cho mỗi keyword của research run, giữ nguyên metric provenance trong `record`.
- `content_items`: aggregate hiện tại của workflow content, gồm keyword, intent, trạng thái, score, owner và version.
- `competitor_analyses`: SERP snapshot, domain sở hữu/đối thủ, organic results và keyword gap đã suy ra.
- `performance_snapshots`: snapshot GSC theo khoảng ngày, gồm query/page rows và tổng click, impression, CTR, position, near-win.
- `site_audit_runs`: crawl snapshot gồm page facts, issues có severity và health score.
- `generated_briefs`: version kịch bản brief, connector status và `generationMode` (`llm` hoặc `template`).
- `feedback_records`: rating, category, reviewer comment và rule candidate phát sinh.
- `publication_runs`: lịch sử gọi WordPress, mode, trạng thái, remote ID/URL hoặc lỗi connector.
- `operation_jobs`: trạng thái/cost của tác vụ provider hoặc crawler.
- `provider_usage`: đơn vị quota đã tiêu theo workspace, provider và ngày.
- `provider_artifacts`: raw response/snapshot bất biến, checksum SHA-256 và operation name.
- `outbox_events`: domain event pending để downstream worker xử lý idempotent.

Mọi document nghiệp vụ đều có `workspaceId`. Identity hiện lấy từ demo auth guard phía server; client không được truyền `workspaceId`.

## Index hiện có

- `content_items`: `{ workspaceId: 1, updatedAt: -1 }`.
- `content_items`: `{ workspaceId: 1, primaryKeyword: 1 }`.
- `research_runs`: `{ workspaceId: 1, createdAt: -1 }`.
- `research_keywords`: unique `{ workspaceId: 1, runId: 1, keywordId: 1 }`.
- `operation_jobs`: `{ workspaceId: 1, createdAt: -1 }`.
- `provider_usage`: `{ workspaceId: 1, day: 1, provider: 1 }`.
- `provider_artifacts`: `{ workspaceId: 1, createdAt: -1 }`.
- `outbox_events`: `{ status: 1, createdAt: 1 }`.
- `competitor_analyses`, `performance_snapshots`, `site_audit_runs`: `{ workspaceId: 1, createdAt: -1 }`.
- `generated_briefs`, `feedback_records`, `publication_runs`: `{ workspaceId: 1, contentItemId: 1, createdAt: -1 }`.

## Collection dự kiến cho production hardening

- Strategy nâng cao: `clusters`, `cluster_keywords`, `opportunities`.
- Content versioning: `outline_versions`, `content_versions`, `generation_runs`.
- Review governance: `review_cycles`, `review_comments`, `scorecards`, `approvals`.
- Publishing reconciliation: `publication_plans`, `remote_records`.
- Learning governance: `feedback_events`, `rule_candidates`, `prompt_versions`.

## Nguyên tắc ràng buộc

- Mọi query/update/delete tenant-scoped luôn lọc `workspaceId` lấy từ identity server.
- Unique/index luôn gồm `workspaceId` khi dữ liệu chỉ duy nhất trong tenant.
- Approval lưu `content_version_id` và `content_hash`.
- Publication dùng idempotency key duy nhất theo target/version/schedule.
- Metric snapshot là append-only; không ghi đè lịch sử nguồn.
- Raw provider artifact là bất biến và có checksum/version.
- Metric không lấy được phải lưu `null` cùng provenance/status; không đổi thành `0`.
