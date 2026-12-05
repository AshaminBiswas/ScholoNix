-- Add invigilator_name to exam_timetable_papers (idempotent)
ALTER TABLE "public"."exam_timetable_papers"
  ADD COLUMN IF NOT EXISTS "invigilator_name" VARCHAR(150);
