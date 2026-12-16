export type BusTripMode = "PICKUP" | "DROP";

export type BusTripStatus =
  | "IN_PROGRESS"
  | "PAUSED"
  | "COMPLETED"
  | "CANCELLED"
  | "SOS_ALERT";

export type LiveBusStage =
  | "NOT_STARTED"
  | "WAITING_FOR_DRIVER"
  | "TRIP_STARTED"
  | "ON_ROUTE"
  | "APPROACHING_PICKUP"
  | "STUDENT_PICKED_UP"
  | "APPROACHING_SCHOOL"
  | "ARRIVED_AT_SCHOOL"
  | "RETURN_TRIP"
  | "COMPLETED"
  | "GPS_OFFLINE"
  | "TRIP_CANCELLED";

export type TripCheckpointAction = "BOARDED" | "DROPPED" | "ABSENT";

export type TransportGeofenceEventType =
  | "TRIP_STARTED"
  | "APPROACHING_PICKUP"
  | "ENTERED_PICKUP"
  | "LEFT_PICKUP"
  | "APPROACHING_SCHOOL"
  | "ARRIVED_SCHOOL"
  | "LEFT_SCHOOL"
  | "APPROACHING_DROPOFF"
  | "ENTERED_DROPOFF"
  | "ROUTE_DEVIATION"
  | "SPEED_VIOLATION"
  | "SOS_ALERT";

export interface LiveBusEtaSummary {
  etaMinutes: number | null;
  estimatedArrivalIso: string | null;
  distanceRemainingMeters: number | null;
  nextStopName: string | null;
  expectedSchoolArrivalIso: string | null;
  isEstimate: true;
  provider: "osrm" | "route-geometry" | "unavailable";
  unavailableReason: string | null;
}

export interface LiveBusPosition {
  tripId: string;
  schoolId: string;
  vehicleId: string;
  lat: number;
  lng: number;
  speedKmh: number | null;
  heading: number | null;
  accuracyM?: number | null;
  recordedAt: string;
  status: BusTripStatus;
  liveStage?: LiveBusStage;
  etaMinutes?: number | null;
  distanceRemainingMeters?: number | null;
  nextStopName?: string | null;
  deviatedFromRoute?: boolean;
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
  accuracyM?: number | null;
  isOfflineSync?: boolean;
  recordedAt: string;
}

export interface TransportGeofenceEventRecord {
  id: string;
  schoolId: string;
  tripId: string;
  routeId: string;
  stopId: string | null;
  stopName: string | null;
  eventType: TransportGeofenceEventType;
  eventKey: string;
  message: string;
  lat: number;
  lng: number;
  speedKmh: number | null;
  distanceMeters: number | null;
  notifiedCount: number;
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
  liveStage?: LiveBusStage;
  lastLat: number | null;
  lastLng: number | null;
  lastSpeedKmh: number | null;
  lastHeading: number | null;
  lastAccuracyM?: number | null;
  lastPingAt: string | null;
  distanceRemainingMeters?: number | null;
  etaMinutes?: number | null;
  deviatedFromRoute?: boolean;
  sosReason: string | null;
  pauseReason?: string | null;
  cancelReason?: string | null;
  startedAt: string;
  pausedAt?: string | null;
  cancelledAt?: string | null;
  endedAt: string | null;
  checkpoints: TripCheckpointRecord[];
  geofenceEvents?: TransportGeofenceEventRecord[];
}

export interface LiveBusWorkspaceSnapshot {
  schoolId: string;
  activeTrips: BusTripRecord[];
  recentTrips: BusTripRecord[];
  livePositions: Record<string, LiveBusPosition>;
  activeViewerCounts: Record<string, number>;
  recentGeofenceEvents?: TransportGeofenceEventRecord[];
}
