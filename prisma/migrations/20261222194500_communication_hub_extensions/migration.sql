-- Idempotent forced-RLS migration for Communication Hub Extensions
-- (SchoolCircular, SchoolEventRsvp, CommunicationAttachment, CommunicationMessageMeta)
-- ImageKit today / Cloudflare R2 future-ready static asset metadata

CREATE TABLE IF NOT EXISTS "school_circulars" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE CASCADE,
  "circular_number" varchar(60) NOT NULL,
  "title" varchar(180) NOT NULL,
  "body" text NOT NULL,
  "department" varchar(100) NOT NULL DEFAULT 'Administration',
  "applicable_to" varchar(120) NOT NULL DEFAULT 'All Faculty & Parents',
  "publish_date" varchar(20) NOT NULL,
  "valid_until" varchar(20),
  "page_count" integer NOT NULL DEFAULT 1,
  "download_count" integer NOT NULL DEFAULT 0,
  "storage_provider" varchar(20),
  "storage_key" varchar(400),
  "file_id" varchar(160),
  "file_url" text,
  "file_name" varchar(240),
  "mime_type" varchar(120),
  "file_size_bytes" integer NOT NULL DEFAULT 0,
  "audience_roles" jsonb NOT NULL DEFAULT '["ALL"]'::jsonb,
  "created_by_user_id" uuid NOT NULL,
  "created_by_name" varchar(160) NOT NULL,
  "created_at" timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(6) NOT NULL DEFAULT now(),
  UNIQUE ("school_id", "circular_number")
);

CREATE TABLE IF NOT EXISTS "school_event_rsvps" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE CASCADE,
  "event_id" varchar(120) NOT NULL,
  "user_id" uuid NOT NULL,
  "user_name" varchar(160) NOT NULL,
  "user_role" varchar(30) NOT NULL,
  "created_at" timestamptz(6) NOT NULL DEFAULT now(),
  UNIQUE ("school_id", "event_id", "user_id")
);

CREATE TABLE IF NOT EXISTS "communication_attachments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE CASCADE,
  "scope" varchar(24) NOT NULL DEFAULT 'MESSAGE',
  "storage_provider" varchar(20) NOT NULL,
  "storage_key" varchar(400) NOT NULL,
  "file_id" varchar(160),
  "file_url" text,
  "file_name" varchar(240) NOT NULL,
  "mime_type" varchar(120) NOT NULL,
  "file_size_bytes" integer NOT NULL DEFAULT 0,
  "uploaded_by_user_id" uuid NOT NULL,
  "created_at" timestamptz(6) NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "communication_message_meta" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE CASCADE,
  "room_id" uuid NOT NULL,
  "message_id" uuid NOT NULL,
  "subject" varchar(180),
  "reply_to_message_id" uuid,
  "reply_to_snippet" varchar(240),
  "attachment_id" uuid,
  "created_at" timestamptz(6) NOT NULL DEFAULT now(),
  UNIQUE ("school_id", "message_id")
);

CREATE INDEX IF NOT EXISTS "school_circulars_publish_idx"
  ON "school_circulars" ("school_id", "publish_date");
CREATE INDEX IF NOT EXISTS "school_event_rsvps_event_idx"
  ON "school_event_rsvps" ("school_id", "event_id");
CREATE INDEX IF NOT EXISTS "school_event_rsvps_user_idx"
  ON "school_event_rsvps" ("school_id", "user_id");
CREATE INDEX IF NOT EXISTS "communication_attachments_scope_idx"
  ON "communication_attachments" ("school_id", "scope", "created_at");
CREATE INDEX IF NOT EXISTS "communication_attachments_key_idx"
  ON "communication_attachments" ("school_id", "storage_key");
CREATE INDEX IF NOT EXISTS "communication_message_meta_room_idx"
  ON "communication_message_meta" ("school_id", "room_id");

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'school_circulars',
    'school_event_rsvps',
    'communication_attachments',
    'communication_message_meta'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I;', tbl || '_tenant_isolation', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON %I USING ("school_id"::text = current_setting(''app.current_school_id'', true) OR current_setting(''app.bypass_rls'', true) = ''true'') WITH CHECK ("school_id"::text = current_setting(''app.current_school_id'', true) OR current_setting(''app.bypass_rls'', true) = ''true'');',
      tbl || '_tenant_isolation',
      tbl
    );
  END LOOP;
END $$;
