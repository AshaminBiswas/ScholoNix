-- Separate Normalized Relational Tables for Timetable Details + Strict Tenant RLS
-- Linked to schools, timetable_settings, and academic_classes via foreign keys.

-- 1. Timetable Periods & Break/Lunch Windows
CREATE TABLE IF NOT EXISTS "timetable_periods" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "setting_id" UUID NOT NULL,
  "academic_year" VARCHAR(30) NOT NULL,
  "client_item_id" VARCHAR(80) NOT NULL,
  "name" VARCHAR(60) NOT NULL,
  "start_time" VARCHAR(10) NOT NULL,
  "end_time" VARCHAR(10) NOT NULL,
  "duration_minutes" INTEGER NOT NULL,
  "period_type" VARCHAR(20) NOT NULL DEFAULT 'Academic',
  "applies_to" VARCHAR(80),
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "is_enabled" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "timetable_periods_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "timetable_periods_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "timetable_periods_setting_fkey" FOREIGN KEY ("setting_id") REFERENCES "timetable_settings"("id") ON DELETE CASCADE,
  CONSTRAINT "timetable_periods_unique_order" UNIQUE ("setting_id", "sort_order")
);

CREATE INDEX IF NOT EXISTS "idx_timetable_periods_lookup" ON "timetable_periods"("school_id", "academic_year");

-- 2. Class-Specific Working Days Rules
CREATE TABLE IF NOT EXISTS "timetable_class_working_days" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "setting_id" UUID NOT NULL,
  "class_id" UUID,
  "academic_year" VARCHAR(30) NOT NULL,
  "client_rule_id" VARCHAR(80) NOT NULL,
  "class_name" VARCHAR(80) NOT NULL,
  "section_label" VARCHAR(60) NOT NULL,
  "working_weekdays" TEXT[] NOT NULL DEFAULT ARRAY['MON','TUE','WED','THU','FRI','SAT'],
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "timetable_class_working_days_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "timetable_class_working_days_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "timetable_class_working_days_setting_fkey" FOREIGN KEY ("setting_id") REFERENCES "timetable_settings"("id") ON DELETE CASCADE,
  CONSTRAINT "timetable_class_working_days_class_fkey" FOREIGN KEY ("class_id") REFERENCES "academic_classes"("id") ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS "idx_timetable_class_wd_lookup" ON "timetable_class_working_days"("school_id", "academic_year");

-- 3. Public / Additional Holidays
CREATE TABLE IF NOT EXISTS "timetable_holidays" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "setting_id" UUID NOT NULL,
  "academic_year" VARCHAR(30) NOT NULL,
  "client_holiday_id" VARCHAR(80) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "holiday_date" VARCHAR(30) NOT NULL,
  "holiday_type" VARCHAR(30) NOT NULL DEFAULT 'National',
  "applies_to" VARCHAR(80) NOT NULL DEFAULT 'All Classes',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "timetable_holidays_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "timetable_holidays_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "timetable_holidays_setting_fkey" FOREIGN KEY ("setting_id") REFERENCES "timetable_settings"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_timetable_holidays_lookup" ON "timetable_holidays"("school_id", "academic_year");

-- 4. Custom Timetable Rules
CREATE TABLE IF NOT EXISTS "timetable_custom_rules" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "setting_id" UUID NOT NULL,
  "academic_year" VARCHAR(30) NOT NULL,
  "client_rule_id" VARCHAR(80) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "description" VARCHAR(240) NOT NULL DEFAULT '',
  "is_enabled" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "timetable_custom_rules_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "timetable_custom_rules_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "timetable_custom_rules_setting_fkey" FOREIGN KEY ("setting_id") REFERENCES "timetable_settings"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_timetable_custom_rules_lookup" ON "timetable_custom_rules"("school_id", "academic_year");

-- 5. Strict Multi-Tenant PostgreSQL Row-Level Security (RLS)
DO $$
DECLARE
  tbl TEXT;
  policy_exists BOOLEAN;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY[
      'timetable_periods',
      'timetable_class_working_days',
      'timetable_holidays',
      'timetable_custom_rules'
    ])
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    SELECT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = tbl AND policyname = 'tenant_isolation_policy'
    ) INTO policy_exists;
    IF NOT policy_exists THEN
      EXECUTE format(
        'CREATE POLICY tenant_isolation_policy ON %I USING (
          school_id = NULLIF(current_setting(''app.current_school_id'', true), '''')::uuid
          OR COALESCE(current_setting(''app.platform_admin'', true), '''') = ''true''
        ) WITH CHECK (
          school_id = NULLIF(current_setting(''app.current_school_id'', true), '''')::uuid
          OR COALESCE(current_setting(''app.platform_admin'', true), '''') = ''true''
        )',
        tbl
      );
    END IF;
  END LOOP;
END $$;
