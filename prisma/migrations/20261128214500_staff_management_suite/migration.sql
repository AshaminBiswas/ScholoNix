-- Unified School Staff Management, Attendance, Leaves & Payroll Suite Migration
-- Idempotent & Supabase-safe (RLS + Backfill from teachers & users)

CREATE TABLE IF NOT EXISTS "staff_shifts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "start_time" VARCHAR(10) NOT NULL DEFAULT '08:00',
  "end_time" VARCHAR(10) NOT NULL DEFAULT '15:30',
  "grace_minutes" INTEGER NOT NULL DEFAULT 15,
  "working_days_mask" VARCHAR(10) NOT NULL DEFAULT '1111110',
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_shifts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_shifts_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_shifts_school_name_unique" UNIQUE ("school_id", "name")
);
CREATE INDEX IF NOT EXISTS "idx_staff_shifts_school" ON "staff_shifts"("school_id");

CREATE TABLE IF NOT EXISTS "staff_members" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "user_id" UUID,
  "teacher_profile_id" UUID,
  "shift_id" UUID,
  "reporting_manager_id" UUID,
  "employee_code" VARCHAR(40) NOT NULL,
  "full_name" VARCHAR(255) NOT NULL,
  "phone" VARCHAR(30) NOT NULL,
  "normalized_phone" VARCHAR(30),
  "email" VARCHAR(255),
  "gender" VARCHAR(30),
  "staff_category" VARCHAR(40) NOT NULL DEFAULT 'OPERATIONS',
  "department" VARCHAR(80) NOT NULL DEFAULT 'Administration',
  "designation" VARCHAR(100) NOT NULL DEFAULT 'Staff',
  "employment_type" VARCHAR(30) NOT NULL DEFAULT 'FULL_TIME',
  "qualification" VARCHAR(150),
  "experience_years" INTEGER NOT NULL DEFAULT 0,
  "joining_date" DATE,
  "emergency_contact_name" VARCHAR(150),
  "emergency_contact_phone" VARCHAR(30),
  "bank_name" VARCHAR(120),
  "bank_account_masked" VARCHAR(40),
  "ifsc_code" VARCHAR(20),
  "pan_masked" VARCHAR(20),
  "portal_status" VARCHAR(30) NOT NULL DEFAULT 'NOT_INVITED',
  "status" VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
  "notes" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_members_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_members_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_members_shift_fkey" FOREIGN KEY ("shift_id") REFERENCES "staff_shifts"("id") ON DELETE SET NULL,
  CONSTRAINT "staff_members_school_emp_code_unique" UNIQUE ("school_id", "employee_code")
);
CREATE INDEX IF NOT EXISTS "idx_staff_members_cat_status" ON "staff_members"("school_id", "staff_category", "status");
CREATE INDEX IF NOT EXISTS "idx_staff_members_dept" ON "staff_members"("school_id", "department");
CREATE INDEX IF NOT EXISTS "idx_staff_members_user" ON "staff_members"("school_id", "user_id");
CREATE INDEX IF NOT EXISTS "idx_staff_members_teacher" ON "staff_members"("school_id", "teacher_profile_id");

CREATE TABLE IF NOT EXISTS "staff_attendance_records" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "staff_id" UUID NOT NULL,
  "attendance_date" DATE NOT NULL,
  "status" VARCHAR(25) NOT NULL DEFAULT 'PRESENT',
  "check_in_time" VARCHAR(15),
  "check_out_time" VARCHAR(15),
  "remarks" VARCHAR(300),
  "marked_by_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_attendance_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_att_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_att_staff_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_members"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_att_unique_day" UNIQUE ("school_id", "staff_id", "attendance_date")
);
CREATE INDEX IF NOT EXISTS "idx_staff_att_date" ON "staff_attendance_records"("school_id", "attendance_date");
CREATE INDEX IF NOT EXISTS "idx_staff_att_staff" ON "staff_attendance_records"("school_id", "staff_id");

CREATE TABLE IF NOT EXISTS "staff_leave_types" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "code" VARCHAR(20) NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "annual_quota" INTEGER NOT NULL DEFAULT 12,
  "is_paid" BOOLEAN NOT NULL DEFAULT true,
  "carry_forward" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_leave_types_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_lt_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_lt_school_code_unique" UNIQUE ("school_id", "code")
);
CREATE INDEX IF NOT EXISTS "idx_staff_lt_school" ON "staff_leave_types"("school_id");

