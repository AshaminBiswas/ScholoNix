-- Normalized Examinations & Results Tables (Multi-Tenant RLS Protected)
-- Tables: exams, exam_timetable_papers, exam_mark_entries, exam_grading_scales, exam_settings, exam_audit_logs

CREATE TABLE IF NOT EXISTS "public"."exams" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "title" VARCHAR(120) NOT NULL,
  "exam_type" VARCHAR(30) NOT NULL DEFAULT 'TERM_EXAM',
  "academic_year" VARCHAR(32) NOT NULL,
  "term" VARCHAR(64) NOT NULL,
  "class_scope" VARCHAR(64) NOT NULL DEFAULT 'ALL',
  "start_date" VARCHAR(10) NOT NULL,
  "end_date" VARCHAR(10) NOT NULL,
  "description" VARCHAR(400),
  "status" VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
  "published_at" TIMESTAMPTZ(6),
  "published_by_name" VARCHAR(150),
  "created_by_name" VARCHAR(150) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "exams_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "exams_school_id_academic_year_start_date_idx" ON "public"."exams" ("school_id", "academic_year", "start_date");
CREATE INDEX IF NOT EXISTS "exams_school_id_status_idx" ON "public"."exams" ("school_id", "status");

DO $$ BEGIN
  ALTER TABLE "public"."exams"
    ADD CONSTRAINT "exams_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "public"."exams" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."exams" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."exams";
CREATE POLICY "tenant_isolation_policy" ON "public"."exams"
  USING ("school_id"::text = current_setting('app.current_school_id', true))
  WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true));

CREATE TABLE IF NOT EXISTS "public"."exam_timetable_papers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "exam_id" UUID NOT NULL,
  "class_name" VARCHAR(64) NOT NULL,
  "section_name" VARCHAR(32) NOT NULL DEFAULT 'ALL',
  "subject_name" VARCHAR(80) NOT NULL,
  "exam_date" VARCHAR(10) NOT NULL,
  "start_time" VARCHAR(10) NOT NULL,
  "end_time" VARCHAR(10) NOT NULL,
  "room_name" VARCHAR(64),
  "max_marks" DOUBLE PRECISION NOT NULL,
  "passing_marks" DOUBLE PRECISION NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "exam_timetable_papers_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "exam_timetable_papers_school_id_exam_id_exam_date_idx" ON "public"."exam_timetable_papers" ("school_id", "exam_id", "exam_date");
CREATE INDEX IF NOT EXISTS "exam_timetable_papers_school_id_class_name_section_name_idx" ON "public"."exam_timetable_papers" ("school_id", "class_name", "section_name");

DO $$ BEGIN
  ALTER TABLE "public"."exam_timetable_papers"
    ADD CONSTRAINT "exam_timetable_papers_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "public"."exam_timetable_papers"
    ADD CONSTRAINT "exam_timetable_papers_exam_id_fkey"
    FOREIGN KEY ("exam_id") REFERENCES "public"."exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "public"."exam_timetable_papers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."exam_timetable_papers" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."exam_timetable_papers";
CREATE POLICY "tenant_isolation_policy" ON "public"."exam_timetable_papers"
  USING ("school_id"::text = current_setting('app.current_school_id', true))
  WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true));

CREATE TABLE IF NOT EXISTS "public"."exam_mark_entries" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "exam_id" UUID NOT NULL,
  "paper_id" UUID NOT NULL,
  "student_id" UUID NOT NULL,
  "student_name" VARCHAR(200) NOT NULL,
  "admission_number" VARCHAR(40) NOT NULL,
  "class_name" VARCHAR(64) NOT NULL,
  "section_name" VARCHAR(32) NOT NULL,
  "subject_name" VARCHAR(80) NOT NULL,
  "max_marks" DOUBLE PRECISION NOT NULL,
  "passing_marks" DOUBLE PRECISION NOT NULL,
  "marks_obtained" DOUBLE PRECISION,
  "is_absent" BOOLEAN NOT NULL DEFAULT false,
  "remarks" VARCHAR(240),
  "updated_by_name" VARCHAR(150) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "exam_mark_entries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "exam_mark_entries_school_id_paper_id_student_id_key" ON "public"."exam_mark_entries" ("school_id", "paper_id", "student_id");
CREATE INDEX IF NOT EXISTS "exam_mark_entries_school_id_exam_id_student_id_idx" ON "public"."exam_mark_entries" ("school_id", "exam_id", "student_id");
CREATE INDEX IF NOT EXISTS "exam_mark_entries_school_id_student_id_idx" ON "public"."exam_mark_entries" ("school_id", "student_id");

