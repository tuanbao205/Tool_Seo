# Performance Standards Reference

> Tiêu chuẩn hiệu năng cho mọi loại dự án — Web App, API Service, Mobile Backend.
> Đọc khi: tối ưu performance, audit code chậm, định nghĩa SLA, capacity planning.

---

## MỤC LỤC

1. [SLA Targets — Ngưỡng hiệu năng bắt buộc](#1-sla-targets--ngưỡng-hiệu-năng-bắt-buộc)
2. [API Performance](#2-api-performance)
3. [Database Query Optimization](#3-database-query-optimization)
4. [Frontend Performance — Core Web Vitals](#4-frontend-performance--core-web-vitals)
5. [Caching Strategy](#5-caching-strategy)
6. [Monitoring & Alerting](#6-monitoring--alerting)
7. [Load Testing](#7-load-testing)
8. [Performance Checklist](#8-performance-checklist)

---

## 1. SLA TARGETS — NGƯỠNG HIỆU NĂNG BẮT BUỘC

Mỗi dự án phải định nghĩa và đạt được các ngưỡng sau:

### API Response Time

| Loại endpoint | P50 | P95 | P99 | Max |
|-------------|-----|-----|-----|-----|
| CRUD đơn giản | < 50ms | < 200ms | < 500ms | < 1s |
| List có pagination | < 100ms | < 300ms | < 800ms | < 2s |
| Search/Filter | < 150ms | < 500ms | < 1s | < 3s |
| Report/Export | < 2s | < 5s | < 10s | < 30s |
| File Upload (10MB) | < 3s | < 8s | < 15s | < 30s |
| AI/ML operations | < 5s | < 15s | < 30s | < 60s |

> **Hành động khi vượt ngưỡng P95**: Tạo ticket performance, không merge thêm feature cho đến khi fix.

### Availability Targets

| Môi trường | Uptime Target | Max downtime/tháng |
|-----------|-------------|-------------------|
| Production | 99.9% | ~43 phút |
| Staging | 99.5% | ~3.6 giờ |
| Development | 95% | ~36 giờ |

---

## 2. API PERFORMANCE

### N+1 Query Problem — Phải phát hiện và fix

```typescript
// ❌ N+1: 1 query lấy orders + N query lấy customer mỗi order
const orders = await orderRepo.findAll();
for (const order of orders) {
  order.customer = await customerRepo.findOne(order.customerId); // N queries!
}

// ✅ JOIN / Eager loading — 1 query duy nhất
const orders = await orderRepo.find({
  relations: ["customer"],  // TypeORM
  // hoặc Drizzle: .leftJoin(customers, eq(orders.customerId, customers.id))
  // hoặc Mongoose: .populate("customerId")
});

// ✅ Hoặc DataLoader pattern (GraphQL / N+1 với nhiều nguồn)
const customerLoader = new DataLoader(async (ids) => {
  const customers = await customerRepo.findByIds(ids);
  return ids.map(id => customers.find(c => c.id === id));
});
```

### Pagination bắt buộc cho mọi list endpoint

```typescript
// ❌ Không bao giờ trả toàn bộ DB
const all = await db.select().from(orders);  // có thể crash server với 1M rows

// ✅ Luôn có limit + offset (keyset pagination tốt hơn cho table lớn)
// Offset pagination (đơn giản, phù hợp table < 100k rows)
const items = await db.select().from(orders)
  .limit(pageSize)
  .offset((page - 1) * pageSize);

// Keyset/Cursor pagination (tốt hơn cho table lớn, real-time feed)
const items = await db.select().from(orders)
  .where(gt(orders.createdAt, cursor))
  .limit(pageSize)
  .orderBy(desc(orders.createdAt));
```

### Async processing cho heavy operations

```typescript
// ❌ Block request thread cho task nặng
app.post("/api/v1/reports/export", async (req, res) => {
  const data = await generateLargeReport();  // 30s — timeout!
  res.send(data);
});

// ✅ Queue + async (Bull/BullMQ/Celery/Sidekiq)
app.post("/api/v1/reports/export", async (req, res) => {
  const job = await reportQueue.add("generate", { userId: req.user.id });
  res.json({ success: true, data: { jobId: job.id, status: "queued" } });
  // Client polling: GET /api/v1/reports/export/jobs/:jobId
});
```

---

## 3. DATABASE QUERY OPTIMIZATION

### Index Strategy

```sql
-- ✅ Index cho: FK columns, WHERE columns, ORDER BY columns thường dùng
CREATE INDEX idx_orders_workspace_id ON orders(workspace_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_created_at ON orders(created_at DESC);

-- ✅ Composite index cho query patterns phổ biến
CREATE INDEX idx_orders_ws_status ON orders(workspace_id, status);
CREATE INDEX idx_orders_ws_created ON orders(workspace_id, created_at DESC);

-- ✅ Partial index cho soft delete
CREATE INDEX idx_orders_active ON orders(workspace_id, created_at)
  WHERE deleted_at IS NULL;  -- chỉ index rows chưa bị xóa

-- ❌ Tránh: index trên column ít distinct values
-- ❌ Tránh: index quá nhiều (làm chậm INSERT/UPDATE)
```

### EXPLAIN ANALYZE — Phải dùng khi tối ưu

```sql
-- PostgreSQL: xem query plan
EXPLAIN ANALYZE
SELECT o.*, c.name
FROM orders o
JOIN customers c ON o.customer_id = c.id
WHERE o.workspace_id = 'ws-123'
  AND o.deleted_at IS NULL
ORDER BY o.created_at DESC
LIMIT 20;

-- Tìm: "Seq Scan" trên bảng lớn → cần index
-- Tìm: "Nested Loop" với rows lớn → xem lại JOIN strategy
```

### Connection Pooling

```typescript
// ✅ Luôn dùng connection pool — không tạo connection per request
// PostgreSQL: pg-pool, Prisma, Drizzle đều có built-in
const pool = new Pool({
  max:               20,   // max connections
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

// MongoDB: mongoose connection pool
mongoose.connect(uri, {
  maxPoolSize:    10,
  minPoolSize:    2,
  serverSelectionTimeoutMS: 5000,
});
```

### Query patterns tối ưu

```typescript
// ✅ Chỉ SELECT columns cần dùng (không SELECT *)
const orders = await db.select({
  id:         orders.id,
  total:      orders.total,
  status:     orders.status,
  createdAt:  orders.createdAt,
  // ← không lấy note, deletedAt nếu không cần
}).from(orders).where(...);

// ✅ Count riêng biệt — không count từ kết quả SELECT
const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(orders).where(...);

// ✅ Batch operations — không update/insert từng row trong loop
await db.insert(orderItems).values(items);  // bulk insert
await db.update(orders).set({ status: "paid" })
  .where(inArray(orders.id, orderIds));     // bulk update
```

---

## 4. FRONTEND PERFORMANCE — CORE WEB VITALS

### Ngưỡng Green (bắt buộc cho production)

| Metric | Green | Cần cải thiện | Kém |
|--------|-------|--------------|-----|
| **LCP** (Largest Contentful Paint) | ≤ 2.5s | 2.5–4s | > 4s |
| **INP** (Interaction to Next Paint) | ≤ 200ms | 200–500ms | > 500ms |
| **CLS** (Cumulative Layout Shift) | ≤ 0.1 | 0.1–0.25 | > 0.25 |
| **FCP** (First Contentful Paint) | ≤ 1.8s | 1.8–3s | > 3s |
| **TTFB** (Time to First Byte) | ≤ 800ms | 800ms–1.8s | > 1.8s |

### Optimization checklist (Next.js)

```typescript
// ✅ Server Components mặc định — giảm JS bundle client
// ✅ Image optimization: next/image luôn
import Image from "next/image";
<Image src={url} width={800} height={600} alt="..." />

// ✅ Font optimization: next/font (tránh layout shift)
import { Inter } from "next/font/google";
const inter = Inter({ subsets: ["latin"], display: "swap" });

// ✅ Code splitting: dynamic import cho components nặng
const HeavyChart = dynamic(() => import("@/components/HeavyChart"), {
  loading: () => <ChartSkeleton />,
  ssr: false,  // nếu không cần SSR
});

// ✅ Lazy load: IntersectionObserver cho content dưới fold
// ✅ Prefetch: link prefetch cho page sẽ navigate
<Link href="/orders/new" prefetch>Tạo đơn hàng</Link>
```

### Bundle Size Budget

```
Total JS bundle (initial): < 200KB gzipped
Per-page JS: < 50KB gzipped (riêng lẻ)
CSS: < 50KB gzipped

Kiểm tra:
  pnpm build → xem .next/analyze (cài @next/bundle-analyzer)
  bundlephobia.com cho từng package trước khi install
```

---

## 5. CACHING STRATEGY

### Tầng caching phù hợp

```
Tầng 1 — Browser Cache (client):
  Cache-Control: max-age=3600 (tài nguyên static)
  Cache-Control: no-store (dữ liệu nhạy cảm / real-time)

Tầng 2 — CDN (Cloudflare / CloudFront):
  Static assets: cache dài hạn (1 năm, URL có hash)
  API responses: cache ngắn (1-5 phút cho public data)
  API responses: bypass cache khi có auth token

Tầng 3 — Application Cache (Redis / Memcached):
  Session data: TTL = session lifetime
  Computed/heavy query results: TTL = 5-60 phút
  Rate limit counters: TTL = window period
  Lock / distributed mutex: TTL = operation timeout

Tầng 4 — Database Query Cache:
  PostgreSQL: pg_stat_statements, query plan cache
  MongoDB: WiredTiger cache size tuning
```

### Redis pattern chuẩn

```typescript
// Cache-Aside pattern (phổ biến nhất)
async function getOrder(id: string, workspaceId: string): Promise<Order> {
  const cacheKey = `order:${workspaceId}:${id}`;

  // 1. Check cache
  const cached = await redis.get(cacheKey);
  if (cached) return JSON.parse(cached) as Order;

  // 2. Cache miss — query DB
  const order = await orderRepo.findOne({ where: { id, workspaceId } });
  if (!order) throw new NotFoundException(...);

  // 3. Store in cache — TTL 5 phút
  await redis.setex(cacheKey, 300, JSON.stringify(order));

  return order;
}

// Invalidate cache khi update/delete
async function updateOrder(id: string, data: UpdateOrderInput, workspaceId: string) {
  const updated = await orderRepo.update({ id, workspaceId }, data);
  await redis.del(`order:${workspaceId}:${id}`);  // ✅ invalidate
  return updated;
}
```

---

## 6. MONITORING & ALERTING

### Metrics cần monitor (production)

```yaml
Infrastructure:
  - CPU usage: alert khi > 80% trong 5 phút
  - Memory usage: alert khi > 85%
  - Disk I/O: alert khi > 90%
  - Network latency: alert khi P95 > 100ms

Application:
  - Request rate (req/s): so sánh với baseline
  - Error rate: alert khi > 1% (5xx), > 5% (4xx)
  - Response time P95: alert khi vượt SLA targets
  - Queue depth: alert khi > 1000 jobs tồn đọng > 5 phút

Database:
  - Connection pool exhaustion: alert khi > 90% connections dùng
  - Slow queries: alert khi query > 1s
  - Replication lag (nếu có replica): alert khi > 30s
  - Disk usage: alert khi > 80%

Business:
  - Active users: so sánh với baseline (phát hiện anomaly)
  - Failed payments / transactions: alert ngay
  - Error spikes theo endpoint: phát hiện regression sau deploy
```

### Structured Logging chuẩn

```json
{
  "level": "info",
  "timestamp": "2026-08-07T09:00:00.000Z",
  "requestId": "uuid-v4",
  "userId": "user-123",
  "workspaceId": "ws-456",
  "method": "POST",
  "path": "/api/v1/orders",
  "statusCode": 201,
  "duration": 45,
  "message": "Order created successfully"
}
```

```
✅ Log level theo môi trường: debug (dev) | info (staging) | warn (production)
✅ Luôn có requestId — truy vết end-to-end
✅ Không log: password, token, PII (email chỉ log một phần: "t***@example.com")
✅ Tập trung log: ELK Stack / Datadog / Grafana Loki / CloudWatch
✅ Retention: production logs giữ ≥ 90 ngày
```

---

## 7. LOAD TESTING

### Trước khi ra production lần đầu

```bash
# k6 — load testing tool (đơn giản, JS-based)
# Cài: https://k6.io/docs/getting-started/installation/

# Script mẫu: k6/load-test.js
import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [
    { duration: "2m", target: 50  },   // ramp up to 50 users
    { duration: "5m", target: 50  },   // stay at 50
    { duration: "2m", target: 100 },   // ramp up to 100
    { duration: "5m", target: 100 },   // stay at 100
    { duration: "2m", target: 0   },   // ramp down
  ],
  thresholds: {
    http_req_duration: ["p(95)<300"],  // 95% requests < 300ms
    http_req_failed:   ["rate<0.01"],  // < 1% failed requests
  },
};

export default function() {
  const res = http.get(`${__ENV.API_URL}/api/v1/orders?page=1`);
  check(res, { "status 200": (r) => r.status === 200 });
  sleep(1);
}

# Chạy:
k6 run --env API_URL=https://staging.example.com k6/load-test.js
```

---

## 8. PERFORMANCE CHECKLIST

Chạy trước mỗi release lớn:

### Backend
- [ ] `EXPLAIN ANALYZE` trên 5 query phổ biến nhất — không có "Seq Scan" trên bảng lớn
- [ ] Không có N+1 queries (dùng query logging/ORM debug mode để phát hiện)
- [ ] Tất cả list endpoints có pagination (max pageSize được enforce)
- [ ] Heavy operations dùng background queue
- [ ] Connection pool sizing phù hợp với expected load
- [ ] Index đúng trên các columns hay query/sort

### Frontend
- [ ] Lighthouse score ≥ 90 (Performance) trên trang chính
- [ ] LCP ≤ 2.5s, CLS ≤ 0.1, INP ≤ 200ms
- [ ] Bundle size initial ≤ 200KB gzipped
- [ ] Images dùng next/image với lazy loading
- [ ] Không có blocking render từ synchronous scripts

### Caching
- [ ] Static assets có Cache-Control header dài hạn
- [ ] Redis cache cho queries tốn kém
- [ ] Cache invalidation đúng khi data thay đổi

### Monitoring
- [ ] Sentry (hoặc tương đương) đang active
- [ ] Alert đã setup cho error rate và response time
- [ ] Dashboard monitoring đã sẵn sàng xem ngay sau deploy
