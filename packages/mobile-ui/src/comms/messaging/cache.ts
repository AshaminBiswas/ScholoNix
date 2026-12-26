import { Platform } from "react-native";
import {
  resolveChatKeyboardLanguage,
  type ChatKeyboardLangCode,
  type CommsConversationDTO,
} from "@scholonix/comms-contracts";
import {
  DEFAULT_CHAT_THEME_ID,
  resolveChatThemeId,
  type ChatThemeId,
} from "./config/chatThemeRegistry";
import type { UiMessage } from "./types";

/** Messages within the last 48 hours stay warm in local cache for instant open. */
export const CHAT_CACHE_WINDOW_MS = 48 * 60 * 60 * 1000;
const MAX_CACHED_MESSAGES_PER_ROOM = 150;
const MAX_CACHED_ROOMS = 25;

export interface CachedRoomPayload {
  messages: UiMessage[];
  cachedAt: number;
  hasMoreOlder?: boolean;
  oldestCursor?: string | null;
}

interface NativeFileLike {
  exists: boolean;
  textSync: () => string;
  create: (opts?: { intermediates?: boolean; overwrite?: boolean }) => void;
  writeSync: (content: string) => void;
  delete: () => void;
}

interface NativeFsModule {
  File: new (dir: unknown, name: string) => NativeFileLike;
  Paths: { cache: unknown };
}

let resolvedFs: NativeFsModule | null | undefined;
function getNativeFs(): NativeFsModule | null {
  if (Platform.OS === "web") return null;
  if (resolvedFs !== undefined) return resolvedFs;
  try {
    // Optional dependency: present in Campus app, safely falls back to memory elsewhere.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("expo-file-system") as Partial<NativeFsModule>;
    if (mod?.File && mod?.Paths?.cache) {
      resolvedFs = mod as NativeFsModule;
      return resolvedFs;
    }
  } catch {
    // Ignore when native module is unavailable
  }
  resolvedFs = null;
  return null;
}

function sanitizeKey(raw: string): string {
  return `snx_chat_${raw.replace(/[^a-zA-Z0-9._-]/g, "_")}`.slice(0, 140);
}

function readPersisted<T>(storageKey: string): T | null {
  try {
    if (Platform.OS === "web") {
      if (typeof window === "undefined") return null;
      const raw = window.localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as T) : null;
    }
    const fs = getNativeFs();
    if (!fs) return null;
    const file = new fs.File(fs.Paths.cache, `${storageKey}.json`);
    if (!file.exists) return null;
    const raw = file.textSync();
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

const pendingWrites = new Map<string, ReturnType<typeof setTimeout>>();

function scheduleWrite(storageKey: string, value: unknown): void {
  const prev = pendingWrites.get(storageKey);
  if (prev) clearTimeout(prev);
  const timer = setTimeout(() => {
    pendingWrites.delete(storageKey);
    try {
      const serialized = JSON.stringify(value);
      if (Platform.OS === "web") {
        if (typeof window !== "undefined") {
          window.localStorage.setItem(storageKey, serialized);
        }
        return;
      }
      const fs = getNativeFs();
      if (!fs) return;
      const file = new fs.File(fs.Paths.cache, `${storageKey}.json`);
      if (!file.exists) {
        file.create({ intermediates: true, overwrite: true });
      }
      file.writeSync(serialized);
    } catch {
      // Ignore quota / disk errors — memory cache stays authoritative
    }
  }, 180);
  pendingWrites.set(storageKey, timer);
}

function removePersisted(storageKey: string): void {
  const prev = pendingWrites.get(storageKey);
  if (prev) {
    clearTimeout(prev);
    pendingWrites.delete(storageKey);
  }
  try {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(storageKey);
      }
      return;
    }
    const fs = getNativeFs();
    if (!fs) return;
    const file = new fs.File(fs.Paths.cache, `${storageKey}.json`);
    if (file.exists) file.delete();
  } catch {
    // Best-effort cleanup
  }
}

export interface UserChatThemePreferences {
  defaultTheme: ChatThemeId;
  roomThemes: Record<string, ChatThemeId>;
  updatedAt: string;
}

const inboxMemory = new Map<string, CommsConversationDTO[]>();
const roomMemory = new Map<string, CachedRoomPayload>();
const themePrefsMemory = new Map<string, UserChatThemePreferences>();
const langPrefsMemory = new Map<string, ChatKeyboardLangCode>();

export function filterMessagesWithin48h(messages: UiMessage[], nowMs = Date.now()): UiMessage[] {
  const cutoff = nowMs - CHAT_CACHE_WINDOW_MS;
  const recent = messages.filter((m) => {
    const ts = Date.parse(m.createdAt);
    return Number.isFinite(ts) && ts >= cutoff;
  });
  return recent.slice(Math.max(0, recent.length - MAX_CACHED_MESSAGES_PER_ROOM));
}

function getInboxStorageKey(scopeKey: string): string {
  return sanitizeKey(`inbox_${scopeKey}`);
}

