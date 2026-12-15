import { create } from "zustand";
import {
  MobileApiError,
  OfflineActionQueue,
  ScholoNixMobileClient,
  isCleartextLocalhostUrl,
  isDriverSurfaceAuthorized,
  isNonDevRuntime,
  resolveDefaultMobileApiUrl,
  resolveHydratedMobileApiUrl,
  type EffectiveTenantEntitlements,
  type LiveBusMutationInput,
  type MobileAuthUser,
  type MobileLocale,
  type MobileSchoolSummary,
  type ThemePreference,
} from "@scholonix/mobile-shared";
import { DriverQueueStorage, deleteSecureValue, readSecureValue, writeSecureValue } from "../lib/storage";

export const DRIVER_BEARER_KEY = "scholonix_driver_bearer";
export const KEY_DRIVER_BASE_URL = "scholonix_driver_api_url";
export const KEY_DRIVER_ACTIVE_TRIP = "scholonix_driver_active_trip";
const KEY_DRIVER_THEME = "scholonix_driver_theme";
const KEY_DRIVER_LOCALE = "scholonix_driver_locale";
const KEY_DRIVER_ONBOARDING = "scholonix_driver_onboarding_seen";

export const DEFAULT_DRIVER_API_URL = resolveDefaultMobileApiUrl({
  envUrl: process.env.EXPO_PUBLIC_API_URL,
});

export const driverOfflineQueue = new OfflineActionQueue<LiveBusMutationInput>({
  storageKey: "scholonix_driver_offline_queue",
  storage: new DriverQueueStorage(),
  maxItems: 120,
});

interface DriverSessionState {
  hydrated: boolean;
  isLoading: boolean;
  isOnline: boolean;
  pendingSyncCount: number;
  baseUrl: string;
  token: string | null;
  user: MobileAuthUser | null;
  school: MobileSchoolSummary | null;
  entitlements: EffectiveTenantEntitlements | null;
  activeTripId: string | null;
  gpsTrackingActive: boolean;
  lastTelemetryText: string | null;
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
  setOnline: (online: boolean) => void;
  setActiveTripId: (tripId: string | null) => Promise<void>;
  setGpsTrackingActive: (active: boolean) => void;
  setLastTelemetryText: (text: string | null) => void;
  refreshPendingCount: () => Promise<void>;
  sendLiveMutation: (input: LiveBusMutationInput, queueIfOffline?: boolean) => Promise<{ queued: boolean; response?: Record<string, unknown> }>;
  flushOfflineQueue: () => Promise<{ processed: number; dropped: number; remaining: number }>;
  signIn: (params: {
    identifier: string;
    password?: string;
    verificationToken?: string;
    channel?: "EMAIL" | "SMS";
    schoolSlug?: string;
    baseUrl?: string;
  }) => Promise<void>;
  updateTemporaryPassword: (params: { currentPassword?: string; newPassword: string }) => Promise<void>;
  signOut: () => Promise<void>;
}

