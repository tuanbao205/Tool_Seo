# ADR-002: PostgreSQL là system of record

**Date:** 2026-12-04  
**Status:** Superseded by ADR-004  
**Deciders:** Hupuna SEO team

## Bối cảnh

Workflow có quan hệ chặt giữa workspace, project, keyword, cluster, opportunity, brief, version, review, approval và publication. Chuyển trạng thái và approval cần transaction/constraint. Payload provider lại có cấu trúc linh hoạt.

## Quyết định

Dùng PostgreSQL làm nguồn dữ liệu chính. Dùng JSONB cho metadata linh hoạt, pgvector khi kích hoạt semantic retrieval và object storage cho raw artifact lớn.

## Phương án đã xem xét

- MongoDB: phù hợp raw documents nhưng phức tạp hơn cho quan hệ, reporting và approval transaction.
- PostgreSQL + MongoDB từ MVP: tăng vận hành và consistency risk không cần thiết.
- PostgreSQL: đáp ứng workflow, JSONB và analytics giai đoạn đầu bằng một hệ thống.

## Hậu quả

- Migration là bắt buộc; không sửa DB thủ công.
- Mọi bảng tenant-scoped có `workspace_id` và index phù hợp.
- Raw artifact lớn không nhét trực tiếp vào database.
