-- 50k Concurrent Users Scalability Pack: Additive Hot-Path Composite & BRIN Indexes
-- Safe, additive, idempotent migration (no column drops, no destructive changes).
-- NOTE: On very large live production tables, apply via CONCURRENTLY in a maintenance window
-- outside a transaction block if you want zero write-blocking during index build.

CREATE INDEX IF NOT EXISTS "users_school_id_status_idx"
  ON "public"."users" ("school_id", "status");

CREATE INDEX IF NOT EXISTS "users_school_id_role_status_idx"
  ON "public"."users" ("school_id", "role", "status");

CREATE INDEX IF NOT EXISTS "otp_verifications_identifier_channel_purpose_verified_at_exp_idx"
  ON "public"."otp_verifications" ("identifier", "channel", "purpose", "verified_at", "expires_at");

CREATE INDEX IF NOT EXISTS "user_sessions_user_id_revoked_at_expires_at_idx"
  ON "public"."user_sessions" ("user_id", "revoked_at", "expires_at");

CREATE INDEX IF NOT EXISTS "platform_admin_sessions_admin_id_revoked_at_expires_at_idx"
  ON "public"."platform_admin_sessions" ("admin_id", "revoked_at", "expires_at");

CREATE INDEX IF NOT EXISTS "audit_logs_action_entity_type_entity_id_created_at_idx"
  ON "public"."audit_logs" ("action", "entity_type", "entity_id", "created_at");

CREATE INDEX IF NOT EXISTS "audit_logs_ip_address_created_at_idx"
  ON "public"."audit_logs" ("ip_address", "created_at");

CREATE INDEX IF NOT EXISTS "bus_trips_school_id_status_started_at_idx"
  ON "public"."bus_trips" ("school_id", "status", "started_at");

CREATE INDEX IF NOT EXISTS "fee_receipt_payments_school_id_status_created_at_idx"
  ON "public"."fee_receipt_payments" ("school_id", "status", "created_at");

CREATE INDEX IF NOT EXISTS "chat_room_members_school_id_user_id_unread_count_idx"
  ON "public"."chat_room_members" ("school_id", "user_id", "unread_count");

CREATE INDEX IF NOT EXISTS "chat_messages_school_id_attachment_id_idx"
  ON "public"."chat_messages" ("school_id", "attachment_id");

CREATE INDEX IF NOT EXISTS "chat_messages_created_at_brin_idx"
  ON "public"."chat_messages" USING brin ("created_at");

CREATE INDEX IF NOT EXISTS "call_logs_school_id_room_id_started_at_idx"
  ON "public"."call_logs" ("school_id", "room_id", "started_at");

CREATE INDEX IF NOT EXISTS "call_logs_school_id_caller_user_id_started_at_idx"
  ON "public"."call_logs" ("school_id", "caller_user_id", "started_at");
