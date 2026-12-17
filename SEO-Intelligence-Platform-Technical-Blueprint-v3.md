# SEO Intelligence Platform — Technical Blueprint v3.0

> Kiến trúc, công nghệ, cấu trúc repository, dữ liệu, API, bảo mật, vận hành và lộ trình triển khai
> Phiên bản 3.0 | 05/12/2026 | Thay thế v2.0 | Trạng thái: đề xuất, chờ owner duyệt các ADR gắn nhãn **[CẦN DUYỆT]**

---

## 0. Về tài liệu

**Mục đích.** Thiết kế chuẩn và hướng dẫn triển khai nền tảng SEO intelligence cho thị trường Việt Nam, tương đương về nhóm chức năng với các bộ công cụ SEO thương mại (Semrush, Ahrefs...). Tài liệu đủ chi tiết để nhóm dev khởi tạo repo ở Sprint 0 và code theo từng sprint.

**Giới hạn.**
- Không giả định biết mã nguồn, API nội bộ, thuật toán hay schema của Semrush. Dự án dùng giao diện, thương hiệu, công thức và dữ liệu được cấp quyền riêng.
- Đây là thiết kế đề xuất, chưa phải repo chạy được, chưa có benchmark.
- Các phiên bản đánh dấu *Đề xuất* phải được pin và kiểm tra tương thích ở Sprint 0.

### 0.1 Nguyên tắc nền tảng

1. **Dữ liệu là sản phẩm.** Code không khó; nguồn dữ liệu, quyền sử dụng, độ tươi mới là phần đắt và quyết định chất lượng.
2. **Mọi chỉ số có provenance:** nguồn, loại (`measured` / `estimated` / `derived`), kỳ, thời điểm thu thập, phiên bản mô hình, trạng thái.
3. **Không số liệu bịa.** Thiếu dữ liệu là `null` kèm `dataStatus`, không bao giờ là `0`. AI/LLM không được sinh volume, CPC, KD.
4. **Tuân thủ giấy phép nhà cung cấp và pháp luật** (đặc biệt Luật Bảo vệ dữ liệu cá nhân 2025) ngay từ thiết kế.
5. **Modular monolith trước, microservice khi có số đo.** Chỉ tách khi có bằng chứng về tải, đội ngũ hoặc cô lập lỗi.
6. **Mọi quyết định lớn có ADR** trong `docs/adr/`.
7. **Chất lượng tự động hóa:** CI chặn merge nếu lỗi type, lint, test, contract, bảo mật, ranh giới module.
8. **Thiết kế gốc.** Không sao chép logo, artwork, HTML/CSS, layout, công thức độc quyền của bên thứ ba.
9. **Dựng lại được.** Cache, search index, ClickHouse đều dựng lại từ PostgreSQL.
10. **Secure by default.** Deny by default ở RBAC, RLS, egress, CORS.

### 0.2 Quy ước nhãn xác minh

| Nhãn | Ý nghĩa |
|---|---|
| **Đã xác minh 05/12/2026** | Đã đối chiếu nguồn chính thức/uy tín vào ngày viết |
| **Đề xuất** | Hợp lý nhưng chưa kiểm tra phiên bản hiện hành; pin phiên bản + ghi ADR ở Sprint 0 |
| **CẦN DUYỆT** | Ảnh hưởng ngân sách, pháp lý hoặc phạm vi; owner xác nhận trước khi làm |

### 0.3 Thay đổi so với v2.0

| Hạng mục | v2.0 | v3.0 | Lý do |
|---|---|---|---|
| Cấu trúc repo | Mô tả tóm tắt | Cây thư mục đầy đủ đến cấp file | Dev khởi tạo ngay |
| Schema | Mô tả lời | DDL PostgreSQL chi tiết + RLS + index | Chuẩn hóa dữ liệu |
| Provider | Nhắc tên | Interface adapter, error taxonomy, budget ledger | Triển khai đúng ngay từ đầu |
| API | Nhắc chung | Danh sách endpoint, phân trang, lỗi RFC 9457 | Hợp đồng rõ |
| Vận hành | Bảng công nghệ | Compose, env, CI pipeline, SLO, runbook | Chạy thật |
| Domain package | Có nhắc | Quy tắc phụ thuộc kiểm tự động | Tránh worker phụ thuộc ngược API |
| Mô hình KD | Chưa có | Mô hình minh bạch, có version, ghi rõ là ước lượng | Không giả công thức Semrush |

---

## 1. Tổng hợp công nghệ chuẩn

### 1.1 Bảng chốt stack

| Lớp | Công nghệ | Phiên bản | Xác minh |
|---|---|---|---|
| Runtime | Node.js LTS | 26 | Đã xác minh 05/12/2026 (Node 26 LTS từ 10/2026; Node 24 Maintenance từ 11/2026) |
| Ngôn ngữ | TypeScript strict | 6.x | Đã xác minh (chưa dùng TS 7 vì NestJS CLI) |
| Package manager | pnpm (khóa qua `packageManager`) | mới nhất ổn định | Đề xuất |
| Monorepo | Turborepo | mới nhất ổn định | Đề xuất |
| Web | Next.js (App Router) + React | 16.4.x / 19 | Đã xác minh |
| UI | Tailwind CSS v4 + shadcn/ui (Radix) | v4 | Đề xuất |
| Data fetching | TanStack Query v5 | 5.x | Đề xuất |
| Bảng | TanStack Table v8 + TanStack Virtual | 8.x | Đề xuất |
| URL state | nuqs | mới nhất | Đề xuất |
| Form | React Hook Form + Zod | — | Đề xuất |
| Biểu đồ | Apache ECharts (import theo module) | 5.x | Đề xuất |
| i18n | next-intl | mới nhất | Đề xuất |
| API | NestJS (Fastify adapter) | 12 | Đã xác minh (phát hành 27/08/2026) |
| Validation | Zod 4 qua Standard Schema | 4.x | Đề xuất |
| Contract | OpenAPI 3.1 sinh từ schema | 3.1 | Đề xuất |
| ORM | Drizzle ORM + drizzle-kit | mới nhất | Đề xuất |
| DB chính | PostgreSQL | 18.x (18.7 hiện hành) | Đã xác minh |
| DB phân tích | ClickHouse (LTS) | giai đoạn 2 | Đề xuất |
| Search | OpenSearch (MVP: PG `pg_trgm` + `unaccent`) | 3.x | Đã xác minh |
| Cache/Queue | Valkey + BullMQ | 9 | Đã xác minh (Valkey BSD-3) |
| Auth | Better Auth (OIDC, tự host); Keycloak nếu cần SAML/SCIM | — | **CẦN DUYỆT** |
| Crawl | Crawlee + undici + Cheerio + robots-parser; Playwright khi cần JS | — | Đề xuất |
| NLP | Python 3.12+, FastAPI, uv, underthesea/VnCoreNLP | — | Đề xuất |
| Email | Resend hoặc Amazon SES + React Email | — | Đề xuất |
| Object storage | S3-compatible (S3/R2; dev: MinIO/Garage) | — | Đề xuất |
| Observability | OpenTelemetry, Prometheus, Grafana, Loki, Tempo, Sentry | — | Đề xuất |
| Test | Vitest, Supertest, Testcontainers, MSW, Playwright, axe-core, k6, Schemathesis | — | Đề xuất |
| CI/CD | GitLab CI (job tương đương GitHub Actions) | — | Đề xuất |
| IaC | OpenTofu hoặc Terraform | — | Đề xuất |
| Container | Docker, Compose (dev/staging) | — | Đề xuất |
| Secret | SOPS + age (repo), Vault/Cloud secrets manager (prod) | — | Đề xuất |
| Bảo mật CI | Trivy, gitleaks, Semgrep, OSV-Scanner, CycloneDX SBOM | — | Đề xuất |
| Dependency | Renovate | — | Đề xuất |

