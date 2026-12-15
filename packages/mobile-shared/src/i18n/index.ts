import i18next, { type i18n } from "i18next";
import type { MobileLocale } from "../types";
import en from "./en.json";
import hi from "./hi.json";
import ar from "./ar.json";

export const MOBILE_I18N_RESOURCES = {
  en: { translation: en },
  hi: { translation: hi },
  ar: { translation: ar },
} as const;

export const SUPPORTED_LOCALES: readonly MobileLocale[] = ["en", "hi", "ar"];

export function isRtlLocale(locale: MobileLocale | string): boolean {
  return locale.trim().toLowerCase().startsWith("ar");
}

export function createMobileI18n(initialLocale: MobileLocale = "en"): i18n {
  const instance = i18next.createInstance();
  void instance.init({
    lng: initialLocale,
    fallbackLng: "en",
    resources: MOBILE_I18N_RESOURCES,
    interpolation: {
      escapeValue: false,
    },
  });
  return instance;
}

export { en, hi, ar };