CREATE TABLE IF NOT EXISTS "staff_leave_balances" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "staff_id" UUID NOT NULL,
  "leave_type_id" UUID NOT NULL,
  "year" INTEGER NOT NULL,
  "allocated_half" INTEGER NOT NULL DEFAULT 24,
  "used_half" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_leave_balances_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_lb_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_lb_staff_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_members"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_lb_lt_fkey" FOREIGN KEY ("leave_type_id") REFERENCES "staff_leave_types"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_lb_unique_year" UNIQUE ("school_id", "staff_id", "leave_type_id", "year")
);
CREATE INDEX IF NOT EXISTS "idx_staff_lb_year" ON "staff_leave_balances"("school_id", "year");

CREATE TABLE IF NOT EXISTS "staff_leave_requests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "staff_id" UUID NOT NULL,
  "leave_type_id" UUID NOT NULL,
  "from_date" DATE NOT NULL,
  "to_date" DATE NOT NULL,
  "half_days_count" INTEGER NOT NULL DEFAULT 2,
  "reason" TEXT NOT NULL,
  "status" VARCHAR(25) NOT NULL DEFAULT 'PENDING',
  "reviewed_by_id" UUID,
  "reviewed_by" VARCHAR(150),
  "review_remarks" VARCHAR(400),
  "reviewed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_leave_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_lr_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_lr_staff_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_members"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_lr_lt_fkey" FOREIGN KEY ("leave_type_id") REFERENCES "staff_leave_types"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "idx_staff_lr_status_date" ON "staff_leave_requests"("school_id", "status", "from_date");
CREATE INDEX IF NOT EXISTS "idx_staff_lr_staff" ON "staff_leave_requests"("school_id", "staff_id");

CREATE TABLE IF NOT EXISTS "staff_salary_structures" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "staff_id" UUID NOT NULL,
  "effective_from" DATE NOT NULL,
  "basic_paise" INTEGER NOT NULL DEFAULT 0,
  "hra_paise" INTEGER NOT NULL DEFAULT 0,
  "allowances_paise" INTEGER NOT NULL DEFAULT 0,
  "deductions_paise" INTEGER NOT NULL DEFAULT 0,
  "net_template_paise" INTEGER NOT NULL DEFAULT 0,
  "notes" VARCHAR(300),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_salary_structures_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_sal_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_sal_staff_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_members"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "idx_staff_sal_eff" ON "staff_salary_structures"("school_id", "staff_id", "effective_from");

CREATE TABLE IF NOT EXISTS "staff_payroll_runs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "year" INTEGER NOT NULL,
  "month" INTEGER NOT NULL,
  "idempotency_key" VARCHAR(100) NOT NULL,
  "status" VARCHAR(25) NOT NULL DEFAULT 'DRAFT',
  "working_days" INTEGER NOT NULL DEFAULT 26,
  "total_staff" INTEGER NOT NULL DEFAULT 0,
  "total_gross_paise" INTEGER NOT NULL DEFAULT 0,
  "total_deduction_paise" INTEGER NOT NULL DEFAULT 0,
  "total_net_paise" INTEGER NOT NULL DEFAULT 0,
  "created_by_id" UUID,
  "approved_by_id" UUID,
  "approved_by_name" VARCHAR(150),
  "approved_at" TIMESTAMPTZ(6),
  "paid_at" TIMESTAMPTZ(6),
  "notes" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_payroll_runs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_pr_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_pr_unique_period" UNIQUE ("school_id", "year", "month"),
  CONSTRAINT "staff_pr_unique_idemp" UNIQUE ("school_id", "idempotency_key")
);
CREATE INDEX IF NOT EXISTS "idx_staff_pr_status" ON "staff_payroll_runs"("school_id", "status");

