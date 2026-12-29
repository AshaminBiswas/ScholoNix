export const BLUETOOTH_CONNECT_PERMISSION = "android.permission.BLUETOOTH_CONNECT";
const BRIDGE_TAG = "__scholonixRtkBridgeInstalled";

export interface RtkPermissionsNativeModule {
  available?: string[];
  request?: (permission: string) => Promise<string>;
  check?: (permission: string) => Promise<string>;
  requestMultiplePermissions?: (
    permissions: string[],
    showRationales?: boolean,
  ) => Promise<Record<string, string>>;
  checkMultiplePermissions?: (permissions: string[]) => Promise<Record<string, string>>;
  [key: string]: unknown;
}

export interface ScholoNixCallAudioNativeModule {
  start?: (preferSpeaker: boolean) => void;
  setSpeakerOn?: (speakerOn: boolean) => void;
  stop?: () => void;
  [key: string]: unknown;
}

export interface InCallManagerNativeModule {
  start?: (opts?: Record<string, unknown>) => void;
  stop?: (opts?: Record<string, unknown>) => void;
  setVoiceCallMode?: () => void;
  setSpeakerphoneOn?: (flag: boolean) => void;
  setForceSpeakerphoneOn?: (flag: number | boolean | null) => void;
  [key: string]: unknown;
}

export interface NativeCallBridgeCoreOptions {
  nativeModules: Record<string, unknown>;
  platformOs: string;
  checkAndroidPermission: (permission: string) => Promise<boolean>;
}

let bridgePreferredSpeaker = true;

export function setBridgePreferredSpeaker(speakerOn: boolean): void {
  bridgePreferredSpeaker = speakerOn;
}

export function getBridgePreferredSpeaker(): boolean {
  return bridgePreferredSpeaker;
}

function setModuleMethod(
  target: Record<string, unknown>,
  key: string,
  fn: unknown,
): void {
  try {
    Object.defineProperty(target, key, {
      value: fn,
      configurable: true,
      writable: true,
      enumerable: true,
    });
  } catch {
    try {
      Reflect.set(target, key, fn);
    } catch {
      // Native module proxy may be frozen on older Hermes builds; fail safely.
    }
  }
}

async function normalizePromptedStatuses(
  statusMap: Record<string, string>,
  requestedPermissions: string[],
  checkAndroidPermission: (permission: string) => Promise<boolean>,
): Promise<Record<string, string>> {
  const normalized: Record<string, string> = { ...statusMap };
  for (const perm of requestedPermissions) {
    if (perm === BLUETOOTH_CONNECT_PERMISSION) {
      normalized[perm] = "granted";
      continue;
    }
    if (normalized[perm] === "prompted" || normalized[perm] === undefined) {
      try {
        const granted = await checkAndroidPermission(perm);
        if (granted) {
          normalized[perm] = "granted";
        }
      } catch {
        // Leave original status untouched if Android check rejects.
      }
    }
  }
  return normalized;
}

/**
 * Pure implementation for React Native Android runtime bridges of `@cloudflare/realtimekit-react-native`:
 * 1. Short-circuits `android.permission.BLUETOOTH_CONNECT` in `RTKRNPermissions` so SDK
 *    `PermissionHandler.setupPermissions()` never hangs polling 20,000ms for unrequested BT permission.
 * 2. Routes `NativeModules.InCallManager` lifecycle calls to `ScholoNixCallAudio` when linked.
 */
