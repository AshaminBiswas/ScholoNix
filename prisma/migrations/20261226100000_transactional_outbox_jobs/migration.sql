-- =============================================================================
-- Additive, Idempotent Forced-RLS Migration: Transactional Outbox & FK Indexes
-- 1. Creates `school_outbox_jobs` with strict tenant RLS + dispatcher claim GUC
-- 2. Adds partial indexes for low-overhead worker queue polling & lock recovery
-- 3. Adds 31 missing composite / foreign-key indexes identified in schema audit
-- =============================================================================

-- 1. Transactional Outbox table
CREATE TABLE IF NOT EXISTS "public"."school_outbox_jobs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "job_type" VARCHAR(60) NOT NULL,
  "idempotency_key" VARCHAR(140) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'QUEUED',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "max_attempts" INTEGER NOT NULL DEFAULT 5,
  "triggered_by" UUID NOT NULL,
  "actor_json" JSONB NOT NULL,
  "payload_json" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "result_summary_json" JSONB,
  "error_message" TEXT,
  "next_retry_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "locked_at" TIMESTAMPTZ(6),
  "locked_by" VARCHAR(100),
  "completed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "school_outbox_jobs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "school_outbox_jobs_school_id_job_type_idempotency_key_key"
  ON "public"."school_outbox_jobs"("school_id", "job_type", "idempotency_key");

CREATE INDEX IF NOT EXISTS "school_outbox_jobs_school_id_status_next_retry_at_idx"
  ON "public"."school_outbox_jobs"("school_id", "status", "next_retry_at");

CREATE INDEX IF NOT EXISTS "school_outbox_jobs_status_next_retry_at_idx"
  ON "public"."school_outbox_jobs"("status", "next_retry_at");

CREATE INDEX IF NOT EXISTS "school_outbox_jobs_school_id_created_at_idx"
  ON "public"."school_outbox_jobs"("school_id", "created_at");

-- Partial indexes keep dispatcher claim and stale-lock sweeps O(active queue)
CREATE INDEX IF NOT EXISTS "school_outbox_jobs_due_partial_idx"
  ON "public"."school_outbox_jobs"("next_retry_at", "created_at")
  WHERE "status" IN ('QUEUED', 'FAILED');

CREATE INDEX IF NOT EXISTS "school_outbox_jobs_locked_partial_idx"
  ON "public"."school_outbox_jobs"("locked_at")
  WHERE "status" = 'PROCESSING';

DO $$ BEGIN
  ALTER TABLE "public"."school_outbox_jobs"
    ADD CONSTRAINT "school_outbox_jobs_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "public"."school_outbox_jobs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."school_outbox_jobs" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."school_outbox_jobs";
CREATE POLICY "tenant_isolation_policy" ON "public"."school_outbox_jobs"
  USING (
    "school_id" = NULLIF(current_setting('app.current_school_id', true), '')::uuid
    OR current_setting('app.outbox_dispatcher', true) = 'true'
  )
  WITH CHECK (
    "school_id" = NULLIF(current_setting('app.current_school_id', true), '')::uuid
    OR current_setting('app.outbox_dispatcher', true) = 'true'
  );

-- 2. Missing foreign-key composite indexes (non-destructive, idempotent)
CREATE INDEX IF NOT EXISTS "schools_parent_school_id_idx"
  ON "public"."schools"("parent_school_id");

CREATE INDEX IF NOT EXISTS "otp_verifications_user_id_idx"
  ON "public"."otp_verifications"("user_id");

CREATE INDEX IF NOT EXISTS "student_promotion_decisions_school_id_batch_id_idx"
  ON "public"."student_promotion_decisions"("school_id", "batch_id");

CREATE INDEX IF NOT EXISTS "guardian_communications_school_id_student_id_idx"
  ON "public"."guardian_communications"("school_id", "student_id");

CREATE INDEX IF NOT EXISTS "academic_sections_school_id_room_id_idx"
  ON "public"."academic_sections"("school_id", "room_id");

CREATE INDEX IF NOT EXISTS "class_subject_assignments_school_id_subject_id_idx"
  ON "public"."class_subject_assignments"("school_id", "subject_id");

