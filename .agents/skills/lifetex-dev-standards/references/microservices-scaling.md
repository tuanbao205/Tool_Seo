# Microservices & Scaling Reference

> Kiến trúc microservices, API Gateway, Service Mesh, và chiến lược scale.
> Đọc khi: chuyển từ monolith sang microservices, scale > 100k users, thiết kế distributed system.

---

## MỤC LỤC

1. [Monolith vs Microservices — Khi nào chuyển?](#1-monolith-vs-microservices--khi-nào-chuyển)
2. [Microservices Design Principles](#2-microservices-design-principles)
3. [API Gateway](#3-api-gateway)
4. [Service-to-Service Communication](#4-service-to-service-communication)
5. [Service Discovery & Registry](#5-service-discovery--registry)
6. [Distributed Data Management](#6-distributed-data-management)
7. [Resilience Patterns](#7-resilience-patterns)
8. [Observability trong Distributed Systems](#8-observability-trong-distributed-systems)
9. [Container & Orchestration (Docker + Kubernetes)](#9-container--orchestration-docker--kubernetes)
10. [Database Scaling](#10-database-scaling)
11. [Multi-region & CDN Strategy](#11-multi-region--cdn-strategy)
12. [Migration Strategy — Monolith → Microservices](#12-migration-strategy--monolith--microservices)

---

## 1. MONOLITH VS MICROSERVICES — KHI NÀO CHUYỂN?

### Giữ Monolith khi:

```
✅ Team < 15 developers
✅ < 100k active users/ngày
✅ Domain chưa ổn định (đang thay đổi nhanh)
✅ Startup / MVP giai đoạn đầu
✅ Chưa có DevOps team riêng
✅ Time-to-market là ưu tiên hàng đầu

→ Monolith tốt + deploy đơn giản > Microservices phức tạp + triển khai chậm
→ "Don't start with microservices" — Sam Newman (tác giả Building Microservices)
```

### Chuyển sang Microservices khi:

```
⚠️  Team > 15 developers với bounded contexts rõ ràng
⚠️  Các phần hệ thống cần scale khác nhau (chat cần scale x10, report không cần)
⚠️  Different parts cần different tech (AI service = Python, API = Node)
⚠️  Deploy cycle > 2 tuần vì mọi thứ phải release cùng nhau
⚠️  > 500k users/ngày với performance bottlenecks rõ ràng
⚠️  Có dedicated DevOps/Platform Engineering team
```

### Modular Monolith — Bước trung gian khôn ngoan

```
Monolith → Modular Monolith → Microservices (khi thực sự cần)

Modular Monolith:
  - Vẫn 1 deployment unit
  - Module tách biệt rõ ràng (không depend trực tiếp vào nhau)
  - Giao tiếp qua well-defined interfaces
  - Dễ tách thành microservice sau này khi cần
  - Ít phức tạp hơn microservices ~ 10 lần
```

---

## 2. MICROSERVICES DESIGN PRINCIPLES

### Single Responsibility

```
Mỗi service chịu trách nhiệm duy nhất:
  AuthService     → Authentication, Authorization, Token management
  UserService     → User profile, preferences
  OrderService    → Order lifecycle
  PaymentService  → Payment processing, refunds
  NotificationService → Email, SMS, Push
  ReportService   → Analytics, export

❌ Không nên: UserOrderService (gộp 2 domain vào 1 service)
✅ Nên: Tách rõ theo business domain (DDD Bounded Context)
```

### Service Boundaries

```typescript
// ✅ Service chỉ expose interface — không expose internals
// order-service/src/api/order.controller.ts
@Controller("orders")
export class OrderController {
  // Chỉ expose những gì consumer cần
  // Không expose internal DB schema, business rules implementation
  @Get(":id")
  findOne(@Param("id") id: string): Promise<OrderResponse> { ... }
}

// ✅ Shared types qua contracts — không share DB schema
// shared-contracts/src/order.contract.ts
export interface OrderResponse {
  id:         string;
  status:     "pending" | "paid" | "cancelled";
  total:      number;
  createdAt:  string;  // ISO string — không phải DB object
}

// ❌ Không share DB entity giữa services
// Mỗi service có DB riêng, không ai được query DB của service khác
```

---

## 3. API GATEWAY

```
Client (Web/Mobile/Third-party)
        │
        ▼
┌─────────────────────────────────────────────────────┐
│                   API Gateway                        │
│                                                     │
│  • Rate Limiting & Throttling                       │
│  • Authentication & Authorization (JWT verify)      │
│  • Request Routing → đúng service                   │
│  • Load Balancing                                   │
│  • SSL Termination                                  │
│  • Request/Response transformation                  │
│  • Logging & Monitoring                             │
│  • Caching (response cache)                         │
└──────────────────┬──────────────────────────────────┘
                   │
        ┌──────────┼──────────┐
        ▼          ▼          ▼
  [AuthService] [OrderSvc] [UserSvc]  ← Internal network (không expose ra ngoài)
```

### Lựa chọn API Gateway

| Tool | Khi nào dùng | Pros | Cons |
|------|------------|------|------|
| **Kong** | Self-hosted, cần custom plugins | Powerful, extensible | Phức tạp |
| **AWS API Gateway** | AWS stack | Managed, scale tự động | Vendor lock-in, cost |
| **Nginx** | Simple routing | Lightweight, fast | Limited features |
| **Traefik** | Docker/K8s environment | Auto-discovery, easy config | Learning curve |
| **Cloudflare Workers** | Edge computing | Globally distributed | Limited runtime |

### Nginx config mẫu

```nginx
# nginx.conf — API Gateway đơn giản
upstream auth_service {
    server auth-service:3001;
    keepalive 32;
}

upstream order_service {
    server order-service:3002;
    keepalive 32;
}

server {
    listen 80;
    server_name api.example.com;

    # Rate limiting
    limit_req_zone $binary_remote_addr zone=api:10m rate=100r/m;
    limit_req zone=api burst=20 nodelay;

    # Route: /api/v1/auth/* → auth-service
    location /api/v1/auth/ {
        proxy_pass http://auth_service/;
        proxy_set_header X-Request-ID $request_id;
        proxy_set_header X-Forwarded-For $remote_addr;
    }

    # Route: /api/v1/orders/* → order-service (auth required)
    location /api/v1/orders/ {
        # Verify JWT tại gateway (optional — hoặc để service tự verify)
        # auth_request /auth/verify;
        proxy_pass http://order_service/;
        proxy_set_header X-Request-ID $request_id;
        proxy_set_header X-User-ID $http_x_user_id;
    }
}
```

---

## 4. SERVICE-TO-SERVICE COMMUNICATION

### Synchronous — REST/gRPC (khi cần response ngay)

```typescript
// ✅ HTTP Client với retry và timeout
import axios from "axios";

const userServiceClient = axios.create({
  baseURL:        process.env.USER_SERVICE_URL,
  timeout:        5000,  // 5 giây timeout — không để request treo vô hạn
  headers: {
    "X-Service-Name": "order-service",
    "X-Service-Token": process.env.INTER_SERVICE_TOKEN,
  },
});

// Retry với exponential backoff
userServiceClient.interceptors.response.use(
  undefined,
  async (error) => {
    if (error.response?.status >= 500) {
      // Retry tối đa 3 lần cho 5xx errors
      const config = error.config;
      config.__retryCount = (config.__retryCount || 0) + 1;
      if (config.__retryCount <= 3) {
        await new Promise(resolve => setTimeout(resolve, 1000 * config.__retryCount));
        return userServiceClient(config);
      }
    }
    return Promise.reject(error);
  }
);

// Usage trong OrderService
async function getCustomer(customerId: string): Promise<Customer> {
  try {
    const { data } = await userServiceClient.get(`/users/${customerId}`);
    return data.data;
  } catch (error) {
    // Circuit breaker: nếu user-service down, trả cached data hoặc graceful degradation
    logger.warn({ customerId, error }, "user-service unavailable, using fallback");
    return { id: customerId, name: "Customer" }; // minimal fallback
  }
}
```

### Asynchronous — Message Queue (khi không cần response ngay)

```typescript
// ✅ Event-driven với BullMQ (Redis-based)
// Phù hợp cho: notifications, email, audit log, heavy processing

// Publisher (order-service)
import { Queue } from "bullmq";
const notificationQueue = new Queue("notifications", { connection: redis });

async function createOrder(input: CreateOrderInput): Promise<Order> {
  const order = await orderRepo.save(input);

  // Publish event — không chờ notification service xử lý xong
  await notificationQueue.add("order.created", {
    orderId:    order.id,
    userId:     input.userId,
    workspaceId: input.workspaceId,
    total:      order.total,
  }, {
    attempts:  3,               // retry 3 lần nếu fail
    backoff: { type: "exponential", delay: 1000 },
    removeOnComplete: 100,      // giữ 100 completed jobs gần nhất
    removeOnFail:     50,
  });

  return order;
}

// Consumer (notification-service)
import { Worker } from "bullmq";

const worker = new Worker("notifications", async (job) => {
  const { orderId, userId, total } = job.data;

  await emailService.send({
    to:       await getUserEmail(userId),
    template: "order-confirmation",
    data:     { orderId, total },
  });

  logger.info({ jobId: job.id, orderId }, "Order confirmation email sent");
}, { connection: redis, concurrency: 10 });

worker.on("failed", (job, error) => {
  logger.error({ jobId: job?.id, error }, "Notification job failed");
});
```

---

## 5. SERVICE DISCOVERY & REGISTRY

```yaml
# Docker Compose — Service Discovery qua DNS tự động
services:
  order-service:
    image: myapp/order-service:1.2.0
    environment:
      USER_SERVICE_URL: http://user-service:3001   # DNS resolution tự động
      AUTH_SERVICE_URL: http://auth-service:3000
    depends_on:
      - user-service
      - auth-service
      - postgres

  user-service:
    image: myapp/user-service:1.1.0
    environment:
      DATABASE_URL: postgresql://user:pass@postgres:5432/users

  # ... other services
```

```yaml
# Kubernetes — Service Discovery + Load Balancing built-in
apiVersion: v1
kind: Service
metadata:
  name: order-service
  namespace: production
spec:
  selector:
    app: order-service
  ports:
    - port: 80
      targetPort: 3002
  type: ClusterIP  # Internal only — expose qua Ingress/API Gateway
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: order-service
spec:
  replicas: 3  # 3 instances, load balanced tự động
  selector:
    matchLabels:
      app: order-service
  template:
    spec:
      containers:
        - name: order-service
          image: myapp/order-service:1.2.0
          resources:
            requests: { cpu: "100m", memory: "128Mi" }
            limits:   { cpu: "500m", memory: "512Mi" }
          readinessProbe:
            httpGet: { path: /api/health, port: 3002 }
            initialDelaySeconds: 10
            periodSeconds: 5
```

---

## 6. DISTRIBUTED DATA MANAGEMENT

### Database per Service (bắt buộc trong microservices)

```
✅ Mỗi service có database riêng
   order-service    → orders_db (PostgreSQL)
   user-service     → users_db (PostgreSQL)
   chat-service     → chat_db (MongoDB)
   notification-svc → jobs in Redis

✅ Không service nào được query DB của service khác — chỉ qua API

❌ Không share database giữa services (dù cùng PostgreSQL instance)
   → Tight coupling → mất độc lập trong deploy và scale
```

### Saga Pattern — Distributed Transactions

```typescript
// Vấn đề: Cần tạo Order + Deduct Inventory + Create Invoice
// trong distributed system không có global ACID transaction

// Saga: chuỗi local transactions + compensating actions khi fail

// Choreography Saga (event-driven)
class OrderSaga {
  // Step 1: Order service tạo order
  async createOrder(input: CreateOrderInput): Promise<void> {
    const order = await orderRepo.save({ ...input, status: "pending" });
    await eventBus.publish("order.created", { orderId: order.id, items: input.items });
  }

  // Step 2: Inventory service nghe event, deduct stock
  @OnEvent("order.created")
  async deductInventory(event: OrderCreatedEvent): Promise<void> {
    try {
      await inventoryRepo.deductStock(event.items);
      await eventBus.publish("inventory.reserved", { orderId: event.orderId });
    } catch {
      // Compensating action: cancel order
      await eventBus.publish("inventory.reservation.failed", { orderId: event.orderId });
    }
  }

  // Compensating transaction: nếu inventory thất bại, cancel order
  @OnEvent("inventory.reservation.failed")
  async cancelOrder(event: ReservationFailedEvent): Promise<void> {
    await orderRepo.update(event.orderId, { status: "cancelled" });
    // Notify user...
  }
}
```

---

## 7. RESILIENCE PATTERNS

### Circuit Breaker

```typescript
// Ngăn cascade failure: nếu service B down, service A không bị treo
import CircuitBreaker from "opossum";

const userServiceBreaker = new CircuitBreaker(
  async (userId: string) => userServiceClient.get(`/users/${userId}`),
  {
    timeout:              3000,  // 3s timeout per request
    errorThresholdPercentage: 50,   // Open circuit khi 50% requests fail
    resetTimeout:         30000, // Thử lại sau 30 giây
    volumeThreshold:      5,     // Cần ít nhất 5 requests để tính
  }
);

// Fallback khi circuit open
userServiceBreaker.fallback(async (userId: string) => ({
  id:    userId,
  name:  "Unknown User",  // Minimal data — graceful degradation
  email: null,
}));

userServiceBreaker.on("open",    () => logger.warn("User service circuit OPEN"));
userServiceBreaker.on("close",   () => logger.info("User service circuit CLOSED"));
userServiceBreaker.on("halfOpen",() => logger.info("User service circuit HALF-OPEN (testing)"));
```

### Health Check & Readiness Probe

```typescript
// Phân biệt liveness và readiness:
// Liveness: app có đang chạy không? (nếu fail → restart)
// Readiness: app có sẵn sàng nhận traffic không? (nếu fail → remove từ load balancer)

@Controller("api")
export class HealthController {
  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
  ) {}

  // Liveness: chỉ check app process còn sống
  @Get("health/live")
  liveness() {
    return { status: "ok", timestamp: new Date().toISOString() };
  }

  // Readiness: check tất cả dependencies
  @Get("health/ready")
  async readiness() {
    const checks = await Promise.allSettled([
      this.db.ping(),
      this.redis.ping(),
    ]);

    const status = {
      database: checks[0].status === "fulfilled" ? "up" : "down",
      redis:    checks[1].status === "fulfilled" ? "up" : "down",
    };

    const isReady = Object.values(status).every(v => v === "up");

    if (!isReady) {
      throw new ServiceUnavailableException({ status: "degraded", checks: status });
    }

    return { status: "ok", checks: status, uptime: process.uptime() };
  }
}
```

---

## 8. OBSERVABILITY TRONG DISTRIBUTED SYSTEMS

### Distributed Tracing

```typescript
// OpenTelemetry — vendor-neutral distributed tracing
import { NodeSDK } from "@opentelemetry/sdk-node";
import { JaegerExporter } from "@opentelemetry/exporter-jaeger";

const sdk = new NodeSDK({
  traceExporter: new JaegerExporter({ endpoint: process.env.JAEGER_ENDPOINT }),
  instrumentations: [
    getNodeAutoInstrumentations(),  // auto-instrument http, db, etc.
  ],
});

sdk.start();

// Mọi request tự động có:
//   - Unique trace ID (truyền qua toàn bộ service chain)
//   - Spans cho từng operation
//   - Timing của mỗi bước
```

### Correlation IDs (requestId across services)

```typescript
// API Gateway: generate và inject request ID
app.use((req, res, next) => {
  req.id = req.headers["x-request-id"] ?? randomUUID();
  res.setHeader("x-request-id", req.id);
  next();
});

// Mỗi service forward request ID khi gọi service khác
const orderService = axios.create({
  baseURL: process.env.ORDER_SERVICE_URL,
});

orderService.interceptors.request.use((config) => {
  // Lấy requestId từ AsyncLocalStorage (context)
  config.headers["x-request-id"] = getRequestContext().requestId;
  return config;
});

// Kết quả: Có thể trace 1 user request qua 5 services bằng 1 request ID
```

---

## 9. CONTAINER & ORCHESTRATION

### Dockerfile chuẩn (Node.js)

```dockerfile
# Multi-stage build — giảm image size
FROM node:22-alpine AS builder
WORKDIR /app

# Install dependencies
COPY package.json pnpm-lock.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile

# Build
COPY . .
RUN pnpm build

# ─── Production image ─────────────────────────────────────────
FROM node:22-alpine AS production
WORKDIR /app

# Security: chạy với non-root user
RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001

# Copy chỉ những gì cần cho production
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./

USER nextjs

EXPOSE 3000
ENV NODE_ENV=production

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget -qO- http://localhost:3000/api/health/live || exit 1

CMD ["node", "dist/main.js"]
```

### docker-compose.yml (Development)

```yaml
version: "3.9"
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB:       myapp_dev
      POSTGRES_USER:     dev
      POSTGRES_PASSWORD: devpassword
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U dev"]
      interval: 5s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data

  api:
    build: ./apps/api
    ports:
      - "3001:3001"
    environment:
      DATABASE_URL: postgresql://dev:devpassword@postgres:5432/myapp_dev
      REDIS_URL:    redis://redis:6379
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_started
    volumes:
      - ./apps/api:/app        # hot reload
      - /app/node_modules      # không mount node_modules từ host

volumes:
  postgres_data:
  redis_data:
```

---

## 10. DATABASE SCALING

### Read Replicas (Horizontal Read Scaling)

```typescript
// Read-Write splitting
const writePool = new Pool({ connectionString: process.env.DATABASE_WRITE_URL });
const readPool  = new Pool({ connectionString: process.env.DATABASE_READ_URL }); // replica

class OrderRepository {
  async create(data: NewOrder): Promise<Order> {
    // Writes → primary
    return writePool.query("INSERT INTO orders ...", []);
  }

  async findAll(query: ListOrdersQuery): Promise<Order[]> {
    // Reads → replica (có thể stale 0-100ms — acceptable cho list)
    return readPool.query("SELECT * FROM orders WHERE ...", []);
  }

  async findOne(id: string): Promise<Order | null> {
    // Critical reads → primary (không muốn stale data)
    return writePool.query("SELECT * FROM orders WHERE id = $1", [id]);
  }
}
```

### Vertical Partitioning (Column-based)

```sql
-- Tách bảng lớn thành narrow tables để giảm I/O
-- Ví dụ: user_profiles rất wide → tách thành:

-- Core data (hot path — luôn đọc)
CREATE TABLE users_core (
  id         UUID PRIMARY KEY,
  email      VARCHAR NOT NULL,
  name       VARCHAR NOT NULL,
  created_at TIMESTAMP NOT NULL
);

-- Extended data (cold path — ít khi đọc)
CREATE TABLE users_extended (
  user_id    UUID PRIMARY KEY REFERENCES users_core(id),
  bio        TEXT,
  website    VARCHAR,
  social_links JSONB,
  preferences JSONB
);
```

### Caching Strategy for Scale

```
L1 — In-process cache (node-cache, simple JS Map):
  → Latency: 0ms
  → Dùng cho: config, feature flags, tiny static data
  → Risk: stale across instances (dùng với TTL ngắn < 30s)

L2 — Distributed cache (Redis Cluster):
  → Latency: 0.5-2ms
  → Dùng cho: user sessions, hot queries, API responses
  → Scale: Redis Cluster cho > 50GB data

L3 — Database:
  → Latency: 5-50ms
  → Source of truth
```

---

## 11. MULTI-REGION & CDN STRATEGY

```
Architecture cho > 1M users:

              Cloudflare (CDN + DDoS)
                     │
            ┌────────┼────────┐
            ▼        ▼        ▼
     [Asia-SE]  [US-East]  [EU-West]   ← Regional deployments
      (HCM)     (Virginia)  (Frankfurt)
        │            │           │
    [RDS PG]    [RDS PG]    [RDS PG]   ← Regional DBs
    [Redis]     [Redis]     [Redis]
        │            │           │
        └────────────┴───────────┘
                     │
              [Global DB]              ← Write master (1 region)
              (cross-region replication)
```

### Chiến lược CDN

```
Static assets (JS/CSS/Images):
  → Cache dài hạn (1 năm) với content hash
  → Phân phối từ CDN edge gần user nhất
  → Invalidate cache khi deploy mới

API responses:
  → Cache selective (public, non-personalized data)
  → Cache-Control: max-age=60 cho danh sách public
  → Cache-Control: no-store cho data cá nhân

Cloudflare Workers:
  → Business logic tại edge (auth, A/B testing, geo-routing)
  → Latency < 10ms toàn cầu
  → Giảm tải origin server

Image optimization:
  → Cloudflare Images / Imgix / Next.js Image Optimization
  → WebP/AVIF format tự động theo browser support
  → Responsive images (srcset)
```

---

## 12. MIGRATION STRATEGY — MONOLITH → MICROSERVICES

### Strangler Fig Pattern (An toàn nhất)

```
Không rewrite toàn bộ cùng một lúc — quá rủi ro!
Thay thế từng phần trong khi monolith vẫn chạy:

Bước 1: Thêm proxy/facade trước monolith
  Client → Nginx → Monolith (100% traffic)

Bước 2: Tách service đầu tiên (ít risk nhất)
  Client → Nginx → AuthService (auth traffic)
                → Monolith (everything else)

Bước 3: Tách service tiếp theo
  Client → Nginx → AuthService
                → NotificationService
                → Monolith (shrinking)

Bước 4: Lặp lại cho đến khi monolith còn rất ít
  Client → API Gateway → AuthService
                       → UserService
                       → OrderService
                       → NotificationService
                       → (Legacy monolith với phần còn lại)

Bước 5: Decommission monolith
```

### Prioritize theo impact vs risk

```
Tách trước (high value, low risk):
  1. Auth service — tách sớm vì được gọi nhiều nhất
  2. Notification service — stateless, ít dependency
  3. Report/Analytics service — read-only, không ảnh hưởng core

Tách sau (high risk):
  4. Order service — core business, nhiều dependency
  5. Payment service — regulatory requirements, high stakes
  6. User service — dependency của mọi service khác
```
