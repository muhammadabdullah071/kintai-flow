import request from 'supertest';
import { parseEnv } from '../../src/infra/config/env';
import { createApp } from '../../src/infra/http/app';

describe('Health endpoints (FR-SYS-12)', () => {
  const env = parseEnv({ NODE_ENV: 'test' });

  it('GET /ping returns pong', async () => {
    const { app } = createApp({ env });
    const res = await request(app).get('/ping');
    expect(res.status).toBe(200);
    expect(res.text).toBe('pong');
  });

  it('GET /api/v1/ping returns pong', async () => {
    const { app } = createApp({ env });
    const res = await request(app).get('/api/v1/ping');
    expect(res.status).toBe(200);
    expect(res.text).toBe('pong');
  });

  it('GET /health returns DB status, version, uptime', async () => {
    const { app } = createApp({
      env,
      dbProbe: { isConnected: async () => true },
    });
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(
      expect.objectContaining({
        status: 'ok',
        db: 'connected',
        version: '1.0.0',
      }),
    );
    expect(typeof res.body.uptimeSeconds).toBe('number');
  });
});
