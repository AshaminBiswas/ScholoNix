-- Teachers & Faculty Management Suite Migration (Idempotent & Supabase-safe)

CREATE TABLE IF NOT EXISTS "teachers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "user_id" UUID,
  "employee_code" VARCHAR(40) NOT NULL,
  "full_name" VARCHAR(255) NOT NULL,
  "phone" VARCHAR(30) NOT NULL,
  "normalized_phone" VARCHAR(30),
  "email" VARCHAR(255),
  "gender" VARCHAR(30),
  "department" VARCHAR(80) NOT NULL DEFAULT 'General',
  "designation" VARCHAR(100) NOT NULL DEFAULT 'Teacher',
  "qualification" VARCHAR(150),
  "experience_years" INTEGER NOT NULL DEFAULT 0,
  "joining_date" DATE,
  "subjects_json" JSONB,
  "assigned_classes_json" JSONB,
  "weekly_load_periods" INTEGER NOT NULL DEFAULT 24,
  "portal_status" VARCHAR(30) NOT NULL DEFAULT 'NOT_INVITED',
  "status" VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
  "notes" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teachers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teachers_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "teachers_school_emp_code_unique" UNIQUE ("school_id", "employee_code")
);

CREATE INDEX IF NOT EXISTS "idx_teachers_school_dept" ON "teachers"("school_id", "status", "department");
CREATE INDEX IF NOT EXISTS "idx_teachers_school_email" ON "teachers"("school_id", "email");
CREATE INDEX IF NOT EXISTS "idx_teachers_school_user" ON "teachers"("school_id", "user_id");

-- Tenant Isolation RLS (Idempotent, DROP-free)
DO $$
DECLARE
  policy_exists BOOLEAN;
BEGIN
  EXECUTE 'ALTER TABLE "teachers" ENABLE ROW LEVEL SECURITY';
  SELECT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'teachers' AND policyname = 'tenant_isolation_policy'
  ) INTO policy_exists;
  IF NOT policy_exists THEN
    EXECUTE 'CREATE POLICY tenant_isolation_policy ON "teachers" USING (
      school_id = NULLIF(current_setting(''app.current_school_id'', true), '''')::uuid
      OR COALESCE(current_setting(''app.platform_admin'', true), '''') = ''true''
    ) WITH CHECK (
      school_id = NULLIF(current_setting(''app.current_school_id'', true), '''')::uuid
      OR COALESCE(current_setting(''app.platform_admin'', true), '''') = ''true''
    )';
  END IF;
END $$;

-- Idempotent Backfill from existing Users with role = TEACHER
INSERT INTO "teachers" (
  "school_id",
  "user_id",
  "employee_code",
  "full_name",
  "phone",
  "normalized_phone",
  "email",
  "portal_status",
  "status"
)
SELECT
  u."school_id",
  u."id",
  'TCH-' || upper(substr(replace(u."id"::text, '-', ''), 1, 6)),
  u."name",
  u."phone",
  NULLIF(regexp_replace(COALESCE(u."phone", ''), '[^0-9+]', '', 'g'), ''),
  u."email",
  CASE WHEN u."status" = 'ACTIVE' THEN 'ACTIVE' ELSE 'INVITED' END,
  CASE WHEN u."status" = 'ACTIVE' THEN 'ACTIVE' ELSE 'INACTIVE' END
FROM "users" u
WHERE u."school_id" IS NOT NULL
  AND u."role" = 'TEACHER'
  AND NOT EXISTS (
    SELECT 1 FROM "teachers" t
    WHERE t."school_id" = u."school_id" AND t."user_id" = u."id"
  );