function getRoomStorageKey(scopeKey: string, roomId: string): string {
  return sanitizeKey(`room_${scopeKey}_${roomId}`);
}

function getThemesStorageKey(scopeKey: string): string {
  return sanitizeKey(`themes_${scopeKey}`);
}

function getLangStorageKey(scopeKey: string): string {
  return sanitizeKey(`lang_${scopeKey}`);
}

export function getSavedChatLanguage(scopeKey: string): ChatKeyboardLangCode {
  const mem = langPrefsMemory.get(scopeKey);
  if (mem) return mem;
  const persisted = readPersisted<{ lang: string }>(getLangStorageKey(scopeKey));
  const resolved = resolveChatKeyboardLanguage(persisted?.lang).code;
  langPrefsMemory.set(scopeKey, resolved);
  return resolved;
}

export function setSavedChatLanguage(scopeKey: string, lang: ChatKeyboardLangCode): void {
  const resolved = resolveChatKeyboardLanguage(lang).code;
  langPrefsMemory.set(scopeKey, resolved);
  scheduleWrite(getLangStorageKey(scopeKey), { lang: resolved });
}

export function deleteCachedRoom(scopeKey: string, roomId: string): void {
  const mapKey = `${scopeKey}:${roomId}`;
  roomMemory.delete(mapKey);
  removePersisted(getRoomStorageKey(scopeKey, roomId));
}

export function getCachedInbox(scopeKey: string): CommsConversationDTO[] {
  const mem = inboxMemory.get(scopeKey);
  if (mem) return mem;
  const persisted = readPersisted<{ conversations: CommsConversationDTO[]; savedAt: number }>(
    getInboxStorageKey(scopeKey),
  );
  if (persisted?.conversations && Array.isArray(persisted.conversations)) {
    inboxMemory.set(scopeKey, persisted.conversations);
    return persisted.conversations;
  }
  return [];
}

export function setCachedInbox(scopeKey: string, conversations: CommsConversationDTO[]): void {
  inboxMemory.set(scopeKey, conversations);
  scheduleWrite(getInboxStorageKey(scopeKey), {
    conversations: conversations.slice(0, 80),
    savedAt: Date.now(),
  });
}

export function getCachedRoom(scopeKey: string, roomId: string): CachedRoomPayload | null {
  const mapKey = `${scopeKey}:${roomId}`;
  let payload = roomMemory.get(mapKey) ?? null;
  if (!payload) {
    payload = readPersisted<CachedRoomPayload>(getRoomStorageKey(scopeKey, roomId));
    if (payload && Array.isArray(payload.messages)) {
      const pruned = filterMessagesWithin48h(payload.messages);
      const hadOlderTrimmed = pruned.length < payload.messages.length;
      payload = {
        messages: pruned,
        cachedAt: payload.cachedAt || Date.now(),
        hasMoreOlder: hadOlderTrimmed ? true : payload.hasMoreOlder,
        oldestCursor: pruned[0]?.createdAt ?? payload.oldestCursor ?? null,
      };
      roomMemory.set(mapKey, payload);
    } else {
      return null;
    }
  }
  return payload;
}

export function setCachedRoom(
  scopeKey: string,
  roomId: string,
  allMessages: UiMessage[],
  meta?: { hasMoreOlder?: boolean; oldestCursor?: string | null },
): void {
  const mapKey = `${scopeKey}:${roomId}`;
  const existing = roomMemory.get(mapKey);
  const recentOnly = filterMessagesWithin48h(allMessages);
  const trimmedOlder = recentOnly.length < allMessages.length;

  const confirmedOnly = recentOnly.filter((m) => !m._localState);
  const hasMoreOlder = trimmedOlder
    ? true
    : meta?.hasMoreOlder !== undefined
      ? meta.hasMoreOlder
      : existing?.hasMoreOlder;

  const payload: CachedRoomPayload = {
    messages: recentOnly,
    cachedAt: Date.now(),
    hasMoreOlder,
    oldestCursor:
      meta?.oldestCursor !== undefined
        ? meta.oldestCursor
        : recentOnly[0]?.createdAt ?? existing?.oldestCursor ?? null,
  };
  roomMemory.set(mapKey, payload);

  // Evict least-recently-updated rooms if memory grows large
  if (roomMemory.size > MAX_CACHED_ROOMS) {
    const oldestKey = roomMemory.keys().next().value;
    if (oldestKey) roomMemory.delete(oldestKey);
  }

  scheduleWrite(getRoomStorageKey(scopeKey, roomId), {
    messages: confirmedOnly,
    cachedAt: payload.cachedAt,
    hasMoreOlder,
    oldestCursor: confirmedOnly[0]?.createdAt ?? payload.oldestCursor ?? null,
  });
}

