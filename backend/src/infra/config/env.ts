import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://kintai:kintai_dev_password@localhost:5432/kintai_flow'),
  DB_SSL: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('dev_jwt_access_secret_replace_in_prod_32chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('dev_jwt_refresh_secret_replace_in_prod_32chars'),
  ACCESS_TTL: z.string().default('15m'),
  REFRESH_TTL: z.string().default('7d'),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:3000'),
  COOKIE_DOMAIN: z.string().optional(),
  APP_BASE_URL: z.string().url().default('http://localhost:5173'),
  API_BASE_URL: z.string().url().default('http://localhost:4000'),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().url().optional(),
  SMTP_URL: z.string().optional(),
  POSTAL_API_URL: z.string().url().default('https://zipcloud.ibsnet.co.jp/api/search'),
  DEMO_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  DEMO_RESET_CRON: z.string().default('0 3 * * *'),
  TZ: z.string().default('UTC'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export type AppEnv = z.infer<typeof envSchema>;

export function parseEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  if (parsed.data.NODE_ENV === 'production') {
    if (
      parsed.data.JWT_ACCESS_SECRET.includes('replace_in_prod') ||
      parsed.data.JWT_REFRESH_SECRET.includes('replace_in_prod')
    ) {
      throw new Error('Production requires explicit JWT_ACCESS_SECRET and JWT_REFRESH_SECRET');
    }
  }
  return parsed.data;
}
