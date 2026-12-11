import { Router, Request, Response } from 'express';

export interface DbHealthProbe {
  isConnected(): Promise<boolean>;
}

export function createHealthRouter(dbProbe?: DbHealthProbe): Router {
  const router = Router();
  const startedAt = Date.now();

  router.get('/ping', (_req: Request, res: Response) => {
    res.status(200).type('text/plain').send('pong');
  });

  router.get('/health', async (_req: Request, res: Response) => {
    let dbStatus: 'connected' | 'disconnected' | 'not_configured' = 'not_configured';
    if (dbProbe) {
      try {
        dbStatus = (await dbProbe.isConnected()) ? 'connected' : 'disconnected';
      } catch {
        dbStatus = 'disconnected';
      }
    }

    const healthy = dbStatus !== 'disconnected';
    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'degraded',
      db: dbStatus,
      version: '1.0.0',
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    });
  });

  return router;
}
