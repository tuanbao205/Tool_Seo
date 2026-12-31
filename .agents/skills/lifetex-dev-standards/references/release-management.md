# Release Management Reference

> Quy trình release, versioning, changelog và rollback — áp dụng mọi dự án.
> Đọc khi: chuẩn bị release, deploy lên production, hotfix, rollback.

---

## MỤC LỤC

1. [Semantic Versioning chuẩn](#1-semantic-versioning-chuẩn)
2. [Release Workflow](#2-release-workflow)
3. [Changelog chuẩn (Keep a Changelog)](#3-changelog-chuẩn-keep-a-changelog)
4. [Pre-release Checklist](#4-pre-release-checklist)
5. [Deployment Procedure](#5-deployment-procedure)
6. [Rollback Procedure](#6-rollback-procedure)
7. [Environment Management](#7-environment-management)

---

## 1. SEMANTIC VERSIONING CHUẨN

```
MAJOR.MINOR.PATCH[-prerelease][+build]

MAJOR: Breaking change — không tương thích ngược
  Ví dụ: đổi API response format, xóa endpoint, thay đổi auth scheme
  → Tăng MAJOR, reset MINOR và PATCH về 0: 1.5.3 → 2.0.0

MINOR: Tính năng mới — tương thích ngược (backward compatible)
  Ví dụ: thêm endpoint mới, thêm optional field vào response
  → Tăng MINOR, reset PATCH về 0: 1.5.3 → 1.6.0

PATCH: Bug fix — tương thích ngược
  Ví dụ: sửa lỗi logic, fix typo, cải thiện error message
  → Tăng PATCH: 1.5.3 → 1.5.4
```

### Pre-release versions

```
v2.0.0-alpha.1     — Early testing, có thể thay đổi lớn
v2.0.0-beta.1      — Feature complete, đang test
v2.0.0-rc.1        — Release Candidate — gần như final
v2.0.0             — Stable release
```

### Áp dụng nhất quán

```
✅ package.json / pyproject.toml / pom.xml: version field
✅ Git tag: v1.2.3 (có prefix "v")
✅ Docker image: myapp:1.2.3 và myapp:latest
✅ API version trong URL: /api/v1 (chỉ tăng khi breaking change)
✅ GET /api/version endpoint: { "version": "1.2.3" }
✅ CHANGELOG.md: ghi rõ mỗi version thay đổi gì
```

---

## 2. RELEASE WORKFLOW

### Quy trình release chuẩn (Git Flow)

```bash
# ─── Chuẩn bị release từ develop ────────────────────────────────

# 1. Tạo release branch từ develop
git checkout develop
git pull origin develop
git checkout -b release/v1.3.0

# 2. Bump version
# Node.js:
npm version 1.3.0 --no-git-tag-version
# Python:
sed -i 's/version = ".*"/version = "1.3.0"/' pyproject.toml

# 3. Cập nhật CHANGELOG.md (xem mục 3)
# 4. Commit version bump
git commit -am "chore(release): bump version to 1.3.0"

# ─── Pre-release testing ─────────────────────────────────────────

# 5. Deploy lên staging
git push origin release/v1.3.0
# CI/CD tự deploy lên staging

# 6. QA testing trên staging (ít nhất 1 ngày)
# 7. Sửa bug tìm thấy trong release branch (KHÔNG thêm feature mới)

# ─── Merge và tag ────────────────────────────────────────────────

# 8. Merge vào main
git checkout main
git merge --no-ff release/v1.3.0 -m "release: v1.3.0"
git tag -a v1.3.0 -m "Release v1.3.0 — [mô tả ngắn nội dung release]"
git push origin main --tags

# 9. Merge ngược lại develop (bắt buộc — để bugfix trong release được sync)
git checkout develop
git merge --no-ff release/v1.3.0
git push origin develop

# 10. Xóa release branch
git branch -d release/v1.3.0
git push origin --delete release/v1.3.0
```

### Fast release (dự án nhỏ / team nhỏ)

```bash
# Với dự án nhỏ không cần release branch phức tạp:

# 1. Merge feature PRs vào develop
# 2. Khi sẵn sàng release:
git checkout main
git merge develop
git tag v1.3.0
git push origin main --tags

# 3. Deploy production
```

---

## 3. CHANGELOG CHUẨN (KEEP A CHANGELOG)

File `CHANGELOG.md` ở root directory — commit vào repo — cập nhật mỗi release.

### Format chuẩn

```markdown
# Changelog

Tất cả thay đổi đáng chú ý của dự án được ghi lại tại đây.
Format theo [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
Versioning theo [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]
### Added
- Tính năng đang phát triển, chưa release

---

## [1.3.0] — 2026-08-07

### Added (Thêm mới)
- API quản lý đơn hàng (Orders CRUD): POST, GET, PUT, DELETE `/api/v1/orders`
- Tính năng xuất báo cáo đơn hàng ra Excel
- Webhook nhận thông báo từ payment gateway

### Changed (Thay đổi)
- Cải thiện performance danh sách khách hàng: thêm index, giảm query time 60%
- Cập nhật response format: thêm field `requestId` vào mọi response

### Deprecated (Sắp bỏ)
- `GET /api/v1/orders/list` — sẽ bị xóa ở v2.0. Dùng `GET /api/v1/orders` thay thế.

### Fixed (Sửa lỗi)
- Sửa lỗi timeout khi tạo đơn hàng với số lượng item > 100
- Sửa lỗi UI không cập nhật status đơn hàng real-time

### Security (Bảo mật)
- Vá lỗ hổng IDOR trên endpoint GET /api/v1/orders/:id (không verify ownership)

---

## [1.2.1] — 2026-07-15

### Fixed
- Hotfix: sửa lỗi payment timeout (incident-2026-07-15)

---

## [1.2.0] — 2026-07-01
...
```

### Quy tắc viết CHANGELOG

```
✅ Dùng thì hiện tại đơn (không phải quá khứ): "Thêm API..." không phải "Đã thêm API..."
✅ Mỗi entry đủ thông tin để người dùng quyết định có cần upgrade không
✅ Breaking changes phải được highlight rõ ràng với migration guide
✅ "Unreleased" section cho mọi thứ chưa release
✅ Cập nhật trước khi merge feature PR — không chờ đến release
```

---

## 4. PRE-RELEASE CHECKLIST

Phải hoàn thành trước khi deploy lên production:

### Technical Gate

```
✅ Code Quality
  - [ ] tsc --noEmit | mypy | type check — 0 errors
  - [ ] Lint — 0 errors, 0 warnings
  - [ ] pnpm audit — 0 high/critical vulnerabilities

✅ Testing
  - [ ] Unit test: tất cả PASS, coverage ≥ 80%
  - [ ] Integration test: tất cả PASS
  - [ ] E2E test: tất cả PASS (trên staging environment)
  - [ ] Manual smoke test trên staging (luồng critical)

✅ Database
  - [ ] Migration đã chạy trên staging và thành công
  - [ ] Rollback migration đã test (nếu có migration)
  - [ ] Data backup production đã được chụp (trước khi deploy)

✅ Performance
  - [ ] Load test trên staging (nếu là release lớn)
  - [ ] API response time P95 trong ngưỡng SLA
  - [ ] Không có N+1 queries mới

✅ Security
  - [ ] Security checklist đã qua (xem security-policy.md)
  - [ ] Không có secret mới bị hardcode
  - [ ] CHANGELOG đã ghi rõ security fixes (nếu có)
```

### Process Gate

```
✅ Documentation
  - [ ] CHANGELOG.md đã cập nhật
  - [ ] README.md đã cập nhật (nếu cần)
  - [ ] API docs / Swagger đã cập nhật
  - [ ] .env.example đã cập nhật (nếu có biến mới)
  - [ ] Breaking change đã có migration guide

✅ Stakeholder
  - [ ] PM/PO đã review và approve features
  - [ ] Đội QA đã ký off
  - [ ] Tech Lead đã approve release
  - [ ] Thông báo release window cho team

✅ Rollback Plan
  - [ ] Biết version sẽ rollback về nếu có sự cố (git tag cụ thể)
  - [ ] DB rollback migration đã sẵn sàng (nếu có schema changes)
  - [ ] Thời gian rollback ước tính: X phút
```

---

## 5. DEPLOYMENT PROCEDURE

### Deploy script chuẩn

```bash
#!/bin/bash
# deploy.sh — chạy trên server

set -e  # Exit ngay nếu có lỗi
set -o pipefail

VERSION=${1:-"latest"}
APP_NAME=${2:-"myapp"}
DEPLOY_DIR="/var/www/${APP_NAME}"
BACKUP_DIR="/var/backups/${APP_NAME}"
LOG_FILE="/var/log/${APP_NAME}/deploy-$(date +%Y%m%d-%H%M%S).log"

echo "🚀 Starting deployment of ${APP_NAME} v${VERSION}"

# ─── 1. Backup current version ────────────────────────────────────
echo "📦 Creating backup..."
mkdir -p "${BACKUP_DIR}"
cp -r "${DEPLOY_DIR}/dist" "${BACKUP_DIR}/dist-$(date +%Y%m%d-%H%M%S)" 2>/dev/null || true

# ─── 2. Pull latest code ──────────────────────────────────────────
echo "⬇️  Pulling code..."
cd "${DEPLOY_DIR}"
git fetch origin
git checkout "v${VERSION}" 2>/dev/null || git checkout main

# ─── 3. Install dependencies ─────────────────────────────────────
echo "📦 Installing dependencies..."
pnpm install --frozen-lockfile --prod

# ─── 4. Run database migration ────────────────────────────────────
echo "🗄️  Running database migration..."
pnpm db:migrate
# Nếu migration thất bại → script exit ngay (set -e)

# ─── 5. Build application ─────────────────────────────────────────
echo "🔨 Building application..."
pnpm build

# ─── 6. Reload application (zero-downtime) ────────────────────────
echo "♻️  Reloading application..."
pm2 reload "${APP_NAME}" --update-env

# ─── 7. Health check ──────────────────────────────────────────────
echo "🏥 Running health check..."
sleep 5  # Chờ app khởi động

HEALTH_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "https://api.example.com/api/health")
if [ "${HEALTH_STATUS}" != "200" ]; then
  echo "❌ Health check failed! Status: ${HEALTH_STATUS}"
  echo "🔄 Rolling back..."
  # Trigger rollback procedure
  bash "${DEPLOY_DIR}/rollback.sh"
  exit 1
fi

echo "✅ Deployment successful!"
echo "📋 Version: ${VERSION} deployed at $(date)"
```

### Zero-downtime deployment strategies

```
Option 1: PM2 reload (đơn giản, cho single server)
  pm2 reload all --update-env
  → Restart từng process một, giữ traffic

Option 2: Blue-Green (cho team có DevOps)
  → Chạy version mới song song với version cũ
  → Switch traffic khi version mới healthy
  → Rollback: switch traffic ngược lại

Option 3: Rolling deployment (Kubernetes / Docker Swarm)
  → Replace pod/container từng cái một
  → Health check trước khi tiếp tục
```

---

## 6. ROLLBACK PROCEDURE

### Khi nào rollback?

```
✅ Rollback ngay (không cần hội ý) khi:
   - Health check thất bại sau deploy
   - Error rate > 5% trong 5 phút sau deploy
   - SEV-1 incident phát sinh ngay sau deploy
   - Dữ liệu bị corrupt

✅ Hotfix thay vì rollback khi:
   - Bug nhỏ, không ảnh hưởng nhiều user
   - Rollback DB migration phức tạp / nguy hiểm hơn fix forward
   - Version mới có security fixes quan trọng
```

### Rollback procedure

```bash
#!/bin/bash
# rollback.sh

PREVIOUS_VERSION=${1:-""}  # Truyền version cụ thể hoặc để trống (rollback 1 bước)

echo "🔄 Starting rollback..."

if [ -z "${PREVIOUS_VERSION}" ]; then
  # Rollback về git tag trước đó
  PREVIOUS_VERSION=$(git describe --tags --abbrev=0 HEAD^)
  echo "Rolling back to: ${PREVIOUS_VERSION}"
fi

# 1. Checkout version trước
git checkout "v${PREVIOUS_VERSION}"

# 2. Install đúng dependencies của version đó
pnpm install --frozen-lockfile --prod

# 3. Rollback database migration (NẾU CÓ và an toàn)
# ⚠️ CHỈ rollback migration nếu không có data loss risk
read -p "Rollback database migration? (y/N): " confirm
if [ "$confirm" = "y" ]; then
  pnpm db:migrate:rollback
fi

# 4. Build
pnpm build

# 5. Reload
pm2 reload all --update-env

# 6. Health check
sleep 5
HEALTH=$(curl -s "https://api.example.com/api/health" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['status'])")
echo "Health status after rollback: ${HEALTH}"

echo "✅ Rollback to ${PREVIOUS_VERSION} complete"
```

---

## 7. ENVIRONMENT MANAGEMENT

### Phân tách môi trường bắt buộc

| Môi trường | Mục đích | DB | Deploy từ |
|-----------|---------|-----|----------|
| **Local** (development) | Dev cá nhân | DB local / Docker | Manual |
| **Staging** | Test tích hợp, QA | DB staging (clone prod) | PR vào develop tự động |
| **Production** | User thật | DB production | Merge vào main (manual approve) |

### Nguyên tắc quản lý môi trường

```
✅ Staging phải là "production-like" nhất có thể:
   - Cùng infrastructure type
   - Cùng environment variables (với values khác)
   - Dữ liệu được anonymize từ production (không dùng prod data thật)

✅ Environment variables:
   - Local:   .env.local (gitignored)
   - Staging: CI/CD secrets / Vault
   - Prod:    Vault / Cloud Secret Manager

✅ Feature flags (nếu dùng):
   - Cho phép enable/disable feature per environment
   - Tránh phải rollback khi feature mới có vấn đề
   - Tools: LaunchDarkly / Unleash / tự implement đơn giản

✅ Database per environment:
   - Không bao giờ dùng production DB cho testing
   - Staging DB được refresh định kỳ từ production (data được anonymize)
   - Local: Docker Compose cho DB, dễ reset

✅ Monitoring per environment:
   - Staging: alert nhẹ hơn, có thể tắt ngoài giờ
   - Production: alert 24/7, PagerDuty / OpsGenie
```

### Environment-specific config pattern

```typescript
// config/environments.ts
const configs = {
  development: {
    logLevel:        "debug",
    swaggerEnabled:  true,
    rateLimitEnabled: false,
    emailSend:       false,   // dry-run mode
    paymentSandbox:  true,
  },
  staging: {
    logLevel:        "info",
    swaggerEnabled:  true,    // cho QA dùng
    rateLimitEnabled: true,
    emailSend:       true,    // nhưng chỉ gửi đến whitelist email
    paymentSandbox:  true,
  },
  production: {
    logLevel:        "warn",
    swaggerEnabled:  false,   // tắt docs production
    rateLimitEnabled: true,
    emailSend:       true,
    paymentSandbox:  false,   // real payment
  },
} as const;

export const envConfig = configs[process.env.NODE_ENV as keyof typeof configs]
  ?? configs.development;
```
