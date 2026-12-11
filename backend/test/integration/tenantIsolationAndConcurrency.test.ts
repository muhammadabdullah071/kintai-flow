import request from 'supertest';
import { parseEnv } from '../../src/infra/config/env';
import { createApp } from '../../src/infra/http/app';

describe('Multi-Tenant Isolation, Role Matrix & Concurrency Guards', () => {
  const env = parseEnv({ NODE_ENV: 'test' });

  it('table-driven cross-tenant isolation returns 404 for every Tenant B resource ID', async () => {
    const { app, platform } = createApp({ env });

    const regA = await request(app).post('/api/v1/auth/register').send({
      companyNameJa: 'テナントA',
      companyNameKana: 'テナントエー',
      companyNameEn: 'Tenant A',
      storeNameJa: 'A店',
      storeNameEn: 'Store A',
      prefecture: 'Tokyo',
      email: 'a@tenanta.jp',
      password: 'Password123!',
    });
    const tokenA = regA.body.accessToken;

    const regB = await request(app).post('/api/v1/auth/register').send({
      companyNameJa: 'テナントB',
      companyNameKana: 'テナントビー',
      companyNameEn: 'Tenant B',
      storeNameJa: 'B店',
      storeNameEn: 'Store B',
      prefecture: 'Osaka',
      email: 'b@tenantb.jp',
      password: 'Password123!',
    });
    const tokenB = regB.body.accessToken;
    const userBId = regB.body.user.id;

    const storesB = await request(app)
      .get('/api/v1/stores')
      .set('Authorization', `Bearer ${tokenB}`);
    const storeBId = storesB.body.data[0].id;

    const shiftB = await request(app)
      .post('/api/v1/shifts')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        storeId: storeBId,
        userId: userBId,
        startAt: '2026-12-15T01:00:00Z',
        endAt: '2026-12-15T06:00:00Z',
        plannedBreakMin: 0,
      });
    const shiftBId = shiftB.body.data.id;

    const reqB = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ type: 'TIME_OFF', dates: ['2026-12-20'], reason: 'Personal' });
    const reqBId = reqB.body.data.id;

    const clockB = await request(app)
      .post('/api/v1/attendance/clock')
      .set('Authorization', `Bearer ${tokenB}`)
      .set('Idempotency-Key', 'b-clock-1')
      .send({ action: 'CLOCK_IN', storeId: storeBId });
    const attBId = clockB.body.data.record.id;

    const periodB = await platform.repos.createPayrollPeriod({
      id: '11111111-1111-4111-8111-111111111111',
      tenantId: regB.body.user.tenantId,
      storeId: storeBId,
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      payDate: '2027-01-25',
      status: 'OPEN',
      confirmedBy: null,
      confirmedAt: null,
    });

    const crossTenantCases: { method: 'get' | 'post' | 'patch' | 'delete'; path: string; body?: object }[] = [
      { method: 'get', path: `/api/v1/stores/${storeBId}` },
      { method: 'patch', path: `/api/v1/stores/${storeBId}`, body: { nameEn: 'Hacked' } },
      { method: 'get', path: `/api/v1/users/${userBId}` },
      { method: 'get', path: `/api/v1/users/${userBId}/wages` },
      { method: 'patch', path: `/api/v1/shifts/${shiftBId}`, body: { version: 1, note: 'x' } },
      { method: 'delete', path: `/api/v1/shifts/${shiftBId}` },
      { method: 'post', path: `/api/v1/requests/${reqBId}/approve`, body: {} },
      { method: 'patch', path: `/api/v1/attendance/${attBId}`, body: { reasonCode: 'OTHER', reasonText: 'x' } },
      { method: 'post', path: `/api/v1/attendance/${attBId}/approve` },
      { method: 'post', path: `/api/v1/payroll/periods/${periodB.id}/calculate` },
      { method: 'get', path: `/api/v1/leave/balance/${userBId}` },
      { method: 'get', path: `/api/v1/income-wall/${userBId}` },
    ];

    for (const c of crossTenantCases) {
      const res = await request(app)[c.method](c.path)
        .set('Authorization', `Bearer ${tokenA}`)
        .send(c.body);
      expect(res.status).toBe(404);
    }
  });

  it('prevents duplicate clock-ins across 20 concurrent requests with same Idempotency-Key & rejects payload mismatch (422)', async () => {
    const { app } = createApp({ env });
    const reg = await request(app).post('/api/v1/auth/register').send({
      companyNameJa: '同時テスト',
      companyNameKana: 'ドウジテスト',
      companyNameEn: 'Concurrency Co',
      storeNameJa: '本店',
      storeNameEn: 'Main',
      prefecture: 'Tokyo',
      email: 'conc@test.jp',
      password: 'Password123!',
    });
    const token = reg.body.accessToken;
    const stores = await request(app).get('/api/v1/stores').set('Authorization', `Bearer ${token}`);
    const storeId = stores.body.data[0].id;

    const key = 'same-uuid-key-20x';
    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        request(app)
          .post('/api/v1/attendance/clock')
          .set('Authorization', `Bearer ${token}`)
          .set('Idempotency-Key', key)
          .send({ action: 'CLOCK_IN', storeId }),
      ),
    );

    const statuses = results.map((r) => r.status);
    expect(statuses.every((s) => s === 200 || s === 409)).toBe(true);
    expect(statuses.filter((s) => s === 200).length).toBeGreaterThanOrEqual(1);

    const list = await request(app)
      .get('/api/v1/attendance')
      .set('Authorization', `Bearer ${token}`);
    expect(list.body.meta.total).toBe(1);

    // Same key with different payload returns 422
    const mismatch = await request(app)
      .post('/api/v1/attendance/clock')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', key)
      .send({ action: 'CLOCK_OUT', storeId });
    expect(mismatch.status).toBe(422);
  });

  it('handles 2 concurrent overlapping shift creations with 1 success and 1 DOUBLE_BOOKING (409)', async () => {
    const { app } = createApp({ env });
    const reg = await request(app).post('/api/v1/auth/register').send({
      companyNameJa: 'シフトテスト',
      companyNameKana: 'シフトテスト',
      companyNameEn: 'Shift Co',
      storeNameJa: '本店',
      storeNameEn: 'Main',
      prefecture: 'Tokyo',
      email: 'shift@test.jp',
      password: 'Password123!',
    });
    const token = reg.body.accessToken;
    const userId = reg.body.user.id;
    const stores = await request(app).get('/api/v1/stores').set('Authorization', `Bearer ${token}`);
    const storeId = stores.body.data[0].id;

    const [r1, r2] = await Promise.all([
      request(app).post('/api/v1/shifts').set('Authorization', `Bearer ${token}`).send({
        storeId,
        userId,
        startAt: '2026-12-20T01:00:00Z',
        endAt: '2026-12-20T06:00:00Z',
        plannedBreakMin: 0,
      }),
      request(app).post('/api/v1/shifts').set('Authorization', `Bearer ${token}`).send({
        storeId,
        userId,
        startAt: '2026-12-20T04:00:00Z',
        endAt: '2026-12-20T09:00:00Z',
        plannedBreakMin: 0,
      }),
    ]);

    const sorted = [r1.status, r2.status].sort();
    expect(sorted).toEqual([201, 409]);
  });
});
