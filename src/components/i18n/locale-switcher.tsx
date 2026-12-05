"use client";

import React from "react";
import { Languages } from "lucide-react";
import { LOCALE_LABELS, SUPPORTED_LOCALES, type SupportedLocale } from "@/lib/i18n";
import { useLocale } from "./locale-provider";

export function LocaleSwitcher({ className = "" }: { className?: string }) {
  const { locale, setLocale, t } = useLocale();

  return (
    <div
      data-testid="locale-switcher"
      className={`inline-flex items-center gap-1 rounded-full border border-[#DCE0F4] bg-white px-2 py-1 text-xs dark:border-[#334155] dark:bg-[#0F172A] ${className}`}
    >
      <Languages
        className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]"
        aria-hidden="true"
      />
      <label htmlFor="scholonix-locale-select" className="sr-only">
        {t("common.language")}
      </label>
      <select
        id="scholonix-locale-select"
        aria-label={t("common.language")}
        value={locale}
        onChange={(e) => setLocale(e.target.value as SupportedLocale)}
        className="cursor-pointer bg-transparent text-[11px] font-bold text-[#0F172A] outline-none dark:text-[#F8FAFC]"
      >
        {SUPPORTED_LOCALES.map((code) => (
          <option
            key={code}
            value={code}
            className="bg-white text-[#0F172A] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
          >
            {LOCALE_LABELS[code].shortCode} · {LOCALE_LABELS[code].nativeName}
          </option>
        ))}
      </select>
    </div>
  );
}