export function installNativeCallBridgeCore(options: NativeCallBridgeCoreOptions): {
  permissionsPatched: boolean;
  audioPatched: boolean;
} {
  if (options.platformOs !== "android") {
    return { permissionsPatched: false, audioPatched: false };
  }

  const modules = options.nativeModules;
  const checkAndroidPermission = options.checkAndroidPermission;

  let permissionsPatched = false;
  let audioPatched = false;

  const rtkPerms = modules.RTKRNPermissions as RtkPermissionsNativeModule | undefined;
  if (rtkPerms && typeof rtkPerms === "object") {
    if (rtkPerms[BRIDGE_TAG]) {
      permissionsPatched = true;
    } else {
      const origRequestMultiple =
        typeof rtkPerms.requestMultiplePermissions === "function"
          ? rtkPerms.requestMultiplePermissions.bind(rtkPerms)
          : null;
      const origCheckMultiple =
        typeof rtkPerms.checkMultiplePermissions === "function"
          ? rtkPerms.checkMultiplePermissions.bind(rtkPerms)
          : null;
      const origRequest =
        typeof rtkPerms.request === "function" ? rtkPerms.request.bind(rtkPerms) : null;
      const origCheck =
        typeof rtkPerms.check === "function" ? rtkPerms.check.bind(rtkPerms) : null;

      if (origRequestMultiple) {
        setModuleMethod(
          rtkPerms,
          "requestMultiplePermissions",
          async (permissions: string[], showRationales?: boolean) => {
            const list = Array.isArray(permissions) ? permissions : [];
            const filtered = list.filter((perm) => perm !== BLUETOOTH_CONNECT_PERMISSION);
            const rawResult =
              filtered.length > 0 ? await origRequestMultiple(filtered, showRationales) : {};
            return normalizePromptedStatuses(rawResult ?? {}, list, checkAndroidPermission);
          },
        );
      }

      if (origCheckMultiple) {
        setModuleMethod(rtkPerms, "checkMultiplePermissions", async (permissions: string[]) => {
          const list = Array.isArray(permissions) ? permissions : [];
          const filtered = list.filter((perm) => perm !== BLUETOOTH_CONNECT_PERMISSION);
          const rawResult = filtered.length > 0 ? await origCheckMultiple(filtered) : {};
          return normalizePromptedStatuses(rawResult ?? {}, list, checkAndroidPermission);
        });
      }

      if (origRequest) {
        setModuleMethod(rtkPerms, "request", async (permission: string) => {
          if (permission === BLUETOOTH_CONNECT_PERMISSION) return "granted";
          const status = await origRequest(permission);
          if (status === "prompted") {
            const granted = await checkAndroidPermission(permission);
            if (granted) return "granted";
          }
          return status;
        });
      }

      if (origCheck) {
        setModuleMethod(rtkPerms, "check", async (permission: string) => {
          if (permission === BLUETOOTH_CONNECT_PERMISSION) return "granted";
          const status = await origCheck(permission);
          if (status === "prompted") {
            const granted = await checkAndroidPermission(permission);
            if (granted) return "granted";
          }
          return status;
        });
      }

      setModuleMethod(rtkPerms, BRIDGE_TAG, true);
      permissionsPatched = true;
    }
  }

  const snxAudio = modules.ScholoNixCallAudio as ScholoNixCallAudioNativeModule | undefined;
  const inCallMgr = modules.InCallManager as InCallManagerNativeModule | undefined;
  if (
    snxAudio &&
    typeof snxAudio.start === "function" &&
    inCallMgr &&
    typeof inCallMgr === "object"
  ) {
    if (inCallMgr[BRIDGE_TAG]) {
      audioPatched = true;
    } else {
      setModuleMethod(inCallMgr, "start", () => {
        try {
          snxAudio.start?.(bridgePreferredSpeaker);
        } catch {
          // Non-fatal fallback
        }
      });

      setModuleMethod(inCallMgr, "setVoiceCallMode", () => {
        // ScholoNixCallAudio maintains MODE_IN_COMMUNICATION + desired speaker preference.
      });

      setModuleMethod(inCallMgr, "setSpeakerphoneOn", (flag: boolean) => {
        const speakerOn = Boolean(flag);
        bridgePreferredSpeaker = speakerOn;
        try {
          snxAudio.setSpeakerOn?.(speakerOn);
        } catch {
          // Ignore routing failures
        }
      });

      setModuleMethod(inCallMgr, "setForceSpeakerphoneOn", (flag: number | boolean | null) => {
        if (flag === 0 || flag === null || flag === undefined) {
          return;
        }
        const speakerOn = typeof flag === "boolean" ? flag : Number(flag) > 0;
        bridgePreferredSpeaker = speakerOn;
        try {
          snxAudio.setSpeakerOn?.(speakerOn);
        } catch {
          // Ignore routing failures
        }
      });

      setModuleMethod(inCallMgr, "stop", () => {
        bridgePreferredSpeaker = true;
        try {
          snxAudio.stop?.();
        } catch {
          // Ignore cleanup errors
        }
      });

      setModuleMethod(inCallMgr, BRIDGE_TAG, true);
      audioPatched = true;
    }
  }

  return { permissionsPatched, audioPatched };
}
