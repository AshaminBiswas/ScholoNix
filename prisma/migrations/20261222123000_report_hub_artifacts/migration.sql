-- Idempotent forced-RLS migration for Unified Reports Hub Artifacts (ImageKit / R2 ready)

CREATE TABLE IF NOT EXISTS "report_hub_artifacts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE CASCADE,
  "category" varchar(48) NOT NULL,
  "section" varchar(24) NOT NULL DEFAULT 'ACADEMIC',
  "title" varchar(180) NOT NULL,
  "academic_year" varchar(32) NOT NULL DEFAULT '2026-2027',
  "class_name" varchar(60) NOT NULL DEFAULT 'ALL',
  "section_name" varchar(20) NOT NULL DEFAULT 'ALL',
  "subject_name" varchar(100) NOT NULL DEFAULT 'ALL',
  "date_range_label" varchar(40) NOT NULL DEFAULT 'This Term',
  "format" varchar(10) NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'READY',
  "file_name" varchar(240) NOT NULL,
  "mime_type" varchar(120) NOT NULL,
  "file_size_bytes" integer NOT NULL DEFAULT 0,
  "row_count" integer NOT NULL DEFAULT 0,
  "download_count" integer NOT NULL DEFAULT 0,
  "storage_provider" varchar(20) NOT NULL,
  "storage_key" varchar(400) NOT NULL,
  "file_id" varchar(160),
  "storage_url" text,
  "created_by_user_id" uuid NOT NULL,
  "created_by_name" varchar(160) NOT NULL,
  "created_at" timestamptz(6) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "report_hub_artifacts_section_idx"
  ON "report_hub_artifacts" ("school_id", "section", "created_at");
CREATE INDEX IF NOT EXISTS "report_hub_artifacts_scope_idx"
  ON "report_hub_artifacts" ("school_id", "academic_year", "class_name");

ALTER TABLE "report_hub_artifacts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "report_hub_artifacts" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "report_hub_artifacts_tenant_isolation" ON "report_hub_artifacts";
CREATE POLICY "report_hub_artifacts_tenant_isolation"
  ON "report_hub_artifacts"
  USING (
    "school_id"::text = current_setting('app.current_school_id', true)
    OR current_setting('app.bypass_rls', true) = 'true'
  )
  WITH CHECK (
    "school_id"::text = current_setting('app.current_school_id', true)
    OR current_setting('app.bypass_rls', true) = 'true'
  );
