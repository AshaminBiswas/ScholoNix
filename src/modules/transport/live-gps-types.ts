export type BusTripMode = "PICKUP" | "DROP";

export type BusTripStatus = "IN_PROGRESS" | "COMPLETED" | "SOS_ALERT";

export type TripCheckpointAction = "BOARDED" | "DROPPED" | "ABSENT";

export interface LiveBusPosition {
  tripId: string;
  schoolId: string;
  vehicleId: string;
  lat: number;
  lng: number;
  speedKmh: number | null;
  heading: number | null;
  recordedAt: string;
  status: BusTripStatus;
}

export interface TripCheckpointRecord {
  id: string;
  schoolId: string;
  tripId: string;
  studentId: string | null;
  studentName: string;
  stopName: string;
  action: TripCheckpointAction;
  recordedAt: string;
  notes: string | null;
}

export interface GpsBreadcrumbRecord {
  id: string;
  schoolId: string;
  tripId: string;
  lat: number;
  lng: number;
  speedKmh: number | null;
  heading: number | null;
  recordedAt: string;
}

export interface BusTripRecord {
  id: string;
  schoolId: string;
  routeId: string;
  routeName: string;
  vehicleId: string;
  vehicleCode: string | null;
  driverUserId: string | null;
  driverName: string | null;
  tripMode: BusTripMode;
  status: BusTripStatus;
  lastLat: number | null;
  lastLng: number | null;
  lastSpeedKmh: number | null;
  lastHeading: number | null;
  lastPingAt: string | null;
  sosReason: string | null;
  startedAt: string;
  endedAt: string | null;
  checkpoints: TripCheckpointRecord[];
}

export interface LiveBusWorkspaceSnapshot {
  schoolId: string;
  activeTrips: BusTripRecord[];
  recentTrips: BusTripRecord[];
  livePositions: Record<string, LiveBusPosition>;
  activeViewerCounts: Record<string, number>;
}
