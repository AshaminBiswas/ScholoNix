import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import type { QueueStorageAdapter } from "@scholonix/mobile-shared";

const memoryFallback = new Map<string, string>();
const parsedJsonCache = new Map<string, unknown>();

function sanitizeCacheFileName(key: string): string {
  return `${key.replace(/[^a-zA-Z0-9._-]/g, "_")}.json`;
}

export function readCacheJsonSync<T>(key: string): T | null {
  if (parsedJsonCache.has(key)) {
    return parsedJsonCache.get(key) as T;
  }
  try {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const raw = window.localStorage.getItem(key);
      if (!raw) return null;
      memoryFallback.set(key, raw);
      const parsed = JSON.parse(raw) as T;
      parsedJsonCache.set(key, parsed);
      return parsed;
    }
    const file = new File(Paths.document, sanitizeCacheFileName(key));
    if (!file.exists) return null;
    const raw = file.textSync();
    if (!raw) return null;
    memoryFallback.set(key, raw);
    const parsed = JSON.parse(raw) as T;
    parsedJsonCache.set(key, parsed);
    return parsed;
  } catch {
    const raw = memoryFallback.get(key);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as T;
      parsedJsonCache.set(key, parsed);
      return parsed;
    } catch {
      return null;
    }
  }
}

export async function readCacheJson<T>(key: string): Promise<T | null> {
  return readCacheJsonSync<T>(key);
}

export async function writeCacheJson(key: string, value: unknown): Promise<void> {
  parsedJsonCache.set(key, value);
  try {
    const serialized = JSON.stringify(value);
    if (memoryFallback.get(key) === serialized) return;
    memoryFallback.set(key, serialized);
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.localStorage.setItem(key, serialized);
      return;
    }
    const file = new File(Paths.document, sanitizeCacheFileName(key));
    if (!file.exists) {
      file.create({ intermediates: true, overwrite: true });
    }
    file.writeSync(serialized);
  } catch {
    // Non-fatal performance cache
  }
}

export async function deleteCacheJson(key: string): Promise<void> {
  parsedJsonCache.delete(key);
  memoryFallback.delete(key);
  try {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.localStorage.removeItem(key);
      return;
    }
    const file = new File(Paths.document, sanitizeCacheFileName(key));
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Non-fatal cleanup
  }
}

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
