-- Idempotent forced-RLS migration for Teacher Duty Roster assignments
-- (ImageKit today / Cloudflare R2 future-ready static attachment metadata)

CREATE TABLE IF NOT EXISTS "teacher_duty_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE CASCADE,
  "reference_code" varchar(40) NOT NULL,
  "title" varchar(160) NOT NULL,
  "category" varchar(80) NOT NULL DEFAULT 'Campus Supervision',
  "teacher_user_id" uuid,
  "teacher_name" varchar(160) NOT NULL,
  "assigned_by_name" varchar(160) NOT NULL DEFAULT 'Principal Office',
  "duty_date" date NOT NULL,
  "start_time" varchar(12) NOT NULL,
  "end_time" varchar(12) NOT NULL,
  "location" varchar(160) NOT NULL,
  "location_detail" varchar(240),
  "status" varchar(24) NOT NULL DEFAULT 'Scheduled',
  "instructions" text,
  "remarks" text,
  "storage_provider" varchar(20),
  "storage_key" varchar(400),
  "file_name" varchar(240),
  "mime_type" varchar(120),
  "file_size_bytes" integer NOT NULL DEFAULT 0,
  "created_by_user_id" uuid NOT NULL,
  "created_at" timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(6) NOT NULL DEFAULT now(),
  UNIQUE ("school_id", "reference_code")
);

CREATE INDEX IF NOT EXISTS "teacher_duty_assignments_date_idx"
  ON "teacher_duty_assignments" ("school_id", "duty_date");
CREATE INDEX IF NOT EXISTS "teacher_duty_assignments_teacher_idx"
  ON "teacher_duty_assignments" ("school_id", "teacher_user_id", "duty_date");
CREATE INDEX IF NOT EXISTS "teacher_duty_assignments_filter_idx"
  ON "teacher_duty_assignments" ("school_id", "status", "category");

ALTER TABLE "teacher_duty_assignments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "teacher_duty_assignments" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "teacher_duty_assignments_tenant_isolation" ON "teacher_duty_assignments";
CREATE POLICY "teacher_duty_assignments_tenant_isolation"
  ON "teacher_duty_assignments"
  USING ("school_id"::text = current_setting('app.current_school_id', true) OR current_setting('app.bypass_rls', true) = 'true')
  WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true) OR current_setting('app.bypass_rls', true) = 'true');
