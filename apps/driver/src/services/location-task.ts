import { Platform } from "react-native";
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

TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(
  DRIVER_LOCATION_TASK_NAME,
  async ({ data, error }) => {
    if (error || !data?.locations || data.locations.length === 0) return;
    const latest = data.locations[data.locations.length - 1];
    if (!latest) return;

    const state = useDriverStore.getState();
    const tripId = state.activeTripId ?? (await readSecureValue(KEY_DRIVER_ACTIVE_TRIP));
    const token = state.token ?? (await readSecureValue(DRIVER_BEARER_KEY));
    const baseUrl = state.hydrated && state.baseUrl
      ? state.baseUrl
      : resolveHydratedMobileApiUrl(
          await readSecureValue(KEY_DRIVER_BASE_URL),
          DEFAULT_DRIVER_API_URL,
        ).url;

    if (!tripId || !token) return;

    const speedKmh =
      typeof latest.coords.speed === "number" && latest.coords.speed >= 0
        ? Math.round(latest.coords.speed * 3.6)
        : null;
    const heading =
      typeof latest.coords.heading === "number" && latest.coords.heading >= 0
        ? Math.round(latest.coords.heading)
        : null;

    const pingPayload: LiveBusMutationInput = {
      action: "INGEST_GPS_PING",
      tripId,
      lat: Number(latest.coords.latitude.toFixed(6)),
      lng: Number(latest.coords.longitude.toFixed(6)),
      speedKmh,
      heading,
    };

    try {
      const client = new ScholoNixMobileClient({
        baseUrl,
        getToken: async () => token,
      });
      await client.mutateLiveBus(pingPayload);
      useDriverStore.setState({
        lastTelemetryText: `${new Date().toLocaleTimeString()} · ${speedKmh ?? 0} km/h`,
      });
    } catch {
      await driverOfflineQueue.enqueue("INGEST_GPS_PING", pingPayload);
      await useDriverStore.getState().refreshPendingCount();
    }
  },
);

export async function ensureDriverLocationPermissions(): Promise<{
  foreground: boolean;
  background: boolean;
}> {
  if (Platform.OS === "web") {
    return { foreground: true, background: false };
  }
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== Location.PermissionStatus.GRANTED) {
    return { foreground: false, background: false };
  }
  const bg = await Location.requestBackgroundPermissionsAsync();
  return {
    foreground: true,
    background: bg.status === Location.PermissionStatus.GRANTED,
  };
}

export async function startDriverBackgroundTracking(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const perms = await ensureDriverLocationPermissions();
  if (!perms.foreground) return false;

  const started = await Location.hasStartedLocationUpdatesAsync(DRIVER_LOCATION_TASK_NAME).catch(
    () => false,
  );
  if (!started && perms.background) {
    await Location.startLocationUpdatesAsync(DRIVER_LOCATION_TASK_NAME, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 8000,
      distanceInterval: 15,
      foregroundService: {
        notificationTitle: "ScholoNix Bus Live Trip Active",
        notificationBody: "Sharing live school bus route location with families & transport desk.",
        notificationColor: "#6D28D9",
      },
      showsBackgroundLocationIndicator: true,
    });
  }
  useDriverStore.getState().setGpsTrackingActive(true);
  return true;
}

export async function stopDriverBackgroundTracking(): Promise<void> {
  useDriverStore.getState().setGpsTrackingActive(false);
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
}> {
  if (Platform.OS === "web") return { lat: null, lng: null };
  try {
    const fg = await Location.getForegroundPermissionsAsync();
    if (fg.status !== Location.PermissionStatus.GRANTED) {
      return { lat: null, lng: null };
    }
    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return {
      lat: Number(pos.coords.latitude.toFixed(6)),
      lng: Number(pos.coords.longitude.toFixed(6)),
    };
  } catch {
    return { lat: null, lng: null };
  }
}
