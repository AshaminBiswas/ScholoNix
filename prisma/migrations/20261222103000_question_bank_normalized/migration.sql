-- =============================================================================
-- Question Bank Normalized Multi-Tenant Schema with Forced RLS
-- ImageKit today / Cloudflare R2 future-ready asset metadata columns
-- =============================================================================

CREATE TABLE IF NOT EXISTS "public"."question_bank_categories" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "academic_year" VARCHAR(32) NOT NULL DEFAULT '2026-2027',
  "class_name" VARCHAR(60) NOT NULL,
  "section_name" VARCHAR(20) NOT NULL DEFAULT 'A',
  "subject_name" VARCHAR(100) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "description" VARCHAR(400),
  "color_tone" VARCHAR(24) NOT NULL DEFAULT 'purple',
  "created_by_user_id" UUID NOT NULL,
  "created_by_name" VARCHAR(160) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "question_bank_categories_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."question_bank_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "category_id" UUID,
  "teacher_id" VARCHAR(120) NOT NULL,
  "teacher_name" VARCHAR(160) NOT NULL,
  "academic_year" VARCHAR(32) NOT NULL DEFAULT '2026-2027',
  "class_name" VARCHAR(60) NOT NULL,
  "section_name" VARCHAR(20) NOT NULL DEFAULT 'A',
  "subject_name" VARCHAR(100) NOT NULL,
  "topic" VARCHAR(140) NOT NULL DEFAULT 'General',
  "prompt" TEXT NOT NULL,
  "question_type" VARCHAR(24) NOT NULL DEFAULT 'MCQ',
  "difficulty" VARCHAR(16) NOT NULL DEFAULT 'Medium',
  "marks" INTEGER NOT NULL DEFAULT 1,
  "options" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "single_correct" BOOLEAN NOT NULL DEFAULT true,
  "correct_option_indices" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "answer_key" TEXT,
  "explanation" TEXT,
  "tags" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "category_scope" VARCHAR(20) NOT NULL DEFAULT 'mine',
  "is_favorite" BOOLEAN NOT NULL DEFAULT false,
  "used_in_exams_count" INTEGER NOT NULL DEFAULT 0,
  "image_provider" VARCHAR(20),
  "image_storage_key" VARCHAR(400),
  "image_url" TEXT,
  "image_file_id" VARCHAR(160),
  "explanation_image_provider" VARCHAR(20),
  "explanation_image_storage_key" VARCHAR(400),
  "explanation_image_url" TEXT,
  "explanation_image_file_id" VARCHAR(160),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "question_bank_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."question_bank_sets" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "teacher_id" VARCHAR(120) NOT NULL,
  "teacher_name" VARCHAR(160) NOT NULL,
  "academic_year" VARCHAR(32) NOT NULL DEFAULT '2026-2027',
  "class_name" VARCHAR(60) NOT NULL,
  "section_name" VARCHAR(20) NOT NULL DEFAULT 'A',
  "subject_name" VARCHAR(100) NOT NULL,
  "title" VARCHAR(180) NOT NULL,
  "set_type" VARCHAR(40) NOT NULL DEFAULT 'Practice Set',
  "source_scope" VARCHAR(24) NOT NULL DEFAULT 'MINE',
  "department_label" VARCHAR(100),
  "status" VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
  "duration_minutes" INTEGER NOT NULL DEFAULT 45,
  "total_marks" INTEGER NOT NULL DEFAULT 0,
  "instructions" TEXT,
  "is_published_to_students" BOOLEAN NOT NULL DEFAULT false,
  "cloned_from_set_id" UUID,
  "linked_paper_id" VARCHAR(120),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "question_bank_sets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."question_bank_set_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "set_id" UUID NOT NULL,
  "question_id" UUID,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "prompt_snapshot" TEXT NOT NULL,
  "question_type" VARCHAR(24) NOT NULL DEFAULT 'MCQ',
  "difficulty" VARCHAR(16) NOT NULL DEFAULT 'Medium',
  "marks" INTEGER NOT NULL DEFAULT 1,
  "options_snapshot" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "answer_key_snapshot" TEXT,
  "explanation_snapshot" TEXT,
  "image_url_snapshot" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "question_bank_set_items_pkey" PRIMARY KEY ("id")
);

