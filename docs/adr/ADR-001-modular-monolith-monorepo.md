# ADR-001: Modular monolith trong pnpm monorepo

**Date:** 2026-12-04  
**Status:** Accepted  
**Deciders:** Hupuna SEO team

## Bối cảnh

Sản phẩm có nhiều miền nghiệp vụ nhưng đội ban đầu nhỏ. Các worker SEO có thể dùng Node.js, Python hoặc Rust, trong khi web và API cần chia sẻ contract TypeScript.

## Quyết định

Dùng pnpm monorepo gồm `apps/web`, `apps/api`, `packages/contracts`. API bắt đầu là NestJS modular monolith. Provider/crawler/AI worker chỉ tách process khi khác runtime hoặc cần failure isolation.

## Phương án đã xem xét

- Microservices từ đầu: cô lập tốt nhưng tăng chi phí vận hành, contract và observability.
- Một Next.js application duy nhất: nhanh lúc đầu nhưng khó cô lập job nặng và provider failures.
- Modular monolith: boundary rõ, deploy đơn giản, có đường tách service sau.

## Hậu quả

- Mỗi domain có module riêng và không truy cập persistence của module khác trực tiếp.
- Event/outbox được bổ sung trước khi tách service thật.
- Worker adapter có contract versioned, timeout, retry và cancellation.
