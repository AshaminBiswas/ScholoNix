-- =============================================================================
-- Platform Coupons Extended Metadata, Promotional Campaigns & Redemption History
-- Purely additive & idempotent Neon PostgreSQL migration
-- =============================================================================

CREATE TABLE IF NOT EXISTS "platform_campaigns" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" VARCHAR(140) NOT NULL,
  "slug" VARCHAR(80) NOT NULL,
  "campaign_type" VARCHAR(30) NOT NULL DEFAULT 'SEASONAL',
  "offer_headline" VARCHAR(220) NOT NULL,
  "description" TEXT,
  "discount_type" VARCHAR(20) NOT NULL DEFAULT 'PERCENT',
  "discount_value" INTEGER NOT NULL DEFAULT 0,
  "promo_code" VARCHAR(40),
  "applicable_plan_codes" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "starts_at" TIMESTAMPTZ(6),
  "ends_at" TIMESTAMPTZ(6),
  "show_banner_on_website" BOOLEAN NOT NULL DEFAULT true,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "participation_count" INTEGER NOT NULL DEFAULT 0,
  "revenue_impact_paise" INTEGER NOT NULL DEFAULT 0,
  "total_discount_paise" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "platform_campaigns_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "platform_campaigns_slug_key"
  ON "platform_campaigns" ("slug");

CREATE INDEX IF NOT EXISTS "platform_campaigns_active_banner_idx"
  ON "platform_campaigns" ("is_active", "show_banner_on_website");

CREATE INDEX IF NOT EXISTS "platform_campaigns_window_idx"
  ON "platform_campaigns" ("starts_at", "ends_at");

ALTER TABLE "platform_coupons"
  ADD COLUMN IF NOT EXISTS "description" TEXT,
  ADD COLUMN IF NOT EXISTS "starts_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "campaign_id" UUID,
  ADD COLUMN IF NOT EXISTS "total_discount_paise" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "total_revenue_paise" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS "platform_coupons_campaign_idx"
  ON "platform_coupons" ("campaign_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'platform_coupons_campaign_id_fkey'
  ) THEN
    ALTER TABLE "platform_coupons"
      ADD CONSTRAINT "platform_coupons_campaign_id_fkey"
      FOREIGN KEY ("campaign_id") REFERENCES "platform_campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "platform_coupon_redemptions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "redemption_code" VARCHAR(40) NOT NULL,
  "school_id" UUID,
  "school_name" VARCHAR(200) NOT NULL,
  "school_domain" VARCHAR(160),
  "coupon_id" UUID,
  "campaign_id" UUID,
  "code_applied" VARCHAR(40) NOT NULL,
  "source_type" VARCHAR(20) NOT NULL DEFAULT 'COUPON',
  "plan_code" VARCHAR(60) NOT NULL,
  "plan_name" VARCHAR(120) NOT NULL,
  "billing_cycle" "SaaSBillingCycle" NOT NULL DEFAULT 'MONTHLY',
  "discount_label" VARCHAR(40) NOT NULL,
  "order_amount_paise" INTEGER NOT NULL,
  "discount_paise" INTEGER NOT NULL,
  "final_amount_paise" INTEGER NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'REDEEMED',
  "invoice_id" UUID,
  "redeemed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "platform_coupon_redemptions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "platform_coupon_redemptions_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "platform_coupon_redemptions_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "platform_coupons"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "platform_coupon_redemptions_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "platform_campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "platform_coupon_redemptions_code_key"
  ON "platform_coupon_redemptions" ("redemption_code");

CREATE INDEX IF NOT EXISTS "platform_coupon_redemptions_school_idx"
  ON "platform_coupon_redemptions" ("school_id");

CREATE INDEX IF NOT EXISTS "platform_coupon_redemptions_coupon_idx"
  ON "platform_coupon_redemptions" ("coupon_id");

CREATE INDEX IF NOT EXISTS "platform_coupon_redemptions_campaign_idx"
  ON "platform_coupon_redemptions" ("campaign_id");

CREATE INDEX IF NOT EXISTS "platform_coupon_redemptions_status_redeemed_idx"
  ON "platform_coupon_redemptions" ("status", "redeemed_at");

ALTER TABLE "platform_campaigns" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "platform_coupon_redemptions" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'platform_campaigns' AND policyname = 'platform_campaigns_access_policy'
  ) THEN
    CREATE POLICY "platform_campaigns_access_policy" ON "platform_campaigns"
      FOR SELECT
      USING (
        COALESCE(current_setting('app.platform_admin', true), '') = 'true'
        OR (
          COALESCE(current_setting('app.public_catalog_read', true), '') = 'true'
          AND is_active = true
          AND show_banner_on_website = true
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'platform_campaigns' AND policyname = 'platform_campaigns_write_policy'
  ) THEN
    CREATE POLICY "platform_campaigns_write_policy" ON "platform_campaigns"
      FOR ALL
      USING (COALESCE(current_setting('app.platform_admin', true), '') = 'true')
      WITH CHECK (COALESCE(current_setting('app.platform_admin', true), '') = 'true');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'platform_coupon_redemptions' AND policyname = 'platform_coupon_redemptions_access_policy'
  ) THEN
    CREATE POLICY "platform_coupon_redemptions_access_policy" ON "platform_coupon_redemptions"
      FOR SELECT
      USING (
        COALESCE(current_setting('app.platform_admin', true), '') = 'true'
        OR (
          school_id IS NOT NULL
          AND NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
          AND school_id = current_setting('app.current_school_id', true)::uuid
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'platform_coupon_redemptions' AND policyname = 'platform_coupon_redemptions_write_policy'
  ) THEN
    CREATE POLICY "platform_coupon_redemptions_write_policy" ON "platform_coupon_redemptions"
      FOR ALL
      USING (COALESCE(current_setting('app.platform_admin', true), '') = 'true')
      WITH CHECK (COALESCE(current_setting('app.platform_admin', true), '') = 'true');
  END IF;
END $$;
