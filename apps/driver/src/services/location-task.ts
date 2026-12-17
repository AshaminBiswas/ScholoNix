import { Linking, Platform } from "react-native";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import {
  ScholoNixMobileClient,
  resolveHydratedMobileApiUrl,
  type LiveBusMutationInput,
} from "@scholonix/mobile-shared";
import { readSecureValue } from "../lib/storage";
import {
  DEFAULT_DRIVER_API_URL,
  KEY_DRIVER_ACTIVE_TRIP,
  KEY_DRIVER_BASE_URL,
  DRIVER_BEARER_KEY,
  driverOfflineQueue,
  useDriverStore,
} from "../stores/driver-store";

export const DRIVER_LOCATION_TASK_NAME = "SCHOLONIX_DRIVER_LIVE_GPS";

let foregroundWatchSubscription: Location.LocationSubscription | null = null;
let lastSentMs = 0;
let lastSentCoord: { lat: number; lng: number } | null = null;

function approxMovedMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = (b.lat - a.lat) * 111132;
  const dLng = (b.lng - a.lng) * 111132 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dLat, dLng);
}

/**
 * Transmits GPS location from native background/foreground location tasks to
 * POST /api/transport/tracking/location with adaptive stationary throttling & offline queueing.
 */
async function transmitDriverLocationObject(latest: Location.LocationObject): Promise<void> {
  const state = useDriverStore.getState();
  const tripId = state.activeTripId ?? (await readSecureValue(KEY_DRIVER_ACTIVE_TRIP));
  const busId = state.activeVehicleId;
  const token = state.token ?? (await readSecureValue(DRIVER_BEARER_KEY));
  const baseUrl =
    state.hydrated && state.baseUrl
      ? state.baseUrl
      : resolveHydratedMobileApiUrl(
          await readSecureValue(KEY_DRIVER_BASE_URL),
          DEFAULT_DRIVER_API_URL,
        ).url;

  if (!tripId || !token) return;

  const lat = Number(latest.coords.latitude.toFixed(6));
  const lng = Number(latest.coords.longitude.toFixed(6));
  const speedKmh =
    typeof latest.coords.speed === "number" && latest.coords.speed >= 0
      ? Math.round(latest.coords.speed * 3.6)
      : null;
  const heading =
    typeof latest.coords.heading === "number" && latest.coords.heading >= 0
      ? Math.round(latest.coords.heading)
      : null;
  const accuracyM =
    typeof latest.coords.accuracy === "number" && latest.coords.accuracy >= 0
      ? Math.round(latest.coords.accuracy)
      : null;

  // Adaptive interval: save battery/network when vehicle is stationary (<2 km/h & moved <15m within 22s)
  const nowMs = Date.now();
  const elapsedMs = nowMs - lastSentMs;
  const movedM = lastSentCoord ? approxMovedMeters(lastSentCoord, { lat, lng }) : Infinity;
  if ((speedKmh ?? 0) < 2 && movedM < 15 && elapsedMs < 22_000) {
    return;
  }
  if ((speedKmh ?? 0) >= 2 && (speedKmh ?? 0) < 12 && elapsedMs < 10_000 && movedM < 25) {
    return;
  }

  const timestamp = latest.timestamp
    ? new Date(latest.timestamp).toISOString()
    : new Date(nowMs).toISOString();

  const pingPayload: LiveBusMutationInput = {
    action: "INGEST_GPS_PING",
    tripId,
    busId: busId ?? null,
    lat,
    lng,
    speedKmh,
    heading,
    accuracyM,
    recordedAt: timestamp,
    isOfflineSync: false,
  };

  lastSentMs = nowMs;
  lastSentCoord = { lat, lng };

  try {
    const client = new ScholoNixMobileClient({
      baseUrl,
      getToken: async () => token,
    });
    if (busId) {
      await client.postTrackingLocation({
        tripId,
        busId,
        latitude: lat,
        longitude: lng,
        speed: speedKmh,
        heading,
        accuracy: accuracyM,
        timestamp,
        isOfflineSync: false,
      });
    } else {
      await client.mutateLiveBus(pingPayload);
    }
    useDriverStore.setState({
      lastTelemetryText: `${new Date().toLocaleTimeString()} · ${speedKmh ?? 0} km/h${accuracyM != null ? ` · ±${accuracyM}m` : ""}`,
    });
  } catch {
    await driverOfflineQueue.enqueue("INGEST_GPS_PING", pingPayload);
    await useDriverStore.getState().refreshPendingCount();
  }
}

TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(
  DRIVER_LOCATION_TASK_NAME,
  async ({ data, error }) => {
    if (error || !data?.locations || data.locations.length === 0) return;
    const latest = data.locations[data.locations.length - 1];
    if (!latest) return;
    await transmitDriverLocationObject(latest);
  },
);

export interface DriverPermissionSnapshot {
  foreground: boolean;
  background: boolean;
  notifications: boolean;
  servicesEnabled: boolean;
  canAskAgain: boolean;
}

