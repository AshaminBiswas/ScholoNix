import { NativeModules, Platform } from "react-native";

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
  stop?: () => void;
}

interface InCallManagerLike {
  start?: (opts?: { media?: "audio" | "video"; auto?: boolean }) => void;
  stop?: () => void;
  setForceSpeakerphoneOn?: (flag: boolean | null) => void;
  setKeepScreenOn?: (flag: boolean) => void;
}

function getNativeCallAudio(): ScholoNixCallAudioLike | null {
  if (Platform.OS !== "android") return null;
  const mod = (NativeModules as Record<string, unknown> | undefined)?.ScholoNixCallAudio as
    | ScholoNixCallAudioLike
    | undefined;
  return mod && typeof mod.start === "function" ? mod : null;
}

function getInCallManager(): InCallManagerLike | null {
  if (Platform.OS === "web") return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("react-native-incall-manager") as
      | InCallManagerLike
      | { default?: InCallManagerLike };
    const resolved = "default" in mod && mod.default ? mod.default : (mod as InCallManagerLike);
    return typeof resolved?.setForceSpeakerphoneOn === "function" ? resolved : null;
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
  const preferSpeaker = callType === "VIDEO";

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

  const mgr = getInCallManager();
  if (!mgr) return;
  try {
    mgr.start?.({ media: callType === "VIDEO" ? "video" : "audio", auto: true });
    mgr.setKeepScreenOn?.(true);
    mgr.setForceSpeakerphoneOn?.(preferSpeaker);
    await new Promise((r) => setTimeout(r, 220));
  } catch {
    // Keep WebRTC default audio session
  }
}

export async function setCallSpeakerMode(speakerOn: boolean): Promise<void> {
  if (Platform.OS === "web") return;
  const snx = getNativeCallAudio();
  if (snx) {
    try {
      snx.setSpeakerOn?.(speakerOn);
    } catch {
      // Ignore routing errors
    }
    return;
  }

  const mgr = getInCallManager();
  if (!mgr) return;
  try {
    mgr.setForceSpeakerphoneOn?.(speakerOn);
  } catch {
    // Ignore when native call manager isn't linked
  }
}

/**
 * Ensures remote `react-native-webrtc` audio tracks stay unmuted at clean unity margin (0.95).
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
      snx.stop?.();
    } catch {
      // Ignore cleanup errors
    }
    return;
  }

  const mgr = getInCallManager();
  if (!mgr) return;
  try {
    mgr.setForceSpeakerphoneOn?.(null);
    mgr.setKeepScreenOn?.(false);
    mgr.stop?.();
  } catch {
    // Ignore cleanup errors
  }
}
