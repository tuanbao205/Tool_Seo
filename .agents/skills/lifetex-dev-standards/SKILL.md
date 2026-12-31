---
name: lifetex-dev-standards
description: >
  Bộ chuẩn quy trình phát triển phần mềm doanh nghiệp theo Lifetex Engineering Reference (ER) — áp dụng được
  cho mọi dự án: web app, API service, monorepo, mobile backend, SaaS multi-tenant.
  Kích hoạt khi người dùng muốn: triển khai tính năng mới, kiểm tra chất lượng code, review PR,
  lên kế hoạch sprint/dự án, thiết kế database hoặc API spec, viết test case, check Definition of Done,
  audit code, hỏi về workflow, cấu trúc thư mục, git convention, release management, incident response,
  performance, security audit, onboarding dev mới, hoặc bất cứ yêu cầu nào liên quan đến engineering process.
  Luôn áp dụng skill này khi có yêu cầu "triển khai", "tạo feature", "review code", "viết test",
  "kế hoạch dự án", "chốt API", "thiết kế DB", "Definition of Done", "checklist", "release",
  "incident", "performance", "security", "onboard", "ADR", hoặc "quy trình".
---

# Lifetex Engineering Reference — Agent Workflow Skill

> **Phiên bản**: 2.0.0 · **Cập nhật**: 08/2026
> **Áp dụng cho**: Mọi loại dự án — Web App, API Service, Monorepo, SaaS, Mobile Backend
> **Stack linh hoạt**: Next.js · NestJS · Express · FastAPI · Spring Boot · Laravel · React Native

---

## TỔNG QUAN

Skill này hướng dẫn Agent thực hiện **toàn bộ vòng đời phát triển phần mềm** theo chuẩn engineering doanh nghiệp:
từ phân tích → thiết kế → triển khai → kiểm thử → release → vận hành.

---

## CHỈ MỤC TÀI LIỆU THAM KHẢO (REFERENCES)

| Tình huống / Nghiệp vụ | File cần đọc |
|-----------------------|-------------|
| Thiết kế DB, chốt API Spec | [`references/db-and-api-spec.md`](./references/db-and-api-spec.md) |
| Quy ước code, patterns FE/BE, config env | [`references/code-standards.md`](./references/code-standards.md) |
| Viết Unit / Integration / E2E Test | [`references/testing-guide.md`](./references/testing-guide.md) |
| Security audit, OWASP, auth flow, rate limit | [`references/security-policy.md`](./references/security-policy.md) |
| Performance, SLA, Core Web Vitals, query | [`references/performance-standards.md`](./references/performance-standards.md) |
| Incident response, hotfix, postmortem | [`references/incident-response.md`](./references/incident-response.md) |
| Release, deploy script, versioning, rollback | [`references/release-management.md`](./references/release-management.md) |
| ADR template, kiến trúc quyết định | [`references/adr-template.md`](./references/adr-template.md) |
| Onboard dev mới, setup môi trường | [`references/onboarding.md`](./references/onboarding.md) |
| GDPR, PII, Consent, Data Breach, PDPA | [`references/gdpr-data-privacy.md`](./references/gdpr-data-privacy.md) |
| Accessibility, WCAG 2.2, ARIA, a11y test | [`references/accessibility.md`](./references/accessibility.md) |
| Microservices, API Gateway, Kubernetes, CDN | [`references/microservices-scaling.md`](./references/microservices-scaling.md) |
| Ví dụ triển khai tính năng hoàn chỉnh | [`examples/feature-example.md`](./examples/feature-example.md) |

---

## LUỒNG XỬ LÝ YÊU CẦU

```
Nhận yêu cầu từ người dùng
          │
          ├──► "Triển khai feature / tạo API / thiết kế DB"
          │         → Chạy quy trình 6 bước bên dưới
          │
          ├──► "Review code / audit code / PR checklist"
          │         → Chạy checklist Definition of Done (Bước 6)
          │
          ├──► "Viết test / kiểm thử"
          │         → Đọc references/testing-guide.md
          │
          ├──► "Security audit / penetration / OWASP"
          │         → Đọc references/security-policy.md
          │
          ├──► "Performance / tối ưu / SLA"
          │         → Đọc references/performance-standards.md
          │
          ├──► "Release / deploy / versioning / changelog / .env / PM2"
          │         → Đọc references/release-management.md
          │         → Đọc docs/standards/02-technical-standards.md §12 (deploy script, .env.example)
          │
          ├──► "Incident / production down / hotfix"
          │         → Đọc references/incident-response.md
          │
          ├──► "Kiến trúc / chọn technology / ADR"
          │         → Đọc references/adr-template.md
          │
          ├──► "Onboard / setup môi trường / dev mới"
          │         → Đọc references/onboarding.md
          │
          ├──► "GDPR / dữ liệu cá nhân / PII / consent / data breach"
          │         → Đọc references/gdpr-data-privacy.md
          │
          ├──► "Accessibility / WCAG / a11y / screen reader / keyboard"
          │         → Đọc references/accessibility.md
          │
          └──► "Microservices / scale / API Gateway / Kubernetes / CDN"
                    → Đọc references/microservices-scaling.md
```

