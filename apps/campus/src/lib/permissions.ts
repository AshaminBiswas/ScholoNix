import { Linking, Platform } from "react-native";
import type { AppPermissionStatus } from "@scholonix/mobile-ui";

export interface CampusPermissionSnapshot {
  notifications: AppPermissionStatus;
  mediaLibrary: AppPermissionStatus;
  canAskAgain: boolean;
  allGranted: boolean;
}

function normalizeStatus(
  status: string | undefined,
): AppPermissionStatus {
  if (status === "granted") return "granted";
  if (status === "denied") return "denied";
  if (status === "undetermined") return "undetermined";
  return "unavailable";
}

export async function checkCampusPermissions(): Promise<CampusPermissionSnapshot> {
  if (Platform.OS === "web") {
    let notifStatus: AppPermissionStatus = "unavailable";
    if (typeof window !== "undefined" && "Notification" in window) {
      const p = window.Notification.permission;
      notifStatus = p === "granted" ? "granted" : p === "denied" ? "denied" : "undetermined";
    }
    return {
      notifications: notifStatus,
      mediaLibrary: "granted",
      canAskAgain: notifStatus !== "denied",
      allGranted: notifStatus === "granted" || notifStatus === "unavailable",
    };
  }

  let notifications: AppPermissionStatus = "undetermined";
  let mediaLibrary: AppPermissionStatus = "undetermined";
  let notifCanAskAgain = true;
  let mediaCanAskAgain = true;

  try {
    const Notifications = await import("expo-notifications");
    const perm = await Notifications.getPermissionsAsync();
    notifications = normalizeStatus(perm.status);
    notifCanAskAgain = perm.canAskAgain !== false;
  } catch {
    notifications = "unavailable";
  }

  try {
    const ImagePicker = await import("expo-image-picker");
    const perm = await ImagePicker.getMediaLibraryPermissionsAsync();
    mediaLibrary = normalizeStatus(perm.status);
    mediaCanAskAgain = perm.canAskAgain !== false;
  } catch {
    mediaLibrary = "unavailable";
  }

  const allGranted =
    (notifications === "granted" || notifications === "unavailable") &&
    (mediaLibrary === "granted" || mediaLibrary === "unavailable");

  return {
    notifications,
    mediaLibrary,
    canAskAgain: notifCanAskAgain || mediaCanAskAgain,
    allGranted,
  };
}

export async function requestAllCampusPermissions(): Promise<CampusPermissionSnapshot> {
  if (Platform.OS === "web") {
    let notifStatus: AppPermissionStatus = "unavailable";
    if (typeof window !== "undefined" && "Notification" in window) {
      if (window.Notification.permission === "default") {
        const next = await window.Notification.requestPermission().catch(() => "default");
        notifStatus =
          next === "granted" ? "granted" : next === "denied" ? "denied" : "undetermined";
      } else {
        const p = window.Notification.permission;
        notifStatus = p === "granted" ? "granted" : p === "denied" ? "denied" : "undetermined";
      }
    }
    return {
      notifications: notifStatus,
      mediaLibrary: "granted",
      canAskAgain: notifStatus !== "denied",
      allGranted: notifStatus === "granted" || notifStatus === "unavailable",
    };
  }

  let notifications: AppPermissionStatus = "undetermined";
  let mediaLibrary: AppPermissionStatus = "undetermined";
  let notifCanAskAgain = true;
  let mediaCanAskAgain = true;

  try {
    const Notifications = await import("expo-notifications");
    const current = await Notifications.getPermissionsAsync();
    if (current.status === "granted") {
      notifications = "granted";
    } else {
      const next = await Notifications.requestPermissionsAsync();
      notifications = normalizeStatus(next.status);
      notifCanAskAgain = next.canAskAgain !== false;
    }
  } catch {
    notifications = "unavailable";
  }

  try {
    const ImagePicker = await import("expo-image-picker");
    const current = await ImagePicker.getMediaLibraryPermissionsAsync();
    if (current.status === "granted") {
      mediaLibrary = "granted";
    } else {
      const next = await ImagePicker.requestMediaLibraryPermissionsAsync();
      mediaLibrary = normalizeStatus(next.status);
      mediaCanAskAgain = next.canAskAgain !== false;
    }
  } catch {
    mediaLibrary = "unavailable";
  }

  const allGranted =
    (notifications === "granted" || notifications === "unavailable") &&
    (mediaLibrary === "granted" || mediaLibrary === "unavailable");

  return {
    notifications,
    mediaLibrary,
    canAskAgain: notifCanAskAgain || mediaCanAskAgain,
    allGranted,
  };
}

export async function openCampusPermissionSettings(): Promise<void> {
  if (Platform.OS !== "web") {
    await Linking.openSettings().catch(() => undefined);
  }
}
