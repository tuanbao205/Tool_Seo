# Architecture Decision Records

| ADR                                                                    | Quyết định                                   | Trạng thái            | Ngày       |
| ---------------------------------------------------------------------- | -------------------------------------------- | --------------------- | ---------- |
| [ADR-001](./ADR-001-modular-monolith-monorepo.md)                      | Modular monolith trong pnpm monorepo         | Accepted              | 2026-12-04 |
| [ADR-002](./ADR-002-postgresql-system-of-record.md)                    | PostgreSQL là system of record               | Superseded by ADR-004 | 2026-12-04 |
| [ADR-003](./ADR-003-demo-mode-and-provider-adapters.md)                | Demo mode và provider adapters               | Superseded by ADR-004 | 2026-12-04 |
| [ADR-004](./ADR-004-mongodb-local-persistence.md)                      | MongoDB local cho vertical slice MVP         | Accepted              | 2026-12-04 |
| [ADR-005](./ADR-005-multi-source-keyword-providers.md)                 | Provider đa nguồn và provenance              | Accepted              | 2026-12-05 |
| [ADR-006](./ADR-006-connector-operations-and-trustworthy-fallbacks.md) | Connector operations và fallback có nhãn     | Accepted              | 2026-12-05 |
| [ADR-007](./ADR-007-google-ads-keyword-planner-metrics.md)             | Google Ads Keyword Planner cho search volume | Accepted              | 2026-12-06 |
| [ADR-008](./ADR-008-multi-vertical-keyword-discovery.md)               | Keyword discovery đa nguồn và đa vertical    | Accepted              | 2026-12-06 |
| [ADR-009](./ADR-009-volume-provider-waterfall.md)                      | Waterfall search volume có cost guard        | Accepted              | 2026-12-06 |
| [ADR-010](./ADR-010-extended-keyword-metrics-and-filters.md)           | Metric provider và bộ lọc Keyword Magic      | Accepted              | 2026-12-07 |

Không xóa ADR cũ. Khi thay đổi quyết định, tạo ADR mới và đánh dấu ADR bị thay thế.
