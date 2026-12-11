# Japanese Labor-Law Rules Reference (`docs/LAW_RULES.md`)

> **Disclaimer**: This document describes software configuration defaults for demonstration. It is not legal or tax advice. All constants live in `law_config` with `effectiveFrom` dates and source URLs. Verified as of **2026-12-10**.

| Rule | Legal Basis | Default Value | Implementation |
|---|---|---|---|
| Statutory Working Hours | Labor Standards Act Art. 32 | `480 min/day` (8h), `2400 min/week` (40h) | `domain/labor/calculator.ts` |
| Mandatory Break | Art. 34 | `> 360m` → `45m`; `> 480m` → `60m` | `domain/labor/calculator.ts` & `validator.ts` |
| Overtime Premium | Art. 37 | `+0.25` (`+0.50` beyond `3600m`/month) | `domain/labor/calculator.ts` |
| Late-Night Premium | Art. 37 | `22:00–05:00` `+0.25` (stacks with OT → `+0.50`, with 60h+ → `+0.75`) | Interval intersection in `calculator.ts` |
| Statutory Holiday | Art. 35, 37 | `+0.35` (does not stack with OT; stacks with night → `+0.60`) | `calculator.ts` Step 7 |
| 36 Agreement | Art. 36 | `45h/mo`, `360h/yr` (Special: `720h/yr`, `<100h/mo`, `80h` avg, `6x/yr`) | `validator.ts` & `ComplianceAndLeaveService.ts` |
| Minors (`< 18`) | Art. 60, 61 | No `22:00–05:00` work; no `>8h/day` or `>40h/week` | `validator.ts` (`MINOR_NIGHT_WORK`, `MINOR_OVER_LIMIT`) |
| Student Visa Cap | Immigration Act | `28h/week` (`1680m`) | `validator.ts` (`STUDENT_VISA_WEEKLY_LIMIT`) |
| Paid Annual Leave | Art. 39 | 10d at 6m (80%+ attendance), proportional for 1–4d/wk, FIFO, 2y expiry, 5d obligation | `domain/leave/leaveEngine.ts` |
| Regional Minimum Wage | Minimum Wage Act (Oct 2026 MHLW) | Tokyo `¥1,280`, Osaka `¥1,231`, Fukuoka `¥1,114` | `defaultConfig.ts` (`effectiveFrom: 2026-10-01`) |
| Income Walls (年収の壁) | NTA / MHLW 2025–2026 Reforms | Config list: `103万`, `106万` (Oct 2026 phase-out), `123万`, `130万`, `178万` (2026 tax floor) | `domain/income-wall/incomeWall.ts` |
