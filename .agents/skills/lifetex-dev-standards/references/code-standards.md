# Code Standards Reference

> Tài liệu chi tiết cho Bước 4 — Triển khai code.
> Đọc khi cần quy ước cụ thể về cấu hình, FE/BE patterns, bảo mật, logging.

---

## MỤC LỤC

1. [Cấu hình Environment (Zod validate)](#1-cấu-hình-environment-zod-validate)
2. [TypeScript — Strict Mode bắt buộc](#2-typescript--strict-mode-bắt-buộc)
3. [Nguyên tắc Không hardcode](#3-nguyên-tắc-không-hardcode)
4. [Frontend Patterns (Next.js)](#4-frontend-patterns-nextjs)
5. [Backend Patterns (NestJS)](#5-backend-patterns-nestjs)
6. [Bảo mật API](#6-bảo-mật-api)
7. [Logging & Observability](#7-logging--observability)
8. [Git Workflow chi tiết](#8-git-workflow-chi-tiết)

---

## 1. CẤU HÌNH ENVIRONMENT (ZOD VALIDATE)

### Nguyên tắc

- **KHÔNG** đọc `process.env.XYZ` rải rác trong code
- Tập trung **một file** `env.ts`, validate khi khởi động
- App fail-fast nếu thiếu biến — tốt hơn là lỗi runtime mơ hồ

### Frontend — `src/config/env.ts`

```typescript
import { z } from "zod";

const schema = z.object({
  NEXT_PUBLIC_API_URL:     z.string().url("API URL không hợp lệ"),
  NEXT_PUBLIC_API_VERSION: z.string().regex(/^v\d+$/, "phải dạng v1, v2...").default("v1"),
  NEXT_PUBLIC_APP_ENV:     z.enum(["development", "staging", "production"]),
  NEXT_PUBLIC_APP_NAME:    z.string().min(1).default("App"),
});

// ✅ Parse 1 lần, fail-fast nếu thiếu/sai
export const env = schema.parse({
  NEXT_PUBLIC_API_URL:     process.env.NEXT_PUBLIC_API_URL,
  NEXT_PUBLIC_API_VERSION: process.env.NEXT_PUBLIC_API_VERSION,
  NEXT_PUBLIC_APP_ENV:     process.env.NEXT_PUBLIC_APP_ENV,
  NEXT_PUBLIC_APP_NAME:    process.env.NEXT_PUBLIC_APP_NAME,
});

// ✅ URL gốc đã gắn version — import 1 nơi, dùng khắp nơi
export const apiBase = `${env.NEXT_PUBLIC_API_URL}/api/${env.NEXT_PUBLIC_API_VERSION}`;

// ✅ Convenience flags
export const isDev     = env.NEXT_PUBLIC_APP_ENV === "development";
export const isProd    = env.NEXT_PUBLIC_APP_ENV === "production";
export const isStaging = env.NEXT_PUBLIC_APP_ENV === "staging";
```

### Backend — `src/config/env.validation.ts`

```typescript
import { z } from "zod";

export const envSchema = z.object({
  // ─── App ──────────────────────────────
  NODE_ENV:          z.enum(["development", "test", "production"]),
  PORT:              z.coerce.number().int().min(1).max(65535).default(3000),

  // ─── Database ─────────────────────────
  DATABASE_URL:      z.string().url("DATABASE_URL phải là URL hợp lệ"),

  // ─── JWT ──────────────────────────────
  JWT_ACCESS_SECRET:  z.string().min(32, "JWT secret phải ≥ 32 ký tự"),
  JWT_REFRESH_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL:   z.string().default("15m"),
  REFRESH_TOKEN_TTL:  z.string().default("7d"),

  // ─── API Config ───────────────────────
  API_PREFIX:         z.string().default("api"),
  API_VERSION:        z.string().default("1"),

  // ─── Security ─────────────────────────
  CORS_ORIGINS:       z.string().default("http://localhost:3000"),
  THROTTLE_TTL:       z.coerce.number().default(60),    // seconds
  THROTTLE_LIMIT:     z.coerce.number().default(100),   // requests per window
  SWAGGER_ENABLED:    z.enum(["true", "false"]).default("false"),

  // ─── Observability ────────────────────
  LOG_LEVEL:          z.enum(["fatal","error","warn","info","debug","trace"]).default("info"),
  SENTRY_DSN:         z.string().url().optional(),
});

export type Env = z.infer<typeof envSchema>;

// Dùng trong ConfigModule:
// ConfigModule.forRoot({ validate: (raw) => envSchema.parse(raw) })
```

### `.env.example` — luôn commit vào repo

```bash
# .env.example — Template biến môi trường
# Sao chép thành .env.local (development) hoặc .env (production)
# KHÔNG commit file .env thật vào Git!

# ─── App ──────────────────────────
NODE_ENV=development
PORT=3001

# ─── Database ─────────────────────
DATABASE_URL=postgresql://user:password@localhost:5432/mydb

# ─── JWT ──────────────────────────
# Tạo bằng: openssl rand -base64 64
JWT_ACCESS_SECRET=your-access-secret-min-32-chars-here
JWT_REFRESH_SECRET=your-refresh-secret-min-32-chars-here
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL=7d

# ─── API ──────────────────────────
API_PREFIX=api
API_VERSION=1

# ─── Security ─────────────────────
CORS_ORIGINS=http://localhost:3000,https://staging.example.com
SWAGGER_ENABLED=true   # chỉ bật ở dev/staging

# ─── Observability ────────────────
LOG_LEVEL=info
# SENTRY_DSN=https://xxx@sentry.io/xxx
```

---

## 2. TYPESCRIPT — STRICT MODE BẮT BUỘC

### `tsconfig.json` chuẩn

```jsonc
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022"],
    "strict": true,                        // ✅ BẮT BUỘC
    "noUncheckedIndexedAccess": true,      // ✅ arr[0] có thể undefined
    "noImplicitOverride": true,            // ✅ phải ghi override tường minh
    "noFallthroughCasesInSwitch": true,    // ✅ switch phải có break
    "forceConsistentCasingInFileNames": true,
    "verbatimModuleSyntax": true,
    "skipLibCheck": true,
    "moduleResolution": "Bundler",
    "esModuleInterop": true
  }
}
```

### Quy tắc type — vi phạm → không merge

```typescript
// ❌ SAI: dùng any
function process(data: any) { ... }
const res = await fetch(url) as any;

// ✅ ĐÚNG: type chính xác
interface ProcessInput { id: string; amount: number }
function process(data: ProcessInput): ProcessResult { ... }

// ✅ ĐÚNG: unknown + type guard khi cần
function safeProcess(data: unknown): ProcessResult {
  if (!isProcessInput(data)) throw new Error("Invalid input");
  return process(data);
}

// ❌ SAI: type assertion tùy tiện
const order = response.data as Order;

// ✅ ĐÚNG: parse qua Zod — validate runtime + type inference
const order = OrderSchema.parse(response.data);

// ❌ SAI: non-null assertion tùy tiện
const name = user!.profile!.name;

// ✅ ĐÚNG: optional chaining + fallback
const name = user?.profile?.name ?? "Ẩn danh";
```

---

## 3. NGUYÊN TẮC KHÔNG HARDCODE

### Bảng kiểm tra — mọi value đều có nơi đúng

| Loại giá trị | ❌ Vi phạm | ✅ Đúng |
|-------------|----------|--------|
| API URL | `fetch("http://localhost:3000/api/v1/orders")` | `fetch(\`${apiBase}/orders\`)` |
| Secret/key | `const secret = "abc123xyz"` | `process.env` qua envSchema |
| Số nghiệp vụ | `if (amount > 1000000)` | `if (amount > LIMITS.MAX_ORDER_AMOUNT)` |
| Chuỗi trạng thái | `status === "pending"` | `status === ORDER_STATUS.PENDING` |
| Màu sắc UI | `style={{ color: "#fd7e14" }}` | `className="text-brand-500"` (Tailwind token) |
| Route path | `router.push("/dashboard/orders")` | `router.push(ROUTES.ORDERS)` |
| Giới hạn pagination | `limit(20)` | `limit(PAGINATION.DEFAULT_PAGE_SIZE)` |

### `constants.ts` — tập trung hằng số nghiệp vụ

```typescript
// src/config/constants.ts (FE) hoặc src/config/constants.ts (BE)

// ─── Pagination ──────────────────
export const PAGINATION = {
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE:     100,
} as const;

// ─── Rate limits ─────────────────
export const LIMITS = {
  MAX_ORDER_AMOUNT:    50_000_000, // 50 triệu VND
  MAX_FILE_SIZE_MB:    10,
  MAX_TAGS_PER_ITEM:   20,
  AI_DAILY_LIMIT:      200,        // số lượt AI / ngày / workspace
} as const;

// ─── TTL (seconds) ───────────────
export const TTL = {
  SESSION:       7 * 24 * 60 * 60,  // 7 ngày
  OTP:           5 * 60,             // 5 phút
  CACHE_DEFAULT: 60,                 // 1 phút
} as const;

// ─── Business Enums ───────────────
export const ORDER_STATUS = {
  PENDING:   "pending",
  PAID:      "paid",
  CANCELLED: "cancelled",
  REFUNDED:  "refunded",
} as const;
export type OrderStatus = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS];

// ─── Routes (FE) ──────────────────
export const ROUTES = {
  HOME:           "/",
  DASHBOARD:      "/dashboard",
  ORDERS:         "/dashboard/orders",
  ORDER_NEW:      "/dashboard/orders/new",
  ORDER_DETAIL:   (id: string) => `/dashboard/orders/${id}`,
  SETTINGS:       "/dashboard/settings",
} as const;
```

---

## 4. FRONTEND PATTERNS (NEXT.JS)

### Server vs Client Component

```typescript
// ✅ Server Component — mặc định, không cần "use client"
// Dùng cho: fetch dữ liệu lần đầu, SEO, layout, static content
export default async function OrdersPage() {
  const orders = await fetchOrders();  // fetch trực tiếp trên server
  return <OrderList initialData={orders} />;
}

// ✅ Client Component — chỉ khi CẦN
// Dùng khi có: useState, useEffect, event handler, browser API
"use client";
export function OrderForm({ onSuccess }: { onSuccess: () => void }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  // ...
}
```

### Data Fetching pattern

```typescript
// features/orders/api.ts

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiBase } from "@/config/env";
import { OrderListSchema, OrderSchema, CreateOrderSchema } from "@my/shared";
import type { PaginationQuery } from "@my/shared";

// ─── Query Keys ─────────────────────────────────────────────
// Tập trung — tránh inconsistent cache keys
export const orderKeys = {
  all:    () => ["orders"] as const,
  lists:  () => [...orderKeys.all(), "list"] as const,
  list:   (q: PaginationQuery) => [...orderKeys.lists(), q] as const,
  detail: (id: string) => [...orderKeys.all(), "detail", id] as const,
};

// ─── Queries ────────────────────────────────────────────────
export function useOrders(query: PaginationQuery) {
  return useQuery({
    queryKey: orderKeys.list(query),
    queryFn: async () => {
      const params = new URLSearchParams(query as Record<string, string>);
      const res = await fetch(`${apiBase}/orders?${params}`);
      if (!res.ok) throw new Error("Lỗi tải danh sách đơn hàng");
      const json = await res.json();
      return {
        data: OrderListSchema.parse(json.data),
        meta: json.meta,
      };
    },
    staleTime: 30_000,  // 30 giây
  });
}

// ─── Mutations ──────────────────────────────────────────────
export function useCreateOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateOrderInput) => {
      const res = await fetch(`${apiBase}/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message);
      return OrderSchema.parse(json.data);
    },
    onSuccess: () => {
      // Invalidate cache list sau khi tạo thành công
      queryClient.invalidateQueries({ queryKey: orderKeys.lists() });
    },
  });
}
```

### Form pattern

```typescript
// features/orders/components/OrderForm.tsx
"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CreateOrderSchema } from "@my/shared";  // ✅ shared schema
import type { CreateOrderInput } from "@my/shared";
import { useCreateOrder } from "../api";

export function OrderForm({ onSuccess }: { onSuccess?: () => void }) {
  const createOrder = useCreateOrder();

  const form = useForm<CreateOrderInput>({
    resolver: zodResolver(CreateOrderSchema),  // ✅ validate qua Zod
    defaultValues: { total: 0, note: "" },
  });

  const onSubmit = form.handleSubmit(async (data) => {
    try {
      await createOrder.mutateAsync(data);
      form.reset();
      onSuccess?.();
    } catch (err) {
      form.setError("root", { message: (err as Error).message });
    }
  });

  return (
    <form onSubmit={onSubmit}>
      {/* fields */}
      {form.formState.errors.root && (
        <p role="alert">{form.formState.errors.root.message}</p>
      )}
      <button type="submit" disabled={createOrder.isPending}>
        {createOrder.isPending ? "Đang tạo..." : "Tạo đơn hàng"}
      </button>
    </form>
  );
}
```

### Handle 3 trạng thái bắt buộc

```tsx
// Mọi component có data fetch phải handle đủ 3 trạng thái:
export function OrderList() {
  const { data, isLoading, isError, error } = useOrders({ page: 1 });

  // 1. Loading state
  if (isLoading) return <OrderListSkeleton />;

  // 2. Error state
  if (isError) return (
    <ErrorState
      message={error.message}
      retry={() => window.location.reload()}
    />
  );

  // 3. Empty state
  if (!data?.data.length) return (
    <EmptyState
      title="Chưa có đơn hàng nào"
      action={{ label: "Tạo đơn hàng", href: ROUTES.ORDER_NEW }}
    />
  );

  // 4. Data
  return <ul>{data.data.map(order => <OrderItem key={order.id} order={order} />)}</ul>;
}
```

---

## 5. BACKEND PATTERNS (NESTJS)

### Cấu trúc module chuẩn

```typescript
// modules/orders/orders.module.ts
@Module({
  imports: [
    TypeOrmModule.forFeature([Order]),  // hoặc MongooseModule.forFeature(...)
  ],
  controllers: [OrdersController],
  providers:   [OrdersService],
  exports:     [OrdersService],  // export nếu module khác cần dùng
})
export class OrdersModule {}
```

```typescript
// modules/orders/orders.controller.ts — mỏng, chỉ route handling
@Controller({ path: "orders", version: "1" })
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  findAll(
    @Query() query: ListOrdersDto,
    @GetUser("workspaceId") workspaceId: string,
  ) {
    return this.ordersService.findAll({ ...query, workspaceId });
  }

  @Post()
  @HttpCode(201)
  create(
    @Body() dto: CreateOrderDto,
    @GetUser("workspaceId") workspaceId: string,
    @GetUser("id") userId: string,
  ) {
    return this.ordersService.create({ ...dto, workspaceId, createdBy: userId });
  }

  @Get(":id")
  findOne(
    @Param("id", ParseUUIDPipe) id: string,
    @GetUser("workspaceId") workspaceId: string,
  ) {
    return this.ordersService.findOne(id, workspaceId);
  }

  @Put(":id")
  update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrderDto,
    @GetUser("workspaceId") workspaceId: string,
  ) {
    return this.ordersService.update(id, dto, workspaceId);
  }

  @Delete(":id")
  @HttpCode(204)
  remove(
    @Param("id", ParseUUIDPipe) id: string,
    @GetUser("workspaceId") workspaceId: string,
  ) {
    return this.ordersService.remove(id, workspaceId);
  }
}
```

```typescript
// modules/orders/orders.service.ts — business logic
@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
  ) {}

  async create(input: CreateOrderServiceInput): Promise<Order> {
    // ✅ Validate business rules
    if (input.total <= 0) {
      throw new BadRequestException({
        errorCode: ERROR_CODE.VALIDATION_FAILED,
        message: "Tổng tiền phải lớn hơn 0",
      });
    }

    const order = this.orderRepo.create(input);
    return this.orderRepo.save(order);
  }

  async findOne(id: string, workspaceId: string): Promise<Order> {
    const order = await this.orderRepo.findOne({
      where: { id, workspaceId },  // ✅ luôn filter theo workspaceId — multi-tenant safety
    });

    if (!order) {
      throw new NotFoundException({
        errorCode: ERROR_CODE.ORDER_NOT_FOUND,
        message: `Không tìm thấy đơn hàng ${id}`,
      });
    }

    return order;
  }

  async remove(id: string, workspaceId: string): Promise<void> {
    const order = await this.findOne(id, workspaceId);  // throws nếu không tìm thấy
    await this.orderRepo.softDelete(order.id);           // soft delete
  }
}
```

### DTO từ Zod Schema

```typescript
// modules/orders/dto/create-order.dto.ts
import { createZodDto } from "nestjs-zod";
import { CreateOrderSchema } from "@my/shared";  // ✅ dùng chung schema

