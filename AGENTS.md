# Hupuna SEO Engineering Rules

Các quy tắc này áp dụng cho toàn bộ repository. Chúng được chắt lọc từ Lifetex Engineering Reference và Hupuna SaleWork Architecture, sau đó điều chỉnh cho miền nghiệp vụ SEO.

## Thứ tự triển khai bắt buộc

1. Chốt yêu cầu, ADR, data model và API contract.
2. Cập nhật schema/contract dùng chung.
3. Triển khai domain/service backend.
4. Triển khai service/query/UI frontend.
5. Viết unit, integration và E2E test tương ứng.
6. Chạy typecheck, lint, test và build trước khi bàn giao.

## Quy tắc code

- TypeScript strict; không thêm `any` hoặc type assertion tùy tiện.
- Một file tối đa 300 dòng; controller tối đa 150 dòng.
- `apps/web/src/app` chỉ chứa route/layout; logic nghiệp vụ ở `features`.
- Backend controller mỏng; business rule ở service/domain.
- Không hardcode URL, secret, status hoặc giới hạn nghiệp vụ.
- Endpoint list phải có pagination; tác vụ nặng trả `jobId` và chạy async.
- Response API theo envelope: `success`, `statusCode`, `data`, `meta`, `timestamp`, `path`, `requestId`.

## Multi-tenant và dữ liệu SEO

- `workspaceId` chỉ lấy từ identity đã xác thực, không tin body/query của client.
- Mọi query/update/delete tenant-scoped phải lọc theo `workspaceId`.
- Metric phải có `source`, `metricType`, `fetchedAt`, market và confidence.
- `null` nghĩa là chưa có dữ liệu; không thay bằng `0`.
- Không gọi autocomplete/Trends/GSC impressions là Google search volume.
- Raw provider artifact là bất biến và có checksum/version.

## Content workflow

- Mọi chuyển trạng thái phải đi qua state machine trong `@hupuna/contracts`.
- Approval gắn với đúng content version; sửa version làm approval cũ mất hiệu lực.
- AI output phải lưu prompt/model/rule/evidence version.
- Mặc định publish dạng draft; publish trực tiếp cần policy và approval hợp lệ.

## Frontend và accessibility

- Mọi data view có đủ loading, error, empty và data state.
- Semantic HTML, keyboard navigation, focus visible và WCAG 2.2 AA.
- Server Component mặc định; chỉ dùng Client Component khi có tương tác/browser API.
- Tôn trọng `prefers-reduced-motion`; không dùng màu là tín hiệu duy nhất.

## Definition of Done

- Typecheck và lint không lỗi.
- Coverage business logic tối thiểu 80%.
- Test có success, edge/error và tenant/security case.
- Không lộ secret/PII trong log hoặc response.
- `.env.example`, ADR/OpenAPI và README được cập nhật khi thay đổi contract.

