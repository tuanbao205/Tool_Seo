# Ví dụ triển khai hoàn chỉnh — Tính năng "Orders" (CRUD)

> Đây là ví dụ triển khai đầu đủ một tính năng Orders theo đúng quy trình Lifetex Dev Standards.
> Dùng làm tài liệu tham khảo khi triển khai tính năng mới.

---

## 1. YÊU CẦU BAN ĐẦU

> **Yêu cầu**: Xây dựng tính năng quản lý đơn hàng (Orders) cho hệ thống multi-tenant.

**Phân tích nhanh**:
- Vai trò: Staff (tạo/sửa/xóa), Admin (toàn quyền), Customer (xem của mình)
- Phạm vi: Full-stack (BE + FE)
- Ưu tiên: P0 — bắt buộc
- Scope: tạo, xem danh sách (có pagination), xem chi tiết, sửa, xóa mềm

**Câu hỏi làm rõ đã trả lời**:
1. Auth: Có — Staff/Admin cần JWT
2. Persist: Có — PostgreSQL
3. Realtime: Không (v1)
4. Pagination: Có — mặc định 20/trang

---

## 2. KẾ HOẠCH TRIỂN KHAI

### Danh sách việc cần làm

```
Backend:
  [x] Thiết kế schema Order (PostgreSQL + Drizzle)
  [x] Zod schema trong packages/shared
  [x] DTO (create, update, list)
  [x] OrdersService (CRUD + multi-tenant)
  [x] OrdersController (REST endpoints)
  [x] Unit Test: OrdersService (coverage 85%)
  [x] Integration Test: 5 endpoints
  [x] Migration: 001_add_orders_table.sql

Frontend:
  [x] API hooks: useOrders, useCreateOrder, useUpdateOrder, useDeleteOrder
  [x] OrderList page + OrderListSkeleton
  [x] OrderForm (create + edit)
  [x] OrderCard component
  [x] E2E Test: luồng tạo + sửa + xóa

Infra:
  [x] .env.example cập nhật (không có biến mới cho feature này)
  [x] README cập nhật
```

### Ước tính thời gian

| Hạng mục | Ước tính | Thực tế |
|---------|---------|--------|
| DB Design + API Spec | 2h | 2h |
| Backend API (5 endpoints) | 6h | 7h |
| Unit + Integration Test | 3h | 3h |
| Frontend UI + hooks | 8h | 9h |
| E2E Test | 2h | 2h |
| Review + Fix | 3h | 2h |
| **Tổng** | **24h** | **25h** |

---

## 3. DATABASE SCHEMA

```typescript
// packages/shared/src/schemas/order.ts
import { z } from "zod";

export const OrderStatusEnum = z.enum(["pending", "paid", "cancelled", "refunded"]);
export type OrderStatus = z.infer<typeof OrderStatusEnum>;

export const OrderSchema = z.object({
  id:          z.string().uuid(),
  workspaceId: z.string().uuid(),
  customerId:  z.string().uuid(),
  total:       z.number().positive(),
  status:      OrderStatusEnum,
  note:        z.string().max(500).nullable(),
  createdAt:   z.string().datetime(),
  updatedAt:   z.string().datetime(),
});

export const CreateOrderSchema = z.object({
  customerId: z.string().uuid("customerId phải là UUID hợp lệ"),
  total:      z.number().positive("Tổng tiền phải lớn hơn 0"),
  note:       z.string().max(500).optional(),
});

export const UpdateOrderSchema = CreateOrderSchema.partial().extend({
  status: OrderStatusEnum.optional(),
});

export const ListOrdersSchema = z.object({
  page:     z.coerce.number().min(1).default(1),
  pageSize: z.coerce.number().min(1).max(100).default(20),
  status:   OrderStatusEnum.optional(),
  sortDir:  z.enum(["asc", "desc"]).default("desc"),
});

export const OrderListSchema    = z.array(OrderSchema);
export type Order               = z.infer<typeof OrderSchema>;
export type CreateOrderInput    = z.infer<typeof CreateOrderSchema>;
export type UpdateOrderInput    = z.infer<typeof UpdateOrderSchema>;
export type ListOrdersQuery     = z.infer<typeof ListOrdersSchema>;
```

