-- Idempotent forced-RLS migration for Performance Report Artifacts (ImageKit / R2 ready)

CREATE TABLE IF NOT EXISTS "performance_report_artifacts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE CASCADE,
  "report_type" varchar(40) NOT NULL,
  "report_title" varchar(160) NOT NULL,
  "academic_year" varchar(32) NOT NULL DEFAULT '2026-2027',
  "class_name" varchar(60) NOT NULL DEFAULT 'ALL',
  "section_name" varchar(20) NOT NULL DEFAULT 'ALL',
  "subject_name" varchar(100) NOT NULL DEFAULT 'ALL',
  "format" varchar(10) NOT NULL,
  "file_name" varchar(240) NOT NULL,
  "mime_type" varchar(120) NOT NULL,
  "file_size_bytes" integer NOT NULL DEFAULT 0,
  "row_count" integer NOT NULL DEFAULT 0,
  "storage_provider" varchar(20) NOT NULL,
  "storage_key" varchar(400) NOT NULL,
  "file_id" varchar(160),
  "storage_url" text,
  "created_by_user_id" uuid NOT NULL,
  "created_by_name" varchar(160) NOT NULL,
  "created_at" timestamptz(6) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "performance_report_artifacts_scope_idx"
  ON "performance_report_artifacts" ("school_id", "academic_year", "class_name", "created_at");
CREATE INDEX IF NOT EXISTS "performance_report_artifacts_type_idx"
  ON "performance_report_artifacts" ("school_id", "report_type");

ALTER TABLE "performance_report_artifacts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "performance_report_artifacts" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "performance_report_artifacts_tenant_isolation" ON "performance_report_artifacts";
CREATE POLICY "performance_report_artifacts_tenant_isolation"
  ON "performance_report_artifacts"
  USING (
    "school_id"::text = current_setting('app.current_school_id', true)
    OR current_setting('app.bypass_rls', true) = 'true'
  )
  WITH CHECK (
    "school_id"::text = current_setting('app.current_school_id', true)
    OR current_setting('app.bypass_rls', true) = 'true'
  );
