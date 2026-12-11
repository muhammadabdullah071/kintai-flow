# Architecture Decision Records (ADRs)

| ADR | Decision | Key Trade-offs |
|---|---|---|
| **ADR-001** | Clean Architecture with ports & adapters | Testability vs boilerplate; pure `domain/` tests run with zero DB or Express |
| **ADR-002** | Multi-tenancy by `tenant_id` + `TenantScopedRepository` + RLS | Shared schema with `AsyncLocalStorage` scoping + PostgreSQL RLS defense-in-depth |
| **ADR-003** | Idempotency keys + partial unique index for clock actions | Flaky mobile Wi-Fi; exactly-once attendance creation (`422` on payload mismatch) |
| **ADR-004** | Hash-chained append-only `audit_logs` | `SHA256(prev_hash || canonical_json)` + `BEFORE UPDATE OR DELETE` trigger + `/audit-logs/verify` |
| **ADR-005** | UTC `timestamptz` storage, JST display, business date by start | Overnight shifts (`18:00–02:00`) belong to start business date |
| **ADR-006** | Integer minutes & rational yen (`BigInt`) with single rounding point | Eliminates IEEE-754 floating-point drift on payroll lines |
| **ADR-007** | PostgreSQL `EXCLUDE USING gist` for double-booking | Database-level concurrency guard backing domain validator |
| **ADR-008** | Config-driven `law_config` with `effective_from` dates | Supports annual MHLW minimum wage & NTA income-wall reforms without code deploys |
| **ADR-009** | Server-Sent Events (SSE) over WebSockets | Simpler, HTTP/2 proxy-friendly, `Last-Event-ID` replay |
| **ADR-010** | React Three Fiber 3D limited to lazy-loaded landing hero | Performance (`<350KB` chunk, `<2.5s` LCP) + `prefers-reduced-motion` static fallback |
