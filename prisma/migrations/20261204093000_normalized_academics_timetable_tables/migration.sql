-- Normalized Multi-Tenant Academics & Timetable Relational Schema + Strict RLS
-- Preserves all registered schools and platform/company accounts cleanly while creating
-- linked relational tables scoped strictly by school_id and PostgreSQL Row-Level Security.

-- 1. Academic Terms (linked to schools & academic_sessions)
CREATE TABLE IF NOT EXISTS "academic_terms" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "session_id" UUID,
  "academic_year" VARCHAR(30) NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "code" VARCHAR(24) NOT NULL,
  "start_date" DATE NOT NULL,
  "end_date" DATE NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'UPCOMING',
  "is_current" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "academic_terms_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "academic_terms_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "academic_terms_session_fkey" FOREIGN KEY ("session_id") REFERENCES "academic_sessions"("id") ON DELETE SET NULL,
  CONSTRAINT "academic_terms_unique" UNIQUE ("school_id", "academic_year", "code")
);

CREATE INDEX IF NOT EXISTS "idx_academic_terms_lookup" ON "academic_terms"("school_id", "academic_year", "start_date");

-- 2. Subject Groups + Relational Join Tables (subjects & classes)
CREATE TABLE IF NOT EXISTS "subject_groups" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "academic_year" VARCHAR(30) NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "code" VARCHAR(30) NOT NULL,
  "category" VARCHAR(30) NOT NULL DEFAULT 'STREAM',
  "description" VARCHAR(255),
  "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subject_groups_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "subject_groups_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "subject_groups_unique" UNIQUE ("school_id", "academic_year", "code")
);

CREATE INDEX IF NOT EXISTS "idx_subject_groups_lookup" ON "subject_groups"("school_id", "academic_year", "status");

CREATE TABLE IF NOT EXISTS "subject_group_subjects" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "group_id" UUID NOT NULL,
  "subject_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subject_group_subjects_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "subject_group_subjects_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "subject_group_subjects_group_fkey" FOREIGN KEY ("group_id") REFERENCES "subject_groups"("id") ON DELETE CASCADE,
  CONSTRAINT "subject_group_subjects_subject_fkey" FOREIGN KEY ("subject_id") REFERENCES "academic_subjects"("id") ON DELETE CASCADE,
  CONSTRAINT "subject_group_subjects_unique" UNIQUE ("school_id", "group_id", "subject_id")
);

CREATE INDEX IF NOT EXISTS "idx_sgs_subject" ON "subject_group_subjects"("school_id", "subject_id");

CREATE TABLE IF NOT EXISTS "subject_group_classes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "group_id" UUID NOT NULL,
  "class_id" UUID,
  "class_name" VARCHAR(60) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subject_group_classes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "subject_group_classes_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "subject_group_classes_group_fkey" FOREIGN KEY ("group_id") REFERENCES "subject_groups"("id") ON DELETE CASCADE,
  CONSTRAINT "subject_group_classes_class_fkey" FOREIGN KEY ("class_id") REFERENCES "academic_classes"("id") ON DELETE SET NULL,
  CONSTRAINT "subject_group_classes_unique" UNIQUE ("school_id", "group_id", "class_name")
);

CREATE INDEX IF NOT EXISTS "idx_sgc_class" ON "subject_group_classes"("school_id", "class_id");

-- 3. School Rooms & Resources (linked to academic_sections and timetable_slots)
CREATE TABLE IF NOT EXISTS "school_rooms" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "name" VARCHAR(60) NOT NULL,
  "type" VARCHAR(40) NOT NULL DEFAULT 'Classroom',
  "capacity" INTEGER NOT NULL DEFAULT 40,
  "location" VARCHAR(120) NOT NULL DEFAULT 'Main Academic Block',
  "status" VARCHAR(20) NOT NULL DEFAULT 'Active',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "school_rooms_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "school_rooms_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "school_rooms_unique" UNIQUE ("school_id", "name")
);

CREATE INDEX IF NOT EXISTS "idx_school_rooms_lookup" ON "school_rooms"("school_id", "type", "status");

ALTER TABLE "academic_sections" ADD COLUMN IF NOT EXISTS "room_id" UUID;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'academic_sections_room_fkey'
  ) THEN
    ALTER TABLE "academic_sections"
      ADD CONSTRAINT "academic_sections_room_fkey"
      FOREIGN KEY ("room_id") REFERENCES "school_rooms"("id") ON DELETE SET NULL;
  END IF;
END $$;

