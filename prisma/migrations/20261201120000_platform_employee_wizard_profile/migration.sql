-- =============================================================================
-- Additive JSONB profile_data column for 5-step Employee Onboarding Wizard
-- =============================================================================

ALTER TABLE "platform_employees"
  ADD COLUMN IF NOT EXISTS "profile_data" JSONB;
