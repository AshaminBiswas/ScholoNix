-- Normalized tenant-isolated Fees & Payments tables with PostgreSQL Row-Level Security (RLS)

CREATE TABLE IF NOT EXISTS "fee_categories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "school_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "description" VARCHAR(240),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fee_categories_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fee_categories_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "fee_categories_school_id_name_key" ON "fee_categories"("school_id", "name");
CREATE INDEX IF NOT EXISTS "fee_categories_school_id_sort_order_idx" ON "fee_categories"("school_id", "sort_order");

CREATE TABLE IF NOT EXISTS "fee_heads" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "school_id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "frequency" VARCHAR(30) NOT NULL,
    "default_amount_paise" INTEGER NOT NULL,
    "is_mandatory" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fee_heads_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fee_heads_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "fee_heads_school_id_code_key" ON "fee_heads"("school_id", "code");
CREATE INDEX IF NOT EXISTS "fee_heads_school_id_is_active_idx" ON "fee_heads"("school_id", "is_active");
CREATE INDEX IF NOT EXISTS "fee_heads_school_id_category_idx" ON "fee_heads"("school_id", "category");

CREATE TABLE IF NOT EXISTS "fee_structures" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "school_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "academic_year" VARCHAR(30) NOT NULL,
    "class_name" VARCHAR(60) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fee_structures_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fee_structures_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "fee_structures_school_id_academic_year_class_name_idx" ON "fee_structures"("school_id", "academic_year", "class_name");
CREATE INDEX IF NOT EXISTS "fee_structures_school_id_is_active_idx" ON "fee_structures"("school_id", "is_active");

CREATE TABLE IF NOT EXISTS "fee_structure_lines" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "school_id" UUID NOT NULL,
    "structure_id" UUID NOT NULL,
    "fee_head_id" VARCHAR(64) NOT NULL,
    "fee_head_code" VARCHAR(32) NOT NULL,
    "fee_head_name" VARCHAR(80) NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "frequency" VARCHAR(30) NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "due_date" VARCHAR(20),
    CONSTRAINT "fee_structure_lines_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fee_structure_lines_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "fee_structure_lines_structure_id_fkey" FOREIGN KEY ("structure_id") REFERENCES "fee_structures"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "fee_structure_lines_school_id_structure_id_idx" ON "fee_structure_lines"("school_id", "structure_id");
CREATE INDEX IF NOT EXISTS "fee_structure_lines_school_id_fee_head_id_idx" ON "fee_structure_lines"("school_id", "fee_head_id");

CREATE TABLE IF NOT EXISTS "student_fee_assignments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "school_id" UUID NOT NULL,
    "student_id" VARCHAR(64) NOT NULL,
    "student_name" VARCHAR(200) NOT NULL,
    "admission_number" VARCHAR(60) NOT NULL,
    "class_name" VARCHAR(60) NOT NULL,
    "section_name" VARCHAR(30) NOT NULL,
    "academic_year" VARCHAR(30) NOT NULL,
    "structure_id" VARCHAR(64),
    "fee_head_id" VARCHAR(64) NOT NULL,
    "fee_head_name" VARCHAR(80) NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "due_date" VARCHAR(20),
    "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "student_fee_assignments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "student_fee_assignments_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "student_fee_assignments_school_id_student_id_idx" ON "student_fee_assignments"("school_id", "student_id");
CREATE INDEX IF NOT EXISTS "student_fee_assignments_school_id_academic_year_class_name_idx" ON "student_fee_assignments"("school_id", "academic_year", "class_name");
CREATE INDEX IF NOT EXISTS "student_fee_assignments_school_id_status_idx" ON "student_fee_assignments"("school_id", "status");

