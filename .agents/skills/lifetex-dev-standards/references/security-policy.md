# Security Policy Reference

> Áp dụng cho mọi dự án — Framework/ngôn ngữ độc lập.
> Đọc khi: security audit, review PR liên quan đến auth/data, setup backend mới.

---

## MỤC LỤC

1. [OWASP Top 10 — Checklist bắt buộc](#1-owasp-top-10--checklist-bắt-buộc)
2. [Authentication & Authorization](#2-authentication--authorization)
3. [Input Validation & Sanitization](#3-input-validation--sanitization)
4. [Bảo vệ dữ liệu nhạy cảm](#4-bảo-vệ-dữ-liệu-nhạy-cảm)
5. [Multi-tenant Isolation](#5-multi-tenant-isolation)
6. [Rate Limiting & DDoS Protection](#6-rate-limiting--ddos-protection)
7. [Security Headers](#7-security-headers)
8. [Dependency Security](#8-dependency-security)
9. [Security Checklist trước khi Deploy](#9-security-checklist-trước-khi-deploy)

---

## 1. OWASP TOP 10 — CHECKLIST BẮT BUỘC

Mỗi dự án phải review và document tình trạng xử lý từng mục:

| # | Lỗ hổng | Mức độ | Biện pháp bắt buộc |
|---|---------|-------|-------------------|
| A01 | Broken Access Control | 🔴 Critical | RBAC, multi-tenant isolation, ownership check |
| A02 | Cryptographic Failures | 🔴 Critical | TLS everywhere, không hardcode secret, mã hóa PII |
| A03 | Injection (SQL, NoSQL, OS) | 🔴 Critical | Parameterized query, ORM/ODM, không concat user input |
| A04 | Insecure Design | 🟠 High | Threat modeling, deny by default |
| A05 | Security Misconfiguration | 🟠 High | Tắt debug/swagger production, security headers |
| A06 | Vulnerable Components | 🟠 High | Audit deps thường xuyên (`pnpm audit`) |
| A07 | Auth & Session Failures | 🔴 Critical | JWT ngắn hạn, refresh token rotation, brute-force protect |
| A08 | Software Integrity Failures | 🟡 Medium | Lockfile commit, verify artifact hash |
| A09 | Logging Failures | 🟡 Medium | Log đủ, không log PII/secret, audit log |
| A10 | SSRF | 🟠 High | Validate/whitelist URL user-provided |

---

## 2. AUTHENTICATION & AUTHORIZATION

### JWT Strategy chuẩn

```
Access Token:
  - Thời hạn ngắn: 15 phút (production), 1 giờ (development)
  - Chứa: userId, workspaceId, role
  - Ký bằng: RS256 (production) hoặc HS256 + secret ≥ 32 chars
  - Không chứa: password hash, sensitive PII

Refresh Token:
  - Thời hạn: 7 ngày (rolling)
  - Lưu: httpOnly cookie hoặc DB (không localStorage)
  - Rotation: mỗi lần refresh → token mới, token cũ bị invalidate
  - Revocation: lưu danh sách token đã bị revoke (hoặc dùng hash + version)
```

### RBAC (Role-Based Access Control)

```typescript
// Pattern chuẩn — áp dụng cho mọi framework
enum Role { SUPER_ADMIN, ADMIN, STAFF, CUSTOMER, GUEST }

// Permission matrix — define tường minh
const PERMISSIONS = {
  "orders:create": [Role.ADMIN, Role.STAFF],
  "orders:delete": [Role.ADMIN],
  "orders:read":   [Role.ADMIN, Role.STAFF, Role.CUSTOMER],
  "users:manage":  [Role.SUPER_ADMIN, Role.ADMIN],
} as const;

// Guard kiểm tra: user phải có đủ role VÀ ownership (multi-tenant)
```

### Nguyên tắc Authorization

```
✅ Deny by default — nếu không khai báo quyền, mặc định từ chối
✅ Principle of Least Privilege — chỉ cấp quyền tối thiểu cần thiết
✅ Verify ownership — không chỉ verify role, còn phải verify dữ liệu thuộc về user đó
✅ Server-side enforcement — không tin frontend về quyền
```

---

## 3. INPUT VALIDATION & SANITIZATION

### Nguyên tắc

```
✅ Validate trên server — không chỉ trên client
✅ Validate sớm — tại boundary (controller/route handler)
✅ Whitelist, không blacklist — định nghĩa những gì được phép, reject phần còn lại
✅ Type coercion rõ ràng — không implicit conversion
```

### Zod validation pattern (TypeScript)

```typescript
// Schema trong packages/shared — dùng cho cả FE validate form và BE validate request
const CreateOrderSchema = z.object({
  customerId: z.string().uuid(),
  total:      z.number().positive().max(999_999_999),
  note:       z.string().max(500).optional(),
  // ✅ Không cho phép fields thừa — whitelist approach
});

// Backend: ValidationPipe với whitelist: true (NestJS) hoặc zodSchema.strip() (các framework khác)
// Frontend: zodResolver(schema) trong react-hook-form
```

### SQL Injection prevention

```typescript
// ❌ NGUY HIỂM — không bao giờ làm
const users = await db.query(`SELECT * FROM users WHERE email = '${email}'`);

// ✅ AN TOÀN — parameterized query (Drizzle/Prisma/Knex/Sequelize tự xử lý)
const users = await db.select().from(usersTable).where(eq(usersTable.email, email));

// ✅ Raw SQL nếu cần — dùng placeholder
const users = await db.execute(sql`SELECT * FROM users WHERE email = ${email}`);
```

### File Upload validation

```typescript
// ✅ Checklist bắt buộc khi xử lý file upload
const ALLOWED_TYPES = ["image/jpeg", "image/png", "application/pdf"] as const;
const MAX_SIZE_MB   = 10;

function validateFile(file: Express.Multer.File) {
  // 1. Kiểm tra MIME type (content type, không chỉ extension)
  if (!ALLOWED_TYPES.includes(file.mimetype as (typeof ALLOWED_TYPES)[number])) {
    throw new BadRequestException("Loại file không được phép");
  }

  // 2. Kiểm tra kích thước
  if (file.size > MAX_SIZE_MB * 1024 * 1024) {
    throw new BadRequestException(`File không được vượt quá ${MAX_SIZE_MB}MB`);
  }

  // 3. Verify magic bytes (không chỉ dựa vào extension) — dùng thư viện file-type
  // 4. Scan virus nếu cần (ClamAV, VirusTotal API...)
}
```

---

## 4. BẢO VỆ DỮ LIỆU NHẠY CẢM

### Không bao giờ

```
❌ Commit secret, API key, DB URL, JWT secret vào Git (kể cả private repo)
❌ Log password, token, credit card, số CMND/CCCD, OTP
❌ Trả password hash trong API response
❌ Lưu password plain text — luôn hash bằng bcrypt/argon2 (cost ≥ 12)
❌ Trả stack trace đầy đủ ra client production
❌ Lưu sensitive data trong localStorage (dễ bị XSS đánh cắp)
```

### Mã hóa & Hashing

```typescript
// Password hashing — bcrypt (cost 12 đủ cho hầu hết apps)
import bcrypt from "bcrypt";
const BCRYPT_ROUNDS = 12;

const hash    = await bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
const isValid = await bcrypt.compare(plainPassword, hash);

// Dữ liệu nhạy cảm khác (số điện thoại, email để search) — dùng deterministic encryption
// hoặc hashed index nếu cần query theo giá trị đó
```

### Secret Management

```
Development:  .env.local (gitignored)
Staging:      Environment variables từ CI/CD (GitLab CI, GitHub Actions secrets)
Production:   Vault (HashiCorp) / AWS Secrets Manager / GCP Secret Manager / Doppler
              → Không bao giờ hardcode hoặc .env file trên server production
```

---

## 5. MULTI-TENANT ISOLATION

Đây là điểm bảo mật **quan trọng nhất** cho SaaS multi-tenant. Mọi vi phạm có thể dẫn đến lộ dữ liệu của khách hàng khác.

### Nguyên tắc Row-Level Security

```typescript
// ✅ MỌI query đều phải có workspaceId filter
// Không bao giờ query theo id đơn thuần mà không filter workspace

// ❌ SAI — có thể trả data của workspace khác
const order = await orderRepo.findOne({ where: { id } });

// ✅ ĐÚNG — luôn filter theo workspaceId
const order = await orderRepo.findOne({ where: { id, workspaceId } });

// ✅ ĐÚNG — thêm middleware extract workspaceId từ JWT, inject vào mọi query
// workspaceId không lấy từ request body/params — lấy từ JWT (đã verified)
```

### Checklist multi-tenant security

```
✅ workspaceId luôn được lấy từ JWT (đã verify) — KHÔNG từ request body/query
✅ Mọi findOne / findAll đều filter theo workspaceId
✅ Mọi update / delete đều verify ownership trước (findOne first)
✅ Không bao giờ expose internal IDs của tenant khác
✅ File upload: lưu theo path `/uploads/{workspaceId}/...`
✅ Background jobs: luôn scoped theo workspaceId
```

---

## 6. RATE LIMITING & DDOS PROTECTION

### Chiến lược phân tầng

```
Lớp 1 — CDN/Reverse Proxy (Cloudflare, Nginx):
  - Giới hạn tổng request từ một IP
  - Block các pattern tấn công phổ biến
  - Geographic restrictions (nếu cần)

Lớp 2 — Application Level (per endpoint):
  - Auth endpoints: 5 req/phút/IP (chống brute force)
  - Public API: 100 req/phút/IP
  - Authenticated API: 500 req/phút/user
  - Report/export: 10 req/phút/user (heavy operations)
```

### Implementation tham khảo

```typescript
// NestJS + @nestjs/throttler
ThrottlerModule.forRoot([
  { name: "short",  ttl: 60_000,  limit: 5  },  // 5 req/phút — auth
  { name: "medium", ttl: 60_000,  limit: 100 }, // 100 req/phút — public
  { name: "long",   ttl: 3600_000, limit: 10 }, // 10 req/giờ — heavy ops
])

// Express + express-rate-limit
const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 100,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, errorCode: "RATE_LIMIT_EXCEEDED", message: "Quá nhiều request" },
});
```

---

## 7. SECURITY HEADERS

Bắt buộc cho mọi backend server:

```http
# Các header tối thiểu cần có
Strict-Transport-Security: max-age=31536000; includeSubDomains  # HTTPS only
X-Content-Type-Options: nosniff                                  # No MIME sniffing
X-Frame-Options: DENY                                            # No clickjacking
X-XSS-Protection: 1; mode=block                                  # XSS filter
Content-Security-Policy: default-src 'self'                      # CSP (tùy chỉnh theo app)
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: geolocation=(), microphone=()

# Không bao giờ expose
X-Powered-By: (xóa header này — lộ tech stack)
Server: (ẩn hoặc thay bằng giá trị generic)
```

```typescript
// NestJS: app.use(helmet()) — tự set hầu hết headers trên
// Express: app.use(helmet())
// Next.js: headers() trong next.config.ts
```

---

## 8. DEPENDENCY SECURITY

### Audit thường xuyên

```bash
# Kiểm tra vulnerabilities
pnpm audit                    # Node.js
pip-audit                     # Python
mvn dependency-check:check    # Java/Maven
bundle audit                  # Ruby

# Fix tự động (vulnerability thấp)
pnpm audit --fix

# Update dependencies an toàn
npx npm-check-updates -u      # xem cần update gì
```

### Nguyên tắc dependency

```
✅ Khoá phiên bản MAJOR trong package.json (ví dụ: "^18.0.0" — không "latest")
✅ Commit lockfile (pnpm-lock.yaml / package-lock.json / yarn.lock)
✅ Review security advisories định kỳ (GitHub Dependabot / Snyk)
✅ Không dùng package không được maintain > 2 năm cho core functionality
✅ Tránh dependency với quá nhiều sub-dependencies (supply chain risk)
```

---

## 9. SECURITY CHECKLIST TRƯỚC KHI DEPLOY

Chạy checklist này trước mỗi lần deploy lên production:

### Pre-deploy Security Gate

```
✅ Secrets & Configuration
  - [ ] Không có secret/key hardcode trong code (dùng git-secrets hoặc gitleaks)
  - [ ] .env production khác hoàn toàn với .env development
  - [ ] JWT secrets ≥ 32 characters, được rotate định kỳ
  - [ ] SWAGGER_ENABLED=false trên production

✅ Authentication & Authorization
  - [ ] Tất cả route sensitive đã có auth guard
  - [ ] RBAC đã được kiểm tra đúng với từng role
  - [ ] Brute force protection trên auth endpoints

✅ Data Protection
  - [ ] Password được hash bằng bcrypt/argon2
  - [ ] PII được xử lý theo chính sách data retention
  - [ ] Không log dữ liệu nhạy cảm

✅ Multi-tenant (nếu áp dụng)
  - [ ] Mọi query có workspaceId filter
  - [ ] workspaceId luôn từ JWT, không từ request

✅ Infrastructure
  - [ ] HTTPS enforced (HSTS header)
  - [ ] Security headers đầy đủ (dùng securityheaders.com để verify)
  - [ ] CORS origins whitelist (không "*")
  - [ ] Rate limiting active trên endpoints public
  - [ ] pnpm audit — 0 high/critical vulnerabilities

✅ Monitoring
  - [ ] Error tracking active (Sentry hoặc tương đương)
  - [ ] Audit log active cho actions quan trọng
  - [ ] Alert khi có unusual spike in errors/requests
```
