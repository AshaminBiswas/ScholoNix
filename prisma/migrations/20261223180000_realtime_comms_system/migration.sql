-- =============================================================================
-- Additive, Idempotent Forced-RLS Migration: Real-Time Communication System
-- Extends chat_rooms, chat_room_members, chat_messages, video_sessions
-- Adds chat_message_reactions, chat_message_receipts, call_logs,
--      tenant_comms_settings, push_device_tokens, and isolated platform_comms_*
-- =============================================================================

-- 1. Extend existing chat_rooms
ALTER TABLE "public"."chat_rooms"
  ADD COLUMN IF NOT EXISTS "branch_id" UUID,
  ADD COLUMN IF NOT EXISTS "trip_id" UUID,
  ADD COLUMN IF NOT EXISTS "route_id" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "room_subtype" VARCHAR(30),
  ADD COLUMN IF NOT EXISTS "description" VARCHAR(400),
  ADD COLUMN IF NOT EXISTS "avatar_url" TEXT,
  ADD COLUMN IF NOT EXISTS "broadcast_only" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "last_message_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "last_message_preview" VARCHAR(240),
  ADD COLUMN IF NOT EXISTS "archived_at" TIMESTAMPTZ(6);

CREATE INDEX IF NOT EXISTS "chat_rooms_school_id_trip_id_idx"
  ON "public"."chat_rooms"("school_id", "trip_id");
CREATE INDEX IF NOT EXISTS "chat_rooms_school_id_last_message_at_idx"
  ON "public"."chat_rooms"("school_id", "last_message_at");

-- 2. Extend existing chat_room_members
ALTER TABLE "public"."chat_room_members"
  ADD COLUMN IF NOT EXISTS "member_role_in_room" VARCHAR(20) NOT NULL DEFAULT 'MEMBER',
  ADD COLUMN IF NOT EXISTS "notifications_muted" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "last_delivered_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "unread_count" INTEGER NOT NULL DEFAULT 0;

-- 3. Extend existing chat_messages (metadata-only widening VARCHAR -> TEXT)
ALTER TABLE "public"."chat_messages"
  ADD COLUMN IF NOT EXISTS "message_type" VARCHAR(24) NOT NULL DEFAULT 'TEXT',
  ADD COLUMN IF NOT EXISTS "client_temp_id" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "reply_to_message_id" UUID,
  ADD COLUMN IF NOT EXISTS "attachment_id" UUID,
  ADD COLUMN IF NOT EXISTS "metadata_json" JSONB,
  ADD COLUMN IF NOT EXISTS "edited_at" TIMESTAMPTZ(6);

ALTER TABLE "public"."chat_messages" ALTER COLUMN "body" TYPE TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "chat_messages_school_id_sender_id_client_temp_id_key"
  ON "public"."chat_messages"("school_id", "sender_id", "client_temp_id");

-- 4. Extend existing video_sessions
ALTER TABLE "public"."video_sessions"
  ADD COLUMN IF NOT EXISTS "call_kind" VARCHAR(20) NOT NULL DEFAULT 'GROUP_VIDEO',
  ADD COLUMN IF NOT EXISTS "provider" VARCHAR(20) NOT NULL DEFAULT 'WEBRTC',
  ADD COLUMN IF NOT EXISTS "external_room_ref" VARCHAR(160),
  ADD COLUMN IF NOT EXISTS "screen_share_user_id" UUID;

