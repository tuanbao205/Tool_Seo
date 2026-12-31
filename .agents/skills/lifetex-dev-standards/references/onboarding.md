# Developer Onboarding Guide

> Hướng dẫn cho developer mới gia nhập dự án — từ setup môi trường đến commit đầu tiên.
> Mục tiêu: Dev mới productive trong vòng 1 ngày, tự tin trong vòng 1 tuần.

---

## MỤC LỤC

1. [Ngày 1 — Setup môi trường](#1-ngày-1--setup-môi-trường)
2. [Hiểu kiến trúc dự án](#2-hiểu-kiến-trúc-dự-án)
3. [Quy trình làm việc hàng ngày](#3-quy-trình-làm-việc-hàng-ngày)
4. [Tài liệu cần đọc trước khi code](#4-tài-liệu-cần-đọc-trước-khi-code)
5. [Câu hỏi thường gặp (FAQ)](#5-câu-hỏi-thường-gặp-faq)
6. [Checklist hoàn thành onboarding](#6-checklist-hoàn-thành-onboarding)

---

## 1. NGÀY 1 — SETUP MÔI TRƯỜNG

### Prerequisites (cài trước khi bắt đầu)

```bash
# ─── Node.js ────────────────────────────────────────────────────
# Cài nvm (Node Version Manager)
# macOS/Linux:
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
# Windows:
winget install CoreyButler.NVMforWindows

# Cài và dùng đúng version Node
nvm install --lts
nvm use --lts
node -v  # phải là v22.x hoặc mới hơn

# ─── Package Manager ─────────────────────────────────────────────
npm install -g pnpm@latest
pnpm -v  # phải là 9.x hoặc mới hơn

# ─── Git ─────────────────────────────────────────────────────────
git --version  # phải có sẵn
git config --global user.name "Tên Của Bạn"
git config --global user.email "email@company.com"

# ─── Docker (cho database local) ─────────────────────────────────
# macOS: Docker Desktop
# Windows: Docker Desktop
# Linux: sudo apt install docker.io docker-compose-v2
docker --version
docker compose version

# ─── IDE khuyến nghị: VS Code ────────────────────────────────────
# Extensions bắt buộc:
# - Biome (lint/format)
# - TypeScript Importer
# - Prisma / Drizzle (nếu dùng)
# - GitLens
# - Error Lens
# - Tailwind CSS IntelliSense (nếu dùng Tailwind)
```

### Clone và setup dự án

```bash
# 1. Clone repo
git clone git@github.com:org/project.git
cd project

# 2. Setup SSH key nếu chưa có
ssh-keygen -t ed25519 -C "email@company.com"
cat ~/.ssh/id_ed25519.pub  # copy lên GitHub/GitLab Settings

# 3. Cài dependencies
pnpm install

# 4. Copy và cấu hình env
cp .env.example .env.local
# Điền các biến theo hướng dẫn trong .env.example
# Hỏi Tech Lead để lấy giá trị DATABASE_URL, JWT_SECRET... cho môi trường dev

# 5. Khởi động database local bằng Docker
docker compose up -d
# Đợi khoảng 10-15 giây cho DB khởi động

# 6. Chạy database migration
pnpm db:migrate

# 7. Seed dữ liệu mẫu (nếu có)
pnpm db:seed

# 8. Khởi động dev server
pnpm dev
# → Backend: http://localhost:3001
# → Frontend: http://localhost:3000
# → API Docs: http://localhost:3001/api/docs

# 9. Verify mọi thứ đang chạy
curl http://localhost:3001/api/health
# → {"status":"ok","checks":{"database":"up"}}
```

### Tài khoản và quyền truy cập cần xin

Nhờ Tech Lead/Manager cấp quyền truy cập vào:

```
✅ Git repository (GitHub/GitLab)
✅ Project management (Jira/Linear/Notion)
✅ Communication (Slack/Teams/Discord — join channels: #dev, #alerts, #general)
✅ Staging environment (URL + credentials)
✅ Error tracking (Sentry)
✅ Monitoring dashboard (Grafana/Datadog) nếu có
✅ CI/CD pipeline (GitHub Actions/GitLab CI)
✅ Shared password manager (1Password/Bitwarden Teams)
```

---

## 2. HIỂU KIẾN TRÚC DỰ ÁN

### Đọc trong ngày đầu tiên

1. **README.md** — Tổng quan dự án, cách chạy, các lệnh quan trọng
2. **docs/standards/README.md** — Index tài liệu chuẩn
3. **docs/adr/** — Các quyết định kiến trúc đã được đưa ra (ADR)
4. Hỏi Tech Lead: "Walk me through the codebase" (30 phút)

### Sơ đồ kiến trúc tổng quan

```
┌─────────────────────────────────────────────────────────────┐
│                    [MONOREPO ROOT]                           │
│                                                             │
│  ┌──────────────────┐        ┌──────────────────────────┐  │
│  │   apps/web        │        │   apps/api                │  │
│  │   (Next.js FE)    │◄──────►│   (NestJS/Express BE)     │  │
│  │                  │  REST  │                          │  │
│  │  components/     │  API   │  modules/                │  │
│  │  features/       │        │    auth/                 │  │
│  │  app/ (routes)   │        │    orders/               │  │
│  └──────────────────┘        │    ...                   │  │
│                              └──────────┬───────────────┘  │
│  ┌──────────────────┐                   │                   │
│  │  packages/shared  │                   │ ORM/ODM           │
│  │  (Zod schema +   │◄──────────────────┤                   │
│  │   shared types)  │                   │                   │
│  └──────────────────┘        ┌──────────▼───────────────┐  │
│                              │   Database                │  │
│                              │   (PostgreSQL / MongoDB)  │  │
│                              └──────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### Luồng một request API điển hình

```
Client (Browser/Mobile)
  → Request: POST /api/v1/orders (với Bearer token)
  → [Nginx/Load Balancer]
  → [Rate Limiter Middleware]
  → [JWT Auth Guard] — verify token, extract userId + workspaceId
  → [Validation Pipe] — validate request body qua Zod/DTO
  → [Controller] — route handling, gọi Service
  → [Service] — business logic
  → [Repository/ORM] — DB query (luôn có workspaceId filter)
  → [Database]
  → [Transform Interceptor] — wrap response thành format chuẩn
  → Response: { success: true, statusCode: 201, data: {...} }
```

---

## 3. QUY TRÌNH LÀM VIỆC HÀNG NGÀY

### Morning checklist

```bash
# 1. Pull code mới nhất
git checkout develop
git pull origin develop

# 2. Đồng bộ dependencies nếu có thay đổi
pnpm install

# 3. Chạy migration nếu có migration mới
pnpm db:migrate

# 4. Khởi động dev server
pnpm dev
```

### Quy trình nhận và hoàn thành task

```
1. Nhận task từ PM/Jira/Linear
2. Đặt câu hỏi làm rõ nếu requirements chưa rõ
3. Tạo branch từ develop: git checkout -b feature/<task-id>-short-desc
4. Triển khai theo quy trình 6 bước (xem SKILL.md chính)
5. Self-review: chạy lint, typecheck, test
6. Tạo PR với description đầy đủ
7. Request review từ ít nhất 1 người
8. Sau khi approve: merge vào develop
9. Báo đội test để verify trên staging
10. Xóa feature branch
```

### Daily standup format (15 phút)

```
1. Hôm qua tôi đã làm gì? (kết quả, không phải hoạt động)
2. Hôm nay tôi sẽ làm gì?
3. Có blocker nào không?

→ Nếu có blocker: nói ngay, không chờ đến cuối ngày
→ Nếu sẽ trễ deadline: báo sớm, đề xuất giải pháp
```

---

## 4. TÀI LIỆU CẦN ĐỌC TRƯỚC KHI CODE

Đọc theo thứ tự này trong tuần đầu:

| Ngày | Tài liệu | Mục đích |
|------|---------|---------|
| Ngày 1 | README.md + docs/adr/ | Hiểu dự án tổng thể |
| Ngày 1 | docs/standards/01-developer-workflow.md | Hiểu quy trình làm việc |
| Ngày 2 | docs/standards/02-technical-standards.md | Hiểu chuẩn kỹ thuật |
| Ngày 2 | references/code-standards.md | Patterns cụ thể |
| Ngày 3 | references/db-and-api-spec.md | DB và API design |
| Ngày 3 | references/testing-guide.md | Cách viết test |
| Ngày 4 | references/security-policy.md | Bảo mật — bắt buộc |
| Ngày 4 | references/accessibility.md | WCAG 2.2 — cần khi làm UI |
| Ngày 5 | references/gdpr-data-privacy.md | Data privacy — khi xử lý PII |
| Ngày 5 | references/microservices-scaling.md | Scale strategy — khi cần |
| Ngày 5 | Đọc source code hiện tại | Hiểu codebase thực tế |

### Lệnh quan trọng cần nhớ

```bash
# Development
pnpm dev              # Chạy tất cả (monorepo)
pnpm dev --filter web # Chạy chỉ frontend
pnpm dev --filter api # Chạy chỉ backend

# Code quality
pnpm typecheck        # TypeScript check
pnpm lint             # Lint check
pnpm lint:fix         # Auto-fix lint

# Testing
pnpm test             # Unit tests
pnpm test:watch       # Watch mode
pnpm test:coverage    # Coverage report
pnpm test:e2e         # E2E tests

# Database
pnpm db:migrate       # Chạy migration
pnpm db:migrate:rollback  # Rollback migration
pnpm db:seed          # Seed dữ liệu mẫu
pnpm db:studio        # Mở GUI xem DB (Drizzle Studio / Prisma Studio)

# Build
pnpm build            # Build tất cả
pnpm build --filter api  # Build chỉ backend
```

---

## 5. CÂU HỎI THƯỜNG GẶP (FAQ)

### Q: Commit trực tiếp vào main/develop được không?

**A: Không.** Tất cả thay đổi phải qua Pull Request, dù nhỏ đến đâu. `main` và `develop` được bảo vệ bằng branch protection rules — Git sẽ không cho phép push trực tiếp.

---

### Q: Tôi cần deploy lên staging để test thì làm thế nào?

**A:** Mỗi PR vào `develop` sẽ được CI/CD tự động deploy lên staging sau khi merge. Nếu cần test trước khi merge, báo Tech Lead để được hỗ trợ.

---

### Q: Tôi không biết cách giải quyết vấn đề — hỏi ai?

**A:** Thứ tự ưu tiên:
1. Đọc code hiện tại (tìm pattern tương tự trong codebase)
2. Đọc tài liệu (docs/standards/, references/)
3. Tìm kiếm GitHub issues / ADR
4. Hỏi đồng nghiệp qua Slack (không cần ngại)
5. Hỏi Tech Lead (với context đầy đủ: đã thử gì, vấn đề cụ thể là gì)

---

### Q: PR của tôi bị reject vì gì?

**A:** Các lý do phổ biến:
- TypeScript errors (`tsc --noEmit` thất bại)
- Lint errors
- Thiếu test hoặc coverage < 80%
- Hardcode giá trị thay vì dùng env/constants
- File > 300 dòng chưa được tách
- API response không đúng format chuẩn
- Thiếu multi-tenant safety (query không có workspaceId filter)

→ Chạy lại: `pnpm typecheck && pnpm lint && pnpm test` trước khi tạo PR.

---

### Q: Tôi muốn thêm một thư viện mới?

**A:** Cần trả lời 5 câu hỏi này trước:
1. Framework đã có built-in chưa?
2. Package còn được maintain không?
3. Bundle size tăng bao nhiêu?
4. Kéo theo bao nhiêu sub-dependencies?
5. Tự viết < 40 dòng được không?

Nếu vẫn cần thêm: ghi rõ lý do trong PR description. Tech Lead sẽ review.

---

### Q: Tôi gặp lỗi database migration thất bại?

**A:**
```bash
# 1. Xem lỗi chi tiết
pnpm db:migrate 2>&1

# 2. Reset database local nếu môi trường dev
docker compose down -v  # XÓA hết data local
docker compose up -d
pnpm db:migrate         # Chạy lại từ đầu

# KHÔNG làm điều này trên staging/production — báo Tech Lead
```

---

### Q: Khi nào cần tạo ADR?

**A:** Tạo ADR khi quyết định:
- Chọn technology/library mới quan trọng
- Thay đổi kiến trúc đáng kể
- Quyết định sẽ khó thay đổi sau này
- Team đã tranh luận > 30 phút về cùng vấn đề

Không cần ADR cho: quyết định nhỏ, style code, tên biến.

---

## 6. CHECKLIST HOÀN THÀNH ONBOARDING

Đánh dấu từng mục sau khi hoàn thành:

### Tuần 1 — Setup & Học

```
✅ Môi trường
  - [ ] Dev environment chạy thành công (pnpm dev)
  - [ ] Health check trả về "ok"
  - [ ] Có thể connect DB và chạy migration
  - [ ] IDE được setup với extensions cần thiết

✅ Quyền truy cập
  - [ ] Git repo — có thể clone và push
  - [ ] Staging environment — có thể truy cập
  - [ ] Project management — thấy được tasks
  - [ ] Communication channels — đã join

✅ Kiến thức nền
  - [ ] Đã đọc README.md
  - [ ] Đã đọc docs/standards/ (cả 2 file)
  - [ ] Đã đọc references/ (code-standards, testing-guide, security-policy)
  - [ ] Đã nói chuyện với Tech Lead về kiến trúc
  - [ ] Hiểu luồng request từ client đến DB

✅ Thực hành
  - [ ] Đã chạy toàn bộ unit test thành công
  - [ ] Đã tạo 1 commit và 1 PR (dù nhỏ)
  - [ ] Hiểu quy trình code review
```

### Tuần 2 — Làm việc độc lập

```
  - [ ] Hoàn thành task đầu tiên từ đầu đến merge
  - [ ] Viết được unit test cho code của mình
  - [ ] PR được approve mà không cần sửa nhiều lần
  - [ ] Có thể review PR của người khác (nhận xét cơ bản)
  - [ ] Biết cách debug khi gặp lỗi
```

### Sau 1 tháng

```
  - [ ] Làm việc hoàn toàn độc lập với tasks thông thường
  - [ ] Có thể hướng dẫn người mới về môi trường setup
  - [ ] Hiểu toàn bộ business logic của module mình phụ trách
  - [ ] Tham gia review PR một cách có ý nghĩa
  - [ ] Biết khi nào cần escalate vấn đề và escalate cho ai
```

---

*Cập nhật README ngay nếu bạn phát hiện hướng dẫn lỗi thời hoặc thiếu — contribution hoan nghênh!*
