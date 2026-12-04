-- Normalized School Events Suite (8 Tenant-Scoped Tables + Strict PostgreSQL RLS)
-- Linked to schools, school_calendar_events, school_rooms, and students via foreign keys.

-- 1. School Event Categories
CREATE TABLE IF NOT EXISTS "school_event_categories" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "description" VARCHAR(240) NOT NULL DEFAULT '',
  "color" VARCHAR(24) NOT NULL DEFAULT 'violet',
  "icon" VARCHAR(40) NOT NULL DEFAULT 'Calendar',
  "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "school_event_categories_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "school_event_categories_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "school_event_categories_school_name_key" UNIQUE ("school_id", "name")
);
CREATE INDEX IF NOT EXISTS "idx_school_event_categories_status" ON "school_event_categories"("school_id", "status");

-- 2. School Events Master Table
CREATE TABLE IF NOT EXISTS "school_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "category_id" UUID,
  "calendar_event_id" UUID,
  "room_id" UUID,
  "academic_year" VARCHAR(30) NOT NULL DEFAULT '2026 – 2027',
  "title" VARCHAR(160) NOT NULL,
  "category_name" VARCHAR(80) NOT NULL DEFAULT 'Academic',
  "event_type" VARCHAR(30) NOT NULL DEFAULT 'SCHOOL_EVENT',
  "start_date" DATE NOT NULL,
  "end_date" DATE NOT NULL,
  "start_time" VARCHAR(10),
  "end_time" VARCHAR(10),
  "is_all_day" BOOLEAN NOT NULL DEFAULT false,
  "venue_name" VARCHAR(160),
  "class_scope" VARCHAR(160),
  "audience_roles" TEXT[] NOT NULL DEFAULT ARRAY['ALL'],
  "organizer_name" VARCHAR(150),
  "max_capacity" INTEGER,
  "expected_participants" INTEGER NOT NULL DEFAULT 0,
  "budget_paise" INTEGER NOT NULL DEFAULT 0,
  "banner_theme" VARCHAR(40) NOT NULL DEFAULT 'violet',
  "is_featured" BOOLEAN NOT NULL DEFAULT false,
  "sync_to_calendar" BOOLEAN NOT NULL DEFAULT true,
  "status" VARCHAR(20) NOT NULL DEFAULT 'UPCOMING',
  "description" TEXT,
  "created_by_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "school_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "school_events_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "school_events_category_fkey" FOREIGN KEY ("category_id") REFERENCES "school_event_categories"("id") ON DELETE SET NULL,
  CONSTRAINT "school_events_cal_event_fkey" FOREIGN KEY ("calendar_event_id") REFERENCES "school_calendar_events"("id") ON DELETE SET NULL,
  CONSTRAINT "school_events_room_fkey" FOREIGN KEY ("room_id") REFERENCES "school_rooms"("id") ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS "idx_school_events_year_date" ON "school_events"("school_id", "academic_year", "start_date");
CREATE INDEX IF NOT EXISTS "idx_school_events_status_date" ON "school_events"("school_id", "status", "start_date");
CREATE INDEX IF NOT EXISTS "idx_school_events_category" ON "school_events"("school_id", "category_name");

-- 3. Event Schedules (Program Agenda / Sub-sessions)
CREATE TABLE IF NOT EXISTS "school_event_schedules" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "event_id" UUID NOT NULL,
  "session_title" VARCHAR(160) NOT NULL,
  "schedule_date" DATE NOT NULL,
  "start_time" VARCHAR(10) NOT NULL,
  "end_time" VARCHAR(10) NOT NULL,
  "venue_name" VARCHAR(160),
  "coordinator_name" VARCHAR(150),
  "status" VARCHAR(20) NOT NULL DEFAULT 'SCHEDULED',
  "notes" VARCHAR(400),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "school_event_schedules_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "school_event_schedules_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "school_event_schedules_event_fkey" FOREIGN KEY ("event_id") REFERENCES "school_events"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "idx_school_event_schedules_lookup" ON "school_event_schedules"("school_id", "event_id", "schedule_date");

-- 4. Event Participants & Check-in Roster
CREATE TABLE IF NOT EXISTS "school_event_participants" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "event_id" UUID NOT NULL,
  "student_id" UUID,
  "participant_name" VARCHAR(150) NOT NULL,
  "role" VARCHAR(30) NOT NULL DEFAULT 'STUDENT',
  "class_name" VARCHAR(60),
  "house_or_team" VARCHAR(80),
  "attendance_status" VARCHAR(20) NOT NULL DEFAULT 'REGISTERED',
  "remarks" VARCHAR(255),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "school_event_participants_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "school_event_participants_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "school_event_participants_event_fkey" FOREIGN KEY ("event_id") REFERENCES "school_events"("id") ON DELETE CASCADE,
  CONSTRAINT "school_event_participants_student_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS "idx_school_event_participants_event" ON "school_event_participants"("school_id", "event_id", "role");
