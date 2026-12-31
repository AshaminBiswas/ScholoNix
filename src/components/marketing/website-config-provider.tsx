"use client";

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_WEBSITE_CONFIG,
  isWebsiteThemeId,
  normalizeWebsiteConfig,
  type WebsitePublicConfig,
  type WebsiteThemeId,
} from "@/config/website-themes";

export const WEBSITE_CONFIG_CHANNEL = "snx-website-config";
const MIN_POLL_GAP_MS = 15_000;
const BASE_POLL_INTERVAL_MS = 45_000;
const POLL_JITTER_MS = 30_000;

interface WebsiteConfigContextValue extends WebsitePublicConfig {
  /**
   * Stable hero/section layout theme locked for the current tab lifetime so live
   * theme switches never cause jarring CLS / scroll jumps mid-read.
   * Switches smoothly on next reload or when ?previewTheme=<id> is used.
   */
  layoutTheme: WebsiteThemeId;
  isPreviewMode: boolean;
}

const WebsiteConfigContext = createContext<WebsiteConfigContextValue>({
  ...DEFAULT_WEBSITE_CONFIG,
  layoutTheme: DEFAULT_WEBSITE_CONFIG.websiteTheme,
  isPreviewMode: false,
});

interface WebsiteConfigProviderProps {
  config?: WebsitePublicConfig;
  children: React.ReactNode;
}

function applyThemeAttribute(themeId: WebsiteThemeId, animate: boolean) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (root.dataset.siteTheme === themeId) return;

  if (animate) {
    root.classList.add("snx-theme-transition");
    root.dataset.siteTheme = themeId;
    window.setTimeout(() => {
      root.classList.remove("snx-theme-transition");
    }, 420);
  } else {
    root.dataset.siteTheme = themeId;
  }
}

export function WebsiteConfigProvider({
  config = DEFAULT_WEBSITE_CONFIG,
  children,
}: WebsiteConfigProviderProps) {
  const [liveConfig, setLiveConfig] = useState<WebsitePublicConfig>(config);
  const [layoutTheme, setLayoutTheme] = useState<WebsiteThemeId>(config.websiteTheme);
  const [isPreviewMode, setIsPreviewMode] = useState(false);

  const etagRef = useRef<string | null>(null);
  const lastFetchAtRef = useRef<number>(0);

  // Sync server-delivered config props when parent re-renders with new SSR values
  useEffect(() => {
    setLiveConfig(config);
    setLayoutTheme(config.websiteTheme);
    applyThemeAttribute(config.websiteTheme, false);
  }, [config]);

  // Client-only admin safe preview (?previewTheme=<id>) — never touches DB or other users
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const preview = params.get("previewTheme");
    if (preview && isWebsiteThemeId(preview)) {
      setIsPreviewMode(true);
      setLiveConfig((prev) => ({ ...prev, websiteTheme: preview }));
      setLayoutTheme(preview);
      applyThemeAttribute(preview, false);
    }
  }, []);

  // Zero-jank real-time sync:
  // - Colors & Login/Register button toggles update live (no layout jump!)
  // - Hero & section structure stay locked for active tabs (zero CLS mid-read!)
  // - BroadcastChannel syncs same-browser tabs in < 10ms
  // - Jittered CDN-cached ETag polling keeps DB load near zero at 50k concurrent users
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      process.env.NODE_ENV === "test" ||
      isPreviewMode
    ) {
      return;
    }

    let cancelled = false;
    let pollTimer: number | null = null;

    const applyIncoming = (incoming: WebsitePublicConfig) => {
      if (cancelled) return;
      applyThemeAttribute(incoming.websiteTheme, true);
      setLiveConfig((prev) => {
        if (
          prev.websiteTheme === incoming.websiteTheme &&
          prev.showLoginOnWebsite === incoming.showLoginOnWebsite &&
          prev.showRegisterOnWebsite === incoming.showRegisterOnWebsite
        ) {
          return prev;
        }
        return incoming;
      });
    };

    const fetchLatest = async (force = false) => {
      if (cancelled) return;
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (!force && now - lastFetchAtRef.current < MIN_POLL_GAP_MS) return;
      lastFetchAtRef.current = now;

      try {
        const headers: Record<string, string> = {};
        if (etagRef.current) {
          headers["If-None-Match"] = etagRef.current;
        }
        const res = await fetch("/api/public/website-config", {
          method: "GET",
          headers,
          cache: "default",
        });
        if (res.status === 304 || !res.ok) return;
        const nextEtag = res.headers.get("etag");
        if (nextEtag) etagRef.current = nextEtag;
        const json = await res.json();
        applyIncoming(normalizeWebsiteConfig(json));
      } catch {
        // Silent graceful fallback — active tab stays on current valid config
      }
    };

    const scheduleNextPoll = () => {
      if (cancelled) return;
      const delay = BASE_POLL_INTERVAL_MS + Math.floor(Math.random() * POLL_JITTER_MS);
      pollTimer = window.setTimeout(() => {
        void fetchLatest(false).finally(scheduleNextPoll);
      }, delay);
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void fetchLatest(false);
      }
    };

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(WEBSITE_CONFIG_CHANNEL);
        channel.onmessage = (event) => {
          const payload = event.data as { type?: string; config?: unknown } | null;
          if (payload?.type === "UPDATED" && payload.config) {
            applyIncoming(normalizeWebsiteConfig(payload.config));
          }
        };
      } catch {
        channel = null;
      }
    }

    document.addEventListener("visibilitychange", onVisibility);
    scheduleNextPoll();

    return () => {
      cancelled = true;
      if (pollTimer !== null) window.clearTimeout(pollTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      channel?.close();
    };
  }, [isPreviewMode]);

  const value = useMemo<WebsiteConfigContextValue>(
    () => ({
      ...liveConfig,
      layoutTheme,
      isPreviewMode,
    }),
    [layoutTheme, liveConfig, isPreviewMode],
  );

  return (
    <WebsiteConfigContext.Provider value={value}>
      {children}
    </WebsiteConfigContext.Provider>
  );
}

export function useWebsiteConfig(): WebsiteConfigContextValue {
  return useContext(WebsiteConfigContext);
}
