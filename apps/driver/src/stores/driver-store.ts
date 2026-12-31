import { Platform } from "react-native";
import { create } from "zustand";
import {
  MobileApiError,
  OfflineActionQueue,
  ScholoNixMobileClient,
  isCleartextLocalhostUrl,
  isDriverSurfaceAuthorized,
  isNonDevRuntime,
  resolveActiveStaffAppMode,
  resolveDefaultMobileApiUrl,
  resolveHydratedMobileApiUrl,
  type EffectiveTenantEntitlements,
  type LiveBusMutationInput,
  type MobileAuthUser,
  type MobileLocale,
  type MobileSchoolSummary,
  type StaffAppMode,
  type ThemePreference,
} from "@scholonix/mobile-shared";
import { clearCommsLocalCache } from "@scholonix/mobile-ui";
import {
  DriverQueueStorage,
  deleteCacheJson,
  deleteSecureValue,
  readCacheJson,
  readCacheJsonSync,
  readSecureValue,
  readSyncWebSecureValue,
  writeCacheJson,
  writeSecureValue,
} from "../lib/storage";

export const DRIVER_BEARER_KEY = "scholonix_driver_bearer";
const KEY_DRIVER_SNAPSHOT = "scholonix_driver_session_snapshot";
export const KEY_DRIVER_BASE_URL = "scholonix_driver_api_url";

interface CachedDriverSnapshot {
  user: MobileAuthUser;
  school: MobileSchoolSummary | null;
  entitlements: EffectiveTenantEntitlements | null;
}

let cachedDriverClient: { baseUrl: string; client: ScholoNixMobileClient } | null = null;
let driverConfirmLogoutPromise: Promise<void> | null = null;

function isDriverAuthRevocation(err: unknown): boolean {
  if (!(err instanceof MobileApiError)) return false;
  if (err.status === 401) return true;
  return (
    err.status === 403 &&
    (err.code === "ACCOUNT_SUSPENDED" ||
      err.code === "TENANT_MISMATCH" ||
      err.code === "PORTAL_ACCESS_DENIED")
  );
}

async function persistDriverSnapshot(snapshot: CachedDriverSnapshot): Promise<void> {
  // Store full snapshot in Paths.document JSON file (no 2KB SecureStore limit!)
  await writeCacheJson(KEY_DRIVER_SNAPSHOT, snapshot);
}
export const KEY_DRIVER_ACTIVE_TRIP = "scholonix_driver_active_trip";
const KEY_DRIVER_THEME = "scholonix_driver_theme";
const KEY_DRIVER_LOCALE = "scholonix_driver_locale";
const KEY_DRIVER_ONBOARDING = "scholonix_driver_onboarding_seen";
const KEY_DRIVER_STAFF_MODE = "scholonix_driver_staff_mode";

export const DEFAULT_DRIVER_API_URL = resolveDefaultMobileApiUrl({
  envUrl: process.env.EXPO_PUBLIC_API_URL,
});

export interface TeacherOfflinePayload {
  kind: "teacher";
  action: string;
  body: Record<string, unknown>;
}

export type DriverOfflineQueuePayload = LiveBusMutationInput | TeacherOfflinePayload;

function isTeacherOfflinePayload(
  payload: DriverOfflineQueuePayload,
): payload is TeacherOfflinePayload {
  return "kind" in payload && payload.kind === "teacher";
}

export const driverOfflineQueue = new OfflineActionQueue<DriverOfflineQueuePayload>({
  storageKey: "scholonix_driver_offline_queue",
  storage: new DriverQueueStorage(),
  maxItems: 120,
});

interface DriverSessionState {
  hydrated: boolean;
  sessionValidating: boolean;
  isLoading: boolean;
  isOnline: boolean;
  pendingSyncCount: number;
  baseUrl: string;
  token: string | null;
  user: MobileAuthUser | null;
  school: MobileSchoolSummary | null;
  entitlements: EffectiveTenantEntitlements | null;
  preferredStaffMode: StaffAppMode | null;
  activeTripId: string | null;
  activeVehicleId: string | null;
  gpsTrackingActive: boolean;
  lastTelemetryText: string | null;
  themePreference: ThemePreference;
  locale: MobileLocale;
  onboardingCompleted: boolean;
  needsPermissionPrompt: boolean;
  contactVerificationDismissed: boolean;
  error: string | null;

