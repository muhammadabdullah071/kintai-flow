import 'reflect-metadata';
import { AppDataSource } from './data-source';

async function run(): Promise<void> {
  await AppDataSource.initialize();
  try {
    const executed = await AppDataSource.runMigrations();
    process.stdout.write(`Executed ${executed.length} migration(s).\n`);
  } finally {
    await AppDataSource.destroy();
  }
}

run().catch((err) => {
  process.stderr.write(`Migration failed: ${String(err)}\n`);
  process.exit(1);
});
