import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import { AppEnv } from '../config/env';
import { createHealthRouter, DbHealthProbe } from '../../routes/health.routes';
import { createApiPlatform, PlatformContainer } from '../../routes/api.routes';
import { errorMiddleware } from './middlewares/errorMiddleware';
import { InMemoryRepositories } from '../persistence/in-memory/InMemoryRepositories';

export interface CreateAppDeps {
  env: AppEnv;
  dbProbe?: DbHealthProbe;
  repos?: InMemoryRepositories;
}

const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Kintai Flow (勤怠フロー) API',
    version: '1.0.0',
    description: 'Bilingual multi-tenant B2B SaaS shift, attendance, and Japanese labor-law payroll API.',
  },
  servers: [{ url: '/api/v1' }],
  paths: {
    '/ping': { get: { summary: 'Health ping', responses: { '200': { description: 'pong' } } } },
    '/health': { get: { summary: 'System health', responses: { '200': { description: 'OK' } } } },
    '/auth/register': { post: { summary: 'Owner self-registration' } },
    '/auth/login': { post: { summary: 'Login with email and password' } },
    '/auth/demo': { post: { summary: 'One-click demo login' } },
    '/profile': { get: { summary: 'Current authenticated profile' } },
    '/shifts': { get: { summary: 'List shifts' }, post: { summary: 'Create shift' } },
    '/schedules/publish': { post: { summary: 'Validate and publish schedule' } },
    '/attendance/clock': { post: { summary: 'Idempotent clock action' } },
    '/payroll/periods/{id}/export.csv': { get: { summary: 'Export UTF-8 BOM or Shift-JIS CSV' } },
    '/audit-logs/verify': { get: { summary: 'Verify SHA-256 tamper-evident audit chain' } },
  },
};

export function createApp({ env, dbProbe, repos }: CreateAppDeps): {
  app: Express;
  platform: PlatformContainer;
} {
  const app = express();
  const allowedOrigins = env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean);

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  const healthRouter = createHealthRouter(dbProbe);
  app.use('/', healthRouter);
  app.use('/api/v1', healthRouter);

  const platform = createApiPlatform(env, repos);
  app.use('/api/v1', platform.router);
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        messageKey: 'errors.notFound',
        message: 'Resource not found',
        requestId: 'req_not_found',
      },
    });
  });

  app.use(errorMiddleware(env.NODE_ENV === 'production'));

  return { app, platform };
}
