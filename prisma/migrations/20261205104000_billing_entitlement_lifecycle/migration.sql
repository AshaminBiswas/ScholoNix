-- Billing & Entitlement Lifecycle Automation Migration
-- Idempotent DDL for Addon, SchoolAddon, TenantUsageCounter, BillingWebhookEvent,
-- SaaSSubscriptionStatus extensions, and School.grace_period_ends_at

DO $$ BEGIN
  ALTER TYPE "public"."SaaSSubscriptionStatus" ADD VALUE IF NOT EXISTS 'GRACE_PERIOD';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TYPE "public"."SaaSSubscriptionStatus" ADD VALUE IF NOT EXISTS 'SUSPENDED';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "public"."schools"
  ADD COLUMN IF NOT EXISTS "grace_period_ends_at" TIMESTAMPTZ(6);

CREATE TABLE IF NOT EXISTS "public"."addons" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(60) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "description" TEXT,
  "addon_type" VARCHAR(30) NOT NULL,
  "target_key" VARCHAR(60) NOT NULL,
  "quota_delta" INTEGER NOT NULL DEFAULT 0,
  "monthly_price_paise" INTEGER NOT NULL DEFAULT 0,
  "annual_price_paise" INTEGER NOT NULL DEFAULT 0,
  "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "addons_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "addons_code_key" ON "public"."addons" ("code");
CREATE INDEX IF NOT EXISTS "addons_is_active_addon_type_idx" ON "public"."addons" ("is_active", "addon_type");

CREATE TABLE IF NOT EXISTS "public"."school_addons" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "addon_id" UUID NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "status" VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
  "activated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "expires_at" TIMESTAMPTZ(6),
  "invoice_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "school_addons_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "school_addons_school_id_addon_id_key" ON "public"."school_addons" ("school_id", "addon_id");
CREATE INDEX IF NOT EXISTS "school_addons_school_id_status_idx" ON "public"."school_addons" ("school_id", "status");

DO $$ BEGIN
  ALTER TABLE "public"."school_addons"
    ADD CONSTRAINT "school_addons_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "public"."school_addons"
    ADD CONSTRAINT "school_addons_addon_id_fkey"
    FOREIGN KEY ("addon_id") REFERENCES "public"."addons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "public"."school_addons" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."school_addons" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."school_addons";
CREATE POLICY "tenant_isolation_policy" ON "public"."school_addons"
  USING ("school_id"::text = current_setting('app.current_school_id', true))
  WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true));

CREATE TABLE IF NOT EXISTS "public"."tenant_usage_counters" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "metric_key" VARCHAR(60) NOT NULL,
  "period_key" VARCHAR(24) NOT NULL DEFAULT 'LIFETIME',
  "current_value" INTEGER NOT NULL DEFAULT 0,
  "soft_limit" INTEGER,
  "hard_limit" INTEGER,
  "last_synced_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "tenant_usage_counters_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "tenant_usage_counters_school_id_metric_key_period_key_key"
  ON "public"."tenant_usage_counters" ("school_id", "metric_key", "period_key");
CREATE INDEX IF NOT EXISTS "tenant_usage_counters_school_id_metric_key_idx"
  ON "public"."tenant_usage_counters" ("school_id", "metric_key");

DO $$ BEGIN
  ALTER TABLE "public"."tenant_usage_counters"
    ADD CONSTRAINT "tenant_usage_counters_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "public"."tenant_usage_counters" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."tenant_usage_counters" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."tenant_usage_counters";
CREATE POLICY "tenant_isolation_policy" ON "public"."tenant_usage_counters"
  USING ("school_id"::text = current_setting('app.current_school_id', true))
  WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true));

CREATE TABLE IF NOT EXISTS "public"."billing_webhook_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "provider" VARCHAR(30) NOT NULL,
  "provider_event_id" VARCHAR(160) NOT NULL,
  "event_type" VARCHAR(120) NOT NULL,
  "school_id" UUID,
  "invoice_id" UUID,
  "signature_valid" BOOLEAN NOT NULL DEFAULT false,
  "processing_status" VARCHAR(30) NOT NULL DEFAULT 'PROCESSED',
  "amount_paise" INTEGER,
  "currency" VARCHAR(10),
  "payload_json" JSONB,
  "error_message" TEXT,
  "processed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "billing_webhook_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "billing_webhook_events_provider_provider_event_id_key"
  ON "public"."billing_webhook_events" ("provider", "provider_event_id");
CREATE INDEX IF NOT EXISTS "billing_webhook_events_school_id_processed_at_idx"
  ON "public"."billing_webhook_events" ("school_id", "processed_at");

DO $$ BEGIN
  ALTER TABLE "public"."billing_webhook_events"
    ADD CONSTRAINT "billing_webhook_events_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
