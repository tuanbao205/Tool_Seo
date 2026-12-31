# `@seo/automation` — Playwright Local Testing & Automation

Module Playwright độc lập chạy cục bộ trên máy Windows/dev (0 đồng, không dùng Cloud Browser, không cài Chromium lên VPS).

## Vai trò
- Kiểm thử tự động **Chrome Extension MV3 (`apps/chatgpt-extension`)** trên trang giả lập (`fixtures/mock-chatgpt.html`) và mock BFF cục bộ.
- Quản lý vòng đời trình duyệt an toàn (`src/browser-manager.ts`): cô lập user-data-dir tạm thời, timeout, cancellation qua `AbortSignal`, tự dọn tiến trình Chromium (không bao giờ đọc profile Chrome cá nhân của nhân viên).
- Quản lý trạng thái tác vụ và retry có giới hạn (`src/task-runner.ts`).

## Cách chạy trên máy dev Windows
```bash
# 1. Cài browser Chromium (chỉ cần chạy 1 lần trên máy dev/QA)
npm run install:browsers -w @seo/automation

# 2. Chạy unit tests (nhanh, không cần browser)
npm run test -w @seo/automation

# 3. Build Chrome Extension rồi chạy E2E Playwright trên mock fixture
npm run build -w @seo/chatgpt-extension
npm run test:e2e -w @seo/automation
```
