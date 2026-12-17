# ADR-005: Provider đa nguồn và metric có provenance

**Date:** 2026-12-05  
**Status:** Accepted  
**Deciders:** Hupuna SEO team

## Bối cảnh

Blueprint v3 yêu cầu mọi dữ liệu keyword có nguồn, thời điểm thu thập và trạng thái rõ ràng. Fixture cố định không đủ để kiểm chứng luồng thực tế; đồng thời autocomplete không thể được trình bày như search volume.

## Quyết định

Research dùng một `KeywordIntelligencePort` và các adapter độc lập:

- Google Autocomplete và DuckDuckGo Suggest cung cấp ý tưởng keyword không cần credential.
- DataForSEO cung cấp volume, CPC và monthly trend khi có credential.
- Google Ads Keyword Planning, Search Console và Google Trends được triển khai ở phase connector sau khi có OAuth/property/alpha access tương ứng.
- Fixture chỉ là fallback có chủ đích cho local/test khi `PROVIDER_FIXTURE_ENABLED=true` và nguồn suggestion đều lỗi.

Các suggestion được chuẩn hóa, gộp trùng và giữ danh sách nguồn. Mỗi research run lưu provider summary. Metric không có nguồn hợp lệ phải là `null`; autocomplete không được dùng để suy diễn volume, KD hoặc CPC. KD chỉ được tính khi có dữ liệu SERP/backlink đủ điều kiện.

MongoDB local tiếp tục là persistence theo ADR-004. Quyết định PostgreSQL trong Blueprint chưa thay đổi ADR-004; nếu chuyển storage phải có ADR và migration riêng.

## Hậu quả

### Tích cực

- UI phản ánh đúng nguồn đang hoạt động, lỗi hay chưa cấu hình.
- Có thể thêm provider mà không đổi Research Service hoặc workflow phía sau.
- Không còn số metric giả gây sai quyết định SEO.

### Trade-offs

- Autocomplete chỉ tạo discovery set; cần provider trả phí/OAuth để có metric planning.
- External provider có latency, quota và lỗi mạng; phase production cần queue, cache, budget guard và circuit breaker.
- MongoDB transaction/outbox cần replica set khi bật job orchestration nhiều bước.
