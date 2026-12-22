-- Idempotent forced-RLS migration for Student Notes & Read Receipts (ImageKit / R2 ready)

CREATE TABLE IF NOT EXISTS "student_notes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE CASCADE,
  "academic_year" varchar(32) NOT NULL DEFAULT '2026-2027',
  "class_name" varchar(60) NOT NULL,
  "section_name" varchar(20) NOT NULL DEFAULT 'A',
  "subject_name" varchar(100) NOT NULL,
  "title" varchar(180) NOT NULL,
  "chapter" varchar(120) NOT NULL DEFAULT 'General',
  "format" varchar(10) NOT NULL DEFAULT 'PDF',
  "status" varchar(20) NOT NULL DEFAULT 'PUBLISHED',
  "page_count" integer NOT NULL DEFAULT 1,
  "due_date" varchar(20),
  "share_scope" varchar(20) NOT NULL DEFAULT 'PUBLIC',
  "share_label" varchar(80),
  "parents_enabled" boolean NOT NULL DEFAULT true,
  "download_count" integer NOT NULL DEFAULT 0,
  "view_count" integer NOT NULL DEFAULT 0,
  "storage_provider" varchar(20),
  "storage_key" varchar(400),
  "file_id" varchar(160),
  "file_url" text,
  "file_name" varchar(240),
  "mime_type" varchar(120),
  "file_size_bytes" integer NOT NULL DEFAULT 0,
  "archived_at" timestamptz(6),
  "created_by_user_id" uuid NOT NULL,
  "created_by_name" varchar(160) NOT NULL,
  "created_at" timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(6) NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "student_note_read_receipts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE CASCADE,
  "note_id" uuid NOT NULL REFERENCES "student_notes"("id") ON DELETE CASCADE,
  "student_id" varchar(120) NOT NULL,
  "read_at" timestamptz(6) NOT NULL DEFAULT now(),
  UNIQUE ("school_id", "note_id", "student_id")
);

CREATE INDEX IF NOT EXISTS "student_notes_scope_idx"
  ON "student_notes" ("school_id", "academic_year", "class_name", "section_name", "subject_name");
CREATE INDEX IF NOT EXISTS "student_notes_status_idx"
  ON "student_notes" ("school_id", "status", "format");
CREATE INDEX IF NOT EXISTS "student_note_read_receipts_note_idx"
  ON "student_note_read_receipts" ("school_id", "note_id");

ALTER TABLE "student_notes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "student_notes" FORCE ROW LEVEL SECURITY;
ALTER TABLE "student_note_read_receipts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "student_note_read_receipts" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "student_notes_tenant_isolation" ON "student_notes";
CREATE POLICY "student_notes_tenant_isolation"
  ON "student_notes"
  USING (
    "school_id"::text = current_setting('app.current_school_id', true)
    OR current_setting('app.bypass_rls', true) = 'true'
  )
  WITH CHECK (
    "school_id"::text = current_setting('app.current_school_id', true)
    OR current_setting('app.bypass_rls', true) = 'true'
  );

DROP POLICY IF EXISTS "student_note_read_receipts_tenant_isolation" ON "student_note_read_receipts";
CREATE POLICY "student_note_read_receipts_tenant_isolation"
  ON "student_note_read_receipts"
  USING (
    "school_id"::text = current_setting('app.current_school_id', true)
    OR current_setting('app.bypass_rls', true) = 'true'
  )
  WITH CHECK (
    "school_id"::text = current_setting('app.current_school_id', true)
    OR current_setting('app.bypass_rls', true) = 'true'
  );
