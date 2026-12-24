import React, { createContext, useContext, useEffect, useMemo } from "react";
import { I18nManager, Platform, useColorScheme } from "react-native";
import { useFonts } from "expo-font";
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
import { useCampusSessionStore } from "../stores/session-store";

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
      retry: 0,
      staleTime: 5 * 60_000,
      gcTime: 60 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      placeholderData: (prev: unknown) => prev,
    },
  },
});

export function AppProviders({ children }: { children: React.ReactNode }) {
  useFonts({
    Montserrat: require("../../assets/fonts/Montserrat-Regular.ttf"),
    "Montserrat-Bold": require("../../assets/fonts/Montserrat-Bold.ttf"),
  });
  const systemScheme = useColorScheme();
  const hydrate = useCampusSessionStore((s) => s.hydrate);
  const themePreference = useCampusSessionStore((s) => s.themePreference);
  const setThemePreference = useCampusSessionStore((s) => s.setThemePreference);
  const locale = useCampusSessionStore((s) => s.locale);
  const setOnline = useCampusSessionStore((s) => s.setOnline);
  const flushOfflineQueue = useCampusSessionStore((s) => s.flushOfflineQueue);
  const token = useCampusSessionStore((s) => s.token);

  const i18n = useMemo(() => createMobileI18n(locale), []);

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
      if (online && token && useCampusSessionStore.getState().pendingSyncCount > 0) {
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
