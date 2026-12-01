-- =============================================================================
-- School Government Registration No, U-DISE Code & Registration Documents
-- Idempotent & Neon/Postgres-safe migration
-- =============================================================================

ALTER TABLE "schools"
  ADD COLUMN IF NOT EXISTS "govt_registration_no" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "udise_code" VARCHAR(20);

CREATE INDEX IF NOT EXISTS "schools_udise_code_idx"
  ON "schools" ("udise_code");

CREATE INDEX IF NOT EXISTS "schools_govt_registration_no_idx"
  ON "schools" ("govt_registration_no");

CREATE TABLE IF NOT EXISTS "school_registration_documents" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "document_type" VARCHAR(60) NOT NULL,
  "document_label" VARCHAR(160) NOT NULL,
  "file_name" VARCHAR(255) NOT NULL,
  "mime_type" VARCHAR(120) NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "storage_key" VARCHAR(500) NOT NULL,
  "storage_provider" VARCHAR(40) NOT NULL,
  "file_url" TEXT,
  "verification_status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "school_registration_documents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "school_registration_documents_school_fkey"
    FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "school_registration_documents_school_created_idx"
  ON "school_registration_documents" ("school_id", "created_at");

CREATE INDEX IF NOT EXISTS "school_registration_documents_school_type_idx"
  ON "school_registration_documents" ("school_id", "document_type");

ALTER TABLE "school_registration_documents" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'school_registration_documents'
      AND policyname = 'tenant_isolation_policy'
  ) THEN
    CREATE POLICY "tenant_isolation_policy" ON "school_registration_documents"
      USING (
        school_id = NULLIF(current_setting('app.current_school_id', true), '')::uuid
        OR COALESCE(current_setting('app.platform_admin', true), '') = 'true'
      )
      WITH CHECK (
        school_id = NULLIF(current_setting('app.current_school_id', true), '')::uuid
        OR COALESCE(current_setting('app.platform_admin', true), '') = 'true'
      );
  END IF;
END $$;
