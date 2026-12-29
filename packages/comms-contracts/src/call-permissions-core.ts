export const CALL_MEDIA_PERMISSION_STORAGE_KEY = "scholonix_call_media_perm_v1";
export const ANDROID_RECORD_AUDIO_PERMISSION = "android.permission.RECORD_AUDIO";
export const ANDROID_CAMERA_PERMISSION = "android.permission.CAMERA";
export const ANDROID_BLUETOOTH_CONNECT_PERMISSION = "android.permission.BLUETOOTH_CONNECT";

export interface CallMediaPermissionStatus {
  granted: boolean;
  micGranted: boolean;
  cameraGranted: boolean;
  blocked: boolean;
}

export interface PersistedCallPermissionState {
  micGranted?: boolean;
  cameraGranted?: boolean;
  bluetoothPrompted?: boolean;
  consentAccepted?: boolean;
  updatedAt?: number;
}

export interface CallPermissionStorageLike {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
}

export interface AndroidPermissionAdapter {
  sdkVersion: number;
  check: (permission: string) => Promise<boolean>;
  requestMultiple: (permissions: string[]) => Promise<Record<string, string>>;
}

export interface CheckCallPermissionsInput {
  platformOs: string;
  callType: "AUDIO" | "VIDEO";
  storage: CallPermissionStorageLike | null;
  android?: AndroidPermissionAdapter;
  webQueryPermission?: (name: "microphone" | "camera") => Promise<"granted" | "denied" | "prompt">;
  hasWebPermissionsApi?: boolean;
  iosCheck?: (needsCamera: boolean) => Promise<CallMediaPermissionStatus>;
}

export interface RequestCallPermissionsInput {
  platformOs: string;
  callType: "AUDIO" | "VIDEO";
  storage: CallPermissionStorageLike | null;
  android?: AndroidPermissionAdapter;
  webRequestMedia?: (needsCamera: boolean) => Promise<{ granted: boolean; blocked: boolean }>;
  iosRequest?: (needsCamera: boolean) => Promise<CallMediaPermissionStatus>;
}

let memoryCache: PersistedCallPermissionState | null = null;
let hydrated = false;

export function resetCallMediaPermissionCache(): void {
  memoryCache = null;
  hydrated = false;
}

async function readState(
  storage: CallPermissionStorageLike | null,
): Promise<PersistedCallPermissionState> {
  if (hydrated && memoryCache) return memoryCache;
  let parsed: PersistedCallPermissionState = {};
  if (storage) {
    try {
      const raw = await storage.getItem(CALL_MEDIA_PERMISSION_STORAGE_KEY);
      if (raw) parsed = JSON.parse(raw) as PersistedCallPermissionState;
    } catch {
      parsed = {};
    }
  }
  memoryCache = { ...(memoryCache ?? {}), ...parsed };
  hydrated = true;
  return memoryCache;
}

