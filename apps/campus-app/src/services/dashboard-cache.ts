import { Platform } from "react-native";

interface CacheRow {
  payload: string;
  updated_at: number;
}

interface SqliteDbLike {
  execSync: (sql: string) => void;
  getFirstSync: <T>(sql: string, params?: unknown[]) => T | null;
  runSync: (sql: string, params?: unknown[]) => void;
}

let dbInstance: SqliteDbLike | null = null;

function getDb(): SqliteDbLike | null {
  if (Platform.OS === "web") return null;
  if (dbInstance) return dbInstance;
  try {
    // Lazy-require so web bundler never evaluates native ExpoSQLite module
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const SQLite = require("expo-sqlite") as {
      openDatabaseSync: (name: string) => SqliteDbLike;
    };
    const db = SQLite.openDatabaseSync("scholonix_campus_cache.db");
    db.execSync(
      "CREATE TABLE IF NOT EXISTS kv_cache (cache_key TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL, updated_at INTEGER NOT NULL);",
    );
    dbInstance = db;
    return db;
  } catch {
    return null;
  }
}

export function readCachedDashboard<T>(key: string): { data: T; updatedAt: number } | null {
  try {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const raw = window.localStorage.getItem(`snx_cache:${key}`);
      if (!raw) return null;
      return JSON.parse(raw) as { data: T; updatedAt: number };
    }
    const db = getDb();
    if (!db) return null;
    const row = db.getFirstSync<CacheRow>(
      "SELECT payload, updated_at FROM kv_cache WHERE cache_key = ? LIMIT 1;",
      [key],
    );
    if (!row?.payload) return null;
    return {
      data: JSON.parse(row.payload) as T,
      updatedAt: Number(row.updated_at) || Date.now(),
    };
  } catch {
    return null;
  }
}

export function writeCachedDashboard<T>(key: string, data: T): void {
  const now = Date.now();
  try {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.localStorage.setItem(`snx_cache:${key}`, JSON.stringify({ data, updatedAt: now }));
      return;
    }
    const db = getDb();
    if (!db) return;
    db.runSync(
      "INSERT OR REPLACE INTO kv_cache (cache_key, payload, updated_at) VALUES (?, ?, ?);",
      [key, JSON.stringify(data), now],
    );
  } catch {
    // Ignore cache write errors
  }
}

export function clearCachedDashboards(): void {
  try {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
        const k = window.localStorage.key(i);
        if (k?.startsWith("snx_cache:")) {
          window.localStorage.removeItem(k);
        }
      }
      return;
    }
    const db = getDb();
    if (!db) return;
    db.runSync("DELETE FROM kv_cache;");
  } catch {
    // Ignore cache clear errors
  }
}
