-- Normalized tenant-isolated School UPI / Payment Receiver configuration
-- and database-backed Fee Payment Orders with PostgreSQL Row-Level Security (RLS).

CREATE TABLE IF NOT EXISTS "public"."school_fee_payment_configs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "receiver_type" VARCHAR(24) NOT NULL DEFAULT 'UPI_ID',
  "upi_id" VARCHAR(120),
  "merchant_phone" VARCHAR(20),
  "upi_handle" VARCHAR(32),
  "payee_name" VARCHAR(120) NOT NULL,
  "settlement_mode" VARCHAR(24) NOT NULL DEFAULT 'DIRECT_UPI_UTR',
  "psp_provider" VARCHAR(24) NOT NULL DEFAULT 'DIRECT_UPI',
  "enabled_methods_json" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "is_upi_active" BOOLEAN NOT NULL DEFAULT false,
  "verified_at" TIMESTAMPTZ(6),
  "updated_by" VARCHAR(150),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "school_fee_payment_configs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "school_fee_payment_configs_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "school_fee_payment_configs_school_id_key"
  ON "public"."school_fee_payment_configs"("school_id");

CREATE TABLE IF NOT EXISTS "public"."fee_payment_orders" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "order_id" VARCHAR(64) NOT NULL,
  "student_id" VARCHAR(64) NOT NULL,
  "student_name" VARCHAR(200) NOT NULL,
  "admission_number" VARCHAR(60) NOT NULL,
  "class_name" VARCHAR(60) NOT NULL,
  "section_name" VARCHAR(30) NOT NULL,
  "payer_user_id" UUID NOT NULL,
  "payer_name" VARCHAR(150) NOT NULL,
  "idempotency_key" VARCHAR(120) NOT NULL,
  "fee_labels_json" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "assignment_ids_json" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "categories_json" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "amount_paise" INTEGER NOT NULL,
  "payment_mode" VARCHAR(24) NOT NULL,
  "receiver_upi_id" VARCHAR(120),
  "receiver_phone" VARCHAR(20),
  "receiver_name" VARCHAR(120),
  "upi_uri" TEXT,
  "psp_provider" VARCHAR(24) NOT NULL DEFAULT 'DIRECT_UPI',
  "provider_order_id" VARCHAR(120),
  "provider_txn_id" VARCHAR(120),
  "submitted_utr" VARCHAR(64),
  "status" VARCHAR(32) NOT NULL DEFAULT 'INITIATED',
  "failure_code" VARCHAR(64),
  "failure_reason" VARCHAR(240),
  "receipt_number" VARCHAR(40),
  "verified_by" VARCHAR(150),
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "settled_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fee_payment_orders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fee_payment_orders_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "fee_payment_orders_school_id_order_id_key"
  ON "public"."fee_payment_orders"("school_id", "order_id");
CREATE UNIQUE INDEX IF NOT EXISTS "fee_payment_orders_school_id_idempotency_key_key"
  ON "public"."fee_payment_orders"("school_id", "idempotency_key");
CREATE INDEX IF NOT EXISTS "fee_payment_orders_school_id_student_id_created_at_idx"
  ON "public"."fee_payment_orders"("school_id", "student_id", "created_at");
CREATE INDEX IF NOT EXISTS "fee_payment_orders_school_id_status_idx"
  ON "public"."fee_payment_orders"("school_id", "status");
CREATE INDEX IF NOT EXISTS "fee_payment_orders_school_id_submitted_utr_idx"
  ON "public"."fee_payment_orders"("school_id", "submitted_utr");
CREATE UNIQUE INDEX IF NOT EXISTS "fee_payment_orders_unique_active_utr"
  ON "public"."fee_payment_orders"("school_id", "submitted_utr")
  WHERE "submitted_utr" IS NOT NULL AND "status" IN ('AWAITING_VERIFICATION', 'PAID');

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['school_fee_payment_configs', 'fee_payment_orders']
  LOOP
    EXECUTE format('ALTER TABLE "public".%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('ALTER TABLE "public".%I FORCE ROW LEVEL SECURITY;', t);
    EXECUTE format('DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public".%I;', t);
    EXECUTE format(
      'CREATE POLICY "tenant_isolation_policy" ON "public".%I
         USING (
           "school_id" = NULLIF(current_setting(''app.current_school_id'', true), '''')::uuid
           OR COALESCE(current_setting(''app.platform_admin'', true), '''') = ''true''
         )
         WITH CHECK (
           "school_id" = NULLIF(current_setting(''app.current_school_id'', true), '''')::uuid
           OR COALESCE(current_setting(''app.platform_admin'', true), '''') = ''true''
         );',
      t
    );
  END LOOP;
END $$;