### 1.2 Nguyên tắc chọn công nghệ

- Ưu tiên giấy phép mở rõ ràng (BSD/MIT/Apache); với Redis, dùng Valkey hoặc Redis 8 (AGPL) và ghi ADR.
- Một công cụ cho một việc: **một** test runner (Vitest), **một** hệ UI (Tailwind + shadcn), **một** nguồn schema (Zod).
- Công nghệ nặng (ClickHouse, OpenSearch, NLP service, Kubernetes) chỉ bật theo ngưỡng đo được (mục 17).

---

## 2. Quyết định kiến trúc (ADR)

| ADR | Quyết định | Lựa chọn | Thay thế | Xem lại khi |
|---|---|---|---|---|
| 001 | Nhà cung cấp dữ liệu **[CẦN DUYỆT]** | Google Ads API + DataForSEO; MVP: 1 adapter thật + 1 fixture | Nhà cung cấp SERP/backlink khác | Giá/điều khoản đổi; cần độ phủ mới |
| 002 | Kiến trúc | Modular monolith + worker riêng | Microservices | Nhiều đội độc lập; cần scale riêng module đã đo |
| 003 | DB giao dịch **[CẦN DUYỆT]** | PostgreSQL 18 | MongoDB 8 (replica set) | Đội không có kinh nghiệm SQL |
| 004 | DB phân tích | ClickHouse từ giai đoạn 2 | PG phân vùng | Metric/SERP history vượt ~50–100 triệu dòng hoặc query tổng hợp chậm |
| 005 | Tìm kiếm | MVP: PG `pg_trgm`+`unaccent`; sau: OpenSearch 3.x | Meilisearch, Typesense | Cần aggregation lớn / k-NN |
| 006 | Queue/cache | BullMQ trên Valkey 9 | Redis 8, Temporal | Workflow nhiều bước dài ngày |
| 007 | Validation/contract | Zod 4 + OpenAPI 3.1 sinh từ schema | class-validator | — |
| 008 | UI | Tailwind v4 + shadcn/ui, thiết kế gốc | Ant Design, MUI | Cần bộ component dựng sẵn |
| 009 | Multi-tenancy | 1 schema, `workspace_id`, RLS | Schema/DB riêng mỗi tenant | Khách doanh nghiệp cần cô lập vật lý |
| 010 | Sự kiện nội bộ | Transactional outbox, poller `FOR UPDATE SKIP LOCKED` | Debezium + Kafka | Nhiều consumer độc lập, thông lượng rất cao |
| 011 | Xác thực **[CẦN DUYỆT]** | Better Auth OIDC tự host; Keycloak nếu SSO DN | Clerk, WorkOS | Có yêu cầu SAML, SCIM |
| 012 | Triển khai | Docker; Compose dev/staging; prod managed hoặc K8s sau benchmark | K8s từ đầu | Cần autoscaling theo hàng đợi |
| 013 | Observability | OpenTelemetry + Prom/Grafana/Loki/Tempo + Sentry | Datadog, New Relic | Ngân sách/nhân lực vận hành |
| 014 | Monorepo | pnpm + Turborepo | Nx | Cần generator, boundary nâng cao |
| 015 | NLP VN | FastAPI riêng, bật khi cần; tách từ ở tầng ứng dụng | Plugin tokenizer OpenSearch | Cần embedding/intent bằng model |
| 016 | Dữ liệu cá nhân **[CẦN DUYỆT]** | Không thu thập dữ liệu cá nhân người tìm kiếm; dữ liệu tài khoản tối thiểu; DPIA | — | Thêm tính năng thu thập hành vi |
| 017 | Lỗi API | RFC 9457 `application/problem+json` | Mã lỗi tự do | — |
| 018 | ID | UUIDv7 (`uuidv7()` của PG 18) | bigserial, ULID | — |
| 019 | Tiền tệ/đơn vị | Tiền lưu theo `numeric` + mã tiền tệ; CPC micros | float | — |
| 020 | Versioning API | `/v1` trong đường dẫn; deprecate có `Sunset` header | Header version | — |

**Vì sao PostgreSQL thay MongoDB (ADR-003).** Outbox, đặt chỗ ngân sách provider, idempotency cần transaction đa bản ghi; ràng buộc unique/khóa ngoại là bản chất quan hệ; RLS chặn IDOR ngay ở DB; `jsonb` giữ tính linh hoạt; PG 18 có `uuidv7()`, `pg_trgm`, `unaccent` đủ cho MVP tìm kiếm tiếng Việt không dấu. Nếu owner giữ MongoDB: bắt buộc replica set (1 node cho dev), transaction cho outbox, tự cô lập tenant ở tầng app.

---

## 3. Phạm vi sản phẩm

### 3.1 Module chức năng

| Mức | Module | Điều kiện nghiệm thu |
|---|---|---|
| P0 | Authentication + Workspace | Đăng nhập; vai trò owner/admin/editor/viewer; quota theo workspace; project theo domain + thị trường; kiểm soát quyền phía server |
| P0 | Keyword Explorer | Seed, quốc gia, ngôn ngữ; broad/phrase/exact/related/question; include/exclude; Volume, KD, CPC, Intent, Trend; sort, filter, cursor, group, export |
| P0 | Keyword Overview | Số liệu, biểu đồ lịch sử, SERP snapshot, từ khóa liên quan, provenance, trạng thái thiếu dữ liệu |
| P0 | Keyword Lists | Lưu, thêm, xóa, tag, ghi chú, xuất CSV/XLSX, chống trùng |
| P0 | Provider + Admin | Quota, chi phí, freshness, lỗi job, retry, cấu hình nguồn |
| P1 | Position Tracking | Bộ từ khóa theo quốc gia/thiết bị/vị trí; snapshot; thay đổi; visibility; báo cáo lịch |
| P1 | Domain Overview | Từ khóa xếp hạng, trang top, đối thủ từ SERP đã thu thập; ghi rõ phạm vi độ phủ |
| P1 | Keyword Gap | Tối đa 5 domain: missing/weak/strong/shared; cùng thị trường và thời điểm |
| P1 | Site Audit | Crawl domain được phép: status, redirect, canonical, robots, noindex, title, meta, sitemap, broken link |
| P2 | Backlink Analytics | Referring domain, link mới/mất, anchor, dofollow/nofollow; dữ liệu provider được cấp quyền |
| P2 | Content Planner | Cluster theo intent + SERP, outline, content gap; không bịa số liệu |
| P2 | Reporting + Alerts | Dashboard, báo cáo định kỳ, email, cảnh báo đổi rank/audit |
| P3 | Advanced Analytics | Personalized difficulty, mô hình traffic, dữ liệu quảng cáo, mở rộng quốc gia |

> Không cam kết độ phủ toàn cầu, clickstream, backlink graph hay traffic analytics ngang Semrush ở MVP. Đó là sản phẩm dữ liệu cần vốn và quyền dữ liệu lớn.

### 3.2 Yêu cầu phi chức năng

