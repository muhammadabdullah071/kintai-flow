# Implementation Decisions Log (`docs/DECISIONS.md`)

This document records ambiguous specification points and engineering choices made during implementation.

1. **Password Hashing (`bcryptjs` vs `argon2`)**: Selected `bcryptjs` (cost 12) for pure-JS cross-platform reliability across Windows, Alpine Docker, and CI runners without native `node-gyp` build dependencies, matching the spec ("bcrypt (or argon2)").
2. **2026 Verified Legal Constants (`law_config`)**:
   - Prefectural Minimum Wages (effective October 2026, MHLW): Tokyo `¥1,280`, Osaka `¥1,231`, Fukuoka `¥1,114`, marked with `effectiveFrom: "2026-10-01"` and `sourceUrl: "https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/roudoukijun/minimumichiran/"`.
   - Income Wall Thresholds: Seeded traditional & 2026 reformed thresholds (`103万 / 178万` tax reform note, `106万` Oct 2026 abolition note, `123万` dependent threshold, `130万` social insurance dependent line) with `"as of"` dates and official MHLW/NTA source URLs so users and managers can toggle or inspect the exact active rule.
3. **Health Endpoints Placement**: Both root `/ping` (`text/plain` -> `pong`), `/health` (`application/json`) AND `/api/v1/ping`, `/api/v1/health` are mounted so course Week 3 checks, platform health probes, and frontend `/api/v1` base URL warming all succeed seamlessly.
4. **TypeScript Import Boundaries**: Enforced via ESLint `no-restricted-imports` + `eslint-plugin-boundaries` in `eslint.config.mjs` to guarantee `domain/` imports zero external frameworks, `application/` imports only `domain/`, and raw TypeORM `Repository` is restricted to `infra/persistence/`.
5. **Local Database Testing Fallback**: Integration tests target real PostgreSQL via `DATABASE_URL` (CI Postgres service & Docker Compose), while domain and application unit tests run with pure in-memory repositories and fixed `Clock` ports (`TZ=UTC` and `TZ=Asia/Tokyo`).
