import { DeviceEventEmitter, NativeModules, PermissionsAndroid, Platform } from "react-native";
import { installNativeCallBridge, setBridgePreferredSpeaker } from "./rn-call-bridge";

export type CallAudioRoute = "bluetooth" | "speaker" | "earpiece" | "wired";
export type CallAudioRouteRequest = "auto" | "bluetooth" | "speaker" | "earpiece";

export interface CallAudioRouteState {
  route: CallAudioRoute;
  bluetoothAvailable: boolean;
  bluetoothName: string | null;
  wiredAvailable: boolean;
  bluetoothPermissionGranted: boolean;
}

/**
 * Configures native call audio routing without hijacking Android `AudioManager` into `MODE_NORMAL`.
 *
 * CRITICAL: We intentionally do NOT call `expo-audio`'s `setAudioModeAsync({ shouldRouteThroughEarpiece: false })`
 * during active WebRTC calls because `expo-audio`'s Android implementation (`AudioModule.kt:1182-1188`)
 * forces `AudioManager.mode = AudioManager.MODE_NORMAL`, breaking hardware/software AEC and causing
 * buzzing/static feedback loops.
 *
 * Primary path: `NativeModules.ScholoNixCallAudio` (installed by `webrtc-audio-plugin.js`), which
 * holds `MODE_IN_COMMUNICATION`, acquires transient voice focus, handles Bluetooth SCO/BLE & wired
 * headsets live, and switches speaker vs earpiece while respecting connected headsets.
 * Fallback path: `react-native-incall-manager` if present in a custom native build.
 */
interface ScholoNixCallAudioLike {
  start?: (preferSpeaker: boolean) => void;
  setSpeakerOn?: (speakerOn: boolean) => void;
  setAudioRoute?: (route: CallAudioRouteRequest) => void;
  getAudioRouteState?: () => Promise<Partial<CallAudioRouteState>>;
  setCallForegroundInfo?: (title: string, isVideo: boolean) => void;
  clearCallForegroundInfo?: () => void;
  enterPictureInPicture?: (isVideo: boolean) => void;
  stop?: () => void;
}

interface InCallManagerLike {
  start?: (opts?: { media?: "audio" | "video"; auto?: boolean }) => void;
  stop?: (opts?: Record<string, unknown>) => void;
  setVoiceCallMode?: () => void;
  setSpeakerphoneOn?: (flag: boolean) => void;
  setForceSpeakerphoneOn?: (flag: boolean | number | null) => void;
  setKeepScreenOn?: (flag: boolean) => void;
}

function getNativeCallAudio(): ScholoNixCallAudioLike | null {
  if (Platform.OS !== "android") return null;
  const mod = (NativeModules as Record<string, unknown> | undefined)?.ScholoNixCallAudio as
    | ScholoNixCallAudioLike
    | undefined;
  return mod && typeof mod.start === "function" ? mod : null;
}

