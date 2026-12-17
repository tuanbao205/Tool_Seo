# PHÂN TÍCH SẢN PHẨM VÀ KẾ HOẠCH TRIỂN KHAI HUPUNA SEO

**Phiên bản:** 1.0  
**Ngày phân tích:** 04/12/2026  
**Trạng thái:** Product/Technical Blueprint trước khi phát triển  
**Tài liệu nền:** `De_an_SEO_4_ma_nguon.md`

---

## 1. Kết luận điều hành

Hupuna SEO nên được xây như một **hệ điều hành quy trình SEO và Content có kiểm soát**, không phải bản sao đầy đủ của Semrush và cũng không chỉ là một công cụ sinh bài bằng AI.

Vòng lặp sản phẩm cốt lõi:

```text
Nghiên cứu → Phân tích đối thủ → Ưu tiên cơ hội → Cluster/Topical map
    → Brief/Outline → Nhiều kịch bản AI → Biên tập → Duyệt
    → Xuất bản → Đo lường → Học từ phản hồi → Tối ưu vòng tiếp theo
```

Ba giá trị khác biệt nên tập trung:

1. **Dữ liệu minh bạch:** không biến Trends, autocomplete hoặc impressions thành search volume giả; mọi metric có provenance và confidence.
2. **Workflow dành cho đội SEO Việt Nam:** xử lý tiếng Việt, phân quyền người nghiên cứu/người viết/người duyệt, scorecard và audit trail rõ ràng.
3. **AI có quản trị:** AI tạo nhiều phương án và rút kinh nghiệm từ feedback có cấu trúc; không tự học mù, không tự xuất bản khi chưa qua gate.

Phạm vi MVP nên kết thúc tại: **keyword/competitor research → cluster → brief → 3 kịch bản → draft → review → xuất bản WordPress dạng draft → đo lường GSC**. Rank tracking quy mô lớn, backlink database, AI visibility đa nền tảng và nhiều CMS nên làm sau khi vòng lặp trên vận hành ổn định.

---

## 2. Tôi hiểu yêu cầu sản phẩm như thế nào

### 2.1 Người dùng chính

| Vai trò | Mục tiêu |
|---|---|
| Owner/Admin | Quản lý workspace, chi phí, nguồn dữ liệu, quyền và chính sách xuất bản |
| SEO Lead/Strategist | Nghiên cứu thị trường, đối thủ, cluster, topical map và ưu tiên backlog |
| Content Planner | Chuyển cơ hội SEO thành brief, outline và tiêu chuẩn nghiệm thu |
| Writer/AI Operator | Tạo kịch bản, viết/chỉnh sửa nội dung và xử lý yêu cầu sửa |
| Reviewer/Editor | Chấm điểm, comment theo đoạn, kiểm chứng và phê duyệt |
| Publisher | Kiểm tra bản xem trước, lịch đăng và kết quả đồng bộ CMS |
| Viewer/Client | Xem tiến độ, báo cáo và lịch sử thay đổi, không sửa dữ liệu |

### 2.2 Đầu vào và đầu ra

**Đầu vào:** domain của dự án, seed keywords, đối thủ biết trước, thị trường/ngôn ngữ/địa phương, dữ liệu GSC/Bing/Ads, sitemap, SERP snapshots, brand guideline, sản phẩm/dịch vụ, mục tiêu chuyển đổi và feedback của reviewer.

**Đầu ra:** bộ từ khóa có nguồn, đối thủ SEO thực tế, keyword gap, cluster, topical map, opportunity backlog, content brief, outline có version, nhiều kịch bản, bài viết đã duyệt, bản ghi xuất bản, dữ liệu hiệu suất và các rule/prompt được cải thiện.

### 2.3 Không thuộc MVP

- Không xây database backlink toàn web tương đương Semrush/Ahrefs.
- Không cam kết Google volume, CPC hoặc KD nếu không có nguồn hợp lệ.
- Không crawl hoặc scrape vượt robots.txt/điều khoản nguồn, không né CAPTCHA.
- Không tự động xuất bản hàng loạt nội dung chưa được người có quyền duyệt.
- Không fine-tune model ngay từ đầu; chưa có đủ dữ liệu sạch để việc này an toàn và có ý nghĩa.

---

## 3. Kết quả nghiên cứu sản phẩm tham chiếu

### 3.1 Bài học từ SonaTools

Trang công khai của SonaTools trình bày chuỗi chức năng: Keyword Explorer, Keyword Grouping theo search intent, Market Analyst, Outline Content, Rewrite Content và Rank Checker. Đây là một flow gọn, phù hợp SEO team Việt Nam: **research → grouping → market/competitor → outline → content → rank**.

Điểm nên học:

- Điều hướng theo công việc, không theo cấu trúc kỹ thuật.
- Grouping và outline nằm sát nghiên cứu từ khóa, giảm thao tác xuất/nhập file.
- Market Analyst thể hiện “trọng lượng” đối thủ trong thị trường từ khóa.

Điểm cần làm tốt hơn:

- Bổ sung provenance cho metric và giải thích cách tính.
- Có workflow nhiều vai trò, versioning, approval gate và audit log.
- Đóng vòng bằng publishing, đo lường, feedback learning.

Lưu ý: `app.sonatools.io` là ứng dụng cần phiên đăng nhập và không công khai đầy đủ nội dung để phân tích tự động. Phân tích này dựa trên website/tài liệu công khai, không giả định các màn hình nội bộ chưa quan sát được.

### 3.2 Bài học từ Semrush

Các workflow quan trọng cần tham khảo, không sao chép giao diện:

| Semrush workflow | Bài học áp dụng |
|---|---|
| Organic Rankings/Competitors | Đối thủ SEO được xác định từ mức giao nhau của bộ từ khóa, không chỉ từ danh sách doanh nghiệp cùng ngành |
| Keyword Gap | Phân loại Shared, Missing, Weak, Strong, Untapped, Unique để biến dữ liệu thành hành động |
| Keyword Strategy Builder | Từ seed tạo topic, pillar page, subpage; cho phép nhìn dạng cây và bảng |
| SEO Content Template | Brief phải dựa trên bằng chứng SERP, không chỉ prompt chung chung |
| SEO Writing Assistant | Chấm riêng SEO, readability, originality và tone thay vì một điểm tổng mơ hồ |
| Site Audit/Position Tracking | Sau xuất bản cần quay lại kiểm tra kỹ thuật và hiệu suất |

Hupuna SEO không nên đuổi theo số lượng tool của Semrush. Lợi thế cạnh tranh phải là **quy trình liên tục, dễ kiểm soát, hỗ trợ tiếng Việt và AI learning minh bạch**.

### 3.3 Đánh giá bốn mã nguồn được đề xuất

| Mã nguồn | Có thể tận dụng | Giới hạn/rủi ro | Quyết định đề xuất |
|---|---|---|---|
| UpgradeSEO | UI/workflow tham khảo; keyword, competitor, rank, audit, MCP; nguyên tắc không giả metric | Kiến trúc tự host/Cloudflare riêng; không có workflow content-review-publish theo yêu cầu | Không dùng làm nền lõi. Chọn lọc schema, adapter hoặc component sau khi audit license/dependency |
| free-seo-mcp | Autocomplete, Trends, Bing, Reddit, sitemap; Python và MIT | Repo còn nhỏ; dữ liệu free thay đổi và có giới hạn; volume có thể là estimate/proxy | Chạy như provider adapter riêng, có contract test và fallback |
| OctopusOn SEO Keyword Research | Normalize, sources, SERP clustering, mapping; Rust CLI/core crates; MIT/Apache-2.0 | Repo `seo-keyword-research` chủ yếu phát hành binary; source thật nằm trong monorepo; không phải web API sẵn dùng | Spike CLI/sidecar; bọc adapter. Không phụ thuộc trực tiếp vào desktop UI |
| LibreCrawl | Web crawler đa tenant, REST, export và technical audit; MIT | API dùng session; mô hình active crawl/tier cần kiểm chứng concurrency, isolation và retry | Chạy service cô lập; Hupuna giữ job state riêng và chỉ coi LibreCrawl là execution provider |

**Kết luận kỹ thuật:** bốn repo là nguồn capability, không phải bốn module có thể ghép ngay. P0 bắt buộc phải pin commit, chạy benchmark, kiểm tra API thực, license/transitive license và lập bảng “reuse / wrap / rewrite”.

---

## 4. Bản đồ chức năng sản phẩm

### 4.1 Nền tảng và quản trị

- Workspace/tenant, project và site.
- RBAC theo project; lời mời thành viên; nhóm reviewer.
- Market profile: quốc gia, ngôn ngữ, thành phố, thiết bị và search engine.
- Brand profile: sản phẩm, USP, persona, tone, từ cấm, disclaimer, CTA.
- Provider vault: OAuth/API key mã hóa, quota, cost budget, health check.
- Activity log, notification, usage/cost dashboard.

### 4.2 Research Hub

- Nhập seed, CSV/XLSX, sitemap, domain và keyword từ GSC/Bing.
- Keyword expansion: autocomplete, related, questions, modifiers Việt Nam, Reddit/forum và source connector.
- Normalize/deduplicate nhưng giữ `rawKeyword` và `normalizedKeyword`.
- Metric snapshot theo thời gian, market, device và source.
- SERP snapshot có nguồn hợp lệ; lưu top results, features và thời điểm.
- Import/export có mapping cột và báo lỗi theo dòng.

### 4.3 Competitor Intelligence

- Hai loại đối thủ:
  - **Business competitor:** do người dùng nhập.
  - **Search competitor:** xuất hiện nhiều trong SERP hoặc có keyword overlap.
- Competitor score theo overlap, share of top positions, topic coverage và trend.
- Keyword Gap: Missing, Weak, Strong, Untapped, Unique, Shared.
- Content Gap theo topic/cluster/page, không chỉ keyword đơn.
- So sánh page: title, heading, intent, entities, depth, freshness, schema, internal/external links.
- Không copy nội dung đối thủ; chỉ lưu trích xuất có giới hạn phục vụ phân tích, URL và fingerprint.

### 4.4 Keyword Strategy

- Intent: informational, commercial, transactional, navigational, local; cho phép multi-label và confidence.
- Clustering hybrid:
  1. lexical/semantic candidate generation;
  2. SERP overlap khi có snapshot;
  3. rule theo intent;
  4. manual split/merge/lock.
- Keyword mapping: cluster → page hiện có / trang mới / không phù hợp.
- Topical map: Topic → Pillar → Subpage → supporting content → internal link proposal.
- Cannibalization detector: nhiều URL cạnh tranh cùng intent/cluster.

### 4.5 Opportunity Board

Một opportunity là đơn vị công việc nối research với content. Mỗi opportunity cần:

- mục tiêu business và funnel stage;
- primary/secondary keywords và cluster;
- target page/action: create, refresh, merge, redirect, no-index hoặc observe;
- evidence pack và confidence;
- owner, reviewer, deadline, priority, estimated effort;
- trạng thái workflow và dependency.

Điểm ưu tiên 0–100 nên minh bạch, có thể cấu hình:

```text
Priority = 30% Relevance
         + 20% Business Value
         + 15% Competitor Gap
         + 15% Attainability
         + 10% Trend/Momentum
         + 10% Current Coverage Gap
         - Data Confidence Penalty
```

Không dùng volume trong công thức nếu volume không tồn tại. Mỗi thành phần phải mở được phần giải thích và dữ liệu gốc.

### 4.6 Content Studio

