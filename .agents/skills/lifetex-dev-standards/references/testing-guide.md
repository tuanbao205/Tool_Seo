# Testing Guide Reference

> Tài liệu chi tiết cho Bước 5 — Kiểm thử.
> Đọc khi cần viết Unit Test, Integration Test, E2E Test, hoặc setup CI.

---

## MỤC LỤC

1. [Kim tự tháp kiểm thử](#1-kim-tự-tháp-kiểm-thử)
2. [Unit Test — Backend (Vitest/Jest)](#2-unit-test--backend-vitest-jest)
3. [Integration Test — API (Supertest)](#3-integration-test--api-supertest)
4. [E2E Test — Frontend (Playwright)](#4-e2e-test--frontend-playwright)
5. [Unit Test — Frontend (Vitest + Testing Library)](#5-unit-test--frontend-vitest--testing-library)
6. [Test Coverage Requirements](#6-test-coverage-requirements)
7. [Viết test tốt — nguyên tắc](#7-viết-test-tốt--nguyên-tắc)
8. [CI/CD Pipeline](#8-cicd-pipeline)

---

## 1. KIM TỰ THÁP KIỂM THỬ

```
           ┌─────────┐
           │  E2E    │  ← Ít nhất: 1 kịch bản / luồng nghiệp vụ chính
           │ (ít hơn)│    Playwright — mô phỏng user thật
           └────┬────┘
         ┌──────┴──────┐
         │ Integration  │  ← 1 test / endpoint
         │   (vừa phải) │    Supertest + Nest Testing Module
         └──────┬───────┘
    ┌───────────┴───────────┐
    │     Unit Tests         │  ← Nhiều nhất: coverage ≥ 80%
    │     (nhiều nhất)       │    Vitest — nhanh, cô lập, mock phụ thuộc
    └────────────────────────┘
```

| Loại | Mục tiêu | Tốc độ | Tool |
|------|---------|--------|------|
| **Unit** | Logic từng hàm/class | ⚡ Rất nhanh (~ms) | Vitest / Jest |
| **Integration** | API endpoint → DB | 🚀 Nhanh (~s) | Supertest + NestJS Testing |
| **E2E** | Luồng nghiệp vụ | 🐢 Chậm (~phút) | Playwright |

---

## 2. UNIT TEST — BACKEND (VITEST/JEST)

### Setup & cấu hình

```typescript
// vitest.config.ts (backend)
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals:     true,
    environment: "node",
    coverage: {
      provider:   "v8",
      reporter:   ["text", "html", "lcov"],
      thresholds: {
        statements: 80,  // ✅ ngưỡng tối thiểu
        branches:   80,
        functions:  80,
        lines:      80,
      },
      exclude: [
        "**/dto/**",           // DTO thuần — không cần test
        "**/config/**",        // config files
        "**/migrations/**",    // migrations
        "**/*.module.ts",      // NestJS module declarations
        "**/main.ts",          // bootstrap
      ],
    },
  },
});
```

### Template Unit Test — Service đầy đủ

```typescript
// modules/orders/orders.service.spec.ts

import { describe, it, expect, vi, beforeEach } from "vitest";
import { Test, TestingModule } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { OrdersService } from "./orders.service";
import { Order } from "./entities/order.entity";
import { ORDER_STATUS } from "@/config/constants";
import { ERROR_CODE } from "@my/shared";

// ─── Mock Factory ────────────────────────────────────────────
const mockOrderRepo = () => ({
  create:       vi.fn(),
  save:         vi.fn(),
  findOne:      vi.fn(),
  find:         vi.fn(),
  count:        vi.fn(),
  softDelete:   vi.fn(),
});

// ─── Mock Data ───────────────────────────────────────────────
const WORKSPACE_ID = "ws-test-123";
const ORDER_ID     = "order-test-456";

const mockOrder: Partial<Order> = {
  id:          ORDER_ID,
  workspaceId: WORKSPACE_ID,
  total:       150_000,
  status:      ORDER_STATUS.PENDING,
  createdAt:   new Date("2026-01-01"),
};

// ─── Test Suite ──────────────────────────────────────────────
describe("OrdersService", () => {
  let service: OrdersService;
  let repo: ReturnType<typeof mockOrderRepo>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: getRepositoryToken(Order), useFactory: mockOrderRepo },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
    repo    = module.get(getRepositoryToken(Order));
  });

  // ─── create() ───────────────────────────────────────────────
  describe("create()", () => {
    it("✅ Tạo đơn hàng thành công với dữ liệu hợp lệ", async () => {
      repo.create.mockReturnValue(mockOrder);
      repo.save.mockResolvedValue(mockOrder);

      const result = await service.create({
        workspaceId: WORKSPACE_ID,
        customerId:  "customer-1",
        total:       150_000,
        createdBy:   "user-1",
      });

      expect(result.status).toBe(ORDER_STATUS.PENDING);
      expect(result.total).toBe(150_000);
      expect(repo.save).toHaveBeenCalledOnce();
    });

    it("⚠️ Ném BadRequestException khi total <= 0", async () => {
      await expect(
        service.create({ workspaceId: WORKSPACE_ID, customerId: "c1", total: 0, createdBy: "u1" })
      ).rejects.toThrow(BadRequestException);
    });

    it("⚠️ Ném BadRequestException khi total âm", async () => {
      await expect(
        service.create({ workspaceId: WORKSPACE_ID, customerId: "c1", total: -1000, createdBy: "u1" })
      ).rejects.toMatchObject({ response: { errorCode: ERROR_CODE.VALIDATION_FAILED } });
    });

    it("⚠️ Propagate lỗi DB khi repo.save() thất bại", async () => {
      repo.create.mockReturnValue(mockOrder);
      repo.save.mockRejectedValue(new Error("DB connection lost"));

      await expect(
        service.create({ workspaceId: WORKSPACE_ID, customerId: "c1", total: 100, createdBy: "u1" })
      ).rejects.toThrow("DB connection lost");
    });
  });

  // ─── findOne() ──────────────────────────────────────────────
  describe("findOne()", () => {
    it("✅ Trả về order khi tìm thấy", async () => {
      repo.findOne.mockResolvedValue(mockOrder);

      const result = await service.findOne(ORDER_ID, WORKSPACE_ID);

      expect(result).toEqual(mockOrder);
      expect(repo.findOne).toHaveBeenCalledWith({
        where: { id: ORDER_ID, workspaceId: WORKSPACE_ID },
      });
    });

    it("⚠️ Ném NotFoundException khi không tìm thấy", async () => {
      repo.findOne.mockResolvedValue(null);

      await expect(
        service.findOne("non-existent", WORKSPACE_ID)
      ).rejects.toThrow(NotFoundException);
    });

    it("🔒 Không trả order thuộc workspace khác", async () => {
      repo.findOne.mockResolvedValue(null);  // repository trả null khi filter sai workspaceId

      await expect(
        service.findOne(ORDER_ID, "other-workspace")
      ).rejects.toThrow(NotFoundException);

      // Verify query luôn có workspaceId filter
      expect(repo.findOne).toHaveBeenCalledWith({
        where: { id: ORDER_ID, workspaceId: "other-workspace" },
      });
    });
  });

  // ─── findAll() ──────────────────────────────────────────────
  describe("findAll()", () => {
    it("✅ Trả về danh sách + meta pagination đúng", async () => {
      repo.find.mockResolvedValue([mockOrder, mockOrder]);
      repo.count.mockResolvedValue(50);

      const result = await service.findAll({ workspaceId: WORKSPACE_ID, page: 1, pageSize: 20 });

      expect(result.data).toHaveLength(2);
      expect(result.meta.total).toBe(50);
      expect(result.meta.totalPages).toBe(3);   // ceil(50/20)
      expect(result.meta.hasNext).toBe(true);
      expect(result.meta.hasPrev).toBe(false);
    });

    it("✅ Trả về mảng rỗng khi không có dữ liệu", async () => {
      repo.find.mockResolvedValue([]);
      repo.count.mockResolvedValue(0);

      const result = await service.findAll({ workspaceId: WORKSPACE_ID, page: 1, pageSize: 20 });

      expect(result.data).toHaveLength(0);
      expect(result.meta.total).toBe(0);
      expect(result.meta.hasNext).toBe(false);
    });
  });

  // ─── remove() ───────────────────────────────────────────────
  describe("remove()", () => {
    it("✅ Soft delete thành công", async () => {
      repo.findOne.mockResolvedValue(mockOrder);
      repo.softDelete.mockResolvedValue({ affected: 1 });

      await service.remove(ORDER_ID, WORKSPACE_ID);

      expect(repo.softDelete).toHaveBeenCalledWith(ORDER_ID);
    });

    it("⚠️ Ném NotFoundException khi order không tồn tại", async () => {
      repo.findOne.mockResolvedValue(null);

      await expect(
        service.remove("non-existent", WORKSPACE_ID)
      ).rejects.toThrow(NotFoundException);

      // Không gọi softDelete nếu không tìm thấy
      expect(repo.softDelete).not.toHaveBeenCalled();
    });
  });
});
```

---

## 3. INTEGRATION TEST — API (SUPERTEST)

```typescript
// modules/orders/orders.controller.integration.spec.ts

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { AppModule } from "@/app.module";
import { TransformInterceptor } from "@/common/interceptors/transform.interceptor";
import { AllExceptionFilter } from "@/common/filters/all-exception.filter";

describe("OrdersController (Integration)", () => {
  let app: INestApplication;
  let authToken: string;
  let workspaceId: string;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [AppModule],  // ✅ test database riêng (TEST_DATABASE_URL)
    }).compile();

    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new AllExceptionFilter());
    app.useGlobalInterceptors(new TransformInterceptor());
    await app.init();

    // Login để lấy token
    const loginRes = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "test@example.com", password: "Test@1234" });

    authToken   = loginRes.body.data.accessToken;
    workspaceId = loginRes.body.data.workspaceId;
  });

  afterAll(async () => {
    await app.close();
  });

  // ─── POST /api/v1/orders ─────────────────────────────────────
  describe("POST /api/v1/orders", () => {
    it("✅ 201 — Tạo đơn hàng thành công", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/v1/orders")
        .set("Authorization", `Bearer ${authToken}`)
        .send({ customerId: "test-customer", total: 150_000 });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe("pending");
      expect(res.body.data.total).toBe(150_000);
      expect(res.body.requestId).toBeDefined();
    });

    it("⚠️ 400 — Trả lỗi validation khi thiếu total", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/v1/orders")
        .set("Authorization", `Bearer ${authToken}`)
        .send({ customerId: "test-customer" });  // thiếu total

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.errorCode).toBe("VALIDATION_FAILED");
    });

    it("🔒 401 — Từ chối khi không có token", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/v1/orders")
        .send({ customerId: "c1", total: 100 });

      expect(res.status).toBe(401);
      expect(res.body.errorCode).toBe("UNAUTHORIZED");
    });
  });

  // ─── GET /api/v1/orders ──────────────────────────────────────
  describe("GET /api/v1/orders", () => {
    it("✅ 200 — Trả danh sách với pagination meta", async () => {
      const res = await request(app.getHttpServer())
        .get("/api/v1/orders?page=1&pageSize=10")
        .set("Authorization", `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta).toMatchObject({
        page:     1,
        pageSize: 10,
        total:    expect.any(Number),
      });
    });
  });
});
```

---

## 4. E2E TEST — FRONTEND (PLAYWRIGHT)

### Setup

```typescript
// playwright.config.ts
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,  // retry 2 lần trên CI
  workers: process.env.CI ? 1 : undefined,

  use: {
    baseURL:   "http://localhost:3000",
    trace:     "on-first-retry",
    screenshot: "only-on-failure",
  },

  projects: [
    { name: "Desktop Chrome", use: { ...devices["Desktop Chrome"] } },
    { name: "Mobile Safari",  use: { ...devices["iPhone 13"] } },  // ✅ test mobile
  ],

  webServer: {
    command: "pnpm dev",
    url:     "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
  },
});
```

### Template E2E Test — Luồng đầy đủ

```typescript
// e2e/orders.spec.ts

