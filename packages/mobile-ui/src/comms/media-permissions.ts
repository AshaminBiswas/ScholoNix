import { PermissionsAndroid, Platform } from "react-native";
import {
  checkCallMediaPermissionsCore,
  requestCallMediaPermissionsCore,
  resetCallMediaPermissionCache,
  type CallMediaPermissionStatus,
  type CallPermissionStorageLike,
} from "@scholonix/comms-contracts";

export { resetCallMediaPermissionCache, type CallMediaPermissionStatus };

interface SecureStoreModule {
  getItemAsync?: (key: string) => Promise<string | null>;
  setItemAsync?: (key: string, value: string) => Promise<void>;
}

function resolvePersistentStorage(): CallPermissionStorageLike | null {
  if (Platform.OS === "web") {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return {
      getItem: async (key: string) => window.localStorage.getItem(key),
      setItem: async (key: string, value: string) => {
        window.localStorage.setItem(key, value);
      },
    };
  }
  try {
    // Both @scholonix/campus and @scholonix/driver install expo-secure-store.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("expo-secure-store") as SecureStoreModule;
    if (typeof mod?.getItemAsync === "function" && typeof mod?.setItemAsync === "function") {
      return {
        getItem: (key: string) => mod.getItemAsync!(key),
        setItem: (key: string, value: string) => mod.setItemAsync!(key, value),
      };
    }
  } catch {
    // Fall back to in-memory cache if SecureStore is unavailable
  }
  return null;
}

function getAndroidAdapter() {
  if (Platform.OS !== "android") return undefined;
  const sdkVersion =
    typeof Platform.Version === "number" ? Platform.Version : Number(Platform.Version);
  return {
    sdkVersion: Number.isFinite(sdkVersion) ? sdkVersion : 0,
    check: (perm: string) =>
      PermissionsAndroid.check(perm as Parameters<typeof PermissionsAndroid.check>[0]),
    requestMultiple: async (perms: string[]) => {
      const results = await PermissionsAndroid.requestMultiple(
        perms as Array<Parameters<typeof PermissionsAndroid.requestMultiple>[0][number]>,
      );
      return results as Record<string, string>;
    },
  };
}

export async function checkCallMediaPermissions(
  callType: "AUDIO" | "VIDEO",
): Promise<CallMediaPermissionStatus> {
  const hasWebPermissionsApi =
    Platform.OS === "web" && typeof navigator !== "undefined" && Boolean(navigator.permissions?.query);

  return checkCallMediaPermissionsCore({
    platformOs: Platform.OS,
    callType,
    storage: resolvePersistentStorage(),
    android: getAndroidAdapter(),
    hasWebPermissionsApi,
    webQueryPermission: hasWebPermissionsApi
      ? async (name) => {
          const res = await navigator.permissions.query({ name: name as PermissionName });
          return res.state;
        }
      : undefined,
    iosCheck:
      Platform.OS === "ios"
        ? async (needsCamera) => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const expoAudio = require("expo-audio") as {
              getRecordingPermissionsAsync?: () => Promise<{ granted: boolean; canAskAgain?: boolean }>;
            };
            const mic = (await expoAudio.getRecordingPermissionsAsync?.()) ?? {
              granted: false,
              canAskAgain: true,
            };
            let cam: { granted: boolean; canAskAgain?: boolean } = {
              granted: true,
              canAskAgain: true,
            };
            if (needsCamera) {
              // eslint-disable-next-line @typescript-eslint/no-require-imports
              const imgPicker = require("expo-image-picker") as {
                getCameraPermissionsAsync?: () => Promise<{ granted: boolean; canAskAgain?: boolean }>;
              };
              cam = (await imgPicker.getCameraPermissionsAsync?.()) ?? {
                granted: false,
                canAskAgain: true,
              };
            }
            const blocked =
              (!mic.granted && mic.canAskAgain === false) ||
              (needsCamera && !cam.granted && cam.canAskAgain === false);
            return {
              granted: mic.granted && cam.granted,
              micGranted: mic.granted,
              cameraGranted: cam.granted,
              blocked,
            };
          }
        : undefined,
  });
}

export async function requestCallMediaPermissions(
  callType: "AUDIO" | "VIDEO",
): Promise<CallMediaPermissionStatus> {
  return requestCallMediaPermissionsCore({
    platformOs: Platform.OS,
    callType,
    storage: resolvePersistentStorage(),
    android: getAndroidAdapter(),
    webRequestMedia:
      Platform.OS === "web" &&
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia)
        ? async (needsCamera) => {
            try {
              const stream = await navigator.mediaDevices.getUserMedia({
                audio: true,
                video: needsCamera,
              });
              stream.getTracks().forEach((t) => t.stop());
              return { granted: true, blocked: false };
            } catch (err) {
              const name = err instanceof Error ? err.name : "";
              return {
                granted: false,
                blocked: name === "NotAllowedError" || name === "PermissionDeniedError",
              };
            }
          }
        : undefined,
    iosRequest:
      Platform.OS === "ios"
        ? async (needsCamera) => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const expoAudio = require("expo-audio") as {
              requestRecordingPermissionsAsync?: () => Promise<{
                granted: boolean;
                canAskAgain?: boolean;
              }>;
            };
            const mic = (await expoAudio.requestRecordingPermissionsAsync?.()) ?? {
              granted: false,
              canAskAgain: true,
            };
            let cam: { granted: boolean; canAskAgain?: boolean } = {
              granted: true,
              canAskAgain: true,
            };
            if (needsCamera) {
              // eslint-disable-next-line @typescript-eslint/no-require-imports
              const imgPicker = require("expo-image-picker") as {
                requestCameraPermissionsAsync?: () => Promise<{
                  granted: boolean;
                  canAskAgain?: boolean;
                }>;
              };
              cam = (await imgPicker.requestCameraPermissionsAsync?.()) ?? {
                granted: false,
                canAskAgain: true,
              };
            }
            const blocked =
              (!mic.granted && mic.canAskAgain === false) ||
              (needsCamera && !cam.granted && cam.canAskAgain === false);
            return {
              granted: mic.granted && cam.granted,
              micGranted: mic.granted,
              cameraGranted: cam.granted,
              blocked,
            };
          }
        : undefined,
  });
}