function getInCallManager(): { mgr: InCallManagerLike; numericForceFlag: boolean } | null {
  if (Platform.OS === "web") return null;
  const cfMod = (NativeModules as Record<string, unknown> | undefined)?.InCallManager as
    | InCallManagerLike
    | undefined;
  if (cfMod && (typeof cfMod.setForceSpeakerphoneOn === "function" || typeof cfMod.setSpeakerphoneOn === "function")) {
    return { mgr: cfMod, numericForceFlag: true };
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("react-native-incall-manager") as
      | InCallManagerLike
      | { default?: InCallManagerLike };
    const resolved = "default" in mod && mod.default ? mod.default : (mod as InCallManagerLike);
    if (typeof resolved?.setForceSpeakerphoneOn === "function") {
      return { mgr: resolved, numericForceFlag: false };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Starts the native call audio session and waits briefly (~220ms on Android) so AudioFlinger
 * completes transitioning into `MODE_IN_COMMUNICATION` BEFORE `getUserMedia` opens `AudioRecord`.
 * This prevents sample-rate/buffer-reconfiguration crackling and radio-frequency static.
 */
export async function startNativeCallAudioSession(callType: "AUDIO" | "VIDEO"): Promise<void> {
  if (Platform.OS === "web") return;
  // Default AUDIO calls to earpiece (eliminates acoustic feedback/echo on Android speakers)
  // and VIDEO calls to loudspeaker while still respecting connected headsets.
  const preferSpeaker = callType === "VIDEO";
  setBridgePreferredSpeaker(preferSpeaker);
  installNativeCallBridge();

  const snx = getNativeCallAudio();
  if (snx) {
    try {
      snx.start?.(preferSpeaker);
      await new Promise((r) => setTimeout(r, 220));
    } catch {
      // Keep WebRTC default audio session
    }
    return;
  }

  const found = getInCallManager();
  if (!found) return;
  const { mgr, numericForceFlag } = found;
  try {
    mgr.start?.(numericForceFlag ? undefined : { media: callType === "VIDEO" ? "video" : "audio", auto: true });
    if (numericForceFlag && callType === "AUDIO") {
      mgr.setVoiceCallMode?.();
    }
    mgr.setKeepScreenOn?.(true);
    mgr.setSpeakerphoneOn?.(preferSpeaker);
    mgr.setForceSpeakerphoneOn?.(numericForceFlag ? (preferSpeaker ? 1 : -1) : preferSpeaker);
    await new Promise((r) => setTimeout(r, 220));
  } catch {
    // Keep WebRTC default audio session
  }
}

export async function setCallSpeakerMode(speakerOn: boolean): Promise<void> {
  if (Platform.OS === "web") return;
  setBridgePreferredSpeaker(speakerOn);
  const snx = getNativeCallAudio();
  if (snx) {
    try {
      if (typeof snx.setAudioRoute === "function") {
        snx.setAudioRoute(speakerOn ? "speaker" : "auto");
      } else {
        snx.setSpeakerOn?.(speakerOn);
      }
    } catch {
      // Ignore routing errors
    }
    return;
  }

  const found = getInCallManager();
  if (!found) return;
  const { mgr, numericForceFlag } = found;
  try {
    mgr.setSpeakerphoneOn?.(speakerOn);
    mgr.setForceSpeakerphoneOn?.(numericForceFlag ? (speakerOn ? 1 : -1) : speakerOn);
  } catch {
    // Ignore when native call manager isn't linked
  }
}

/**
 * Requests Android 12+ (API 31+) runtime BLUETOOTH_CONNECT permission on demand
 * when a user taps the Bluetooth audio button during a call.
 */
export async function ensureBluetoothConnectPermission(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  const sdk = typeof Platform.Version === "number" ? Platform.Version : Number(Platform.Version) || 0;
  if (sdk < 31) return true;
  const perm = "android.permission.BLUETOOTH_CONNECT" as Parameters<
    typeof PermissionsAndroid.check
  >[0];
  try {
    const already = await PermissionsAndroid.check(perm);
    if (already) return true;
    const res = await PermissionsAndroid.request(perm, {
      title: "Bluetooth Call Audio",
      message: "Allow Nearby Devices access so call audio can route to your Bluetooth headset or earbuds.",
      buttonPositive: "Allow",
      buttonNegative: "Not Now",
    });
    return res === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

/**
 * Explicitly routes active call audio (`bluetooth`, `speaker`, `earpiece`, or `auto`).
 * In `auto` mode connected Bluetooth wins over wired headsets, speaker, and earpiece.
 */
export async function setCallAudioRoute(route: CallAudioRouteRequest): Promise<void> {
  if (Platform.OS === "web") return;
  if (route === "speaker") setBridgePreferredSpeaker(true);
  else if (route === "earpiece" || route === "bluetooth") setBridgePreferredSpeaker(false);

  const snx = getNativeCallAudio();
  if (snx) {
    try {
      if (typeof snx.setAudioRoute === "function") {
        snx.setAudioRoute(route);
      } else {
        snx.setSpeakerOn?.(route === "speaker");
      }
    } catch {
      // Ignore routing errors
    }
    return;
  }

  const found = getInCallManager();
  if (!found) return;
  const { mgr, numericForceFlag } = found;
  try {
    const useSpeaker = route === "speaker";
    mgr.setSpeakerphoneOn?.(useSpeaker);
    mgr.setForceSpeakerphoneOn?.(numericForceFlag ? (useSpeaker ? 1 : -1) : useSpeaker);
  } catch {
    // Ignore when native call manager isn't linked
  }
}

function normalizeAudioRouteState(
  raw?: Partial<CallAudioRouteState> | null,
): CallAudioRouteState {
  const validRoute: CallAudioRoute =
    raw?.route === "bluetooth" ||
    raw?.route === "speaker" ||
    raw?.route === "wired" ||
    raw?.route === "earpiece"
      ? raw.route
      : "earpiece";
  return {
    route: validRoute,
    bluetoothAvailable: Boolean(raw?.bluetoothAvailable),
    bluetoothName: typeof raw?.bluetoothName === "string" && raw.bluetoothName.trim()
      ? raw.bluetoothName.trim()
      : null,
    wiredAvailable: Boolean(raw?.wiredAvailable),
    bluetoothPermissionGranted: raw?.bluetoothPermissionGranted !== false,
  };
}

export async function getCallAudioRouteState(): Promise<CallAudioRouteState | null> {
  if (Platform.OS !== "android") return null;
  const snx = getNativeCallAudio();
  if (!snx?.getAudioRouteState) return null;
  try {
    const raw = await snx.getAudioRouteState();
    return normalizeAudioRouteState(raw);
  } catch {
    return null;
  }
}

export function subscribeCallAudioRoute(
  onChange: (state: CallAudioRouteState) => void,
): () => void {
  if (Platform.OS !== "android") return () => {};
  const sub = DeviceEventEmitter.addListener(
    "ScholoNixAudioRouteChanged",
    (raw: Partial<CallAudioRouteState> | undefined) => {
      onChange(normalizeAudioRouteState(raw));
    },
  );
  return () => {
    sub.remove();
  };
}

/**
 * Ensures remote `@cloudflare/react-native-webrtc` audio tracks stay unmuted at clean unity margin (0.95).
 */
export function boostRemoteAudioTracks(
  stream: { getAudioTracks?: () => Array<{ enabled: boolean; _setVolume?: (v: number) => void }> } | null,
  volume = 0.95,
): void {
  if (!stream?.getAudioTracks) return;
  for (const track of stream.getAudioTracks()) {
    track.enabled = true;
    if (Platform.OS !== "web" && typeof track._setVolume === "function") {
      try {
        track._setVolume(volume);
      } catch {
        // Ignore volume adjustment failures on older runtimes
      }
    }
  }
}

/**
 * Restores default audio session and releases audio focus after a call ends.
 */
export async function resetCallAudioMode(): Promise<void> {
  if (Platform.OS === "web") return;
  const snx = getNativeCallAudio();
  if (snx) {
    try {
      snx.clearCallForegroundInfo?.();
      snx.stop?.();
    } catch {
      // Ignore cleanup errors
    }
    return;
  }

  const found = getInCallManager();
  if (!found) return;
  const { mgr, numericForceFlag } = found;
  try {
    mgr.setForceSpeakerphoneOn?.(numericForceFlag ? 0 : null);
    mgr.setKeepScreenOn?.(false);
    mgr.stop?.(numericForceFlag && Platform.OS === "ios" ? {} : undefined);
  } catch {
    // Ignore cleanup errors
  }
}

/**
 * Updates the Android foreground service notification & auto-PiP state so calls
 * keep running seamlessly (WhatsApp-style) when the user switches to another app.
 */
export function setNativeCallForegroundInfo(params: {
  active: boolean;
  isVideo: boolean;
  title?: string;
}): void {
  if (Platform.OS !== "android") return;
  const snx = getNativeCallAudio();
  if (!snx) return;
  try {
    if (params.active) {
      snx.setCallForegroundInfo?.(params.title || "ScholoNix Call", params.isVideo);
    } else {
      snx.clearCallForegroundInfo?.();
    }
  } catch {
    // Ignore unsupported ROM states
  }
}

/**
 * Triggers Android Activity Picture-in-Picture (PiP) floating video window immediately.
 */
export function enterNativeCallPip(isVideo: boolean): boolean {
  if (Platform.OS !== "android") return false;
  const snx = getNativeCallAudio();
  if (!snx?.enterPictureInPicture) return false;
  try {
    snx.enterPictureInPicture(isVideo);
    return true;
  } catch {
    return false;
  }
}

/**
 * Subscribes to Android Picture-in-Picture mode transitions emitted by `MainActivity`.
 */
export function subscribeNativePipMode(onChange: (active: boolean) => void): () => void {
  if (Platform.OS !== "android") return () => {};
  const sub = DeviceEventEmitter.addListener(
    "ScholoNixPipModeChanged",
    (event: { active?: boolean } | undefined) => {
      onChange(Boolean(event?.active));
    },
  );
  return () => {
    sub.remove();
  };
}
