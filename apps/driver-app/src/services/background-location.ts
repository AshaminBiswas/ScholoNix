import { Platform } from "react-native";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import * as SecureStore from "expo-secure-store";

export const DRIVER_BG_LOCATION_TASK = "SCHOLONIX_DRIVER_BG_GPS_TASK";
const BG_TRIP_CTX_KEY = "scholonix_driver_bg_trip_ctx_v1";

interface BgTripContext {
  apiBaseUrl: string;
  token: string;
  tripId: string;
}

export async function sendDriverLocationPing(
  ctx: BgTripContext,
  coords: { latitude: number; longitude: number; speed: number | null; heading: number | null },
) {
  const speedKmh =
    typeof coords.speed === "number" && coords.speed >= 0
      ? Math.round(coords.speed * 3.6 * 10) / 10
      : 0;
  const heading =
    typeof coords.heading === "number" && coords.heading >= 0 ? Math.round(coords.heading) : undefined;

  await fetch(`${ctx.apiBaseUrl.replace(/\/+$/, "")}/api/school/transport/live`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ctx.token}`,
    },
    body: JSON.stringify({
      action: "PING_LOCATION",
      tripId: ctx.tripId,
      lat: coords.latitude,
      lng: coords.longitude,
      speedKmh,
      heading,
    }),
  });
}

if (Platform.OS !== "web" && !TaskManager.isTaskDefined(DRIVER_BG_LOCATION_TASK)) {
  TaskManager.defineTask(DRIVER_BG_LOCATION_TASK, async ({ data, error }) => {
    if (error) return;
    const locations = (data as { locations?: Location.LocationObject[] } | undefined)?.locations;
    const latest = locations?.[locations.length - 1];
    if (!latest?.coords) return;

    try {
      const raw = await SecureStore.getItemAsync(BG_TRIP_CTX_KEY);
      if (!raw) return;
      const ctx = JSON.parse(raw) as BgTripContext;
      if (!ctx?.token || !ctx?.tripId || !ctx?.apiBaseUrl) return;
      await sendDriverLocationPing(ctx, latest.coords);
    } catch {
      // Background retry occurs on next GPS interval
    }
  });
}

export async function startDriverBackgroundGps(ctx: BgTripContext): Promise<{
  backgroundGranted: boolean;
}> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) {
    throw new Error("Location permission is required to broadcast live bus GPS.");
  }

  await SecureStore.setItemAsync(BG_TRIP_CTX_KEY, JSON.stringify(ctx));

  if (Platform.OS === "web") {
    return { backgroundGranted: false };
  }

  const bg = await Location.requestBackgroundPermissionsAsync();
  if (!bg.granted) {
    return { backgroundGranted: false };
  }

  const alreadyRunning = await Location.hasStartedLocationUpdatesAsync(
    DRIVER_BG_LOCATION_TASK,
  ).catch(() => false);

  if (!alreadyRunning) {
    await Location.startLocationUpdatesAsync(DRIVER_BG_LOCATION_TASK, {
      accuracy: Location.Accuracy.High,
      timeInterval: 10_000,
      distanceInterval: 15,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: "ScholoNix Driver — Active Trip",
        notificationBody: "Sharing live school bus GPS location.",
        notificationColor: "#7A38E5",
      },
    });
  }

  return { backgroundGranted: true };
}

export async function stopDriverBackgroundGps(): Promise<void> {
  await SecureStore.deleteItemAsync(BG_TRIP_CTX_KEY).catch(() => {});
  if (Platform.OS === "web") return;
  const started = await Location.hasStartedLocationUpdatesAsync(
    DRIVER_BG_LOCATION_TASK,
  ).catch(() => false);
  if (started) {
    await Location.stopLocationUpdatesAsync(DRIVER_BG_LOCATION_TASK).catch(() => {});
  }
}
