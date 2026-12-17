import crypto from 'crypto';
import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { AttendanceService } from '../application/attendance/AttendanceService';
import { AuthService } from '../application/auth/AuthService';
import { ComplianceAndLeaveService } from '../application/compliance/ComplianceAndLeaveService';
import { OrgService } from '../application/org/OrgService';
import { PayrollService } from '../application/payroll/PayrollService';
import { RequestService } from '../application/requests/RequestService';
import { ShiftService } from '../application/shifts/ShiftService';
import {
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  UnauthenticatedError,
} from '../domain/errors/DomainError';
import { toZoneParts } from '../domain/labor/calculator';
import { nextEmployeeNo, pinForEmployeeNo } from '../domain/security/pin';
import { Clock, Hasher, IdGenerator, Mailer } from '../domain/ports';
import { AppEnv } from '../infra/config/env';
import { isJapaneseNationalHoliday } from '../infra/holidays/japaneseHolidayAdapter';
import { authMiddleware, requireRole } from '../infra/http/middlewares/authMiddleware';
import { createRateLimiter } from '../infra/http/middlewares/rateLimitMiddleware';
import {
  generateAttendanceSheetPdf,
  generateShiftTablePdf,
  generateWageStatementPdf,
} from '../infra/pdf/japanesePdfGenerator';
import { InMemoryRepositories } from '../infra/persistence/in-memory/InMemoryRepositories';
import { requestContextStore } from '../infra/persistence/RequestContextStore';
import { seedDemoData } from '../infra/persistence/typeorm/seed';
import {
  generateOpaqueToken,
  hashPasswordBcrypt,
  sha256Hex,
  signAccessToken,
  verifyPasswordBcrypt,
} from '../infra/security/jwt';
import {
  buildGoogleAuthorizeUrl,
  exchangeGoogleCode,
  generateOAuthState,
  getGoogleOAuthConfig,
  safeStateEquals,
  verifyGoogleIdToken,
} from '../infra/security/googleOAuth';
import { NotificationHub } from '../infra/sse/notificationHub';

export interface PlatformContainer {
  router: Router;
  repos: InMemoryRepositories;
  hub: NotificationHub;
  authService: AuthService;
  orgService: OrgService;
  shiftService: ShiftService;
  requestService: RequestService;
  attendanceService: AttendanceService;
  payrollService: PayrollService;
  complianceService: ComplianceAndLeaveService;
}

const wrap =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };

async function listAllUsersFor(repos: InMemoryRepositories, tenantId: string, storeIds?: string[]) {
  const all: Awaited<ReturnType<InMemoryRepositories['listUsers']>>['data'] = [];
  for (let page = 1; ; page++) {
    const res = await repos.listUsers(tenantId, { page, pageSize: 100, storeIds });
    all.push(...res.data);
    if (res.data.length < 100 || all.length >= res.meta.total) break;
  }
  return all;
}

