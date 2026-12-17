# ADR-003: Demo mode và provider adapters

**Date:** 2026-12-04  
**Status:** Superseded by ADR-004  
**Deciders:** Hupuna SEO team

## Bối cảnh

Máy phát triển hiện không có Docker, còn các nguồn SEO ngoài có quota, credential và độ ổn định khác nhau. Team vẫn cần một vertical slice chạy được để kiểm tra UX và state machine.

## Quyết định

Ứng dụng hỗ trợ `DEMO_MODE=true` với repository in-memory và dữ liệu có nhãn demo. Shared/staging/production bắt buộc PostgreSQL và adapter thật. Mọi external source implement cùng provider contract.

## Hậu quả

- Demo mode không được dùng để đánh giá độ chính xác metric hoặc production load.
- UI luôn thể hiện nguồn và loại dữ liệu để tránh nhầm mock với observed data.
- Provider failure không được thay bằng số giả; trạng thái chuyển thành degraded/unavailable.
