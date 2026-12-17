# Hupuna SEO

Hệ điều hành SEO theo luồng khép kín: nghiên cứu từ khóa và đối thủ, lập chiến lược, tạo brief/nội dung, duyệt bằng quality gate, xuất bản và đo lường để cải thiện lần sau.

## Trạng thái triển khai

Repository đã có vertical slice full-stack chạy thật với MongoDB local:

- Next.js 16 web app với 10 khu vực: Overview, Research, Competitors, Strategy, Content Studio, Review, Publishing, Performance, Site Audit và Operations/Tích hợp.
- Keyword Explorer hợp nhất 7 nguồn discovery: Google web, YouTube, News, Shopping, DuckDuckGo, Bing và Wikipedia; retry lỗi tạm thời, lưu provenance vào MongoDB, có bookmark, saved-only, filter nâng cao, quản lý cột, CSV và gửi keyword sang Strategy.
- Search volume chạy theo waterfall 8 nguồn: Google Ads, Keyword Tool Pro, Keywords Everywhere, DataForSEO, Semrush, SE Ranking, Ahrefs và Keyword Tool Guest MCP. Guest MCP miễn phí cho tối đa 5 hàng cached; keyword không có metric vẫn giữ `null`.
- Competitors chạy SERP analysis, tự nhận diện search competitor và tính Strong/Weak/Missing/Untapped keyword gap.
- Performance đồng bộ Search Analytics query/page từ Google Search Console; tính click, impression, CTR, average position và near-win.
- Site Audit crawl website public cùng origin, chặn private IP/redirect không an toàn và kiểm tra HTTP, metadata, H1, canonical, noindex, thin content, image alt và response time.
- Strategy tạo content item idempotent; Content Studio, Review và Publishing Operations đọc MongoDB và chuyển trạng thái qua state machine/quality gate phía server.
- AI brief tạo 1–5 kịch bản qua OpenAI-compatible gateway; khi chưa có credential dùng template có nhãn rõ. Reviewer feedback được lưu và đưa vào lần tạo sau; feedback điểm thấp sinh rule candidate.
- WordPress connector tạo draft hoặc publish thật qua REST API, chỉ cho item đã qua trạng thái phê duyệt phù hợp.
- Operations lưu job, quota/cost usage, raw provider artifact có SHA-256 và transactional outbox; giao diện hiển thị trạng thái 20 connector và lịch sử job.
- NestJS API có response envelope, request ID, demo identity phía server, tenant scope và health check MongoDB.
- Contracts dùng chung với Zod; MongoDB Node.js driver, đặc tả OpenAPI và ADR.
- Provider fixture chỉ bật khi đặt `PROVIDER_FIXTURE_ENABLED=true` và toàn bộ nguồn discovery đều lỗi; không dùng persistence giả.

Core flow Research → Strategy → Content → Review → Publishing và các vertical slice Competitors/Performance/Site Audit đã chạy thật. Việc kích hoạt dữ liệu trả phí hoặc tài khoản sở hữu vẫn cần secret hợp lệ; production auth, distributed worker/retry và Google Trends alpha không được giả lập trong bản local này.

## Công nghệ

- Node.js 22, pnpm workspace
- Next.js 16 + React 19 + TypeScript 6
- Tailwind CSS 4, TanStack Query/Table, React Hook Form, Zod
- NestJS 12
- Zod contracts, MongoDB 8.x local
- Vitest và Playwright smoke test

## Chạy local

Yêu cầu Node.js `>=22.22.3`, pnpm `>=10.28.2` và MongoDB đang chạy tại `127.0.0.1:27017`.

```powershell
pnpm install
Copy-Item .env.example .env
pnpm dev
```

Web chạy tại `http://localhost:3000`, API tại `http://localhost:4100/api/v1`, database mặc định là `hupuna_seo`. API tự đọc `.env` ở root monorepo bằng loader có sẵn của Node.js 22; file này bị Git bỏ qua để không lộ secret.

Các lệnh chính:

```powershell
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm quality
```

`NEXT_PUBLIC_DEMO_MODE=false` buộc web gọi API thật. `DEMO_MODE=true` ở API chỉ bật demo identity; state vẫn luôn lưu trong MongoDB. Google/DuckDuckGo suggestion và crawler chạy không cần credential. Không commit secret hoặc file `.env`.

