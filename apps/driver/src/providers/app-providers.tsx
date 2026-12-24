import React, { createContext, useContext, useEffect, useMemo } from "react";
import { I18nManager, Platform, useColorScheme } from "react-native";
import { FontDisplay, useFonts, type FontSource } from "expo-font";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const MONTSERRAT_REGULAR: unknown = require("../../assets/fonts/Montserrat-Regular.ttf");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const MONTSERRAT_BOLD: unknown = require("../../assets/fonts/Montserrat-Bold.ttf");
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import NetInfo from "@react-native-community/netinfo";
import { StatusBar } from "expo-status-bar";
import {
  createMobileI18n,
  getThemeColors,
  isRtlLocale,
  type ResolvedThemeMode,
  type ScholoNixThemeColors,
} from "@scholonix/mobile-shared";
import { useDriverStore } from "../stores/driver-store";

interface ThemeContextValue {
  mode: ResolvedThemeMode;
  colors: ScholoNixThemeColors;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: "light",
  colors: getThemeColors("light"),
  toggleTheme: () => {},
});

export function useAppTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 5 * 60_000,
      gcTime: 60 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      placeholderData: (prev: unknown) => prev,
    },
  },
});

function withWebSwapFont(source: unknown): FontSource {
  if (typeof source === "string" || typeof source === "number") {
    return { uri: source, display: FontDisplay.SWAP };
  }
  if (source && typeof source === "object") {
    const obj = source as { uri?: string | number; localUri?: string; default?: string };
    const resolved = obj.uri ?? obj.localUri ?? obj.default;
    if (resolved !== undefined) {
      return { uri: resolved, display: FontDisplay.SWAP };
    }
  }
  return source as FontSource;
}

export function DriverProviders({ children }: { children: React.ReactNode }) {
  useFonts(
    Platform.OS === "web"
      ? {
          Montserrat: withWebSwapFont(MONTSERRAT_REGULAR),
          "Montserrat-Bold": withWebSwapFont(MONTSERRAT_BOLD),
        }
      : {
          Montserrat: MONTSERRAT_REGULAR as FontSource,
          "Montserrat-Bold": MONTSERRAT_BOLD as FontSource,
        },
  );
  const systemScheme = useColorScheme();
  const hydrate = useDriverStore((s) => s.hydrate);
  const themePreference = useDriverStore((s) => s.themePreference);
  const setThemePreference = useDriverStore((s) => s.setThemePreference);
  const locale = useDriverStore((s) => s.locale);
  const setOnline = useDriverStore((s) => s.setOnline);
  const flushOfflineQueue = useDriverStore((s) => s.flushOfflineQueue);
  const token = useDriverStore((s) => s.token);

  const i18n = useMemo(() => createMobileI18n(useDriverStore.getState().locale), []);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    if (document.getElementById("scholonix-montserrat-font")) return;
    const styleEl = document.createElement("style");
    styleEl.id = "scholonix-montserrat-font";
    styleEl.textContent =
      'html, body, #root, input, textarea, button, select, [dir="auto"] { font-family: "Montserrat", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important; }';
    document.head.appendChild(styleEl);
  }, []);

  useEffect(() => {
    if (i18n.language !== locale) {
      void i18n.changeLanguage(locale);
    }
    const rtl = isRtlLocale(locale);
    if (I18nManager.isRTL !== rtl) {
      I18nManager.allowRTL(rtl);
    }
  }, [i18n, locale]);

  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      const online =
        Platform.OS === "web"
          ? typeof navigator === "undefined" || navigator.onLine !== false
          : state.isConnected !== false;
      setOnline(online);
      if (online && token && useDriverStore.getState().pendingSyncCount > 0) {
        void flushOfflineQueue();
      }
    });
    return () => unsub();
  }, [flushOfflineQueue, setOnline, token]);

  const resolvedMode: ResolvedThemeMode =
    themePreference === "system"
      ? systemScheme === "dark"
        ? "dark"
        : "light"
      : themePreference;

  const colors = useMemo(() => getThemeColors(resolvedMode), [resolvedMode]);

  const themeValue = useMemo<ThemeContextValue>(
    () => ({
      mode: resolvedMode,
      colors,
      toggleTheme: () => {
        const next = resolvedMode === "dark" ? "light" : "dark";
        void setThemePreference(next);
      },
    }),
    [colors, resolvedMode, setThemePreference],
  );

  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <ThemeContext.Provider value={themeValue}>
          <StatusBar style={resolvedMode === "dark" ? "light" : "dark"} />
          {children}
        </ThemeContext.Provider>
      </QueryClientProvider>
    </I18nextProvider>
  );
}
