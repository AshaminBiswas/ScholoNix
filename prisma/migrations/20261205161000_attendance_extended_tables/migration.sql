-- Extended Attendance Tables (Normalized & Multi-Tenant RLS Protected)
-- Tables: attendance_policy_rules, attendance_role_permissions, attendance_session_notes

CREATE TABLE IF NOT EXISTS "public"."attendance_policy_rules" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "setting_id" UUID NOT NULL,
  "attendance_method" VARCHAR(30) NOT NULL DEFAULT 'MANUAL',
  "working_days_json" JSONB NOT NULL DEFAULT '["Mon","Tue","Wed","Thu","Fri"]'::jsonb,
  "working_days_in_month" INTEGER NOT NULL DEFAULT 22,
  "exclude_holidays" BOOLEAN NOT NULL DEFAULT true,
  "exclude_non_working_days" BOOLEAN NOT NULL DEFAULT true,
  "late_threshold_minutes" INTEGER NOT NULL DEFAULT 10,
  "early_departure_minutes" INTEGER NOT NULL DEFAULT 10,
  "absent_after_minutes" INTEGER NOT NULL DEFAULT 30,
  "minimum_attendance_pct" INTEGER NOT NULL DEFAULT 75,
  "parent_visibility_json" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "notifications_json" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "integrations_json" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "audit_enabled" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "attendance_policy_rules_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "attendance_policy_rules_school_id_key" ON "public"."attendance_policy_rules" ("school_id");
CREATE UNIQUE INDEX IF NOT EXISTS "attendance_policy_rules_setting_id_key" ON "public"."attendance_policy_rules" ("setting_id");
CREATE INDEX IF NOT EXISTS "attendance_policy_rules_school_id_setting_id_idx" ON "public"."attendance_policy_rules" ("school_id", "setting_id");

DO $$ BEGIN
  ALTER TABLE "public"."attendance_policy_rules"
    ADD CONSTRAINT "attendance_policy_rules_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "public"."attendance_policy_rules"
    ADD CONSTRAINT "attendance_policy_rules_setting_id_fkey"
    FOREIGN KEY ("setting_id") REFERENCES "public"."attendance_settings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "public"."attendance_policy_rules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."attendance_policy_rules" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."attendance_policy_rules";
CREATE POLICY "tenant_isolation_policy" ON "public"."attendance_policy_rules"
  USING ("school_id"::text = current_setting('app.current_school_id', true))
  WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true));

CREATE TABLE IF NOT EXISTS "public"."attendance_role_permissions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "setting_id" UUID NOT NULL,
  "role_name" VARCHAR(40) NOT NULL,
  "can_mark" BOOLEAN NOT NULL DEFAULT false,
  "can_edit" BOOLEAN NOT NULL DEFAULT false,
  "can_approve" BOOLEAN NOT NULL DEFAULT false,
  "can_view_reports" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "attendance_role_permissions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "attendance_role_permissions_school_id_role_name_key" ON "public"."attendance_role_permissions" ("school_id", "role_name");
CREATE INDEX IF NOT EXISTS "attendance_role_permissions_school_id_setting_id_idx" ON "public"."attendance_role_permissions" ("school_id", "setting_id");

DO $$ BEGIN
  ALTER TABLE "public"."attendance_role_permissions"
    ADD CONSTRAINT "attendance_role_permissions_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "public"."attendance_role_permissions"
    ADD CONSTRAINT "attendance_role_permissions_setting_id_fkey"
    FOREIGN KEY ("setting_id") REFERENCES "public"."attendance_settings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "public"."attendance_role_permissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."attendance_role_permissions" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."attendance_role_permissions";
CREATE POLICY "tenant_isolation_policy" ON "public"."attendance_role_permissions"
  USING ("school_id"::text = current_setting('app.current_school_id', true))
  WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true));

CREATE TABLE IF NOT EXISTS "public"."attendance_session_notes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "session_id" UUID NOT NULL,
  "notes" VARCHAR(250) NOT NULL,
  "updated_by_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "attendance_session_notes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "attendance_session_notes_session_id_key" ON "public"."attendance_session_notes" ("session_id");
CREATE INDEX IF NOT EXISTS "attendance_session_notes_school_id_session_id_idx" ON "public"."attendance_session_notes" ("school_id", "session_id");

DO $$ BEGIN
  ALTER TABLE "public"."attendance_session_notes"
    ADD CONSTRAINT "attendance_session_notes_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "public"."attendance_session_notes"
    ADD CONSTRAINT "attendance_session_notes_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "public"."attendance_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "public"."attendance_session_notes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."attendance_session_notes" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."attendance_session_notes";
CREATE POLICY "tenant_isolation_policy" ON "public"."attendance_session_notes"
  USING ("school_id"::text = current_setting('app.current_school_id', true))
  WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true));
