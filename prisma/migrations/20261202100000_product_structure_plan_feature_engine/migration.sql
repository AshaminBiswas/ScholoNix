-- =============================================================================
-- ScholoNix Product Structure Evolution
-- 1. Plan Engine: Essential, Professional, Enterprise, Custom (zero-data-loss STARTER -> ESSENTIAL)
-- 2. Feature Engine: platform_feature_modules, platform_plan_entitlements, school_feature_entitlements
-- 3. Tenant Limits & Entitlement Overrides + RLS Policies
-- =============================================================================

-- 1. Evolve SaaSPlan enum cleanly without data loss
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_enum e ON t.oid = e.enumtypid
    WHERE t.typname = 'SaaSPlan' AND e.enumlabel = 'STARTER'
  ) AND NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_enum e ON t.oid = e.enumtypid
    WHERE t.typname = 'SaaSPlan' AND e.enumlabel = 'ESSENTIAL'
  ) THEN
    ALTER TYPE "SaaSPlan" RENAME VALUE 'STARTER' TO 'ESSENTIAL';
  END IF;
END $$;

ALTER TYPE "SaaSPlan" ADD VALUE IF NOT EXISTS 'CUSTOM';

-- Update default on schools.plan
ALTER TABLE "schools"
  ALTER COLUMN "plan" SET DEFAULT 'ESSENTIAL';

-- 2. Extend schools table with extended quota limits & feature overrides
ALTER TABLE "schools"
  ADD COLUMN IF NOT EXISTS "max_teachers_limit" INTEGER NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS "max_branches_limit" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "max_storage_mb" INTEGER NOT NULL DEFAULT 2048,
  ADD COLUMN IF NOT EXISTS "feature_overrides" JSONB;

-- 3. Extend platform_plans table with Feature Engine entitlements & extended limits
ALTER TABLE "platform_plans"
  ADD COLUMN IF NOT EXISTS "max_teachers" INTEGER NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS "max_branches" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "max_storage_mb" INTEGER NOT NULL DEFAULT 2048,
  ADD COLUMN IF NOT EXISTS "module_entitlements" JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS "portal_entitlements" JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Zero-data-loss rename of legacy 'starter' plan codes in plans, schools, and coupons/campaigns
UPDATE "platform_plans"
SET
  "code" = 'essential',
  "name" = CASE WHEN LOWER("name") = 'starter' THEN 'Essential' ELSE "name" END,
  "updated_at" = CURRENT_TIMESTAMP
WHERE "code" = 'starter'
  AND NOT EXISTS (SELECT 1 FROM "platform_plans" WHERE "code" = 'essential');

UPDATE "schools"
SET "plan_code" = 'essential'
WHERE LOWER(COALESCE("plan_code", '')) = 'starter';

UPDATE "platform_coupons"
SET "applicable_plan_codes" = REPLACE("applicable_plan_codes"::text, '"starter"', '"essential"')::jsonb
WHERE "applicable_plan_codes"::text LIKE '%"starter"%';

UPDATE "platform_campaigns"
SET "applicable_plan_codes" = REPLACE("applicable_plan_codes"::text, '"starter"', '"essential"')::jsonb
WHERE "applicable_plan_codes"::text LIKE '%"starter"%';

-- 4. Feature Engine Tables
CREATE TABLE IF NOT EXISTS "platform_feature_modules" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "key" VARCHAR(60) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "category" VARCHAR(40) NOT NULL DEFAULT 'CORE',
  "description" VARCHAR(300) NOT NULL,
  "is_core" BOOLEAN NOT NULL DEFAULT false,
  "default_enabled" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "platform_feature_modules_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "platform_feature_modules_key_key"
  ON "platform_feature_modules" ("key");

CREATE INDEX IF NOT EXISTS "platform_feature_modules_category_sort_idx"
  ON "platform_feature_modules" ("category", "sort_order");

CREATE INDEX IF NOT EXISTS "platform_feature_modules_active_sort_idx"
  ON "platform_feature_modules" ("is_active", "sort_order");