---

## 4. API SPEC (đã chốt trước khi code)

| Method | Path | Auth | Mô tả |
|--------|------|------|-------|
| `POST` | `/api/v1/orders` | Staff+ | Tạo đơn hàng |
| `GET` | `/api/v1/orders` | Staff+ | Danh sách (pagination) |
| `GET` | `/api/v1/orders/:id` | Staff+ | Chi tiết |
| `PUT` | `/api/v1/orders/:id` | Staff+ | Cập nhật |
| `DELETE` | `/api/v1/orders/:id` | Admin | Xóa mềm |

**Response format** — tất cả theo chuẩn:
```json
{
  "success": true,
  "statusCode": 200,
  "data": { "id": "...", "total": 150000, "status": "pending" },
  "timestamp": "2026-08-07T09:00:00Z",
  "requestId": "abc-123"
}
```

---

## 5. BACKEND IMPLEMENTATION

### Entity (Drizzle)

```typescript
// apps/api/src/database/schema/orders.ts
import { pgTable, uuid, numeric, varchar, timestamp, pgEnum, index } from "drizzle-orm/pg-core";

export const orderStatusEnum = pgEnum("order_status", ["pending", "paid", "cancelled", "refunded"]);

export const orders = pgTable("orders", {
  id:          uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  customerId:  uuid("customer_id").notNull(),
  total:       numeric("total", { precision: 12, scale: 2 }).notNull(),
  status:      orderStatusEnum("status").notNull().default("pending"),
  note:        varchar("note", { length: 500 }),
  createdAt:   timestamp("created_at").notNull().defaultNow(),
  updatedAt:   timestamp("updated_at").notNull().defaultNow(),
  deletedAt:   timestamp("deleted_at"),  // soft delete
}, (t) => ({
  wsIdx:  index("idx_orders_workspace_id").on(t.workspaceId),
  cstIdx: index("idx_orders_customer_id").on(t.customerId),
  stsIdx: index("idx_orders_status").on(t.status),
}));

export type Order    = typeof orders.$inferSelect;
export type NewOrder = typeof orders.$inferInsert;
```

### Service (logic tập trung)

```typescript
// apps/api/src/modules/orders/orders.service.ts
import { Injectable, BadRequestException, NotFoundException } from "@nestjs/common";
import type { CreateOrderInput, UpdateOrderInput, ListOrdersQuery } from "@my/shared";
import { ERROR_CODE } from "@my/shared";
import { PAGINATION } from "@/config/constants";

@Injectable()
export class OrdersService {
  constructor(private readonly db: DrizzleService) {}

  async create(input: CreateOrderInput & { workspaceId: string; createdBy: string }) {
    if (input.total <= 0) {
      throw new BadRequestException({
        errorCode: ERROR_CODE.VALIDATION_FAILED,
        message: "Tổng tiền phải lớn hơn 0",
      });
    }

    const [order] = await this.db.insert(orders).values({
      workspaceId: input.workspaceId,
      customerId:  input.customerId,
      total:       String(input.total),
      note:        input.note,
    }).returning();

    return order;
  }

  async findAll(query: ListOrdersQuery & { workspaceId: string }) {
    const { page, pageSize, workspaceId, status } = query;
    const offset = (page - 1) * pageSize;

    const where = and(
      eq(orders.workspaceId, workspaceId),
      isNull(orders.deletedAt),
      status ? eq(orders.status, status) : undefined,
    );

    const [items, [{ count }]] = await Promise.all([
      this.db.select().from(orders).where(where).limit(pageSize).offset(offset),
      this.db.select({ count: sql<number>`count(*)` }).from(orders).where(where),
    ]);

    return {
      data: items,
      meta: {
        page, pageSize,
        total:      Number(count),
        totalPages: Math.ceil(Number(count) / pageSize),
        hasNext:    page * pageSize < Number(count),
        hasPrev:    page > 1,
      },
    };
  }

  async findOne(id: string, workspaceId: string) {
    const [order] = await this.db.select().from(orders).where(
      and(eq(orders.id, id), eq(orders.workspaceId, workspaceId), isNull(orders.deletedAt))
    );

    if (!order) {
      throw new NotFoundException({
        errorCode: ERROR_CODE.ORDER_NOT_FOUND,
        message: `Không tìm thấy đơn hàng ${id}`,
      });
    }

    return order;
  }

  async update(id: string, input: UpdateOrderInput, workspaceId: string) {
    await this.findOne(id, workspaceId);  // verify exists + ownership

    const [updated] = await this.db.update(orders)
      .set({ ...input, updatedAt: new Date() })
      .where(and(eq(orders.id, id), eq(orders.workspaceId, workspaceId)))
      .returning();

    return updated;
  }

  async remove(id: string, workspaceId: string) {
    await this.findOne(id, workspaceId);  // verify exists + ownership

    await this.db.update(orders)
      .set({ deletedAt: new Date() })
      .where(and(eq(orders.id, id), eq(orders.workspaceId, workspaceId)));
  }
}
```