- Evidence-based SEO brief.
- Outline builder kéo/thả, versioning và comment.
- AI scenario generator: mặc định tạo 3 phương án có chiến lược khác nhau.
- Block editor theo section; regenerate có phạm vi, không ghi đè âm thầm.
- Recommendation sidebar: intent coverage, entities, questions, internal links, readability, tone, fact/evidence gap.
- Diff giữa các version và khôi phục version trước.
- Asset checklist: image brief, alt text, table, FAQ, schema, CTA.

### 4.7 Review, Approval và Publishing

- Review assignment, SLA, comment theo đoạn, blocking/non-blocking issue.
- Scorecard có trọng số và publish gate.
- Approval một hoặc hai cấp theo project policy.
- Preview theo CMS; schedule; publish as draft/pending/publish.
- WordPress connector trước; connector interface cho Webflow, Shopify, Ghost hoặc CMS nội bộ sau.
- Idempotency, retry, reconciliation và rollback metadata.

### 4.8 Measure và Learn

- GSC/Bing/GA4 performance theo page, query, cluster và content item.
- Baseline trước publish; cửa sổ 7/28/90 ngày; annotation theo lần update.
- Detect: near-win, CTR thấp, decay, query drift, cannibalization, mất index.
- Feedback memory theo project và industry.
- Eval dashboard để so prompt/workflow version trước khi promote.

---

## 5. Luồng nghiệp vụ chi tiết

### 5.1 Luồng A — Khởi tạo dự án

1. Admin tạo workspace và project.
2. Nhập domain, market, locale, thành phố mục tiêu, device và mục tiêu business.
3. Xác minh quyền với domain nếu kết nối GSC/Bing; đối thủ không cần xác minh nhưng chỉ dùng nguồn hợp lệ.
4. Kết nối provider; hệ thống kiểm tra credential và hiển thị quota/cost.
5. Nhập brand profile và publishing policy.
6. Chạy crawl baseline và đồng bộ dữ liệu hiệu suất.
7. Mời Strategist, Writer, Reviewer, Publisher.
8. Project chỉ chuyển sang `READY` khi các trường bắt buộc và policy đã đủ.

### 5.2 Luồng B — Nghiên cứu từ khóa và đối thủ

1. Người dùng tạo research run từ seed/domain/import.
2. Orchestrator fan-out đến các provider được bật.
3. Lưu raw artifact bất biến, checksum và provider metadata.
4. Normalize tiếng Việt, dedupe theo rule có version.
5. Enrich intent/entities/modifiers; lưu prediction và confidence, không ghi đè nhãn thủ công.
6. Gắn metrics theo từng snapshot/source; không merge metric khác bản chất.
7. Xác định search competitors từ SERP/overlap; người dùng xác nhận hoặc loại bỏ.
8. Tạo Keyword Gap và Content Gap.
9. Cluster; phát hiện cluster confidence thấp để chờ manual review.
10. Map cluster vào page hiện có hoặc đề xuất page mới.
11. Tạo opportunity backlog và priority score.
12. SEO Lead duyệt; chỉ opportunity được chọn mới đi sang Content Studio.

### 5.3 Luồng C — Brief, outline và nhiều kịch bản

Mỗi brief cần một evidence pack cố định tại thời điểm tạo:

- intent và funnel stage;
- primary/secondary keywords;
- SERP feature và top pages;
- cấu trúc heading của đối thủ ở mức phân tích;
- entities/topics/questions cần bao phủ;
- content gap và góc khác biệt;
- yêu cầu chuyên môn, nguồn cần kiểm chứng, claims bị cấm;
- internal link candidates;
- title/meta/slug/schema/CTA proposal;
- acceptance criteria.

AI tạo tối thiểu ba scenario khác mục đích, ví dụ:

1. **Authority:** hướng dẫn chuyên sâu, ưu tiên topical depth.
2. **Decision:** so sánh/lựa chọn, ưu tiên commercial investigation.
3. **Conversion:** giải quyết pain point và CTA, ưu tiên transactional/local.

SEO Lead chọn một scenario hoặc ghép có chủ đích. Hệ thống lưu scenario bị loại và lý do; đó là feedback quan trọng. Outline sau khi được duyệt trở thành contract cho draft. Việc thay đổi intent/primary keyword sau bước này phải tạo revision và yêu cầu re-approve brief.

### 5.4 Luồng D — Viết, kiểm tra và duyệt

State machine đề xuất:

```text
BACKLOG
  → RESEARCH_READY
  → BRIEF_DRAFT → BRIEF_IN_REVIEW → BRIEF_APPROVED
  → DRAFTING → CONTENT_IN_REVIEW
  → CHANGES_REQUESTED → DRAFTING
  → APPROVED → SCHEDULED → PUBLISHING → PUBLISHED
  → MONITORING → UPDATE_REQUIRED → DRAFTING
```

Trạng thái lỗi độc lập: `BLOCKED`, `PUBLISH_FAILED`, `SYNC_CONFLICT`, `ARCHIVED`.

Publish gate mặc định:

- Tổng điểm >= 80/100.
- Không còn blocking issue.
- Accuracy/factual score >= 4/5.
- Có nguồn hoặc review cho claim quan trọng.
- Title/meta/slug/canonical/schema đã được kiểm tra.
- Có reviewer và publisher khác người tạo nếu project bật four-eyes policy.

Scorecard mặc định:

| Tiêu chí | Trọng số |
|---|---:|
| Tính đúng đắn và khả năng kiểm chứng | 25% |
| Giá trị độc đáo cho người đọc | 20% |
| Khớp intent và đáp ứng câu hỏi | 15% |
| Cấu trúc/khả năng đọc | 10% |
| Brand voice và đối tượng | 10% |
| On-page SEO tự nhiên | 10% |
| CTA/internal link/schema/metadata | 10% |

