import { PermissionsAndroid, Platform } from "react-native";

export interface CallMediaPermissionStatus {
  granted: boolean;
  micGranted: boolean;
  cameraGranted: boolean;
  blocked: boolean;
}

/**
 * Checks whether Microphone (and Camera for VIDEO calls) permissions are already granted
 * without triggering an OS permission dialog yet — so we can show an explicit in-app consent
 * dialog explaining why access is needed before prompting the OS or ringing the peer.
 */
export async function checkCallMediaPermissions(
  callType: "AUDIO" | "VIDEO",
): Promise<CallMediaPermissionStatus> {
  const needsCamera = callType === "VIDEO";

  if (Platform.OS === "android") {
    try {
      const micGranted = await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      );
      const cameraGranted = needsCamera
        ? await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CAMERA)
        : true;
      return {
        granted: micGranted && cameraGranted,
        micGranted,
        cameraGranted,
        blocked: false,
      };
    } catch {
      return { granted: false, micGranted: false, cameraGranted: !needsCamera, blocked: false };
    }
  }

  if (Platform.OS === "web") {
    if (typeof navigator === "undefined" || !navigator.permissions?.query) {
      return { granted: false, micGranted: false, cameraGranted: !needsCamera, blocked: false };
    }
    try {
      const mic = await navigator.permissions.query({
        name: "microphone" as PermissionName,
      });
      const cam = needsCamera
        ? await navigator.permissions.query({ name: "camera" as PermissionName })
        : { state: "granted" as PermissionState };
      const micGranted = mic.state === "granted";
      const cameraGranted = cam.state === "granted";
      const blocked = mic.state === "denied" || (needsCamera && cam.state === "denied");
      return { granted: micGranted && cameraGranted, micGranted, cameraGranted, blocked };
    } catch {
      return { granted: false, micGranted: false, cameraGranted: !needsCamera, blocked: false };
    }
  }

  // iOS: inspect via expo-audio / expo-image-picker if available
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const expoAudio = require("expo-audio") as {
      getRecordingPermissionsAsync?: () => Promise<{ granted: boolean; canAskAgain?: boolean }>;
    };
    const mic = (await expoAudio.getRecordingPermissionsAsync?.()) ?? {
      granted: false,
      canAskAgain: true,
    };
    let cam: { granted: boolean; canAskAgain?: boolean } = { granted: true, canAskAgain: true };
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
  } catch {
    return { granted: false, micGranted: false, cameraGranted: !needsCamera, blocked: false };
  }
}

/**
 * Triggers the real OS Microphone (and Camera for VIDEO calls) permission dialogs
 * after the user gives explicit consent in our in-app CallConsentModal.
 */
export async function requestCallMediaPermissions(
  callType: "AUDIO" | "VIDEO",
): Promise<CallMediaPermissionStatus> {
  const needsCamera = callType === "VIDEO";

  if (Platform.OS === "android") {
    try {
      const reqs = needsCamera
        ? [
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
            PermissionsAndroid.PERMISSIONS.CAMERA,
          ]
        : [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
      const results = await PermissionsAndroid.requestMultiple(reqs);
      const micRes = results[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
      const camRes = needsCamera
        ? results[PermissionsAndroid.PERMISSIONS.CAMERA]
        : PermissionsAndroid.RESULTS.GRANTED;
      const micGranted = micRes === PermissionsAndroid.RESULTS.GRANTED;
      const cameraGranted = camRes === PermissionsAndroid.RESULTS.GRANTED;
      const blocked =
        micRes === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ||
        (needsCamera && camRes === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN);
      return { granted: micGranted && cameraGranted, micGranted, cameraGranted, blocked };
    } catch {
      return { granted: false, micGranted: false, cameraGranted: !needsCamera, blocked: false };
    }
  }

  if (Platform.OS === "web") {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      return { granted: false, micGranted: false, cameraGranted: !needsCamera, blocked: true };
    }
    try {
      const tempStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: needsCamera,
      });
      tempStream.getTracks().forEach((t) => t.stop());
      return { granted: true, micGranted: true, cameraGranted: true, blocked: false };
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      const blocked = name === "NotAllowedError" || name === "PermissionDeniedError";
      return { granted: false, micGranted: false, cameraGranted: !needsCamera, blocked };
    }
  }

  // iOS
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const expoAudio = require("expo-audio") as {
      requestRecordingPermissionsAsync?: () => Promise<{ granted: boolean; canAskAgain?: boolean }>;
    };
    const mic = (await expoAudio.requestRecordingPermissionsAsync?.()) ?? {
      granted: false,
      canAskAgain: true,
    };
    let cam: { granted: boolean; canAskAgain?: boolean } = { granted: true, canAskAgain: true };
    if (needsCamera) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const imgPicker = require("expo-image-picker") as {
        requestCameraPermissionsAsync?: () => Promise<{ granted: boolean; canAskAgain?: boolean }>;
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
  } catch {
    return { granted: false, micGranted: false, cameraGranted: !needsCamera, blocked: false };
  }
}
