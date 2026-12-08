-- =============================================================================
-- Real-time Chat & Built-in P2P WebRTC Video Calling (Tenant-Scoped + RLS)
-- =============================================================================

CREATE TABLE IF NOT EXISTS "public"."chat_rooms" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "class_id" UUID,
  "section_id" UUID,
  "type" VARCHAR(20) NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "dm_pair_key" VARCHAR(120),
  "student_dm_policy" BOOLEAN NOT NULL DEFAULT false,
  "is_locked" BOOLEAN NOT NULL DEFAULT false,
  "created_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chat_rooms_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."chat_room_members" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "room_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "user_name" VARCHAR(160) NOT NULL,
  "role" VARCHAR(30) NOT NULL,
  "muted_until" TIMESTAMPTZ(6),
  "last_read_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chat_room_members_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."chat_messages" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "room_id" UUID NOT NULL,
  "sender_id" UUID NOT NULL,
  "sender_name" VARCHAR(160) NOT NULL,
  "sender_role" VARCHAR(30) NOT NULL,
  "body" VARCHAR(2000) NOT NULL,
  "deleted_at" TIMESTAMPTZ(6),
  "deleted_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."chat_reports" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "room_id" UUID NOT NULL,
  "message_id" UUID NOT NULL,
  "reported_by_user_id" UUID NOT NULL,
  "reported_by_name" VARCHAR(160) NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'OPEN',
  "reviewed_by_user_id" UUID,
  "reviewed_at" TIMESTAMPTZ(6),
  "resolution_note" VARCHAR(500),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chat_reports_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."video_sessions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "room_id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "started_by_user_id" UUID NOT NULL,
  "started_by_name" VARCHAR(160) NOT NULL,
  "mode" VARCHAR(20) NOT NULL DEFAULT 'LECTURE',
  "is_locked" BOOLEAN NOT NULL DEFAULT false,
  "max_publishers" INTEGER NOT NULL DEFAULT 6,
  "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ended_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "video_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."video_session_participants" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "session_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "user_name" VARCHAR(160) NOT NULL,
  "user_role" VARCHAR(30) NOT NULL,
  "can_publish" BOOLEAN NOT NULL DEFAULT false,
  "hand_raised" BOOLEAN NOT NULL DEFAULT false,
  "is_muted_by_host" BOOLEAN NOT NULL DEFAULT false,
  "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "left_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "video_session_participants_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."video_signals" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "session_id" UUID NOT NULL,
  "from_user_id" UUID NOT NULL,
  "to_user_id" UUID NOT NULL,
  "type" VARCHAR(30) NOT NULL,
  "payload" JSONB NOT NULL,
  "consumed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "video_signals_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "chat_rooms_school_id_dm_pair_key_key" ON "public"."chat_rooms"("school_id", "dm_pair_key");
CREATE INDEX IF NOT EXISTS "chat_rooms_school_id_type_idx" ON "public"."chat_rooms"("school_id", "type");
CREATE INDEX IF NOT EXISTS "chat_rooms_school_id_class_id_idx" ON "public"."chat_rooms"("school_id", "class_id");

CREATE UNIQUE INDEX IF NOT EXISTS "chat_room_members_room_id_user_id_key" ON "public"."chat_room_members"("room_id", "user_id");
CREATE INDEX IF NOT EXISTS "chat_room_members_school_id_user_id_idx" ON "public"."chat_room_members"("school_id", "user_id");
CREATE INDEX IF NOT EXISTS "chat_room_members_school_id_room_id_idx" ON "public"."chat_room_members"("school_id", "room_id");

CREATE INDEX IF NOT EXISTS "chat_messages_school_id_room_id_created_at_idx" ON "public"."chat_messages"("school_id", "room_id", "created_at");
CREATE INDEX IF NOT EXISTS "chat_reports_school_id_status_created_at_idx" ON "public"."chat_reports"("school_id", "status", "created_at");
CREATE INDEX IF NOT EXISTS "video_sessions_school_id_room_id_status_idx" ON "public"."video_sessions"("school_id", "room_id", "status");

CREATE UNIQUE INDEX IF NOT EXISTS "video_session_participants_session_id_user_id_key" ON "public"."video_session_participants"("session_id", "user_id");
CREATE INDEX IF NOT EXISTS "video_session_participants_school_id_session_id_idx" ON "public"."video_session_participants"("school_id", "session_id");
CREATE INDEX IF NOT EXISTS "video_signals_school_id_session_id_to_user_id_consumed_at_idx" ON "public"."video_signals"("school_id", "session_id", "to_user_id", "consumed_at");

DO $$ BEGIN
  ALTER TABLE "public"."chat_rooms" ADD CONSTRAINT "chat_rooms_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."chat_room_members" ADD CONSTRAINT "chat_room_members_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."chat_room_members" ADD CONSTRAINT "chat_room_members_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "public"."chat_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."chat_messages" ADD CONSTRAINT "chat_messages_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."chat_messages" ADD CONSTRAINT "chat_messages_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "public"."chat_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."chat_reports" ADD CONSTRAINT "chat_reports_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."chat_reports" ADD CONSTRAINT "chat_reports_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "public"."chat_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."chat_reports" ADD CONSTRAINT "chat_reports_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "public"."chat_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."video_sessions" ADD CONSTRAINT "video_sessions_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."video_sessions" ADD CONSTRAINT "video_sessions_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "public"."chat_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."video_session_participants" ADD CONSTRAINT "video_session_participants_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."video_session_participants" ADD CONSTRAINT "video_session_participants_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."video_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."video_signals" ADD CONSTRAINT "video_signals_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."video_signals" ADD CONSTRAINT "video_signals_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."video_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'chat_rooms',
    'chat_room_members',
    'chat_messages',
    'chat_reports',
    'video_sessions',
    'video_session_participants',
    'video_signals'
  ]
  LOOP
    EXECUTE format('ALTER TABLE "public".%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE "public".%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public".%I', t);
    EXECUTE format(
      'CREATE POLICY "tenant_isolation_policy" ON "public".%I USING ("school_id"::text = current_setting(''app.current_school_id'', true)) WITH CHECK ("school_id"::text = current_setting(''app.current_school_id'', true))',
      t
    );
  END LOOP;
END $$;
