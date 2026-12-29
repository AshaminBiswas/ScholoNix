const PLAY_GUARD_TAG = "__scholonixPlayGuardInstalled";
const GUM_GUARD_TAG = "__scholonixGumGuardInstalled";

export interface GuardedAudioTrackLike {
  id?: string;
  kind?: string;
  addEventListener?: (type: string, listener: () => void) => void;
}

export interface GuardedMediaStreamLike {
  getAudioTracks?: () => GuardedAudioTrackLike[];
}

export interface GuardedMediaElementLike {
  id?: string;
  isConnected?: boolean;
  muted?: boolean;
  volume?: number;
  srcObject?: unknown;
}

const localMicTrackIds = new Set<string>();

export function registerLocalMicTrack(track: GuardedAudioTrackLike | null | undefined): void {
  if (!track || typeof track.id !== "string" || !track.id) return;
  if (track.kind && track.kind !== "audio") return;
  localMicTrackIds.add(track.id);
}

export function registerLocalMicStream(stream: GuardedMediaStreamLike | null | undefined): void {
  recordLocalTracksFromStream(stream);
}

export function clearRegisteredLocalMicTracks(): void {
  localMicTrackIds.clear();
}

export function isLocalMicTrack(track: GuardedAudioTrackLike | null | undefined): boolean {
  return Boolean(track && typeof track.id === "string" && localMicTrackIds.has(track.id));
}

function getStreamAudioTracks(srcObject: unknown): GuardedAudioTrackLike[] {
  if (!srcObject || typeof srcObject !== "object") return [];
  const fn = Reflect.get(srcObject, "getAudioTracks");
  if (typeof fn !== "function") return [];
  const result = fn.call(srcObject) as unknown;
  return Array.isArray(result) ? (result as GuardedAudioTrackLike[]) : [];
}

function hasManagedSpeakerWithActiveAudio(docObj: unknown): boolean {
  if (!docObj || typeof docObj !== "object") return false;
  const getById = Reflect.get(docObj, "getElementById");
  if (typeof getById !== "function") return false;
  for (const id of ["scholonix-web-call-speaker", "scholonix-call-speaker"]) {
    const el = getById.call(docObj, id) as unknown;
    if (!el || typeof el !== "object") continue;
    const isConnected = Boolean(Reflect.get(el, "isConnected"));
    if (!isConnected) continue;
    const paused = Boolean(Reflect.get(el, "paused"));
    const muted = Boolean(Reflect.get(el, "muted"));
    const volRaw = Reflect.get(el, "volume");
    const volume = typeof volRaw === "number" ? volRaw : 1;
    if (paused || muted || volume <= 0) continue;
    const srcObject = Reflect.get(el, "srcObject");
    const tracks = getStreamAudioTracks(srcObject);
    if (tracks.some((t) => !Reflect.get(t, "readyState") || Reflect.get(t, "readyState") === "live")) {
      return true;
    }
  }
  return false;
}

function recordLocalTracksFromStream(stream: unknown): void {
  for (const track of getStreamAudioTracks(stream)) {
    registerLocalMicTrack(track);
  }
}

/**
 * Installs browser-side runtime safeguards for `@cloudflare/realtimekit` without mutating
 * files inside `node_modules`:
 *
 * 1. Tracks every local microphone `MediaStreamTrack.id` returned by `getUserMedia`.
 * 2. When `@cloudflare/realtimekit`'s silent-mic checker (`checkIfAudioTrackIsSilent`) or any
 *    unmanaged `<audio>` element attempts to `.play()` a `MediaStream` containing a local mic
 *    track without muting, forces `muted = true` and `volume = 0` so WebAudio analysis continues
 *    without routing the caller's own voice to their speakers.
 * 3. Silences detached unmanaged SDK `<audio>` elements (`!id && !isConnected`) when ScholoNix's
 *    managed call speaker element is already streaming peer tracks, eliminating double audio and
 *    ensuring Speaker Mute controls work reliably.
 */
export function installWebAudioSelfPlaybackGuard(targetGlobal?: unknown): {
  gumPatched: boolean;
  playPatched: boolean;
} {
  const g: unknown =
    targetGlobal ?? (typeof globalThis !== "undefined" ? globalThis : undefined);
  if (!g || typeof g !== "object") {
    return { gumPatched: false, playPatched: false };
  }

  let gumPatched = false;
  let playPatched = false;

  const nav = Reflect.get(g, "navigator");
  const mediaDevices =
    nav && typeof nav === "object" ? Reflect.get(nav, "mediaDevices") : undefined;
  if (mediaDevices && typeof mediaDevices === "object") {
    if (Reflect.get(mediaDevices, GUM_GUARD_TAG)) {
      gumPatched = true;
    } else {
      const origGum = Reflect.get(mediaDevices, "getUserMedia");
      if (typeof origGum === "function") {
        try {
          Object.defineProperty(mediaDevices, "getUserMedia", {
            configurable: true,
            writable: true,
            value: async function guardedGetUserMedia(
              this: unknown,
              constraints?: unknown,
            ): Promise<unknown> {
              const stream = await (origGum as (c?: unknown) => Promise<unknown>).call(
                this ?? mediaDevices,
                constraints,
              );
              recordLocalTracksFromStream(stream);
              return stream;
            },
          });
          Object.defineProperty(mediaDevices, GUM_GUARD_TAG, {
            configurable: true,
            writable: true,
            value: true,
          });
          gumPatched = true;
        } catch {
          // Read-only navigator.mediaDevices in restricted environments
        }
      }
    }
  }

  const htmlMediaCtor = Reflect.get(g, "HTMLMediaElement");
  const htmlMediaProto =
    htmlMediaCtor && (typeof htmlMediaCtor === "function" || typeof htmlMediaCtor === "object")
      ? Reflect.get(htmlMediaCtor, "prototype")
      : undefined;
  if (htmlMediaProto && typeof htmlMediaProto === "object") {
    if (Reflect.get(htmlMediaProto, PLAY_GUARD_TAG)) {
      playPatched = true;
    } else {
      const origPlay = Reflect.get(htmlMediaProto, "play");
      if (typeof origPlay === "function") {
        const docObj = Reflect.get(g, "document");
        try {
          Object.defineProperty(htmlMediaProto, "play", {
            configurable: true,
            writable: true,
            value: function guardedMediaPlay(this: GuardedMediaElementLike): unknown {
              const tracks = getStreamAudioTracks(this?.srcObject);
              if (tracks.length > 0) {
                const containsLocalMic = tracks.some((t) => isLocalMicTrack(t));
                const isDetachedSdkAudio =
                  !this.id &&
                  !this.isConnected &&
                  hasManagedSpeakerWithActiveAudio(docObj);
                if (containsLocalMic || isDetachedSdkAudio) {
                  try {
                    this.muted = true;
                    this.volume = 0;
                  } catch {
                    // Ignore immutable DOM property errors
                  }
                }
              }
              return (origPlay as () => unknown).call(this);
            },
          });
          Object.defineProperty(htmlMediaProto, PLAY_GUARD_TAG, {
            configurable: true,
            writable: true,
            value: true,
          });
          playPatched = true;
        } catch {
          // Non-configurable prototype in sandboxed contexts
        }
      }
    }
  }

  return { gumPatched, playPatched };
}