  getClient: () => ScholoNixMobileClient;
  activeStaffMode: () => StaffAppMode;
  setPreferredStaffMode: (mode: StaffAppMode) => Promise<void>;
  hydrate: () => Promise<void>;
  setBaseUrl: (url: string) => Promise<void>;
  setThemePreference: (pref: ThemePreference) => Promise<void>;
  setLocale: (locale: MobileLocale) => Promise<void>;
  completeOnboarding: () => Promise<void>;
  resetOnboarding: () => Promise<void>;
  dismissPermissionPrompt: () => void;
  dismissContactVerification: () => void;
  updateVerifiedContacts: (patch: {
    email?: string | null;
    phone?: string | null;
    emailVerified?: boolean;
    phoneVerified?: boolean;
  }) => Promise<void>;
  setOnline: (online: boolean) => void;
  setActiveTripId: (tripId: string | null, vehicleId?: string | null) => Promise<void>;
  setGpsTrackingActive: (active: boolean) => void;
  setLastTelemetryText: (text: string | null) => void;
  refreshPendingCount: () => Promise<void>;
  sendLiveMutation: (input: LiveBusMutationInput, queueIfOffline?: boolean) => Promise<{ queued: boolean; response?: Record<string, unknown> }>;
  sendTeacherAction: (body: Record<string, unknown>, queueIfOffline?: boolean) => Promise<{ queued: boolean; response?: Record<string, unknown> }>;
  flushOfflineQueue: () => Promise<{ processed: number; dropped: number; remaining: number }>;
  signIn: (params: {
    identifier: string;
    password?: string;
    verificationToken?: string;
    channel?: "EMAIL" | "SMS";
    schoolSlug?: string;
    baseUrl?: string;
    acceptedTerms?: boolean;
    termsVersion?: string;
  }) => Promise<void>;
  updateTemporaryPassword: (params: { currentPassword?: string; newPassword: string }) => Promise<void>;
  signOut: () => Promise<void>;
}

function buildInitialDriverState() {
  const defaults = {
    hydrated: false,
    baseUrl: DEFAULT_DRIVER_API_URL,
    token: null as string | null,
    user: null as MobileAuthUser | null,
    school: null as MobileSchoolSummary | null,
    entitlements: null as EffectiveTenantEntitlements | null,
    preferredStaffMode: null as StaffAppMode | null,
    activeTripId: null as string | null,
    themePreference: "system" as ThemePreference,
    locale: "en" as MobileLocale,
    onboardingCompleted: false,
  };

  if (Platform.OS !== "web" || typeof window === "undefined") {
    return defaults;
  }

  const storedToken = readSyncWebSecureValue(DRIVER_BEARER_KEY);
  const storedSnapshotRaw = readSyncWebSecureValue(KEY_DRIVER_SNAPSHOT);
  const storedUrl = readSyncWebSecureValue(KEY_DRIVER_BASE_URL);
  const storedTripId = readSyncWebSecureValue(KEY_DRIVER_ACTIVE_TRIP);
  const storedTheme = readSyncWebSecureValue(KEY_DRIVER_THEME);
  const storedLocale = readSyncWebSecureValue(KEY_DRIVER_LOCALE);
  const storedOnboarding = readSyncWebSecureValue(KEY_DRIVER_ONBOARDING);
  const storedStaffMode = readSyncWebSecureValue(KEY_DRIVER_STAFF_MODE);

  let cachedSnapshot: CachedDriverSnapshot | null = null;
  if (storedToken && storedSnapshotRaw) {
    try {
      cachedSnapshot = JSON.parse(storedSnapshotRaw) as CachedDriverSnapshot;
    } catch {
      cachedSnapshot = null;
    }
  }

  const { url: nextUrl } = resolveHydratedMobileApiUrl(storedUrl, DEFAULT_DRIVER_API_URL);
  const nextTheme: ThemePreference =
    storedTheme === "light" || storedTheme === "dark" || storedTheme === "system"
      ? storedTheme
      : "system";
  const nextLocale: MobileLocale =
    storedLocale === "hi" || storedLocale === "bn" || storedLocale === "ar"
      ? storedLocale
      : "en";
  const nextStaffMode: StaffAppMode | null =
    storedStaffMode === "TEACHER" || storedStaffMode === "DRIVER"
      ? storedStaffMode
      : null;

  return {
    hydrated: true,
    sessionValidating: Boolean(storedToken && !cachedSnapshot?.user),
    baseUrl: nextUrl,
    token: storedToken,
    user: cachedSnapshot?.user ?? null,
    school: cachedSnapshot?.school ?? null,
    entitlements: cachedSnapshot?.entitlements ?? null,
    preferredStaffMode: nextStaffMode,
    activeTripId: storedTripId,
    themePreference: nextTheme,
    locale: nextLocale,
    onboardingCompleted: storedOnboarding === "1",
  };
}