export async function getDriverPermissionState(): Promise<DriverPermissionSnapshot> {
  if (Platform.OS === "web") {
    return {
      foreground: typeof navigator !== "undefined" && Boolean(navigator.geolocation),
      background: false,
      notifications: true,
      servicesEnabled: typeof navigator !== "undefined" && Boolean(navigator.geolocation),
      canAskAgain: false,
    };
  }
  const [fg, bg, notif, servicesEnabled] = await Promise.all([
    Location.getForegroundPermissionsAsync().catch(() => ({
      status: Location.PermissionStatus.UNDETERMINED,
      canAskAgain: true,
    })),
    Location.getBackgroundPermissionsAsync().catch(() => ({
      status: Location.PermissionStatus.UNDETERMINED,
      canAskAgain: true,
    })),
    import("expo-notifications")
      .then((Notifications) => Notifications.getPermissionsAsync())
      .catch(() => ({ status: "undetermined" })),
    Location.hasServicesEnabledAsync().catch(() => true),
  ]);
  return {
    foreground: fg.status === Location.PermissionStatus.GRANTED,
    background: bg.status === Location.PermissionStatus.GRANTED,
    notifications: notif.status === "granted",
    servicesEnabled,
    canAskAgain: fg.canAskAgain !== false || bg.canAskAgain !== false,
  };
}

export async function ensureDriverLocationPermissions(): Promise<{
  foreground: boolean;
  background: boolean;
  notifications: boolean;
}> {
  if (Platform.OS === "web") {
    return { foreground: true, background: false, notifications: true };
  }
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== Location.PermissionStatus.GRANTED) {
    return { foreground: false, background: false, notifications: false };
  }
  const [bg, notif] = await Promise.all([
    Location.requestBackgroundPermissionsAsync().catch(() => ({
      status: Location.PermissionStatus.DENIED,
    })),
    import("expo-notifications")
      .then((Notifications) => Notifications.requestPermissionsAsync())
      .catch(() => ({ status: "denied" })),
  ]);
  return {
    foreground: true,
    background: bg.status === Location.PermissionStatus.GRANTED,
    notifications: notif.status === "granted",
  };
}

export async function openDriverPermissionSettings(): Promise<void> {
  if (Platform.OS !== "web") {
    await Linking.openSettings().catch(() => undefined);
  }
}

export async function getTeacherNotificationPermissionState(): Promise<{
  notifications: boolean;
  canAskAgain: boolean;
}> {
  if (Platform.OS === "web") {
    return { notifications: true, canAskAgain: false };
  }
  try {
    const Notifications = await import("expo-notifications");
    const notif = await Notifications.getPermissionsAsync();
    return {
      notifications: notif.status === "granted",
      canAskAgain: notif.canAskAgain !== false,
    };
  } catch {
    return { notifications: false, canAskAgain: true };
  }
}

export async function requestTeacherNotificationPermission(): Promise<boolean> {
  if (Platform.OS === "web") return true;
  try {
    const Notifications = await import("expo-notifications");
    const notif = await Notifications.requestPermissionsAsync();
    return notif.status === "granted";
  } catch {
    return false;
  }
}

export async function startDriverBackgroundTracking(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const perms = await ensureDriverLocationPermissions();
  if (!perms.foreground) return false;

  lastSentMs = 0;
  lastSentCoord = null;

  const started = await Location.hasStartedLocationUpdatesAsync(DRIVER_LOCATION_TASK_NAME).catch(
    () => false,
  );
  if (!started && perms.background) {
    await Location.startLocationUpdatesAsync(DRIVER_LOCATION_TASK_NAME, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 6000,
      distanceInterval: 15,
      foregroundService: {
        notificationTitle: "ScholoNix Bus Live Trip Active",
        notificationBody: "Sharing live school bus route location with families & transport desk.",
        notificationColor: "#6D28D9",
      },
      showsBackgroundLocationIndicator: true,
    });
  } else if (!perms.background && !foregroundWatchSubscription) {
    foregroundWatchSubscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 6000,
        distanceInterval: 15,
      },
      (location) => {
        void transmitDriverLocationObject(location);
      },
    ).catch(() => null);
  }
  useDriverStore.getState().setGpsTrackingActive(true);
  return true;
}

export async function stopDriverBackgroundTracking(): Promise<void> {
  useDriverStore.getState().setGpsTrackingActive(false);
  if (foregroundWatchSubscription) {
    foregroundWatchSubscription.remove();
    foregroundWatchSubscription = null;
  }
  if (Platform.OS === "web") return;
  try {
    const started = await Location.hasStartedLocationUpdatesAsync(DRIVER_LOCATION_TASK_NAME);
    if (started) {
      await Location.stopLocationUpdatesAsync(DRIVER_LOCATION_TASK_NAME);
    }
  } catch {
    // Ignore when already stopped
  }
}

export async function getCurrentDriverCoordinates(): Promise<{
  lat: number | null;
  lng: number | null;
  accuracyM: number | null;
}> {
  if (Platform.OS === "web") {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      return { lat: null, lng: null, accuracyM: null };
    }
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
            accuracyM:
              typeof pos.coords.accuracy === "number" ? Math.round(pos.coords.accuracy) : null,
          }),
        () => resolve({ lat: null, lng: null, accuracyM: null }),
        { timeout: 5000, maximumAge: 10000 },
      );
    });
  }
  try {
    const fg = await Location.getForegroundPermissionsAsync();
    if (fg.status !== Location.PermissionStatus.GRANTED) {
      return { lat: null, lng: null, accuracyM: null };
    }
    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return {
      lat: Number(pos.coords.latitude.toFixed(6)),
      lng: Number(pos.coords.longitude.toFixed(6)),
      accuracyM:
        typeof pos.coords.accuracy === "number" ? Math.round(pos.coords.accuracy) : null,
    };
  } catch {
    return { lat: null, lng: null, accuracyM: null };
  }
}
