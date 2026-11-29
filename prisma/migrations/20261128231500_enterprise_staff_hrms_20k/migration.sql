-- Enterprise 20,000+ Staff HRMS Migration (Branches, Dynamic QR Attendance, Leave Ledger, FDP/Training, Tasks, Performance & Exit Lifecycle)
-- Idempotent & Supabase-safe (RLS included)

CREATE TABLE IF NOT EXISTS "school_branches" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "code" VARCHAR(40) NOT NULL,
  "city" VARCHAR(100),
  "is_main" BOOLEAN NOT NULL DEFAULT false,
  "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "school_branches_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "school_branches_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "school_branches_school_code_unique" UNIQUE ("school_id", "code")
);
CREATE INDEX IF NOT EXISTS "idx_school_branches_school" ON "school_branches"("school_id");

ALTER TABLE "staff_members" ADD COLUMN IF NOT EXISTS "branch_id" UUID;
ALTER TABLE "staff_members" ADD COLUMN IF NOT EXISTS "exit_date" DATE;
ALTER TABLE "staff_members" ADD COLUMN IF NOT EXISTS "exit_reason" VARCHAR(400);
CREATE INDEX IF NOT EXISTS "idx_staff_members_branch" ON "staff_members"("school_id", "branch_id");
CREATE INDEX IF NOT EXISTS "idx_staff_members_fullname" ON "staff_members"("school_id", "full_name");

CREATE TABLE IF NOT EXISTS "staff_qr_sessions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "branch_id" UUID,
  "nonce" VARCHAR(80) NOT NULL,
  "issued_by_id" UUID,
  "issued_by_name" VARCHAR(150) NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "revoked_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_qr_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_qr_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_qr_branch_fkey" FOREIGN KEY ("branch_id") REFERENCES "school_branches"("id") ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS "idx_staff_qr_sessions_exp" ON "staff_qr_sessions"("school_id", "expires_at");

CREATE TABLE IF NOT EXISTS "staff_qr_scan_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "session_id" UUID NOT NULL,
  "staff_id" UUID NOT NULL,
  "event_type" VARCHAR(20) NOT NULL DEFAULT 'CHECK_IN',
  "idempotency_key" VARCHAR(120) NOT NULL,
  "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_qr_scan_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_qrs_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_qrs_sess_fkey" FOREIGN KEY ("session_id") REFERENCES "staff_qr_sessions"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_qrs_staff_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_members"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_qrs_unique_idemp" UNIQUE ("school_id", "idempotency_key")
);
CREATE INDEX IF NOT EXISTS "idx_staff_qr_scans_staff" ON "staff_qr_scan_events"("school_id", "staff_id", "occurred_at");

CREATE TABLE IF NOT EXISTS "staff_leave_transactions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "staff_id" UUID NOT NULL,
  "leave_type_code" VARCHAR(20) NOT NULL,
  "year" INTEGER NOT NULL,
  "transaction_type" VARCHAR(30) NOT NULL,
  "delta_half" INTEGER NOT NULL,
  "balance_after_half" INTEGER NOT NULL,
  "reference_id" VARCHAR(80),
  "remarks" VARCHAR(300),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_leave_transactions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_ltx_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_ltx_staff_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_members"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "idx_staff_ltx_staff_yr" ON "staff_leave_transactions"("school_id", "staff_id", "year");

CREATE TABLE IF NOT EXISTS "staff_training_records" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "staff_id" UUID NOT NULL,
  "record_type" VARCHAR(30) NOT NULL DEFAULT 'FDP',
  "title" VARCHAR(250) NOT NULL,
  "organizer" VARCHAR(180) NOT NULL,
  "completed_at" DATE,
  "hours_or_count" INTEGER NOT NULL DEFAULT 0,
  "reference_url" VARCHAR(500),
  "status" VARCHAR(25) NOT NULL DEFAULT 'COMPLETED',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_training_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_tr_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_tr_staff_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_members"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "idx_staff_tr_staff" ON "staff_training_records"("school_id", "staff_id", "record_type");

CREATE TABLE IF NOT EXISTS "staff_task_assignments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "staff_id" UUID NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "description" TEXT,
  "priority" VARCHAR(20) NOT NULL DEFAULT 'MEDIUM',
  "due_date" DATE,
  "status" VARCHAR(25) NOT NULL DEFAULT 'PENDING',
  "assigned_by_name" VARCHAR(150) NOT NULL,
  "completed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_task_assignments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_task_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_task_staff_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_members"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "idx_staff_tasks_staff" ON "staff_task_assignments"("school_id", "staff_id", "status");

CREATE TABLE IF NOT EXISTS "staff_performance_reviews" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "staff_id" UUID NOT NULL,
  "review_period" VARCHAR(60) NOT NULL,
  "rating" INTEGER NOT NULL DEFAULT 4,
  "reviewer_name" VARCHAR(150) NOT NULL,
  "goals" TEXT,
  "feedback" TEXT,
  "status" VARCHAR(25) NOT NULL DEFAULT 'FINALIZED',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_performance_reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_perf_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_perf_staff_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_members"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "idx_staff_perf_staff" ON "staff_performance_reviews"("school_id", "staff_id");

CREATE TABLE IF NOT EXISTS "staff_status_history" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "staff_id" UUID NOT NULL,
  "old_status" VARCHAR(30) NOT NULL,
  "new_status" VARCHAR(30) NOT NULL,
  "reason" VARCHAR(400) NOT NULL,
  "clearance_done" BOOLEAN NOT NULL DEFAULT false,
  "changed_by_name" VARCHAR(150) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_status_history_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_hist_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_hist_staff_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_members"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "idx_staff_hist_staff" ON "staff_status_history"("school_id", "staff_id");

-- RLS across all 8 new Enterprise Staff HRMS tables (Idempotent, DROP-free)
DO $$
DECLARE
  tbl TEXT;
  policy_exists BOOLEAN;
  tables TEXT[] := ARRAY[
    'school_branches',
    'staff_qr_sessions',
    'staff_qr_scan_events',
    'staff_leave_transactions',
    'staff_training_records',
    'staff_task_assignments',
    'staff_performance_reviews',
    'staff_status_history'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    SELECT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = tbl AND policyname = 'tenant_isolation_policy'
    ) INTO policy_exists;
    IF NOT policy_exists THEN
      EXECUTE format(
        'CREATE POLICY tenant_isolation_policy ON %I USING (
          school_id = NULLIF(current_setting(''app.current_school_id'', true), '''')::uuid
          OR COALESCE(current_setting(''app.platform_admin'', true), '''') = ''true''
        ) WITH CHECK (
          school_id = NULLIF(current_setting(''app.current_school_id'', true), '''')::uuid
          OR COALESCE(current_setting(''app.platform_admin'', true), '''') = ''true''
        )',
        tbl
      );
    END IF;
  END LOOP;
END $$;

-- Seed CCL (Compensatory Casual Leave) for existing schools if missing
INSERT INTO "staff_leave_types" ("school_id", "code", "name", "annual_quota", "is_paid", "carry_forward")
SELECT s."id", 'CCL', 'Compensatory Casual Leave', 6, true, false
FROM "schools" s
WHERE NOT EXISTS (
  SELECT 1 FROM "staff_leave_types" lt
  WHERE lt."school_id" = s."id" AND lt."code" = 'CCL'
);
