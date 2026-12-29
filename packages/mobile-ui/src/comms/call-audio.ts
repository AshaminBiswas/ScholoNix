import { DeviceEventEmitter, NativeModules, Platform } from "react-native";
import { installNativeCallBridge, setBridgePreferredSpeaker } from "./rn-call-bridge";

/**
 * Configures native call audio routing without hijacking Android `AudioManager` into `MODE_NORMAL`.
 *
 * CRITICAL: We intentionally do NOT call `expo-audio`'s `setAudioModeAsync({ shouldRouteThroughEarpiece: false })`
 * during active WebRTC calls because `expo-audio`'s Android implementation (`AudioModule.kt:1182-1188`)
 * forces `AudioManager.mode = AudioManager.MODE_NORMAL`, breaking hardware/software AEC and causing
 * buzzing/static feedback loops.
 *
 * Primary path: `NativeModules.ScholoNixCallAudio` (installed by `webrtc-audio-plugin.js`), which
 * holds `MODE_IN_COMMUNICATION`, acquires transient voice focus, and switches speaker vs earpiece
 * while respecting connected Bluetooth/wired headsets.
 * Fallback path: `react-native-incall-manager` if present in a custom native build.
 */
interface ScholoNixCallAudioLike {
  start?: (preferSpeaker: boolean) => void;
  setSpeakerOn?: (speakerOn: boolean) => void;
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
      snx.setSpeakerOn?.(speakerOn);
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
