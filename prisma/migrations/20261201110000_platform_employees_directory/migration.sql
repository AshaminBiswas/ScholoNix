-- =============================================================================
-- Company Employees Directory Table & RLS (Idempotent & Neon/Postgres-safe)
-- =============================================================================

DO $$ BEGIN
  CREATE TYPE "PlatformEmployeeStatus" AS ENUM ('ACTIVE', 'ON_LEAVE', 'INACTIVE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "platform_employees" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "employee_code" VARCHAR(30) NOT NULL,
  "full_name" VARCHAR(255) NOT NULL,
  "email" VARCHAR(255) NOT NULL,
  "phone" VARCHAR(30),
  "department" VARCHAR(100) NOT NULL,
  "designation" VARCHAR(120) NOT NULL,
  "status" "PlatformEmployeeStatus" NOT NULL DEFAULT 'ACTIVE',
  "work_location" VARCHAR(120),
  "joined_at" DATE,
  "reporting_to_id" UUID,
  "linked_admin_id" UUID,
  "avatar_url" TEXT,
  "notes" TEXT,
  "created_by_admin_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "platform_employees_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "platform_employees_employee_code_key"
  ON "platform_employees" ("employee_code");
CREATE UNIQUE INDEX IF NOT EXISTS "platform_employees_email_key"
  ON "platform_employees" ("email");
CREATE INDEX IF NOT EXISTS "platform_employees_department_status_idx"
  ON "platform_employees" ("department", "status");
CREATE INDEX IF NOT EXISTS "platform_employees_status_idx"
  ON "platform_employees" ("status");

ALTER TABLE "platform_employees" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'platform_employees'
      AND policyname = 'platform_admin_only_employees'
  ) THEN
    CREATE POLICY "platform_admin_only_employees" ON "platform_employees"
      AS PERMISSIVE FOR ALL
      USING (current_setting('app.platform_admin', true) = 'true')
      WITH CHECK (current_setting('app.platform_admin', true) = 'true');
  END IF;
END $$;
