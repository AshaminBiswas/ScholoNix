import { Alert, Linking, Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";

function showPermissionDeniedAlert(
  title: string,
  message: string,
  canAskAgain: boolean,
) {
  if (!canAskAgain) {
    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Open Settings",
        onPress: () => {
          void Linking.openSettings().catch(() => {});
        },
      },
    ]);
    return;
  }
  Alert.alert(title, message);
}

/**
 * Requests photo/gallery library permission before opening media picker.
 * Shows an Open Settings prompt when permanently denied.
 */
export async function requestMediaLibraryPermission(): Promise<boolean> {
  if (Platform.OS === "web") return true;
  try {
    const existing = await ImagePicker.getMediaLibraryPermissionsAsync();
    if (existing.granted) return true;

    const result = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (result.granted) return true;

    showPermissionDeniedAlert(
      "Gallery Permission Required",
      "Allow photo and media access so you can upload profile pictures and assignment images.",
      result.canAskAgain,
    );
    return false;
  } catch {
    Alert.alert(
      "Permission Error",
      "Unable to request photo library permission on this device.",
    );
    return false;
  }
}

/**
 * Requests foreground GPS location permission for the Current Location button on the bus map.
 * Shows an Open Settings prompt when permanently denied.
 */
export async function requestLocationPermission(): Promise<boolean> {
  if (Platform.OS === "web") return true;
  try {
    const existing = await Location.getForegroundPermissionsAsync();
    if (existing.granted) return true;

    const result = await Location.requestForegroundPermissionsAsync();
    if (result.granted) return true;

    showPermissionDeniedAlert(
      "Location Permission Required",
      "Allow location access to center the live bus map on your current position.",
      result.canAskAgain,
    );
    return false;
  } catch {
    Alert.alert(
      "Location Unavailable",
      "Unable to request location permission on this device.",
    );
    return false;
  }
}

/**
 * Requests notification permission (Android 13+ POST_NOTIFICATIONS & iOS alert permission)
 * and registers the default Android notification channel.
 */
export async function requestNotificationPermission(
  options?: { promptIfDenied?: boolean },
): Promise<boolean> {
  if (Platform.OS === "web") return true;
  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("scholonix-default", {
        name: "School Updates & Alerts",
        importance: Notifications.AndroidImportance.DEFAULT,
      }).catch(() => {});
    }

    const existing = await Notifications.getPermissionsAsync();
    if (existing.status === "granted") return true;

    const result = await Notifications.requestPermissionsAsync();
    if (result.status === "granted") return true;

    if (options?.promptIfDenied) {
      showPermissionDeniedAlert(
        "Notification Permission Required",
        "Enable notifications to receive school notices, attendance alerts, and bus updates.",
        result.canAskAgain,
      );
    }
    return false;
  } catch {
    return false;
  }
}
