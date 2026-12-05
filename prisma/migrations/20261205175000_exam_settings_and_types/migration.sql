-- Add extended_config to exam_settings and create normalized exam_type_definitions table with RLS

ALTER TABLE "public"."exam_settings"
  ADD COLUMN IF NOT EXISTS "extended_config" JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS "public"."exam_type_definitions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "description" VARCHAR(240),
  "weightage" DOUBLE PRECISION,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "exam_type_definitions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "exam_type_definitions_school_id_name_key" ON "public"."exam_type_definitions" ("school_id", "name");
CREATE INDEX IF NOT EXISTS "exam_type_definitions_school_id_sort_order_idx" ON "public"."exam_type_definitions" ("school_id", "sort_order");

DO $$ BEGIN
  ALTER TABLE "public"."exam_type_definitions"
    ADD CONSTRAINT "exam_type_definitions_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "public"."exam_type_definitions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."exam_type_definitions" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."exam_type_definitions";
CREATE POLICY "tenant_isolation_policy" ON "public"."exam_type_definitions"
  USING ("school_id"::text = current_setting('app.current_school_id', true))
  WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true));