Comment reviewer phải có loại: factual, intent, SEO, structure, brand, legal, style hoặc technical; severity; vị trí; đề xuất và trạng thái. Chỉ comment tự do không đủ dữ liệu để AI học tốt.

### 5.5 Luồng E — AI học từ đánh giá

“AI tự học” phải được triển khai thành ba lớp có kiểm soát:

#### Lớp 1: Project Memory

- Brand rules, persona, tone, từ cấm, sản phẩm và facts đã duyệt.
- Brief/outline/bài mẫu đã được đánh dấu `gold`.
- Glossary và entity dictionary theo ngành.
- Retrieval chỉ trong tenant/project được phép.

#### Lớp 2: Feedback Rules và Prompt Selection

- Lưu diff trước/sau review, lý do reject, scorecard và scenario được chọn.
- Tổng hợp pattern: ví dụ reviewer thường loại mở bài dài, thiếu nguồn hoặc CTA quá sớm.
- Tạo rule candidate; SEO Lead duyệt trước khi rule có hiệu lực.
- A/B prompt version trên eval set; chỉ promote khi chất lượng tăng và không làm xấu tiêu chí an toàn.

#### Lớp 3: Model Adaptation về sau

Fine-tuning chỉ xem xét khi có tập dữ liệu đủ lớn, đã consent, loại PII và có train/eval split. Trước thời điểm đó, RAG + structured rules + prompt versioning rẻ hơn, dễ giải thích và dễ rollback hơn.

Không dùng feedback tenant A để cải thiện output tenant B nếu chưa có cơ chế opt-in rõ ràng. Không dùng click/rank tăng làm bằng chứng duy nhất rằng nội dung đúng; hiệu suất còn chịu nhiều biến số.

### 5.6 Luồng F — Phê duyệt và tự động đăng

1. Publisher mở preview và checklist.
2. Hệ thống tạo publish plan: target, status, slug, schedule, author, categories, tags, canonical, schema và assets.
3. Tạo idempotency key theo `contentVersion + target + plannedAt`.
4. Gửi sang CMS với mode mặc định `draft` hoặc `pending`; `publish` trực tiếp chỉ khi project policy cho phép.
5. Lưu remote ID, URL, response hash và timestamp.
6. Re-fetch để reconciliation, phát hiện plugin/CMS đã biến đổi content.
7. Khi lỗi: retry có backoff; lỗi validation không retry mù; báo Publisher.
8. Sau publish: gửi sitemap nếu phù hợp, không lạm dụng Indexing API; bắt đầu monitoring window.
9. Update sau này dùng optimistic locking để tránh ghi đè chỉnh sửa trực tiếp trên CMS.

WordPress là connector đầu tiên vì REST API hỗ trợ rõ `draft`, `pending`, `future` và `publish`. Credential chỉ ở server; ưu tiên application password/OAuth qua HTTPS, scope tối thiểu.

---

## 6. Information Architecture và màn hình

```text
Workspace
├─ Overview
├─ Projects
│  ├─ Dashboard
│  ├─ Research
│  │  ├─ Keywords
│  │  ├─ Competitors
│  │  ├─ Keyword Gap
│  │  └─ Research Runs
│  ├─ Strategy
│  │  ├─ Clusters
│  │  ├─ Topical Map
│  │  ├─ URL Mapping
│  │  └─ Opportunities
│  ├─ Content
│  │  ├─ Calendar/Board
│  │  ├─ Brief & Outline
│  │  ├─ Editor
│  │  └─ Review Queue
│  ├─ Publishing
│  │  ├─ Targets
│  │  ├─ Schedule
│  │  └─ Publish Runs
│  ├─ Performance
│  │  ├─ Pages
│  │  ├─ Queries/Clusters
│  │  └─ Content Decay
│  └─ Site Audit
└─ Settings
   ├─ Members & Roles
   ├─ Brand & AI Rules
   ├─ Data Sources
   ├─ CMS Connections
   └─ Usage, Cost & Audit Log
```

Mọi bảng lớn cần saved views, filter, sort, bulk action, column chooser và export. Dashboard chỉ hiển thị chỉ số dẫn đến hành động; không dùng chart trang trí.

---

## 7. Kiến trúc kỹ thuật đề xuất

### 7.1 Kiến trúc tổng thể

```text
Next.js Web
    │
NestJS API / BFF (modular monolith)
    ├─ Identity & Tenant
    ├─ Research & Competitor
    ├─ Strategy & Opportunity
    ├─ Content & Workflow
    ├─ AI Gateway & Evaluation
    ├─ Publishing
    └─ Analytics & Audit
    │
Redis + BullMQ / Job Orchestrator
    ├─ Node workers
    ├─ Python provider workers (free-seo-mcp/NLP)
    ├─ Rust CLI sidecar (OctopusOn spike-dependent)
    └─ LibreCrawl service adapter
    │
PostgreSQL + pgvector | S3/MinIO | Redis cache
    │
GSC/Bing/Ads/SERP providers/WordPress/LLM providers
```

### 7.2 Modular monolith trước, microservice sau

NestJS nên bắt đầu là modular monolith với boundary rõ và outbox events. Worker/provider được tách process vì khác runtime và tải. Chỉ tách service khi có bằng chứng về scale, failure isolation hoặc ownership; không tách theo mỗi màn hình.

### 7.3 Quyết định cơ sở dữ liệu

Tài liệu ban đầu đề xuất MongoDB. Với phạm vi mới có tenant/RBAC, workflow state machine, review, version, publishing, idempotency và audit trail, **PostgreSQL nên là system of record**:

- transaction/constraint tốt cho chuyển trạng thái và approval;
- quan hệ keyword–cluster–page–content–review rõ;
- JSONB vẫn lưu được provider payload linh hoạt;
- pgvector đáp ứng project memory/semantic retrieval ở giai đoạn đầu;
- row-level security, partition và reporting thuận lợi hơn.