| Nhóm | Mục tiêu | Kiểm chứng |
|---|---|---|
| Khả dụng | API 99,9%/tháng ở production | SLO + cảnh báo burn rate |
| Độ trễ | Search p95 < 800 ms, index nóng 100 nghìn từ khóa, 20 user đồng thời (cache hit, không tính fetch provider) | k6 staging |
| Mở rộng | Catalog 10 triệu từ khóa là mục tiêu dài hạn; đo trước khi cam kết | Benchmark theo giai đoạn |
| Độ tươi | Volume theo kỳ tháng của nguồn; rank theo lịch dự án; mọi metric hiển thị ngày thu thập | Trạng thái fresh/stale |
| Bảo mật | OWASP ASVS L2 + API Security Top 10 | Checklist, test xuyên tenant, SAST, DAST |
| Truy cập | WCAG 2.2 AA luồng chính | axe-core CI, test bàn phím |
| Hiệu năng web | LCP < 2,5 s; INP < 200 ms; CLS < 0,1 (p75) | Lighthouse CI, RUM |
| Khôi phục | RPO ≤ 5 phút, RTO ≤ 1 giờ cho DB chính | Diễn tập hằng quý |
| Ngôn ngữ | UI tiếng Việt, chuỗi trong i18n | next-intl |
| Trình duyệt | 2 bản ổn định mới nhất Chrome, Edge, Safari, Firefox | Playwright |

### 3.3 Ngoài phạm vi MVP

Thanh toán/hóa đơn, API công khai cho bên thứ ba, app di động gốc, white-label, đa ngôn ngữ ngoài Việt/Anh, độ phủ toàn cầu.

---

## 4. Kiến trúc hệ thống

### 4.1 Sơ đồ container

```
                         ┌─────────────────────────┐
   Trình duyệt ────────► │  Caddy/Nginx (TLS, WAF) │
                         └───────────┬─────────────┘
                     ┌───────────────┴────────────────┐
                     ▼                                ▼
              ┌─────────────┐   REST /v1       ┌──────────────┐
              │  Web (Next) │ ───────────────► │ API (NestJS) │
              └─────────────┘                  └──────┬───────┘
                                                      │ tạo job (BullMQ)
                         ┌────────────────────────────┼───────────────┐
                         ▼                            ▼               ▼
                  ┌────────────┐              ┌──────────────┐  ┌───────────┐
                  │ PostgreSQL │◄─────────────│ Worker (Node)│  │ Valkey 9  │
                  │ 18 (+RLS)  │  upsert+     └──────┬───────┘  │ cache/queue│
                  └─────┬──────┘  outbox             │          └───────────┘
                        │ outbox poller               ▼
                        ▼                      ┌──────────────┐
                 ┌─────────────┐               │ Providers    │ Google Ads,
                 │ OpenSearch  │               │ (adapters)   │ DataForSEO...
                 │ ClickHouse  │ (giai đoạn 2) └──────────────┘
                 └─────────────┘
        Crawler (Crawlee) ── egress kiểm soát ──► Internet
        NLP (FastAPI) ◄── gọi từ worker khi cần
        OTel Collector ──► Prometheus / Loki / Tempo / Grafana / Sentry
```

### 4.2 Container và trách nhiệm

| Container | Công nghệ | Trách nhiệm | Mở rộng |
|---|---|---|---|
| web | Next.js 16, React 19 | UI, SSR trang công khai, BFF mỏng | Nhiều replica, stateless |
| api | NestJS 12 + Fastify | REST v1, auth, RBAC, validate, tạo job, đọc dữ liệu | Nhiều replica, stateless |
| worker | Node 26 + BullMQ | Gọi provider, chuẩn hóa, upsert, tính metric, export, sync index | Theo độ dài hàng đợi |
| crawler | Crawlee (+Playwright) | Site Audit trong mạng egress bị kiểm soát | Theo job, cô lập |
| nlp | FastAPI | Tách từ, embedding, intent (khi cần) | Theo nhu cầu |
| postgres | PG 18 | Nguồn chân lý | Primary + replica đọc |
| clickhouse | LTS | Chuỗi thời gian lớn | Giai đoạn 2 |
| opensearch | 3.x | Index tìm kiếm, aggregation (dựng lại được) | Theo shard |
| valkey | 9 | Cache, BullMQ, rate limit | Sentinel/managed |
| object storage | S3-compatible | Export, artifact | Managed |

### 4.3 Bounded context

Mỗi module NestJS sở hữu bảng riêng, chỉ giao tiếp qua service interface công khai hoặc sự kiện. **Không** truy cập bảng của module khác.

| Module | Sở hữu | Phụ thuộc |
|---|---|---|
| identity | users, sessions, memberships | — |
| workspaces | workspaces, plans, quotas | identity |
| projects | projects, domains, markets | workspaces |
| catalog | keywords, keyword_metrics, keyword_relations | providers (qua sự kiện) |
| lists | keyword_lists, keyword_list_items | catalog, workspaces |
| providers | provider_accounts, provider_usage, budget_ledger | — |
| research | research_jobs, ingestion_runs | providers, catalog |
| serp | serp_snapshots, serp_results | providers |
| ranks | rank_targets, ranks | serp, projects |
| domains | domain_metrics, domain_keywords | serp |
| audit | audit_runs, audit_pages, audit_issues | projects |
| exports | exports | các module đọc |
| usage | usage_events, quota_counters | workspaces, providers |
| admin | audit_logs, feature_flags | tất cả |

### 4.4 Luồng dữ liệu

**Đọc.** Browser → API (xác thực, RBAC, `SET LOCAL app.workspace_id`) → cache Valkey → (miss) OpenSearch/PG → JSON kèm `dataStatus`, `refreshAllowed`.

**Làm giàu dữ liệu.**
1. `GET` chỉ trả dữ liệu hiện có, **không bao giờ** gọi provider tốn phí.
2. Muốn dữ liệu mới: `POST /v1/research-jobs` + `Idempotency-Key`.
3. API kiểm tra quota, **đặt chỗ ngân sách provider nguyên tử**, tạo job, đẩy BullMQ, trả `202` + `jobId`.
4. Worker gọi adapter → chuẩn hóa → upsert + ghi outbox **trong một transaction PG**.
5. Outbox poller cập nhật OpenSearch, xóa cache, phát sự kiện.
6. Tiến độ về client qua SSE hoặc polling có backoff.

**Quy tắc.** Payload thô chỉ lưu khi giấy phép cho phép (mặc định: metadata, checksum, request id). Secret provider không bao giờ xuống frontend.

### 4.5 Tenancy

| Loại dữ liệu | Ví dụ | Truy cập |
|---|---|---|
| Danh mục dùng chung | keywords, metric theo thị trường | Chia sẻ giữa workspace chỉ khi giấy phép provider cho phép; nếu không, nhân bản theo workspace |
| Dữ liệu riêng | projects, lists, rank targets, audit | Luôn có `workspace_id`, bắt buộc qua RLS |
| Dữ liệu hệ thống | cấu hình provider, flag | Chỉ vai trò system admin |

Mọi truy vấn app chạy trong transaction có `SET LOCAL app.workspace_id`. User DB của app **không** superuser, **không** `BYPASSRLS`.

### 4.6 Môi trường

