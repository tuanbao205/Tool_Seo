# Incident Response Reference

> Quy trình xử lý sự cố production — áp dụng mọi dự án.
> Đọc khi: production down, performance degraded, security breach, hotfix cần gấp.

---

## MỤC LỤC

1. [Phân loại sự cố (Severity Levels)](#1-phân-loại-sự-cố-severity-levels)
2. [Quy trình xử lý sự cố](#2-quy-trình-xử-lý-sự-cố)
3. [Hotfix Process — Fix Production Khẩn Cấp](#3-hotfix-process--fix-production-khẩn-cấp)
4. [Runbook — Các tình huống phổ biến](#4-runbook--các-tình-huống-phổ-biến)
5. [Postmortem Template](#5-postmortem-template)
6. [Escalation Matrix](#6-escalation-matrix)

---

## 1. PHÂN LOẠI SỰ CỐ (SEVERITY LEVELS)

| Severity | Mô tả | Ví dụ | Response Time | Escalation |
|---------|-------|-------|------------|-----------|
| **SEV-1** 🔴 | Production hoàn toàn không hoạt động | App down, DB down, data loss | < 15 phút | Ngay lập tức |
| **SEV-2** 🟠 | Tính năng quan trọng bị ảnh hưởng | Login thất bại, thanh toán lỗi | < 30 phút | < 1 giờ |
| **SEV-3** 🟡 | Tính năng phụ bị ảnh hưởng, có workaround | Report chậm, upload lỗi | < 4 giờ | Ngày hôm đó |
| **SEV-4** 🟢 | Vấn đề nhỏ, không ảnh hưởng nghiệp vụ | UI bug, typo, cảnh báo log | Sprint tiếp theo | Không cần |

---

## 2. QUY TRÌNH XỬ LÝ SỰ CỐ

### Timeline chuẩn

```
T+0:00  PHÁT HIỆN
  → Ai phát hiện đầu tiên: thông báo ngay cho team (Slack/Teams/Zalo)
  → Ghi lại: "Phát hiện lúc HH:MM — [mô tả ngắn gọn]"

T+0:05  ĐÁNH GIÁ MỨC ĐỘ
  → Xác định Severity Level (SEV-1 đến SEV-4)
  → Chỉ định Incident Commander (IC) — người dẫn dắt xử lý
  → Tạo incident channel: #incident-YYYY-MM-DD-short-description

T+0:15  THÔNG BÁO
  → Cập nhật status page (nếu có): https://status.example.com
  → Thông báo stakeholders theo mức SEV:
     SEV-1/2: CTO + PM ngay lập tức
     SEV-3:   PM trong 1 giờ
     SEV-4:   Ghi ticket, không thông báo khẩn

T+0:30  ĐIỀU TRA & GIẢM THIỂU
  → Incident Commander: điều phối, không tự mình debug
  → Assign team members vào các mảng cụ thể
  → Log mọi action vào incident channel
  → Mục tiêu: giảm thiểu impact TRƯỚC, root cause SAU

T+X:00  KHẮC PHỤC
  → Apply fix (hotfix hoặc rollback — xem mục 3)
  → Verify: health check, monitoring dashboard, manual test
  → Thông báo "RESOLVED" + summary vào channel

T+24h  POSTMORTEM
  → Viết postmortem (mục 5)
  → Share với toàn team
  → Action items: assign owner + deadline
```

### Vai trò trong incident

| Vai trò | Trách nhiệm |
|---------|------------|
| **Incident Commander (IC)** | Điều phối, quyết định, giao việc — KHÔNG tự debug |
| **Technical Lead** | Điều tra root cause, quyết định fix approach |
| **Developer on-call** | Implement fix, deploy |
| **Communication Lead** | Cập nhật status page, thông báo stakeholders |
| **Scribe** | Ghi lại timeline và mọi action vào incident channel |

---

## 3. HOTFIX PROCESS — FIX PRODUCTION KHẨN CẤP

### Khi nào dùng hotfix?

```
✅ Dùng hotfix (tách từ main) khi:
   - SEV-1 hoặc SEV-2
   - Bug chỉ có trên production, không có trên develop
   - develop hiện tại chứa code chưa sẵn sàng release
   - Cần deploy ngay mà không thể deploy toàn bộ develop

✅ Dùng fast-track release từ develop khi:
   - Bug cũng có trên develop
   - develop đang ở trạng thái sạch, sẵn sàng deploy
```

### Hotfix workflow

```bash
# ─── 1. Tạo hotfix branch từ main (KHÔNG phải develop) ─────────
git checkout main
git pull origin main
git checkout -b hotfix/YYYY-MM-DD-short-description
# Ví dụ: hotfix/2026-08-07-fix-payment-timeout

# ─── 2. Fix bug ─────────────────────────────────────────────────
# Implement fix tối thiểu — không refactor, không thêm feature
# Focus: sửa bug cụ thể gây incident, không hơn không kém

# ─── 3. Test nhanh ──────────────────────────────────────────────
pnpm test                    # unit test liên quan
pnpm build                   # đảm bảo build thành công
# Manual test kịch bản cụ thể gây incident

# ─── 4. Commit ──────────────────────────────────────────────────
git commit -m "hotfix(payment): sửa timeout khi gọi payment gateway

Root cause: connection timeout mặc định 5s quá thấp với payment API
Fix: tăng lên 30s, thêm retry 3 lần với exponential backoff
Incident: #incident-2026-08-07-payment-timeout
Severity: SEV-2"

# ─── 5. Tạo PR vào main ─────────────────────────────────────────
# PR title: "hotfix: sửa payment timeout — SEV-2"
# Yêu cầu: ít nhất 1 người review (không bypass review kể cả khẩn cấp)
# Trong trường hợp đặc biệt cần deploy NGAY: IC quyết định, ghi lại lý do

# ─── 6. Merge vào main và deploy ────────────────────────────────
git checkout main
git merge hotfix/2026-08-07-fix-payment-timeout
git tag v1.2.1                # Semantic version: PATCH bump
git push origin main --tags

# ─── 7. Deploy production ────────────────────────────────────────
# Chạy deployment script / CI pipeline
# Verify bằng health check + manual test

# ─── 8. Merge hotfix vào develop (QUAN TRỌNG — không bỏ bước này) ──
git checkout develop
git merge hotfix/2026-08-07-fix-payment-timeout
git push origin develop

# ─── 9. Xóa hotfix branch ────────────────────────────────────────
git branch -d hotfix/2026-08-07-fix-payment-timeout
git push origin --delete hotfix/2026-08-07-fix-payment-timeout
```

### Rollback (khi hotfix không kịp hoặc không an toàn)

```bash
# Option 1: Rollback Git (revert commit cuối)
git revert HEAD --no-commit
git commit -m "revert: rollback deployment gây incident"
git push origin main

# Option 2: Rollback theo version tag (an toàn hơn)
git checkout v1.2.0           # version cuối ổn định
git checkout -b rollback/to-v1.2.0
# → PR vào main → deploy ngay

# Option 3: PM2 rollback (nếu dùng PM2)
pm2 deploy ecosystem.config.js production revert 1

# ✅ Sau khi rollback: thông báo "MITIGATED — đang điều tra root cause"
# Không vội fix lại cho đến khi hiểu rõ root cause
```

---

## 4. RUNBOOK — CÁC TÌNH HUỐNG PHỔ BIẾN

### App hoàn toàn không phản hồi (SEV-1)

```bash
# 1. Kiểm tra process
pm2 list                      # app đang chạy không?
pm2 logs --lines 100          # lỗi gì?

# 2. Kiểm tra resources
free -h                       # RAM
df -h                         # Disk
top                           # CPU

# 3. Kiểm tra DB
psql $DATABASE_URL -c "SELECT 1"    # PostgreSQL
mongosh $MONGODB_URI --eval "db.runCommand({ping:1})"  # MongoDB

# 4. Kiểm tra external services (nếu có)
curl -I https://api.payment-gateway.com/health

# 5. Restart app (sau khi biết root cause)
pm2 restart all
# hoặc: pm2 reload all (zero-downtime)

# 6. Verify
curl https://api.example.com/api/health
```

### Database slow / query timeout

```sql
-- Xem query đang chạy (PostgreSQL)
SELECT pid, now() - pg_stat_activity.query_start AS duration, query, state
FROM pg_stat_activity
WHERE (now() - pg_stat_activity.query_start) > interval '5 seconds';

-- Kill query đang chạy quá lâu
SELECT pg_cancel_backend(pid);  -- cancel gracefully
SELECT pg_terminate_backend(pid);  -- force terminate

-- Xem lock
SELECT * FROM pg_locks l
JOIN pg_stat_activity a ON l.pid = a.pid
WHERE granted = false;

-- Top slow queries
SELECT query, calls, mean_exec_time, total_exec_time
FROM pg_stat_statements
ORDER BY mean_exec_time DESC
LIMIT 20;
```

### Memory leak / OOM

```bash
# 1. Xem memory usage theo process
pm2 monit
# hoặc:
node --max-old-space-size=4096 dist/main.js  # tăng heap tạm thời

# 2. Heap dump để phân tích
node --inspect dist/main.js
# Kết nối Chrome DevTools: chrome://inspect

# 3. Giải pháp tạm: restart scheduled
# ecosystem.config.js:
# max_memory_restart: '1G'  — PM2 tự restart khi vượt ngưỡng

# 4. Sau khi ổn định: điều tra root cause bằng heapdump
```

### High error rate sau deploy

```bash
# 1. Xem logs ngay sau deploy
pm2 logs --lines 500 | grep "ERROR"

# 2. So sánh error rate trước/sau deploy (Grafana / Datadog)

# 3. Rollback ngay nếu error rate > 5%
# (xem Rollback section bên trên)

# 4. Kiểm tra: biến môi trường đã đúng chưa?
pm2 env <app-id>
```

---

## 5. POSTMORTEM TEMPLATE

> **Nguyên tắc blameless**: Postmortem không nhằm tìm người có lỗi, mà tìm quy trình/hệ thống cần cải thiện.

```markdown
# Postmortem: [Tên sự cố]

**Date**: YYYY-MM-DD
**Severity**: SEV-X
**Duration**: X giờ Y phút (từ HH:MM đến HH:MM)
**Impact**: [Mô tả: bao nhiêu user bị ảnh hưởng? Tính năng nào? Dữ liệu có mất không?]
**Author(s)**: [Tên người viết]
**Status**: [Draft / In Review / Final]

---

## Tóm tắt (1-2 câu)

[Mô tả ngắn gọn: sự cố là gì, tác động ra sao, đã giải quyết thế nào]

---

## Timeline

| Thời gian | Sự kiện |
|-----------|---------|
| HH:MM | Phát hiện sự cố |
| HH:MM | Incident Commander được chỉ định |
| HH:MM | [Action A] |
| HH:MM | Root cause được xác định |
| HH:MM | Fix được deploy |
| HH:MM | Sự cố được giải quyết |

---

## Root Cause

[Mô tả chi tiết nguyên nhân gốc rễ. Không phải "ai làm sai" mà là "hệ thống/quy trình nào đã không ngăn chặn được sự cố này?"]

---

## Contributing Factors (yếu tố góp phần)

- [Yếu tố 1]
- [Yếu tố 2]

---

## Điều gì đã hoạt động tốt

- [Monitoring alert phát hiện kịp thời]
- [Rollback procedure rõ ràng]

---

## Điều gì cần cải thiện

- [Không có alert cho case này]
- [Deployment checklist chưa cover trường hợp X]

---

## Action Items

| # | Hành động | Owner | Priority | Deadline |
|---|----------|-------|---------|---------|
| 1 | Thêm alert cho [metric X] | @dev | P1 | 2026-08-14 |
| 2 | Viết test cho edge case | @dev | P2 | 2026-08-21 |
| 3 | Cập nhật runbook | @tech-lead | P2 | 2026-08-21 |
```

---

## 6. ESCALATION MATRIX

| Severity | Thông báo ngay | Trong 1 giờ | Trong 4 giờ |
|---------|--------------|------------|------------|
| SEV-1 | On-call dev + Tech Lead + CTO | PM + Stakeholders chính | Tất cả liên quan |
| SEV-2 | On-call dev + Tech Lead | PM | — |
| SEV-3 | On-call dev | PM (nếu ảnh hưởng UX đáng kể) | — |
| SEV-4 | Tạo ticket | — | — |

### On-call rotation (khuyến nghị)

```
✅ Rotation hàng tuần — 1 dev primary + 1 dev backup
✅ Handoff vào đầu tuần: current state, known issues, pending deployments
✅ Bù giờ / đổi ngày nghỉ khi xử lý incident ngoài giờ (SEV-1/2)
✅ Mọi incident ngoài giờ phải được ghi lại trong postmortem
```
