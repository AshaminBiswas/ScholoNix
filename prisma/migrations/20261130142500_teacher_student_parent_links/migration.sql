-- Teacher-Student and Teacher-Parent (Guardian) Relational Links Migration (Idempotent & Supabase-safe)

CREATE TABLE IF NOT EXISTS "teacher_student_links" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "teacher_id" UUID NOT NULL,
  "student_id" UUID NOT NULL,
  "guardian_id" UUID,
  "academic_year" VARCHAR(30),
  "class_name" VARCHAR(60),
  "section_name" VARCHAR(20),
  "subject_name" VARCHAR(120),
  "relation_type" VARCHAR(40) NOT NULL DEFAULT 'SUBJECT_TEACHER',
  "is_class_teacher" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "linked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teacher_student_links_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teacher_student_links_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "teacher_student_links_teacher_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE CASCADE,
  CONSTRAINT "teacher_student_links_student_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE,
  CONSTRAINT "teacher_student_links_guardian_fkey" FOREIGN KEY ("guardian_id") REFERENCES "guardians"("id") ON DELETE SET NULL,
  CONSTRAINT "teacher_student_links_unique" UNIQUE ("school_id", "teacher_id", "student_id", "relation_type")
);

CREATE INDEX IF NOT EXISTS "idx_tsl_teacher_active" ON "teacher_student_links"("school_id", "teacher_id", "is_active");
CREATE INDEX IF NOT EXISTS "idx_tsl_student_active" ON "teacher_student_links"("school_id", "student_id", "is_active");
CREATE INDEX IF NOT EXISTS "idx_tsl_guardian_active" ON "teacher_student_links"("school_id", "guardian_id", "is_active");

CREATE TABLE IF NOT EXISTS "teacher_guardian_links" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "teacher_id" UUID NOT NULL,
  "guardian_id" UUID NOT NULL,
  "student_id" UUID,
  "relation_type" VARCHAR(40) NOT NULL DEFAULT 'ACADEMIC_CONTACT',
  "can_communicate" BOOLEAN NOT NULL DEFAULT true,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "linked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teacher_guardian_links_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teacher_guardian_links_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "teacher_guardian_links_teacher_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE CASCADE,
  CONSTRAINT "teacher_guardian_links_guardian_fkey" FOREIGN KEY ("guardian_id") REFERENCES "guardians"("id") ON DELETE CASCADE,
  CONSTRAINT "teacher_guardian_links_student_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE SET NULL,
  CONSTRAINT "teacher_guardian_links_unique" UNIQUE ("school_id", "teacher_id", "guardian_id", "relation_type")
);

CREATE INDEX IF NOT EXISTS "idx_tgl_teacher_active" ON "teacher_guardian_links"("school_id", "teacher_id", "is_active");
CREATE INDEX IF NOT EXISTS "idx_tgl_guardian_active" ON "teacher_guardian_links"("school_id", "guardian_id", "is_active");
CREATE INDEX IF NOT EXISTS "idx_tgl_student" ON "teacher_guardian_links"("school_id", "student_id");

-- Tenant Isolation RLS (Idempotent, DROP-free)
DO $$
DECLARE
  tbl TEXT;
  policy_exists BOOLEAN;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY[
      'teacher_student_links',
      'teacher_guardian_links'
    ])
  LOOP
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

-- Idempotent Backfill: link teachers to active students in matching assigned classes & sections
INSERT INTO "teacher_student_links" (
  "school_id",
  "teacher_id",
  "student_id",
  "guardian_id",
  "academic_year",
  "class_name",
  "section_name",
  "subject_name",
  "relation_type",
  "is_class_teacher",
  "is_active"
)
SELECT DISTINCT ON (t."school_id", t."id", s."id", CASE WHEN COALESCE((elem->>'isClassTeacher')::boolean, false) THEN 'CLASS_TEACHER' ELSE 'SUBJECT_TEACHER' END)
  t."school_id",
  t."id" AS "teacher_id",
  s."id" AS "student_id",
  (
    SELECT sgl."guardian_id"
    FROM "student_guardian_links" sgl
    WHERE sgl."school_id" = s."school_id"
      AND sgl."student_id" = s."id"
      AND sgl."is_active" = true
    ORDER BY sgl."is_primary" DESC, sgl."linked_at" ASC
    LIMIT 1
  ) AS "guardian_id",
  s."current_academic_year" AS "academic_year",
  s."current_grade" AS "class_name",
  s."current_section" AS "section_name",
  NULLIF(elem->>'subjectName', '') AS "subject_name",
  CASE WHEN COALESCE((elem->>'isClassTeacher')::boolean, false) THEN 'CLASS_TEACHER' ELSE 'SUBJECT_TEACHER' END AS "relation_type",
  COALESCE((elem->>'isClassTeacher')::boolean, false) AS "is_class_teacher",
  true AS "is_active"
FROM "teachers" t
CROSS JOIN LATERAL jsonb_array_elements(COALESCE(t."assigned_classes_json", '[]'::jsonb)) AS elem
JOIN "students" s
  ON s."school_id" = t."school_id"
  AND s."status" = 'ACTIVE'
  AND lower(trim(s."current_grade")) = lower(trim(COALESCE(elem->>'className', '')))
  AND lower(trim(s."current_section")) = lower(trim(COALESCE(NULLIF(elem->>'sectionName', ''), 'A')))
WHERE t."status" <> 'ARCHIVED'
ON CONFLICT ("school_id", "teacher_id", "student_id", "relation_type") DO NOTHING;

-- Idempotent Backfill: link teachers to guardians of linked students
INSERT INTO "teacher_guardian_links" (
  "school_id",
  "teacher_id",
  "guardian_id",
  "student_id",
  "relation_type",
  "can_communicate",
  "is_active"
)
SELECT DISTINCT ON (tsl."school_id", tsl."teacher_id", sgl."guardian_id", tsl."relation_type")
  tsl."school_id",
  tsl."teacher_id",
  sgl."guardian_id",
  tsl."student_id",
  tsl."relation_type",
  true AS "can_communicate",
  true AS "is_active"
FROM "teacher_student_links" tsl
JOIN "student_guardian_links" sgl
  ON sgl."school_id" = tsl."school_id"
  AND sgl."student_id" = tsl."student_id"
  AND sgl."is_active" = true
WHERE tsl."is_active" = true
ON CONFLICT ("school_id", "teacher_id", "guardian_id", "relation_type") DO NOTHING;