function formatZoneHm(iso: string, timeZone: string): string {
  const m = toZoneParts(iso, timeZone).minuteOfDay;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function createApiPlatform(env: AppEnv, existingRepos?: InMemoryRepositories): PlatformContainer {
  const repos = existingRepos ?? new InMemoryRepositories();
  const hub = new NotificationHub();

  const clock: Clock = {
    now: () => new Date(),
    nowIso: () => new Date().toISOString(),
  };
  const ids: IdGenerator = { uuid: () => crypto.randomUUID() };
  const hasher: Hasher = {
    hashPassword: hashPasswordBcrypt,
    verifyPassword: verifyPasswordBcrypt,
    sha256: sha256Hex,
  };
  const mailer: Mailer = {
    send: async () => {
      // Dev MailHog / no-op transport
    },
  };
  const calendar = {
    isNationalHoliday: (d: string) => isJapaneseNationalHoliday(d).isHoliday,
    isLegalHoliday: async (tenantId: string, d: string) => {
      const t = await repos.findTenantById(tenantId);
      const [y, m, day] = d.split('-').map(Number);
      const wd = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
      return wd === (t?.legalHolidayWeekday ?? 0);
    },
  };

  const notifier = {
    notify: async (p: {
      tenantId: string;
      userId: string;
      type: string;
      params: Record<string, unknown>;
      entityType?: string;
      entityId?: string;
    }) => {
      const created = await repos.createNotification({
        id: ids.uuid(),
        tenantId: p.tenantId,
        userId: p.userId,
        type: p.type,
        params: p.params,
        entityType: p.entityType ?? null,
        entityId: p.entityId ?? null,
        readAt: null,
        createdAt: clock.nowIso(),
      });
      hub.publish({
        ...created,
        entityType: created.entityType ?? undefined,
        entityId: created.entityId ?? undefined,
      });
    },
  };

  const authService = new AuthService(
    repos,
    repos,
    clock,
    ids,
    hasher,
    {
      signAccess: (p) => signAccessToken(p, env.JWT_ACCESS_SECRET, env.ACCESS_TTL),
      generateOpaque: generateOpaqueToken,
    },
    mailer,
  );
  const orgService = new OrgService(repos, repos, clock, ids, hasher, repos);
  const shiftService = new ShiftService(repos, repos, clock, ids, hasher, repos, calendar, notifier);
  const requestService = new RequestService(repos, repos, clock, ids, hasher, shiftService, notifier);
  const attendanceService = new AttendanceService(repos, repos, clock, ids, hasher, repos, calendar);
  const payrollService = new PayrollService(repos, repos, clock, ids, hasher, repos, calendar);
  const complianceService = new ComplianceAndLeaveService(repos, repos, clock, ids, hasher, repos);

  const router = Router();
  const requireAuth = authMiddleware(env.JWT_ACCESS_SECRET);
  const authLimit = createRateLimiter({
    maxRequests: 30,
    windowMs: 60000,
    enabled: env.NODE_ENV !== 'test',
  });
  const googleConfig = getGoogleOAuthConfig(env);
  const googleDemoMode =
    googleConfig === null && env.DEMO_ENABLED && env.NODE_ENV === 'development';
  const apiBase = env.API_BASE_URL.replace(/\/+$/, '');
  const appBase = env.APP_BASE_URL.replace(/\/+$/, '');
  const oauthStateCookie = 'kf_oauth_state';
  const oauthStatePath = '/api/v1/auth/google';
  const refreshCookieOptions = {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: env.NODE_ENV === 'production',
    maxAge: 7 * 86400000,
  };

  // AUTH
  router.post(
    '/auth/register',
    authLimit,
    wrap(async (req, res) => {
      const schema = z.object({
        companyNameJa: z.string().min(1),
        companyNameKana: z.string().min(1),
        companyNameEn: z.string().min(1),
        storeNameJa: z.string().min(1),
        storeNameEn: z.string().min(1),
        prefecture: z.string().min(1),
        email: z.string().email(),
        password: z.string().min(8),
        ownerName: z.string().min(1).max(80).optional(),
        ownerNameRomaji: z.string().min(1).max(80).optional(),
      });
      const body = schema.parse(req.body);
      const out = await authService.registerTenant(body);
      res.cookie('kf_refresh', out.refreshToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.NODE_ENV === 'production',
        maxAge: 7 * 86400000,
      });
      res.status(201).json({ accessToken: out.accessToken, user: out.user });
    }),
  );

  router.post(
    '/auth/login',
    authLimit,
    wrap(async (req, res) => {
      const body = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
      const out = await authService.login(body.email, body.password, req.ip, req.headers['user-agent']);
      res.cookie('kf_refresh', out.refreshToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.NODE_ENV === 'production',
        maxAge: 7 * 86400000,
      });
      res.status(200).json({ accessToken: out.accessToken, user: out.user });
    }),
  );

  router.post(
    '/auth/demo',
    wrap(async (req, res) => {
      const body = z.object({ role: z.enum(['OWNER', 'MANAGER', 'STAFF']) }).parse(req.body);
      if (!demoOnly(res)) return;
      const out = await authService.demoLogin(body.role);
      res.cookie('kf_refresh', out.refreshToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.NODE_ENV === 'production',
        maxAge: 7 * 86400000,
      });
      res.status(200).json({ accessToken: out.accessToken, user: out.user });
    }),
  );

  router.get('/auth/google/config', (_req, res) => {
    res.json({
      data: {
        enabled: googleConfig !== null || googleDemoMode,
        mode: googleConfig !== null ? 'oauth' : googleDemoMode ? 'demo' : 'disabled',
      },
    });
  });

  router.get('/auth/google/start', (_req, res) => {
    if (!googleConfig && !googleDemoMode) {
      res.redirect(`${appBase}/login?google_error=not_configured`);
      return;
    }
    const state = generateOAuthState();
    res.cookie(oauthStateCookie, state, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      path: oauthStatePath,
      maxAge: 10 * 60 * 1000,
    });
    res.setHeader('Cache-Control', 'no-store');
    if (googleConfig) {
      res.redirect(buildGoogleAuthorizeUrl(googleConfig, state));
      return;
    }
    const callbackUrl = `${apiBase}/api/v1/auth/google/callback?code=${encodeURIComponent(
      'demo-local-google',
    )}&state=${encodeURIComponent(state)}`;
    res.redirect(callbackUrl);
  });

  router.get(
    '/auth/google/callback',
    wrap(async (req, res) => {
      res.clearCookie(oauthStateCookie, { path: oauthStatePath });
      if (!googleConfig && !googleDemoMode) {
        res.redirect(`${appBase}/login?google_error=not_configured`);
        return;
      }
      const errorParam = typeof req.query.error === 'string' ? req.query.error : '';
      const code = typeof req.query.code === 'string' ? req.query.code : '';
      const state = typeof req.query.state === 'string' ? req.query.state : '';
      const expectedState = (req.cookies?.[oauthStateCookie] as string) || '';
      if (errorParam || !code || !state || !expectedState || !safeStateEquals(expectedState, state)) {
        res.redirect(`${appBase}/login?google_error=failed`);
        return;
      }
      try {
        if (googleConfig) {
          const tokens = await exchangeGoogleCode(googleConfig, code);
          const identity = await verifyGoogleIdToken(tokens.id_token as string, googleConfig.clientId);
          const out = await authService.googleLogin(
            identity.email,
            identity.name,
            req.ip,
            req.headers['user-agent'],
          );
          res.cookie('kf_refresh', out.refreshToken, refreshCookieOptions);
          res.setHeader('Cache-Control', 'no-store');
          res.redirect(`${appBase}/auth/google/callback`);
          return;
        }
        const demoTenant = await repos.findDemoTenant();
        let demoEmail = 'google.demo@demo.kintai.example';
        let demoName = 'Google Demo Owner';
        if (demoTenant) {
          const owners = await repos.listUsers(demoTenant.id, {
            page: 1,
            pageSize: 20,
            role: 'OWNER',
            status: 'ACTIVE',
          });
          if (owners.data[0]) {
            demoEmail = owners.data[0].email;
            demoName = owners.data[0].romaji || `${owners.data[0].nameSei} ${owners.data[0].nameMei}`;
          }
        }
        const out = await authService.googleLogin(
          demoEmail,
          demoName,
          req.ip,
          req.headers['user-agent'],
        );
        res.cookie('kf_refresh', out.refreshToken, refreshCookieOptions);
        res.setHeader('Cache-Control', 'no-store');
        res.redirect(`${appBase}/auth/google/callback`);
      } catch {
        res.redirect(`${appBase}/login?google_error=failed`);
      }
    }),
  );

  router.post(
    '/auth/google',
    authLimit,
    wrap(async (req, res) => {
      if (!googleConfig) {
        throw new ServiceUnavailableError('errors.googleNotConfigured', 'Google sign-in is not configured');
      }
      const body = z.object({ credential: z.string().min(10) }).parse(req.body);
      let identity;
      try {
        identity = await verifyGoogleIdToken(body.credential, googleConfig.clientId);
      } catch {
        throw new UnauthenticatedError('errors.googleAuthFailed', 'Google sign-in could not be verified');
      }
      const out = await authService.googleLogin(identity.email, identity.name, req.ip, req.headers['user-agent']);
      res.cookie('kf_refresh', out.refreshToken, refreshCookieOptions);
      res.status(200).json({ accessToken: out.accessToken, user: out.user });
    }),
  );

  router.post(
    '/auth/refresh',
    wrap(async (req, res) => {
      const token = (req.cookies?.kf_refresh as string) || (req.body?.refreshToken as string) || '';
      const out = await authService.refresh(token, req.ip, req.headers['user-agent']);
      res.cookie('kf_refresh', out.refreshToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.NODE_ENV === 'production',
        maxAge: 7 * 86400000,
      });
      res.status(200).json({ accessToken: out.accessToken, user: out.user });
    }),
  );

  router.post(
    '/auth/logout',
    wrap(async (req, res) => {
      const token = (req.cookies?.kf_refresh as string) || '';
      if (token) await authService.logout(token);
      res.clearCookie('kf_refresh');
      res.status(200).json({ ok: true });
    }),
  );

  // Demo-only endpoints (reset / public store creation) are unavailable when demo mode is disabled
  const demoOnly = (res: Response): boolean => {
    if (env.DEMO_ENABLED) return true;
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        messageKey: 'errors.notFound',
        message: 'Resource not found',
        requestId: 'req_not_found',
      },
    });
    return false;
  };

  router.post(
    '/demo/reset',
    wrap(async (_req, res) => {
      if (!demoOnly(res)) return;
      const seeded = await seedDemoData(repos, hasher);
      res.status(200).json({ ok: true, ...seeded });
    }),
  );

  // Kiosk public endpoint (storeCode + employeeNo + PIN)
  router.post(
    '/attendance/kiosk',
    wrap(async (req, res) => {
      const body = z
        .object({
          storeCode: z.string().min(1),
          employeeNo: z.string().min(1),
          pin: z.string().min(4),
          action: z.enum(['CLOCK_IN', 'BREAK_START', 'BREAK_END', 'CLOCK_OUT']),
          locale: z.enum(['en', 'ja']).optional(),
        })
        .parse(req.body);
      const key = (req.headers['idempotency-key'] as string) || ids.uuid();
      const out = await attendanceService.kioskClock(
        body.storeCode,
        body.employeeNo,
        body.pin,
        body.action,
        key,
        body.locale ?? 'en',
      );
      if (body.action === 'CLOCK_IN') {
        const store = await repos.findStoreByCode(body.storeCode);
        const user = store ? await repos.findUserById(store.tenantId, out.employeeId) : null;
        if (user) {
          const session = await authService.issueSession(user, req.ip, req.headers['user-agent']);
          res.cookie('kf_refresh', session.refreshToken, {
            httpOnly: true,
            sameSite: 'lax',
            secure: env.NODE_ENV === 'production',
            maxAge: 7 * 86400000,
          });
          res.status(200).json({ ...out, accessToken: session.accessToken, user: session.user });
          return;
        }
      }
      res.status(200).json(out);
    }),
  );

  // Public live highlights computed from the demo workspace (no auth)
  router.get(
    '/public/demo-highlights',
    wrap(async (_req, res) => {
      const demoTenant = await repos.findDemoTenant();
      if (!demoTenant) {
        res.json({ data: null });
        return;
      }
      const owners = await repos.listUsers(demoTenant.id, { page: 1, pageSize: 1, role: 'OWNER', status: 'ACTIVE' });
      const owner = owners.data[0];
      if (!owner) {
        res.json({ data: null });
        return;
      }
      const ctx = {
        tenantId: demoTenant.id,
        userId: owner.id,
        role: 'OWNER' as const,
        storeIds: [] as string[],
        requestId: 'public-demo-highlights',
      };
      const summary = await complianceService.getComplianceSummary(ctx);
      const topOt = [...summary.ot36].sort((a, b) => b.percent - a.percent)[0] ?? null;
      const staff = await listAllUsersFor(repos, demoTenant.id);
      const wallCandidates = staff.filter(
        (u) => u.role === 'STAFF' && u.status === 'ACTIVE' && u.incomeWallTargetYen !== null,
      );
      let wallUser: (typeof wallCandidates)[number] | null = null;
      let wall: Awaited<ReturnType<typeof complianceService.getIncomeWall>> | null = null;
      for (const candidate of wallCandidates) {
        const projected = await complianceService.getIncomeWall(ctx, candidate.id);
        if (!wall || projected.percentUsed > wall.percentUsed) {
          wall = projected;
          wallUser = candidate;
        }
      }
      res.json({
        data: {
          score: summary.score,
          ot36: topOt
            ? {
                employeeNo: topOt.employeeNo,
                name: topOt.name,
                romaji: topOt.romaji,
                otMinutes: topOt.otMinutes,
                limitMinutes: topOt.limitMinutes,
                percent: topOt.percent,
              }
            : null,
          incomeWall:
            wall && wallUser
              ? {
                  employeeNo: wallUser.employeeNo,
                  name: `${wallUser.nameSei} ${wallUser.nameMei}`,
                  romaji: wallUser.romaji,
                  projectedAnnualYen: wall.projectedAnnualYen,
                  activeTargetYen: wall.activeTargetYen,
                  percentUsed: wall.percentUsed,
                  remainingYen: wall.remainingYen,
                  safeWeeklyHours: wall.safeWeeklyHours,
                }
              : null,
        },
      });
    }),
  );

  // Public Kiosk Store Directory & Quick Cafe/Store Registration (Demo-safe)
  router.get(
    '/kiosk/stores',
    wrap(async (_req, res) => {
      const demoTenant = await repos.findDemoTenant();
      if (!demoTenant) {
        res.json({ data: [] });
        return;
      }
      const stores = await repos.listStores(demoTenant.id);
      res.json({ data: stores });
    }),
  );

  router.get(
    '/kiosk/stores/:code/staff',
    wrap(async (req, res) => {
      const code = Array.isArray(req.params.code) ? req.params.code[0] : req.params.code;
      const store = await repos.findStoreByCode(code);
      if (!store) {
        throw new NotFoundError('errors.storeNotFound', 'Store not found');
      }
      const includeManagers = req.query.includeManagers === '1' || req.query.includeManagers === 'true';
      const users = await repos.listUsers(store.tenantId, {
        page: 1,
        pageSize: 100,
        storeIds: [store.id],
        status: 'ACTIVE',
      });
      const rows = users.data.filter((u) =>
        includeManagers ? u.role === 'STAFF' || u.role === 'MANAGER' : u.role === 'STAFF',
      );
      res.json({
        data: rows.map((u) => ({
          employeeNo: u.employeeNo,
          nameSei: u.nameSei,
          nameMei: u.nameMei,
          kanaSei: u.kanaSei,
          kanaMei: u.kanaMei,
          romaji: u.romaji,
          role: u.role,
          employmentType: u.employmentType,
          ...(env.DEMO_ENABLED ? { demoPin: pinForEmployeeNo(u.employeeNo) } : {}),
        })),
      });
    }),
  );

  router.post(
    '/kiosk/stores',
    wrap(async (req, res) => {
      if (!demoOnly(res)) return;
      const body = z
        .object({
          nameEn: z.string().min(2),
          nameJa: z.string().min(2),
          code: z.string().min(2).regex(/^[a-z0-9-]+$/),
          prefecture: z.string().min(2).default('Tokyo'),
        })
        .parse(req.body);
      const demoTenant = await repos.findDemoTenant();
      if (!demoTenant) {
        throw new NotFoundError('errors.demoUnavailable', 'Demo tenant not found');
      }
      const existing = await repos.findStoreByCode(body.code);
      if (existing) {
        res.status(200).json({ data: existing });
        return;
      }
      const created = await repos.createStore({
        id: ids.uuid(),
        tenantId: demoTenant.id,
        nameJa: body.nameJa,
        nameEn: body.nameEn,
        code: body.code,
        postalCode: '150-0002',
        prefecture: body.prefecture,
        address: body.prefecture === 'Osaka' ? '大阪府大阪市' : body.prefecture === 'Fukuoka' ? '福岡県福岡市' : '東京都渋谷区',
        lat: 35.658034,
        lng: 139.701636,
        geofenceMode: 'OFF',
        geofenceRadiusM: 150,
        businessHours: { open: '08:00', close: '22:00' },
        monthlyLaborBudgetYen: 1500000,
      });
      const existingNos: string[] = [];
      for (let page = 1; ; page += 1) {
        const res = await repos.listUsers(demoTenant.id, { page, pageSize: 100 });
        existingNos.push(...res.data.map((u) => u.employeeNo));
        if (res.data.length === 0 || existingNos.length >= res.meta.total) break;
      }
      const staffTemplates = [
        { sei: '山本', mei: '大輝', kSei: 'やまもと', kMei: 'だいき', romaji: 'Yamamoto Daiki', birth: '2001-02-18', wage: 1250 },
        { sei: '山田', mei: '恵美', kSei: 'やまだ', kMei: 'えみ', romaji: 'Yamada Emi', birth: '1998-07-09', wage: 1300 },
        { sei: '加藤', mei: '海斗', kSei: 'かとう', kMei: 'かいと', romaji: 'Kato Kaito', birth: '2003-05-27', wage: 1200 },
        { sei: '松本', mei: '里奈', kSei: 'まつもと', kMei: 'りな', romaji: 'Matsumoto Rina', birth: '1996-12-03', wage: 1320 },
        { sei: '井上', mei: '拓海', kSei: 'いのうえ', kMei: 'たくみ', romaji: 'Inoue Takumi', birth: '2000-09-14', wage: 1250 },
        { sei: '藤田', mei: '花', kSei: 'ふじた', kMei: 'はな', romaji: 'Fujita Hana', birth: '2002-04-06', wage: 1220 },
      ];
      const hireDate = clock.nowIso().slice(0, 10);
      for (let i = 0; i < 4; i += 1) {
        const empNo = nextEmployeeNo(existingNos);
        existingNos.push(empNo);
        const empNum = Number(empNo.replace(/\D/g, '')) || 0;
        const template = staffTemplates[empNum % staffTemplates.length];
        const staffId = ids.uuid();
        await repos.createUser({
          id: staffId,
          tenantId: demoTenant.id,
          email: `${empNo.toLowerCase()}@demo.kintai.example`,
          passwordHash: await hasher.hashPassword(`Kintai-${empNo}@2026`),
          role: 'STAFF',
          locale: 'ja',
          nameSei: template.sei,
          nameMei: template.mei,
          kanaSei: template.kSei,
          kanaMei: template.kMei,
          romaji: template.romaji,
          birthDate: template.birth,
          phone: `090-0000-${String(empNum).padStart(4, '0')}`,
          postalCode: '150-0002',
          address: '東京都渋谷区',
          employeeNo: empNo,
          employmentType: 'ARUBAITO',
          hireDate,
          status: 'ACTIVE',
          pinHash: await hasher.hashPassword(pinForEmployeeNo(empNo)),
          isStudentVisa: false,
          studentWeeklyLimitMin: null,
          contractedDaysPerWeek: 3,
          incomeWallTargetYen: null,
          failedLogins: 0,
          lockedUntil: null,
          storeIds: [created.id],
        });
        await repos.addWage({
          id: ids.uuid(),
          tenantId: demoTenant.id,
          userId: staffId,
          hourlyYen: template.wage,
          effectiveFrom: hireDate,
          effectiveTo: null,
          kind: 'REGULAR',
          reason: 'Initial wage',
        });
      }
      res.status(201).json({ data: created });
    }),
  );

  // PROFILE
  router.get(
    '/profile',
    requireAuth,
    wrap(async (_req, res) => {
      const ctx = requestContextStore.require();
      res.json({ user: await authService.getProfile(ctx) });
    }),
  );

  router.patch(
    '/profile',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z
        .object({
          locale: z.enum(['en', 'ja']).optional(),
          phone: z.string().optional(),
          pin: z.string().min(4).max(6).optional(),
        })
        .parse(req.body);
      res.json({ user: await authService.updateProfile(ctx, body) });
    }),
  );

  // INVITES
  router.post(
    '/invites',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z
        .object({
          email: z.string().email(),
          role: z.enum(['OWNER', 'MANAGER', 'STAFF']),
          storeId: z.string().uuid(),
          hourlyYen: z.number().int().positive(),
        })
        .parse(req.body);
      res.status(201).json(await authService.createInvite(ctx, body));
    }),
  );

  router.post(
    '/invites/:token/accept',
    wrap(async (req, res) => {
      const body = z
        .object({
          password: z.string().min(8),
          nameSei: z.string().min(1),
          nameMei: z.string().min(1),
          kanaSei: z.string().min(1),
          kanaMei: z.string().min(1),
          romaji: z.string().min(1),
          birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        })
        .parse(req.body);
      const out = await authService.acceptInvite(String(req.params.token), body);
      res.cookie('kf_refresh', out.refreshToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.NODE_ENV === 'production',
        maxAge: 7 * 86400000,
      });
      res.status(200).json({ accessToken: out.accessToken, user: out.user });
    }),
  );

  // STORES
  router.get(
    '/stores',
    requireAuth,
    wrap(async (_req, res) => {
      const ctx = requestContextStore.require();
      const data = await orgService.listStores(ctx);
      res.json({ data, meta: { page: 1, pageSize: data.length || 20, total: data.length } });
    }),
  );

  router.post(
    '/stores',
    requireAuth,
    requireRole('OWNER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z
        .object({
          nameJa: z.string().min(1),
          nameEn: z.string().min(1),
          code: z.string().min(1),
          postalCode: z.string().min(7),
          prefecture: z.string().min(1),
          address: z.string().min(1),
          monthlyLaborBudgetYen: z.number().int().positive().optional(),
        })
        .parse(req.body);
      res.status(201).json({ data: await orgService.createStore(ctx, body) });
    }),
  );

  router.get(
    '/stores/:id',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await orgService.getStore(ctx, String(req.params.id)) });
    }),
  );

  router.patch(
    '/stores/:id',
    requireAuth,
    requireRole('OWNER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z
        .object({
          nameJa: z.string().min(1).optional(),
          nameEn: z.string().min(1).optional(),
          code: z.string().min(2).optional(),
          postalCode: z.string().min(7).optional(),
          prefecture: z.string().min(1).optional(),
          address: z.string().min(1).optional(),
          lat: z.number().min(-90).max(90).nullable().optional(),
          lng: z.number().min(-180).max(180).nullable().optional(),
          geofenceMode: z.enum(['OFF', 'WARN', 'BLOCK']).optional(),
          geofenceRadiusM: z.number().int().min(10).max(5000).optional(),
          businessHours: z.record(z.string(), z.unknown()).optional(),
          monthlyLaborBudgetYen: z.number().int().positive().optional(),
        })
        .strict()
        .parse(req.body ?? {});
      res.json({ data: await orgService.updateStore(ctx, String(req.params.id), body) });
    }),
  );

  // DIRECTORY (minimal coworker list for swap requests; scoped to caller's stores)
  router.get(
    '/directory/users',
    requireAuth,
    wrap(async (_req, res) => {
      const ctx = requestContextStore.require();
      const users = await repos.listUsers(ctx.tenantId, {
        page: 1,
        pageSize: 100,
        storeIds: ctx.role === 'OWNER' ? undefined : ctx.storeIds,
      });
      res.json({
        data: users.data
          .filter((u) => u.status === 'ACTIVE' && u.id !== ctx.userId)
          .map((u) => ({
            id: u.id,
            employeeNo: u.employeeNo,
            nameSei: u.nameSei,
            nameMei: u.nameMei,
            romaji: u.romaji,
            storeIds: u.storeIds,
          })),
      });
    }),
  );

  // USERS / EMPLOYEES
  router.get(
    '/users',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const page = Number(req.query.page || 1);
      const pageSize = Number(req.query.pageSize || 20);
      const result = await orgService.listUsers(ctx, {
        page,
        pageSize,
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        storeId: typeof req.query.storeId === 'string' ? req.query.storeId : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
      });
      res.json(result);
    }),
  );

  router.post(
    '/users',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z
        .object({
          email: z.string().email(),
          password: z.string().min(8),
          role: z.enum(['OWNER', 'MANAGER', 'STAFF']),
          nameSei: z.string().min(1),
          nameMei: z.string().min(1),
          kanaSei: z.string().min(1),
          kanaMei: z.string().min(1),
          romaji: z.string().min(1),
          birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          phone: z.string().min(8),
          postalCode: z.string().min(7),
          address: z.string().min(1),
          employeeNo: z.string().min(1),
          employmentType: z.enum(['ARUBAITO', 'PART', 'FULL_TIME']),
          hireDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          storeIds: z.array(z.string().uuid()).min(1),
          hourlyYen: z.number().int().positive(),
          isStudentVisa: z.boolean().optional(),
          contractedDaysPerWeek: z.number().int().min(1).max(7).optional(),
          incomeWallTargetYen: z.number().int().positive().nullable().optional(),
        })
        .parse(req.body);
      res.status(201).json({ data: await orgService.createEmployee(ctx, body) });
    }),
  );

  router.get(
    '/users/:id',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await orgService.getUser(ctx, String(req.params.id)) });
    }),
  );

  router.post(
    '/users/:id/deactivate',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      await orgService.deactivateEmployee(ctx, String(req.params.id));
      res.json({ ok: true });
    }),
  );

  router.get(
    '/users/:id/wages',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await orgService.listWages(ctx, String(req.params.id)) });
    }),
  );

  router.post(
    '/users/:id/wages',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z
        .object({
          hourlyYen: z.number().int().positive(),
          effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          kind: z.enum(['REGULAR', 'PROBATION']).default('REGULAR'),
          reason: z.string().min(1),
        })
        .parse(req.body);
      res.status(201).json({ data: await orgService.addWage(ctx, String(req.params.id), body) });
    }),
  );

  router.get(
    '/positions',
    requireAuth,
    wrap(async (_req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await orgService.listPositions(ctx) });
    }),
  );

  router.post(
    '/positions',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z.object({ nameJa: z.string().min(1), nameEn: z.string().min(1), color: z.string().min(4) }).parse(req.body);
      res.status(201).json({ data: await orgService.createPosition(ctx, body) });
    }),
  );

  // SHIFTS & SCHEDULES
  router.get(
    '/shifts',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const data = await shiftService.listShifts(ctx, {
        from: typeof req.query.from === 'string' ? req.query.from : undefined,
        to: typeof req.query.to === 'string' ? req.query.to : undefined,
        storeId: typeof req.query.storeId === 'string' ? req.query.storeId : undefined,
        userId: typeof req.query.userId === 'string' ? req.query.userId : undefined,
      });
      res.json({ data, meta: { page: 1, pageSize: data.length || 50, total: data.length } });
    }),
  );

  router.post(
    '/shifts',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z
        .object({
          storeId: z.string().uuid(),
          userId: z.string().uuid().nullable(),
          positionId: z.string().uuid().nullable().default(null),
          startAt: z.string().datetime(),
          endAt: z.string().datetime(),
          plannedBreakMin: z.number().int().min(0).default(0),
          note: z.string().optional(),
        })
        .parse(req.body);
      res.status(201).json({ data: await shiftService.createShift(ctx, body) });
    }),
  );

  router.patch(
    '/shifts/:id',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z
        .object({
          version: z.number().int().positive(),
          userId: z.string().uuid().nullable().optional(),
          positionId: z.string().uuid().nullable().optional(),
          startAt: z.string().datetime().optional(),
          endAt: z.string().datetime().optional(),
          plannedBreakMin: z.number().int().min(0).optional(),
          note: z.string().optional(),
        })
        .parse(req.body);
      const { version, ...patch } = body;
      res.json({ data: await shiftService.updateShift(ctx, String(req.params.id), version, patch) });
    }),
  );

  router.delete(
    '/shifts/:id',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      await shiftService.cancelShift(ctx, String(req.params.id));
      res.json({ ok: true });
    }),
  );

  router.post(
    '/shifts/validate',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z.object({ storeId: z.string().uuid(), from: z.string().datetime(), to: z.string().datetime() }).parse(req.body);
      res.json({ data: await shiftService.validateRange(ctx, body.storeId, body.from, body.to) });
    }),
  );

  router.post(
    '/schedules/publish',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z.object({ storeId: z.string().uuid(), from: z.string().datetime(), to: z.string().datetime() }).parse(req.body);
      res.json({ data: await shiftService.publishSchedule(ctx, body.storeId, body.from, body.to) });
    }),
  );

  router.post(
    '/schedules/copy',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z.object({ storeId: z.string().uuid(), from: z.string().datetime(), to: z.string().datetime() }).parse(req.body);
      res.json({ data: await shiftService.copyWeek(ctx, body.storeId, body.from, body.to) });
    }),
  );

  router.post(
    '/schedules/smart-fill',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z.object({ storeId: z.string().uuid(), from: z.string().datetime(), to: z.string().datetime() }).parse(req.body);
      res.json({ data: await shiftService.smartFillPreview(ctx, body.storeId, body.from, body.to) });
    }),
  );

  router.get(
    '/schedules/coverage',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const storeId = String(req.query.storeId || '');
      const from = String(req.query.from || new Date().toISOString());
      const to = String(req.query.to || new Date(Date.now() + 7 * 86400000).toISOString());
      res.json({ data: await shiftService.getCoverage(ctx, storeId, from, to) });
    }),
  );

  router.get(
    '/my-shifts',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      res.json({
        data: await shiftService.getMyShifts(
          ctx,
          typeof req.query.from === 'string' ? req.query.from : undefined,
          typeof req.query.to === 'string' ? req.query.to : undefined,
        ),
      });
    }),
  );

  router.get(
    '/availability/periods',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      res.json({
        data: await shiftService.listAvailabilityPeriods(
          ctx,
          typeof req.query.storeId === 'string' ? req.query.storeId : undefined,
        ),
      });
    }),
  );

  router.put(
    '/availability/me',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z
        .object({
          periodId: z.string().min(1),
          entries: z.array(
            z.object({
              date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
              kind: z.enum(['AVAILABLE', 'PREFERRED', 'UNAVAILABLE']),
              startTime: z.string(),
              endTime: z.string(),
              note: z.string().optional(),
            }),
          ),
        })
        .parse(req.body);
      res.json({ data: await shiftService.submitAvailability(ctx, body) });
    }),
  );

  // REQUESTS
  router.get(
    '/requests',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      res.json(
        await requestService.listRequests(ctx, {
          page: Number(req.query.page || 1),
          pageSize: Number(req.query.pageSize || 20),
          status: typeof req.query.status === 'string' ? req.query.status : undefined,
          type: typeof req.query.type === 'string' ? req.query.type : undefined,
        }),
      );
    }),
  );

  router.post(
    '/requests',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z
        .object({
          type: z.enum(['SWAP', 'GIVE_AWAY', 'TIME_OFF', 'PAID_LEAVE', 'CORRECTION']),
          targetUserId: z.string().uuid().nullable().optional(),
          shiftId: z.string().uuid().nullable().optional(),
          counterShiftId: z.string().uuid().nullable().optional(),
          dates: z.array(z.string()).optional(),
          reason: z.string().optional(),
        })
        .parse(req.body);
      res.status(201).json({ data: await requestService.createRequest(ctx, body) });
    }),
  );

  router.post(
    '/requests/:id/accept',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await requestService.peerAccept(ctx, String(req.params.id)) });
    }),
  );

  router.post(
    '/requests/:id/approve',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z.object({ comment: z.string().optional() }).parse(req.body ?? {});
      res.json({ data: await requestService.approve(ctx, String(req.params.id), body.comment) });
    }),
  );

  router.post(
    '/requests/:id/reject',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z.object({ comment: z.string().min(1) }).parse(req.body);
      res.json({ data: await requestService.reject(ctx, String(req.params.id), body.comment) });
    }),
  );

  router.post(
    '/requests/:id/cancel',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await requestService.cancel(ctx, String(req.params.id)) });
    }),
  );

  // ATTENDANCE
  router.get(
    '/attendance/state',
    requireAuth,
    wrap(async (_req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await attendanceService.getState(ctx) });
    }),
  );

  router.post(
    '/attendance/clock',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z
        .object({
          action: z.enum(['CLOCK_IN', 'BREAK_START', 'BREAK_END', 'CLOCK_OUT']),
          clientReportedAt: z.string().datetime().optional(),
          shiftId: z.string().uuid().optional(),
          storeId: z.string().uuid().optional(),
          lat: z.number().optional(),
          lng: z.number().optional(),
        })
        .parse(req.body);
      const idempotencyKey = (req.headers['idempotency-key'] as string) || '';
      const out = await attendanceService.clockAction(ctx, { ...body, idempotencyKey });
      if (out.replayed) {
        res.setHeader('Idempotent-Replayed', 'true');
      }
      res.status(200).json({ data: out });
    }),
  );

  router.get(
    '/attendance',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      res.json(
        await attendanceService.listAttendance(ctx, {
          page: Number(req.query.page || 1),
          pageSize: Number(req.query.pageSize || 20),
          from: typeof req.query.from === 'string' ? req.query.from : undefined,
          to: typeof req.query.to === 'string' ? req.query.to : undefined,
          storeId: typeof req.query.storeId === 'string' ? req.query.storeId : undefined,
          userId: typeof req.query.userId === 'string' ? req.query.userId : undefined,
          flag: typeof req.query.flag === 'string' ? req.query.flag : undefined,
        }),
      );
    }),
  );

  router.patch(
    '/attendance/:id',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z
        .object({
          clockInAt: z.string().datetime().optional(),
          clockOutAt: z.string().datetime().optional(),
          reasonCode: z.string().min(1),
          reasonText: z.string().min(1),
        })
        .parse(req.body);
      res.json({ data: await attendanceService.editTimestamps(ctx, String(req.params.id), body) });
    }),
  );

  router.post(
    '/attendance/:id/approve',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await attendanceService.approveAttendance(ctx, String(req.params.id)) });
    }),
  );

  // PAYROLL & DOCUMENTS
  router.get(
    '/payroll/periods',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      res.json({
        data: await payrollService.listPeriods(
          ctx,
          typeof req.query.storeId === 'string' ? req.query.storeId : undefined,
        ),
      });
    }),
  );

  router.post(
    '/payroll/periods/:id/calculate',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await payrollService.calculatePeriod(ctx, String(req.params.id)) });
    }),
  );

  router.get(
    '/payroll/periods/:id/summaries',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await payrollService.getSummaries(ctx, String(req.params.id)) });
    }),
  );

  router.get(
    '/payroll/summaries/:id/explain',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await payrollService.explainSummary(ctx, String(req.params.id)) });
    }),
  );

  router.post(
    '/payroll/periods/:id/confirm',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await payrollService.confirmPeriod(ctx, String(req.params.id)) });
    }),
  );

  router.post(
    '/payroll/periods/:id/reopen',
    requireAuth,
    requireRole('OWNER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z.object({ reason: z.string().min(1) }).parse(req.body);
      res.json({ data: await payrollService.reopenPeriod(ctx, String(req.params.id), body.reason) });
    }),
  );

  router.get(
    '/payroll/periods/:id/export.csv',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const encoding = req.query.encoding === 'sjis' ? 'sjis' : 'utf8';
      const layout = req.query.layout === 'a' ? 'a' : req.query.layout === 'b' ? 'b' : 'standard';
      const lang = req.query.lang === 'en' ? 'en' : 'ja';
      const out = await payrollService.exportCsv(ctx, String(req.params.id), encoding, layout, lang);
      res.setHeader('Content-Type', out.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
      if (out.warnings.length > 0) {
        res.setHeader('X-Export-Warnings', out.warnings.join(','));
      }
      res.send(out.buffer);
    }),
  );

  router.get(
    '/documents/wage-statement/:summaryId.pdf',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const { summary } = await payrollService.explainSummary(ctx, String(req.params.summaryId));
      const user = await repos.findUserById(ctx.tenantId, summary.userId);
      const period = await repos.findPayrollPeriodById(ctx.tenantId, summary.periodId);
      const tenant = await repos.findTenantById(ctx.tenantId);
      if (!user || !period || !tenant) throw new NotFoundError();

      const pdf = await generateWageStatementPdf({
        tenantName: tenant.nameJa,
        employeeNameJa: `${user.nameSei} ${user.nameMei}`,
        employeeNameEn: user.romaji,
        employeeNo: user.employeeNo,
        periodStart: period.startDate,
        periodEnd: period.endDate,
        payDate: period.payDate,
        era: req.query.era === 'true',
        lang: req.query.lang === 'en' ? 'en' : 'ja',
        lines: summary.lines,
        grossYen: summary.grossYen,
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.send(pdf);
    }),
  );

  router.get(
    '/documents/attendance-sheet.pdf',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const targetUserId = typeof req.query.userId === 'string' ? req.query.userId : ctx.userId;
      if (ctx.role === 'STAFF' && targetUserId !== ctx.userId) throw new ForbiddenError();
      const user = await repos.findUserById(ctx.tenantId, targetUserId);
      const tenant = await repos.findTenantById(ctx.tenantId);
      if (!user || !tenant) throw new NotFoundError();
      if (
        ctx.role === 'MANAGER' &&
        user.role !== 'OWNER' &&
        !user.storeIds.some((id) => ctx.storeIds.includes(id))
      ) {
        throw new ForbiddenError('errors.storeNotAssigned', 'You are not assigned to this store');
      }
      const att = await repos.listAttendance(ctx.tenantId, { page: 1, pageSize: 50, userId: targetUserId });
      const tz = tenant.timezone ?? 'Asia/Tokyo';
      const rows = await Promise.all(
        att.data.map(async (a) => {
          const breaks = await repos.listBreaks(ctx.tenantId, a.id);
          const breakMin = breaks.reduce(
            (sum, b) =>
              sum +
              (b.endAt
                ? Math.max(0, Math.round((Date.parse(b.endAt) - Date.parse(b.startAt)) / 60000))
                : 0),
            0,
          );
          return {
            date: a.businessDate,
            inTime: formatZoneHm(a.clockInAt, tz),
            outTime: a.clockOutAt ? formatZoneHm(a.clockOutAt, tz) : '--:--',
            breakMin,
            netMin: a.netMinutes,
            otMin: a.otMinutes,
          };
        }),
      );
      const pdf = await generateAttendanceSheetPdf({
        tenantName: tenant.nameJa,
        employeeNameJa: `${user.nameSei} ${user.nameMei}`,
        employeeNo: user.employeeNo,
        monthLabel: String(req.query.month || toZoneParts(new Date().toISOString(), tz).localDate.slice(0, 7)),
        era: req.query.era === 'true',
        rows,
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.send(pdf);
    }),
  );

  router.get(
    '/documents/shift-table.pdf',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const storeId = typeof req.query.storeId === 'string' ? req.query.storeId : ctx.storeIds[0];
      if (ctx.role === 'MANAGER' && (!storeId || !ctx.storeIds.includes(storeId))) {
        throw new ForbiddenError('errors.storeNotAssigned', 'You are not assigned to this store');
      }
      const tenant = await repos.findTenantById(ctx.tenantId);
      const store = storeId ? await repos.findStoreById(ctx.tenantId, storeId) : null;
      if (!tenant || !store) throw new NotFoundError();
      const shifts = await repos.listShifts(ctx.tenantId, { storeId: store.id });
      const users = await listAllUsersFor(repos, ctx.tenantId);
      const userMap = new Map(users.map((u) => [u.id, `${u.nameSei} ${u.nameMei}`]));
      const pdf = await generateShiftTablePdf({
        tenantName: tenant.nameJa,
        storeName: store.nameJa,
        weekLabel: String(
          req.query.week || toZoneParts(new Date().toISOString(), tenant.timezone ?? 'Asia/Tokyo').localDate,
        ),
        shifts: shifts.slice(0, 40).map((s) => ({
          date: toZoneParts(s.startAt, tenant.timezone ?? 'Asia/Tokyo').localDate,
          employeeName: s.userId ? (userMap.get(s.userId) ?? 'Staff') : 'Open',
          position: 'Shift',
          range: `${formatZoneHm(s.startAt, tenant.timezone ?? 'Asia/Tokyo')}-${formatZoneHm(s.endAt, tenant.timezone ?? 'Asia/Tokyo')}`,
        })),
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.send(pdf);
    }),
  );

  // COMPLIANCE, LEAVE, INCOME WALL, SETTINGS, LAW CONFIG
  router.get(
    '/compliance/summary',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (_req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await complianceService.getComplianceSummary(ctx) });
    }),
  );

  router.get(
    '/compliance/ot36',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (_req, res) => {
      const ctx = requestContextStore.require();
      const summary = await complianceService.getComplianceSummary(ctx);
      res.json({ data: summary.ot36 });
    }),
  );

  router.get(
    '/leave/balance/:userId',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await complianceService.getLeaveBalance(ctx, String(req.params.userId)) });
    }),
  );

  router.get(
    '/income-wall/:userId',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await complianceService.getIncomeWall(ctx, String(req.params.userId)) });
    }),
  );

  router.get(
    '/settings',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (_req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await repos.findTenantById(ctx.tenantId) });
    }),
  );

  router.put(
    '/settings',
    requireAuth,
    requireRole('OWNER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const tenant = await repos.findTenantById(ctx.tenantId);
      if (tenant?.isDemo) {
        throw new ForbiddenError('errors.demoRestricted', 'Destructive settings are disabled in Demo environment');
      }
      const body = z
        .object({
          nameJa: z.string().min(1).optional(),
          nameKana: z.string().min(1).optional(),
          nameEn: z.string().min(1).optional(),
          timezone: z.string().min(1).optional(),
          closingDay: z.number().int().min(1).max(31).optional(),
          payDayRule: z.string().min(1).optional(),
          roundingMode: z.enum(['HALF_UP', 'FLOOR', 'CEIL']).optional(),
          weekStart: z.number().int().min(0).max(6).optional(),
          legalHolidayWeekday: z.number().int().min(0).max(6).optional(),
          settings: z.record(z.string(), z.unknown()).optional(),
        })
        .strict()
        .parse(req.body ?? {});
      res.json({ data: await repos.updateTenant(ctx.tenantId, body) });
    }),
  );

  router.get(
    '/law-config',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (_req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await complianceService.listLawConfigVersions(ctx) });
    }),
  );

  router.post(
    '/law-config',
    requireAuth,
    requireRole('OWNER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z
        .object({
          key: z.string().min(1),
          value: z.unknown(),
          effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          sourceNote: z.string().min(1),
          sourceUrl: z.string().url(),
        })
        .parse(req.body);
      res.status(201).json({
        data: await complianceService.addLawConfigVersion(ctx, {
          ...body,
          value: body.value ?? null,
        }),
      });
    }),
  );

  // NOTIFICATIONS & SSE
  router.get(
    '/notifications',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      res.json(
        await repos.listNotifications(ctx.tenantId, ctx.userId, {
          page: Number(req.query.page || 1),
          pageSize: Number(req.query.pageSize || 20),
        }),
      );
    }),
  );

  router.post(
    '/notifications/read',
    requireAuth,
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const body = z.object({ ids: z.array(z.string().uuid()).optional() }).parse(req.body ?? {});
      const updated = await repos.markNotificationsRead(ctx.tenantId, ctx.userId, body.ids);
      res.json({ updated });
    }),
  );

  router.get('/notifications/stream', requireAuth, (req, res) => {
    const ctx = requestContextStore.require();
    const lastId = typeof req.headers['last-event-id'] === 'string' ? req.headers['last-event-id'] : undefined;
    const unsubscribe = hub.subscribe(ctx.tenantId, ctx.userId, res, lastId);
    req.on('close', unsubscribe);
  });

  // AUDIT LOGS
  router.get(
    '/audit-logs',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (req, res) => {
      const ctx = requestContextStore.require();
      const page = Math.max(1, Number(req.query.page || 1));
      const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize || 30)));
      const filters = {
        actorId: typeof req.query.actorId === 'string' ? req.query.actorId : undefined,
        entityType: typeof req.query.entityType === 'string' ? req.query.entityType : undefined,
        action: typeof req.query.action === 'string' ? req.query.action : undefined,
      };
      if (ctx.role === 'MANAGER') {
        const scopedUsers = await listAllUsersFor(repos, ctx.tenantId, ctx.storeIds);
        const actorIds = new Set<string>([ctx.userId, ...scopedUsers.map((u) => u.id)]);
        const filtered: Awaited<ReturnType<InMemoryRepositories['listAuditLogs']>>['data'] = [];
        for (let p = 1; ; p++) {
          const res = await repos.listAuditLogs(ctx.tenantId, { ...filters, page: p, pageSize: 100 });
          filtered.push(...res.data.filter((l) => l.actorId !== null && actorIds.has(l.actorId)));
          if (res.data.length < 100 || p * 100 >= res.meta.total) break;
        }
        const start = (page - 1) * pageSize;
        res.json({
          data: filtered.slice(start, start + pageSize),
          meta: { page, pageSize, total: filtered.length },
        });
        return;
      }
      res.json(
        await repos.listAuditLogs(ctx.tenantId, {
          page,
          pageSize,
          ...filters,
        }),
      );
    }),
  );

  router.get(
    '/audit-logs/verify',
    requireAuth,
    requireRole('OWNER'),
    wrap(async (_req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await complianceService.verifyAuditChain(ctx) });
    }),
  );

  // DASHBOARDS
  router.get(
    '/dashboard/manager',
    requireAuth,
    requireRole('OWNER', 'MANAGER'),
    wrap(async (_req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await complianceService.getDashboardMetrics(ctx) });
    }),
  );

  router.get(
    '/dashboard/owner',
    requireAuth,
    requireRole('OWNER'),
    wrap(async (_req, res) => {
      const ctx = requestContextStore.require();
      res.json({ data: await complianceService.getDashboardMetrics(ctx) });
    }),
  );

  router.get(
    '/dashboard/staff',
    requireAuth,
    wrap(async (_req, res) => {
      const ctx = requestContextStore.require();
      const myShifts = await shiftService.getMyShifts(ctx);
      const leave = await complianceService.getLeaveBalance(ctx, ctx.userId);
      const wall = await complianceService.getIncomeWall(ctx, ctx.userId);
      res.json({ data: { myShifts, leave, incomeWall: wall } });
    }),
  );

  return {
    router,
    repos,
    hub,
    authService,
    orgService,
    shiftService,
    requestService,
    attendanceService,
    payrollService,
    complianceService,
  };
}
