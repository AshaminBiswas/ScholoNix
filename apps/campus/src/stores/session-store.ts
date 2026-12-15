import { create } from "zustand";
import {
  MobileApiError,
  OfflineActionQueue,
  ScholoNixMobileClient,
  isCleartextLocalhostUrl,
  isNonDevRuntime,
  resolveActiveCampusRole,
  resolveDefaultMobileApiUrl,
  resolveHydratedMobileApiUrl,
  type AuthorizedCampusRole,
  type EffectiveTenantEntitlements,
  type MobileAuthUser,
  type MobileLocale,
  type MobileSchoolSummary,
  type ThemePreference,
} from "@scholonix/mobile-shared";
import { CampusQueueStorage, deleteSecureValue, readSecureValue, writeSecureValue } from "../lib/storage";

const CAMPUS_BEARER_KEY = "scholonix_campus_bearer";
const KEY_BASE_URL = "scholonix_campus_api_url";
const KEY_THEME = "scholonix_campus_theme";
const KEY_LOCALE = "scholonix_campus_locale";
const KEY_ONBOARDING = "scholonix_campus_onboarding_seen";

const DEFAULT_API_URL = resolveDefaultMobileApiUrl({
  envUrl: process.env.EXPO_PUBLIC_API_URL,
});

export const campusOfflineQueue = new OfflineActionQueue<{
  portal: "teacher" | "parent" | "student";
  body: Record<string, unknown>;
}>({
  storageKey: "scholonix_campus_offline_queue",
  storage: new CampusQueueStorage(),
  maxItems: 40,
});

interface CampusSessionState {
  hydrated: boolean;
  isLoading: boolean;
  isOnline: boolean;
  pendingSyncCount: number;
  baseUrl: string;
  token: string | null;
  user: MobileAuthUser | null;
  school: MobileSchoolSummary | null;
  entitlements: EffectiveTenantEntitlements | null;
  selectedChildId: string | null;
  themePreference: ThemePreference;
  locale: MobileLocale;
  onboardingCompleted: boolean;
  error: string | null;

  getClient: () => ScholoNixMobileClient;
  hydrate: () => Promise<void>;
  setBaseUrl: (url: string) => Promise<void>;
  setThemePreference: (pref: ThemePreference) => Promise<void>;
  setLocale: (locale: MobileLocale) => Promise<void>;
  completeOnboarding: () => Promise<void>;
  resetOnboarding: () => Promise<void>;
  setSelectedChildId: (studentId: string | null) => void;
  setOnline: (online: boolean) => void;
  refreshPendingCount: () => Promise<void>;
  flushOfflineQueue: () => Promise<{ processed: number; dropped: number; remaining: number }>;
  signIn: (params: {
    identifier: string;
    password?: string;
    verificationToken?: string;
    channel?: "EMAIL" | "SMS";
    schoolSlug?: string;
    baseUrl?: string;
  }) => Promise<void>;
  switchPortalRole: (role: AuthorizedCampusRole) => Promise<void>;
  updateTemporaryPassword: (params: { currentPassword?: string; newPassword: string }) => Promise<void>;
  signOut: () => Promise<void>;
  activeCampusRole: () => AuthorizedCampusRole | null;
}