---

## QUY TRÌNH 6 BƯỚC — TRIỂN KHAI TÍNH NĂNG

### BƯỚC 1 — XÁC ĐỊNH YÊU CẦU & PHẠM VI

Trước khi làm bất cứ điều gì, hiểu rõ yêu cầu:

**Trích xuất từ request:**
- Tính năng cụ thể là gì? (CRUD, auth, webhook, realtime, report, import/export...)
- Vai trò liên quan? (Customer / Staff / Admin / System / Public)
- Phạm vi? (Frontend only / Backend only / Full-stack / Mobile)
- Ưu tiên? (P0 bắt buộc / P1 quan trọng / P2 nâng cao)

**Câu hỏi làm rõ (chỉ hỏi những gì thực sự cần):**
1. Cần auth? Quyền gì? (public / authenticated / role-based)
2. Data persist hay in-memory?
3. Có realtime không? (WebSocket / SSE / polling)
4. Có pagination, search, filter không?
5. Có liên quan đến multi-tenant (workspaceId) không?

---

### BƯỚC 2 — PHÂN TÍCH & LÊN KẾ HOẠCH

Tạo kế hoạch đầy đủ trước khi động tay vào code:

```markdown
## Kế hoạch triển khai: <Tên tính năng>

### Danh sách việc cần làm
Backend:
  - [ ] Schema / Entity / Migration
  - [ ] Zod schema (packages/shared nếu monorepo)
  - [ ] DTO / Validation
  - [ ] Service (business logic)
  - [ ] Controller / Route handler
  - [ ] Unit Test (coverage ≥ 80%)
  - [ ] Integration Test

Frontend:
  - [ ] API hooks / service calls
  - [ ] Page components
  - [ ] Form component + validation
  - [ ] List component + loading/error/empty states
  - [ ] E2E Test (luồng chính)

### Ước tính thời gian
| Hạng mục | Ước tính |
|---------|---------|
| DB + API Spec | Xh |
| Backend | Xh |
| Frontend | Xh |
| Testing | Xh (≥ 20% tổng) |
| Buffer review+fix | Xh (15-20%) |
| **Tổng** | **Xh** |
```

---

### BƯỚC 3 — THIẾT KẾ DATABASE & CHỐT API SPEC

> **Quy tắc vàng**: Không bắt đầu code khi DB + API Spec chưa được chốt.
> Đọc chi tiết: [references/db-and-api-spec.md](./references/db-and-api-spec.md)

**Checklist nhanh — DB:**
- [ ] Mọi entity có `id`, `createdAt`, `updatedAt`
- [ ] Multi-tenant: có `workspaceId` nếu cần
- [ ] Soft delete: `deletedAt` nullable
- [ ] Index cho foreign keys và columns hay query
- [ ] Không dư thừa / chồng chéo dữ liệu
- [ ] Migration file được tạo (không sửa DB tay)

**Checklist nhanh — API Spec:**
- [ ] Method + Path đã chốt (ví dụ: `POST /api/v1/orders`)
- [ ] Auth: public / Bearer JWT / API Key
- [ ] Request body schema (Zod)
- [ ] Response success schema (2xx)
- [ ] Error cases: 400 (validation), 401, 403, 404, 500
- [ ] Pagination nếu là list endpoint

---

### BƯỚC 4 — TRIỂN KHAI CODE

> Đọc chi tiết patterns: [references/code-standards.md](./references/code-standards.md)

**Thứ tự triển khai chuẩn:**
```
1. Shared types/schema  →  2. Backend  →  3. Frontend  →  4. Tests
```

**Kiểm tra bắt buộc trước mỗi commit:**
```bash
npx tsc --noEmit      # 0 TypeScript errors
npx biome check .     # lint/format pass
pnpm test             # tất cả test xanh
pnpm build            # build thành công
```

**Quy tắc không thể phá vỡ:**

| Rule | Hậu quả vi phạm |
|------|----------------|
| Không `any` | Bị reject khi review |
| Không hardcode | Bị reject khi review |
| File ≤ 300 dòng | Bị yêu cầu refactor |
| Không dead code | Bị reject khi review |
| API Response chuẩn | Bug production |
| Multi-tenant safety | Lỗ hổng bảo mật nghiêm trọng |