-- Foreign keys (idempotent)
DO $$ BEGIN
  ALTER TABLE "public"."question_bank_categories"
    ADD CONSTRAINT "question_bank_categories_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."question_bank_items"
    ADD CONSTRAINT "question_bank_items_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."question_bank_items"
    ADD CONSTRAINT "question_bank_items_category_id_fkey"
    FOREIGN KEY ("category_id") REFERENCES "public"."question_bank_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."question_bank_sets"
    ADD CONSTRAINT "question_bank_sets_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."question_bank_set_items"
    ADD CONSTRAINT "question_bank_set_items_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."question_bank_set_items"
    ADD CONSTRAINT "question_bank_set_items_set_id_fkey"
    FOREIGN KEY ("set_id") REFERENCES "public"."question_bank_sets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."question_bank_set_items"
    ADD CONSTRAINT "question_bank_set_items_question_id_fkey"
    FOREIGN KEY ("question_id") REFERENCES "public"."question_bank_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Unique & Composite Indexes
CREATE UNIQUE INDEX IF NOT EXISTS "question_bank_categories_school_id_year_class_sec_subj_name_key"
  ON "public"."question_bank_categories"("school_id", "academic_year", "class_name", "section_name", "subject_name", "name");
CREATE INDEX IF NOT EXISTS "question_bank_categories_school_id_year_class_subject_idx"
  ON "public"."question_bank_categories"("school_id", "academic_year", "class_name", "subject_name");

CREATE INDEX IF NOT EXISTS "question_bank_items_school_year_class_sec_subj_scope_idx"
  ON "public"."question_bank_items"("school_id", "academic_year", "class_name", "section_name", "subject_name", "category_scope");
CREATE INDEX IF NOT EXISTS "question_bank_items_school_category_idx"
  ON "public"."question_bank_items"("school_id", "category_id");
CREATE INDEX IF NOT EXISTS "question_bank_items_school_teacher_fav_idx"
  ON "public"."question_bank_items"("school_id", "teacher_id", "is_favorite");
CREATE INDEX IF NOT EXISTS "question_bank_items_school_type_diff_idx"
  ON "public"."question_bank_items"("school_id", "question_type", "difficulty");

CREATE INDEX IF NOT EXISTS "question_bank_sets_school_year_class_sec_subj_idx"
  ON "public"."question_bank_sets"("school_id", "academic_year", "class_name", "section_name", "subject_name");
CREATE INDEX IF NOT EXISTS "question_bank_sets_school_source_status_idx"
  ON "public"."question_bank_sets"("school_id", "source_scope", "status");
CREATE INDEX IF NOT EXISTS "question_bank_sets_school_published_class_idx"
  ON "public"."question_bank_sets"("school_id", "is_published_to_students", "class_name");
CREATE INDEX IF NOT EXISTS "question_bank_sets_school_teacher_idx"
  ON "public"."question_bank_sets"("school_id", "teacher_id");

CREATE INDEX IF NOT EXISTS "question_bank_set_items_school_set_sort_idx"
  ON "public"."question_bank_set_items"("school_id", "set_id", "sort_order");
CREATE INDEX IF NOT EXISTS "question_bank_set_items_school_question_idx"
  ON "public"."question_bank_set_items"("school_id", "question_id");

-- PostgreSQL Forced Row-Level Security (RLS)
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'question_bank_categories',
    'question_bank_items',
    'question_bank_sets',
    'question_bank_set_items'
  ] LOOP
    EXECUTE format('ALTER TABLE "public"."%I" ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE "public"."%I" FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."%I";', tbl);
    EXECUTE format(
      'CREATE POLICY "tenant_isolation_policy" ON "public"."%I" USING ("school_id"::text = current_setting(''app.current_school_id'', true)) WITH CHECK ("school_id"::text = current_setting(''app.current_school_id'', true));',
      tbl
    );
  END LOOP;
END $$;
