import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1700000000001 implements MigrationInterface {
  name = 'InitialSchema1700000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS btree_gist;`);
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto;`);

    await queryRunner.query(`
      CREATE TABLE tenants (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name_ja text NOT NULL,
        name_kana text NOT NULL,
        name_en text NOT NULL,
        plan text NOT NULL DEFAULT 'STANDARD',
        timezone text NOT NULL DEFAULT 'Asia/Tokyo',
        closing_day int NOT NULL DEFAULT 0,
        pay_day_rule text NOT NULL DEFAULT 'NEXT_MONTH_25',
        rounding_mode text NOT NULL DEFAULT 'HALF_UP' CHECK (rounding_mode IN ('HALF_UP','FLOOR','CEIL')),
        week_start int NOT NULL DEFAULT 0 CHECK (week_start BETWEEN 0 AND 6),
        legal_holiday_weekday int NOT NULL DEFAULT 0 CHECK (legal_holiday_weekday BETWEEN 0 AND 6),
        settings jsonb NOT NULL DEFAULT '{}'::jsonb,
        is_demo boolean NOT NULL DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE stores (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        name_ja text NOT NULL,
        name_en text NOT NULL,
        code text NOT NULL,
        postal_code text NOT NULL,
        prefecture text NOT NULL,
        address text NOT NULL,
        lat double precision,
        lng double precision,
        geofence_mode text NOT NULL DEFAULT 'OFF' CHECK (geofence_mode IN ('OFF','WARN','BLOCK')),
        geofence_radius_m int NOT NULL DEFAULT 150,
        business_hours jsonb NOT NULL DEFAULT '{}'::jsonb,
        monthly_labor_budget_yen bigint NOT NULL DEFAULT 1500000,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (tenant_id, code),
        UNIQUE (tenant_id, id)
      );
      CREATE INDEX idx_stores_tenant ON stores(tenant_id);
    `);

    await queryRunner.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        email text NOT NULL,
        password_hash text NOT NULL,
        role text NOT NULL CHECK (role IN ('OWNER','MANAGER','STAFF')),
        locale text NOT NULL DEFAULT 'ja' CHECK (locale IN ('en','ja')),
        name_sei text NOT NULL,
        name_mei text NOT NULL,
        kana_sei text NOT NULL,
        kana_mei text NOT NULL,
        romaji text NOT NULL,
        birth_date date NOT NULL,
        phone text NOT NULL,
        postal_code text NOT NULL,
        address text NOT NULL,
        emergency_contact jsonb NOT NULL DEFAULT '{}'::jsonb,
        employee_no text NOT NULL,
        employment_type text NOT NULL CHECK (employment_type IN ('ARUBAITO','PART','FULL_TIME')),
        hire_date date NOT NULL,
        status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','ON_LEAVE','RETIRED')),
        pin_hash text,
        is_student_visa boolean NOT NULL DEFAULT false,
        student_weekly_limit_min int,
        contracted_days_per_week int NOT NULL DEFAULT 5,
        income_wall_target_yen int,
        last_login_at timestamptz,
        failed_logins int NOT NULL DEFAULT 0,
        locked_until timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (tenant_id, email),
        UNIQUE (tenant_id, employee_no),
        UNIQUE (tenant_id, id)
      );
      CREATE INDEX idx_users_tenant ON users(tenant_id);
    `);

    await queryRunner.query(`
      CREATE TABLE store_members (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        store_id uuid NOT NULL,
        user_id uuid NOT NULL,
        role_in_store text NOT NULL DEFAULT 'MEMBER',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (store_id, user_id),
        FOREIGN KEY (tenant_id, store_id) REFERENCES stores(tenant_id, id) ON DELETE CASCADE,
        FOREIGN KEY (tenant_id, user_id) REFERENCES users(tenant_id, id) ON DELETE CASCADE
      );
      CREATE INDEX idx_store_members_tenant ON store_members(tenant_id, user_id);
    `);

    await queryRunner.query(`
      CREATE TABLE positions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        name_ja text NOT NULL,
        name_en text NOT NULL,
        color text NOT NULL DEFAULT '#165E83',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (tenant_id, id)
      );
      CREATE TABLE user_positions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        user_id uuid NOT NULL,
        position_id uuid NOT NULL,
        level int NOT NULL DEFAULT 1,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (user_id, position_id),
        FOREIGN KEY (tenant_id, user_id) REFERENCES users(tenant_id, id) ON DELETE CASCADE,
        FOREIGN KEY (tenant_id, position_id) REFERENCES positions(tenant_id, id) ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE TABLE wage_rates (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        user_id uuid NOT NULL,
        hourly_yen int NOT NULL CHECK (hourly_yen > 0),
        effective_from date NOT NULL,
        effective_to date,
        kind text NOT NULL DEFAULT 'REGULAR' CHECK (kind IN ('REGULAR','PROBATION')),
        reason text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        FOREIGN KEY (tenant_id, user_id) REFERENCES users(tenant_id, id) ON DELETE CASCADE,
        EXCLUDE USING gist (
          tenant_id WITH =,
          user_id WITH =,
          daterange(effective_from, COALESCE(effective_to, '9999-12-31'::date), '[)') WITH &&
        )
      );
      CREATE INDEX idx_wage_rates_tenant_user ON wage_rates(tenant_id, user_id, effective_from);
    `);

    await queryRunner.query(`
      CREATE TABLE allowances (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        user_id uuid NOT NULL,
        type text NOT NULL CHECK (type IN ('TRANSPORT','OTHER')),
        amount_yen int NOT NULL CHECK (amount_yen >= 0),
        unit text NOT NULL CHECK (unit IN ('PER_DAY','PER_MONTH')),
        cap_yen int,
        effective_from date NOT NULL DEFAULT CURRENT_DATE,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        FOREIGN KEY (tenant_id, user_id) REFERENCES users(tenant_id, id) ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE TABLE shift_templates (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        store_id uuid NOT NULL,
        name text NOT NULL,
        items jsonb NOT NULL DEFAULT '[]'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        FOREIGN KEY (tenant_id, store_id) REFERENCES stores(tenant_id, id) ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE TABLE shifts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        store_id uuid NOT NULL,
        user_id uuid,
        position_id uuid,
        start_at timestamptz NOT NULL,
        end_at timestamptz NOT NULL,
        planned_break_min int NOT NULL DEFAULT 0 CHECK (planned_break_min >= 0),
        note text NOT NULL DEFAULT '',
        status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED','CANCELLED','LOCKED')),
        version int NOT NULL DEFAULT 1,
        published_at timestamptz,
        published_version int,
        template_id uuid REFERENCES shift_templates(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CHECK (start_at < end_at),
        FOREIGN KEY (tenant_id, store_id) REFERENCES stores(tenant_id, id) ON DELETE CASCADE,
        EXCLUDE USING gist (
          tenant_id WITH =,
          user_id WITH =,
          tstzrange(start_at, end_at) WITH &&
        ) WHERE (status <> 'CANCELLED' AND user_id IS NOT NULL)
      );
      CREATE INDEX idx_shifts_board ON shifts(tenant_id, store_id, start_at);
    `);

    await queryRunner.query(`
      CREATE TABLE shift_versions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        store_id uuid NOT NULL,
        week_start date NOT NULL,
        snapshot jsonb NOT NULL,
        published_by uuid NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE availability_periods (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        store_id uuid NOT NULL,
        start_date date NOT NULL,
        end_date date NOT NULL,
        deadline_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (store_id, start_date)
      );
      CREATE TABLE availability_entries (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        period_id uuid NOT NULL REFERENCES availability_periods(id) ON DELETE CASCADE,
        user_id uuid NOT NULL,
        date date NOT NULL,
        kind text NOT NULL CHECK (kind IN ('AVAILABLE','PREFERRED','UNAVAILABLE')),
        start_time text NOT NULL,
        end_time text NOT NULL,
        note text NOT NULL DEFAULT '',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (period_id, user_id, date, start_time)
      );
      CREATE TABLE staffing_requirements (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        store_id uuid NOT NULL,
        position_id uuid NOT NULL,
        weekday int NOT NULL CHECK (weekday BETWEEN 0 AND 6),
        hour int NOT NULL CHECK (hour BETWEEN 0 AND 23),
        required_count int NOT NULL CHECK (required_count >= 0),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (tenant_id, store_id, position_id, weekday, hour)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE shift_requests (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        type text NOT NULL CHECK (type IN ('SWAP','GIVE_AWAY','TIME_OFF','PAID_LEAVE','CORRECTION')),
        status text NOT NULL CHECK (status IN ('PENDING_PEER','PENDING_MANAGER','APPROVED','REJECTED','CANCELLED','EXPIRED')),
        requester_id uuid NOT NULL,
        target_user_id uuid,
        shift_id uuid,
        counter_shift_id uuid,
        dates jsonb NOT NULL DEFAULT '[]'::jsonb,
        reason text NOT NULL DEFAULT '',
        manager_id uuid,
        manager_comment text,
        decided_at timestamptz,
        expires_at timestamptz,
        version int NOT NULL DEFAULT 1,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_shift_requests_tenant ON shift_requests(tenant_id, status, created_at DESC);
    `);

    await queryRunner.query(`
      CREATE TABLE attendance_records (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        store_id uuid NOT NULL,
        user_id uuid NOT NULL,
        shift_id uuid,
        business_date date NOT NULL,
        clock_in_at timestamptz NOT NULL,
        clock_out_at timestamptz,
        status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','PENDING_REVIEW','APPROVED','LOCKED')),
        source text NOT NULL DEFAULT 'WEB' CHECK (source IN ('WEB','KIOSK','MANUAL')),
        client_reported_at timestamptz,
        geo_distance_m int,
        flags text[] NOT NULL DEFAULT '{}',
        net_minutes int NOT NULL DEFAULT 0,
        night_minutes int NOT NULL DEFAULT 0,
        ot_minutes int NOT NULL DEFAULT 0,
        version int NOT NULL DEFAULT 1,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CHECK (clock_out_at IS NULL OR clock_out_at > clock_in_at)
      );
      CREATE UNIQUE INDEX one_open_attendance ON attendance_records(tenant_id, user_id) WHERE clock_out_at IS NULL;
      CREATE INDEX idx_attendance_user_date ON attendance_records(tenant_id, user_id, business_date);
      CREATE INDEX idx_attendance_flags_gin ON attendance_records USING gin (flags);
    `);

    await queryRunner.query(`
      CREATE TABLE attendance_breaks (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        attendance_id uuid NOT NULL REFERENCES attendance_records(id) ON DELETE CASCADE,
        start_at timestamptz NOT NULL,
        end_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CHECK (end_at IS NULL OR end_at > start_at)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE idempotency_keys (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        key text NOT NULL,
        endpoint text NOT NULL,
        request_hash text NOT NULL,
        status int NOT NULL DEFAULT 0,
        response jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (tenant_id, key)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE payroll_periods (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        store_id uuid,
        start_date date NOT NULL,
        end_date date NOT NULL,
        pay_date date NOT NULL,
        status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','CONFIRMED','EXPORTED')),
        confirmed_by uuid,
        confirmed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (tenant_id, start_date, store_id)
      );
      CREATE TABLE payroll_summaries (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        period_id uuid NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
        user_id uuid NOT NULL,
        totals jsonb NOT NULL DEFAULT '{}'::jsonb,
        gross_yen bigint NOT NULL DEFAULT 0,
        status text NOT NULL DEFAULT 'DRAFT',
        version int NOT NULL DEFAULT 1,
        calc_hash text NOT NULL DEFAULT '',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (period_id, user_id)
      );
      CREATE TABLE payroll_lines (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        summary_id uuid NOT NULL REFERENCES payroll_summaries(id) ON DELETE CASCADE,
        code text NOT NULL,
        minutes int NOT NULL,
        rate numeric(6,4) NOT NULL,
        amount_yen bigint NOT NULL,
        details jsonb NOT NULL DEFAULT '{}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE leave_grants (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        user_id uuid NOT NULL,
        granted_on date NOT NULL,
        days numeric(5,2) NOT NULL,
        expires_on date NOT NULL,
        source text NOT NULL DEFAULT 'AUTO',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE leave_usages (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        grant_id uuid NOT NULL REFERENCES leave_grants(id) ON DELETE CASCADE,
        request_id uuid,
        used_on date NOT NULL,
        days numeric(5,2) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE law_config (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE,
        key text NOT NULL,
        value jsonb NOT NULL,
        effective_from date NOT NULL,
        source_note text NOT NULL,
        source_url text NOT NULL,
        verified_on date NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (tenant_id, key, effective_from)
      );
      CREATE TABLE holidays (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        date date NOT NULL,
        name_ja text NOT NULL,
        kind text NOT NULL CHECK (kind IN ('NATIONAL','CLOSURE','LEGAL_HOLIDAY')),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE notifications (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        user_id uuid NOT NULL,
        type text NOT NULL,
        params jsonb NOT NULL DEFAULT '{}'::jsonb,
        entity_type text,
        entity_id uuid,
        read_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_notifications_inbox ON notifications(user_id, read_at, created_at DESC);
      CREATE TABLE notification_prefs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        user_id uuid NOT NULL,
        channel text NOT NULL CHECK (channel IN ('IN_APP','EMAIL')),
        type text NOT NULL,
        enabled boolean NOT NULL DEFAULT true,
        quiet_from text,
        quiet_to text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE audit_heads (
        tenant_id uuid PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
        last_seq bigint NOT NULL DEFAULT 0,
        last_hash text NOT NULL
      );
      CREATE TABLE audit_logs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        seq bigint NOT NULL,
        actor_id uuid,
        actor_role text,
        action text NOT NULL,
        entity_type text NOT NULL,
        entity_id text NOT NULL,
        before jsonb,
        after jsonb,
        reason text,
        ip text,
        user_agent text,
        request_id text,
        prev_hash text NOT NULL,
        hash text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (tenant_id, seq)
      );

      CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
      RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'audit_logs is append-only';
      END;
      $$ LANGUAGE plpgsql;

      CREATE TRIGGER trg_audit_logs_immutable
      BEFORE UPDATE OR DELETE ON audit_logs
      FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();
    `);

    await queryRunner.query(`
      CREATE TABLE refresh_tokens (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        user_id uuid NOT NULL,
        family_id uuid NOT NULL,
        token_hash text NOT NULL,
        expires_at timestamptz NOT NULL,
        revoked_at timestamptz,
        replaced_by uuid,
        ip text,
        user_agent text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE invites (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        email text NOT NULL,
        role text NOT NULL,
        store_id uuid NOT NULL,
        payload jsonb NOT NULL DEFAULT '{}'::jsonb,
        token_hash text NOT NULL,
        expires_at timestamptz NOT NULL,
        used_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE calendar_feeds (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        user_id uuid NOT NULL,
        token_hash text NOT NULL,
        revoked_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS prevent_audit_log_mutation;`);
    const tables = [
      'calendar_feeds',
      'invites',
      'refresh_tokens',
      'audit_logs',
      'audit_heads',
      'notification_prefs',
      'notifications',
      'holidays',
      'law_config',
      'leave_usages',
      'leave_grants',
      'payroll_lines',
      'payroll_summaries',
      'payroll_periods',
      'idempotency_keys',
      'attendance_breaks',
      'attendance_records',
      'shift_requests',
      'staffing_requirements',
      'availability_entries',
      'availability_periods',
      'shift_versions',
      'shifts',
      'shift_templates',
      'allowances',
      'wage_rates',
      'user_positions',
      'positions',
      'store_members',
      'users',
      'stores',
      'tenants',
    ];
    for (const t of tables) {
      await queryRunner.query(`DROP TABLE IF EXISTS ${t} CASCADE;`);
    }
  }
}
