import { z } from "zod";

const CLEAN_TEXT = (max: number) => z.string().trim().min(1).max(max);
const OPT_TEXT = (max: number) => z.string().trim().max(max).optional().nullable();

export const startBusTripSchema = z.object({
  action: z.literal("START_TRIP"),
  routeId: CLEAN_TEXT(80),
  routeName: CLEAN_TEXT(160),
  vehicleId: CLEAN_TEXT(80),
  vehicleCode: OPT_TEXT(40),
  driverName: OPT_TEXT(150),
  tripMode: z.enum(["PICKUP", "DROP"]).default("PICKUP"),
  lat: z.number().min(-90).max(90).optional().nullable(),
  lng: z.number().min(-180).max(180).optional().nullable(),
});

export const endBusTripSchema = z.object({
  action: z.literal("END_TRIP"),
  tripId: CLEAN_TEXT(80),
});

export const ingestGpsPingSchema = z.object({
  action: z.literal("INGEST_GPS_PING"),
  tripId: CLEAN_TEXT(80),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  speedKmh: z.number().min(0).max(200).optional().nullable(),
  heading: z.number().min(0).max(360).optional().nullable(),
  persistBreadcrumb: z.boolean().default(true),
});

export const recordTripCheckpointSchema = z.object({
  action: z.literal("RECORD_CHECKPOINT"),
  tripId: CLEAN_TEXT(80),
  studentId: OPT_TEXT(80),
  studentName: CLEAN_TEXT(160),
  stopName: CLEAN_TEXT(160),
  checkpointAction: z.enum(["BOARDED", "DROPPED", "ABSENT"]),
  notes: OPT_TEXT(255),
});

export const triggerTripSosSchema = z.object({
  action: z.literal("TRIGGER_SOS"),
  tripId: CLEAN_TEXT(80),
  reason: CLEAN_TEXT(400),
  lat: z.number().min(-90).max(90).optional().nullable(),
  lng: z.number().min(-180).max(180).optional().nullable(),
});

export const liveBusMutationSchema = z.discriminatedUnion("action", [
  startBusTripSchema,
  endBusTripSchema,
  ingestGpsPingSchema,
  recordTripCheckpointSchema,
  triggerTripSosSchema,
]);

export type LiveBusMutationInput = z.infer<typeof liveBusMutationSchema>;
