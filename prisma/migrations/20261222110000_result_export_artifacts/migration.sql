-- =============================================================================
-- Grade & Result Export Artifacts (Tenant-Isolated, Forced RLS)
-- Stores ImageKit / Cloudflare R2 references for exported PDF & CSV snapshots
-- =============================================================================

CREATE TABLE IF NOT EXISTS "public"."result_export_artifacts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "exam_id" VARCHAR(120) NOT NULL,
  "exam_title" VARCHAR(180) NOT NULL,
  "academic_year" VARCHAR(32) NOT NULL DEFAULT '2026-2027',
  "class_name" VARCHAR(60) NOT NULL DEFAULT 'ALL',
  "section_name" VARCHAR(20) NOT NULL DEFAULT 'ALL',
  "format" VARCHAR(16) NOT NULL,
  "file_name" VARCHAR(240) NOT NULL,
  "mime_type" VARCHAR(120) NOT NULL,
  "file_size_bytes" INTEGER NOT NULL DEFAULT 0,
  "row_count" INTEGER NOT NULL DEFAULT 0,
  "pass_rate_pct" INTEGER NOT NULL DEFAULT 0,
  "class_avg_pct" INTEGER NOT NULL DEFAULT 0,
  "storage_provider" VARCHAR(20) NOT NULL,
  "storage_key" VARCHAR(400) NOT NULL,
  "file_id" VARCHAR(160),
  "storage_url" TEXT,
  "created_by_user_id" UUID NOT NULL,
  "created_by_name" VARCHAR(160) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "result_export_artifacts_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
  ALTER TABLE "public"."result_export_artifacts"
    ADD CONSTRAINT "result_export_artifacts_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS "result_export_artifacts_school_exam_created_idx"
  ON "public"."result_export_artifacts"("school_id", "exam_id", "created_at");
CREATE INDEX IF NOT EXISTS "result_export_artifacts_school_year_class_idx"
  ON "public"."result_export_artifacts"("school_id", "academic_year", "class_name");

ALTER TABLE "public"."result_export_artifacts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."result_export_artifacts" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."result_export_artifacts";
CREATE POLICY "tenant_isolation_policy" ON "public"."result_export_artifacts"
  USING ("school_id"::text = current_setting('app.current_school_id', true))
  WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true));
