import { NativeModules, PermissionsAndroid, Platform } from "react-native";
import {
  BLUETOOTH_CONNECT_PERMISSION,
  getBridgePreferredSpeaker,
  installNativeCallBridgeCore,
  setBridgePreferredSpeaker,
  type InCallManagerNativeModule,
  type RtkPermissionsNativeModule,
  type ScholoNixCallAudioNativeModule,
} from "@scholonix/comms-contracts";

export {
  BLUETOOTH_CONNECT_PERMISSION,
  getBridgePreferredSpeaker,
  setBridgePreferredSpeaker,
  type InCallManagerNativeModule,
  type RtkPermissionsNativeModule,
  type ScholoNixCallAudioNativeModule,
};

export interface NativeCallBridgeOptions {
  nativeModules?: Record<string, unknown>;
  platformOs?: string;
  checkAndroidPermission?: (permission: string) => Promise<boolean>;
}

async function defaultCheckAndroidPermission(permission: string): Promise<boolean> {
  if (Platform.OS !== "android") return false;
  try {
    return await PermissionsAndroid.check(
      permission as Parameters<typeof PermissionsAndroid.check>[0],
    );
  } catch {
    return false;
  }
}

export function installNativeCallBridge(options?: NativeCallBridgeOptions): {
  permissionsPatched: boolean;
  audioPatched: boolean;
} {
  return installNativeCallBridgeCore({
    nativeModules:
      options?.nativeModules ??
      ((NativeModules as Record<string, unknown> | undefined) ?? {}),
    platformOs: options?.platformOs ?? Platform.OS,
    checkAndroidPermission:
      options?.checkAndroidPermission ?? defaultCheckAndroidPermission,
  });
}