Raw response lớn nên lưu object storage, database chỉ giữ metadata/checksum. Nếu tổ chức bắt buộc MongoDB, dùng MongoDB làm database duy nhất trong MVP; không nên vận hành đồng thời PostgreSQL + MongoDB khi chưa có nhu cầu rõ. Đây là ADR cần chốt ở Sprint 0.

### 7.4 Thành phần chính

| Thành phần | Khuyến nghị |
|---|---|
| Web | Next.js, TypeScript, server-side auth, TanStack Query/Table, accessible component system |
| API | NestJS, OpenAPI, validation, policy guard, idempotency middleware |
| Queue | Redis + BullMQ; priority, rate-limit theo provider, retry/backoff, dead-letter queue |
| AI Gateway | Provider-neutral interface; prompt registry; structured output schema; cost/token log |
| NLP/ML | Python worker cho Vietnamese NLP/embedding/evaluation khi cần |
| OctopusOn | Rust CLI/sidecar adapter sau spike, không nhúng desktop app |
| Crawler | LibreCrawl service cô lập mạng/tài nguyên; Hupuna quản lý job và tenant mapping |
| Database | PostgreSQL + pgvector; migration qua ORM được chọn sau benchmark |
| Artifact | S3/MinIO cho raw response, export, crawl snapshot, generated assets |
| Observability | OpenTelemetry, centralized logs, metrics, tracing và error reporting |

### 7.5 Adapter contract bắt buộc

Mỗi provider implement một contract thống nhất:

```ts
interface SeoProviderAdapter {
  capabilities(): Capability[];
  healthCheck(): Promise<ProviderHealth>;
  estimate(request: ProviderRequest): Promise<CostAndQuotaEstimate>;
  execute(request: ProviderRequest, context: JobContext): Promise<ArtifactRef>;
  normalize(artifact: ArtifactRef): Promise<NormalizedBatch>;
}
```

Contract phải hỗ trợ timeout, cancellation, idempotency, pagination, rate limit, provenance, partial result và version. Raw artifact không bị sửa sau khi nhận.

---

## 8. Mô hình dữ liệu lõi

### 8.1 Nhóm bảng/collection logic

| Nhóm | Thực thể chính |
|---|---|
| Identity | tenants, users, memberships, roles, project_members |
| Project | projects, sites, market_profiles, brand_profiles |
| Integration | integrations, encrypted_credentials, provider_quotas, publishing_targets |
| Job | jobs, job_steps, job_events, raw_artifacts, exports |
| Research | keywords, keyword_aliases, keyword_sources, keyword_metric_snapshots |
| SERP/Competitor | serp_snapshots, serp_results, domains, competitors, keyword_rankings, keyword_gaps |
| Strategy | clusters, cluster_keywords, topical_nodes, keyword_page_mappings, opportunities |
| Content | content_items, briefs, brief_versions, outlines, outline_versions, content_versions |
| AI | generation_runs, generation_variants, prompt_versions, model_configs, evaluation_runs |
| Review | review_cycles, review_assignments, comments, scorecards, approvals, feedback_signals |
| Publish | publication_plans, publication_runs, remote_records, sync_conflicts |
| Performance | page_daily_metrics, query_daily_metrics, rank_snapshots, content_annotations |
| Audit | crawl_runs, crawled_pages, seo_issues, issue_occurrences, audit_events |

### 8.2 Metric envelope

Không lưu metric như một số rời. Schema tối thiểu:

```json
{
  "name": "search_volume",
  "value": 1200,
  "metricType": "observed|estimated|derived",
  "source": "microsoft_ads",
  "sourceVersion": "vN",
  "country": "VN",
  "language": "vi",
  "device": "all",
  "period": "2026-11",
  "fetchedAt": "2026-12-04T09:00:00Z",
  "confidence": 0.92,
  "method": "provider_report",
  "artifactId": "..."
}
```

`null` là chưa có dữ liệu; `0` chỉ khi nguồn trả về 0. UI phải phân biệt observed, estimated, derived và unavailable.

### 8.3 Versioning và bất biến

- Brief/outline/content dùng append-only version; current version là pointer.
- Approval gắn đúng version hash; chỉnh nội dung sau approval làm approval cũ hết hiệu lực.
- Prompt/model/rule/provider version được ghi trên mọi generation run.
- Raw artifact, review event và publish event là append-only.
- Mọi bảng tenant-scoped có `tenant_id`, `project_id` phù hợp và composite index.

---

## 9. API nội bộ tối thiểu

```http
POST   /v1/projects
POST   /v1/projects/:id/integrations/:provider/connect
GET    /v1/projects/:id/provider-health

POST   /v1/projects/:id/research-runs
GET    /v1/research-runs/:id
POST   /v1/research-runs/:id/cancel
GET    /v1/projects/:id/keywords
GET    /v1/projects/:id/competitors
GET    /v1/projects/:id/keyword-gap

POST   /v1/projects/:id/clustering-runs
PATCH  /v1/clusters/:id
POST   /v1/clusters/:id/split
POST   /v1/clusters/merge
GET    /v1/projects/:id/topical-map

POST   /v1/opportunities
PATCH  /v1/opportunities/:id/state
POST   /v1/opportunities/:id/briefs
POST   /v1/briefs/:id/generate-scenarios
POST   /v1/content-items/:id/generations

POST   /v1/content-items/:id/reviews
POST   /v1/reviews/:id/comments
POST   /v1/reviews/:id/submit
POST   /v1/content-items/:id/approve

POST   /v1/content-items/:id/publication-plans
POST   /v1/publication-plans/:id/execute
GET    /v1/publication-runs/:id
POST   /v1/webhooks/publishing/:provider

GET    /v1/projects/:id/performance
GET    /v1/projects/:id/audit-log
```

Mọi mutation quan trọng dùng `Idempotency-Key`, optimistic version và permission policy. Job endpoint trả progress theo step, partial result và lỗi có thể xử lý; frontend không phải suy đoán từ một trường `status` chung.