CREATE INDEX IF NOT EXISTS "idx_school_event_participants_student" ON "school_event_participants"("school_id", "student_id");

-- 5. Teams & Competitions Leaderboard
CREATE TABLE IF NOT EXISTS "school_event_competitions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "event_id" UUID,
  "name" VARCHAR(160) NOT NULL,
  "competition_type" VARCHAR(40) NOT NULL DEFAULT 'INTER_HOUSE',
  "team_name" VARCHAR(100),
  "house_name" VARCHAR(80),
  "category_tier" VARCHAR(60),
  "judge_name" VARCHAR(150),
  "winner_name" VARCHAR(150),
  "score_points" INTEGER NOT NULL DEFAULT 0,
  "status" VARCHAR(20) NOT NULL DEFAULT 'UPCOMING',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "school_event_competitions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "school_event_competitions_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "school_event_competitions_event_fkey" FOREIGN KEY ("event_id") REFERENCES "school_events"("id") ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS "idx_school_event_competitions_lookup" ON "school_event_competitions"("school_id", "event_id", "status");
CREATE INDEX IF NOT EXISTS "idx_school_event_competitions_house" ON "school_event_competitions"("school_id", "house_name");

-- 6. Event Venues & Campus Resources
CREATE TABLE IF NOT EXISTS "school_event_venues" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "room_id" UUID,
  "event_id" UUID,
  "name" VARCHAR(140) NOT NULL,
  "venue_type" VARCHAR(40) NOT NULL DEFAULT 'Ground',
  "capacity" INTEGER NOT NULL DEFAULT 100,
  "location" VARCHAR(140) NOT NULL DEFAULT 'Main Campus',
  "resources_summary" VARCHAR(300),
  "booking_date" DATE,
  "booking_slot" VARCHAR(60),
  "status" VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "school_event_venues_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "school_event_venues_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "school_event_venues_room_fkey" FOREIGN KEY ("room_id") REFERENCES "school_rooms"("id") ON DELETE SET NULL,
  CONSTRAINT "school_event_venues_event_fkey" FOREIGN KEY ("event_id") REFERENCES "school_events"("id") ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS "idx_school_event_venues_lookup" ON "school_event_venues"("school_id", "status", "booking_date");

-- 7. Event Expenses & Budget Ledger (minor units / paise)
CREATE TABLE IF NOT EXISTS "school_event_expenses" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "event_id" UUID,
  "title" VARCHAR(160) NOT NULL,
  "expense_category" VARCHAR(60) NOT NULL DEFAULT 'Stage & Decor',
  "vendor_name" VARCHAR(140),
  "amount_paise" INTEGER NOT NULL DEFAULT 0,
  "expense_date" DATE NOT NULL,
  "payment_status" VARCHAR(20) NOT NULL DEFAULT 'PLANNED',
  "notes" VARCHAR(255),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "school_event_expenses_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "school_event_expenses_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "school_event_expenses_event_fkey" FOREIGN KEY ("event_id") REFERENCES "school_events"("id") ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS "idx_school_event_expenses_lookup" ON "school_event_expenses"("school_id", "event_id", "payment_status");
CREATE INDEX IF NOT EXISTS "idx_school_event_expenses_date" ON "school_event_expenses"("school_id", "expense_date");

-- 8. School Event Module Settings
CREATE TABLE IF NOT EXISTS "school_event_settings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "auto_sync_calendar" BOOLEAN NOT NULL DEFAULT true,
  "allow_class_wise_events" BOOLEAN NOT NULL DEFAULT true,
  "require_approval" BOOLEAN NOT NULL DEFAULT false,
  "lock_completed_events" BOOLEAN NOT NULL DEFAULT false,
  "enable_competitions" BOOLEAN NOT NULL DEFAULT true,
  "enable_budget_tracking" BOOLEAN NOT NULL DEFAULT true,
  "default_currency" VARCHAR(8) NOT NULL DEFAULT 'INR',
  "notify_students" BOOLEAN NOT NULL DEFAULT true,
  "notify_parents" BOOLEAN NOT NULL DEFAULT true,
  "notify_teachers" BOOLEAN NOT NULL DEFAULT true,
  "notify_via_email" BOOLEAN NOT NULL DEFAULT true,
  "notify_via_in_app" BOOLEAN NOT NULL DEFAULT true,
  "notify_via_sms" BOOLEAN NOT NULL DEFAULT false,
  "extended_config" JSONB,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "school_event_settings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "school_event_settings_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "school_event_settings_school_key" UNIQUE ("school_id")
);

-- Strict Multi-Tenant PostgreSQL Row-Level Security (RLS)
DO $$
DECLARE
  tbl TEXT;
  policy_exists BOOLEAN;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY[
      'school_event_categories',
      'school_events',
      'school_event_schedules',
      'school_event_participants',
      'school_event_competitions',
      'school_event_venues',
      'school_event_expenses',
      'school_event_settings'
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
