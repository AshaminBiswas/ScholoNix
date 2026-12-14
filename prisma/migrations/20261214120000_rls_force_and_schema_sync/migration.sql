-- Sync missing schema tables/columns and enforce PostgreSQL RLS consistently.
-- 1. Idempotent column sync
ALTER TABLE "public"."schools"
  ADD COLUMN IF NOT EXISTS "grace_period_ends_at" TIMESTAMPTZ(6);

-- 2. Missing school_event_winners & school_event_volunteers tables from Prisma schema
CREATE TABLE IF NOT EXISTS "public"."school_event_winners" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "event_id" UUID NOT NULL,
  "competition_id" UUID,
  "student_id" UUID,
  "winner_name" VARCHAR(150) NOT NULL,
  "class_name" VARCHAR(60),
  "house_or_team" VARCHAR(80),
  "position" VARCHAR(20) NOT NULL DEFAULT '1ST',
  "award_title" VARCHAR(120),
  "score_points" INTEGER NOT NULL DEFAULT 0,
  "is_published" BOOLEAN NOT NULL DEFAULT false,
  "remarks" VARCHAR(255),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "school_event_winners_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "school_event_winners_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "school_event_winners_event_id_fkey"
    FOREIGN KEY ("event_id") REFERENCES "public"."school_events"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "school_event_winners_competition_id_fkey"
    FOREIGN KEY ("competition_id") REFERENCES "public"."school_event_competitions"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "school_event_winners_student_id_fkey"
    FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "school_event_winners_school_id_event_id_is_published_idx"
  ON "public"."school_event_winners" ("school_id", "event_id", "is_published");
CREATE INDEX IF NOT EXISTS "school_event_winners_school_id_competition_id_position_idx"
  ON "public"."school_event_winners" ("school_id", "competition_id", "position");

CREATE TABLE IF NOT EXISTS "public"."school_event_volunteers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "event_id" UUID NOT NULL,
  "volunteer_name" VARCHAR(150) NOT NULL,
  "role" VARCHAR(30) NOT NULL DEFAULT 'TEACHER',
  "duty_title" VARCHAR(120) NOT NULL,
  "assigned_venue" VARCHAR(120),
  "shift_time" VARCHAR(60),
  "contact_phone" VARCHAR(30),
  "status" VARCHAR(20) NOT NULL DEFAULT 'ASSIGNED',
  "notes" VARCHAR(255),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "school_event_volunteers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "school_event_volunteers_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "school_event_volunteers_event_id_fkey"
    FOREIGN KEY ("event_id") REFERENCES "public"."school_events"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "school_event_volunteers_school_id_event_id_status_idx"
  ON "public"."school_event_volunteers" ("school_id", "event_id", "status");

-- 3. Enforce ENABLE + FORCE ROW LEVEL SECURITY across strictly tenant-owned tables
--    and upgrade string-cast (::text) RLS policies to UUID index-safe expressions.
DO $$
DECLARE
  rec RECORD;
  pol RECORD;
  has_pol BOOLEAN;
BEGIN
  FOR rec IN
    SELECT DISTINCT c.table_name
    FROM information_schema.columns c
    JOIN information_schema.tables t
      ON t.table_schema = c.table_schema
     AND t.table_name = c.table_name
    WHERE c.table_schema = 'public'
      AND t.table_type = 'BASE TABLE'
      AND c.column_name = 'school_id'
      AND c.table_name NOT IN (
        'users',
        'audit_logs',
        'platform_support_tickets',
        'platform_coupon_redemptions',
        'billing_webhook_events',
        'platform_subscription_invoices'
      )
  LOOP
    EXECUTE format('ALTER TABLE "public".%I ENABLE ROW LEVEL SECURITY;', rec.table_name);
    EXECUTE format('ALTER TABLE "public".%I FORCE ROW LEVEL SECURITY;', rec.table_name);

    -- Drop any policy using school_id::text so it can be replaced with native UUID comparison
    FOR pol IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = rec.table_name
        AND (COALESCE(qual, '') ILIKE '%::text%' OR COALESCE(with_check, '') ILIKE '%::text%')
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON "public".%I;', pol.policyname, rec.table_name);
    END LOOP;

    SELECT EXISTS (
      SELECT 1
      FROM pg_policies
      WHERE schemaname = 'public' AND tablename = rec.table_name
    ) INTO has_pol;

    IF NOT has_pol THEN
      EXECUTE format(
        'CREATE POLICY "tenant_isolation_policy" ON "public".%I
           USING (
             "school_id" = NULLIF(current_setting(''app.current_school_id'', true), '''')::uuid
             OR COALESCE(current_setting(''app.platform_admin'', true), '''') = ''true''
           )
           WITH CHECK (
             "school_id" = NULLIF(current_setting(''app.current_school_id'', true), '''')::uuid
             OR COALESCE(current_setting(''app.platform_admin'', true), '''') = ''true''
           );',
        rec.table_name
      );
    END IF;
  END LOOP;
END $$;

-- 4. Enable RLS (non-forced for table-owner auth/audit/billing lookup compatibility;
--    restricts non-owner SQL roles cleanly).
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN SELECT unnest(ARRAY['users', 'audit_logs', 'billing_webhook_events'])
  LOOP
    IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE "public".%I ENABLE ROW LEVEL SECURITY;', tbl);
      EXECUTE format('DROP POLICY IF EXISTS "tenant_or_platform_policy" ON "public".%I;', tbl);
      EXECUTE format(
        'CREATE POLICY "tenant_or_platform_policy" ON "public".%I
           USING (
             COALESCE(current_setting(''app.platform_admin'', true), '''') = ''true''
             OR ("school_id" IS NOT NULL AND "school_id" = NULLIF(current_setting(''app.current_school_id'', true), '''')::uuid)
           )
           WITH CHECK (
             COALESCE(current_setting(''app.platform_admin'', true), '''') = ''true''
             OR ("school_id" IS NOT NULL AND "school_id" = NULLIF(current_setting(''app.current_school_id'', true), '''')::uuid)
           );',
        tbl
      );
    END IF;
  END LOOP;
END $$;