import { test, expect, type Page } from "@playwright/test";

// ─── Helpers ─────────────────────────────────────────────────
async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("test@example.com");
  await page.getByLabel("Mật khẩu").fill("Test@1234");
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).toHaveURL("/dashboard");
}

// ─── Tests ───────────────────────────────────────────────────
test.describe("Orders — Quản lý đơn hàng", () => {
  // ✅ Mỗi test độc lập — không phụ thuộc nhau
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("✅ Tạo đơn hàng mới thành công", async ({ page }) => {
    // Điều hướng
    await page.goto("/dashboard/orders/new");

    // Điền form
    await page.getByLabel("Khách hàng").selectOption("customer-test-1");
    await page.getByLabel("Tổng tiền").fill("150000");
    await page.getByLabel("Ghi chú").fill("Ghi chú test E2E");

    // Submit
    await page.getByRole("button", { name: "Tạo đơn hàng" }).click();

    // Verify: redirect sang trang chi tiết + hiện toast thành công
    await expect(page).toHaveURL(/\/dashboard\/orders\/[^/]+$/);
    await expect(page.getByRole("alert")).toContainText("Tạo đơn hàng thành công");

    // Verify: data hiển thị đúng
    await expect(page.getByText("150.000 ₫")).toBeVisible();
    await expect(page.getByText("Đang xử lý")).toBeVisible();  // status pending
  });

  test("⚠️ Hiển thị lỗi validation khi tổng tiền âm", async ({ page }) => {
    await page.goto("/dashboard/orders/new");
    await page.getByLabel("Tổng tiền").fill("-1000");
    await page.getByRole("button", { name: "Tạo đơn hàng" }).click();

    // Không navigate, hiện lỗi inline
    await expect(page).toHaveURL("/dashboard/orders/new");
    await expect(page.getByText("Tổng tiền phải lớn hơn 0")).toBeVisible();
  });

  test("✅ Sửa đơn hàng thành công", async ({ page }) => {
    // Vào trang danh sách
    await page.goto("/dashboard/orders");

    // Click vào đơn đầu tiên
    await page.getByRole("row").nth(1).click();

    // Sửa
    await page.getByRole("button", { name: "Chỉnh sửa" }).click();
    await page.getByLabel("Ghi chú").fill("Ghi chú đã sửa");
    await page.getByRole("button", { name: "Lưu thay đổi" }).click();

    // Verify
    await expect(page.getByRole("alert")).toContainText("Cập nhật thành công");
    await expect(page.getByText("Ghi chú đã sửa")).toBeVisible();
  });

  test("✅ Xóa đơn hàng thành công", async ({ page }) => {
    await page.goto("/dashboard/orders");

    const initialCount = await page.getByRole("row").count();

    // Xóa item đầu tiên
    await page.getByRole("row").nth(1).getByRole("button", { name: "Xóa" }).click();

    // Confirm dialog
    await page.getByRole("button", { name: "Xác nhận xóa" }).click();

    // Verify: toast + số lượng giảm
    await expect(page.getByRole("alert")).toContainText("Đã xóa đơn hàng");
    await expect(page.getByRole("row")).toHaveCount(initialCount - 1);
  });

  test("📱 Responsive — Danh sách hiển thị đúng trên mobile", async ({ page }) => {
    // Test mobile viewport
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/dashboard/orders");

    // Danh sách vẫn hiển thị, menu responsive
    await expect(page.getByRole("heading", { name: "Đơn hàng" })).toBeVisible();
    // Mobile: table → card layout
    await expect(page.getByTestId("order-card")).toBeVisible();
  });
});
```

---

## 5. UNIT TEST — FRONTEND (VITEST + TESTING LIBRARY)

```typescript
// features/orders/components/OrderForm.test.tsx

