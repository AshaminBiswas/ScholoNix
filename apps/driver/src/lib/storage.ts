import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import type { QueueStorageAdapter } from "@scholonix/mobile-shared";

const memoryFallback = new Map<string, string>();

export function readSyncWebSecureValue(key: string): string | null {
  if (Platform.OS !== "web" || typeof window === "undefined") {
    return null;
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

export async function readSecureValue(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    try {
      return typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
    } catch {
      return memoryFallback.get(key) ?? null;
    }
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

export async function writeSecureValue(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(key, value);
        return;
      }
    } catch {
      // Fallback below
    }
    memoryFallback.set(key, value);
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    memoryFallback.set(key, value);
  }
}

export async function deleteSecureValue(key: string): Promise<void> {
  if (Platform.OS === "web") {
    try {
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(key);
        return;
      }
    } catch {
      // Fallback below
    }
    memoryFallback.delete(key);
    return;
  }
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    memoryFallback.delete(key);
  }
}

export class DriverQueueStorage implements QueueStorageAdapter {
  async getItem(key: string): Promise<string | null> {
    return readSecureValue(key);
  }

  async setItem(key: string, value: string): Promise<void> {
    await writeSecureValue(key, value);
  }
}
