# DB Design & API Spec Reference

> Tài liệu chi tiết cho Bước 3 của Lifetex Dev Standards workflow.
> Đọc khi cần thiết kế database schema hoặc chốt API Spec trước khi code.

---

## MỤC LỤC

1. [Nguyên tắc thiết kế Database](#1-nguyên-tắc-thiết-kế-database)
2. [Template Schema — SQL (Drizzle/Prisma)](#2-template-schema--sql-drizzleprisma)
3. [Template Schema — NoSQL (Mongoose)](#3-template-schema--nosql-mongoose)
4. [Lựa chọn SQL vs NoSQL](#4-lựa-chọn-sql-vs-nosql)
5. [API Spec chuẩn — Format OpenAPI](#5-api-spec-chuẩn--format-openapi)
6. [Response Format đầy đủ](#6-response-format-đầy-đủ)
7. [Error Code tập trung](#7-error-code-tập-trung)
8. [Pagination chuẩn](#8-pagination-chuẩn)

---

## 1. NGUYÊN TẮC THIẾT KẾ DATABASE

### Bắt buộc cho mọi entity

```
✅ Mỗi entity phải có:
   - id          : PK tự sinh (UUID v4 hoặc MongoDB ObjectId)
   - createdAt   : Timestamp tạo — NOT NULL, DEFAULT NOW()
   - updatedAt   : Timestamp cập nhật — tự cập nhật qua middleware/trigger
   - workspaceId : Nếu là hệ thống multi-tenant — KHÔNG THIẾU

✅ Soft delete (khuyến nghị):
   - deletedAt   : TIMESTAMP NULL — khi có giá trị = đã xóa mềm
   - isDeleted   : BOOLEAN DEFAULT FALSE (alternative)

✅ Không dư thừa:
   - Mỗi thông tin chỉ lưu TẠI MỘT NƠI (Single Source of Truth)
   - Không copy data sang nhiều bảng — dùng FK/ref thay thế
   - Không lưu computed value (giá trị tính được từ data khác)
```

### Naming convention

| Đối tượng | Convention | Ví dụ |
|----------|-----------|-------|
| Tên bảng (SQL) | snake_case, số nhiều | `orders`, `order_items`, `workspace_settings` |
| Tên trường | camelCase (Mongoose) / snake_case (SQL) | `createdAt` / `created_at` |
| FK column | `<entity>Id` hoặc `<entity>_id` | `userId`, `workspaceId` |
| Boolean field | `is<State>` hoặc `has<Thing>` | `isActive`, `hasPhone`, `isDeleted` |
| Index name | `idx_<table>_<column>` | `idx_orders_workspace_id` |

### Index strategy

```sql
-- Index PHẢI có cho:
-- 1. FK columns (join performance)
-- 2. Columns thường dùng trong WHERE
-- 3. Columns dùng trong ORDER BY trên bảng lớn

-- Index KHÔNG NÊN cho:
-- 1. Bảng nhỏ (< 1000 rows)
-- 2. Columns thay đổi liên tục (viết nhiều hơn đọc)
-- 3. Boolean columns có ít distinct values
```

---

## 2. TEMPLATE SCHEMA — SQL (DRIZZLE)

```typescript
// database/schema/orders.ts
import { pgTable, uuid, varchar, numeric, timestamp, boolean, pgEnum } from "drizzle-orm/pg-core";

// ✅ Enum dùng pgEnum — không hardcode string
export const orderStatusEnum = pgEnum("order_status", ["pending", "paid", "cancelled", "refunded"]);

export const orders = pgTable("orders", {
  // --- Identity ---
  id:          uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),

  // --- Business fields ---
  customerId:  uuid("customer_id").notNull().references(() => customers.id),
  total:       numeric("total", { precision: 12, scale: 2 }).notNull(),
  status:      orderStatusEnum("status").notNull().default("pending"),
  note:        varchar("note", { length: 500 }),

  // --- Timestamps (bắt buộc) ---
  createdAt:   timestamp("created_at").notNull().defaultNow(),
  updatedAt:   timestamp("updated_at").notNull().defaultNow(),
  deletedAt:   timestamp("deleted_at"),  // soft delete
}, (table) => ({
  // ✅ Index cho các column hay query
  workspaceIdx: index("idx_orders_workspace_id").on(table.workspaceId),
  customerIdx:  index("idx_orders_customer_id").on(table.customerId),
  statusIdx:    index("idx_orders_status").on(table.status),
}));

// ✅ Type inference tự động — không viết type thủ công
export type Order    = typeof orders.$inferSelect;
export type NewOrder = typeof orders.$inferInsert;
```

### Migration (bắt buộc)

```bash
# Tạo migration khi thay đổi schema
pnpm drizzle-kit generate --name=add_orders_table

# Áp dụng migration
pnpm drizzle-kit migrate

# KHÔNG BAO GIỜ sửa DB trực tiếp bằng SQL thủ công
```

---

## 3. TEMPLATE SCHEMA — NOSQL (MONGOOSE)

```typescript
// models/Order.ts
import mongoose, { Schema, InferSchemaType } from "mongoose";

const orderSchema = new Schema(
  {
    // --- Identity & Tenant ---
    workspaceId: { type: Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },

    // --- Business fields ---
    customerId:  { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    total: {
      type: Number,
      required: true,
      min: [0, "total phải >= 0"],  // ✅ custom error message
    },
    status: {
      type: String,
      enum: {
        values: ["pending", "paid", "cancelled", "refunded"] as const,
        message: "{VALUE} không phải trạng thái hợp lệ",
      },
      default: "pending",
      index: true,
    },
    note: { type: String, maxlength: 500 },

    // --- Soft delete ---
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,          // ✅ tự sinh createdAt, updatedAt
    versionKey: false,         // bỏ __v
    toJSON:   { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ✅ Index compound (nếu cần)
orderSchema.index({ workspaceId: 1, status: 1 });
orderSchema.index({ workspaceId: 1, customerId: 1 });

// ✅ Middleware: cập nhật updatedAt khi update
orderSchema.pre(["updateOne", "findOneAndUpdate"], function () {
  this.set({ updatedAt: new Date() });
});

// ✅ Export type — tránh any
export type IOrder = InferSchemaType<typeof orderSchema> & { _id: mongoose.Types.ObjectId };
export const Order = mongoose.model<IOrder>("Order", orderSchema);
```

---

## 4. LỰA CHỌN SQL VS NOSQL

| Tiêu chí | PostgreSQL (SQL) | MongoDB (NoSQL) |
|----------|-----------------|----------------|
| **Mô hình dữ liệu** | Quan hệ chặt, JOIN nhiều bảng | Document lồng nhau, schema linh hoạt |
| **Transaction** | ACID mạnh — nhiều bảng | Có, nhưng document-level là chủ yếu |
| **Query phức tạp** | SQL + aggregate + CTE + view | Aggregation pipeline |
| **Schema thay đổi** | Phải migration rõ ràng | Linh hoạt hơn |
| **ORM/ODM** | Drizzle (mặc định) / Prisma | Mongoose |
| **Dùng khi** | Tài chính, đơn hàng, báo cáo, quan hệ chặt | Catalog, log, chat, nội dung đa dạng |

> **Quy tắc**: Chọn **một loại** cho mỗi service — không trộn lẫn SQL + NoSQL trong cùng module nếu không có lý do rõ ràng.

---

## 5. API SPEC CHUẨN — FORMAT OPENAPI

### Template cho mỗi endpoint (chốt trước khi code)

```yaml
# Ví dụ: POST /api/v1/orders
POST /api/v1/orders:
  summary: Tạo đơn hàng mới
  tags: [Orders]
  security: [BearerAuth: []]   # bắt buộc auth

  requestBody:
    required: true
    content:
      application/json:
        schema:
          type: object
          required: [customerId, total]
          properties:
            customerId:
              type: string
              format: uuid
              description: ID khách hàng
            total:
              type: number
              minimum: 0
              description: Tổng tiền đơn hàng
            note:
              type: string
              maxLength: 500
              description: Ghi chú (tuỳ chọn)

  responses:
    "201":
      description: Tạo thành công
      content:
        application/json:
          schema: { $ref: "#/components/schemas/OrderSuccessResponse" }
    "400":
      description: Dữ liệu không hợp lệ
      content:
        application/json:
          schema: { $ref: "#/components/schemas/ValidationErrorResponse" }
    "401":
      description: Chưa đăng nhập
    "403":
      description: Không có quyền
```

### Checklist trước khi bắt đầu code endpoint

```
✅ Endpoint:
  - [ ] Method + Path đã chốt
  - [ ] Có cần auth? Bearer token / public / API key?
  - [ ] Rate limit? (mặc định 100 req/60s)

✅ Request:
  - [ ] Zod schema đã định nghĩa trong packages/shared
  - [ ] Tất cả required fields rõ ràng
  - [ ] Validation rules (min, max, format, enum...)

✅ Response:
  - [ ] Success schema (data shape rõ ràng)
  - [ ] Pagination nếu là list (page, pageSize, total)
  - [ ] Tất cả error cases (400, 401, 403, 404, 500)
  - [ ] errorCode cho mỗi error case
```

---

## 6. RESPONSE FORMAT ĐẦY ĐỦ

### Implementation — Global Response Interceptor (NestJS)

```typescript
// common/interceptors/transform.interceptor.ts
import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from "@nestjs/common";
import { Observable } from "rxjs";
import { map } from "rxjs/operators";

@Injectable()
export class TransformInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest();
    const statusCode = context.switchToHttp().getResponse().statusCode;

    return next.handle().pipe(
      map((data) => ({
        success:    true,
        statusCode,
        data:       data?.data ?? data,
        meta:       data?.meta,           // pagination nếu có
        timestamp:  new Date().toISOString(),
        path:       req.url,
        requestId:  req.headers["x-request-id"] ?? req.id,
      }))
    );
  }
}
```

```typescript
// common/filters/all-exception.filter.ts
import { Catch, ArgumentsHost, HttpException, ExceptionFilter } from "@nestjs/common";
import { ERROR_CODE } from "@my/shared";

@Catch()
export class AllExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx       = host.switchToHttp();
    const res       = ctx.getResponse();
    const req       = ctx.getRequest();
    const status    = exception instanceof HttpException ? exception.getStatus() : 500;
    const exRes     = exception instanceof HttpException ? exception.getResponse() : null;

    const errorCode = (exRes as Record<string, string>)?.errorCode ?? ERROR_CODE.INTERNAL_ERROR;
    const message   = (exRes as Record<string, string>)?.message   ?? "Lỗi hệ thống";
    const details   = (exRes as Record<string, unknown>)?.details;

    res.status(status).json({
      success:    false,
      statusCode: status,
      errorCode,
      message,
      ...(details ? { details } : {}),
      timestamp:  new Date().toISOString(),
      path:       req.url,
      requestId:  req.headers["x-request-id"] ?? req.id,
    });
  }
}
```

---

## 7. ERROR CODE TẬP TRUNG

```typescript
// packages/shared/src/error-codes.ts

export const ERROR_CODE = {
  // ─── Auth ────────────────────────────────────────────
  UNAUTHORIZED:           "UNAUTHORIZED",          // 401 — chưa đăng nhập
  FORBIDDEN:              "FORBIDDEN",             // 403 — không có quyền
  TOKEN_EXPIRED:          "TOKEN_EXPIRED",         // 401 — token hết hạn
  INVALID_CREDENTIALS:    "INVALID_CREDENTIALS",  // 401 — sai email/password

  // ─── Validation ──────────────────────────────────────
  VALIDATION_FAILED:      "VALIDATION_FAILED",    // 400 — input không hợp lệ
  MISSING_REQUIRED_FIELD: "MISSING_REQUIRED_FIELD", // 400

  // ─── Resource ────────────────────────────────────────
  NOT_FOUND:              "NOT_FOUND",            // 404 — generic
  ORDER_NOT_FOUND:        "ORDER_NOT_FOUND",      // 404 — cụ thể
  USER_NOT_FOUND:         "USER_NOT_FOUND",       // 404

  // ─── Business Logic ───────────────────────────────────
  DUPLICATE_ENTRY:        "DUPLICATE_ENTRY",      // 409 — trùng dữ liệu
  RESOURCE_EXHAUSTED:     "RESOURCE_EXHAUSTED",  // 429 — rate limit
  OPERATION_FAILED:       "OPERATION_FAILED",    // 422 — nghiệp vụ thất bại

  // ─── System ──────────────────────────────────────────
  INTERNAL_ERROR:         "INTERNAL_ERROR",      // 500 — lỗi hệ thống
  SERVICE_UNAVAILABLE:    "SERVICE_UNAVAILABLE", // 503 — service tạm dừng
  DATABASE_ERROR:         "DATABASE_ERROR",      // 500 — lỗi DB

} as const;

export type ErrorCode = (typeof ERROR_CODE)[keyof typeof ERROR_CODE];
```

> **Quy tắc**: Client luôn switch theo `errorCode` — **không parse `message`** vì message có thể thay đổi theo ngôn ngữ/version.

---

## 8. PAGINATION CHUẨN

### Request params

```typescript
// packages/shared/src/pagination.ts
import { z } from "zod";

export const PaginationSchema = z.object({
  page:     z.coerce.number().min(1).default(1),
  pageSize: z.coerce.number().min(1).max(100).default(20),
  sortBy:   z.string().optional(),
  sortDir:  z.enum(["asc", "desc"]).default("desc"),
});

export type PaginationQuery = z.infer<typeof PaginationSchema>;
```

### Service implementation

```typescript
// orders.service.ts — pagination pattern chuẩn
async findAll(query: PaginationQuery & { workspaceId: string }) {
  const { page, pageSize, workspaceId } = query;
  const skip = (page - 1) * pageSize;

  const [items, total] = await Promise.all([
    this.orderRepo.find({ workspaceId }).skip(skip).limit(pageSize),
    this.orderRepo.countDocuments({ workspaceId }),
  ]);

  return {
    data: items,
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
      hasNext:    page * pageSize < total,
      hasPrev:    page > 1,
    },
  };
}
```

### Response shape

```json
{
  "success": true,
  "statusCode": 200,
  "data": [ ... ],
  "meta": {
    "page": 1,
    "pageSize": 20,
    "total": 137,
    "totalPages": 7,
    "hasNext": true,
    "hasPrev": false
  },
  "timestamp": "2026-08-07T09:00:00.000Z",
  "path": "/api/v1/orders?page=1&pageSize=20",
  "requestId": "abc-123"
}
```