---

### BƯỚC 5 — KIỂM THỬ

> Đọc template đầy đủ: [references/testing-guide.md](./references/testing-guide.md)

**Ma trận test tối thiểu:**

| Loại | Tối thiểu | Tool (có thể thay thế) |
|------|---------|----------------------|
| Unit | 1 success + 1 edge + 1 error per function | Vitest / Jest / Pytest |
| Integration | 1 test per endpoint | Supertest / pytest + httpx |
| E2E | 1 kịch bản / luồng nghiệp vụ chính | Playwright / Cypress |

**Ngưỡng coverage bắt buộc: ≥ 80% cho service/business logic**

---

### BƯỚC 6 — DEFINITION OF DONE (CHECKLIST NGHIỆM THU)

> **Chỉ tạo PR khi đã tick TOÀN BỘ** các ô dưới đây.

#### Code Quality
- [ ] `tsc --noEmit` hoặc type checker của ngôn ngữ — 0 lỗi
- [ ] Lint pass 100% (không warning, không error)
- [ ] **Không `any`** / unsafe type casting tùy tiện
- [ ] **Không file nào > 300 dòng** — đã tách hợp lý
- [ ] **Không hardcode** value (URL, secret, số nghiệp vụ, chuỗi UI)
- [ ] **Không dead code** (hàm/biến/import không dùng)
- [ ] Comment đầy đủ ở logic phức tạp và quy tắc nghiệp vụ

#### API & Backend
- [ ] Response format chuẩn: `{ success, statusCode, data, errorCode?, meta?, timestamp, requestId }`
- [ ] Input validation đầy đủ (Zod / DTO / Bean Validation / Pydantic...)
- [ ] Error handling — không lộ stack trace / internal error ra client
- [ ] Auth guard đúng trên tất cả routes cần bảo vệ
- [ ] **Multi-tenant safety**: mọi DB query filter theo `workspaceId` (nếu áp dụng)
- [ ] `GET /api/health` vẫn trả `"status": "ok"` sau thay đổi

#### Frontend (nếu có)
- [ ] Responsive: mobile 320px, tablet 768px, desktop 1280px+
- [ ] Handle **loading** state (skeleton / spinner)
- [ ] Handle **error** state (toast / error boundary + retry)
- [ ] Handle **empty** state (empty state component)
- [ ] Không hardcode API URL — dùng env variable
- [ ] Accessibility cơ bản: role, aria-label đúng; keyboard navigable

#### Testing
- [ ] Unit test: coverage ≥ 80% cho logic mới
- [ ] Integration test: mọi endpoint mới
- [ ] E2E test: luồng nghiệp vụ quan trọng
- [ ] **Tất cả test xanh** — CI pipeline pass

#### Security (đọc chi tiết: security-policy.md)
- [ ] Không commit secret / credential vào Git
- [ ] Input được sanitize — không SQL injection / XSS
- [ ] File upload: validate type + size
- [ ] Rate limiting trên endpoint public / sensitive

#### Performance (đọc chi tiết: performance-standards.md)
- [ ] API response time < 300ms ở P95 (non-report)
- [ ] DB queries không có N+1 problem
- [ ] List endpoint có pagination — không trả toàn bộ DB

#### Git & Process
- [ ] Branch name đúng quy ước: `feature/<name>`, `fix/<name>`
- [ ] Commits theo Conventional Commits
- [ ] PR description đầy đủ: thay đổi gì, test thế nào, screenshot (nếu UI)
- [ ] Đã được Tech Lead review và approve
- [ ] Đã báo đội test

#### Infra & Docs
- [ ] Migration DB đã viết (nếu thay đổi schema)
- [ ] `.env.example` cập nhật biến mới (nếu có)
- [ ] README / CHANGELOG cập nhật (nếu cần)
- [ ] `GET /api/version` trả đúng version

---

## QUICK REFERENCE

### Response Format chuẩn (ngôn ngữ/framework độc lập)

```json
// SUCCESS
{
  "success": true,
  "statusCode": 200,
  "data": {},
  "meta": { "page": 1, "pageSize": 20, "total": 100 },
  "timestamp": "2026-08-07T09:00:00.000Z",
  "path": "/api/v1/resource",
  "requestId": "uuid-v4"
}

// ERROR
{
  "success": false,
  "statusCode": 400,
  "errorCode": "VALIDATION_FAILED",
  "message": "Dữ liệu không hợp lệ",
  "details": [{ "field": "email", "message": "Email không đúng định dạng" }],
  "timestamp": "2026-08-07T09:00:00.000Z",
  "path": "/api/v1/resource",
  "requestId": "uuid-v4"
}
```

