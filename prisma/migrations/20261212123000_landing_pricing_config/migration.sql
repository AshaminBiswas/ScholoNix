-- Add configurable homepage pricing section JSON to platform_plan_settings
ALTER TABLE "platform_plan_settings"
ADD COLUMN IF NOT EXISTS "landing_pricing_config" JSONB;