---

## 10. Nguồn dữ liệu và sự thật dữ liệu

| Nguồn | Dùng cho | Không được gọi là |
|---|---|---|
| Google/Bing autocomplete | Ý tưởng truy vấn | Search volume |
| Google Trends | Xu hướng tương đối | Lượt tìm kiếm tuyệt đối |
| GSC | Click, impression, CTR, position của site đã xác minh | Thị trường hoặc dữ liệu đối thủ |
| Bing Webmaster | Dữ liệu site đã xác minh và keyword details theo khả năng API | Google volume |
| Microsoft/Google Ads | Volume/CPC theo điều kiện tài khoản/quyền | Dữ liệu miễn phí luôn sẵn có |
| Common Crawl/sitemap | Page discovery và competitor content inventory | Ranking hiện tại |
| SERP provider hợp lệ | Snapshot thứ hạng/feature tại thời điểm, địa phương, thiết bị | Chân lý ổn định vĩnh viễn |
| Reddit/forum | Pain point và ngôn ngữ người dùng | Nhu cầu tìm kiếm định lượng |

Provider registry phải có owner, terms note, credential type, rate limit, cost unit, retention policy và trạng thái `active/degraded/disabled`. Khi provider hỏng, UI hiển thị dữ liệu cuối cùng kèm độ cũ; không âm thầm thay bằng số khác bản chất.

---

## 11. Bảo mật, phân quyền và vận hành

### 11.1 RBAC rút gọn

| Hành động | Admin | Strategist | Writer | Reviewer | Publisher | Viewer |
|---|---:|---:|---:|---:|---:|---:|
| Quản lý credential/policy | ✓ |  |  |  |  |  |
| Chạy research/cluster | ✓ | ✓ |  |  |  |  |
| Sửa brief/outline | ✓ | ✓ | ✓ | góp ý |  |  |
| Viết content | ✓ | ✓ | ✓ | góp ý |  |  |
| Review/approve | ✓ | tùy policy |  | ✓ |  |  |
| Publish | ✓ |  |  |  | ✓ |  |
| Xem báo cáo | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

### 11.2 Kiểm soát bắt buộc

- Tenant isolation test ở API và database; không chỉ filter ở UI.
- Credential mã hóa bằng KMS/secret manager, không log token và không gửi xuống browser.
- SSRF protection cho crawler/publisher: chặn localhost, metadata IP, private CIDR theo policy; DNS rebinding defense.
- Allowlist domain cho crawl/publish; robots.txt, concurrency và bandwidth limit.
- HTML sanitization, CSP và preview sandbox cho content do AI/CMS trả về.
- Audit log bất biến cho permission, approval, prompt/rule và publish.
- Backup, PITR, restore drill; retention/xóa dữ liệu theo tenant.
- Dependency/SBOM/license scan trước khi nhập code từ upstream.

### 11.3 SLO ban đầu

- API read p95 < 500 ms với query thông thường; job dài chạy async.
- 99.5% availability cho MVP nội bộ, nâng sau khi có nhu cầu thương mại.
- Không mất acknowledged job; worker retry an toàn và có dead-letter queue.
- Publish duplicate rate = 0; mọi publish request idempotent.
- RPO <= 24 giờ, RTO <= 4 giờ cho giai đoạn beta; production chốt lại theo SLA.

---

## 12. AI Quality, Safety và Cost Control

- Model gateway trung lập nhà cung cấp; cấu hình theo task, không hard-code một model.
- Structured output qua JSON Schema; validate và repair có giới hạn.
- Prompt registry có owner, version, changelog, eval result và rollout percentage.
- Cache theo input hash khi phù hợp; budget theo tenant/project/run.
- Hiển thị cost estimate trước batch lớn; kill switch theo provider/model.
- Tách factual evidence khỏi generated prose; output phải trỏ được evidence item.
- Tự động check không thay thế fact-check của người có chuyên môn.
- Không gửi credential, PII hoặc dữ liệu tenant không cần thiết vào model.
- Google khuyến cáo AI hữu ích cho research/structure nhưng nội dung sinh hàng loạt không thêm giá trị có thể vi phạm scaled content abuse; vì vậy Hupuna phải đặt original value và manual review thành publish gate.

Eval set tối thiểu cho tiếng Việt gồm nhiều ngành, intent, địa phương và độ dài. Theo dõi: schema validity, intent coverage, unsupported claim, citation correctness, duplicate phrase, brand adherence, reviewer acceptance và edit distance.

---

## 13. Kế hoạch triển khai theo sprint

### 13.1 Giả định nguồn lực

- 1 Product Owner có quyền quyết định + 1 SEO domain lead.
- 1 UX/UI.
- 2 backend, 1 frontend, 1 data/AI engineer.
- 1 QA automation dùng chung; 1 DevOps/SRE bán thời gian.
- Sprint 2 tuần; các vai trò có thể kiêm nhiệm ở đội nhỏ nhưng timeline phải tăng.

### 13.2 Roadmap MVP 16 tuần

