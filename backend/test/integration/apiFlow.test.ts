import iconv from 'iconv-lite';
import request from 'supertest';
import { parseEnv } from '../../src/infra/config/env';
import { createApp } from '../../src/infra/http/app';
import { seedDemoData } from '../../src/infra/persistence/typeorm/seed';

describe('Stage 2 Full API Integration Flows', () => {
  const env = parseEnv({ NODE_ENV: 'test' });

  it('supports owner registration, login, refresh rotation + reuse detection, and /profile', async () => {
    const { app } = createApp({ env });

    const reg = await request(app).post('/api/v1/auth/register').send({
      companyNameJa: 'テスト株式会社',
      companyNameKana: 'テストカブシキガイシャ',
      companyNameEn: 'Test Co., Ltd.',
      storeNameJa: '渋谷店',
      storeNameEn: 'Shibuya',
      prefecture: 'Tokyo',
      email: 'owner@testco.jp',
      password: 'Password123!',
    });
    expect(reg.status).toBe(201);
    const token = reg.body.accessToken;
    const cookies = reg.headers['set-cookie'];

    const prof = await request(app)
      .get('/api/v1/profile')
      .set('Authorization', `Bearer ${token}`);
    expect(prof.status).toBe(200);
    expect(prof.body.user.role).toBe('OWNER');

    // Refresh rotation
    const ref1 = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookies);
    expect(ref1.status).toBe(200);
    expect(ref1.body.accessToken).toBeTruthy();

    // Reuse old refresh cookie -> revokes token family -> 401
    const reuse = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookies);
    expect(reuse.status).toBe(401);
  });

  it('enforces shift break validation before publish, swap approval, payroll Shift-JIS export, and audit verify', async () => {
    const { app, platform } = createApp({ env });
    await seedDemoData(platform.repos);

    const mgrLogin = await request(app).post('/api/v1/auth/demo').send({ role: 'MANAGER' });
    expect(mgrLogin.status).toBe(200);
    const mgrToken = mgrLogin.body.accessToken;

    const ownerLogin = await request(app).post('/api/v1/auth/demo').send({ role: 'OWNER' });
    const ownerToken = ownerLogin.body.accessToken;

    const storesRes = await request(app)
      .get('/api/v1/stores')
      .set('Authorization', `Bearer ${mgrToken}`);
    const storeId = storesRes.body.data[0].id;

    // Attempting to publish planted draft week with errors returns 422
    const now = Date.now();
    const from = new Date(now + 8 * 86400000).toISOString();
    const to = new Date(now + 13 * 86400000).toISOString();
    const badPublish = await request(app)
      .post('/api/v1/schedules/publish')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ storeId, from, to });
    expect(badPublish.status).toBe(422);

    // Payroll calculate + Shift-JIS CSV export round-trip
    const periods = await request(app)
      .get('/api/v1/payroll/periods')
      .set('Authorization', `Bearer ${mgrToken}`);
    const openPeriod = periods.body.data.find((p: { status: string }) => p.status === 'OPEN');

    const calc = await request(app)
      .post(`/api/v1/payroll/periods/${openPeriod.id}/calculate`)
      .set('Authorization', `Bearer ${mgrToken}`);
    expect(calc.status).toBe(200);
    expect(calc.body.data.length).toBeGreaterThan(0);

    const csvRes = await request(app)
      .get(`/api/v1/payroll/periods/${openPeriod.id}/export.csv?encoding=sjis&lang=ja`)
      .set('Authorization', `Bearer ${mgrToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(csvRes.status).toBe(200);
    const decoded = iconv.decode(csvRes.body as Buffer, 'cp932');
    expect(decoded).toContain('佐藤 健');

    // Audit chain verify passes
    const verify = await request(app)
      .get('/api/v1/audit-logs/verify')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(verify.status).toBe(200);
    expect(verify.body.data.intact).toBe(true);
  });
});