CREATE TABLE IF NOT EXISTS "staff_payslips" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "payroll_run_id" UUID NOT NULL,
  "staff_id" UUID NOT NULL,
  "working_days" INTEGER NOT NULL DEFAULT 26,
  "present_half_days" INTEGER NOT NULL DEFAULT 52,
  "lop_half_days" INTEGER NOT NULL DEFAULT 0,
  "gross_paise" INTEGER NOT NULL DEFAULT 0,
  "deduction_paise" INTEGER NOT NULL DEFAULT 0,
  "net_paise" INTEGER NOT NULL DEFAULT 0,
  "breakdown_json" JSONB,
  "status" VARCHAR(25) NOT NULL DEFAULT 'DRAFT',
  "payment_ref" VARCHAR(120),
  "paid_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_payslips_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_ps_school_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_ps_run_fkey" FOREIGN KEY ("payroll_run_id") REFERENCES "staff_payroll_runs"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_ps_staff_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_members"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_ps_unique_run_staff" UNIQUE ("school_id", "payroll_run_id", "staff_id")
);
CREATE INDEX IF NOT EXISTS "idx_staff_ps_staff" ON "staff_payslips"("school_id", "staff_id");

-- Tenant Isolation RLS across all 9 Staff HR/Payroll tables (Idempotent, DROP-free)
DO $$
DECLARE
  tbl TEXT;
  policy_exists BOOLEAN;
  tables TEXT[] := ARRAY[
    'staff_shifts',
    'staff_members',
    'staff_attendance_records',
    'staff_leave_types',
    'staff_leave_balances',
    'staff_leave_requests',
    'staff_salary_structures',
    'staff_payroll_runs',
    'staff_payslips'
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

-- Idempotent Backfill from existing Teachers -> StaffMembers
INSERT INTO "staff_members" (
  "school_id", "user_id", "teacher_profile_id", "employee_code", "full_name",
  "phone", "normalized_phone", "email", "gender", "staff_category",
  "department", "designation", "qualification", "experience_years",
  "joining_date", "portal_status", "status", "notes"
)
SELECT
  t."school_id", t."user_id", t."id", t."employee_code", t."full_name",
  t."phone", t."normalized_phone", t."email", t."gender", 'TEACHING',
  t."department", t."designation", t."qualification", t."experience_years",
  t."joining_date", t."portal_status", t."status", t."notes"
FROM "teachers" t
WHERE NOT EXISTS (
  SELECT 1 FROM "staff_members" s
  WHERE s."school_id" = t."school_id"
    AND (s."teacher_profile_id" = t."id" OR s."employee_code" = t."employee_code")
);

-- Idempotent Backfill from non-student/non-parent Users -> StaffMembers
INSERT INTO "staff_members" (
  "school_id", "user_id", "employee_code", "full_name", "phone",
  "normalized_phone", "email", "staff_category", "department",
  "designation", "portal_status", "status"
)
SELECT
  u."school_id",
  u."id",
  'STF-' || upper(substr(replace(u."id"::text, '-', ''), 1, 6)),
  u."name",
  u."phone",
  NULLIF(regexp_replace(COALESCE(u."phone", ''), '[^0-9+]', '', 'g'), ''),
  u."email",
  CASE
    WHEN u."role" IN ('SCHOOL_ADMIN', 'PRINCIPAL') THEN 'ADMIN'
    WHEN u."role" = 'ACCOUNTANT' THEN 'FINANCE'
    WHEN u."role" = 'TEACHER' THEN 'TEACHING'
    ELSE 'OPERATIONS'
  END,
  CASE
    WHEN u."role" IN ('SCHOOL_ADMIN', 'PRINCIPAL') THEN 'Leadership & Admin'
    WHEN u."role" = 'ACCOUNTANT' THEN 'Finance & Accounts'
    WHEN u."role" = 'TEACHER' THEN 'Academics'
    ELSE 'Operations'
  END,
  CASE
    WHEN u."role" = 'PRINCIPAL' THEN 'Principal'
    WHEN u."role" = 'SCHOOL_ADMIN' THEN 'School Administrator'
    WHEN u."role" = 'ACCOUNTANT' THEN 'Accountant'
    WHEN u."role" = 'TEACHER' THEN 'Teacher'
    ELSE 'Office Staff'
  END,
  CASE WHEN u."status" = 'ACTIVE' THEN 'ACTIVE' ELSE 'INVITED' END,
  CASE WHEN u."status" = 'ACTIVE' THEN 'ACTIVE' ELSE 'INACTIVE' END
FROM "users" u
WHERE u."school_id" IS NOT NULL
  AND u."role" IN ('SCHOOL_ADMIN', 'PRINCIPAL', 'ACCOUNTANT', 'STAFF', 'TEACHER')
  AND NOT EXISTS (
    SELECT 1 FROM "staff_members" s
    WHERE s."school_id" = u."school_id" AND s."user_id" = u."id"
  );