CREATE INDEX IF NOT EXISTS "academic_terms_school_id_session_id_idx"
  ON "public"."academic_terms"("school_id", "session_id");

CREATE INDEX IF NOT EXISTS "timetables_school_id_term_id_idx"
  ON "public"."timetables"("school_id", "term_id");

CREATE INDEX IF NOT EXISTS "timetable_slots_school_id_timetable_id_idx"
  ON "public"."timetable_slots"("school_id", "timetable_id");

CREATE INDEX IF NOT EXISTS "timetable_slots_school_id_class_id_idx"
  ON "public"."timetable_slots"("school_id", "class_id");

CREATE INDEX IF NOT EXISTS "timetable_slots_school_id_section_id_idx"
  ON "public"."timetable_slots"("school_id", "section_id");

CREATE INDEX IF NOT EXISTS "timetable_slots_school_id_subject_id_idx"
  ON "public"."timetable_slots"("school_id", "subject_id");

CREATE INDEX IF NOT EXISTS "timetable_class_working_days_school_id_setting_id_idx"
  ON "public"."timetable_class_working_days"("school_id", "setting_id");

CREATE INDEX IF NOT EXISTS "timetable_class_working_days_school_id_class_id_idx"
  ON "public"."timetable_class_working_days"("school_id", "class_id");

CREATE INDEX IF NOT EXISTS "timetable_holidays_school_id_setting_id_idx"
  ON "public"."timetable_holidays"("school_id", "setting_id");

CREATE INDEX IF NOT EXISTS "timetable_custom_rules_school_id_setting_id_idx"
  ON "public"."timetable_custom_rules"("school_id", "setting_id");

CREATE INDEX IF NOT EXISTS "staff_members_school_id_shift_id_idx"
  ON "public"."staff_members"("school_id", "shift_id");

CREATE INDEX IF NOT EXISTS "staff_leave_balances_school_id_leave_type_id_idx"
  ON "public"."staff_leave_balances"("school_id", "leave_type_id");

CREATE INDEX IF NOT EXISTS "staff_leave_requests_school_id_leave_type_id_idx"
  ON "public"."staff_leave_requests"("school_id", "leave_type_id");

CREATE INDEX IF NOT EXISTS "attendance_correction_logs_school_id_entry_id_idx"
  ON "public"."attendance_correction_logs"("school_id", "entry_id");

CREATE INDEX IF NOT EXISTS "staff_qr_sessions_school_id_branch_id_idx"
  ON "public"."staff_qr_sessions"("school_id", "branch_id");

CREATE INDEX IF NOT EXISTS "staff_qr_scan_events_school_id_session_id_idx"
  ON "public"."staff_qr_scan_events"("school_id", "session_id");

CREATE INDEX IF NOT EXISTS "platform_announcements_target_school_id_idx"
  ON "public"."platform_announcements"("target_school_id");

CREATE INDEX IF NOT EXISTS "school_events_school_id_category_id_idx"
  ON "public"."school_events"("school_id", "category_id");

CREATE INDEX IF NOT EXISTS "school_events_school_id_calendar_event_id_idx"
  ON "public"."school_events"("school_id", "calendar_event_id");

CREATE INDEX IF NOT EXISTS "school_events_school_id_room_id_idx"
  ON "public"."school_events"("school_id", "room_id");

CREATE INDEX IF NOT EXISTS "school_event_winners_school_id_student_id_idx"
  ON "public"."school_event_winners"("school_id", "student_id");

CREATE INDEX IF NOT EXISTS "school_event_venues_school_id_room_id_idx"
  ON "public"."school_event_venues"("school_id", "room_id");

CREATE INDEX IF NOT EXISTS "school_event_venues_school_id_event_id_idx"
  ON "public"."school_event_venues"("school_id", "event_id");

CREATE INDEX IF NOT EXISTS "chat_reports_school_id_room_id_idx"
  ON "public"."chat_reports"("school_id", "room_id");

CREATE INDEX IF NOT EXISTS "chat_reports_school_id_message_id_idx"
  ON "public"."chat_reports"("school_id", "message_id");
