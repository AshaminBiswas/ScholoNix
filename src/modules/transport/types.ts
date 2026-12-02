export type TransportVehicleType = "BUS" | "MINI_BUS" | "VAN";

export type TransportVehicleStatus = "ACTIVE" | "MAINTENANCE" | "INACTIVE";

export type TransportRouteStatus = "ACTIVE" | "SUSPENDED";

export type TransportTripMode = "BOTH_WAYS" | "PICKUP_ONLY" | "DROP_ONLY";

export type TransportAllocationStatus = "ACTIVE" | "RELEASED";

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
  studentOptions?: Array<{
    id: string;
    studentName: string;
    admissionNumber: string;
    className: string;
    sectionName: string;
  }>;
}
