-- =============================================================================
-- Assessments & Submissions Normalized Multi-Tenant Schema with Forced RLS
-- ImageKit today / Cloudflare R2 future-ready attachment metadata columns
-- =============================================================================

CREATE TABLE IF NOT EXISTS "public"."assessments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "academic_year" VARCHAR(32) NOT NULL DEFAULT '2026-2027',
  "class_name" VARCHAR(60) NOT NULL,
  "section_name" VARCHAR(20) NOT NULL DEFAULT 'A',
  "subject_name" VARCHAR(100) NOT NULL,
  "title" VARCHAR(180) NOT NULL,
  "type" VARCHAR(24) NOT NULL DEFAULT 'UNIT_TEST',
  "total_marks" INTEGER NOT NULL DEFAULT 20,
  "passing_marks" INTEGER NOT NULL DEFAULT 8,
  "due_date" VARCHAR(20) NOT NULL,
  "instructions" TEXT,
  "status" VARCHAR(24) NOT NULL DEFAULT 'NOT_ASSIGNED',
  "assigned_at" TIMESTAMPTZ(6),
  "attachment_provider" VARCHAR(20),
  "attachment_storage_key" VARCHAR(400),
  "attachment_url" TEXT,
  "attachment_file_id" VARCHAR(160),
  "attachment_file_name" VARCHAR(240),
  "created_by_user_id" UUID NOT NULL,
  "created_by_name" VARCHAR(160) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "assessments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."assessment_submissions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "assessment_id" UUID NOT NULL,
  "student_id" VARCHAR(120) NOT NULL,
  "student_name" VARCHAR(160) NOT NULL,
  "admission_number" VARCHAR(60) NOT NULL DEFAULT '',
  "roll_number" VARCHAR(30) NOT NULL DEFAULT '',
  "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  "submitted_at" TIMESTAMPTZ(6),
  "marks_obtained" DOUBLE PRECISION,
  "remarks" VARCHAR(400),
  "attachment_provider" VARCHAR(20),
  "attachment_storage_key" VARCHAR(400),
  "attachment_url" TEXT,
  "attachment_file_id" VARCHAR(160),
  "attachment_file_name" VARCHAR(240),
  "evaluated_by_user_id" UUID,
  "evaluated_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "assessment_submissions_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
  ALTER TABLE "public"."assessments"
    ADD CONSTRAINT "assessments_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."assessment_submissions"
    ADD CONSTRAINT "assessment_submissions_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."assessment_submissions"
    ADD CONSTRAINT "assessment_submissions_assessment_id_fkey"
    FOREIGN KEY ("assessment_id") REFERENCES "public"."assessments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS "assessments_school_year_class_sec_subj_idx"
  ON "public"."assessments"("school_id", "academic_year", "class_name", "section_name", "subject_name");
CREATE INDEX IF NOT EXISTS "assessments_school_status_type_idx"
  ON "public"."assessments"("school_id", "status", "type");
CREATE INDEX IF NOT EXISTS "assessments_school_creator_idx"
  ON "public"."assessments"("school_id", "created_by_user_id");

CREATE UNIQUE INDEX IF NOT EXISTS "assessment_submissions_school_assessment_student_key"
  ON "public"."assessment_submissions"("school_id", "assessment_id", "student_id");
CREATE INDEX IF NOT EXISTS "assessment_submissions_school_assessment_status_idx"
  ON "public"."assessment_submissions"("school_id", "assessment_id", "status");
CREATE INDEX IF NOT EXISTS "assessment_submissions_school_student_idx"
  ON "public"."assessment_submissions"("school_id", "student_id");

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['assessments', 'assessment_submissions'] LOOP
    EXECUTE format('ALTER TABLE "public"."%I" ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE "public"."%I" FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."%I";', tbl);
    EXECUTE format(
      'CREATE POLICY "tenant_isolation_policy" ON "public"."%I" USING ("school_id"::text = current_setting(''app.current_school_id'', true)) WITH CHECK ("school_id"::text = current_setting(''app.current_school_id'', true));',
      tbl
    );
  END LOOP;
END $$;
