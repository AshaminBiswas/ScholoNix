import i18next, { type i18n } from "i18next";
import type { MobileLocale } from "../types";
import en from "./en.json";
import hi from "./hi.json";
import bn from "./bn.json";
import ar from "./ar.json";

export const MOBILE_I18N_RESOURCES = {
  en: { translation: en },
  hi: { translation: hi },
  bn: { translation: bn },
  ar: { translation: ar },
} as const;

export const SUPPORTED_LOCALES: readonly MobileLocale[] = ["en", "hi", "bn", "ar"];

export interface MobileLanguageOption {
  code: MobileLocale;
  nativeLabel: string;
  englishLabel: string;
}

export const MOBILE_LANGUAGE_OPTIONS: readonly MobileLanguageOption[] = [
  { code: "en", nativeLabel: "English", englishLabel: "English" },
  { code: "hi", nativeLabel: "हिन्दी", englishLabel: "Hindi" },
  { code: "bn", nativeLabel: "বাংলা", englishLabel: "Bengali" },
  { code: "ar", nativeLabel: "العربية", englishLabel: "Arabic" },
];

export function resolveMobileLocaleTag(locale: MobileLocale | string): string {
  const normalized = locale.trim().toLowerCase();
  if (normalized.startsWith("hi")) return "hi-IN";
  if (normalized.startsWith("bn")) return "bn-IN";
  if (normalized.startsWith("ar")) return "ar-EG";
  return "en-GB";
}

export function isMobileLocale(raw: unknown): raw is MobileLocale {
  return raw === "en" || raw === "hi" || raw === "bn" || raw === "ar";
}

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

export { en, hi, bn, ar };