-- 4. Timetables & Linked Timetable Slots
CREATE TABLE IF NOT EXISTS "timetables" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "term_id" UUID,
  "academic_year" VARCHAR(30) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "type" VARCHAR(20) NOT NULL DEFAULT 'CLASS',
  "scope_label" VARCHAR(120),
  "status" VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
  "version" INTEGER NOT NULL DEFAULT 1,
  "published_at" TIMESTAMPTZ(6),
  "published_by_name" VARCHAR(150),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "timetables_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "timetables_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "timetables_term_fkey" FOREIGN KEY ("term_id") REFERENCES "academic_terms"("id") ON DELETE SET NULL,
  CONSTRAINT "timetables_unique" UNIQUE ("school_id", "academic_year", "name")
);

CREATE INDEX IF NOT EXISTS "idx_timetables_lookup" ON "timetables"("school_id", "academic_year", "status");

CREATE TABLE IF NOT EXISTS "timetable_slots" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "timetable_id" UUID,
  "academic_year" VARCHAR(30) NOT NULL,
  "class_id" UUID,
  "class_name" VARCHAR(60) NOT NULL,
  "section_id" UUID,
  "section_name" VARCHAR(20) NOT NULL,
  "day_of_week" VARCHAR(10) NOT NULL,
  "period_number" INTEGER NOT NULL,
  "start_time" VARCHAR(10) NOT NULL,
  "end_time" VARCHAR(10) NOT NULL,
  "subject_id" UUID,
  "subject_name" VARCHAR(120) NOT NULL,
  "subject_code" VARCHAR(30) NOT NULL DEFAULT '',
  "teacher_id" UUID,
  "teacher_name" VARCHAR(150),
  "room_id" UUID,
  "room_number" VARCHAR(60),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "timetable_slots_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "timetable_slots_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "timetable_slots_timetable_fkey" FOREIGN KEY ("timetable_id") REFERENCES "timetables"("id") ON DELETE CASCADE,
  CONSTRAINT "timetable_slots_class_fkey" FOREIGN KEY ("class_id") REFERENCES "academic_classes"("id") ON DELETE SET NULL,
  CONSTRAINT "timetable_slots_section_fkey" FOREIGN KEY ("section_id") REFERENCES "academic_sections"("id") ON DELETE SET NULL,
  CONSTRAINT "timetable_slots_subject_fkey" FOREIGN KEY ("subject_id") REFERENCES "academic_subjects"("id") ON DELETE SET NULL,
  CONSTRAINT "timetable_slots_teacher_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE SET NULL,
  CONSTRAINT "timetable_slots_room_fkey" FOREIGN KEY ("room_id") REFERENCES "school_rooms"("id") ON DELETE SET NULL,
  CONSTRAINT "timetable_slots_class_slot_unique" UNIQUE ("school_id", "academic_year", "class_name", "section_name", "day_of_week", "period_number")
);

CREATE INDEX IF NOT EXISTS "idx_timetable_slots_lookup" ON "timetable_slots"("school_id", "academic_year", "day_of_week", "period_number");
CREATE INDEX IF NOT EXISTS "idx_timetable_slots_teacher" ON "timetable_slots"("school_id", "teacher_id");
CREATE INDEX IF NOT EXISTS "idx_timetable_slots_room" ON "timetable_slots"("school_id", "room_id");

-- 5. Timetable Settings (1 row per school + academic_year)
CREATE TABLE IF NOT EXISTS "timetable_settings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "academic_year" VARCHAR(30) NOT NULL,
  "working_weekdays" TEXT[] NOT NULL DEFAULT ARRAY['MON','TUE','WED','THU','FRI','SAT'],
  "alternate_saturdays_off" BOOLEAN NOT NULL DEFAULT false,
  "periods_per_day" INTEGER NOT NULL DEFAULT 7,
  "period_duration_minutes" INTEGER NOT NULL DEFAULT 45,
  "school_start_time" VARCHAR(10) NOT NULL DEFAULT '08:00',
  "extended_settings" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "timetable_settings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "timetable_settings_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "timetable_settings_unique" UNIQUE ("school_id", "academic_year")
);

-- 6. Clean stale legacy JSON blob from admission_settings.extended_config without touching schools or user accounts
UPDATE "admission_settings"
SET "extended_config" = "extended_config" - 'academicStructureV1'
WHERE "extended_config" IS NOT NULL
  AND "extended_config" ? 'academicStructureV1';

-- 7. Strict Multi-Tenant PostgreSQL Row-Level Security (RLS) on every new table
DO $$
DECLARE
  tbl TEXT;
  policy_exists BOOLEAN;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY[
      'academic_terms',
      'subject_groups',
      'subject_group_subjects',
      'subject_group_classes',
      'school_rooms',
      'timetables',
      'timetable_slots',
      'timetable_settings'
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
