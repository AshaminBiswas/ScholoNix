export type VehicleLiveStatus =
  | "MOVING"
  | "STOPPED"
  | "DELAYED"
  | "COMPLETED"
  | "STALE"
  | "DISCONNECTED";

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface MapVehicleMarker {
  id: string;
  registrationNumber: string;
  label: string;
  lat: number;
  lng: number;
  heading?: number | null;
  speedKmh?: number | null;
  accuracyM?: number | null;
  status: VehicleLiveStatus;
  lastUpdateIso?: string | null;
  routeName?: string | null;
  driverName?: string | null;
}

export interface MapGeofenceZone {
  id: string;
  label: string;
  lat: number;
  lng: number;
  radiusM: number;
  color?: string;
}

export interface MapStopMarker {
  id: string;
  name: string;
  lat: number;
  lng: number;
  order: number;
  isHighlighted?: boolean;
  pickupTime?: string | null;
  dropTime?: string | null;
}

export interface MapRouteGeometry {
  coordinates: Array<[number, number]>; // [lng, lat] GeoJSON order
  distanceMeters: number;
  durationSeconds: number;
  isTrafficAware: false;
  provider: "osrm" | "straight-line-fallback";
}
