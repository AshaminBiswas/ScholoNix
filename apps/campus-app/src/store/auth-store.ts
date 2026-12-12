import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { create } from "zustand";
import type { MobileLocale, MobileSessionPayload } from "@scholonix/mobile-shared";
import { mobileQueryClient } from "../services/query-client";
import {
  clearCachedDashboards,
  readCachedDashboard,
  writeCachedDashboard,
} from "../services/dashboard-cache";

export const SESSION_STORAGE_KEY = "scholonix_campus_session_v1";
export const SESSION_TOKEN_KEY = "scholonix_campus_token_v1";
export const SESSION_CACHE_KEY = "__session_v1__";

export type AuthorizedCampusRole = "STUDENT" | "PARENT" | "TEACHER";

function normalizeRole(role?: string | null): AuthorizedCampusRole {
  const upper = (role || "STUDENT").toUpperCase();
  if (upper === "PARENT" || upper === "GUARDIAN") return "PARENT";
  if (upper === "TEACHER" || upper === "SCHOOL_ADMIN" || upper === "PRINCIPAL") return "TEACHER";
  return "STUDENT";
}

export function readCachedSessionSync(): MobileSessionPayload | null {
  try {
    const cached = readCachedDashboard<MobileSessionPayload>(SESSION_CACHE_KEY)?.data;
    if (cached?.token && cached?.user?.id) {
      return cached;
    }
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as MobileSessionPayload;
        if (parsed?.token && parsed?.user?.id) return parsed;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function readStoredSession(): Promise<MobileSessionPayload | null> {
  const syncSession = readCachedSessionSync();
  if (syncSession) {
    if (Platform.OS !== "web") {
      // Ensure compact token is backed up in SecureStore
      void SecureStore.setItemAsync(SESSION_TOKEN_KEY, syncSession.token).catch(() => {});
    }
    return syncSession;
  }

  try {
    const raw =
      Platform.OS === "web"
        ? typeof window !== "undefined"
          ? window.localStorage.getItem(SESSION_STORAGE_KEY)
          : null
        : await SecureStore.getItemAsync(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MobileSessionPayload;
    if (!parsed?.token || !parsed?.user?.id) return null;
    writeCachedDashboard(SESSION_CACHE_KEY, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export async function persistSession(session: MobileSessionPayload | null): Promise<void> {
  try {
    if (session) {
      writeCachedDashboard(SESSION_CACHE_KEY, session);
    } else {
      clearCachedDashboards();
    }

    if (Platform.OS === "web") {
      if (typeof window !== "undefined") {
        if (session) {
          window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
        } else {
          window.localStorage.removeItem(SESSION_STORAGE_KEY);
        }
      }
      return;
    }
    if (session) {
      // Store only the compact token in SecureStore to avoid the 2048-byte native limit
      await SecureStore.setItemAsync(SESSION_TOKEN_KEY, session.token);
    } else {
      await SecureStore.deleteItemAsync(SESSION_TOKEN_KEY).catch(() => {});
      await SecureStore.deleteItemAsync(SESSION_STORAGE_KEY).catch(() => {});
    }
  } catch {
    // Ignore storage write failures
  }
}

interface CampusAuthState {
  session: MobileSessionPayload | null;
  activeRole: AuthorizedCampusRole;
  authorizedRoles: AuthorizedCampusRole[];
  selectedChildId: string | undefined;
  locale: MobileLocale;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setSession: (session: MobileSessionPayload) => Promise<void>;
  setActiveRole: (role: AuthorizedCampusRole) => void;
  setSelectedChildId: (childId: string | undefined) => void;
  setLocale: (locale: MobileLocale) => void;
  markPasswordUpdated: () => Promise<void>;
  clearSession: () => Promise<void>;
}

export const useCampusAuthStore = create<CampusAuthState>((set, get) => ({
  session: null,
  activeRole: "STUDENT",
  authorizedRoles: [],
  selectedChildId: undefined,
  locale: "en",
  hydrated: false,

  hydrate: async () => {
    const stored = await readStoredSession();
    if (stored) {
      const roles = (stored.user.authorizedRoles ?? [normalizeRole(stored.user.role)])
        .map(normalizeRole)
        .filter((v, i, a) => a.indexOf(v) === i);
      const activeRole = stored.user.activeRole
        ? normalizeRole(stored.user.activeRole)
        : roles[0] ?? normalizeRole(stored.user.role);
      set({
        session: stored,
        authorizedRoles: roles,
        activeRole,
        hydrated: true,
      });
    } else {
      set({ hydrated: true });
    }
  },

  setSession: async (session) => {
    const prevUserId = get().session?.user.id;
    const roles = (session.user.authorizedRoles ?? [normalizeRole(session.user.role)])
      .map(normalizeRole)
      .filter((v, i, a) => a.indexOf(v) === i);
    const activeRole = session.user.activeRole
      ? normalizeRole(session.user.activeRole)
      : roles[0] ?? normalizeRole(session.user.role);
    if (prevUserId && prevUserId !== session.user.id) {
      mobileQueryClient.clear();
    }
    set({
      session,
      authorizedRoles: roles,
      activeRole,
      selectedChildId: undefined,
    });
    void persistSession(session);
  },

  setActiveRole: (role) => {
    const { authorizedRoles, session } = get();
    if (authorizedRoles.length > 0 && !authorizedRoles.includes(role)) {
      return;
    }
    mobileQueryClient.clear();
    if (session) {
      const updated: MobileSessionPayload = {
        ...session,
        user: { ...session.user, activeRole: role },
      };
      void persistSession(updated);
      set({ activeRole: role, session: updated, selectedChildId: undefined });
    } else {
      set({ activeRole: role, selectedChildId: undefined });
    }
  },

  setSelectedChildId: (childId) => {
    const prev = get().selectedChildId;
    if (prev !== childId) {
      mobileQueryClient.invalidateQueries({ queryKey: ["parent"] });
      mobileQueryClient.invalidateQueries({ queryKey: ["transport"] });
    }
    set({ selectedChildId: childId });
  },

  setLocale: (locale) => set({ locale }),

  markPasswordUpdated: async () => {
    const { session } = get();
    if (!session) return;
    const updated: MobileSessionPayload = {
      ...session,
      user: {
        ...session.user,
        mustChangePassword: false,
        passwordStatus: "UPDATED",
      },
    };
    await persistSession(updated);
    set({ session: updated });
  },

  clearSession: async () => {
    await persistSession(null);
    mobileQueryClient.clear();
    set({
      session: null,
      authorizedRoles: [],
      activeRole: "STUDENT",
      selectedChildId: undefined,
    });
  },
}));
