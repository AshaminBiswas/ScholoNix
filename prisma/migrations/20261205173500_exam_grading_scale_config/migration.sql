-- Add config_json to exam_grading_scales for gradingMethod, defaultTotalMarks, pass/fail grade, and calculation rules
ALTER TABLE "public"."exam_grading_scales"
  ADD COLUMN IF NOT EXISTS "config_json" JSONB NOT NULL DEFAULT '{}'::jsonb;
