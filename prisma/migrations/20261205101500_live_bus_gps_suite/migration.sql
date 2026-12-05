-- Idempotent SQL migration for Live Bus GPS & Real-Time Gateway
-- Enforces strict multi-tenant Row-Level Security (RLS) on all 3 tables.

CREATE TABLE IF NOT EXISTS "public"."bus_trips" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "route_id" VARCHAR(80) NOT NULL,
  "route_name" VARCHAR(160) NOT NULL,
  "vehicle_id" VARCHAR(80) NOT NULL,
  "vehicle_code" VARCHAR(40),
  "driver_user_id" UUID,
  "driver_name" VARCHAR(150),
  "trip_mode" VARCHAR(20) NOT NULL DEFAULT 'PICKUP',
  "status" VARCHAR(20) NOT NULL DEFAULT 'IN_PROGRESS',
  "last_lat" DOUBLE PRECISION,
  "last_lng" DOUBLE PRECISION,
  "last_speed_kmh" DOUBLE PRECISION,
  "last_heading" DOUBLE PRECISION,
  "last_ping_at" TIMESTAMPTZ(6),
  "sos_reason" VARCHAR(400),
  "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ended_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "bus_trips_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."trip_checkpoints" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "trip_id" UUID NOT NULL,
  "student_id" UUID,
  "student_name" VARCHAR(160) NOT NULL,
  "stop_name" VARCHAR(160) NOT NULL,
  "action" VARCHAR(20) NOT NULL,
  "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "notes" VARCHAR(255),
  CONSTRAINT "trip_checkpoints_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "public"."gps_breadcrumbs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "trip_id" UUID NOT NULL,
  "lat" DOUBLE PRECISION NOT NULL,
  "lng" DOUBLE PRECISION NOT NULL,
  "speed_kmh" DOUBLE PRECISION,
  "heading" DOUBLE PRECISION,
  "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gps_breadcrumbs_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
  ALTER TABLE "public"."bus_trips"
    ADD CONSTRAINT "bus_trips_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."trip_checkpoints"
    ADD CONSTRAINT "trip_checkpoints_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."trip_checkpoints"
    ADD CONSTRAINT "trip_checkpoints_trip_id_fkey"
    FOREIGN KEY ("trip_id") REFERENCES "public"."bus_trips"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."trip_checkpoints"
    ADD CONSTRAINT "trip_checkpoints_student_id_fkey"
    FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."gps_breadcrumbs"
    ADD CONSTRAINT "gps_breadcrumbs_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "public"."gps_breadcrumbs"
    ADD CONSTRAINT "gps_breadcrumbs_trip_id_fkey"
    FOREIGN KEY ("trip_id") REFERENCES "public"."bus_trips"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS "bus_trips_school_id_status_idx" ON "public"."bus_trips"("school_id", "status");
CREATE INDEX IF NOT EXISTS "bus_trips_school_id_route_id_started_at_idx" ON "public"."bus_trips"("school_id", "route_id", "started_at");
CREATE INDEX IF NOT EXISTS "trip_checkpoints_school_id_trip_id_recorded_at_idx" ON "public"."trip_checkpoints"("school_id", "trip_id", "recorded_at");
CREATE INDEX IF NOT EXISTS "trip_checkpoints_school_id_student_id_idx" ON "public"."trip_checkpoints"("school_id", "student_id");
CREATE INDEX IF NOT EXISTS "gps_breadcrumbs_school_id_trip_id_recorded_at_idx" ON "public"."gps_breadcrumbs"("school_id", "trip_id", "recorded_at");

-- Strict Multi-Tenant Row-Level Security
ALTER TABLE "public"."bus_trips" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."bus_trips" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."bus_trips";
CREATE POLICY "tenant_isolation_policy" ON "public"."bus_trips"
  USING ("school_id"::text = current_setting('app.current_school_id', true))
  WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true));

ALTER TABLE "public"."trip_checkpoints" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."trip_checkpoints" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."trip_checkpoints";
CREATE POLICY "tenant_isolation_policy" ON "public"."trip_checkpoints"
  USING ("school_id"::text = current_setting('app.current_school_id', true))
  WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true));

ALTER TABLE "public"."gps_breadcrumbs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."gps_breadcrumbs" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."gps_breadcrumbs";
CREATE POLICY "tenant_isolation_policy" ON "public"."gps_breadcrumbs"
  USING ("school_id"::text = current_setting('app.current_school_id', true))
  WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true));
