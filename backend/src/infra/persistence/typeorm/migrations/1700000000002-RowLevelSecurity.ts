import { MigrationInterface, QueryRunner } from 'typeorm';

export class RowLevelSecurity1700000000002 implements MigrationInterface {
  name = 'RowLevelSecurity1700000000002';

  private readonly tables = [
    'stores',
    'users',
    'store_members',
    'positions',
    'user_positions',
    'wage_rates',
    'allowances',
    'shift_templates',
    'shifts',
    'shift_versions',
    'availability_periods',
    'availability_entries',
    'staffing_requirements',
    'shift_requests',
    'attendance_records',
    'attendance_breaks',
    'idempotency_keys',
    'payroll_periods',
    'payroll_summaries',
    'payroll_lines',
    'leave_grants',
    'leave_usages',
    'holidays',
    'notifications',
    'notification_prefs',
    'audit_logs',
    'audit_heads',
    'refresh_tokens',
    'invites',
    'calendar_feeds',
  ];

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of this.tables) {
      await queryRunner.query(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;`);
      await queryRunner.query(`
        CREATE POLICY tenant_isolation_${table} ON ${table}
        USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
        WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of this.tables) {
      await queryRunner.query(`DROP POLICY IF EXISTS tenant_isolation_${table} ON ${table};`);
      await queryRunner.query(`ALTER TABLE ${table} DISABLE ROW LEVEL SECURITY;`);
    }
  }
}