export const useDriverStore = create<DriverSessionState>((set, get) => ({
  hydrated: false,
  isLoading: false,
  isOnline: true,
  pendingSyncCount: 0,
  baseUrl: DEFAULT_DRIVER_API_URL,
  token: null,
  user: null,
  school: null,
  entitlements: null,
  activeTripId: null,
  gpsTrackingActive: false,
  lastTelemetryText: null,
  themePreference: "system",
  locale: "en",
  onboardingCompleted: false,
  error: null,

  getClient: () =>
    new ScholoNixMobileClient({
      baseUrl: get().baseUrl,
      getToken: async () => get().token,
      onUnauthorized: async () => {
        await deleteSecureValue(DRIVER_BEARER_KEY);
        await deleteSecureValue(KEY_DRIVER_ACTIVE_TRIP);
        set({
          token: null,
          user: null,
          school: null,
          entitlements: null,
          activeTripId: null,
          gpsTrackingActive: false,
        });
      },
    }),

  hydrate: async () => {
    try {
      const [storedToken, storedUrl, storedTripId, storedTheme, storedLocale, storedOnboarding, queueCount] =
        await Promise.all([
          readSecureValue(DRIVER_BEARER_KEY),
          readSecureValue(KEY_DRIVER_BASE_URL),
          readSecureValue(KEY_DRIVER_ACTIVE_TRIP),
          readSecureValue(KEY_DRIVER_THEME),
          readSecureValue(KEY_DRIVER_LOCALE),
          readSecureValue(KEY_DRIVER_ONBOARDING),
          driverOfflineQueue.size(),
        ]);

      const { url: nextUrl, clearedStale } = resolveHydratedMobileApiUrl(
        storedUrl,
        DEFAULT_DRIVER_API_URL,
      );
      if (clearedStale) {
        await deleteSecureValue(KEY_DRIVER_BASE_URL);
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
        activeTripId: storedTripId,
        pendingSyncCount: queueCount,
        token: storedToken,
      });

      if (storedToken) {
        try {
          const me = await get().getClient().me();
          if (!isDriverSurfaceAuthorized(me.user)) {
            await deleteSecureValue(DRIVER_BEARER_KEY);
            set({ token: null, user: null, school: null, entitlements: null });
          } else {
            set({
              user: me.user,
              school: me.school,
              entitlements: me.entitlements,
              error: null,
            });
          }
        } catch {
          await deleteSecureValue(DRIVER_BEARER_KEY);
          set({ token: null, user: null, school: null, entitlements: null });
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
        ? DEFAULT_DRIVER_API_URL
        : cleaned;
    await writeSecureValue(KEY_DRIVER_BASE_URL, clean);
    set({ baseUrl: clean });
  },

  setThemePreference: async (pref: ThemePreference) => {
    await writeSecureValue(KEY_DRIVER_THEME, pref);
    set({ themePreference: pref });
  },

  completeOnboarding: async () => {
    await writeSecureValue(KEY_DRIVER_ONBOARDING, "1");
    set({ onboardingCompleted: true });
  },

  resetOnboarding: async () => {
    await deleteSecureValue(KEY_DRIVER_ONBOARDING);
    set({ onboardingCompleted: false });
  },

  setLocale: async (locale: MobileLocale) => {
    await writeSecureValue(KEY_DRIVER_LOCALE, locale);
    set({ locale });
  },

  setOnline: (online: boolean) => set({ isOnline: online }),

  setActiveTripId: async (tripId: string | null) => {
    if (tripId) {
      await writeSecureValue(KEY_DRIVER_ACTIVE_TRIP, tripId);
    } else {
      await deleteSecureValue(KEY_DRIVER_ACTIVE_TRIP);
    }
    set({ activeTripId: tripId });
  },

  setGpsTrackingActive: (active: boolean) => set({ gpsTrackingActive: active }),
  setLastTelemetryText: (text: string | null) => set({ lastTelemetryText: text }),

  refreshPendingCount: async () => {
    const count = await driverOfflineQueue.size();
    set({ pendingSyncCount: count });
  },

  sendLiveMutation: async (input: LiveBusMutationInput, queueIfOffline = true) => {
    if (!get().isOnline && queueIfOffline) {
      await driverOfflineQueue.enqueue(input.action, input);
      await get().refreshPendingCount();
      return { queued: true };
    }

    try {
      const response = await get().getClient().mutateLiveBus(input);
      return { queued: false, response };
    } catch (err) {
      if (queueIfOffline && !(err instanceof MobileApiError)) {
        await driverOfflineQueue.enqueue(input.action, input);
        await get().refreshPendingCount();
        return { queued: true };
      }
      throw err;
    }
  },

  flushOfflineQueue: async () => {
    const client = get().getClient();
    const summary = await driverOfflineQueue.flush(async (item) => {
      if (!get().token) return { ok: false, error: "Not authenticated" };
      try {
        await client.mutateLiveBus(item.payload);
        return { ok: true };
      } catch (err) {
        if (err instanceof MobileApiError && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) {
          return { ok: false, drop: true, error: err.message };
        }
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Network error",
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
        appSurface: "driver",
      });
      await writeSecureValue(DRIVER_BEARER_KEY, res.token);
      set({
        token: res.token,
        user: res.user,
        school: res.school,
        entitlements: res.entitlements,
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
      // Always wipe local token
    }
    await deleteSecureValue(DRIVER_BEARER_KEY);
    await deleteSecureValue(KEY_DRIVER_ACTIVE_TRIP);
    await driverOfflineQueue.clear();
    set({
      token: null,
      user: null,
      school: null,
      entitlements: null,
      activeTripId: null,
      gpsTrackingActive: false,
      lastTelemetryText: null,
      pendingSyncCount: 0,
      error: null,
    });
  },
}));