| Môi trường | Mục đích | Dữ liệu | Hạ tầng |
|---|---|---|---|
| local | Phát triển | Fixture gắn nhãn DEMO | Docker Compose |
| ci | Test tự động | Fixture, Testcontainers | Runner CI |
| staging | Tích hợp, benchmark, UAT | Provider thật hạn mức thấp | Production thu nhỏ |
| production | Người dùng thật | Provider thật theo ngân sách | Managed/K8s |

Mỗi môi trường có secret, DB, tài khoản provider riêng. **Fixture adapter phải từ chối chạy ở production** (kiểm tra khi boot).

---

## 5. Cấu trúc repository

```
seo-platform/
├── apps/
│   ├── web/                          # Next.js 16
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── (marketing)/      # trang công khai, SSR
│   │   │   │   ├── (auth)/           # login, callback
│   │   │   │   └── (app)/            # sau đăng nhập
│   │   │   │       ├── [workspace]/
│   │   │   │       │   ├── keywords/           # explorer, overview
│   │   │   │       │   ├── lists/
│   │   │   │       │   ├── projects/[projectId]/{tracking,domain,gap,audit}
│   │   │   │       │   ├── reports/
│   │   │   │       │   └── settings/{members,usage,billing-placeholder}
│   │   │   │       └── admin/                  # provider, jobs, flags
│   │   │   ├── features/             # theo nghiệp vụ: components + hooks + api client
│   │   │   ├── lib/                  # api-client, query-client, format, i18n
│   │   │   ├── messages/{vi,en}.json
│   │   │   └── styles/globals.css    # token Tailwind v4
│   │   ├── e2e/                      # Playwright
│   │   ├── .storybook/
│   │   └── next.config.ts
│   ├── api/                          # NestJS 12
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── common/               # guards, interceptors, filters(problem+json), pipes
│   │   │   ├── config/               # env schema (Zod), loader
│   │   │   ├── modules/
│   │   │   │   ├── identity/  workspaces/  projects/  catalog/  lists/
│   │   │   │   ├── providers/  research/  serp/  ranks/  domains/
│   │   │   │   ├── audit/  exports/  usage/  admin/  health/
│   │   │   │   └── <module>/{<m>.controller.ts, <m>.service.ts, <m>.repository.ts, <m>.module.ts, dto/, events/}
│   │   │   └── infra/                # db, queue, cache, search, storage, mailer
│   │   └── test/{integration,e2e,contract}/
│   ├── worker/                       # BullMQ processors
│   │   └── src/{main.ts, processors/, schedulers/, outbox/, exporters/}
│   ├── crawler/                      # Crawlee
│   │   └── src/{main.ts, policies/(robots,ssrf,rate), extractors/, rules/}
│   └── nlp/                          # Python FastAPI (bật khi cần)
│       ├── app/{main.py, routers/, models/}
│       ├── tests/
│       └── pyproject.toml
├── packages/
│   ├── contracts/                    # Zod schema + type dùng chung web/api/worker
│   │   └── src/{keywords, lists, jobs, providers, errors, pagination, index.ts}
│   ├── domain/                       # logic thuần, KHÔNG phụ thuộc framework/IO
│   │   └── src/
│   │       ├── keyword/{normalize.ts, fold-vi.ts, tokenize.ts}
│   │       ├── difficulty/{model-v1.ts, explain.ts}
│   │       ├── intent/{rules.ts, classify.ts}
│   │       ├── quota/{reserve.ts, policy.ts}
│   │       ├── metrics/{provenance.ts, status.ts, trend.ts}
│   │       └── errors.ts
│   ├── db/                           # Drizzle schema, migrations, RLS, seed
│   │   ├── src/{schema/, rls/, client.ts, tx.ts}
│   │   └── migrations/
│   ├── providers/                    # adapter nhà cung cấp
│   │   └── src/{port.ts, google-ads/, dataforseo/, fixture/, registry.ts, errors.ts}
│   ├── search/                       # OpenSearch + PG search adapter
│   │   └── src/{port.ts, pg/, opensearch/{mappings/, indexer.ts, query-builder.ts}}
│   ├── queue/                        # tên queue, payload schema, option retry
│   ├── ui/                           # shadcn components, design token
│   ├── config/                       # tsconfig, eslint, prettier, vitest base
│   ├── observability/                # OTel setup, pino, metric helper
│   └── testing/                      # factory, fixture, helper Testcontainers
├── docs/
│   ├── adr/{0001-...md}
│   ├── architecture/{c4/, data-model.md}
│   ├── runbooks/{provider-outage.md, queue-backlog.md, db-failover.md, secret-rotation.md}
│   ├── security/{threat-model.md, dpia.md}
│   └── api/openapi.json              # sinh tự động
├── infra/
│   ├── compose/{compose.yaml, compose.staging.yaml}
│   ├── docker/{web.Dockerfile, api.Dockerfile, worker.Dockerfile, crawler.Dockerfile, nlp.Dockerfile}
│   ├── terraform/{modules/, envs/{staging,production}}
│   └── observability/{otel-collector.yaml, prometheus/, grafana/dashboards/, alerts/}
├── scripts/{bootstrap.sh, gen-openapi.ts, check-boundaries.ts}
├── .gitlab-ci.yml
├── .github/                          # tùy chọn nếu dùng GitHub
├── turbo.json
├── pnpm-workspace.yaml
├── package.json                      # packageManager khóa phiên bản
├── eslint.config.mjs
├── lefthook.yml
├── commitlint.config.cjs
├── renovate.json
├── .env.example
├── SECURITY.md  CONTRIBUTING.md  CODEOWNERS  README.md
```

### 5.1 Quy tắc phụ thuộc (kiểm tự động bằng `eslint-plugin-boundaries` + `scripts/check-boundaries.ts`)

```
apps/web      → contracts, ui, observability
apps/api      → contracts, domain, db, providers, search, queue, observability
apps/worker   → contracts, domain, db, providers, search, queue, observability
apps/crawler  → contracts, domain, queue, observability
packages/domain     → (không gì ngoài thư viện thuần)
packages/contracts  → zod
packages/db         → contracts
packages/providers  → contracts, domain
packages/search     → contracts, domain
```

Cấm: `apps/*` import nhau; `domain` import `db`/`nestjs`/`next`; module A truy cập repository của module B (qua service interface hoặc sự kiện).

### 5.2 Quy ước code

- Đặt tên file `kebab-case`; class `PascalCase`; hằng `SCREAMING_SNAKE`.
- Mỗi controller chỉ gọi service; service chứa nghiệp vụ; repository chỉ truy cập DB.
- Mọi input qua Zod schema trong `packages/contracts`; không dùng `any`.
- Lỗi nghiệp vụ là class trong `domain/errors.ts`, filter chuyển thành `problem+json`.
- Commit theo Conventional Commits; PR nhỏ, có owner trong `CODEOWNERS`.

---

## 6. Mô hình dữ liệu (PostgreSQL 18)

### 6.1 Quy ước

- Khóa chính `uuid DEFAULT uuidv7()`.
- Mọi bảng có `created_at timestamptz`, `updated_at timestamptz`; bảng tenant có `workspace_id uuid NOT NULL`.
- Xóa mềm bằng `deleted_at` ở bảng người dùng quản lý (projects, lists).
- Metric thiếu: cột giá trị `NULL` + cột `status`; **cấm** ghi 0 thay cho thiếu.
- CPC lưu `cpc_micros bigint` + `currency char(3)`.

