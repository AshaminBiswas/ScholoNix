-- Phase 3 Scalability: BRIN Time-Series Indexes + Non-Destructive Partitioned Cold Archive Tables
-- Safe, additive, idempotent migration (no locks/drops on active production tables).

-- 1. BRIN indexes (100x+ smaller than B-tree on billion-row append-only timestamp columns)
CREATE INDEX IF NOT EXISTS "attendance_entries_created_at_brin_idx"
  ON "public"."attendance_entries" USING brin ("created_at");

CREATE INDEX IF NOT EXISTS "staff_attendance_records_date_brin_idx"
  ON "public"."staff_attendance_records" USING brin ("attendance_date");

CREATE INDEX IF NOT EXISTS "staff_qr_scan_events_occurred_at_brin_idx"
  ON "public"."staff_qr_scan_events" USING brin ("occurred_at");

CREATE INDEX IF NOT EXISTS "audit_logs_created_at_brin_idx"
  ON "public"."audit_logs" USING brin ("created_at");

-- 2. Range-Partitioned Cold Archive Tables (by archive timestamp / academic year window)
CREATE TABLE IF NOT EXISTS "public"."attendance_entries_archive" (
  "id" UUID NOT NULL,
  "school_id" UUID NOT NULL,
  "session_id" UUID NOT NULL,
  "student_id" UUID NOT NULL,
  "student_name" VARCHAR(200) NOT NULL,
  "admission_number" VARCHAR(40) NOT NULL,
  "status" VARCHAR(25) NOT NULL,
  "marked_by_name" VARCHAR(150) NOT NULL,
  "original_created_at" TIMESTAMPTZ(6) NOT NULL,
  "archived_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("id", "original_created_at")
) PARTITION BY RANGE ("original_created_at");

CREATE TABLE IF NOT EXISTS "public"."audit_logs_archive" (
  "id" UUID NOT NULL,
  "school_id" UUID,
  "actor_id" UUID,
  "action" VARCHAR(100) NOT NULL,
  "entity_type" VARCHAR(100) NOT NULL,
  "entity_id" VARCHAR(120) NOT NULL,
  "details" JSONB,
  "original_created_at" TIMESTAMPTZ(6) NOT NULL,
  "archived_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("id", "original_created_at")
) PARTITION BY RANGE ("original_created_at");

-- Initial baseline annual archive partitions + default catch-all partition
CREATE TABLE IF NOT EXISTS "public"."attendance_entries_archive_2025"
  PARTITION OF "public"."attendance_entries_archive"
  FOR VALUES FROM ('2025-01-01T00:00:00Z') TO ('2026-01-01T00:00:00Z');

CREATE TABLE IF NOT EXISTS "public"."attendance_entries_archive_2026"
  PARTITION OF "public"."attendance_entries_archive"
  FOR VALUES FROM ('2026-01-01T00:00:00Z') TO ('2027-01-01T00:00:00Z');

CREATE TABLE IF NOT EXISTS "public"."attendance_entries_archive_default"
  PARTITION OF "public"."attendance_entries_archive" DEFAULT;

CREATE TABLE IF NOT EXISTS "public"."audit_logs_archive_2025"
  PARTITION OF "public"."audit_logs_archive"
  FOR VALUES FROM ('2025-01-01T00:00:00Z') TO ('2026-01-01T00:00:00Z');

CREATE TABLE IF NOT EXISTS "public"."audit_logs_archive_2026"
  PARTITION OF "public"."audit_logs_archive"
  FOR VALUES FROM ('2026-01-01T00:00:00Z') TO ('2027-01-01T00:00:00Z');

CREATE TABLE IF NOT EXISTS "public"."audit_logs_archive_default"
  PARTITION OF "public"."audit_logs_archive" DEFAULT;

CREATE INDEX IF NOT EXISTS "attendance_entries_archive_school_idx"
  ON "public"."attendance_entries_archive" ("school_id", "original_created_at");

CREATE INDEX IF NOT EXISTS "audit_logs_archive_school_idx"
  ON "public"."audit_logs_archive" ("school_id", "original_created_at");