| Connector                  | Biến môi trường                                                                    | Hành vi khi chưa cấu hình                                           |
| -------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Google Ads Keyword Planner | `GOOGLE_ADS_DEVELOPER_TOKEN`, OAuth client/refresh token, `GOOGLE_ADS_CUSTOMER_ID` | Chuyển sang nguồn tiếp theo trong waterfall                         |
| Keyword Tool Guest MCP     | Không cần secret; `KEYWORD_TOOL_GUEST_ENABLED=true`                                | Tối đa 5 metric cached, có rate limit                               |
| Keyword Tool Pro           | `KEYWORD_TOOL_API_KEY`                                                             | Chuyển sang nguồn tiếp theo trong waterfall                         |
| Keywords Everywhere        | `KEYWORDS_EVERYWHERE_API_KEY`                                                      | Chuyển sang DataForSEO/Semrush/Guest                                |
| DataForSEO Keywords + SERP | `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD`                                          | Giữ metric `null`, SERP trống, trả `not_configured`                 |
| Semrush Keywords v4        | `SEMRUSH_API_KEY`, `SEMRUSH_MAX_KEYWORDS_PER_RUN`                                  | Chuyển sang Guest MCP; mặc định giới hạn 10 keyword/run             |
| SE Ranking Keywords        | `SERANKING_API_KEY`, `SERANKING_MAX_KEYWORDS_PER_RUN`                              | Chuyển sang Ahrefs/Guest; mặc định giới hạn 500 keyword/run         |
| Ahrefs Keywords Explorer   | `AHREFS_API_KEY`, `AHREFS_MAX_KEYWORDS_PER_RUN`                                    | Chuyển sang Guest MCP; mặc định giới hạn 50 keyword/run             |
| Google Search Console      | `GSC_ACCESS_TOKEN`, `GSC_SITE_URL`                                                 | Snapshot rỗng có trạng thái, không dùng demo                        |
| LLM gateway                | `LLM_API_URL`, `LLM_API_KEY`, `LLM_MODEL`                                          | Dùng template và ghi `generationMode=template`                      |
| WordPress                  | `WORDPRESS_URL`, `WORDPRESS_USERNAME`, `WORDPRESS_APP_PASSWORD`                    | Không tạo remote ID/URL giả                                         |
| Google Trends alpha        | `GOOGLE_TRENDS_API_KEY`                                                            | Luôn báo `unavailable` cho đến khi có API contract/quyền alpha thật |

## API hiện có

- `GET /api/v1/health`
- `GET /api/v1/dashboard`
- `POST /api/v1/research/runs`
- `GET /api/v1/research/runs/:id`
- `POST /api/v1/competitors/analyze`
- `GET /api/v1/competitors/latest`
- `POST /api/v1/performance/sync`
- `GET /api/v1/performance/latest`
- `POST /api/v1/site-audit/runs`
- `GET /api/v1/site-audit/latest`
- `POST /api/v1/strategy/keyword-selection`
- `GET /api/v1/workflow/items?page=1&pageSize=20`
- `POST /api/v1/workflow/items`
- `POST /api/v1/workflow/items/:id/transition`
- `POST /api/v1/automation/content/:id/briefs`
- `GET /api/v1/automation/content/:id/briefs/latest`
- `POST /api/v1/automation/content/:id/feedback`
- `POST /api/v1/publishing/items/:id/wordpress`
- `GET /api/v1/publishing/items/:id/latest`
- `GET /api/v1/operations`

API chỉ nhận identity/workspace từ auth context phía server. Client không được tự truyền `workspaceId` để scope dữ liệu.

## Cấu trúc

```text
apps/
  api/                 NestJS modular monolith
  web/                 Next.js App Router
packages/
  contracts/           Zod schema, types, demo fixtures, state machine
docs/
  adr/                 Architecture Decision Records
  api/openapi.yaml     API contract
  architecture/        Data model và ranh giới hệ thống
```

## Kiểm thử

Unit tests kiểm tra state machine, keyword filtering/grouping, provider mapping/error, crawler SSRF guard, LLM fallback, WordPress, transition/quality gate và tenant isolation. Integration test dùng MongoDB database riêng để kiểm tra Research → Strategy → Workflow, operations ledger, persistence, idempotency, quota và tenant isolation. Smoke test kiểm tra API, toàn bộ route, Keyword Explorer, bookmark/filter/column manager, competitor no-config, Site Audit live, Content Studio, desktop/mobile và browser console.

Khi API và web production build đang chạy, có thể chạy:

```powershell
python apps/web/e2e/smoke.py
```

Screenshot cục bộ được lưu ở `tmp/e2e/` và không được commit.

## Tài liệu dự án

- [Đề án tích hợp 4 mã nguồn SEO](./De_an_SEO_4_ma_nguon.md)
- [Phân tích sản phẩm và kế hoạch triển khai](./KE_HOACH_SAN_PHAM_HUPUNA_SEO.md)
- [Technical Blueprint v3](./SEO-Intelligence-Platform-Technical-Blueprint-v3.md)
- [ADR index](./docs/adr/README.md)
- [Data model](./docs/architecture/data-model.md)
- [OpenAPI](./docs/api/openapi.yaml)
- [Public keyword discovery integration reference](./docs/integrations/public-suggestion-endpoints.md)
- [Google Ads Keyword Planner connector](./docs/integrations/google-ads-keyword-planner.md)
- [Search volume provider waterfall](./docs/integrations/volume-provider-waterfall.md)
- [Báo cáo xác minh 2026-12-05](./docs/verification/2026-12-05.md)
- [Báo cáo xác minh Google Ads volume 2026-12-06](./docs/verification/2026-12-06.md)
- [Báo cáo xác minh bộ lọc và metric provider 2026-12-07](./docs/verification/2026-12-07.md)
- Bản gốc Word: `De_an_SEO_4_ma_nguon.docx`

## Nguyên tắc sản phẩm

- Không sao chép toàn bộ Semrush; ưu tiên workflow SEO/Content thực dụng cho đội Việt Nam.
- Mọi metric phải có nguồn, thời điểm, thị trường, phương pháp và confidence.
- AI tạo phương án; con người chịu trách nhiệm tính đúng đắn và quyết định xuất bản.
- Feedback chỉ tạo rule candidate; SEO Lead phải duyệt trước khi AI áp dụng lại.
- WordPress là connector xuất bản đầu tiên; mặc định tạo draft và luôn có reconciliation.
