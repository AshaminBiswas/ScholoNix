import { Platform } from "react-native";

export interface RecordedVoiceNote {
  webBlob?: Blob;
  nativeUri?: string;
  mimeType: string;
  fileName: string;
  durationMillis?: number;
}

export interface VoiceRecorderSession {
  stop: () => Promise<RecordedVoiceNote | null>;
  cancel: () => Promise<void>;
}

export interface StartVoiceRecorderResult {
  ok: boolean;
  session?: VoiceRecorderSession;
  error?: string;
}

interface ExpoAudioRecorderLike {
  prepareToRecordAsync: () => Promise<void>;
  record: () => void;
  stop: () => Promise<{ url?: string; durationMillis?: number } | void>;
  uri: string | null;
}

const WEB_AUDIO_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/ogg",
  "audio/mp4",
];

function stripCodecParam(mime: string): string {
  return (mime.split(";")[0] || mime).trim().toLowerCase();
}

function extensionForAudioMime(mime: string): string {
  const base = stripCodecParam(mime);
  if (base.includes("ogg")) return "ogg";
  if (base.includes("mp4") || base.includes("m4a") || base.includes("aac")) return "m4a";
  if (base.includes("wav")) return "wav";
  if (base.includes("mpeg") || base.includes("mp3")) return "mp3";
  return "webm";
}

function buildFlattenedExpoRecordingOptions(): Record<string, unknown> {
  // IMPORTANT: `new AudioModule.AudioRecorder(options)` bypasses expo-audio's JS
  // `createRecordingOptions()` flattener. Passing nested `{ android: {...} }` leaves
  // Kotlin's `outputFormat` and `audioEncoder` null, causing prepare() errors or
  // non-MPEG4 bytes inside `.m4a` filenames that server magic-byte checks reject.
  // Mono 44.1kHz AAC/MPEG4 works reliably on both Android and iOS devices.
  const common = {
    extension: ".m4a",
    sampleRate: 44100,
    numberOfChannels: 1,
    bitRate: 64000,
    isMeteringEnabled: false,
  };
  if (Platform.OS === "ios") {
    return {
      ...common,
      outputFormat: "aac ",
      audioQuality: 96,
      linearPCMBitDepth: 16,
      linearPCMIsBigEndian: false,
      linearPCMIsFloat: false,
    };
  }
  return {
    ...common,
    outputFormat: "mpeg4",
    audioEncoder: "aac",
  };
}

/**
 * Starts a cross-platform voice note recording session (Web MediaRecorder with Safari MP4
 * fallback, or native `expo-audio` with properly flattened MPEG4/AAC options).
 */
export async function startVoiceNoteRecording(): Promise<StartVoiceRecorderResult> {
  if (Platform.OS === "web") {
    try {
      if (
        typeof MediaRecorder === "undefined" ||
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        return { ok: false, error: "Voice notes are unavailable in this browser." };
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      const chosenMime =
        typeof MediaRecorder.isTypeSupported === "function"
          ? WEB_AUDIO_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m))
          : undefined;
      const rec = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      let stopped = false;

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const stopStreams = () => {
        stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // Ignore stop error
          }
        });
      };

      rec.start(250);

      return {
        ok: true,
        session: {
          stop: () =>
            new Promise<RecordedVoiceNote | null>((resolve) => {
              if (stopped) {
                resolve(null);
                return;
              }
              stopped = true;
              const finalize = () => {
                stopStreams();
                const rawMime = rec.mimeType || chosenMime || "audio/webm";
                const mimeType = stripCodecParam(rawMime) || "audio/webm";
                const blob = new Blob(chunks, { type: mimeType });
                if (blob.size <= 0) {
                  resolve(null);
                  return;
                }
                const ext = extensionForAudioMime(mimeType);
                resolve({
                  webBlob: blob,
                  mimeType,
                  fileName: `voice-note-${Date.now()}.${ext}`,
                });
              };
              rec.onstop = finalize;
              rec.onerror = () => {
                stopStreams();
                resolve(null);
              };
              try {
                if (rec.state !== "inactive") {
                  rec.stop();
                } else {
                  finalize();
                }
              } catch {
                stopStreams();
                resolve(null);
              }
            }),
          cancel: async () => {
            stopped = true;
            try {
              if (rec.state !== "inactive") rec.stop();
            } catch {
              // Ignore
            }
            stopStreams();
          },
        },
      };
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        return { ok: false, error: "Microphone permission is required to send voice notes." };
      }
      return {
        ok: false,
        error:
          err instanceof Error && err.message
            ? `Could not start recording: ${err.message}`
            : "Could not start voice recording.",
      };
    }
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const expoAudio = require("expo-audio") as {
      requestRecordingPermissionsAsync: () => Promise<{ granted: boolean }>;
      setAudioModeAsync: (mode: {
        allowsRecording?: boolean;
        playsInSilentMode?: boolean;
        shouldRouteThroughEarpiece?: boolean;
      }) => Promise<void>;
      AudioModule: {
        AudioRecorder: new (opts: Record<string, unknown>) => ExpoAudioRecorderLike;
      };
    };
    const perm = await expoAudio.requestRecordingPermissionsAsync();
    if (!perm.granted) {
      return { ok: false, error: "Microphone permission is required to send voice notes." };
    }
    await expoAudio.setAudioModeAsync({
      allowsRecording: true,
      playsInSilentMode: true,
      shouldRouteThroughEarpiece: false,
    });
    const rec = new expoAudio.AudioModule.AudioRecorder(
      buildFlattenedExpoRecordingOptions(),
    );
    await rec.prepareToRecordAsync();
    rec.record();

    return {
      ok: true,
      session: {
        stop: async () => {
          const result = await rec.stop();
          try {
            await expoAudio.setAudioModeAsync({
              allowsRecording: false,
              playsInSilentMode: true,
              shouldRouteThroughEarpiece: false,
            });
          } catch {
            // Best-effort restore
          }
          const uri =
            (result && typeof result === "object" && "url" in result && result.url) ||
            rec.uri ||
            null;
          if (!uri) return null;
          const fileName = `voice-note-${Date.now()}.m4a`;
          return {
            nativeUri: uri,
            mimeType: "audio/mp4",
            fileName,
            durationMillis:
              result && typeof result === "object" && "durationMillis" in result
                ? result.durationMillis
                : undefined,
          };
        },
        cancel: async () => {
          try {
            await rec.stop();
          } catch {
            // Ignore
          }
          try {
            await expoAudio.setAudioModeAsync({
              allowsRecording: false,
              playsInSilentMode: true,
              shouldRouteThroughEarpiece: false,
            });
          } catch {
            // Ignore
          }
        },
      },
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message
          ? `Voice recording failed: ${err.message}`
          : "Voice notes require a native build with microphone access.",
    };
  }
}

export { extensionForAudioMime, stripCodecParam };