async function writeState(
  storage: CallPermissionStorageLike | null,
  patch: PersistedCallPermissionState,
): Promise<void> {
  const prev = await readState(storage);
  const next: PersistedCallPermissionState = { ...prev, ...patch, updatedAt: Date.now() };
  memoryCache = next;
  hydrated = true;
  if (storage) {
    try {
      await storage.setItem(CALL_MEDIA_PERMISSION_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Keep memory cache when storage is unavailable
    }
  }
}

/**
 * Pure permission checker with persistent grant caching:
 * - On Android/iOS: ALWAYS checks real OS status so revoked permissions are accurately caught,
 *   while persisting confirmed grants so future calls skip consent modals.
 * - On Web/WebView: queries `permissions.query` when available and falls back to persisted grants
 *   when the WebView omits `permissions.query`.
 */
export async function checkCallMediaPermissionsCore(
  input: CheckCallPermissionsInput,
): Promise<CallMediaPermissionStatus> {
  const needsCamera = input.callType === "VIDEO";
  const cached = await readState(input.storage);

  if (input.platformOs === "android" && input.android) {
    try {
      const micGranted = await input.android.check(ANDROID_RECORD_AUDIO_PERMISSION);
      const cameraGranted = needsCamera
        ? await input.android.check(ANDROID_CAMERA_PERMISSION)
        : true;
      const granted = micGranted && cameraGranted;
      if (
        micGranted !== cached.micGranted ||
        (needsCamera && cameraGranted !== cached.cameraGranted)
      ) {
        await writeState(input.storage, {
          micGranted,
          ...(needsCamera ? { cameraGranted } : {}),
          consentAccepted: granted ? true : cached.consentAccepted,
        });
      }
      return { granted, micGranted, cameraGranted, blocked: false };
    } catch {
      return { granted: false, micGranted: false, cameraGranted: !needsCamera, blocked: false };
    }
  }

  if (input.platformOs === "web") {
    if (!input.hasWebPermissionsApi || !input.webQueryPermission) {
      const micGranted = Boolean(cached.micGranted);
      const cameraGranted = needsCamera ? Boolean(cached.cameraGranted) : true;
      return { granted: micGranted && cameraGranted, micGranted, cameraGranted, blocked: false };
    }
    try {
      const micState = await input.webQueryPermission("microphone");
      const camState = needsCamera ? await input.webQueryPermission("camera") : "granted";
      const micGranted = micState === "granted";
      const cameraGranted = camState === "granted";
      const blocked = micState === "denied" || (needsCamera && camState === "denied");
      if (micGranted || (needsCamera && cameraGranted)) {
        await writeState(input.storage, {
          micGranted: micGranted || cached.micGranted,
          ...(needsCamera ? { cameraGranted: cameraGranted || cached.cameraGranted } : {}),
          consentAccepted: true,
        });
      }
      return { granted: micGranted && cameraGranted, micGranted, cameraGranted, blocked };
    } catch {
      const micGranted = Boolean(cached.micGranted);
      const cameraGranted = needsCamera ? Boolean(cached.cameraGranted) : true;
      return { granted: micGranted && cameraGranted, micGranted, cameraGranted, blocked: false };
    }
  }

  if (input.iosCheck) {
    try {
      const res = await input.iosCheck(needsCamera);
      await writeState(input.storage, {
        micGranted: res.micGranted,
        ...(needsCamera ? { cameraGranted: res.cameraGranted } : {}),
        consentAccepted: res.granted ? true : cached.consentAccepted,
      });
      return res;
    } catch {
      return { granted: false, micGranted: false, cameraGranted: !needsCamera, blocked: false };
    }
  }

  return { granted: false, micGranted: false, cameraGranted: !needsCamera, blocked: false };
}

/**
 * Pure permission requester that persists confirmed grants and requests Android 12+
 * `BLUETOOTH_CONNECT` at most ONCE (never blocking calls if denied) so RealtimeKit's
 * native `PermissionHandler` never stalls or re-prompts on every call.
 */
export async function requestCallMediaPermissionsCore(
  input: RequestCallPermissionsInput,
): Promise<CallMediaPermissionStatus> {
  const needsCamera = input.callType === "VIDEO";
  const cached = await readState(input.storage);

  if (input.platformOs === "android" && input.android) {
    try {
      const reqs: string[] = [ANDROID_RECORD_AUDIO_PERMISSION];
      if (needsCamera) reqs.push(ANDROID_CAMERA_PERMISSION);

      let requestingBt = false;
      if (input.android.sdkVersion >= 31 && !cached.bluetoothPrompted) {
        const alreadyBt = await input.android
          .check(ANDROID_BLUETOOTH_CONNECT_PERMISSION)
          .catch(() => false);
        if (!alreadyBt) {
          reqs.push(ANDROID_BLUETOOTH_CONNECT_PERMISSION);
          requestingBt = true;
        } else {
          await writeState(input.storage, { bluetoothPrompted: true });
        }
      }

      const results = await input.android.requestMultiple(reqs);
      const micRes = results[ANDROID_RECORD_AUDIO_PERMISSION];
      const camRes = needsCamera ? results[ANDROID_CAMERA_PERMISSION] : "granted";
      const micGranted = micRes === "granted";
      const cameraGranted = camRes === "granted";
      const blocked =
        micRes === "never_ask_again" || (needsCamera && camRes === "never_ask_again");

      await writeState(input.storage, {
        micGranted,
        ...(needsCamera ? { cameraGranted } : {}),
        ...(requestingBt ? { bluetoothPrompted: true } : {}),
        consentAccepted: micGranted && cameraGranted,
      });
      return { granted: micGranted && cameraGranted, micGranted, cameraGranted, blocked };
    } catch {
      return { granted: false, micGranted: false, cameraGranted: !needsCamera, blocked: false };
    }
  }

  if (input.platformOs === "web") {
    if (!input.webRequestMedia) {
      return { granted: false, micGranted: false, cameraGranted: !needsCamera, blocked: true };
    }
    const res = await input.webRequestMedia(needsCamera);
    await writeState(input.storage, {
      micGranted: res.granted,
      ...(needsCamera ? { cameraGranted: res.granted } : {}),
      ...(res.granted ? { consentAccepted: true } : {}),
    });
    return {
      granted: res.granted,
      micGranted: res.granted,
      cameraGranted: needsCamera ? res.granted : true,
      blocked: res.blocked,
    };
  }

  if (input.iosRequest) {
    try {
      const res = await input.iosRequest(needsCamera);
      await writeState(input.storage, {
        micGranted: res.micGranted,
        ...(needsCamera ? { cameraGranted: res.cameraGranted } : {}),
        consentAccepted: res.granted,
      });
      return res;
    } catch {
      return { granted: false, micGranted: false, cameraGranted: !needsCamera, blocked: false };
    }
  }

  return { granted: false, micGranted: false, cameraGranted: !needsCamera, blocked: false };
}
