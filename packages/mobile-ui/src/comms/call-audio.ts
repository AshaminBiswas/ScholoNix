import { Platform } from "react-native";

/**
 * Routes native call audio to the loudspeaker (`speakerOn: true`, default for video calls)
 * or earpiece (`speakerOn: false`, default for audio calls) using `expo-audio`.
 * Safe no-op on Web / Expo Go environments without native audio routing.
 */
export async function setCallSpeakerMode(speakerOn: boolean): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const expoAudio = require("expo-audio") as {
      setAudioModeAsync?: (mode: {
        allowsRecording?: boolean;
        playsInSilentMode?: boolean;
        shouldRouteThroughEarpiece?: boolean;
      }) => Promise<void>;
    };
    if (typeof expoAudio.setAudioModeAsync === "function") {
      await expoAudio.setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        shouldRouteThroughEarpiece: !speakerOn,
      });
    }
  } catch {
    // Ignore when native expo-audio isn't linked (e.g. Expo Go)
  }
}

/**
 * Restores default media audio mode after a call ends.
 */
export async function resetCallAudioMode(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const expoAudio = require("expo-audio") as {
      setAudioModeAsync?: (mode: {
        allowsRecording?: boolean;
        playsInSilentMode?: boolean;
        shouldRouteThroughEarpiece?: boolean;
      }) => Promise<void>;
    };
    if (typeof expoAudio.setAudioModeAsync === "function") {
      await expoAudio.setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
        shouldRouteThroughEarpiece: false,
      });
    }
  } catch {
    // Ignore in unsupported runtimes
  }
}