-- 5. New tenant-scoped tables (forced RLS)
CREATE TABLE IF NOT EXISTS "public"."chat_message_reactions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "room_id" UUID NOT NULL,
  "message_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "emoji" VARCHAR(16) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chat_message_reactions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."chat_message_receipts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "room_id" UUID NOT NULL,
  "message_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "status" VARCHAR(16) NOT NULL,
  "delivered_at" TIMESTAMPTZ(6),
  "read_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chat_message_receipts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."call_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "room_id" UUID NOT NULL,
  "video_session_id" UUID,
  "caller_user_id" UUID NOT NULL,
  "caller_name" VARCHAR(160) NOT NULL,
  "caller_role" VARCHAR(30) NOT NULL,
  "callee_user_ids" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "call_type" VARCHAR(16) NOT NULL,
  "scope" VARCHAR(20) NOT NULL DEFAULT 'DM',
  "trip_id" UUID,
  "status" VARCHAR(20) NOT NULL DEFAULT 'INITIATED',
  "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "answered_at" TIMESTAMPTZ(6),
  "ended_at" TIMESTAMPTZ(6),
  "duration_seconds" INTEGER NOT NULL DEFAULT 0,
  "end_reason" VARCHAR(120),
  "quality_metrics" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "call_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."tenant_comms_settings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "chat_enabled" BOOLEAN NOT NULL DEFAULT true,
  "audio_calls_enabled" BOOLEAN NOT NULL DEFAULT true,
  "video_calls_enabled" BOOLEAN NOT NULL DEFAULT true,
  "screen_share_enabled" BOOLEAN NOT NULL DEFAULT true,
  "voice_notes_enabled" BOOLEAN NOT NULL DEFAULT true,
  "group_calls_enabled" BOOLEAN NOT NULL DEFAULT true,
  "student_dm_enabled" BOOLEAN NOT NULL DEFAULT false,
  "student_calling_policy" VARCHAR(24) NOT NULL DEFAULT 'DISABLED',
  "parent_driver_chat_mode" VARCHAR(24) NOT NULL DEFAULT 'ACTIVE_TRIP_ONLY',
  "max_participants_per_call" INTEGER NOT NULL DEFAULT 6,
  "max_daily_call_minutes" INTEGER NOT NULL DEFAULT 600,
  "max_attachment_mb" INTEGER NOT NULL DEFAULT 10,
  "message_retention_days" INTEGER NOT NULL DEFAULT 365,
  "quiet_hours_start" VARCHAR(8),
  "quiet_hours_end" VARCHAR(8),
  "quiet_hours_tz" VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  "profanity_filter_enabled" BOOLEAN NOT NULL DEFAULT false,
  "rtc_provider" VARCHAR(20) NOT NULL DEFAULT 'WEBRTC',
  "hide_push_message_preview" BOOLEAN NOT NULL DEFAULT true,
  "updated_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tenant_comms_settings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."push_device_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "platform" VARCHAR(24) NOT NULL,
  "token_hash" VARCHAR(128) NOT NULL,
  "token_ciphertext" TEXT NOT NULL,
  "endpoint" TEXT,
  "p256dh" VARCHAR(512),
  "auth_secret" VARCHAR(512),
  "device_label" VARCHAR(120),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "push_device_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "chat_message_reactions_school_id_message_id_user_id_emoji_key"
  ON "public"."chat_message_reactions"("school_id", "message_id", "user_id", "emoji");
CREATE INDEX IF NOT EXISTS "chat_message_reactions_school_id_room_id_message_id_idx"
  ON "public"."chat_message_reactions"("school_id", "room_id", "message_id");

CREATE UNIQUE INDEX IF NOT EXISTS "chat_message_receipts_school_id_message_id_user_id_key"
  ON "public"."chat_message_receipts"("school_id", "message_id", "user_id");
CREATE INDEX IF NOT EXISTS "chat_message_receipts_school_id_room_id_user_id_idx"
  ON "public"."chat_message_receipts"("school_id", "room_id", "user_id");

CREATE INDEX IF NOT EXISTS "call_logs_school_id_started_at_idx"
  ON "public"."call_logs"("school_id", "started_at");
CREATE INDEX IF NOT EXISTS "call_logs_school_id_status_idx"
  ON "public"."call_logs"("school_id", "status");
CREATE INDEX IF NOT EXISTS "call_logs_school_id_room_id_idx"
  ON "public"."call_logs"("school_id", "room_id");

CREATE UNIQUE INDEX IF NOT EXISTS "tenant_comms_settings_school_id_key"
  ON "public"."tenant_comms_settings"("school_id");

CREATE UNIQUE INDEX IF NOT EXISTS "push_device_tokens_school_id_token_hash_key"
  ON "public"."push_device_tokens"("school_id", "token_hash");
CREATE INDEX IF NOT EXISTS "push_device_tokens_school_id_user_id_is_active_idx"
  ON "public"."push_device_tokens"("school_id", "user_id", "is_active");