### 6.2 DDL cốt lõi (rút gọn)

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE member_role AS ENUM ('owner','admin','editor','viewer');
CREATE TYPE metric_status AS ENUM ('ok','missing','stale','unsupported','error');
CREATE TYPE metric_kind   AS ENUM ('measured','estimated','derived');
CREATE TYPE job_status    AS ENUM ('queued','running','succeeded','failed','cancelled','dead');

-- identity / workspace
CREATE TABLE workspaces (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  name text NOT NULL,
  plan text NOT NULL DEFAULT 'free',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE memberships (
  workspace_id uuid NOT NULL REFERENCES workspaces(id),
  user_id uuid NOT NULL,
  role member_role NOT NULL,
  PRIMARY KEY (workspace_id, user_id)
);

-- catalog
CREATE TABLE keywords (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  workspace_id uuid,                         -- NULL nếu dùng chung được phép
  text text NOT NULL,
  normalized text NOT NULL,                  -- lowercase, NFC, gộp khoảng trắng
  folded text NOT NULL,                      -- bỏ dấu
  tokens text[] NOT NULL DEFAULT '{}',       -- tách từ tiếng Việt
  language char(2) NOT NULL,
  UNIQUE (workspace_id, language, normalized)
);
CREATE INDEX keywords_folded_trgm ON keywords USING gin (folded gin_trgm_ops);
CREATE INDEX keywords_tokens_gin  ON keywords USING gin (tokens);

CREATE TABLE keyword_metrics (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  keyword_id uuid NOT NULL REFERENCES keywords(id),
  market char(2) NOT NULL,                   -- VN
  source text NOT NULL,                      -- google_ads, dataforseo...
  period date NOT NULL,                      -- đầu tháng của kỳ
  volume integer,        volume_status metric_status NOT NULL,
  cpc_micros bigint,     currency char(3),   cpc_status metric_status NOT NULL,
  competition numeric(4,3),
  kd smallint CHECK (kd BETWEEN 0 AND 100),  kd_status metric_status NOT NULL,
  kd_model_version text,
  kind metric_kind NOT NULL,
  collected_at timestamptz NOT NULL,
  request_id text, payload_checksum text,
  UNIQUE (keyword_id, market, source, period)
);

-- providers & ngân sách
CREATE TABLE provider_accounts (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  provider text NOT NULL, label text NOT NULL,
  monthly_budget_micros bigint NOT NULL, enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE budget_ledger (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  provider_account_id uuid NOT NULL REFERENCES provider_accounts(id),
  job_id uuid, kind text NOT NULL,           -- reserve | settle | release
  amount_micros bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- jobs
CREATE TABLE research_jobs (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id),
  requested_by uuid NOT NULL,
  idempotency_key text NOT NULL,
  request_hash text NOT NULL,
  params jsonb NOT NULL,
  status job_status NOT NULL DEFAULT 'queued',
  progress smallint NOT NULL DEFAULT 0,
  error jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, idempotency_key)
);

-- outbox
CREATE TABLE outbox (
  id bigserial PRIMARY KEY,
  aggregate text NOT NULL, aggregate_id uuid NOT NULL,
  type text NOT NULL, payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz, attempts int NOT NULL DEFAULT 0
);
CREATE INDEX outbox_pending ON outbox (id) WHERE processed_at IS NULL;

-- lists
CREATE TABLE keyword_lists (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id),
  name text NOT NULL, deleted_at timestamptz
);
CREATE TABLE keyword_list_items (
  list_id uuid NOT NULL REFERENCES keyword_lists(id),
  keyword_id uuid NOT NULL REFERENCES keywords(id),
  tags text[] NOT NULL DEFAULT '{}', note text,
  PRIMARY KEY (list_id, keyword_id)
);

-- SERP & rank
CREATE TABLE serp_snapshots (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  keyword_id uuid NOT NULL, market char(2) NOT NULL, device text NOT NULL,
  location text, source text NOT NULL, collected_at timestamptz NOT NULL,
  features jsonb
);
CREATE TABLE serp_results (
  snapshot_id uuid NOT NULL REFERENCES serp_snapshots(id),
  position smallint NOT NULL, url text NOT NULL, domain text NOT NULL,
  title text, result_type text NOT NULL,
  PRIMARY KEY (snapshot_id, position)
);