| Sprint | Phạm vi | Kết quả/exit criteria |
|---|---|---|
| S0 — Due diligence | Chạy 4 repo; pin commit; license/SBOM; spike free-seo-mcp, OctopusOn CLI, LibreCrawl; ADR database/auth/deploy | Có benchmark, bảng reuse/wrap/rewrite, risk và architecture decision được ký |
| S1 — Foundation | Monorepo/app skeleton, auth, tenant, project, RBAC, audit log, CI/CD, observability | Tạo project, mời user, tenant isolation tests chạy tự động |
| S2 — Data ingestion | Provider registry, job/queue, artifact store, autocomplete/import, normalize tiếng Việt, provenance UI | Từ seed/import tạo keyword list; mọi row có source/confidence |
| S3 — Competitor & Gap | SERP/provider adapter, competitor discovery, sitemap inventory, gap taxonomy, comparison views | So sánh own site với 1–4 đối thủ; Missing/Weak/Untapped đúng fixture |
| S4 — Cluster & Strategy | Hybrid cluster, manual split/merge/lock, URL mapping, topical map, opportunity score | SEO Lead biến cluster thành backlog và giải thích được priority |
| S5 — Brief & AI Scenarios | Evidence pack, prompt registry, 3 scenarios, outline versioning, AI cost log | Brief/outline có version; scenario selection/reject reason được lưu |
| S6 — Editor & Review | Section editor, recommendations, comments, scorecard, state machine, approvals, feedback signals | Vòng request changes → approve chạy đầy đủ; version sau sửa làm approval cũ mất hiệu lực |
| S7 — Publish & Measure | WordPress draft/schedule, idempotency/reconcile, GSC import, baseline/annotation, beta hardening | Không duplicate publish; page gắn được content item và performance window |

### 13.3 Production V1 thêm 4–6 tuần

- LibreCrawl/site audit tích hợp production và issue mapping.
- Load/security/restore testing, rate/cost guard, runbook và on-call alerts.
- Dashboard update/decay/near-win.
- Billing/usage nếu thương mại hóa.
- Accessibility, localization, onboarding và in-app help.
- Pilot 2–3 dự án thật; sửa workflow dựa trên telemetry và phỏng vấn.

Timeline chỉ hợp lệ sau S0. Nếu OctopusOn/LibreCrawl không đạt concurrency/isolation, phải dùng phương án thay thế hoặc viết engine tối thiểu; không ép timeline bằng cách bỏ kiểm thử.

---

## 14. Phân kỳ tính năng

### MVP — Must Have

- Project, team, RBAC, market và brand profile.
- Keyword import/discovery, normalize tiếng Việt, provenance.
- Competitor discovery + keyword/content gap cơ bản.
- Cluster, manual override, topical map và opportunity board.
- Brief/outline/version, 3 AI scenarios, editor.
- Review scorecard, comments, approval state machine.
- WordPress draft/schedule và GSC measurement.
- Audit log, cost/quota, export CSV/XLSX/JSON.

### V1.1 — Should Have

- LibreCrawl audit, cannibalization và internal link graph.
- Rank tracking theo market/city/device với provider hợp lệ.
- Content decay và refresh workflow.
- Template marketplace nội bộ theo ngành.
- CMS connector thứ hai dựa trên nhu cầu pilot.
- Prompt/rule A/B evaluation dashboard.

### Later — Could Have

- Backlink intelligence nâng cao.
- AI visibility/prompt tracking.
- Fine-tuning có consent.
- Forecast và capacity planning.
- Client portal/white-label, billing nhiều gói.
- Campaign đa kênh ngoài SEO.

---

## 15. Kiểm thử và tiêu chí nghiệm thu

### 15.1 Functional acceptance

- Seed tiếng Việt sinh được biến thể đúng dấu, câu hỏi, commercial/local modifiers; không gộp sai chỉ vì bỏ dấu.
- Import 10.000 keyword không mất dòng; lỗi có row-level report.
- Mọi metric hiển thị source, fetchedAt, market, type và confidence.
- Gap category khớp dataset fixture và cho xem ranking URL làm bằng chứng.
- Cluster manual lock không bị job sau ghi đè.
- Brief chỉ dùng SERP snapshot/evidence đúng market được chọn.
- Ba scenario thật sự khác chiến lược, không chỉ đổi tiêu đề.
- Reviewer comment theo đoạn còn đúng vị trí qua revision hoặc được đánh dấu orphan rõ.
- Không approve version đã bị thay đổi.
- Retry publish không tạo hai bài.
- Sync conflict không ghi đè bản CMS mới hơn.

### 15.2 Quality/security acceptance

- Tenant A không thể đọc ID/data của tenant B bằng bất kỳ endpoint đã biết.
- Secrets không xuất hiện trong log, tracing, export hoặc response frontend.
- Crawler không truy cập private network/metadata endpoint ngoài allowlist.
- Queue phục hồi sau worker crash; job không bị xử lý hai lần gây side effect.
- Backup restore được kiểm thử vào môi trường cô lập.
- Dependency critical vulnerability và license conflict được chặn ở CI.

### 15.3 AI acceptance

- Structured output valid >= 99% sau retry cho prompt production.
- Unsupported factual claims giảm dưới ngưỡng đã thống nhất trên eval set.
- Reviewer acceptance rate và edit distance không xấu hơn baseline khi promote prompt.
- Mọi output truy được model, prompt, rules, evidence và generation run.
- Rule học mới không có hiệu lực production nếu chưa được người có quyền duyệt.

---

## 16. KPI sản phẩm và vận hành

### North-star đề xuất

**Số content item được xuất bản đúng quy trình và đạt mục tiêu chất lượng/hiệu suất**, không phải số từ khóa hay số bài AI tạo ra.

### KPI theo funnel

| Giai đoạn | KPI |
|---|---|
| Research | thời gian từ seed đến approved opportunity; % metric có provenance; duplicate/invalid rate |
| Strategy | % cluster được chấp nhận không cần sửa; số manual split/merge; coverage của target topics |
| Brief | first-pass approval rate; thời gian duyệt; evidence completeness |
| Draft | edit distance; unsupported claim rate; AI cost/content item |
| Review | review cycle count; blocking issue type; SLA breach |
| Publish | success/duplicate/conflict rate; thời gian từ approve đến live |
| Outcome | impressions/click/CTR/position change theo 28/90 ngày, conversion khi có dữ liệu |
| Learn | prompt/rule uplift trên eval; số regression; % feedback được cấu trúc |

Không dùng rank/traffic làm KPI chất lượng duy nhất và không khẳng định quan hệ nhân quả nếu thiếu control/baseline.