export class CreateOrderDto extends createZodDto(CreateOrderSchema) {}

// Trong controller: @Body() dto: CreateOrderDto
// ValidationPipe sẽ tự dùng Zod validate — không cần class-validator
```

---

## 6. BẢO MẬT API

### Checklist bảo mật bắt buộc mỗi endpoint

```
✅ Authentication:
  - [ ] Route cần auth đã có @UseGuards(JwtAuthGuard)
  - [ ] Route public được document rõ ràng (lý do public)

✅ Authorization (Multi-tenant):
  - [ ] Mọi query DB đều filter theo workspaceId
  - [ ] Không bao giờ trả data của workspace khác
  - [ ] DELETE/UPDATE phải verify ownership trước

✅ Input validation:
  - [ ] Body qua Zod/DTO — không trust raw request
  - [ ] Params (id, slug) qua ParseUUIDPipe hoặc sanitize
  - [ ] File upload: kiểm tra type + size trước khi xử lý

✅ Output sanitization:
  - [ ] Không trả password hash, secret, internal ID ra response
  - [ ] Không để stack trace lộ ra client production
  - [ ] Không log sensitive data (password, token, PII)
```

### Bootstrap bảo mật (main.ts)

```typescript
import helmet from "helmet";
import { randomUUID } from "crypto";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService<Env>);

  // ─── Security headers ────────────────────────
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc:  ["'self'"],
      },
    },
  }));

  // ─── CORS ────────────────────────────────────
  app.enableCors({
    origin: config.get("CORS_ORIGINS").split(",").map(o => o.trim()),
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  });

  // ─── Request ID middleware ────────────────────
  app.use((req, res, next) => {
    req.id = req.headers["x-request-id"] ?? randomUUID();
    res.setHeader("x-request-id", req.id);
    next();
  });

  // ─── Global pipes & filters ──────────────────
  app.useGlobalPipes(new ValidationPipe({
    whitelist:        true,   // strip unknown fields
    forbidNonWhitelisted: true,
    transform:        true,
  }));
  app.useGlobalFilters(new AllExceptionFilter());
  app.useGlobalInterceptors(new TransformInterceptor());

  // ─── Versioning & prefix ─────────────────────
  app.setGlobalPrefix(config.get("API_PREFIX"));
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: config.get("API_VERSION") });

  // ─── Graceful shutdown ───────────────────────
  app.enableShutdownHooks();

  await app.listen(config.get("PORT"));
  if (process.send) process.send("ready"); // PM2 cluster
}
```

---

## 7. LOGGING & OBSERVABILITY

### Structured logging với pino

```typescript
// ✅ Luôn log dạng JSON — KHÔNG dùng console.log
// Cấu hình trong AppModule:
LoggerModule.forRootAsync({
  inject: [ConfigService],
  useFactory: (config: ConfigService<Env>) => ({
    pinoHttp: {
      level: config.get("LOG_LEVEL"),
      transport: config.get("NODE_ENV") !== "production"
        ? { target: "pino-pretty" }    // readable khi dev
        : undefined,                    // JSON thuần khi production
      serializers: {
        req: (req) => ({
          method:    req.method,
          url:       req.url,
          requestId: req.id,
        }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    },
  }),
}),
```

### Audit log pattern

```typescript
// ✅ Ghi audit log cho mọi action quan trọng
// modules/orders/orders.service.ts

async create(input: CreateOrderServiceInput): Promise<Order> {
  const order = await this.orderRepo.save(this.orderRepo.create(input));

  // ✅ Audit log: ghi lại ai làm gì khi nào
  await this.auditLogService.log({
    workspaceId: input.workspaceId,
    userId:      input.createdBy,
    action:      "order.created",
    resourceId:  order.id,
    resourceType: "Order",
    details: { total: order.total, status: order.status },
    timestamp: new Date(),
  });

  return order;
}
```

---

## 8. GIT WORKFLOW CHI TIẾT

### Luồng chuẩn

```bash
# 1. Tạo branch từ develop
git checkout develop
git pull origin develop
git checkout -b feature/order-management

# 2. Làm việc, commit thường xuyên
git add .
git commit -m "feat(orders): thêm POST /api/v1/orders endpoint"
git commit -m "feat(orders): thêm GET /api/v1/orders với pagination"
git commit -m "test(orders): thêm unit test OrdersService.create()"

# 3. Push để backup
git push origin feature/order-management

# 4. Khi hoàn thiện, tạo PR vào develop
# - Title: "feat(orders): Order Management CRUD API"
# - Body: mô tả thay đổi + cách test + screenshots

# 5. Sau khi merge, xóa branch
git branch -d feature/order-management
git push origin --delete feature/order-management
```

### Commit message chuẩn (Conventional Commits)

```bash
# ✅ Format: <type>(<scope>): <description>
# type: feat | fix | refactor | docs | test | chore | perf | build | ci

feat(orders): thêm API tạo đơn hàng với validate Zod
fix(webhook): sửa lỗi Mongoose Document spread mất pageAccessToken
refactor(auth): tách authService thành module riêng, giảm coupling
docs(api): cập nhật Swagger cho Orders endpoints
test(orders): thêm unit test OrdersService.findAll() pagination
chore(deps): nâng NestJS từ 10.x lên 11.x
perf(orders): thêm index idx_orders_workspace_id, giảm query time

# ❌ Vi phạm
fix stuff
update code
wip
aaa
```

### PR Checklist (description mẫu)

```markdown
## Thay đổi
- Thêm CRUD API cho Orders (POST, GET list, GET detail, PUT, DELETE)
- Thêm Zod validation cho request body
- Implement soft delete cho Order

## Cách test
1. POST /api/v1/orders với body { customerId, total }
2. GET /api/v1/orders?page=1&pageSize=20
3. DELETE /api/v1/orders/:id — verify isDeleted = true trong DB

## Checklist
- [x] tsc --noEmit pass
- [x] Lint pass
- [x] Unit test pass (coverage 85%)
- [x] E2E test pass
- [x] Migration đã viết: 001_add_orders_table.sql
- [x] .env.example đã cập nhật (nếu có biến mới)

## Screenshots (nếu có UI thay đổi)
[ảnh chụp màn hình]
```