import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { OrderForm } from "./OrderForm";

// ─── Mock dependencies ───────────────────────────────────────
vi.mock("../api", () => ({
  useCreateOrder: vi.fn(() => ({
    mutateAsync: vi.fn().mockResolvedValue({ id: "1", status: "pending" }),
    isPending: false,
  })),
}));

// ─── Test wrapper ─────────────────────────────────────────────
function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  );
}

// ─── Tests ───────────────────────────────────────────────────
describe("OrderForm", () => {
  it("✅ Render form với đủ các trường", () => {
    renderWithProviders(<OrderForm />);

    expect(screen.getByLabelText("Tổng tiền")).toBeInTheDocument();
    expect(screen.getByLabelText("Ghi chú")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tạo đơn hàng" })).toBeInTheDocument();
  });

  it("✅ Submit thành công với dữ liệu hợp lệ", async () => {
    const onSuccess = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(<OrderForm onSuccess={onSuccess} />);

    await user.type(screen.getByLabelText("Tổng tiền"), "150000");
    await user.click(screen.getByRole("button", { name: "Tạo đơn hàng" }));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledOnce();
    });
  });

  it("⚠️ Hiển thị lỗi validation khi total = 0", async () => {
    const user = userEvent.setup();
    renderWithProviders(<OrderForm />);

    await user.clear(screen.getByLabelText("Tổng tiền"));
    await user.type(screen.getByLabelText("Tổng tiền"), "0");
    await user.click(screen.getByRole("button", { name: "Tạo đơn hàng" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Tổng tiền phải lớn hơn 0");
    });
  });
});
```

---

## 6. TEST COVERAGE REQUIREMENTS

### Ngưỡng tối thiểu bắt buộc

| Layer | Coverage | Ghi chú |
|-------|---------|---------|
| Service / Business Logic | ≥ 80% | Quan trọng nhất — phải phủ đủ |
| Controller | ≥ 70% | Covered bởi Integration Test |
| Utils / Helpers | ≥ 80% | |
| Hooks (FE) | ≥ 70% | |
| DTO / Zod Schema | Không cần | Đã được validate bởi Zod runtime |
| Config files | Không cần | |

### Xem coverage report

```bash
# Backend
pnpm test --coverage
# → Mở: coverage/index.html

