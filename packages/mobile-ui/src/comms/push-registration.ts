import { Platform } from "react-native";

export interface CommsNotificationTarget {
  kind: "NEW_MESSAGE" | "INCOMING_CALL" | "MISSED_CALL" | "BROADCAST" | string;
  roomId?: string;
  callId?: string | null;
  actionIdentifier?: string;
}

/**
 * Registers the current device's Expo Push Token with ScholoNix backend (`POST /api/school/comms/push-tokens`),
 * creates high-importance Android notification channels (`comms-calls` MAX priority for lock-screen calls),
 * and registers interactive Accept / Decline buttons on incoming call notifications.
 * Safe no-op on Web and simulators.
 */
export async function registerCommsPushToken(params: {
  baseUrl: string;
  authToken: string;
  projectId?: string | null;
}): Promise<boolean> {
  if (Platform.OS === "web" || !params.baseUrl || !params.authToken) return false;

  try {
    const Notifications = await import("expo-notifications");

    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });

    if (Platform.OS === "android") {
      await Promise.all([
        Notifications.setNotificationChannelAsync("comms-messages", {
          name: "Messages",
          importance: Notifications.AndroidImportance.HIGH,
          sound: "default",
          enableVibrate: true,
          lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        }),
        Notifications.setNotificationChannelAsync("comms-calls", {
          name: "Incoming Calls",
          importance: Notifications.AndroidImportance.MAX,
          sound: "default",
          enableVibrate: true,
          vibrationPattern: [0, 420, 140, 420, 750],
          bypassDnd: true,
          lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        }),
      ]).catch(() => {});
    }

    await Notifications.setNotificationCategoryAsync("incoming_call", [
      {
        identifier: "accept",
        buttonTitle: "Accept",
        options: { opensAppToForeground: true },
      },
      {
        identifier: "decline",
        buttonTitle: "Decline",
        options: { isDestructive: true, opensAppToForeground: false },
      },
    ]).catch(() => {});

    let perm = await Notifications.getPermissionsAsync();
    if (perm.status === "undetermined") {
      perm = await Notifications.requestPermissionsAsync();
    }
    if (perm.status !== "granted") return false;

    const tokenRes = await Notifications.getExpoPushTokenAsync(
      params.projectId ? { projectId: params.projectId } : undefined,
    );
    const pushToken = tokenRes?.data;
    if (!pushToken || !pushToken.startsWith("ExponentPushToken")) return false;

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
    if (!res.ok && __DEV__) {
      console.warn(`[comms-push] token registration HTTP ${res.status}`);
    }
    return res.ok;
  } catch (err) {
    if (__DEV__) {
      console.warn(
        "[comms-push] registration skipped:",
        err instanceof Error ? err.message : String(err),
      );
    }
    return false;
  }
}

/**
 * Listens for taps on message/call push notifications (including cold-start wake from a closed app)
 * and routes the user straight to the target conversation or incoming call.
 */
export function attachCommsNotificationListener(
  onTarget: (target: CommsNotificationTarget) => void,
): () => void {
  if (Platform.OS === "web") return () => {};
  let removed = false;
  let subscription: { remove: () => void } | null = null;

  const handleResponse = (
    res: {
      actionIdentifier?: string;
      notification?: { request?: { content?: { data?: Record<string, unknown> } } };
    } | null,
  ) => {
    const data = res?.notification?.request?.content?.data;
    if (!data || typeof data !== "object") return;
    const kind = typeof data.kind === "string" ? data.kind : "";
    if (!["NEW_MESSAGE", "INCOMING_CALL", "MISSED_CALL", "BROADCAST"].includes(kind)) return;
    onTarget({
      kind,
      roomId: typeof data.roomId === "string" ? data.roomId : undefined,
      callId: typeof data.callId === "string" ? data.callId : null,
      actionIdentifier: res?.actionIdentifier,
    });
  };

  void import("expo-notifications")
    .then(async (Notifications) => {
      if (removed) return;
      const last = await Notifications.getLastNotificationResponseAsync().catch(() => null);
      if (last && !removed) handleResponse(last);
      subscription = Notifications.addNotificationResponseReceivedListener((resp) => {
        if (!removed) handleResponse(resp);
      });
    })
    .catch(() => {});

  return () => {
    removed = true;
    subscription?.remove();
  };
}
