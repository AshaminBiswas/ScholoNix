-- Idempotent MapLibre Live Bus Tracking schema & strict tenant RLS migration.

ALTER TABLE "public"."bus_trips"
  ADD COLUMN IF NOT EXISTS "last_accuracy_m" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "pause_reason" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "cancel_reason" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "live_stage" VARCHAR(40) NOT NULL DEFAULT 'TRIP_STARTED',
  ADD COLUMN IF NOT EXISTS "deviated_from_route" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "distance_remaining_meters" INTEGER,
  ADD COLUMN IF NOT EXISTS "eta_minutes" INTEGER,
  ADD COLUMN IF NOT EXISTS "paused_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "cancelled_at" TIMESTAMPTZ(6);

ALTER TABLE "public"."gps_breadcrumbs"
  ADD COLUMN IF NOT EXISTS "accuracy_m" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "is_offline_sync" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "public"."transport_geofence_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "school_id" UUID NOT NULL,
  "trip_id" UUID NOT NULL,
  "route_id" VARCHAR(80) NOT NULL,
  "stop_id" VARCHAR(80),
  "stop_name" VARCHAR(160),
  "event_type" VARCHAR(40) NOT NULL,
  "event_key" VARCHAR(160) NOT NULL,
  "message" VARCHAR(320) NOT NULL,
  "lat" DOUBLE PRECISION NOT NULL,
  "lng" DOUBLE PRECISION NOT NULL,
  "speed_kmh" DOUBLE PRECISION,
  "distance_meters" INTEGER,
  "notified_count" INTEGER NOT NULL DEFAULT 0,
  "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "transport_geofence_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "transport_geofence_events_school_id_fkey"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "transport_geofence_events_trip_id_fkey"
    FOREIGN KEY ("trip_id") REFERENCES "public"."bus_trips"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "transport_geofence_events_school_id_trip_id_event_key_key"
  ON "public"."transport_geofence_events" ("school_id", "trip_id", "event_key");

CREATE INDEX IF NOT EXISTS "transport_geofence_events_school_id_trip_id_recorded_at_idx"
  ON "public"."transport_geofence_events" ("school_id", "trip_id", "recorded_at");

CREATE INDEX IF NOT EXISTS "transport_geofence_events_school_id_event_type_recorded_at_idx"
  ON "public"."transport_geofence_events" ("school_id", "event_type", "recorded_at");

ALTER TABLE "public"."transport_geofence_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."transport_geofence_events" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."transport_geofence_events";
CREATE POLICY "tenant_isolation_policy" ON "public"."transport_geofence_events"
  USING ("school_id"::text = current_setting('app.current_school_id', true))
  WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true));