---

## 17. Rủi ro chính và cách giảm thiểu

| Rủi ro | Tác động | Giảm thiểu |
|---|---|---|
| Upstream repo non-mature/thay đổi | Tích hợp vỡ, trễ tiến độ | Pin commit, adapter, contract test, fallback và quyền fork theo license |
| SERP/source vi phạm điều khoản | Pháp lý, khóa tài khoản/IP | Provider registry, terms review, nguồn chính thức/BYOK, rate limit; không né anti-bot |
| Nhầm proxy thành volume | Quyết định SEO sai | Metric envelope, nhãn rõ, validation và source tooltip |
| Hallucination/claim sai | Mất uy tín, rủi ro ngành nhạy cảm | Evidence pack, blocking factual review, high-risk policy |
| Scaled low-value content | Rủi ro search/spam | Original-value gate, human approval, rate/campaign limit, performance review |
| AI cost tăng | Vượt ngân sách | Estimate, per-tenant budget, cache, task-based model routing, kill switch |
| Tenant leakage | Sự cố nghiêm trọng | RLS/policy, isolation test, encryption và audit |
| Feedback poisoning | Rule ngày càng xấu | Chỉ học từ reviewer tin cậy, candidate approval, eval/canary/rollback |
| Publish duplicate/overwrite | Hỏng website | Idempotency, remote version, reconciliation, draft-first |
| Crawl làm quá tải site | Ảnh hưởng hệ thống đích | Allowlist, robots, RPS/concurrency cap, maintenance window |
| Quá rộng như Semrush | Không hoàn thành core loop | Scope gate theo sprint, KPI workflow, backlog later rõ ràng |

---

## 18. Quyết định cần chốt trong Sprint 0

| Quyết định | Mặc định đề xuất |
|---|---|
| System of record | PostgreSQL + JSONB + pgvector |
| Kiến trúc | Modular monolith + isolated workers/adapters |
| Auth | OIDC-compatible; tenant/project RBAC |
| SERP/volume | BYOK/provider hợp lệ; free-only mode vẫn chạy nhưng hiển thị no-data đúng nghĩa |
| CMS đầu tiên | WordPress REST API, draft-first |
| AI provider | Gateway đa provider; không khóa cứng model |
| Learning | RAG + rules + prompt eval; chưa fine-tune |
| Publish policy | Human approval bắt buộc; four-eyes tùy project |
| Pilot | Một ngành và 2–3 site thật có GSC + WordPress |
| Data retention | Raw artifact 90 ngày mặc định; aggregate/version lâu hơn, cấu hình theo tenant |

---

## 19. 12 việc nên bắt đầu ngay

1. Chọn pilot site, ngành, 3–5 seed và 3–4 đối thủ để làm golden dataset.
2. Chốt Product Owner, SEO Lead và người có quyền quyết định scope.
3. Tạo ADR cho PostgreSQL/MongoDB, auth, deployment và provider policy.
4. Clone/pin bốn upstream repo vào khu vực thử nghiệm riêng; không đưa thẳng vào monorepo sản phẩm.
5. Chạy benchmark free-seo-mcp với tiếng Việt và ghi tỷ lệ lỗi/rate limit.
6. Chạy OctopusOn CLI trên golden dataset; đo cluster quality và chi phí SERP.
7. Chạy LibreCrawl đồng thời nhiều job; kiểm tra tenant/session/isolation/memory.
8. Thiết kế metric envelope và normalized keyword schema trước UI.
9. Vẽ clickable prototype cho Research → Opportunity → Brief → Review → Publish.
10. Viết 30–50 acceptance examples tiếng Việt và AI eval set ban đầu.
11. Làm vertical slice nhỏ: seed → 1 cluster → 1 brief → WordPress draft.
12. Sau vertical slice mới chốt estimate production và chia epic/issue trên GitLab.

---

## 20. Tài liệu tham khảo đã kiểm chứng

- SonaTools public feature flow: https://sonatools.io/
- Semrush Keyword Strategy Builder: https://www.semrush.com/kb/1058-keyword-strategy-builder
- Semrush Keyword Gap: https://www.semrush.com/kb/28-keyword-gap
- Semrush Organic Rankings: https://www.semrush.com/kb/20-organic-rankings
- Semrush SEO Writing Assistant: https://www.semrush.com/kb/814-seo-writing-assistant
- UpgradeSEO: https://github.com/upgrade-ventures/upgradeseo
- UpgradeSEO data source limits: https://github.com/upgrade-ventures/upgradeseo/blob/main/docs/DATA_SOURCES.md
- free-seo-mcp: https://github.com/JohnWayneeee/free-seo-mcp
- OctopusOn release repo: https://github.com/octopusOn/seo-keyword-research
- OctopusOn source monorepo: https://github.com/octopusOn/octopusOnPageSEO
- LibreCrawl: https://github.com/PhialsBasement/LibreCrawl
- LibreCrawl API: https://librecrawl.com/api/docs/
- Google guidance for generative AI content: https://developers.google.com/search/docs/fundamentals/using-gen-ai-content
- Google Search spam policies: https://developers.google.com/search/docs/essentials/spam-policies
- Google Search Console API: https://developers.google.com/webmaster-tools
- Bing Webmaster API: https://learn.microsoft.com/en-us/bingwebmaster/
- WordPress Posts REST API: https://developer.wordpress.org/rest-api/reference/posts/

---

## 21. Definition of Done cấp sản phẩm

Một tính năng chỉ được coi là hoàn thành khi có: yêu cầu/acceptance criteria, thiết kế quyền và tenant, schema/migration, API contract, audit/telemetry, loading/empty/error/degraded state, unit/integration/e2e tests, security review phù hợp, tài liệu vận hành và demo bằng dữ liệu pilot. “Chạy được happy path trên máy lập trình viên” chưa phải hoàn thành.