---

## 6. FRONTEND IMPLEMENTATION

```typescript
// apps/web/src/features/orders/api.ts
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiBase } from "@/config/env";
import { OrderSchema, OrderListSchema } from "@my/shared";
import type { CreateOrderInput, UpdateOrderInput, ListOrdersQuery } from "@my/shared";

export const orderKeys = {
  all:    () => ["orders"] as const,
  lists:  () => [...orderKeys.all(), "list"] as const,
  list:   (q: ListOrdersQuery) => [...orderKeys.lists(), q] as const,
  detail: (id: string) => [...orderKeys.all(), "detail", id] as const,
};

// Fetch danh sách
export function useOrders(query: ListOrdersQuery) {
  return useQuery({
    queryKey: orderKeys.list(query),
    queryFn: async () => {
      const params = new URLSearchParams(
        Object.entries(query).reduce((acc, [k, v]) => (v != null ? { ...acc, [k]: String(v) } : acc), {})
      );
      const res = await fetch(`${apiBase}/orders?${params}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.message);
      return { data: OrderListSchema.parse(json.data), meta: json.meta };
    },
    staleTime: 30_000,
  });
}

// Tạo mới
export function useCreateOrder() {
  const qc = useQueryClient();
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
    onSuccess: () => qc.invalidateQueries({ queryKey: orderKeys.lists() }),
  });
}
```

---

## 7. DEFINITION OF DONE — ĐÃ KIỂM TRA

```
✅ Code Quality
  [x] tsc --noEmit — 0 lỗi TypeScript
  [x] lint pass 100%
  [x] Không có `any` trong code mới
  [x] Không file nào > 300 dòng
  [x] Không hardcode (apiBase từ env, constants từ file constants.ts)
  [x] Không dead code

✅ API & Backend
  [x] Response format chuẩn (success, statusCode, data, meta, timestamp, requestId)
  [x] Input validation đầy đủ (Zod schema)
  [x] Error handling — không lộ stack trace
  [x] Auth guard: @UseGuards(JwtAuthGuard) trên tất cả endpoints
  [x] Multi-tenant: mọi query đều filter theo workspaceId
  [x] GET /api/health vẫn trả "status": "ok"

✅ Frontend
  [x] Responsive: mobile (375px), tablet (768px), desktop (1280px+)
  [x] Handle loading state (Skeleton)
  [x] Handle error state (toast + retry)
  [x] Handle empty state (EmptyState component)
  [x] Không hardcode URL endpoint

✅ Testing
  [x] Unit test: OrdersService — coverage 85%
  [x] Integration test: 5 endpoints (POST, GET list, GET detail, PUT, DELETE)
  [x] E2E test: tạo + sửa + xóa luồng đầy đủ
  [x] Tất cả test xanh (CI pass)

✅ Git & Process
  [x] Branch: feature/order-management
  [x] Commits theo Conventional Commits
  [x] PR đã được Tech Lead review và approve
  [x] Đã báo đội test

✅ Infra & Docs
  [x] Migration: 001_add_orders_table.sql
  [x] .env.example: không có biến mới
  [x] README cập nhật: thêm endpoint Orders vào Swagger
```

---

*Ví dụ này tuân thủ đầy đủ Lifetex Engineering Standards v2.0.0*