CREATE TABLE IF NOT EXISTS "fee_concessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "school_id" UUID NOT NULL,
    "student_id" VARCHAR(64) NOT NULL,
    "assignment_id" VARCHAR(64) NOT NULL,
    "label" VARCHAR(80) NOT NULL,
    "type" VARCHAR(20) NOT NULL,
    "value" INTEGER NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "reason" VARCHAR(200) NOT NULL,
    "approved_by" VARCHAR(150) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fee_concessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fee_concessions_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "fee_concessions_school_id_student_id_idx" ON "fee_concessions"("school_id", "student_id");
CREATE INDEX IF NOT EXISTS "fee_concessions_school_id_assignment_id_idx" ON "fee_concessions"("school_id", "assignment_id");

CREATE TABLE IF NOT EXISTS "fee_receipt_payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "school_id" UUID NOT NULL,
    "receipt_number" VARCHAR(40) NOT NULL,
    "student_id" VARCHAR(64) NOT NULL,
    "student_name" VARCHAR(200) NOT NULL,
    "admission_number" VARCHAR(60) NOT NULL,
    "class_name" VARCHAR(60) NOT NULL,
    "section_name" VARCHAR(30) NOT NULL,
    "payment_date" VARCHAR(20) NOT NULL,
    "mode" VARCHAR(20) NOT NULL,
    "reference_number" VARCHAR(80),
    "idempotency_key" VARCHAR(80) NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "allocation_type" VARCHAR(20) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'POSTED',
    "notes" VARCHAR(240),
    "collected_by" VARCHAR(150) NOT NULL,
    "reversed_at" TIMESTAMPTZ(6),
    "reversed_by" VARCHAR(150),
    "reversal_reason" VARCHAR(240),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fee_receipt_payments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fee_receipt_payments_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "fee_receipt_payments_school_id_receipt_number_key" ON "fee_receipt_payments"("school_id", "receipt_number");
CREATE UNIQUE INDEX IF NOT EXISTS "fee_receipt_payments_school_id_idempotency_key_key" ON "fee_receipt_payments"("school_id", "idempotency_key");
CREATE INDEX IF NOT EXISTS "fee_receipt_payments_school_id_student_id_idx" ON "fee_receipt_payments"("school_id", "student_id");
CREATE INDEX IF NOT EXISTS "fee_receipt_payments_school_id_payment_date_idx" ON "fee_receipt_payments"("school_id", "payment_date");
CREATE INDEX IF NOT EXISTS "fee_receipt_payments_school_id_status_idx" ON "fee_receipt_payments"("school_id", "status");

CREATE TABLE IF NOT EXISTS "fee_settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "school_id" UUID NOT NULL,
    "next_receipt_sequence" INTEGER NOT NULL DEFAULT 1,
    "receipt_prefix" VARCHAR(20) NOT NULL DEFAULT 'FEE',
    "default_due_days" INTEGER NOT NULL DEFAULT 15,
    "allow_partial_payments" BOOLEAN NOT NULL DEFAULT true,
    "allow_advance_payments" BOOLEAN NOT NULL DEFAULT true,
    "auto_generate_receipts" BOOLEAN NOT NULL DEFAULT true,
    "late_fee_enabled" BOOLEAN NOT NULL DEFAULT false,
    "late_fee_amount_paise" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fee_settings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fee_settings_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "fee_settings_school_id_key" ON "fee_settings"("school_id");

-- Enforce Row-Level Security (RLS) for strict multi-tenant isolation
DO $$
DECLARE
    t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'fee_categories',
        'fee_heads',
        'fee_structures',
        'fee_structure_lines',
        'student_fee_assignments',
        'fee_concessions',
        'fee_receipt_payments',
        'fee_settings'
    ]
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', t);
        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I;', t);
        EXECUTE format(
            'CREATE POLICY tenant_isolation_policy ON %I USING (school_id = NULLIF(current_setting(''app.current_school_id'', true), '''')::uuid) WITH CHECK (school_id = NULLIF(current_setting(''app.current_school_id'', true), '''')::uuid);',
            t
        );
    END LOOP;
END $$;
