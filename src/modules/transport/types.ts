export type TransportVehicleType = "BUS" | "MINI_BUS" | "VAN";

export type TransportVehicleStatus = "ACTIVE" | "MAINTENANCE" | "INACTIVE";

export type TransportRouteStatus = "ACTIVE" | "SUSPENDED";

export type TransportTripMode = "BOTH_WAYS" | "PICKUP_ONLY" | "DROP_ONLY";

export type TransportAllocationStatus = "ACTIVE" | "RELEASED";

export type TransportLiveTripState =
  | "ON_ROUTE"
  | "PICKING_UP"
  | "DROPPING"
  | "IDLE"
  | "DELAYED";

export interface TransportLiveTelemetryRecord {
  vehicleId: string;
  tripState: TransportLiveTripState;
  speedKmh: number;
  currentStopOrder: number;
  progressPct: number;
  lat: number | null;
  lng: number | null;
  etaMinutes: number;
  delayMinutes: number;
  updatedAt: string;
}

export interface TransportAlertRecord {
  id: string;
  vehicleId: string;
  vehicleCode: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  message: string;
  createdAt: string;
}

export interface TransportVehicleRecord {
  id: string;
  schoolId: string;
  vehicleCode: string;
  registrationNumber: string;
  vehicleType: TransportVehicleType;
  seatingCapacity: number;
  driverName: string;
  driverPhone: string;
  attendantName: string | null;
  attendantPhone: string | null;
  emergencyContact: string;
  status: TransportVehicleStatus;
  createdAt: string;
  updatedAt: string;
}

export interface TransportStopRecord {
  id: string;
  stopOrder: number;
  stopName: string;
  pickupTime: string;
  dropTime: string;
  landmark: string | null;
  monthlyFeeInr: number | null;
  lat?: number | null;
  lng?: number | null;
  geofenceRadiusM?: number | null;
}

export interface TransportRouteRecord {
  id: string;
  schoolId: string;
  routeCode: string;
  routeName: string;
  vehicleId: string | null;
  vehicleCode: string | null;
  registrationNumber: string | null;
  driverName: string | null;
  driverPhone: string | null;
  attendantName: string | null;
  emergencyContact: string | null;
  seatingCapacity: number;
  allocatedSeats: number;
  status: TransportRouteStatus;
  schoolLat?: number | null;
  schoolLng?: number | null;
  schoolName?: string | null;
  distanceMeters?: number | null;
  durationSeconds?: number | null;
  speedLimitKmh?: number | null;
  routeGeometryJson?: Array<[number, number]> | null;
  stops: TransportStopRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface StudentTransportAllocationRecord {
  id: string;
  schoolId: string;
  allocationRef: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  sectionName: string;
  routeId: string;
  routeCode: string;
  routeName: string;
  stopId: string;
  stopName: string;
  pickupTime: string;
  dropTime: string;
  vehicleCode: string | null;
  registrationNumber: string | null;
  driverName: string | null;
  driverPhone: string | null;
  attendantName: string | null;
  emergencyContact: string | null;
  tripMode: TransportTripMode;
  status: TransportAllocationStatus;
  allocatedAt: string; // YYYY-MM-DD
  releasedAt: string | null;
  remarks: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TransportWorkspaceSnapshot {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  canManageTransport: boolean;
  viewerRole: string;
  summary: {
    totalVehicles: number;
    activeVehicles: number;
    totalRoutes: number;
    totalStops: number;
    totalSeatCapacity: number;
    activeAllocatedStudents: number;
  };
  vehicles: TransportVehicleRecord[];
  routes: TransportRouteRecord[];
  allocations: StudentTransportAllocationRecord[];
  telemetry?: TransportLiveTelemetryRecord[];
  alerts?: TransportAlertRecord[];
  studentOptions?: Array<{
    id: string;
    studentName: string;
    admissionNumber: string;
    className: string;
    sectionName: string;
  }>;
}
