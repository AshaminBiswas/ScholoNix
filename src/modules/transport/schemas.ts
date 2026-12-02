import { z } from "zod";

export const TRANSPORT_VEHICLE_TYPES = ["BUS", "MINI_BUS", "VAN"] as const;
export const TRANSPORT_VEHICLE_STATUSES = ["ACTIVE", "MAINTENANCE", "INACTIVE"] as const;
export const TRANSPORT_ROUTE_STATUSES = ["ACTIVE", "SUSPENDED"] as const;
export const TRANSPORT_TRIP_MODES = ["BOTH_WAYS", "PICKUP_ONLY", "DROP_ONLY"] as const;

const timeRegex = /^\d{2}:\d{2}$/;

const stopInputSchema = z.object({
  id: z.string().trim().optional().nullable(),
  stopOrder: z.coerce.number().int().min(1).max(100),
  stopName: z.string().trim().min(2, "Stop name is required.").max(120),
  pickupTime: z.string().trim().regex(timeRegex, "Use HH:MM (e.g. 07:35)"),
  dropTime: z.string().trim().regex(timeRegex, "Use HH:MM (e.g. 14:40)"),
  landmark: z.string().trim().max(120).optional().nullable(),
  monthlyFeeInr: z.coerce.number().int().min(0).max(50000).optional().nullable(),
});

export const transportActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("UPSERT_VEHICLE"),
    id: z.string().trim().optional().nullable(),
    vehicleCode: z.string().trim().max(24).optional().nullable(),
    registrationNumber: z
      .string()
      .trim()
      .min(4, "Vehicle registration number is required.")
      .max(24)
      .transform((v) => v.toUpperCase()),
    vehicleType: z.enum(TRANSPORT_VEHICLE_TYPES),
    seatingCapacity: z.coerce.number().int().min(1).max(120),
    driverName: z.string().trim().min(2, "Driver name is required.").max(100),
    driverPhone: z.string().trim().min(6, "Driver phone is required.").max(24),
    attendantName: z.string().trim().max(100).optional().nullable(),
    attendantPhone: z.string().trim().max(24).optional().nullable(),
    emergencyContact: z.string().trim().min(6, "Emergency contact is required.").max(24),
    status: z.enum(TRANSPORT_VEHICLE_STATUSES).default("ACTIVE"),
  }),
  z.object({
    action: z.literal("UPSERT_ROUTE"),
    id: z.string().trim().optional().nullable(),
    routeCode: z
      .string()
      .trim()
      .max(20)
      .transform((v) => v.toUpperCase())
      .optional()
      .nullable(),
    routeName: z.string().trim().min(2, "Route name is required.").max(120),
    vehicleId: z.string().trim().optional().nullable(),
    status: z.enum(TRANSPORT_ROUTE_STATUSES).default("ACTIVE"),
    stops: z
      .array(stopInputSchema)
      .min(1, "Add at least 1 stop to the route.")
      .max(40),
  }),
  z.object({
    action: z.literal("ALLOCATE_STUDENT"),
    studentId: z.string().trim().min(1, "Select a student."),
    routeId: z.string().trim().min(1, "Select a transport route."),
    stopId: z.string().trim().min(1, "Select a stop on this route."),
    tripMode: z.enum(TRANSPORT_TRIP_MODES).default("BOTH_WAYS"),
    remarks: z.string().trim().max(240).optional().nullable(),
  }),
  z.object({
    action: z.literal("RELEASE_ALLOCATION"),
    allocationId: z.string().trim().min(1),
    remarks: z.string().trim().max(240).optional().nullable(),
  }),
]);

export type TransportActionInput = z.infer<typeof transportActionSchema>;
