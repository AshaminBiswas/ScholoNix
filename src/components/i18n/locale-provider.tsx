"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  getTextDirection,
  LOCALE_COOKIE_NAME,
  LOCALE_STORAGE_KEY,
  normalizeLocale,
  tGlobal,
  type GlobalTranslationKey,
  type SupportedLocale,
} from "@/lib/i18n";

export const LOCALE_INIT_SCRIPT = `(function(){try{var l=null;try{l=localStorage.getItem('${LOCALE_STORAGE_KEY}');}catch(e){}if(!l){var m=document.cookie.match(/(?:^|; )${LOCALE_COOKIE_NAME}=([^;]+)/);if(m){l=decodeURIComponent(m[1]);}}var norm=(l==='hi'||l==='ar')?l:'en';var dir=norm==='ar'?'rtl':'ltr';document.documentElement.lang=norm;document.documentElement.dir=dir;}catch(e){}})();`;

interface LocaleContextValue {
  locale: SupportedLocale;
  dir: "ltr" | "rtl";
  isRtl: boolean;
  setLocale: (next: SupportedLocale) => void;
  t: (key: GlobalTranslationKey) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

function applyDocumentLocale(locale: SupportedLocale) {
  if (typeof document === "undefined") return;
  const dir = getTextDirection(locale);
  document.documentElement.lang = locale;
  document.documentElement.dir = dir;
}

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<SupportedLocale>("en");

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (stored) {
        const norm = normalizeLocale(stored);
        setLocaleState(norm);
        applyDocumentLocale(norm);
        return;
      }
      const cookieMatch = document.cookie.match(
        new RegExp(`(?:^|; )${LOCALE_COOKIE_NAME}=([^;]+)`),
      );
      if (cookieMatch?.[1]) {
        const norm = normalizeLocale(decodeURIComponent(cookieMatch[1]));
        setLocaleState(norm);
        applyDocumentLocale(norm);
      }
    } catch {
      // Ignore storage read errors
    }
  }, []);

  const setLocale = useCallback((next: SupportedLocale) => {
    const norm = normalizeLocale(next);
    setLocaleState(norm);
    applyDocumentLocale(norm);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, norm);
      document.cookie = `${LOCALE_COOKIE_NAME}=${encodeURIComponent(norm)}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {
      // Ignore storage write errors
    }
  }, []);

  const dir = getTextDirection(locale);
  const t = useCallback((key: GlobalTranslationKey) => tGlobal(locale, key), [locale]);

  return (
    <LocaleContext.Provider
      value={{
        locale,
        dir,
        isRtl: dir === "rtl",
        setLocale,
        t,
      }}
    >
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    return {
      locale: "en",
      dir: "ltr",
      isRtl: false,
      setLocale: () => {},
      t: (key) => tGlobal("en", key),
    };
  }
  return ctx;
}
