-- Scalable Class/Subject & Day-Start Attendance + Calendar Suite Migration (Idempotent & Supabase-safe)

CREATE TABLE IF NOT EXISTS "attendance_settings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "attendance_mode" VARCHAR(30) NOT NULL DEFAULT 'BOTH',
  "school_timezone" VARCHAR(60) NOT NULL DEFAULT 'Asia/Kolkata',
  "require_reason_on_edit" BOOLEAN NOT NULL DEFAULT true,
  "allow_teacher_all_classes" BOOLEAN NOT NULL DEFAULT false,
  "lock_after_days" INTEGER NOT NULL DEFAULT 7,
  "calendar_feed_token" VARCHAR(80) NOT NULL DEFAULT gen_random_uuid()::text,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "attendance_settings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "att_settings_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "att_settings_school_unique" UNIQUE ("school_id")
);

CREATE TABLE IF NOT EXISTS "attendance_sessions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "academic_year" VARCHAR(30) NOT NULL,
  "attendance_date" DATE NOT NULL,
  "mode" VARCHAR(30) NOT NULL DEFAULT 'DAILY_START',
  "class_name" VARCHAR(60) NOT NULL,
  "section_name" VARCHAR(20) NOT NULL DEFAULT 'A',
  "subject_name" VARCHAR(120) NOT NULL DEFAULT 'DAY_START',
  "period_label" VARCHAR(30) NOT NULL DEFAULT 'DAY',
  "teacher_profile_id" UUID,
  "teacher_name" VARCHAR(150),
  "marked_by_id" UUID,
  "marked_by_name" VARCHAR(150) NOT NULL,
  "total_students" INTEGER NOT NULL DEFAULT 0,
  "present_count" INTEGER NOT NULL DEFAULT 0,
  "absent_count" INTEGER NOT NULL DEFAULT 0,
  "late_count" INTEGER NOT NULL DEFAULT 0,
  "leave_count" INTEGER NOT NULL DEFAULT 0,
  "status" VARCHAR(20) NOT NULL DEFAULT 'SUBMITTED',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "attendance_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "att_sess_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "att_sess_unique_key" UNIQUE ("school_id", "academic_year", "attendance_date", "class_name", "section_name", "subject_name", "period_label")
);
CREATE INDEX IF NOT EXISTS "idx_att_sess_date_class" ON "attendance_sessions"("school_id", "attendance_date", "class_name", "section_name");
CREATE INDEX IF NOT EXISTS "idx_att_sess_teacher" ON "attendance_sessions"("school_id", "teacher_profile_id", "attendance_date");

CREATE TABLE IF NOT EXISTS "attendance_entries" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "session_id" UUID NOT NULL,
  "student_id" UUID NOT NULL,
  "student_name" VARCHAR(200) NOT NULL,
  "admission_number" VARCHAR(40) NOT NULL,
  "roll_number" VARCHAR(30),
  "status" VARCHAR(25) NOT NULL DEFAULT 'PRESENT',
  "remarks" VARCHAR(255),
  "marked_by_name" VARCHAR(150) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "attendance_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "att_ent_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "att_ent_sess_fkey" FOREIGN KEY ("session_id") REFERENCES "attendance_sessions"("id") ON DELETE CASCADE,
  CONSTRAINT "att_ent_unique_sess_student" UNIQUE ("school_id", "session_id", "student_id")
);
CREATE INDEX IF NOT EXISTS "idx_att_ent_student" ON "attendance_entries"("school_id", "student_id");

CREATE TABLE IF NOT EXISTS "attendance_correction_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "session_id" UUID NOT NULL,
  "entry_id" UUID NOT NULL,
  "student_id" UUID NOT NULL,
  "student_name" VARCHAR(200) NOT NULL,
  "attendance_date" DATE NOT NULL,
  "previous_status" VARCHAR(25) NOT NULL,
  "new_status" VARCHAR(25) NOT NULL,
  "reason" VARCHAR(400) NOT NULL,
  "corrected_by_id" UUID,
  "corrected_by_name" VARCHAR(150) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "attendance_correction_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "att_corr_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "att_corr_sess_fkey" FOREIGN KEY ("session_id") REFERENCES "attendance_sessions"("id") ON DELETE CASCADE,
  CONSTRAINT "att_corr_ent_fkey" FOREIGN KEY ("entry_id") REFERENCES "attendance_entries"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "idx_att_corr_date" ON "attendance_correction_logs"("school_id", "attendance_date");
CREATE INDEX IF NOT EXISTS "idx_att_corr_sess" ON "attendance_correction_logs"("school_id", "session_id");

CREATE TABLE IF NOT EXISTS "school_calendar_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "event_type" VARCHAR(30) NOT NULL DEFAULT 'ACADEMIC',
  "start_date" DATE NOT NULL,
  "end_date" DATE NOT NULL,
  "is_all_day" BOOLEAN NOT NULL DEFAULT true,
  "start_time" VARCHAR(10),
  "end_time" VARCHAR(10),
  "description" TEXT,
  "class_scope" VARCHAR(120),
  "google_event_id" VARCHAR(255),
  "sync_status" VARCHAR(30) NOT NULL DEFAULT 'ICS_READY',
  "created_by_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "school_calendar_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cal_evt_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "idx_cal_evt_dates" ON "school_calendar_events"("school_id", "start_date", "end_date");
CREATE INDEX IF NOT EXISTS "idx_cal_evt_type" ON "school_calendar_events"("school_id", "event_type");

-- Tenant Isolation RLS (Idempotent, DROP-free)
DO $$
DECLARE
  tbl TEXT;
  policy_exists BOOLEAN;
  tables TEXT[] := ARRAY[
    'attendance_settings',
    'attendance_sessions',
    'attendance_entries',
    'attendance_correction_logs',
    'school_calendar_events'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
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
