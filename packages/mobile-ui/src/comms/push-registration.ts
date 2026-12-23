import { Platform } from "react-native";

/**
 * Registers the current device's Expo Push Token with ScholoNix backend (`POST /api/school/comms/push-tokens`)
 * safely on physical Android/iOS devices without ever throwing in simulators, Expo Go, or Web.
 */
export async function registerCommsPushToken(params: {
  baseUrl: string;
  authToken: string;
  projectId?: string | null;
}): Promise<boolean> {
  if (Platform.OS === "web" || !params.baseUrl || !params.authToken) return false;

  try {
    const Notifications = await import("expo-notifications");
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== "granted") return false;

    const tokenRes = await Notifications.getExpoPushTokenAsync(
      params.projectId ? { projectId: params.projectId } : undefined,
    );
    const pushToken = tokenRes?.data;
    if (!pushToken || !pushToken.startsWith("ExponentPushToken")) return false;

    if (Platform.OS === "android") {
      await Promise.all([
        Notifications.setNotificationChannelAsync("comms-messages", {
          name: "Messages",
          importance: Notifications.AndroidImportance.HIGH,
        }),
        Notifications.setNotificationChannelAsync("comms-calls", {
          name: "Incoming Calls",
          importance: Notifications.AndroidImportance.MAX,
          sound: "default",
        }),
      ]).catch(() => {});
    }

    const cleanUrl = params.baseUrl.replace(/\/+$/, "");
    const res = await fetch(`${cleanUrl}/api/school/comms/push-tokens`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${params.authToken}`,
      },
      body: JSON.stringify({
        platform: Platform.OS === "ios" ? "EXPO_IOS" : "EXPO_ANDROID",
        token: pushToken,
        deviceLabel: `${Platform.OS}-app`,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
