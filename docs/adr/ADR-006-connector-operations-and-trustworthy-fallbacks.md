# ADR-006 — Connector operations và fallback có nhãn

- Trạng thái: Accepted
- Ngày: 2026-12-05

## Bối cảnh

Keyword, SERP, GSC, LLM và WordPress phụ thuộc dịch vụ ngoài, credential, quota và network. Trả fixture hoặc số 0 như dữ liệu thật khi connector chưa sẵn sàng làm sai quyết định SEO và che khuất lỗi vận hành.

## Quyết định

1. Mỗi connector trả `ConnectorStatus`: `active`, `degraded`, `not_configured` hoặc `unavailable`.
2. Metric không lấy được giữ `null`; collection và UI không suy diễn suggestion thành search volume.
3. Tác vụ provider/crawler được ghi vào `operation_jobs`; cost unit được kiểm tra trước khi gọi provider.
4. Raw response hoặc snapshot được lưu bất biến trong `provider_artifacts` cùng SHA-256 checksum.
5. Domain event được ghi vào `outbox_events` để chuẩn bị cho worker/reconciliation.
6. LLM không cấu hình hoặc lỗi được fallback sang template có `generationMode=template` và connector status rõ ràng.
7. WordPress không cấu hình/lỗi không được tạo remote ID/URL giả; publish trực tiếp vẫn phải qua workflow approval.
8. Google Trends alpha báo `unavailable` cho tới khi có quyền và API contract chính thức; chỉ có API key không đủ để báo active.

## Hệ quả

- UI có thể phân biệt “không có dữ liệu” với giá trị bằng 0.
- Audit trail đủ để điều tra nguồn, quota và raw artifact của mỗi lần chạy.
- Bản local vẫn dùng execution trong process; production cần distributed worker, lease/retry/dead-letter và outbox dispatcher.
- Credential chỉ đi qua biến môi trường và không được lưu trong MongoDB hoặc commit vào Git.
