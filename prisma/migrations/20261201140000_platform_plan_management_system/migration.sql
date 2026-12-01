-- =============================================================================
-- Company Subscription Plan Management, Coupons, Settings & Invoice Discounts
-- Idempotent & Neon/Postgres-safe migration
-- =============================================================================

ALTER TABLE "schools"
  ADD COLUMN IF NOT EXISTS "plan_code" VARCHAR(60);

ALTER TABLE "platform_subscription_invoices"
  ADD COLUMN IF NOT EXISTS "coupon_code" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "discount_paise" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "platform_plans" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(60) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "tagline" VARCHAR(255) NOT NULL,
  "base_plan_tier" "SaaSPlan" NOT NULL DEFAULT 'PROFESSIONAL',
  "monthly_paise" INTEGER NOT NULL DEFAULT 0,
  "yearly_paise" INTEGER NOT NULL DEFAULT 0,
  "is_custom_pricing" BOOLEAN NOT NULL DEFAULT false,
  "custom_price_label" VARCHAR(60),
  "max_students" INTEGER NOT NULL DEFAULT 500,
  "max_staff" INTEGER NOT NULL DEFAULT 50,
  "badge_text" VARCHAR(40),
  "is_most_popular" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "show_on_website" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "features" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "platform_plans_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "platform_plans_code_key"
  ON "platform_plans" ("code");

CREATE INDEX IF NOT EXISTS "platform_plans_active_website_sort_idx"
  ON "platform_plans" ("is_active", "show_on_website", "sort_order");

CREATE TABLE IF NOT EXISTS "platform_coupons" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(40) NOT NULL,
  "title" VARCHAR(140) NOT NULL,
  "discount_type" VARCHAR(20) NOT NULL DEFAULT 'PERCENT',
  "discount_value" INTEGER NOT NULL,
  "applicable_plan_codes" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "max_redemptions" INTEGER,
  "redemptions_count" INTEGER NOT NULL DEFAULT 0,
  "expires_at" TIMESTAMPTZ(6),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "platform_coupons_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "platform_coupons_code_key"
  ON "platform_coupons" ("code");

CREATE INDEX IF NOT EXISTS "platform_coupons_active_expires_idx"
  ON "platform_coupons" ("is_active", "expires_at");

CREATE TABLE IF NOT EXISTS "platform_plan_settings" (
  "id" VARCHAR(40) NOT NULL DEFAULT 'default',
  "default_trial_days" INTEGER NOT NULL DEFAULT 14,
  "yearly_discount_percent" INTEGER NOT NULL DEFAULT 20,
  "currency_code" VARCHAR(10) NOT NULL DEFAULT 'INR',
  "currency_symbol" VARCHAR(8) NOT NULL DEFAULT '₹',
  "gst_tax_percent" INTEGER NOT NULL DEFAULT 18,
  "show_pricing_on_website" BOOLEAN NOT NULL DEFAULT true,
  "allow_trial_without_card" BOOLEAN NOT NULL DEFAULT true,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "platform_plan_settings_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "platform_plans" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "platform_coupons" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "platform_plan_settings" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'platform_plans' AND policyname = 'platform_plans_access_policy'
  ) THEN
    CREATE POLICY "platform_plans_access_policy" ON "platform_plans"
      FOR SELECT
      USING (
        COALESCE(current_setting('app.platform_admin', true), '') = 'true'
        OR (
          COALESCE(current_setting('app.public_catalog_read', true), '') = 'true'
          AND is_active = true
          AND show_on_website = true
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'platform_plans' AND policyname = 'platform_plans_write_policy'
  ) THEN
    CREATE POLICY "platform_plans_write_policy" ON "platform_plans"
      FOR ALL
      USING (COALESCE(current_setting('app.platform_admin', true), '') = 'true')
      WITH CHECK (COALESCE(current_setting('app.platform_admin', true), '') = 'true');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'platform_coupons' AND policyname = 'platform_coupons_access_policy'
  ) THEN
    CREATE POLICY "platform_coupons_access_policy" ON "platform_coupons"
      FOR SELECT
      USING (
        COALESCE(current_setting('app.platform_admin', true), '') = 'true'
        OR (
          COALESCE(current_setting('app.public_catalog_read', true), '') = 'true'
          AND is_active = true
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'platform_coupons' AND policyname = 'platform_coupons_write_policy'
  ) THEN
    CREATE POLICY "platform_coupons_write_policy" ON "platform_coupons"
      FOR ALL
      USING (COALESCE(current_setting('app.platform_admin', true), '') = 'true')
      WITH CHECK (COALESCE(current_setting('app.platform_admin', true), '') = 'true');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'platform_plan_settings' AND policyname = 'platform_plan_settings_access_policy'
  ) THEN
    CREATE POLICY "platform_plan_settings_access_policy" ON "platform_plan_settings"
      FOR SELECT
      USING (
        COALESCE(current_setting('app.platform_admin', true), '') = 'true'
        OR COALESCE(current_setting('app.public_catalog_read', true), '') = 'true'
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'platform_plan_settings' AND policyname = 'platform_plan_settings_write_policy'
  ) THEN
    CREATE POLICY "platform_plan_settings_write_policy" ON "platform_plan_settings"
      FOR ALL
      USING (COALESCE(current_setting('app.platform_admin', true), '') = 'true')
      WITH CHECK (COALESCE(current_setting('app.platform_admin', true), '') = 'true');
  END IF;
END $$;