export function upgradeCachedRoomReceipts(
  scopeKey: string,
  roomId: string,
  messageIds: string[],
  status: "SENT" | "DELIVERED" | "READ",
): UiMessage[] | null {
  const cached = getCachedRoom(scopeKey, roomId);
  if (!cached || messageIds.length === 0) return null;
  const rank = (s: string) => (s === "READ" ? 3 : s === "DELIVERED" ? 2 : 1);
  const nextRank = rank(status);
  let changed = false;
  const next = cached.messages.map((m) => {
    if (!messageIds.includes(m.id) || nextRank <= rank(m.receiptStatus)) return m;
    changed = true;
    return { ...m, receiptStatus: status };
  });
  if (changed) {
    setCachedRoom(scopeKey, roomId, next);
  }
  return changed ? next : cached.messages;
}

function readThemePrefs(scopeKey: string): UserChatThemePreferences {
  const cached = themePrefsMemory.get(scopeKey);
  if (cached) return cached;

  const raw = readPersisted<
    Partial<UserChatThemePreferences> | Record<string, string>
  >(getThemesStorageKey(scopeKey));

  let prefs: UserChatThemePreferences;
  if (raw && typeof raw === "object" && "roomThemes" in raw && raw.roomThemes) {
    const normalizedRooms: Record<string, ChatThemeId> = {};
    for (const [k, v] of Object.entries(raw.roomThemes)) {
      if (typeof v === "string") normalizedRooms[k] = resolveChatThemeId(v);
    }
    prefs = {
      defaultTheme: resolveChatThemeId(
        typeof raw.defaultTheme === "string" ? raw.defaultTheme : DEFAULT_CHAT_THEME_ID,
      ),
      roomThemes: normalizedRooms,
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date().toISOString(),
    };
  } else if (raw && typeof raw === "object") {
    // Seamless migration from earlier plain roomId -> themeId map
    const normalizedRooms: Record<string, ChatThemeId> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === "string") normalizedRooms[k] = resolveChatThemeId(v);
    }
    prefs = {
      defaultTheme: DEFAULT_CHAT_THEME_ID,
      roomThemes: normalizedRooms,
      updatedAt: new Date().toISOString(),
    };
  } else {
    prefs = {
      defaultTheme: DEFAULT_CHAT_THEME_ID,
      roomThemes: {},
      updatedAt: new Date().toISOString(),
    };
  }

  themePrefsMemory.set(scopeKey, prefs);
  return prefs;
}

export function getUserDefaultChatThemeId(scopeKey: string): ChatThemeId {
  return readThemePrefs(scopeKey).defaultTheme;
}

export function setUserDefaultChatThemeId(
  scopeKey: string,
  themeId: ChatThemeId,
): void {
  const current = readThemePrefs(scopeKey);
  const next: UserChatThemePreferences = {
    ...current,
    defaultTheme: resolveChatThemeId(themeId),
    updatedAt: new Date().toISOString(),
  };
  themePrefsMemory.set(scopeKey, next);
  scheduleWrite(getThemesStorageKey(scopeKey), next);
}

export function getRoomThemeId(scopeKey: string, roomId: string): ChatThemeId {
  const prefs = readThemePrefs(scopeKey);
  const perRoom = prefs.roomThemes[roomId];
  return resolveChatThemeId(perRoom ?? prefs.defaultTheme ?? DEFAULT_CHAT_THEME_ID);
}

export function setRoomThemeId(
  scopeKey: string,
  roomId: string,
  themeId: ChatThemeId,
): void {
  const current = readThemePrefs(scopeKey);
  const resolved = resolveChatThemeId(themeId);
  const next: UserChatThemePreferences = {
    ...current,
    roomThemes: { ...current.roomThemes, [roomId]: resolved },
    updatedAt: new Date().toISOString(),
  };
  themePrefsMemory.set(scopeKey, next);
  scheduleWrite(getThemesStorageKey(scopeKey), next);
}

/**
 * Clears all in-memory and persisted chat caches on sign-out to prevent cross-account leakage.
 */
export function clearCommsLocalCache(): void {
  const keysToDelete: string[] = [];
  for (const scopeKey of inboxMemory.keys()) {
    keysToDelete.push(getInboxStorageKey(scopeKey));
    keysToDelete.push(getThemesStorageKey(scopeKey));
    keysToDelete.push(getLangStorageKey(scopeKey));
  }
  for (const scopeKey of langPrefsMemory.keys()) {
    keysToDelete.push(getLangStorageKey(scopeKey));
  }
  for (const mapKey of roomMemory.keys()) {
    const idx = mapKey.lastIndexOf(":");
    if (idx > 0) {
      keysToDelete.push(getRoomStorageKey(mapKey.slice(0, idx), mapKey.slice(idx + 1)));
    }
  }
  for (const timer of pendingWrites.values()) clearTimeout(timer);
  pendingWrites.clear();
  inboxMemory.clear();
  roomMemory.clear();
  themePrefsMemory.clear();
  langPrefsMemory.clear();

  for (const k of keysToDelete) removePersisted(k);

  if (Platform.OS === "web" && typeof window !== "undefined") {
    try {
      const prefix = "snx_chat_";
      const toRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith(prefix)) toRemove.push(key);
      }
      for (const k of toRemove) window.localStorage.removeItem(k);
    } catch {
      // Ignore
    }
  }
}