-- audit log hệ thống
CREATE TABLE audit_logs (
  id bigserial PRIMARY KEY, workspace_id uuid, actor_id uuid,
  action text NOT NULL, target text, meta jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
```

### 6.3 RLS mẫu

```sql
ALTER TABLE keyword_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE keyword_lists FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON keyword_lists
  USING (workspace_id = current_setting('app.workspace_id', true)::uuid)
  WITH CHECK (workspace_id = current_setting('app.workspace_id', true)::uuid);
```

Áp dụng tương tự cho `research_jobs`, `projects`, `rank_targets`, `audit_*`, `exports`, `usage_events`. Test tự động: user workspace A **không** đọc/ghi được dữ liệu workspace B (kể cả khi bỏ kiểm tra ở API).

### 6.4 Migration

- Drizzle-kit sinh migration; review bắt buộc; **expand → migrate → contract** cho thay đổi phá vỡ.
- Không migration khóa bảng lớn; dùng `CREATE INDEX CONCURRENTLY`.
- Mỗi migration có test trên bản sao dữ liệu staging trước khi lên production.

---

## 7. API

### 7.1 Quy ước

- Base: `/v1`; JSON; thời gian ISO 8601 UTC; ID UUIDv7.
- Phân trang **cursor** (`?cursor=&limit=`), trả `nextCursor`; giới hạn `limit` tối đa 100.
- Lọc/sắp xếp có whitelist cột; không nhận tên cột tự do.
- Lỗi theo **RFC 9457**: `{ type, title, status, detail, instance, code, traceId, errors[] }`.
- `Idempotency-Key` bắt buộc với `POST` tốn phí; trả lại kết quả cũ nếu cùng key + cùng hash.
- Header: `X-Request-Id`, `RateLimit-*`, `Sunset` khi deprecate.

### 7.2 Endpoint chính

| Nhóm | Phương thức & đường dẫn | Ghi chú |
|---|---|---|
| Auth | `GET /v1/me` | Hồ sơ + workspace |
| Workspace | `GET/POST /v1/workspaces`, `GET /v1/workspaces/:id/members`, `POST .../invitations` | RBAC |
| Project | `GET/POST /v1/projects`, `GET/PATCH/DELETE /v1/projects/:id` | |
| Keyword | `GET /v1/keywords/search` | Tìm trong catalog hiện có |
| | `GET /v1/keywords/:id` | Overview + provenance |
| | `GET /v1/keywords/:id/history` | Chuỗi theo kỳ |
| | `GET /v1/keywords/:id/serp` | Snapshot gần nhất |
| | `GET /v1/keywords/:id/related` | |
| Research | `POST /v1/research-jobs` | 202 + `jobId`, tốn quota |
| | `GET /v1/research-jobs/:id`, `GET .../events` (SSE), `POST .../cancel` | |
| Lists | `GET/POST /v1/lists`, `POST /v1/lists/:id/items`, `DELETE /v1/lists/:id/items/:keywordId` | |
| Export | `POST /v1/exports`, `GET /v1/exports/:id` | URL ký ngắn hạn |
| Tracking | `GET/POST /v1/projects/:id/rank-targets`, `GET .../ranks` | P1 |
| Domain | `GET /v1/domains/:domain/overview`, `.../keywords` | P1 |
| Gap | `POST /v1/gap-analyses` | P1 |
| Audit | `POST /v1/projects/:id/audits`, `GET /v1/audits/:id/issues` | P1 |
| Usage | `GET /v1/usage` | Quota còn lại |
| Admin | `GET /v1/admin/providers`, `.../jobs`, `POST .../jobs/:id/retry`, `PATCH .../flags` | System admin |
| Ops | `GET /healthz`, `GET /readyz` | Không cần auth |

### 7.3 Dạng metric trả về

```json
{
  "volume": { "value": 1900, "status": "ok", "kind": "measured",
              "source": "google_ads", "period": "2026-11-01",
              "collectedAt": "2026-12-01T03:12:00Z", "freshness": "fresh" },
  "kd":     { "value": null, "status": "missing", "kind": null,
              "source": null, "modelVersion": null }
}
```

UI hiển thị `null` là "Chưa có dữ liệu", **không** vẽ 0.

---

## 8. Provider adapter

### 8.1 Port

```ts
export interface KeywordProvider {
  readonly id: string;
  readonly capabilities: ReadonlySet<'keyword_ideas'|'keyword_metrics'|'serp'|'backlinks'>;
  estimateCost(req: ProviderRequest): CostEstimate;            // micros + currency
  fetchKeywordMetrics(req: MetricsRequest, ctx: CallContext): Promise<ProviderResult<RawMetrics>>;
  fetchSerp(req: SerpRequest, ctx: CallContext): Promise<ProviderResult<RawSerp>>;
}
```

### 8.2 Quy tắc

- Adapter trả **dữ liệu thô đã gắn nguồn**; chuẩn hóa nằm ở `domain`.
- Phân loại lỗi: `RateLimited`, `QuotaExhausted`, `AuthFailed`, `BadRequest`, `Transient`, `Unsupported` → quy định retry/không retry.
- Timeout, circuit breaker, retry theo exponential backoff + jitter; tối đa N lần rồi vào `dead`.
- **Budget reservation:** trước khi enqueue, `reserve` số tiền ước tính trong ledger (transaction, kiểm tra tổng còn); sau khi xong `settle` chênh lệch; lỗi/hủy `release`.
- Fixture adapter dữ liệu gắn `DEMO`, từ chối khi `NODE_ENV=production`.
- Hợp đồng mỗi adapter có test với bản ghi phản hồi (VCR) và test hợp đồng chung (`providers/testing`).

---

## 9. Job pipeline & độ tin cậy

```
POST research-jobs ─► quota check ─► budget reserve ─► insert job ─► BullMQ add
                                                                   │
Worker: lock job ─► call provider ─► normalize ─► TX{ upsert metrics + outbox } ─► settle budget
                                                                   │
Outbox poller (SKIP LOCKED) ─► index OpenSearch ─► invalidate cache ─► publish event
```

- **Idempotent**: job id làm khóa; upsert theo unique `(keyword, market, source, period)`.
- **Retry**: backoff + jitter; lỗi không retry được vào dead-letter, hiện ở Admin.
- **Outbox** bảo đảm "ghi DB" và "sự kiện" không lệch; poller lặp lại an toàn (consumer idempotent).
- **Giới hạn đồng thời** theo provider và theo workspace (tránh một tenant chiếm hết).
- **Hủy job**: cờ cancel kiểm tra giữa các bước; release ngân sách chưa dùng.
- **Lịch**: scheduler cho refresh rank, báo cáo; có `jobId` ổn định để tránh trùng lịch.

---

## 10. Tìm kiếm & tiếng Việt

- **MVP:** PostgreSQL `pg_trgm` trên `folded` (bỏ dấu), `tokens` GIN cho khớp từ. Đủ cho catalog nhỏ đến trung bình.
- **Giai đoạn sau:** OpenSearch 3.x. Mapping có `text` (analyzer chuẩn), `folded` (không dấu), `tokens` (keyword array). Tách từ tiếng Việt thực hiện **ở tầng ứng dụng** (underthesea/VnCoreNLP) rồi lưu `tokens`, khớp với mô hình dữ liệu; ghi rõ trong ADR-015.
- **Chuẩn hóa:** NFC, lowercase, gộp khoảng trắng, xử lý dấu thanh đặt khác vị trí (`hòa`/`hoà`).
- **Bộ test tiếng Việt riêng:** từ ghép, không dấu ↔ có dấu, viết tắt, từ mượn; đo precision/recall trước khi chọn tokenizer.
- Index có thể **dựng lại** từ PG bằng job `reindex` (alias swap, không downtime).

---

## 11. Mô hình ước lượng & phân loại (minh bạch)

### 11.1 Keyword Difficulty

- Là **mô hình ước lượng nội bộ**, không phải công thức của bên thứ ba. Gắn `kd_model_version` và `kind = estimated`.
- Đầu vào gợi ý (cần dữ liệu thật): sức mạnh domain/trang trong top 10 từ SERP đã thu thập, số referring domain (nếu có dữ liệu backlink được cấp quyền), tính năng SERP, độ thương mại.
- Thiếu đầu vào cốt lõi → `kd = null`, `kd_status = 'missing'`. **Không** nội suy bằng LLM.
- Có `explain()` trả các thành phần đóng góp để UI giải thích; hiệu chỉnh bằng tập gán nhãn.

### 11.2 Search Intent

- Giai đoạn 1: luật (từ khóa dấu hiệu "mua", "giá", "cách", "là gì", "review"...) trong `domain/intent`.
- Giai đoạn 2: phân loại theo SERP features + embedding đa ngôn ngữ (BGE-M3/multilingual-e5) ở dịch vụ NLP; đánh giá bằng tập gán nhãn; hiển thị độ tin cậy.

### 11.3 Cluster

Cluster theo độ giao nhau URL top SERP + tương đồng embedding; kết quả có `algorithmVersion`.

---

## 12. Frontend

### 12.1 Kiến trúc

- Server Components cho trang công khai; trang ứng dụng chủ yếu client với TanStack Query.
- `features/<name>`: `components/`, `hooks/`, `api.ts`, `schema.ts` (dùng `contracts`).
- Filter/sort/page lưu trong URL bằng `nuqs` → chia sẻ link.
- Bảng dense: TanStack Table + Virtual, cột tùy chỉnh, sticky header, chọn nhiều, thao tác hàng loạt.
- Biểu đồ ECharts lazy-load; `null` tạo khoảng trống, không vẽ 0.
- Mọi trạng thái: loading skeleton, empty, error (hiển thị `traceId`), stale (badge ngày thu thập).

### 12.2 Design system

- Token trong CSS (`@theme`): màu, spacing, radius, typography; chế độ sáng/tối.
- Component trong `packages/ui`, có story + test truy cập.
- Font Be Vietnam Pro hoặc Inter (subset tiếng Việt), tự host qua `next/font`.
- Thiết kế gốc: không dùng logo, màu thương hiệu, layout sao chép của sản phẩm khác.

### 12.3 UX nguyên tắc

Mục tiêu đơn giản và nhanh: tìm từ khóa ≤ 2 thao tác; kết quả có sẵn hiển thị ngay, làm giàu chạy nền kèm tiến độ; không chặn UI khi job chạy.

### 12.4 Hiệu năng & truy cập

- Ngân sách: JS ban đầu theo route, LCP < 2,5 s, INP < 200 ms, CLS < 0,1.
- WCAG 2.2 AA: focus rõ, điều hướng bàn phím, tương phản, `aria-live` cho tiến độ job.
- `axe-core` chạy trong Storybook và Playwright.

---

## 13. Bảo mật

### 13.1 Xác thực & phân quyền

- OIDC (Better Auth); cookie `HttpOnly`, `Secure`, `SameSite=Lax`; CSRF token cho thao tác ghi dùng cookie.
- RBAC kiểm tra ở API **và** RLS ở DB (hai lớp). Test xuyên tenant bắt buộc.
- MFA cho admin; phiên có thời hạn, thu hồi được; log đăng nhập.

### 13.2 Ứng dụng

| Rủi ro | Biện pháp |
|---|---|
| IDOR/BOLA | RLS + kiểm tra sở hữu; test tự động |
| Injection | Query tham số hóa (Drizzle); whitelist cột sort/filter |
| CSV/XLSX injection | Tiền tố `'` cho ô bắt đầu bằng `= + - @` khi export |
| SSRF (crawler) | Chặn IP nội bộ/metadata/link-local, kiểm tra lại sau redirect và DNS, egress firewall, giới hạn kích thước/thời gian |
| Lạm dụng quota/chi phí | Reservation nguyên tử, rate limit theo user/tenant, idempotency |
| XSS | CSP nghiêm, escape mặc định, sanitize nội dung từ crawl |
| Secret lộ | gitleaks, không commit secret, che trong log/Sentry |
| Chuỗi cung ứng | Renovate, OSV-Scanner, SBOM CycloneDX, ghim digest image |
| Brute force | Rate limit đăng nhập, khóa tạm |
| Upload/Export | URL ký ngắn hạn, bucket riêng tư, mã hóa |

### 13.3 Header & hạ tầng

`helmet`, HSTS, CSP, `X-Content-Type-Options`, CORS whitelist, container chạy non-root, filesystem read-only khi được, tách mạng crawler.

### 13.4 Pháp lý dữ liệu **[CẦN DUYỆT]**

- Luật 91/2025/QH15 và Nghị định 356/2025/NĐ-CP (hiệu lực 01/01/2026; thay Nghị định 13/2023): thực hiện DPIA, ghi nhận căn cứ xử lý, quyền chủ thể dữ liệu, thông báo sự cố.
- ADR-016: không thu thập dữ liệu cá nhân người tìm kiếm; dữ liệu tài khoản tối thiểu; thời hạn lưu trữ và xóa theo yêu cầu.
- Kiểm tra điều khoản provider về lưu trữ, phân phối, hiển thị lại dữ liệu trước khi dùng.
- Crawler tôn trọng `robots.txt`, chỉ crawl domain người dùng xác minh sở hữu.

---

## 14. Observability & vận hành

### 14.1 Tín hiệu

- **Log:** pino JSON, `traceId`, `workspaceId`, che secret → Loki.
- **Metric:** Prometheus (RED cho API; độ dài/độ trễ hàng đợi; chi phí provider; tỉ lệ cache hit).
- **Trace:** OpenTelemetry xuyên web → api → worker → provider → DB → Tempo.
- **Lỗi:** Sentry (che dữ liệu nhạy cảm).

### 14.2 SLO & cảnh báo

| SLO | Mục tiêu | Cảnh báo |
|---|---|---|
| Khả dụng API | 99,9%/tháng | Burn rate nhanh/chậm |
| Độ trễ đọc | p95 < 800 ms | Vượt 10 phút |
| Job thành công | ≥ 99% (trừ lỗi provider) | Tỉ lệ dead tăng |
| Độ trễ hàng đợi | p95 < 60 s cho job tương tác | Backlog tăng |
| Chi phí provider | ≤ 90% ngân sách tháng | Ngưỡng 70/90/100% |
| Độ tươi dữ liệu | Không quá hạn kỳ | Nguồn ngừng cập nhật |

### 14.3 Sao lưu & khôi phục

- PG: WAL archiving + base backup, PITR; RPO ≤ 5 phút, RTO ≤ 1 giờ; **diễn tập hằng quý**.
- Object storage: versioning + lifecycle. OpenSearch/ClickHouse/cache: dựng lại từ PG.

### 14.4 Runbook (trong `docs/runbooks/`)

Provider outage, queue backlog, DB failover, secret rotation, reindex, rollback migration, sự cố rò rỉ dữ liệu.

---

## 15. Kiểm thử

| Tầng | Công cụ | Nội dung |
|---|---|---|
| Unit | Vitest | `domain` (normalize, KD, intent, quota) — độ phủ cao |
| Integration | Vitest + Supertest + Testcontainers | API + PG + Valkey thật; test RLS, outbox, idempotency |
| Contract | Schemathesis + test adapter | OpenAPI fuzz; adapter với VCR |
| Component | Storybook + Vitest | UI + axe-core |
| E2E | Playwright | Luồng: đăng nhập → tìm → job → list → export |
| Tải | k6 | Search p95, hàng đợi, 20 user đồng thời |
| Bảo mật | Semgrep, Trivy, gitleaks, OSV, DAST | Trong CI + định kỳ |
| Tenant | Bộ test xuyên tenant | Bắt buộc pass mới merge |

Dữ liệu test: factory trong `packages/testing`; fixture gắn `DEMO`.

---

## 16. CI/CD

### 16.1 Pipeline

```
lint → typecheck → unit → build (turbo cache) → integration (Testcontainers)
     → contract (OpenAPI diff, Schemathesis) → security (Semgrep/Trivy/gitleaks/OSV/SBOM)
     → e2e (Playwright) → image build + scan + ký → deploy staging → smoke + k6 → (duyệt tay) → production
```

### 16.2 Quy tắc

- Merge request bắt buộc: CI xanh, review CODEOWNERS, kiểm tra ranh giới module, OpenAPI diff không phá vỡ (hoặc có bước bump version).
- Image: build đa tầng, non-root, ghim digest, quét lỗ hổng, sinh SBOM, ký.
- Triển khai: rolling/blue-green; migration chạy trước theo expand→contract; rollback có kịch bản.
- Feature flag cho tính năng chưa hoàn thiện; luôn có kill-switch cho provider.

---

## 17. Hạ tầng & chuyển giai đoạn

### 17.1 Docker Compose (dev) — rút gọn

```yaml
services:
  postgres:
    image: postgres:18
    environment: { POSTGRES_PASSWORD: dev, POSTGRES_DB: seo }
    ports: ["5432:5432"]
    volumes: [pgdata:/var/lib/postgresql]
  pgbouncer:
    image: edoburu/pgbouncer
    depends_on: [postgres]
  valkey:
    image: valkey/valkey:9
    ports: ["6379:6379"]
  opensearch:            # bật bằng profile "search"
    image: opensearchproject/opensearch:3
    profiles: ["search"]
    environment: { discovery.type: single-node, DISABLE_SECURITY_PLUGIN: "true" }
  minio:
    image: minio/minio
    command: server /data --console-address ":9001"
  otel-collector:
    image: otel/opentelemetry-collector-contrib
  mailpit:
    image: axllent/mailpit
volumes: { pgdata: {} }
```

> Pin phiên bản/digest cụ thể ở Sprint 0. Trên dev, tạo user DB ứng dụng **không** superuser để RLS có hiệu lực.

### 17.2 Biến môi trường (`.env.example`, validate bằng Zod khi boot)

```
NODE_ENV=development
DATABASE_URL=postgres://app:...@localhost:5432/seo
VALKEY_URL=redis://localhost:6379
OPENSEARCH_URL=http://localhost:9200
S3_ENDPOINT= S3_BUCKET= S3_ACCESS_KEY= S3_SECRET_KEY=
AUTH_OIDC_ISSUER= AUTH_CLIENT_ID= AUTH_CLIENT_SECRET= SESSION_SECRET=
GOOGLE_ADS_* DATAFORSEO_LOGIN= DATAFORSEO_PASSWORD=
PROVIDER_FIXTURE_ENABLED=true            # production phải false
OTEL_EXPORTER_OTLP_ENDPOINT= SENTRY_DSN=
```

Thiếu hoặc sai biến → ứng dụng **không khởi động**.

### 17.3 Ngưỡng chuyển giai đoạn

| Thành phần | Bật khi |
|---|---|
| OpenSearch | Search PG p95 vượt mục tiêu hoặc cần aggregation/facet lớn |
| ClickHouse | `keyword_metrics`/SERP/rank history vượt ~50–100 triệu dòng hoặc query tổng hợp chậm |
| Dịch vụ NLP | Cần embedding/intent bằng model |
| Kubernetes | Cần autoscale theo hàng đợi hoặc nhiều dịch vụ độc lập |
| Tách service | Có số đo tải/đội/cô lập lỗi rõ ràng (ADR-002) |
| Read replica PG | CPU/IO đọc chạm ngưỡng ở production |

---

## 18. Lộ trình

| Sprint | Mục tiêu | Kết quả bàn giao |
|---|---|---|
| 0 | Nền tảng | Monorepo, CI, Compose, pin phiên bản, ADR 001–020, kiểm ranh giới, auth khung, RLS khung, skeleton observability |
| 1 | Catalog + Search MVP | Schema keywords/metrics, normalize tiếng Việt, search PG, UI Explorer (fixture), provenance hiển thị |
| 2 | Research job | Provider port, 1 adapter thật + fixture, budget ledger, outbox, SSE tiến độ, idempotency |
| 3 | Overview + Lists | Keyword Overview, lịch sử, SERP snapshot, lists, export CSV/XLSX an toàn |
| 4 | Admin + Hardening | Admin provider/job, quota/usage, test xuyên tenant, k6, bảo mật, tài liệu vận hành → **MVP** |
| 5–6 | Position Tracking | Rank targets, lịch, thay đổi, báo cáo |
| 7 | Domain Overview + Gap | Từ SERP đã thu thập, phạm vi độ phủ rõ |
| 8–9 | Site Audit | Crawler, rule, issue, SSRF hardening |
| 10+ | Backlink, Content, Alerts | Theo nguồn dữ liệu được cấp quyền |

**Definition of Done mỗi hạng mục:** có test (unit + tích hợp), qua CI bảo mật, có tài liệu/ADR nếu đổi kiến trúc, có metric + log + cảnh báo cần thiết, truy cập được (axe), không phá vỡ OpenAPI, đã review.

---

## 19. Rủi ro & giảm thiểu

| Rủi ro | Mức | Giảm thiểu |
|---|---|---|
| Chi phí provider vượt kiểm soát | Cao | Budget ledger, reserve, cảnh báo 70/90/100%, kill-switch |
| Giấy phép dữ liệu hạn chế lưu/phân phối | Cao | Rà điều khoản (ADR-001), nhân bản theo workspace, không lưu payload thô |
| Dữ liệu thiếu/bịa làm mất niềm tin | Cao | `null` + status, provenance, cấm LLM sinh số |
| Rò rỉ xuyên tenant | Cao | RLS + test xuyên tenant bắt buộc |
| Tuân thủ dữ liệu cá nhân | Trung bình | DPIA, ADR-016, thu thập tối thiểu |
| SSRF/crawler bị lạm dụng | Trung bình | Egress firewall, xác minh sở hữu domain |
| Độ khó tiếng Việt trong search | Trung bình | Tách từ tầng app, bộ test riêng |
| Phụ thuộc phiên bản mới (Node 26, Nest 12, TS 6) | Trung bình | Pin, kiểm tương thích Sprint 0, theo dõi vá bảo mật |
| Over-engineering sớm | Trung bình | Ngưỡng bật thành phần (mục 17.3) |
| Phụ thuộc một nhà cung cấp | Trung bình | Port/adapter, fixture, ít nhất 2 adapter |

---

## 20. Mẫu ADR (`docs/adr/NNNN-tieu-de.md`)

```
# ADR-NNNN: <Tiêu đề>
- Trạng thái: đề xuất | chấp nhận | thay thế bởi ADR-XXXX
- Ngày: YYYY-MM-DD   Người quyết định: <tên>
## Bối cảnh
## Quyết định
## Phương án đã xem xét
## Hệ quả (tích cực / tiêu cực / rủi ro)
## Điều kiện xem lại
```

**Backlog ADR cần viết ở Sprint 0:** 001 provider, 003 PostgreSQL, 006 Valkey/Redis, 009 RLS, 011 auth, 015 NLP/tách từ, 016 dữ liệu cá nhân, 017 problem+json, và ADR chọn phiên bản Node 26 (kèm kiểm tra tương thích Next/Nest).

---

## 21. Việc cần owner quyết định ngay

1. Duyệt **ADR-003** (PostgreSQL thay MongoDB).
2. Chọn và ký hợp đồng provider (**ADR-001**): Google Ads API + DataForSEO, hạn mức staging.
3. Chọn auth (**ADR-011**): Better Auth hay Keycloak/managed.
4. Duyệt chính sách dữ liệu cá nhân và DPIA (**ADR-016**).
5. Xác nhận ngân sách provider tháng và ngưỡng cảnh báo.
6. Xác nhận nền tảng Git/CI (GitLab hay GitHub).

---

## Phụ lục A. Checklist Sprint 0

- [ ] Khởi tạo monorepo pnpm + Turborepo, pin `packageManager`, Node 26 (`.nvmrc`/`engines`)
- [ ] `packages/config` (tsconfig strict, eslint flat, prettier, vitest base)
- [ ] `eslint-plugin-boundaries` + `check-boundaries.ts` chạy trong CI
- [ ] Compose: postgres 18 (user app không superuser), valkey 9, minio, otel, mailpit
- [ ] Drizzle + migration đầu tiên + RLS khung + test xuyên tenant mẫu
- [ ] NestJS 12 skeleton: config Zod, filter problem+json, health, OTel, pino
- [ ] Next.js 16 skeleton: Tailwind v4 token, shadcn, next-intl, TanStack Query
- [ ] Worker skeleton: BullMQ, outbox poller `SKIP LOCKED`
- [ ] Provider port + fixture adapter (từ chối ở production)
- [ ] CI đầy đủ (mục 16.1) chạy xanh trên repo trống
- [ ] ADR 001–020 bản nháp, Renovate, lefthook, commitlint, CODEOWNERS
- [ ] Tài liệu `README`, `CONTRIBUTING`, `SECURITY`, runbook khung

## Phụ lục B. Từ điển trạng thái dữ liệu

| `status` | Nghĩa | UI |
|---|---|---|
| `ok` | Có dữ liệu, còn tươi | Hiển thị bình thường |
| `stale` | Có nhưng quá kỳ | Badge "Cũ" + ngày thu thập |
| `missing` | Nguồn không có/chưa lấy | "Chưa có dữ liệu" |
| `unsupported` | Nguồn không hỗ trợ thị trường/loại | "Không hỗ trợ" |
| `error` | Lỗi khi lấy | "Lỗi", nút thử lại nếu được phép |