const initialDriverState = buildInitialDriverState();

export const useDriverStore = create<DriverSessionState>((set, get) => ({
  hydrated: initialDriverState.hydrated,
  sessionValidating:
    Platform.OS === "web" ? Boolean(initialDriverState.token && !initialDriverState.user) : false,
  isLoading: false,
  isOnline: true,
  pendingSyncCount: 0,
  baseUrl: initialDriverState.baseUrl,
  token: initialDriverState.token,
  user: initialDriverState.user,
  school: initialDriverState.school,
  entitlements: initialDriverState.entitlements,
  preferredStaffMode: initialDriverState.preferredStaffMode,
  activeTripId: initialDriverState.activeTripId,
  activeVehicleId: null,
  gpsTrackingActive: false,
  lastTelemetryText: null,
  themePreference: initialDriverState.themePreference,
  locale: initialDriverState.locale,
  onboardingCompleted: initialDriverState.onboardingCompleted,
  needsPermissionPrompt: false,
  contactVerificationDismissed: false,
  error: null,

  getClient: () => {
    const baseUrl = get().baseUrl;
    if (cachedDriverClient && cachedDriverClient.baseUrl === baseUrl) {
      return cachedDriverClient.client;
    }
    const client = new ScholoNixMobileClient({
      baseUrl,
      getToken: async () => get().token,
      onOnlineConfirmed: () => {
        if (!get().isOnline) {
          set({ isOnline: true });
        }
      },
      onUnauthorized: async () => {
        if (!get().token) return;
        // Single-flight confirmation before ever logging a driver or teacher out
        if (driverConfirmLogoutPromise) {
          return driverConfirmLogoutPromise;
        }
        const tokenAtTrigger = get().token;
        driverConfirmLogoutPromise = (async () => {
          try {
            await client.me({ skipOnUnauthorized: true });
          } catch (err) {
            if (get().token !== tokenAtTrigger) return;
            if (isDriverAuthRevocation(err)) {
              await Promise.all([
                deleteSecureValue(DRIVER_BEARER_KEY),
                deleteCacheJson(KEY_DRIVER_SNAPSHOT),
                deleteSecureValue(KEY_DRIVER_SNAPSHOT),
                deleteSecureValue(KEY_DRIVER_ACTIVE_TRIP),
              ]);
              set({
                token: null,
                user: null,
                school: null,
                entitlements: null,
                activeTripId: null,
                gpsTrackingActive: false,
              });
            }
          } finally {
            driverConfirmLogoutPromise = null;
          }
        })();
        return driverConfirmLogoutPromise;
      },
    });
    cachedDriverClient = { baseUrl, client };
    return client;
  },

  activeStaffMode: () => resolveActiveStaffAppMode(get().user, get().preferredStaffMode),

  setPreferredStaffMode: async (mode: StaffAppMode) => {
    await writeSecureValue(KEY_DRIVER_STAFF_MODE, mode);
    set({ preferredStaffMode: mode });
  },

  hydrate: async () => {
    try {
      const syncFileSnap = readCacheJsonSync<CachedDriverSnapshot>(KEY_DRIVER_SNAPSHOT);
      const [
        storedToken,
        fileSnapshot,
        legacySnapshotRaw,
        storedUrl,
        storedTripId,
        storedTheme,
        storedLocale,
        storedOnboarding,
        storedStaffMode,
        queueCount,
      ] = await Promise.all([
        readSecureValue(DRIVER_BEARER_KEY),
        syncFileSnap
          ? Promise.resolve(syncFileSnap)
          : readCacheJson<CachedDriverSnapshot>(KEY_DRIVER_SNAPSHOT),
        readSecureValue(KEY_DRIVER_SNAPSHOT),
        readSecureValue(KEY_DRIVER_BASE_URL),
        readSecureValue(KEY_DRIVER_ACTIVE_TRIP),
        readSecureValue(KEY_DRIVER_THEME),
        readSecureValue(KEY_DRIVER_LOCALE),
        readSecureValue(KEY_DRIVER_ONBOARDING),
        readSecureValue(KEY_DRIVER_STAFF_MODE),
        driverOfflineQueue.size(),
      ]);

      let cachedSnapshot: CachedDriverSnapshot | null = storedToken ? fileSnapshot : null;
      if (storedToken && !cachedSnapshot && legacySnapshotRaw) {
        try {
          cachedSnapshot = JSON.parse(legacySnapshotRaw) as CachedDriverSnapshot;
          await writeCacheJson(KEY_DRIVER_SNAPSHOT, cachedSnapshot);
        } catch {
          cachedSnapshot = null;
        }
      }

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
        storedLocale === "hi" || storedLocale === "bn" || storedLocale === "ar"
          ? storedLocale
          : "en";
      const nextStaffMode: StaffAppMode | null =
        storedStaffMode === "TEACHER" || storedStaffMode === "DRIVER"
          ? storedStaffMode
          : null;

      set({
        baseUrl: nextUrl,
        themePreference: nextTheme,
        locale: nextLocale,
        onboardingCompleted: storedOnboarding === "1",
        preferredStaffMode: nextStaffMode,
        activeTripId: storedTripId,
        pendingSyncCount: queueCount,
        token: storedToken,
        user: cachedSnapshot?.user ?? null,
        school: cachedSnapshot?.school ?? null,
        entitlements: cachedSnapshot?.entitlements ?? null,
        sessionValidating: Boolean(storedToken && !cachedSnapshot?.user),
        hydrated: true,
      });

      if (storedToken) {
        void get()
          .getClient()
          .me({ skipOnUnauthorized: true })
          .then(async (me) => {
            if (!isDriverSurfaceAuthorized(me.user)) {
              await Promise.all([
                deleteSecureValue(DRIVER_BEARER_KEY),
                deleteCacheJson(KEY_DRIVER_SNAPSHOT),
                deleteSecureValue(KEY_DRIVER_SNAPSHOT),
              ]);
              set({
                token: null,
                user: null,
                school: null,
                entitlements: null,
                sessionValidating: false,
              });
            } else {
              await persistDriverSnapshot({
                user: me.user,
                school: me.school,
                entitlements: me.entitlements,
              });
              set({
                user: me.user,
                school: me.school,
                entitlements: me.entitlements,
                sessionValidating: false,
                error: null,
              });
            }
          })
          .catch(async (err) => {
            if (isDriverAuthRevocation(err)) {
              await Promise.all([
                deleteSecureValue(DRIVER_BEARER_KEY),
                deleteCacheJson(KEY_DRIVER_SNAPSHOT),
                deleteSecureValue(KEY_DRIVER_SNAPSHOT),
              ]);
              set({
                token: null,
                user: null,
                school: null,
                entitlements: null,
                sessionValidating: false,
              });
            } else {
              set({ sessionValidating: false });
            }
          });
      }
    } finally {
      if (!get().hydrated) {
        set({ hydrated: true });
      }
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

  dismissPermissionPrompt: () => {
    set({ needsPermissionPrompt: false });
  },

  dismissContactVerification: () => {
    set({ contactVerificationDismissed: true });
  },

  updateVerifiedContacts: async (patch) => {
    const currentUser = get().user;
    if (!currentUser) return;
    const nextUser: MobileAuthUser = {
      ...currentUser,
      ...(patch.email !== undefined ? { email: patch.email } : {}),
      ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
      ...(patch.emailVerified !== undefined ? { emailVerified: patch.emailVerified } : {}),
      ...(patch.phoneVerified !== undefined ? { phoneVerified: patch.phoneVerified } : {}),
    };
    await persistDriverSnapshot({
      user: nextUser,
      school: get().school,
      entitlements: get().entitlements,
    });
    set({ user: nextUser });
  },

  setLocale: async (locale: MobileLocale) => {
    await writeSecureValue(KEY_DRIVER_LOCALE, locale);
    set({ locale });
  },

  setOnline: (online: boolean) => {
    if (get().isOnline === online) return;
    set({ isOnline: online });
  },

  setActiveTripId: async (tripId: string | null, vehicleId?: string | null) => {
    if (tripId) {
      await writeSecureValue(KEY_DRIVER_ACTIVE_TRIP, tripId);
    } else {
      await deleteSecureValue(KEY_DRIVER_ACTIVE_TRIP);
    }
    set({
      activeTripId: tripId,
      ...(vehicleId !== undefined ? { activeVehicleId: vehicleId } : {}),
    });
  },

  setGpsTrackingActive: (active: boolean) => set({ gpsTrackingActive: active }),
  setLastTelemetryText: (text: string | null) => set({ lastTelemetryText: text }),

  refreshPendingCount: async () => {
    const count = await driverOfflineQueue.size();
    if (get().pendingSyncCount === count) return;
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

  sendTeacherAction: async (body: Record<string, unknown>, queueIfOffline = true) => {
    const actionName = String(body.action || "TEACHER_ACTION");
    if (!get().isOnline && queueIfOffline) {
      await driverOfflineQueue.enqueue(actionName, {
        kind: "teacher",
        action: actionName,
        body,
      });
      await get().refreshPendingCount();
      return { queued: true };
    }

    try {
      const response = await get().getClient().postPortalAction("teacher", body);
      return { queued: false, response };
    } catch (err) {
      if (queueIfOffline && !(err instanceof MobileApiError)) {
        await driverOfflineQueue.enqueue(actionName, {
          kind: "teacher",
          action: actionName,
          body,
        });
        await get().refreshPendingCount();
        return { queued: true };
      }
      throw err;
    }
  },

  flushOfflineQueue: async () => {
    const existingCount = await driverOfflineQueue.size();
    if (existingCount === 0) {
      if (get().pendingSyncCount !== 0) set({ pendingSyncCount: 0 });
      return { processed: 0, dropped: 0, remaining: 0 };
    }
    const client = get().getClient();
    const summary = await driverOfflineQueue.flush(async (item) => {
      if (!get().token) return { ok: false, error: "Not authenticated" };
      try {
        const payload = item.payload;
        if (isTeacherOfflinePayload(payload)) {
          await client.postPortalAction("teacher", payload.body);
          return { ok: true };
        }
        if (payload.action === "INGEST_GPS_PING" && payload.busId) {
          await client.postTrackingLocation({
            tripId: payload.tripId,
            busId: payload.busId,
            latitude: payload.lat,
            longitude: payload.lng,
            speed: payload.speedKmh ?? null,
            heading: payload.heading ?? null,
            accuracy: payload.accuracyM ?? null,
            timestamp: payload.recordedAt || new Date().toISOString(),
            isOfflineSync: true,
          });
        } else {
          await client.mutateLiveBus(payload);
        }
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

  signIn: async ({ identifier, password, verificationToken, channel, schoolSlug, baseUrl, acceptedTerms, termsVersion }) => {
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
        acceptedTerms,
        termsVersion,
      });
      await Promise.all([
        writeSecureValue(DRIVER_BEARER_KEY, res.token),
        persistDriverSnapshot({
          user: res.user,
          school: res.school,
          entitlements: res.entitlements,
        }),
      ]);
      set({
        token: res.token,
        user: res.user,
        school: res.school,
        entitlements: res.entitlements,
        sessionValidating: false,
        needsPermissionPrompt: !res.user.mustChangePassword,
        contactVerificationDismissed: false,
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
      const nextUser = {
        ...current,
        mustChangePassword: res.mustChangePassword,
        passwordStatus: res.passwordStatus,
      };
      await persistDriverSnapshot({
        user: nextUser,
        school: get().school,
        entitlements: get().entitlements,
      });
      set({
        user: nextUser,
        needsPermissionPrompt: !res.mustChangePassword,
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
    const signingOutUserId = get().user?.id;
    await Promise.all([
      deleteSecureValue(DRIVER_BEARER_KEY),
      deleteCacheJson(KEY_DRIVER_SNAPSHOT),
      deleteSecureValue(KEY_DRIVER_SNAPSHOT),
      deleteSecureValue(KEY_DRIVER_ACTIVE_TRIP),
      deleteSecureValue(KEY_DRIVER_STAFF_MODE),
      ...(signingOutUserId ? [deleteCacheJson(`scholonix_driver_portal_${signingOutUserId}`)] : []),
      driverOfflineQueue.clear(),
    ]);
    clearCommsLocalCache();
    set({
      token: null,
      user: null,
      school: null,
      entitlements: null,
      sessionValidating: false,
      preferredStaffMode: null,
      activeTripId: null,
      gpsTrackingActive: false,
      lastTelemetryText: null,
      pendingSyncCount: 0,
      needsPermissionPrompt: false,
      contactVerificationDismissed: false,
      error: null,
    });
  },
}));