DO $$ BEGIN
  ALTER TABLE "public"."exam_mark_entries"
    ADD CONSTRAINT "exam_mark_entries_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "public"."exam_mark_entries"
    ADD CONSTRAINT "exam_mark_entries_exam_id_fkey"
    FOREIGN KEY ("exam_id") REFERENCES "public"."exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "public"."exam_mark_entries"
    ADD CONSTRAINT "exam_mark_entries_paper_id_fkey"
    FOREIGN KEY ("paper_id") REFERENCES "public"."exam_timetable_papers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "public"."exam_mark_entries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."exam_mark_entries" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."exam_mark_entries";
CREATE POLICY "tenant_isolation_policy" ON "public"."exam_mark_entries"
  USING ("school_id"::text = current_setting('app.current_school_id', true))
  WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true));

CREATE TABLE IF NOT EXISTS "public"."exam_grading_scales" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "rounding_mode" VARCHAR(20) NOT NULL DEFAULT 'NEAREST',
  "overall_pass_percentage" DOUBLE PRECISION NOT NULL DEFAULT 33,
  "bands_json" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "updated_by_name" VARCHAR(150) NOT NULL DEFAULT 'System',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "exam_grading_scales_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "exam_grading_scales_school_id_key" ON "public"."exam_grading_scales" ("school_id");

DO $$ BEGIN
  ALTER TABLE "public"."exam_grading_scales"
    ADD CONSTRAINT "exam_grading_scales_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "public"."exam_grading_scales" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."exam_grading_scales" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."exam_grading_scales";
CREATE POLICY "tenant_isolation_policy" ON "public"."exam_grading_scales"
  USING ("school_id"::text = current_setting('app.current_school_id', true))
  WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true));

CREATE TABLE IF NOT EXISTS "public"."exam_settings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "allow_teacher_marks_entry" BOOLEAN NOT NULL DEFAULT true,
  "require_approval_before_publish" BOOLEAN NOT NULL DEFAULT true,
  "lock_marks_after_publish" BOOLEAN NOT NULL DEFAULT true,
  "show_rank_on_report_card" BOOLEAN NOT NULL DEFAULT true,
  "show_class_average" BOOLEAN NOT NULL DEFAULT true,
  "notify_parents_on_publish" BOOLEAN NOT NULL DEFAULT true,
  "updated_by_name" VARCHAR(150) NOT NULL DEFAULT 'System',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "exam_settings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "exam_settings_school_id_key" ON "public"."exam_settings" ("school_id");

DO $$ BEGIN
  ALTER TABLE "public"."exam_settings"
    ADD CONSTRAINT "exam_settings_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "public"."exam_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."exam_settings" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."exam_settings";
CREATE POLICY "tenant_isolation_policy" ON "public"."exam_settings"
  USING ("school_id"::text = current_setting('app.current_school_id', true))
  WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true));

CREATE TABLE IF NOT EXISTS "public"."exam_audit_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "exam_id" UUID NOT NULL,
  "paper_id" UUID NOT NULL,
  "subject_name" VARCHAR(80) NOT NULL,
  "student_id" UUID NOT NULL,
  "student_name" VARCHAR(200) NOT NULL,
  "previous_marks" DOUBLE PRECISION,
  "next_marks" DOUBLE PRECISION,
  "previous_absent" BOOLEAN NOT NULL DEFAULT false,
  "next_absent" BOOLEAN NOT NULL DEFAULT false,
  "changed_by_name" VARCHAR(150) NOT NULL,
  "reason" VARCHAR(240),
  "changed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "exam_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "exam_audit_logs_school_id_exam_id_changed_at_idx" ON "public"."exam_audit_logs" ("school_id", "exam_id", "changed_at");
CREATE INDEX IF NOT EXISTS "exam_audit_logs_school_id_changed_at_idx" ON "public"."exam_audit_logs" ("school_id", "changed_at");

DO $$ BEGIN
  ALTER TABLE "public"."exam_audit_logs"
    ADD CONSTRAINT "exam_audit_logs_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "public"."exam_audit_logs"
    ADD CONSTRAINT "exam_audit_logs_exam_id_fkey"
    FOREIGN KEY ("exam_id") REFERENCES "public"."exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "public"."exam_audit_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."exam_audit_logs" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."exam_audit_logs";
CREATE POLICY "tenant_isolation_policy" ON "public"."exam_audit_logs"
  USING ("school_id"::text = current_setting('app.current_school_id', true))
  WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true));
