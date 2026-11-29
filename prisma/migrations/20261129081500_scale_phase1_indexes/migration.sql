-- Phase 1A Scalability Composite Indexes for 20k Schools & 5M Students + Guardians
-- Uses IF NOT EXISTS so re-application in Supabase SQL Editor is idempotent.

CREATE INDEX IF NOT EXISTS "students_school_id_student_name_idx"
  ON "public"."students" ("school_id", "student_name");

CREATE INDEX IF NOT EXISTS "students_school_id_guardian_phone_idx"
  ON "public"."students" ("school_id", "guardian_phone");

CREATE INDEX IF NOT EXISTS "guardians_school_id_full_name_idx"
  ON "public"."guardians" ("school_id", "full_name");

CREATE INDEX IF NOT EXISTS "attendance_entries_school_id_session_id_status_idx"
  ON "public"."attendance_entries" ("school_id", "session_id", "status");
