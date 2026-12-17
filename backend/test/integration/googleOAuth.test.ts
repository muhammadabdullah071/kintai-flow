import request from 'supertest';
import { parseEnv } from '../../src/infra/config/env';
import { createApp } from '../../src/infra/http/app';
import { seedDemoData } from '../../src/infra/persistence/typeorm/seed';

function fakeIdToken(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.test-signature`;
}

function googleEnv() {
  return parseEnv({
    NODE_ENV: 'test',
    GOOGLE_CLIENT_ID: 'test-client-id.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'test-client-secret',
    APP_BASE_URL: 'http://localhost:5173',
    API_BASE_URL: 'http://localhost:4000',
  });
}

function mockGoogleEndpoints(idToken: string, claims: Record<string, unknown>) {
  return jest.spyOn(globalThis, 'fetch').mockImplementation(async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url === 'https://oauth2.googleapis.com/token') {
      const body = String(init?.body ?? '');
      const params = new URLSearchParams(body);
      if (params.get('grant_type') !== 'authorization_code' || params.get('client_secret') !== 'test-client-secret') {
        return { ok: false, status: 400, json: async () => ({ error: 'invalid_grant' }) } as unknown as Response;
      }
      if (params.get('code') === 'expired-code') {
        return { ok: false, status: 400, json: async () => ({ error: 'invalid_grant' }) } as unknown as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ access_token: 'google-access', id_token: idToken, token_type: 'Bearer', expires_in: 3600 }),
      } as unknown as Response;
    }
    if (url.startsWith('https://oauth2.googleapis.com/tokeninfo')) {
      const parsed = new URL(url);
      if (parsed.searchParams.get('id_token') !== idToken) {
        return { ok: false, status: 400, json: async () => ({ error: 'invalid_token' }) } as unknown as Response;
      }
      return { ok: true, status: 200, json: async () => claims } as unknown as Response;
    }
    throw new Error(`Unexpected fetch call: ${url}`);
  });
}

function stateFromStart(start: request.Response): { state: string; cookie: string; location: URL } {
  const location = new URL(start.headers.location as string);
  const setCookies = (start.headers['set-cookie'] as unknown as string[]) ?? [];
  const stateCookie = setCookies.find((c) => c.startsWith('kf_oauth_state='));
  if (!stateCookie) throw new Error('missing state cookie');
  return {
    state: location.searchParams.get('state') as string,
    cookie: stateCookie.split(';')[0],
    location,
  };
}

describe('Real Google OAuth and real dashboard data', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reports Google as disabled and blocks Google sign-in when credentials are not configured', async () => {
    const env = parseEnv({ NODE_ENV: 'test' });
    const { app } = createApp({ env });

    const cfg = await request(app).get('/api/v1/auth/google/config');
    expect(cfg.status).toBe(200);
    expect(cfg.body.data.enabled).toBe(false);

    const start = await request(app).get('/api/v1/auth/google/start');
    expect(start.status).toBe(302);
    expect(start.headers.location).toBe('http://localhost:5173/login?google_error=not_configured');

    const post = await request(app).post('/api/v1/auth/google').send({ credential: fakeIdToken({ email: 'a@b.c' }) });
    expect(post.status).toBe(503);
    expect(post.body.error.messageKey).toBe('errors.googleNotConfigured');

    const forged = await request(app).post('/api/v1/auth/google').send({ email: 'attacker@example.com', name: 'Forged' });
    expect(forged.status).toBe(503);
  });

  it('runs the full authorization-code flow, verifies the ID token server-side, and links repeat logins', async () => {
    const env = googleEnv();
    const { app } = createApp({ env });

    const cfg = await request(app).get('/api/v1/auth/google/config');
    expect(cfg.body.data.enabled).toBe(true);

    const email = 'Google.Owner@Example.com';
    const sub = 'google-sub-123';
    const idToken = fakeIdToken({ sub, email, email_verified: 'true' });
    const claims = {
      iss: 'https://accounts.google.com',
      aud: env.GOOGLE_CLIENT_ID,
      exp: Math.floor(Date.now() / 1000) + 3600,
      email_verified: 'true',
      email,
      name: 'Hanako Yamada',
      sub,
    };
    const fetchSpy = mockGoogleEndpoints(idToken, claims);

    const start = await request(app).get('/api/v1/auth/google/start');
    expect(start.status).toBe(302);
    const { state, cookie, location } = stateFromStart(start);
    expect(`${location.origin}${location.pathname}`).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(location.searchParams.get('client_id')).toBe(env.GOOGLE_CLIENT_ID);
    expect(location.searchParams.get('redirect_uri')).toBe('http://localhost:4000/api/v1/auth/google/callback');
    expect(location.searchParams.get('response_type')).toBe('code');
    expect(location.searchParams.get('scope')).toContain('email');
    expect(location.searchParams.get('state')).toBe(state);

    const callback = await request(app)
      .get(`/api/v1/auth/google/callback?code=valid-code&state=${state}`)
      .set('Cookie', cookie);
    expect(callback.status).toBe(302);
    expect(callback.headers.location).toBe('http://localhost:5173/auth/google/callback');
    const callbackCookies = (callback.headers['set-cookie'] as unknown as string[]) ?? [];
    expect(callbackCookies.some((c) => c.startsWith('kf_oauth_state=;'))).toBe(true);
    const refreshCookie = callbackCookies.find((c) => c.startsWith('kf_refresh='));
    expect(refreshCookie).toBeTruthy();
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    const session = await request(app).post('/api/v1/auth/refresh').set('Cookie', refreshCookie!.split(';')[0]);
    expect(session.status).toBe(200);
    expect(session.body.user.email).toBe('google.owner@example.com');
    expect(session.body.user.role).toBe('OWNER');
    expect(session.body.user.nameSei).toBe('Hanako');
    const firstUserId = session.body.user.id;

    const startAgain = await request(app).get('/api/v1/auth/google/start');
    const second = stateFromStart(startAgain);
    const callbackAgain = await request(app)
      .get(`/api/v1/auth/google/callback?code=valid-code&state=${second.state}`)
      .set('Cookie', second.cookie);
    expect(callbackAgain.status).toBe(302);
    const refreshAgain = ((callbackAgain.headers['set-cookie'] as unknown as string[]) ?? []).find((c) =>
      c.startsWith('kf_refresh='),
    );
    const sessionAgain = await request(app).post('/api/v1/auth/refresh').set('Cookie', refreshAgain!.split(';')[0]);
    expect(sessionAgain.status).toBe(200);
    expect(sessionAgain.body.user.id).toBe(firstUserId);
  });

  it('rejects forged or mismatched callbacks and invalid ID tokens', async () => {
    const env = googleEnv();
    const { app } = createApp({ env });

    const validClaims = {
      iss: 'https://accounts.google.com',
      aud: env.GOOGLE_CLIENT_ID,
      exp: Math.floor(Date.now() / 1000) + 3600,
      email_verified: 'true',
      email: 'real@example.com',
      name: 'Real User',
      sub: 'google-sub-real',
    };
    const idToken = fakeIdToken(validClaims);
    mockGoogleEndpoints(idToken, validClaims);

    const start = await request(app).get('/api/v1/auth/google/start');
    const { state, cookie } = stateFromStart(start);

    const wrongState = await request(app)
      .get('/api/v1/auth/google/callback?code=valid-code&state=forged-state')
      .set('Cookie', cookie);
    expect(wrongState.status).toBe(302);
    expect(wrongState.headers.location).toBe('http://localhost:5173/login?google_error=failed');
    expect(((wrongState.headers['set-cookie'] as unknown as string[]) ?? []).some((c) => c.startsWith('kf_refresh='))).toBe(false);

    const cancelled = await request(app)
      .get(`/api/v1/auth/google/callback?error=access_denied&state=${state}`)
      .set('Cookie', cookie);
    expect(cancelled.headers.location).toBe('http://localhost:5173/login?google_error=failed');

    const failedExchange = await request(app)
      .get(`/api/v1/auth/google/callback?code=expired-code&state=${state}`)
      .set('Cookie', cookie);
    expect(failedExchange.headers.location).toBe('http://localhost:5173/login?google_error=failed');

    jest.restoreAllMocks();

    const unverifiedClaims = { ...validClaims, email_verified: false };
    mockGoogleEndpoints(idToken, unverifiedClaims);
    const postUnverified = await request(app).post('/api/v1/auth/google').send({ credential: idToken });
    expect(postUnverified.status).toBe(401);
    expect(postUnverified.body.error.messageKey).toBe('errors.googleAuthFailed');

    jest.restoreAllMocks();

    const wrongAudClaims = { ...validClaims, aud: 'someone-else.apps.googleusercontent.com' };
    mockGoogleEndpoints(idToken, wrongAudClaims);
    const postWrongAud = await request(app).post('/api/v1/auth/google').send({ credential: idToken });
    expect(postWrongAud.status).toBe(401);
    expect(postWrongAud.body.error.messageKey).toBe('errors.googleAuthFailed');

    jest.restoreAllMocks();

    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ error: 'invalid_token' }),
    } as unknown as Response);
    const postBadToken = await request(app).post('/api/v1/auth/google').send({ credential: idToken });
    expect(postBadToken.status).toBe(401);

    jest.restoreAllMocks();

    mockGoogleEndpoints(idToken, validClaims);
    const postValid = await request(app).post('/api/v1/auth/google').send({ credential: idToken });
    expect(postValid.status).toBe(200);
    expect(postValid.body.user.email).toBe('real@example.com');
    expect(postValid.body.accessToken).toBeTruthy();
  });

  it('serves dashboard metrics with real wage-based costs, 7-day series, and staff preview', async () => {
    const env = parseEnv({ NODE_ENV: 'test' });
    const { app, platform } = createApp({ env });
    await seedDemoData(platform.repos);

    const login = await request(app).post('/api/v1/auth/demo').send({ role: 'MANAGER' });
    const token = login.body.accessToken;
    const res = await request(app).get('/api/v1/dashboard/manager').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    const metrics = res.body.data;

    expect(Array.isArray(metrics.weeklyCost)).toBe(true);
    expect(metrics.weeklyCost).toHaveLength(7);
    for (const point of metrics.weeklyCost) {
      expect(point.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isInteger(point.yen)).toBe(true);
      expect(point.yen).toBeGreaterThanOrEqual(0);
    }
    const dates = metrics.weeklyCost.map((p: { date: string }) => p.date);
    expect([...dates].sort()).toEqual(dates);
    expect(metrics.weeklyCost.some((p: { yen: number }) => p.yen > 0)).toBe(true);

    expect(metrics.estimatedLaborYen).toBeGreaterThan(0);
    const weeklyTotal = metrics.weeklyCost.reduce((acc: number, p: { yen: number }) => acc + p.yen, 0);
    expect(weeklyTotal).toBeLessThanOrEqual(metrics.estimatedLaborYen);

    expect(metrics.storesCount).toBe(1);
    expect(metrics.stores).toHaveLength(1);
    expect(metrics.stores[0].code).toBe('sakura-shibuya');
    expect(metrics.stores[0].manager.employeeNo).toBe('EMP-002');
    expect(metrics.stores[0].manager.email).toBe('manager@demo.kintai.example');
    expect(metrics.stores[0].staff.map((s: { employeeNo: string }) => s.employeeNo).sort()).toEqual([
      'EMP-003',
      'EMP-004',
      'EMP-005',
      'EMP-013',
    ]);
    expect(metrics.totalManagers).toBe(1);
    expect(metrics.totalStaff).toBe(4);
    for (const store of metrics.stores) {
      expect(store.staffCount).toBeGreaterThan(0);
      expect(store.monthlyLaborBudgetYen).toBeGreaterThan(0);
      expect(Number.isInteger(store.onDutyCount)).toBe(true);
    }

    expect(Array.isArray(metrics.onDutyStaff)).toBe(true);
    expect(metrics.onDutyNow).toBe(metrics.onDutyStaff.length);
    expect(metrics.onDutyNow).toBeGreaterThan(0);
    for (const member of metrics.onDutyStaff) {
      expect(member.id).toBeTruthy();
      expect(member.employeeNo).toMatch(/^EMP-/);
      expect(member.nameSei).toBeTruthy();
      expect(member.nameMei).toBeTruthy();
      expect(member.storeNameEn).toBeTruthy();
      expect(member.clockInAt).toBeTruthy();
    }
    const creatorMenuOnDuty = metrics.onDutyStaff.find(
      (m: { employeeNo: string }) => m.employeeNo === 'EMP-003',
    );
    expect(creatorMenuOnDuty).toBeUndefined();
    expect(metrics.todayShifts).toBeGreaterThanOrEqual(metrics.onDutyNow);

    const ownerLogin = await request(app).post('/api/v1/auth/demo').send({ role: 'OWNER' });
    const ownerRes = await request(app)
      .get('/api/v1/dashboard/owner')
      .set('Authorization', `Bearer ${ownerLogin.body.accessToken}`);
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.data.weeklyCost).toHaveLength(7);
    expect(ownerRes.body.data.storesCount).toBe(3);
    const ownerMetrics = ownerRes.body.data;
    expect(ownerMetrics.totalStaff).toBe(12);
    expect(ownerMetrics.totalManagers).toBe(3);
    const ownerStoreCodes = ownerMetrics.stores.map((s: { code: string }) => s.code).sort();
    expect(ownerStoreCodes).toEqual(['sakura-daikanyama', 'sakura-shibuya', 'sakura-shinjuku']);
    const ownerManagers = ownerMetrics.managers.map((m: { email: string }) => m.email).sort();
    expect(ownerManagers).toEqual([
      'daikanyama.manager@demo.kintai.example',
      'manager@demo.kintai.example',
      'shinjuku.manager@demo.kintai.example',
    ]);
    for (const store of ownerMetrics.stores) {
      expect(store.manager).not.toBeNull();
      expect(store.staff.length).toBe(store.staffCount);
    }
  });

  it('enables local demo Google sign-in in development when OAuth credentials are absent', async () => {
    const env = parseEnv({ NODE_ENV: 'development', DEMO_ENABLED: 'true' });
    const { app, platform } = createApp({ env });
    await seedDemoData(platform.repos);

    const cfg = await request(app).get('/api/v1/auth/google/config');
    expect(cfg.status).toBe(200);
    expect(cfg.body.data.enabled).toBe(true);
    expect(cfg.body.data.mode).toBe('demo');

    const start = await request(app).get('/api/v1/auth/google/start');
    expect(start.status).toBe(302);
    const { state, cookie, location } = stateFromStart(start);
    expect(location.origin).toBe('http://localhost:4000');
    expect(location.pathname).toBe('/api/v1/auth/google/callback');
    expect(location.searchParams.get('state')).toBe(state);

    const callback = await request(app)
      .get(`/api/v1/auth/google/callback${location.search}`)
      .set('Cookie', cookie);
    expect(callback.status).toBe(302);
    expect(callback.headers.location).toBe('http://localhost:5173/auth/google/callback');
    const refreshCookie = ((callback.headers['set-cookie'] as unknown as string[]) ?? []).find((c) =>
      c.startsWith('kf_refresh='),
    );
    expect(refreshCookie).toBeTruthy();
    const session = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', refreshCookie!.split(';')[0]);
    expect(session.status).toBe(200);
    expect(session.body.user.email).toBe('owner@demo.kintai.example');
    expect(session.body.user.role).toBe('OWNER');

    const forged = await request(app)
      .get(`/api/v1/auth/google/callback?code=demo-local-google&state=wrong-state`)
      .set('Cookie', cookie);
    expect(forged.headers.location).toBe('http://localhost:5173/login?google_error=failed');
  });

  it('reports romaji and kana-free names in the compliance summary for English UI', async () => {
    const env = parseEnv({ NODE_ENV: 'test' });
    const { app, platform } = createApp({ env });
    await seedDemoData(platform.repos);
    const login = await request(app).post('/api/v1/auth/demo').send({ role: 'MANAGER' });
    const res = await request(app)
      .get('/api/v1/compliance/summary')
      .set('Authorization', `Bearer ${login.body.accessToken}`);
    expect(res.status).toBe(200);
    const summary = res.body.data;
    expect(summary.score).toBe(100);
    expect(summary.missingClockOuts).toBe(0);
    expect(summary.ot36.length).toBeGreaterThan(0);
    for (const row of summary.ot36) {
      expect(row.romaji).toBeTruthy();
      expect(row.nameSei).toBeTruthy();
      expect(row.nameMei).toBeTruthy();
      expect(row.employeeNo).toMatch(/^EMP-/);
    }
  });
});
