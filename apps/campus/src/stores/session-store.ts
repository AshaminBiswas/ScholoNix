import { create } from "zustand";
import {
  MobileApiError,
  OfflineActionQueue,
  ScholoNixMobileClient,
  isCampusStudentOrParentAuthorized,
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
import { clearCommsLocalCache } from "@scholonix/mobile-ui";
import {
  CampusQueueStorage,
  deleteCacheJson,
  deleteSecureValue,
  readCacheJson,
  readCacheJsonSync,
  readSecureValue,
  writeCacheJson,
  writeSecureValue,
} from "../lib/storage";

const CAMPUS_BEARER_KEY = "scholonix_campus_bearer";
const CAMPUS_SESSION_SNAPSHOT_KEY = "scholonix_campus_session_snapshot";
const KEY_BASE_URL = "scholonix_campus_api_url";
const KEY_THEME = "scholonix_campus_theme";
const KEY_LOCALE = "scholonix_campus_locale";
const KEY_ONBOARDING = "scholonix_campus_onboarding_seen";

interface CachedCampusSessionSnapshot {
  user: MobileAuthUser;
  school: MobileSchoolSummary | null;
  entitlements: EffectiveTenantEntitlements | null;
  selectedChildId?: string | null;
}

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

let cachedCampusClient: { baseUrl: string; client: ScholoNixMobileClient } | null = null;
let campusConfirmLogoutPromise: Promise<void> | null = null;

function isConfirmedAuthRevocation(err: unknown): boolean {
  if (!(err instanceof MobileApiError)) return false;
  if (err.status === 401) return true;
  return (
    err.status === 403 &&
    (err.code === "ACCOUNT_SUSPENDED" ||
      err.code === "TENANT_MISMATCH" ||
      err.code === "PORTAL_ACCESS_DENIED")
  );
}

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
  needsPermissionPrompt: boolean;
  error: string | null;

  getClient: () => ScholoNixMobileClient;
  hydrate: () => Promise<void>;
  setBaseUrl: (url: string) => Promise<void>;
  setThemePreference: (pref: ThemePreference) => Promise<void>;
  setLocale: (locale: MobileLocale) => Promise<void>;
  completeOnboarding: () => Promise<void>;
  resetOnboarding: () => Promise<void>;
  dismissPermissionPrompt: () => void;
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
    acceptedTerms?: boolean;
    termsVersion?: string;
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
  needsPermissionPrompt: false,
  error: null,

  getClient: () => {
    const baseUrl = get().baseUrl;
    if (cachedCampusClient && cachedCampusClient.baseUrl === baseUrl) {
      return cachedCampusClient.client;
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
        // Single-flight verification: never auto-logout on a transient single-endpoint 401.
        // Only clear credentials if /api/mobile/auth/me explicitly confirms revocation.
        if (campusConfirmLogoutPromise) {
          return campusConfirmLogoutPromise;
        }
        const tokenAtTrigger = get().token;
        campusConfirmLogoutPromise = (async () => {
          try {
            await client.me({ skipOnUnauthorized: true });
            // Session is still valid — ignore the isolated endpoint 401!
          } catch (err) {
            if (get().token !== tokenAtTrigger) return;
            if (isConfirmedAuthRevocation(err)) {
              await Promise.all([
                deleteSecureValue(CAMPUS_BEARER_KEY),
                deleteCacheJson(CAMPUS_SESSION_SNAPSHOT_KEY),
              ]);
              set({
                token: null,
                user: null,
                school: null,
                entitlements: null,
                selectedChildId: null,
              });
            }
          } finally {
            campusConfirmLogoutPromise = null;
          }
        })();
        return campusConfirmLogoutPromise;
      },
    });
    cachedCampusClient = { baseUrl, client };
    return client;
  },

  hydrate: async () => {
    try {
      const syncSnapshot = readCacheJsonSync<CachedCampusSessionSnapshot>(
        CAMPUS_SESSION_SNAPSHOT_KEY,
      );
      const [
        storedToken,
        storedSnapshot,
        storedUrl,
        storedTheme,
        storedLocale,
        storedOnboarding,
        queueCount,
      ] = await Promise.all([
        readSecureValue(CAMPUS_BEARER_KEY),
        syncSnapshot
          ? Promise.resolve(syncSnapshot)
          : readCacheJson<CachedCampusSessionSnapshot>(CAMPUS_SESSION_SNAPSHOT_KEY),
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
        storedLocale === "hi" || storedLocale === "bn" || storedLocale === "ar"
          ? storedLocale
          : "en";

      set({
        baseUrl: nextUrl,
        themePreference: nextTheme,
        locale: nextLocale,
        onboardingCompleted: storedOnboarding === "1",
        pendingSyncCount: queueCount,
        token: storedToken,
        user: storedToken ? (storedSnapshot?.user ?? null) : null,
        school: storedToken ? (storedSnapshot?.school ?? null) : null,
        entitlements: storedToken ? (storedSnapshot?.entitlements ?? null) : null,
        selectedChildId: storedToken ? (storedSnapshot?.selectedChildId ?? null) : null,
        hydrated: true,
      });

      if (storedToken) {
        void get()
          .getClient()
          .me({ skipOnUnauthorized: true })
          .then(async (me) => {
            if (!isCampusStudentOrParentAuthorized(me.user)) {
              await Promise.all([
                deleteSecureValue(CAMPUS_BEARER_KEY),
                deleteCacheJson(CAMPUS_SESSION_SNAPSHOT_KEY),
              ]);
              set({
                token: null,
                user: null,
                school: null,
                entitlements: null,
                selectedChildId: null,
              });
              return;
            }
            const state = get();
            const unchanged =
              state.user?.id === me.user.id &&
              state.user?.name === me.user.name &&
              state.user?.role === me.user.role &&
              state.user?.activeRole === me.user.activeRole &&
              state.user?.mustChangePassword === me.user.mustChangePassword &&
              state.user?.passwordStatus === me.user.passwordStatus &&
              state.school?.id === me.school?.id &&
              state.school?.name === me.school?.name &&
              JSON.stringify(state.entitlements ?? null) ===
                JSON.stringify(me.entitlements ?? null);
            if (unchanged) {
              return;
            }
            const nextChildId = state.selectedChildId;
            await writeCacheJson(CAMPUS_SESSION_SNAPSHOT_KEY, {
              user: me.user,
              school: me.school,
              entitlements: me.entitlements,
              selectedChildId: nextChildId,
            });
            set({
              user: me.user,
              school: me.school,
              entitlements: me.entitlements,
              error: null,
            });
          })
          .catch(async (err) => {
            if (isConfirmedAuthRevocation(err)) {
              await Promise.all([
                deleteSecureValue(CAMPUS_BEARER_KEY),
                deleteCacheJson(CAMPUS_SESSION_SNAPSHOT_KEY),
              ]);
              set({
                token: null,
                user: null,
                school: null,
                entitlements: null,
                selectedChildId: null,
              });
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

  dismissPermissionPrompt: () => {
    set({ needsPermissionPrompt: false });
  },

  setLocale: async (locale: MobileLocale) => {
    await writeSecureValue(KEY_LOCALE, locale);
    set({ locale });
  },

  setSelectedChildId: (studentId: string | null) => {
    set({ selectedChildId: studentId });
    const { user, school, entitlements } = get();
    if (user) {
      void writeCacheJson(CAMPUS_SESSION_SNAPSHOT_KEY, {
        user,
        school,
        entitlements,
        selectedChildId: studentId,
      });
    }
  },

  setOnline: (online: boolean) => {
    if (get().isOnline === online) return;
    set({ isOnline: online });
  },

  refreshPendingCount: async () => {
    const count = await campusOfflineQueue.size();
    if (get().pendingSyncCount === count) return;
    set({ pendingSyncCount: count });
  },

  flushOfflineQueue: async () => {
    const queueSize = await campusOfflineQueue.size();
    if (queueSize === 0) {
      if (get().pendingSyncCount !== 0) {
        set({ pendingSyncCount: 0 });
      }
      return { processed: 0, dropped: 0, remaining: 0 };
    }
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
        appSurface: "campus",
        acceptedTerms,
        termsVersion,
      });
      await Promise.all([
        writeSecureValue(CAMPUS_BEARER_KEY, res.token),
        writeCacheJson(CAMPUS_SESSION_SNAPSHOT_KEY, {
          user: res.user,
          school: res.school,
          entitlements: res.entitlements,
          selectedChildId: null,
        }),
      ]);
      set({
        token: res.token,
        user: res.user,
        school: res.school,
        entitlements: res.entitlements,
        selectedChildId: null,
        isOnline: true,
        needsPermissionPrompt: !res.user.mustChangePassword,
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
        const nextUser = {
          ...current,
          activeRole: res.activeRole,
          authorizedRoles: res.authorizedRoles,
        };
        await writeCacheJson(CAMPUS_SESSION_SNAPSHOT_KEY, {
          user: nextUser,
          school: get().school,
          entitlements: get().entitlements,
          selectedChildId: null,
        });
        set({
          user: nextUser,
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
      const nextUser = {
        ...current,
        mustChangePassword: res.mustChangePassword,
        passwordStatus: res.passwordStatus,
      };
      await writeCacheJson(CAMPUS_SESSION_SNAPSHOT_KEY, {
        user: nextUser,
        school: get().school,
        entitlements: get().entitlements,
        selectedChildId: get().selectedChildId,
      });
      set({
        user: nextUser,
        needsPermissionPrompt: !nextUser.mustChangePassword,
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
    await Promise.all([
      deleteSecureValue(CAMPUS_BEARER_KEY),
      deleteCacheJson(CAMPUS_SESSION_SNAPSHOT_KEY),
      campusOfflineQueue.clear(),
    ]);
    clearCommsLocalCache();
    set({
      token: null,
      user: null,
      school: null,
      entitlements: null,
      selectedChildId: null,
      pendingSyncCount: 0,
      needsPermissionPrompt: false,
      error: null,
    });
  },

  activeCampusRole: () => resolveActiveCampusRole(get().user),
}));