CREATE TABLE IF NOT EXISTS "platform_plan_entitlements" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "plan_id" UUID NOT NULL,
  "module_key" VARCHAR(60) NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "limits_json" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "platform_plan_entitlements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "platform_plan_entitlements_plan_id_fkey"
    FOREIGN KEY ("plan_id") REFERENCES "platform_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "platform_plan_entitlements_module_key_fkey"
    FOREIGN KEY ("module_key") REFERENCES "platform_feature_modules"("key") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "platform_plan_entitlements_plan_id_module_key_key"
  ON "platform_plan_entitlements" ("plan_id", "module_key");

CREATE INDEX IF NOT EXISTS "platform_plan_entitlements_module_key_enabled_idx"
  ON "platform_plan_entitlements" ("module_key", "enabled");

CREATE TABLE IF NOT EXISTS "school_feature_entitlements" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "module_key" VARCHAR(60) NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "override_limits_json" JSONB,
  "notes" VARCHAR(300),
  "updated_by_admin_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "school_feature_entitlements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "school_feature_entitlements_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "school_feature_entitlements_module_key_fkey"
    FOREIGN KEY ("module_key") REFERENCES "platform_feature_modules"("key") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "school_feature_entitlements_school_id_module_key_key"
  ON "school_feature_entitlements" ("school_id", "module_key");

CREATE INDEX IF NOT EXISTS "school_feature_entitlements_school_id_enabled_idx"
  ON "school_feature_entitlements" ("school_id", "enabled");

-- 5. Enable Row-Level Security on Feature Engine tables
ALTER TABLE "platform_feature_modules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "platform_plan_entitlements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "school_feature_entitlements" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'platform_feature_modules' AND policyname = 'platform_feature_modules_read_policy'
  ) THEN
    CREATE POLICY "platform_feature_modules_read_policy" ON "platform_feature_modules"
      FOR SELECT
      USING (
        COALESCE(current_setting('app.platform_admin', true), '') = 'true'
        OR COALESCE(current_setting('app.public_catalog_read', true), '') = 'true'
        OR NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'platform_feature_modules' AND policyname = 'platform_feature_modules_write_policy'
  ) THEN
    CREATE POLICY "platform_feature_modules_write_policy" ON "platform_feature_modules"
      FOR ALL
      USING (COALESCE(current_setting('app.platform_admin', true), '') = 'true')
      WITH CHECK (COALESCE(current_setting('app.platform_admin', true), '') = 'true');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'platform_plan_entitlements' AND policyname = 'platform_plan_entitlements_read_policy'
  ) THEN
    CREATE POLICY "platform_plan_entitlements_read_policy" ON "platform_plan_entitlements"
      FOR SELECT
      USING (
        COALESCE(current_setting('app.platform_admin', true), '') = 'true'
        OR COALESCE(current_setting('app.public_catalog_read', true), '') = 'true'
        OR NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'platform_plan_entitlements' AND policyname = 'platform_plan_entitlements_write_policy'
  ) THEN
    CREATE POLICY "platform_plan_entitlements_write_policy" ON "platform_plan_entitlements"
      FOR ALL
      USING (COALESCE(current_setting('app.platform_admin', true), '') = 'true')
      WITH CHECK (COALESCE(current_setting('app.platform_admin', true), '') = 'true');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'school_feature_entitlements' AND policyname = 'school_feature_entitlements_tenant_policy'
  ) THEN
    CREATE POLICY "school_feature_entitlements_tenant_policy" ON "school_feature_entitlements"
      FOR ALL
      USING (
        COALESCE(current_setting('app.platform_admin', true), '') = 'true'
        OR "school_id"::text = NULLIF(current_setting('app.current_school_id', true), '')
      )
      WITH CHECK (
        COALESCE(current_setting('app.platform_admin', true), '') = 'true'
        OR "school_id"::text = NULLIF(current_setting('app.current_school_id', true), '')
      );
  END IF;
END $$;
