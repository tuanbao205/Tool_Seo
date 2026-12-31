# GDPR & Data Privacy Reference

> Tuân thủ bảo vệ dữ liệu cá nhân — áp dụng khi dự án có user EU hoặc xử lý PII.
> Đọc khi: thiết kế data model mới, xử lý thông tin cá nhân, audit compliance, setup consent.

---

## MỤC LỤC

1. [Khái niệm cốt lõi](#1-khái-niệm-cốt-lõi)
2. [Phân loại dữ liệu cá nhân (PII)](#2-phân-loại-dữ-liệu-cá-nhân-pii)
3. [Lawful Basis — Căn cứ pháp lý xử lý dữ liệu](#3-lawful-basis--căn-cứ-pháp-lý-xử-lý-dữ-liệu)
4. [Quyền của người dùng](#4-quyền-của-người-dùng)
5. [Thiết kế hệ thống Privacy by Design](#5-thiết-kế-hệ-thống-privacy-by-design)
6. [Data Retention Policy](#6-data-retention-policy)
7. [Consent Management](#7-consent-management)
8. [Data Breach Response](#8-data-breach-response)
9. [Third-party & Vendor Compliance](#9-third-party--vendor-compliance)
10. [PDPA Vietnam — Nghị định 13/2023](#10-pdpa-vietnam--nghị-định-132023)
11. [Compliance Checklist](#11-compliance-checklist)

---

## 1. KHÁI NIỆM CỐT LÕI

| Thuật ngữ | Định nghĩa |
|----------|-----------|
| **PII** (Personal Identifiable Information) | Bất kỳ dữ liệu nào có thể dùng để xác định một cá nhân |
| **Data Controller** | Tổ chức quyết định mục đích và cách xử lý dữ liệu (thường là bạn/doanh nghiệp) |
| **Data Processor** | Đơn vị xử lý dữ liệu thay mặt Controller (AWS, SendGrid, Stripe...) |
| **Data Subject** | Người dùng/khách hàng — chủ của dữ liệu |
| **DPA** | Data Processing Agreement — hợp đồng với Processor |
| **Privacy by Design** | Tích hợp bảo vệ dữ liệu ngay từ đầu, không phải bổ sung sau |

---

## 2. PHÂN LOẠI DỮ LIỆU CÁ NHÂN (PII)

### Tier 1 — Nhận dạng trực tiếp (Bảo vệ cao nhất)

```
- Họ tên đầy đủ
- Số CMND/CCCD/Passport
- Ngày sinh + nơi sinh
- Ảnh khuôn mặt, dấu vân tay, retina scan (biometric)
- Số điện thoại
- Địa chỉ email (nếu riêng tư, không phải công khai)
- Địa chỉ nhà
- Số tài khoản ngân hàng, thẻ tín dụng
- Dữ liệu y tế, bệnh án
- Dữ liệu vị trí chính xác (GPS)
```

### Tier 2 — Nhận dạng gián tiếp (Bảo vệ trung bình)

```
- IP address (có thể là PII tùy ngữ cảnh)
- Cookie ID, Device ID
- User ID khi kết hợp với thông tin khác
- Hành vi duyệt web, lịch sử tìm kiếm
- Email công ty (có thể xác định cá nhân)
```

### Tier 3 — Dữ liệu nhạy cảm đặc biệt (Special Category)

> Cần consent **rõ ràng**, không được xử lý trừ khi có lý do chính đáng:

```
- Chủng tộc, dân tộc
- Quan điểm chính trị, tôn giáo
- Thành viên công đoàn
- Dữ liệu di truyền, sinh trắc học
- Sức khỏe thể chất và tâm thần
- Xu hướng tình dục
- Tiền án, vi phạm pháp luật
```

---

## 3. LAWFUL BASIS — CĂN CỨ PHÁP LÝ XỬ LÝ DỮ LIỆU

Mỗi hành động xử lý PII phải có **ít nhất một** trong 6 căn cứ sau:

| Căn cứ | Khi nào dùng | Ví dụ |
|-------|------------|-------|
| **Consent** | Người dùng cho phép rõ ràng | Marketing email, cookie tracking |
| **Contract** | Cần thiết để thực hiện hợp đồng | Lưu địa chỉ giao hàng |
| **Legal Obligation** | Pháp luật yêu cầu | Lưu hóa đơn thuế |
| **Vital Interests** | Bảo vệ tính mạng | Liên lạc khẩn cấp |
| **Public Task** | Nhiệm vụ công | Cơ quan nhà nước |
| **Legitimate Interests** | Lợi ích hợp pháp cân bằng với quyền cá nhân | Fraud prevention, bảo mật tài khoản |

```typescript
// Ghi lại basis trong code và DB để có thể audit
interface DataProcessingRecord {
  dataType:     "email" | "phone" | "address" | "payment_method";
  lawfulBasis:  "consent" | "contract" | "legal_obligation" | "legitimate_interests";
  purpose:      string;   // Mục đích xử lý cụ thể
  retentionDays: number;  // Bao lâu sẽ xóa
  thirdParties: string[]; // Chia sẻ với ai
}
```

---

## 4. QUYỀN CỦA NGƯỜI DÙNG

Phải implement đầy đủ endpoint để users thực hiện quyền:

| Quyền | Mô tả | Endpoint cần có | Thời hạn xử lý |
|------|-------|----------------|---------------|
| **Right to Access** | Xem toàn bộ dữ liệu của mình | `GET /api/v1/me/data-export` | < 30 ngày |
| **Right to Rectification** | Sửa dữ liệu sai | `PUT /api/v1/me/profile` | < 30 ngày |
| **Right to Erasure** (Right to be Forgotten) | Xóa toàn bộ dữ liệu | `DELETE /api/v1/me/account` | < 30 ngày |
| **Right to Portability** | Nhận dữ liệu dạng machine-readable | `GET /api/v1/me/data-export?format=json` | < 30 ngày |
| **Right to Restriction** | Tạm dừng xử lý | `POST /api/v1/me/restrict-processing` | Ngay lập tức |
| **Right to Object** | Phản đối processing cho mục đích cụ thể | `POST /api/v1/me/opt-out` | Ngay lập tức |

### Implement Right to Erasure

```typescript
// Đây là thao tác PHỨC TẠP — cần cascade xóa mọi nơi
async function eraseUserData(userId: string): Promise<void> {
  // ⚠️ Không xóa nếu còn legal obligation (hóa đơn, hợp đồng)
  const activeContracts = await checkActiveContracts(userId);
  if (activeContracts.length > 0) {
    throw new BusinessException("Cannot erase: active legal obligations exist");
  }

  await db.transaction(async (trx) => {
    // 1. Anonymize thay vì xóa (nếu cần giữ aggregate stats)
    await trx.update(users).set({
      email:      `deleted_${userId}@anon.invalid`,
      name:       "Deleted User",
      phone:      null,
      address:    null,
      deletedAt:  new Date(),
      isAnonymized: true,
    }).where(eq(users.id, userId));

    // 2. Xóa cứng dữ liệu không cần thiết
    await trx.delete(sessions).where(eq(sessions.userId, userId));
    await trx.delete(refreshTokens).where(eq(refreshTokens.userId, userId));
    await trx.delete(userPreferences).where(eq(userPreferences.userId, userId));

    // 3. Anonymize related data (giữ cho business analytics nhưng không identify được)
    await trx.update(orders).set({ customerId: null, customerNote: null })
      .where(eq(orders.customerId, userId));

    // 4. Ghi audit log (bắt buộc — cho phép chứng minh đã thực hiện)
    await trx.insert(gdprAuditLog).values({
      action:    "ERASURE_COMPLETED",
      userId,
      requestedAt: new Date(),
      completedAt: new Date(),
      operator:  "system",
    });
  });

  // 5. Xóa ở external services
  await Promise.allSettled([
    emailProvider.deleteContact(userEmail),
    analyticsProvider.deleteUser(userId),
    // ...
  ]);
}
```

### Data Export (Right to Portability)

```typescript
// GET /api/v1/me/data-export — trả JSON hoặc ZIP
async function exportUserData(userId: string): Promise<UserDataExport> {
  const [profile, orders, activityLog, consents] = await Promise.all([
    userRepo.findOne(userId),
    orderRepo.findAll({ userId }),
    activityRepo.findAll({ userId }),
    consentRepo.findAll({ userId }),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    format:     "application/json",
    schema:     "lifetex-data-export-v1",
    data: {
      profile: sanitizeForExport(profile),   // bỏ internal IDs, hash...
      orders:  orders.map(sanitizeForExport),
      activityLog,
      consents,
    },
  };
}
```

---

## 5. THIẾT KẾ HỆ THỐNG PRIVACY BY DESIGN

### 7 nguyên tắc Privacy by Design

```
1. Proactive, not Reactive — Phòng ngừa trước, không đợi sự cố
2. Privacy as Default — Mặc định bảo vệ tối đa, user phải opt-in để chia sẻ thêm
3. Embedded into Design — Tích hợp vào thiết kế, không phải add-on
4. Full Functionality — Bảo vệ privacy KHÔNG phải đánh đổi với tính năng
5. End-to-End Security — Mã hóa từ đầu đến cuối
6. Visibility and Transparency — Minh bạch về cách dùng dữ liệu
7. Respect for User Privacy — User luôn là trung tâm
```

### Data Minimization (Thu thập tối thiểu)

```typescript
// ❌ SAI: thu thập quá nhiều
const registerSchema = z.object({
  name:        z.string(),
  email:       z.string().email(),
  phone:       z.string(),         // không cần cho signup
  address:     z.string(),         // không cần cho signup
  dateOfBirth: z.string(),         // không cần cho signup
  gender:      z.string(),         // không cần cho signup
});

// ✅ ĐÚNG: chỉ thu thập những gì cần thiết cho mục đích cụ thể
const registerSchema = z.object({
  email:    z.string().email(),    // dùng để login
  password: z.string().min(8),    // authentication
  name:     z.string(),            // hiển thị UI
  // phone, address: thu thập SAU khi user cần dùng tính năng liên quan
});
```

### Pseudonymization (Ẩn danh hóa một phần)

```typescript
// Thay vì lưu email thật trong log, dùng hash
function pseudonymize(email: string): string {
  return crypto.createHash("sha256").update(email + SALT).digest("hex").substring(0, 16);
}

// Log an toàn — không lộ PII nhưng vẫn debug được
logger.info({
  action:    "user_login",
  userHash:  pseudonymize(user.email),  // "a3f5b2c1..." thay vì "user@email.com"
  ipHash:    pseudonymize(req.ip),
  timestamp: new Date(),
});
```

---

## 6. DATA RETENTION POLICY

```typescript
// Định nghĩa rõ ràng retention period cho từng loại dữ liệu
const RETENTION_POLICY = {
  // Tài khoản người dùng
  USER_ACCOUNT:          { days: 365 * 3, reason: "Legitimate interests — account management" },
  USER_SESSION:          { days: 30,      reason: "Security" },

  // Giao dịch (giữ lâu vì luật thuế)
  PAYMENT_TRANSACTION:   { days: 365 * 7, reason: "Legal obligation — accounting law" },
  INVOICE:               { days: 365 * 10, reason: "Legal obligation — tax law Vietnam" },

  // Log
  ACCESS_LOG:            { days: 90,      reason: "Security monitoring" },
  ERROR_LOG:             { days: 30,      reason: "Debugging" },
  AUDIT_LOG:             { days: 365 * 2, reason: "Compliance audit" },
  GDPR_AUDIT_LOG:        { days: 365 * 5, reason: "GDPR compliance evidence" },

  // Marketing (consent-based)
  MARKETING_CONSENT:     { days: 365 * 2, reason: "Consent" },
  EMAIL_ENGAGEMENT:      { days: 365,     reason: "Consent" },
} as const;

// Automated cleanup job — chạy hàng đêm
async function runRetentionCleanup(): Promise<void> {
  const cutoffs = Object.entries(RETENTION_POLICY).reduce((acc, [key, { days }]) => {
    acc[key] = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    return acc;
  }, {} as Record<string, Date>);

  await db.delete(sessions).where(lt(sessions.createdAt, cutoffs.USER_SESSION));
  await db.delete(accessLogs).where(lt(accessLogs.createdAt, cutoffs.ACCESS_LOG));
  // ...

  logger.info({ action: "retention_cleanup_completed", timestamp: new Date() });
}
```

---

## 7. CONSENT MANAGEMENT

```typescript
// Schema lưu consent
const consents = pgTable("consents", {
  id:            uuid("id").primaryKey().defaultRandom(),
  userId:        uuid("user_id").notNull().references(() => users.id),
  workspaceId:   uuid("workspace_id").notNull(),

  // Loại consent — phân tách rõ ràng từng mục đích
  type: pgEnum("consent_type", [
    "essential",          // bắt buộc — không cần consent
    "analytics",          // tracking hành vi
    "marketing_email",    // gửi email marketing
    "marketing_push",     // push notification marketing
    "third_party_sharing", // chia sẻ với bên thứ ba
    "ai_training",        // dùng data để train AI
  ])("type").notNull(),

  granted:     boolean("granted").notNull(),
  grantedAt:   timestamp("granted_at"),
  revokedAt:   timestamp("revoked_at"),

  // Audit trail — không được xóa
  ipAddress:   varchar("ip_address", { length: 45 }),
  userAgent:   varchar("user_agent", { length: 500 }),
  method:      varchar("method", { length: 50 }),  // "cookie_banner", "settings", "api"
  version:     varchar("version", { length: 10 }), // version của privacy policy khi consent

  createdAt:   timestamp("created_at").notNull().defaultNow(),
});

// Check consent trước khi xử lý
async function checkConsent(userId: string, type: ConsentType): Promise<boolean> {
  if (type === "essential") return true; // essential không cần consent

  const consent = await db.select().from(consents)
    .where(and(
      eq(consents.userId, userId),
      eq(consents.type, type),
      isNull(consents.revokedAt),
    ))
    .orderBy(desc(consents.grantedAt))
    .limit(1);

  return consent[0]?.granted ?? false;
}
```

---

## 8. DATA BREACH RESPONSE

### Timeline bắt buộc theo GDPR

```
T+0    Phát hiện sự cố
T+24h  Báo cáo nội bộ đến DPO (Data Protection Officer)
T+72h  Báo cáo đến cơ quan giám sát (nếu ảnh hưởng đến quyền cá nhân)
       [GDPR: 72 giờ là hard deadline — vi phạm có thể bị phạt]
T+7d   Thông báo đến user bị ảnh hưởng (nếu high risk)

Nội dung báo cáo phải có:
  - Loại dữ liệu bị ảnh hưởng
  - Số lượng user bị ảnh hưởng (ước tính)
  - Hậu quả có thể xảy ra
  - Biện pháp đã và sẽ thực hiện
```

### Breach Response Template

```markdown
## Data Breach Report — [Date]

**Discovery Time**: YYYY-MM-DD HH:MM UTC
**Reported By**: [Name/System]
**DPO Notified At**: YYYY-MM-DD HH:MM UTC

### Scope
- Data types affected: [email, name, phone...]
- Estimated users affected: [number]
- Systems involved: [list]
- Geographic scope: [countries]

### Root Cause
[Mô tả ngắn gọn]

### Immediate Actions Taken
- [ ] Isolated affected systems
- [ ] Revoked compromised credentials
- [ ] Preserved evidence (logs)
- [ ] Notified security team

### Regulatory Notification
- [ ] DPA notified within 72 hours: [Authority name, date/time]
- [ ] Users notified: [date/time, method]

### Remediation Plan
[Action items với deadline]
```

---

## 9. THIRD-PARTY & VENDOR COMPLIANCE

```
Trước khi tích hợp bất kỳ service nào xử lý PII của user:

✅ Kiểm tra:
   - [ ] Vendor có DPA (Data Processing Agreement) không?
   - [ ] Vendor ở đâu? EU/US/VN? (Data transfer rules)
   - [ ] Vendor có certification? (ISO 27001, SOC 2...)
   - [ ] Có thể delete user data từ vendor khi cần không?
   - [ ] Vendor sub-processors là ai?

✅ Các vendor phổ biến và status:
   Sendgrid/Mailchimp: Có DPA — ký trước khi dùng
   Stripe: Có DPA + PCI-DSS compliant
   Google Analytics (GA4): Cần cấu hình data retention + anonymize IP
   Mixpanel/Amplitude: Có DPA — dùng user ID hash thay vì email
   AWS/GCP/Azure: Có DPA — chọn region phù hợp
```

---

## 10. PDPA VIETNAM — NGHỊ ĐỊNH 13/2023

Vietnam có Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân (hiệu lực 01/07/2023):

```
Điểm chính cần tuân thủ:

1. Phải có consent rõ ràng trước khi thu thập
2. Phải thông báo mục đích thu thập
3. Dữ liệu nhạy cảm (số CCCD, y tế...) cần consent riêng
4. Quyền truy cập, chỉnh sửa, xóa của người dùng
5. Phải báo cáo vi phạm trong 72 giờ
6. Không chuyển dữ liệu ra nước ngoài nếu chưa được phép
7. Phạt: lên đến 5% doanh thu toàn cầu (tương tự GDPR)

Khác với GDPR:
- Không bắt buộc chỉ định DPO (Data Protection Officer) cho SME
- Có điều khoản về dữ liệu trẻ em (dưới 16 tuổi)
- Cơ quan quản lý: Bộ Công an (A05)
```

---

## 11. COMPLIANCE CHECKLIST

```
✅ Data Inventory (Bản đồ dữ liệu)
  - [ ] Liệt kê tất cả PII được thu thập
  - [ ] Ghi rõ mục đích, căn cứ pháp lý, retention period
  - [ ] Danh sách third-party processors + DPA đã ký

✅ Technical Controls
  - [ ] Mã hóa PII ở rest (AES-256) và in transit (TLS 1.3)
  - [ ] Pseudonymization trong logs
  - [ ] Data minimization — chỉ thu thập những gì cần thiết
  - [ ] Automated retention cleanup đang chạy

✅ User Rights
  - [ ] Endpoint export dữ liệu
  - [ ] Endpoint xóa tài khoản (Right to Erasure)
  - [ ] Endpoint opt-out marketing
  - [ ] Xử lý request trong 30 ngày

✅ Consent
  - [ ] Cookie consent banner (nếu dùng analytics cookies)
  - [ ] Consent ghi lại vào DB với timestamp + IP
  - [ ] Opt-in (không phải opt-out) cho marketing
  - [ ] Consent version tracking

✅ Process
  - [ ] Privacy Policy cập nhật và dễ tìm
  - [ ] DPA đã ký với tất cả processors
  - [ ] Breach response plan đã viết và test
  - [ ] Staff được đào tạo về data privacy cơ bản
```
