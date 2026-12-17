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
  - Shared tablet terminal with staff portrait cards, 4-digit PIN pad (unique demo PIN per employee, shown on the kiosk for the selected staff member), bilingual EN/JA greetings, and live **+ Register Cafe / Store** support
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

## Deployment (Vercel + Railway)

### Backend on Railway
1. Create a Railway project, choose **Deploy from GitHub repo**, and select this repository with the root directory set to `/` (`railway.json` provides the build, start, and health-check commands).
2. Under **Settings → Networking**, generate a public domain (for example `https://kintai-flow-api-production.up.railway.app`).
3. Add these service variables:
   - `NODE_ENV=production`
   - `DEMO_ENABLED=true`
   - `TZ=UTC`
   - `CORS_ORIGINS=https://kintaiflow.vercel.app`
   - `APP_BASE_URL=https://kintaiflow.vercel.app`
   - `API_BASE_URL=https://<your-railway-domain>`
   - `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` (random 64-character hex strings; defaults are rejected in production)
   - Optional: `CYPRESS_INSTALL_BINARY=0` to skip the Cypress browser download during `npm ci`
4. Verify `GET https://<your-railway-domain>/ping` returns `pong`.

### Frontend on Vercel
- Root directory: `frontend`; `frontend/vercel.json` handles SPA deep-link rewrites.
- Set `VITE_API_URL=https://<your-railway-domain>/api/v1` in Vercel project variables (Production) and redeploy, **or** add a Vercel rewrite from `/api/v1/:path*` to `https://<your-railway-domain>/api/v1/:path*` in `frontend/vercel.json` to proxy same-origin (no `VITE_API_URL` needed).
- The backend stores data in memory for the demo (`DEMO_ENABLED=true`), so state resets and re-seeds on every restart or redeploy. Refresh cookies use `SameSite=None; Secure` in production for cross-site frontend/backend domains.

---

## Demo Credentials

| Role | Name | Cafe / Store | Email | Password | Employee No. | Kiosk PIN |
|---|---|---|---|---|---|---|
| Organization Owner | Tanaka Ichiro | All stores | `owner@demo.kintai.example` | `Owner@Sakura2026` | `EMP-001` | `1001` |
| Store Manager | Sato Kentaro | Cafe Sakura Shibuya | `manager@demo.kintai.example` | `Shibuya@Sakura2026` | `EMP-002` | `1002` |
| Store Manager | Inoue Kenta | Cafe Sakura Shinjuku | `shinjuku.manager@demo.kintai.example` | `Shinjuku@Sakura2026` | `EMP-011` | `1011` |
| Store Manager | Kimura Shota | Cafe Sakura Daikanyama | `daikanyama.manager@demo.kintai.example` | `Daikanyama@Sakura2026` | `EMP-012` | `1012` |
| Staff | Sato Kenji | Cafe Sakura Shibuya | `staff@demo.kintai.example` | `Kenji@Sakura2026` | `EMP-003` | `1003` |
| Staff | Takahashi Mei | Cafe Sakura Shibuya | `mei@demo.kintai.example` | `Mei@Sakura2026` | `EMP-004` | `1004` |
| Staff | Suzuki Haruki | Cafe Sakura Shibuya | `haruki@demo.kintai.example` | `Haruki@Sakura2026` | `EMP-005` | `1005` |
| Staff | Tanaka Yui | Cafe Sakura Shibuya | `yui@demo.kintai.example` | `Yui@Sakura2026` | `EMP-013` | `1013` |
| Staff | Hayashi Aoi | Cafe Sakura Shinjuku | `aoi@demo.kintai.example` | `Aoi@Sakura2026` | `EMP-006` | `1006` |
| Staff | Watanabe Yuna | Cafe Sakura Shinjuku | `yuna@demo.kintai.example` | `Yuna@Sakura2026` | `EMP-007` | `1007` |
| Staff | Nakajima Haru | Cafe Sakura Shinjuku | `haru@demo.kintai.example` | `Haru@Sakura2026` | `EMP-014` | `1014` |
| Staff | Matsuda Riku | Cafe Sakura Shinjuku | `riku@demo.kintai.example` | `Riku@Sakura2026` | `EMP-016` | `1016` |
| Staff | Nakamura Sora | Cafe Sakura Daikanyama | `sora@demo.kintai.example` | `Sora@Sakura2026` | `EMP-008` | `1008` |
| Staff | Kobayashi Mio | Cafe Sakura Daikanyama | `mio@demo.kintai.example` | `Mio@Sakura2026` | `EMP-009` | `1009` |
| Staff | Ito Ren | Cafe Sakura Daikanyama | `ren@demo.kintai.example` | `Ren@Sakura2026` | `EMP-010` | `1010` |
| Staff | Fujita Nana | Cafe Sakura Daikanyama | `nana@demo.kintai.example` | `Nana@Sakura2026` | `EMP-015` | `1015` |
| Organization Owner | Yamamoto Daisuke | Konbini Hikari (Osaka) | `manager@konbini.example` | `Konbini@Sakura2026` | `KH-001` | `2001` |
| Store Manager | Izakaya Tsukimi | Izakaya Tsukimi | `manager@izakaya.example` | `Izakaya@Sakura2026` | `IZ-001` | `3001` |

- **Store Kiosk Demo PIN**: every employee has a unique PIN, shown on the kiosk as `Demo PIN: ####` for the selected staff member (e.g., `EMP-005` at `/kiosk/sakura-shibuya` uses `1005`). Clocking in from the kiosk signs that employee in and opens their dashboard.
- **Store Manager scope**: `manager@demo.kintai.example` only sees Cafe Sakura Shibuya; `shinjuku.manager@...` only Shinjuku; `daikanyama.manager@...` only Daikanyama. The owner sees all three cafes, managers, and staff.
- Every demo cafe has 4 staff members (plus its store manager), and new cafes registered from the kiosk auto-create 4 staff with sequential `EMP-NNN` numbers, passwords `Kintai-EMP-NNN@2026`, and PINs derived from the employee number (`EMP-017` → `1017`).

### Real Google Sign-In Setup

Google sign-in uses the OAuth 2.0 Authorization Code flow with server-side ID token verification. It is disabled until credentials are configured.

1. In Google Cloud Console, create an OAuth 2.0 Client ID (Web application).
2. Add the authorized redirect URI: `http://localhost:4000/api/v1/auth/google/callback` (or your `GOOGLE_REDIRECT_URI`).
3. Set the backend environment variables before starting the API:
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_REDIRECT_URI` (optional, defaults to `${API_BASE_URL}/api/v1/auth/google/callback`)
4. Endpoints: `GET /api/v1/auth/google/config`, `GET /api/v1/auth/google/start`, `GET /api/v1/auth/google/callback`, and `POST /api/v1/auth/google` (accepts a Google ID token `credential`, verified against Google's `tokeninfo` endpoint).

Existing users are linked by verified Google email; new Google users get a new workspace provisioned automatically.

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