# Frontend
pnpm test:coverage
# → Mở: coverage/index.html

# Chạy trong CI — fail nếu dưới ngưỡng
pnpm test --coverage --coverage.thresholds.lines=80
```

---

## 7. VIẾT TEST TỐT — NGUYÊN TẮC

### Naming convention

```typescript
// ✅ Tên test mô tả rõ scenario
it("✅ Tạo đơn hàng thành công khi dữ liệu hợp lệ", ...)
it("⚠️ Ném BadRequestException khi total = 0", ...)
it("⚠️ Ném NotFoundException khi orderId không tồn tại", ...)
it("🔒 Từ chối khi không có Bearer token", ...)
it("🔒 Không trả data của workspace khác", ...)

// ❌ Tên không rõ nghĩa
it("should work", ...)
it("test 1", ...)
it("create order", ...)
```

### Cấu trúc AAA (Arrange — Act — Assert)

```typescript
it("✅ findAll() trả đúng pagination khi có 50 orders", async () => {
  // ─── Arrange ─── chuẩn bị dữ liệu/mock
  repo.find.mockResolvedValue(Array(20).fill(mockOrder));
  repo.count.mockResolvedValue(50);

  // ─── Act ─── gọi hàm cần test
  const result = await service.findAll({ workspaceId: "ws1", page: 2, pageSize: 20 });

  // ─── Assert ─── kiểm tra kết quả
  expect(result.data).toHaveLength(20);
  expect(result.meta.page).toBe(2);
  expect(result.meta.total).toBe(50);
  expect(result.meta.totalPages).toBe(3);
  expect(result.meta.hasPrev).toBe(true);
  expect(result.meta.hasNext).toBe(true);
});
```

### Nguyên tắc FIRST

| Nguyên tắc | Mô tả |
|-----------|-------|
| **F**ast | Test phải chạy nhanh — mock DB, network |
| **I**ndependent | Không phụ thuộc thứ tự chạy — `beforeEach` reset state |
| **R**epeatable | Cùng kết quả mọi môi trường — không phụ thuộc thời gian thật |
| **S**elf-validating | Pass/fail rõ ràng — không cần kiểm tra thủ công |
| **T**horough | Phủ đủ cases: success, edge, error, security |

---

## 8. CI/CD PIPELINE

### GitHub Actions / GitLab CI

```yaml
# .github/workflows/ci.yml (GitHub Actions)
# hoặc .gitlab-ci.yml (GitLab CI)