export const useCampusSessionStore = create<CampusSessionState>((set, get) => ({
  hydrated: false,
  isLoading: false,
  isOnline: true,
  pendingSyncCount: 0,
  baseUrl: DEFAULT_API_URL,
  token: null,
  user: null,
  school: null,
  entitlements: null,
  selectedChildId: null,
  themePreference: "system",
  locale: "en",
  onboardingCompleted: false,
  error: null,

  getClient: () =>
    new ScholoNixMobileClient({
      baseUrl: get().baseUrl,
      getToken: async () => get().token,
      onUnauthorized: async () => {
        await deleteSecureValue(CAMPUS_BEARER_KEY);
        set({
          token: null,
          user: null,
          school: null,
          entitlements: null,
          selectedChildId: null,
        });
      },
    }),

  hydrate: async () => {
    try {
      const [storedToken, storedUrl, storedTheme, storedLocale, storedOnboarding, queueCount] = await Promise.all([
        readSecureValue(CAMPUS_BEARER_KEY),
        readSecureValue(KEY_BASE_URL),
        readSecureValue(KEY_THEME),
        readSecureValue(KEY_LOCALE),
        readSecureValue(KEY_ONBOARDING),
        campusOfflineQueue.size(),
      ]);

      const { url: nextUrl, clearedStale } = resolveHydratedMobileApiUrl(
        storedUrl,
        DEFAULT_API_URL,
      );
      if (clearedStale) {
        await deleteSecureValue(KEY_BASE_URL);
      }
      const nextTheme: ThemePreference =
        storedTheme === "light" || storedTheme === "dark" || storedTheme === "system"
          ? storedTheme
          : "system";
      const nextLocale: MobileLocale =
        storedLocale === "hi" || storedLocale === "ar" ? storedLocale : "en";

      set({
        baseUrl: nextUrl,
        themePreference: nextTheme,
        locale: nextLocale,
        onboardingCompleted: storedOnboarding === "1",
        pendingSyncCount: queueCount,
        token: storedToken,
      });

      if (storedToken) {
        try {
          const me = await get().getClient().me();
          set({
            user: me.user,
            school: me.school,
            entitlements: me.entitlements,
            error: null,
          });
        } catch {
          await deleteSecureValue(CAMPUS_BEARER_KEY);
          set({
            token: null,
            user: null,
            school: null,
            entitlements: null,
          });
        }
      }
    } finally {
      set({ hydrated: true });
    }
  },

  setBaseUrl: async (url: string) => {
    const cleaned = url.trim().replace(/\/+$/, "");
    const clean =
      !cleaned || (isNonDevRuntime() && isCleartextLocalhostUrl(cleaned))
        ? DEFAULT_API_URL
        : cleaned;
    await writeSecureValue(KEY_BASE_URL, clean);
    set({ baseUrl: clean });
  },

  setThemePreference: async (pref: ThemePreference) => {
    await writeSecureValue(KEY_THEME, pref);
    set({ themePreference: pref });
  },

  completeOnboarding: async () => {
    await writeSecureValue(KEY_ONBOARDING, "1");
    set({ onboardingCompleted: true });
  },

  resetOnboarding: async () => {
    await deleteSecureValue(KEY_ONBOARDING);
    set({ onboardingCompleted: false });
  },

  setLocale: async (locale: MobileLocale) => {
    await writeSecureValue(KEY_LOCALE, locale);
    set({ locale });
  },

  setSelectedChildId: (studentId: string | null) => {
    set({ selectedChildId: studentId });
  },

  setOnline: (online: boolean) => {
    set({ isOnline: online });
  },

  refreshPendingCount: async () => {
    const count = await campusOfflineQueue.size();
    set({ pendingSyncCount: count });
  },

  flushOfflineQueue: async () => {
    const client = get().getClient();
    const summary = await campusOfflineQueue.flush(async (item) => {
      if (!get().token) {
        return { ok: false, error: "Not authenticated" };
      }
      try {
        await client.postPortalAction(item.payload.portal, item.payload.body);
        return { ok: true };
      } catch (err) {
        if (err instanceof MobileApiError && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) {
          return { ok: false, drop: true, error: err.message };
        }
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Network failure",
        };
      }
    });
    set({ pendingSyncCount: summary.remaining });
    return summary;
  },

  signIn: async ({ identifier, password, verificationToken, channel, schoolSlug, baseUrl }) => {
    set({ isLoading: true, error: null });
    try {
      if (baseUrl) {
        await get().setBaseUrl(baseUrl);
      }
      const res = await get().getClient().login({
        identifier: identifier.trim(),
        password,
        verificationToken,
        channel,
        schoolSlug: schoolSlug?.trim() || undefined,
        appSurface: "campus",
      });
      await writeSecureValue(CAMPUS_BEARER_KEY, res.token);
      set({
        token: res.token,
        user: res.user,
        school: res.school,
        entitlements: res.entitlements,
        selectedChildId: null,
        error: null,
      });
    } catch (err) {
      const msg =
        err instanceof MobileApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Sign in failed";
      set({ error: msg });
      throw err;
    } finally {
      set({ isLoading: false });
    }
  },

  switchPortalRole: async (role: AuthorizedCampusRole) => {
    set({ isLoading: true, error: null });
    try {
      const res = await get().getClient().switchRole(role);
      const current = get().user;
      if (current) {
        set({
          user: {
            ...current,
            activeRole: res.activeRole,
            authorizedRoles: res.authorizedRoles,
          },
          selectedChildId: null,
        });
      }
    } finally {
      set({ isLoading: false });
    }
  },

  updateTemporaryPassword: async ({ currentPassword, newPassword }) => {
    const res = await get().getClient().changePassword({
      currentPassword,
      newPassword,
    });
    const current = get().user;
    if (current) {
      set({
        user: {
          ...current,
          mustChangePassword: res.mustChangePassword,
          passwordStatus: res.passwordStatus,
        },
      });
    }
  },

  signOut: async () => {
    try {
      if (get().token) {
        await get().getClient().logout();
      }
    } catch {
      // Clear local session regardless of network reachability
    }
    await deleteSecureValue(CAMPUS_BEARER_KEY);
    await campusOfflineQueue.clear();
    set({
      token: null,
      user: null,
      school: null,
      entitlements: null,
      selectedChildId: null,
      pendingSyncCount: 0,
      error: null,
    });
  },

  activeCampusRole: () => resolveActiveCampusRole(get().user),
}));
