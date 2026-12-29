import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ANDROID_BLUETOOTH_CONNECT_PERMISSION,
  ANDROID_CAMERA_PERMISSION,
  ANDROID_RECORD_AUDIO_PERMISSION,
  checkCallMediaPermissionsCore,
  requestCallMediaPermissionsCore,
  resetCallMediaPermissionCache,
  type CallPermissionStorageLike,
} from "@scholonix/comms-contracts";

function createMemoryStorage(): CallPermissionStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: async (key) => map.get(key) ?? null,
    setItem: async (key, val) => {
      map.set(key, val);
    },
  };
}

describe("Call Media Permissions Caching & Android 12+ Bluetooth Handling", () => {
  beforeEach(() => {
    resetCallMediaPermissionCache();
  });

  it("requests RECORD_AUDIO + BLUETOOTH_CONNECT once on Android 12+ and never re-prompts BT even if denied", async () => {
    const storage = createMemoryStorage();
    const check = vi.fn<(p: string) => Promise<boolean>>().mockResolvedValue(false);
    const requestMultiple = vi
      .fn<(ps: string[]) => Promise<Record<string, string>>>()
      .mockResolvedValueOnce({
        [ANDROID_RECORD_AUDIO_PERMISSION]: "granted",
        [ANDROID_BLUETOOTH_CONNECT_PERMISSION]: "denied",
      });

    const first = await requestCallMediaPermissionsCore({
      platformOs: "android",
      callType: "AUDIO",
      storage,
      android: { sdkVersion: 34, check, requestMultiple },
    });
    expect(first.granted).toBe(true);
    expect(requestMultiple).toHaveBeenCalledWith([
      ANDROID_RECORD_AUDIO_PERMISSION,
      ANDROID_BLUETOOTH_CONNECT_PERMISSION,
    ]);

    // Simulate app restart (clear memory cache only; persistent store survives)
    resetCallMediaPermissionCache();
    check.mockImplementation(async (p) => p === ANDROID_RECORD_AUDIO_PERMISSION);
    const checkAfterRestart = await checkCallMediaPermissionsCore({
      platformOs: "android",
      callType: "AUDIO",
      storage,
      android: { sdkVersion: 34, check, requestMultiple },
    });
    expect(checkAfterRestart.granted).toBe(true);

    // Later video call requests CAMERA, must NOT re-prompt BLUETOOTH_CONNECT
    requestMultiple.mockResolvedValueOnce({
      [ANDROID_RECORD_AUDIO_PERMISSION]: "granted",
      [ANDROID_CAMERA_PERMISSION]: "granted",
    });
    const videoReq = await requestCallMediaPermissionsCore({
      platformOs: "android",
      callType: "VIDEO",
      storage,
      android: { sdkVersion: 34, check, requestMultiple },
    });
    expect(videoReq.granted).toBe(true);
    expect(requestMultiple).toHaveBeenLastCalledWith([
      ANDROID_RECORD_AUDIO_PERMISSION,
      ANDROID_CAMERA_PERMISSION,
    ]);
  });

  it("detects revoked OS microphone permission accurately instead of returning stale cached grant", async () => {
    const storage = createMemoryStorage();
    const check = vi.fn<(p: string) => Promise<boolean>>().mockResolvedValue(true);
    const requestMultiple = vi.fn<(ps: string[]) => Promise<Record<string, string>>>();

    const granted = await checkCallMediaPermissionsCore({
      platformOs: "android",
      callType: "AUDIO",
      storage,
      android: { sdkVersion: 34, check, requestMultiple },
    });
    expect(granted.granted).toBe(true);

    check.mockResolvedValue(false);
    const revoked = await checkCallMediaPermissionsCore({
      platformOs: "android",
      callType: "AUDIO",
      storage,
      android: { sdkVersion: 34, check, requestMultiple },
    });
    expect(revoked.granted).toBe(false);
    expect(revoked.micGranted).toBe(false);
  });

  it("caches web grants so WebViews without permissions.query never re-prompt", async () => {
    const storage = createMemoryStorage();
    const req = await requestCallMediaPermissionsCore({
      platformOs: "web",
      callType: "AUDIO",
      storage,
      webRequestMedia: async () => ({ granted: true, blocked: false }),
    });
    expect(req.granted).toBe(true);

    resetCallMediaPermissionCache();
    const check = await checkCallMediaPermissionsCore({
      platformOs: "web",
      callType: "AUDIO",
      storage,
      hasWebPermissionsApi: false,
    });
    expect(check.granted).toBe(true);
  });
});