stages:
  - quality
  - test
  - build

# ─── Quality Gate ─────────────────────────────────────────────
typecheck:
  stage: quality
  script:
    - pnpm typecheck
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"

lint:
  stage: quality
  script:
    - pnpm biome check .
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"

# ─── Tests ────────────────────────────────────────────────────
unit-test:
  stage: test
  script:
    - pnpm test --coverage
    - pnpm test:coverage:check  # fail nếu dưới 80%
  coverage: '/Lines\s*:\s*(\d+\.?\d*)%/'  # parse coverage từ output
  artifacts:
    reports:
      coverage_report:
        coverage_format: cobertura
        path: coverage/cobertura-coverage.xml

integration-test:
  stage: test
  services:
    - postgres:16    # test DB
  script:
    - pnpm test:integration
  variables:
    DATABASE_URL: "postgresql://test:test@postgres:5432/test_db"

e2e-test:
  stage: test
  script:
    - pnpm build
    - pnpm start &
    - sleep 5
    - pnpm test:e2e
  artifacts:
    when: on_failure
    paths:
      - e2e-results/screenshots/
      - e2e-results/traces/

# ─── Build ────────────────────────────────────────────────────
build:
  stage: build
  script:
    - pnpm build
  rules:
    - if: $CI_COMMIT_BRANCH == "main"
    - if: $CI_COMMIT_BRANCH == "develop"
```

### Quy tắc CI/CD

```
✅ Merge Request chỉ được approve khi:
   - typecheck PASS
   - lint PASS (0 errors)
   - unit-test PASS (coverage ≥ 80%)
   - integration-test PASS
   - build PASS

✅ E2E test chạy trên develop và main — không block MR (chậm quá)
✅ Deploy production chỉ từ main — sau khi mọi gate xanh
```
