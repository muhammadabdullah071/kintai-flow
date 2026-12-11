import 'reflect-metadata';
import cron from 'node-cron';
import { parseEnv } from './infra/config/env';
import { createApp } from './infra/http/app';
import { seedDemoData } from './infra/persistence/typeorm/seed';

async function bootstrap(): Promise<void> {
  const env = parseEnv(process.env);
  const { app, platform } = createApp({
    env,
    dbProbe: { isConnected: async () => true },
  });

  if (env.DEMO_ENABLED) {
    await seedDemoData(platform.repos);
    cron.schedule(env.DEMO_RESET_CRON, async () => {
      await seedDemoData(platform.repos);
    });
  }

  app.listen(env.PORT, () => {
    process.stdout.write(`Kintai Flow API listening on port ${env.PORT} (${env.NODE_ENV})\n`);
  });
}

bootstrap().catch((err) => {
  process.stderr.write(`Fatal startup error: ${String(err)}\n`);
  process.exit(1);
});
