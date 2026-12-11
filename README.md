# Kintai Flow (勤怠フロー)

**Bilingual (EN / 日本語) Multi-Tenant B2B SaaS Shift, Attendance & Labor-Law Compliance Platform for Japanese Part-Time Employers**

Kintai Flow helps Japanese cafes, convenience stores (*konbini*), and *izakayas* schedule shifts, prevent Labor Standards Act violations before publishing, track idempotent mobile & tablet kiosk punches, and export Shift-JIS (`CP932`) payroll with a tamper-evident SHA-256 audit trail.

---

## Key Features

- **Bilingual EN / 日本語 UI**: Instant `[ EN | 日本語 ]` switching across the landing page, auth flows, store kiosk, and role-specific dashboards (including Romaji vs. Kanji user names).
- **Role-Specific Dashboards**:
  - **Organization Owner (`OWNER`)**: Multi-store overview, monthly labor budgets, compliance readiness, and audit chain controls.
  - **Store Manager (`MANAGER`)**: Live `On Duty Now` staff counter, labor cost vs. budget, approval inbox, and weekly cost chart.
  - **Staff Member (`STAFF`)**: Scheduled shifts, animated **Income Wall (`年収の壁`)** projection gauge, Paid Annual Leave (`有給休暇`) balance, and one-tap clock-in.
- **Japanese Labor Standards Act Engine (`backend/src/domain/labor`)**:
  - Mandatory break enforcement (`>6h → 45m`, `>8h → 60m`, Art. 34)
  - Late-night (`22:00–05:00`, `+0.25x`), overtime (`+0.25x` / `60h+` `+0.50x`), and statutory holiday (`+0.35x`, Art. 37)
  - `36協定` monthly overtime monitor, under-18 night guard, and international student `28h/week` cap
  - FIFO Paid Leave accrual & `年収の壁` (`¥1.03M / ¥1.06M / ¥1.30M / ¥1.78M`) projections
- **One-Tap Mobile Clock & Multi-Cafe Store Kiosk (`/kiosk/:storeCode`)**:
  - UUID v4 `Idempotency-Key` + IndexedDB offline queue replay on `/app/clock`
  - Shared tablet terminal with staff portrait cards, 4-digit PIN pad (demo PIN `1234`), bilingual EN/JA greetings, and live **+ Register Cafe / Store** support
- **Japanese Payroll & Tamper-Evident Audit**:
  - `Shift-JIS (CP932)` and UTF-8 BOM CSV exports, plus `Noto Sans JP` PDF wage statements (`令和` era support)
  - Append-only `audit_logs` with `SHA-256` hash-chain verification (`/api/v1/audit-logs/verify`)
  - Multi-tenant isolation via `TenantScopedRepository` + PostgreSQL RLS & GiST exclusion constraints

---

## Quickstart

### Local Development (No Docker Required)
```bash
npm install
npm run dev
```
- **Web App**: `http://localhost:5173`
- **Store Kiosk**: `http://localhost:5173/kiosk/sakura-shibuya`
- **API & OpenAPI Docs**: `http://localhost:4000/docs` (`GET /ping` → `pong`, `GET /health`)

### Docker Compose (PostgreSQL 15 + API + Web + MailHog)
```bash
npm install
docker compose up -d --build
npm run seed --workspace=backend
```

---

## Demo Credentials

| Role | Email | Password |
|---|---|---|
| Organization Owner | `owner@demo.kintai.example` | `DemoPass2026!` |
| Store Manager | `manager@demo.kintai.example` | `DemoPass2026!` |
| Staff Member | `staff@demo.kintai.example` | `DemoPass2026!` |

- **Store Kiosk Demo PIN**: `1234` (e.g., `EMP-003` at `/kiosk/sakura-shibuya`)
- **Continue with Google**: Available on `/login` and `/register` (`POST /api/v1/auth/google`)

---

## Architecture

```mermaid
flowchart LR
  Web[React 19 + Vite + Redux Toolkit + TanStack Table + Framer Motion] -->|REST + SSE| API[Express + Zod]
  API --> App[Application Services]
  App --> Domain[Pure TypeScript Labor-Law Engine]
  App --> Infra[TypeORM / PostgreSQL 15 / InMemory / Shift-JIS / PDFKit]
```

- `backend/src/domain/` — Pure TypeScript labor-law rules, payroll math, leave FIFO, and audit hash verification (no Express or TypeORM imports).
- `backend/src/application/` — Use-case services (`AuthService`, `ShiftService`, `AttendanceService`, `RequestService`, `PayrollService`, `ComplianceAndLeaveService`).
- `backend/src/infra/` — Persistence (`InMemoryRepositories` & TypeORM PostgreSQL migrations/RLS), CSV/PDF exporters, and SSE notifications.
- `frontend/src/` — React 19, TypeScript strict, Tailwind CSS, Redux Toolkit, Framer Motion, Recharts, and `react-i18next` (`en.json` & `ja.json`).

---

## Quality Checks

```bash
npm run lint
npm run typecheck
npm run test --workspace=backend
npm run test --workspace=frontend
npm run build --workspace=frontend
```

---

## Legal & Demo Notice
- Legal constants in `law_config` are software configuration defaults for demonstration, not legal or tax advice.
- Gross pay estimation only; income tax, resident tax, and social insurance withholdings are excluded.