DO $$ BEGIN
  ALTER TABLE "public"."chat_message_reactions" ADD CONSTRAINT "chat_message_reactions_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "public"."chat_message_reactions" ADD CONSTRAINT "chat_message_reactions_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "public"."chat_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."chat_message_receipts" ADD CONSTRAINT "chat_message_receipts_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "public"."chat_message_receipts" ADD CONSTRAINT "chat_message_receipts_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "public"."chat_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."call_logs" ADD CONSTRAINT "call_logs_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "public"."call_logs" ADD CONSTRAINT "call_logs_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "public"."chat_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."tenant_comms_settings" ADD CONSTRAINT "tenant_comms_settings_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."push_device_tokens" ADD CONSTRAINT "push_device_tokens_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'chat_message_reactions',
    'chat_message_receipts',
    'call_logs',
    'tenant_comms_settings',
    'push_device_tokens'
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

-- 6. Isolated Platform & Company Admin Communication Tables
CREATE TABLE IF NOT EXISTS "public"."platform_comms_rooms" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "room_type" VARCHAR(24) NOT NULL,
  "school_id" UUID,
  "support_ticket_id" UUID,
  "branch_code" VARCHAR(60),
  "title" VARCHAR(160) NOT NULL,
  "is_locked" BOOLEAN NOT NULL DEFAULT false,
  "last_message_at" TIMESTAMPTZ(6),
  "created_by_admin_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "platform_comms_rooms_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."platform_comms_members" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "room_id" UUID NOT NULL,
  "participant_type" VARCHAR(20) NOT NULL,
  "admin_id" UUID,
  "school_id" UUID,
  "user_id" UUID,
  "display_name" VARCHAR(160) NOT NULL,
  "role_label" VARCHAR(60) NOT NULL,
  "last_read_at" TIMESTAMPTZ(6),
  "unread_count" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "platform_comms_members_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."platform_comms_messages" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "room_id" UUID NOT NULL,
  "sender_type" VARCHAR(20) NOT NULL,
  "sender_id" UUID NOT NULL,
  "sender_name" VARCHAR(160) NOT NULL,
  "message_type" VARCHAR(24) NOT NULL DEFAULT 'TEXT',
  "body" TEXT NOT NULL,
  "attachment_key" VARCHAR(400),
  "reply_to_id" UUID,
  "edited_at" TIMESTAMPTZ(6),
  "deleted_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "platform_comms_messages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."platform_call_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "room_id" UUID NOT NULL,
  "caller_id" UUID NOT NULL,
  "caller_type" VARCHAR(20) NOT NULL,
  "call_type" VARCHAR(16) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'INITIATED',
  "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ended_at" TIMESTAMPTZ(6),
  "duration_seconds" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "platform_call_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "platform_comms_rooms_room_type_last_message_at_idx"
  ON "public"."platform_comms_rooms"("room_type", "last_message_at");
CREATE INDEX IF NOT EXISTS "platform_comms_rooms_school_id_idx"
  ON "public"."platform_comms_rooms"("school_id");
CREATE INDEX IF NOT EXISTS "platform_comms_rooms_support_ticket_id_idx"
  ON "public"."platform_comms_rooms"("support_ticket_id");

CREATE INDEX IF NOT EXISTS "platform_comms_members_room_id_idx"
  ON "public"."platform_comms_members"("room_id");
CREATE INDEX IF NOT EXISTS "platform_comms_members_admin_id_idx"
  ON "public"."platform_comms_members"("admin_id");
CREATE INDEX IF NOT EXISTS "platform_comms_members_school_id_user_id_idx"
  ON "public"."platform_comms_members"("school_id", "user_id");

CREATE INDEX IF NOT EXISTS "platform_comms_messages_room_id_created_at_idx"
  ON "public"."platform_comms_messages"("room_id", "created_at");
CREATE INDEX IF NOT EXISTS "platform_call_logs_room_id_started_at_idx"
  ON "public"."platform_call_logs"("room_id", "started_at");

DO $$ BEGIN
  ALTER TABLE "public"."platform_comms_members" ADD CONSTRAINT "platform_comms_members_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "public"."platform_comms_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "public"."platform_comms_messages" ADD CONSTRAINT "platform_comms_messages_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "public"."platform_comms_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "public"."platform_call_logs" ADD CONSTRAINT "platform_call_logs_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "public"."platform_comms_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