### Git Branch & Commit Convention

```bash
# Branch naming
feature/<feature-name>     # tính năng mới
fix/<bug-description>      # sửa bug
hotfix/<critical-fix>      # fix khẩn cấp production
refactor/<scope>           # refactor không thay đổi behavior
docs/<document-name>       # cập nhật tài liệu

# Conventional Commits
feat(scope): mô tả
fix(scope): mô tả
refactor(scope): mô tả
docs: mô tả
test(scope): mô tả
chore: mô tả
perf(scope): mô tả
```

### Error Code chuẩn (áp dụng mọi ngôn ngữ)

```
AUTH:        UNAUTHORIZED · FORBIDDEN · TOKEN_EXPIRED · INVALID_CREDENTIALS
VALIDATION:  VALIDATION_FAILED · MISSING_REQUIRED_FIELD
RESOURCE:    NOT_FOUND · <ENTITY>_NOT_FOUND · DUPLICATE_ENTRY
SYSTEM:      INTERNAL_ERROR · SERVICE_UNAVAILABLE · DATABASE_ERROR · RATE_LIMIT_EXCEEDED
```

### Health Check endpoint (bắt buộc mọi backend)

```
GET /api/health
→ 200: { "status": "ok",       "checks": { "database": "up" }, "uptime": 1234 }
→ 503: { "status": "degraded", "checks": { "database": "down" }, "uptime": 1234 }
```

---

## NGUYÊN TẮC BẤT DI BẤT DỊCH (Framework Agnostic)

1. **Nhẹ** — Ưu tiên built-in trước khi thêm dependency
2. **Ít thư viện** — Mỗi package là khoản nợ kỹ thuật, chọn có chủ đích
3. **Không hardcode** — Env/config/constants cho mọi giá trị có thể thay đổi
4. **Config chuẩn** — Validate env khi khởi động (fail-fast), typed, tách môi trường
5. **Type-safe** — Strict mode bắt buộc, schema dùng chung FE & BE
6. **File nhỏ** — Mỗi file ≤ 300 dòng, một trách nhiệm rõ ràng
7. **Test first** — Coverage ≥ 80% không phải mục tiêu, là điều kiện merge
8. **Security by default** — Validate input, không trust client, multi-tenant safe
9. **Deploy an toàn** — Không deploy tay, luôn qua script (fail-fast + health check + rollback tự động)

---

## QUY TẮC BỔ SUNG — INCREMENTAL REFACTOR & CODE COMMENTS

> **Cập nhật**: 08/2026 — Bổ sung theo yêu cầu team lead.

### Quy tắc file ≤ 300 dòng (bắt buộc)

- Mọi file mới tạo **PHẢI** ≤ 300 dòng. Không ngoại lệ.
- Khi sửa một file hiện tại vượt 300 dòng → **bắt buộc refactor** file đó thành các module nhỏ hơn ngay trong cùng PR/commit.
- Chiến lược tách: component con, utility functions, hooks, service layer, constants file.

### Comment & Documentation bằng tiếng Anh

- **Tất cả** code comments, JSDoc, function descriptions **PHẢI** viết bằng **tiếng Anh**.
- Không dùng tiếng Việt trong comment code (user-facing strings/labels vẫn dùng tiếng Việt bình thường).
- Comment phải **giải thích "tại sao"** (why), không chỉ lặp lại "cái gì" (what).

### Incremental Refactor — "Chạm đâu dọn đó"

- Khi mở một file để thêm/sửa tính năng → **tiện thể refactor** luôn:
  - Xóa dead code, import thừa
  - Thay `any` bằng type cụ thể
  - Tách component/function nếu file đang dài
  - Cải thiện naming cho rõ ràng hơn
  - Thêm comment cho logic phức tạp
- **Không** tạo PR riêng cho refactor nhỏ lẻ — gộp luôn vào PR tính năng.
- Mục tiêu: mỗi lần chạm file, file đó phải **tốt hơn** so với trước khi mở.

---

## MÔI TRƯỜNG KIỂM THỬ LOCAL & TÀI KHOẢN TEST

> **Lưu ý**: Dùng tài khoản này khi chạy E2E test / kiểm thử UI trình duyệt tự động.

| Thông tin | Giá trị |
|:---|:---|
| **URL Đăng nhập** | `http://localhost:3012/login` |
| **Email test** | `marissxinione@hotmail.com` |
| **Mật khẩu** | `marissxinione@hotmail.com` |
| **Khách hàng test mẫu** | `Duy Nger` (dùng để test gửi/nhận tin nhắn và menu thao tác) |


