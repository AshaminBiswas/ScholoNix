import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import type { QueueStorageAdapter } from "@scholonix/mobile-shared";

const memoryFallback = new Map<string, string>();

function sanitizeCacheFileName(key: string): string {
  return `${key.replace(/[^a-zA-Z0-9._-]/g, "_")}.json`;
}

export function readCacheJsonSync<T>(key: string): T | null {
  try {
    if (Platform.OS === "web") {
      if (typeof window === "undefined") return null;
      const raw = window.localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    }
    const file = new File(Paths.cache, sanitizeCacheFileName(key));
    if (!file.exists) return null;
    const raw = file.textSync();
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    const raw = memoryFallback.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }
}

export async function readCacheJson<T>(key: string): Promise<T | null> {
  return readCacheJsonSync<T>(key);
}

export async function writeCacheJson(key: string, value: unknown): Promise<void> {
  const serialized = JSON.stringify(value);
  memoryFallback.set(key, serialized);
  try {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(key, serialized);
      }
      return;
    }
    const file = new File(Paths.cache, sanitizeCacheFileName(key));
    if (!file.exists) {
      file.create({ intermediates: true, overwrite: true });
    }
    file.writeSync(serialized);
  } catch {
    // Fallback to memory cache if disk cache is unavailable
  }
}

export async function deleteCacheJson(key: string): Promise<void> {
  memoryFallback.delete(key);
  try {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(key);
      }
      return;
    }
    const file = new File(Paths.cache, sanitizeCacheFileName(key));
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Best-effort cleanup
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

export class CampusQueueStorage implements QueueStorageAdapter {
  async getItem(key: string): Promise<string | null> {
    return readSecureValue(key);
  }

  async setItem(key: string, value: string): Promise<void> {
    await writeSecureValue(key, value);
  }
}
