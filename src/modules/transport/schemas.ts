import { z } from "zod";
import { sanitizedOptionalText, sanitizedText } from "@/lib/validators/input-sanitizer";

export const TRANSPORT_VEHICLE_TYPES = ["BUS", "MINI_BUS", "VAN"] as const;
export const TRANSPORT_VEHICLE_STATUSES = ["ACTIVE", "MAINTENANCE", "INACTIVE"] as const;
export const TRANSPORT_ROUTE_STATUSES = ["ACTIVE", "SUSPENDED"] as const;
export const TRANSPORT_TRIP_MODES = ["BOTH_WAYS", "PICKUP_ONLY", "DROP_ONLY"] as const;
export const TRANSPORT_LIVE_TRIP_STATES = [
  "ON_ROUTE",
  "PICKING_UP",
  "DROPPING",
  "IDLE",
  "DELAYED",
] as const;

const timeRegex = /^\d{2}:\d{2}$/;

const stopInputSchema = z.object({
  id: z.string().trim().optional().nullable(),
  stopOrder: z.coerce.number().int().min(1).max(100),
  stopName: sanitizedText(120, { min: 2, message: "Stop name is required." }),
  pickupTime: z.string().trim().regex(timeRegex, "Use HH:MM (e.g. 07:35)"),
  dropTime: z.string().trim().regex(timeRegex, "Use HH:MM (e.g. 14:40)"),
  landmark: sanitizedOptionalText(120),
  monthlyFeeInr: z.coerce.number().int().min(0).max(50000).optional().nullable(),
  lat: z.coerce.number().min(-90).max(90).optional().nullable(),
  lng: z.coerce.number().min(-180).max(180).optional().nullable(),
  geofenceRadiusM: z.coerce.number().int().min(30).max(2000).optional().nullable(),
});

export const transportActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("UPSERT_VEHICLE"),
    id: z.string().trim().optional().nullable(),
    vehicleCode: sanitizedOptionalText(24),
    registrationNumber: sanitizedText(24, {
      min: 4,
      message: "Vehicle registration number is required.",
    }).transform((v) => v.toUpperCase()),
    vehicleType: z.enum(TRANSPORT_VEHICLE_TYPES),
    seatingCapacity: z.coerce.number().int().min(1).max(120),
    driverName: sanitizedText(100, { min: 2, message: "Driver name is required." }),
    driverPhone: sanitizedText(24, { min: 6, message: "Driver phone is required." }),
    attendantName: sanitizedOptionalText(100),
    attendantPhone: sanitizedOptionalText(24),
    emergencyContact: sanitizedText(24, { min: 6, message: "Emergency contact is required." }),
    status: z.enum(TRANSPORT_VEHICLE_STATUSES).default("ACTIVE"),
  }),
  z.object({
    action: z.literal("UPSERT_ROUTE"),
    id: z.string().trim().optional().nullable(),
    routeCode: sanitizedText(20, { min: 0 })
      .transform((v) => v.toUpperCase())
      .optional()
      .nullable(),
    routeName: sanitizedText(120, { min: 2, message: "Route name is required." }),
    vehicleId: z.string().trim().optional().nullable(),
    status: z.enum(TRANSPORT_ROUTE_STATUSES).default("ACTIVE"),
    schoolName: sanitizedOptionalText(160),
    schoolLat: z.coerce.number().min(-90).max(90).optional().nullable(),
    schoolLng: z.coerce.number().min(-180).max(180).optional().nullable(),
    distanceMeters: z.coerce.number().int().min(0).max(500000).optional().nullable(),
    durationSeconds: z.coerce.number().int().min(0).max(86400).optional().nullable(),
    speedLimitKmh: z.coerce.number().int().min(15).max(120).optional().nullable(),
    routeGeometryJson: z
      .array(z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]))
      .max(2000)
      .optional()
      .nullable(),
    stops: z
      .array(stopInputSchema)
      .min(1, "Add at least 1 stop to the route.")
      .max(40),
  }),
  z.object({
    action: z.literal("DELETE_ROUTE"),
    id: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("ALLOCATE_STUDENT"),
    studentId: z.string().trim().min(1, "Select a student."),
    routeId: z.string().trim().min(1, "Select a transport route."),
    stopId: z.string().trim().min(1, "Select a stop on this route."),
    tripMode: z.enum(TRANSPORT_TRIP_MODES).default("BOTH_WAYS"),
    remarks: sanitizedOptionalText(240, { allowNewlines: true }),
  }),
  z.object({
    action: z.literal("RELEASE_ALLOCATION"),
    allocationId: z.string().trim().min(1),
    remarks: sanitizedOptionalText(240, { allowNewlines: true }),
  }),
  z.object({
    action: z.literal("UPDATE_LIVE_TELEMETRY"),
    vehicleId: z.string().trim().min(1),
    tripState: z.enum(TRANSPORT_LIVE_TRIP_STATES).default("ON_ROUTE"),
    speedKmh: z.coerce.number().min(0).max(140).default(24),
    currentStopOrder: z.coerce.number().int().min(1).max(100).default(1),
    progressPct: z.coerce.number().min(0).max(100).default(35),
    lat: z.coerce.number().min(-90).max(90).optional().nullable(),
    lng: z.coerce.number().min(-180).max(180).optional().nullable(),
    etaMinutes: z.coerce.number().int().min(0).max(300).default(5),
    delayMinutes: z.coerce.number().int().min(0).max(180).default(0),
    alertMessage: sanitizedOptionalText(200),
  }),
]);

export type TransportActionInput = z.infer<typeof transportActionSchema>;
