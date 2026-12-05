export type SupportedLocale = "en" | "hi" | "ar";

export const SUPPORTED_LOCALES: readonly SupportedLocale[] = ["en", "hi", "ar"] as const;

export const LOCALE_STORAGE_KEY = "scholonix_locale";
export const LOCALE_COOKIE_NAME = "scholonix_locale";

export const LOCALE_INIT_SCRIPT = `(function(){try{var l=null;try{l=localStorage.getItem('${LOCALE_STORAGE_KEY}');}catch(e){}if(!l){var m=document.cookie.match(/(?:^|; )${LOCALE_COOKIE_NAME}=([^;]+)/);if(m){l=decodeURIComponent(m[1]);}}var norm=(l==='hi'||l==='ar')?l:'en';var dir=norm==='ar'?'rtl':'ltr';document.documentElement.lang=norm;document.documentElement.dir=dir;}catch(e){}})();`;

export const LOCALE_LABELS: Record<SupportedLocale, { nativeName: string; shortCode: string; dir: "ltr" | "rtl" }> = {
  en: { nativeName: "English", shortCode: "EN", dir: "ltr" },
  hi: { nativeName: "हिन्दी", shortCode: "HI", dir: "ltr" },
  ar: { nativeName: "العربية", shortCode: "AR", dir: "rtl" },
};

export const RTL_LOCALES: ReadonlySet<SupportedLocale> = new Set(["ar"]);

export function isRtlLocale(locale: string | null | undefined): boolean {
  const norm = (locale || "en").toLowerCase().split("-")[0] as SupportedLocale;
  return RTL_LOCALES.has(norm);
}

export function getTextDirection(locale: string | null | undefined): "ltr" | "rtl" {
  return isRtlLocale(locale) ? "rtl" : "ltr";
}

export function normalizeLocale(locale: string | null | undefined): SupportedLocale {
  const base = (locale || "en").trim().toLowerCase().split("-")[0];
  if (base === "hi" || base === "ar") return base;
  return "en";
}

export const GLOBAL_MESSAGES = {
  en: {
    "common.loading": "Loading...",
    "common.save": "Save Changes",
    "common.cancel": "Cancel",
    "common.search": "Search...",
    "common.export": "Export CSV",
    "common.language": "Language",
    "auth.signIn": "Sign In",
    "auth.signOut": "Sign Out",
    "auth.register": "Register Now",
    "nav.dashboard": "Dashboard",
    "nav.students": "Students",
    "nav.academics": "Academics",
    "nav.attendance": "Attendance",
    "nav.fees": "Fees & Finance",
    "nav.exams": "Exams & Results",
    "nav.transport": "Transport & GPS",
    "nav.notices": "Notices",
    "nav.settings": "Settings",
    "nav.billing": "Plan & Billing",
    "portal.admin": "School Admin",
    "portal.teacher": "Teacher Portal",
    "portal.parent": "Parent Portal",
    "portal.student": "Student Portal",
    "entitlement.lockedTitle": "Feature Not Enabled",
    "entitlement.upgradePrompt": "Upgrade your school subscription plan to unlock this module.",
    "entitlement.suspended": "School subscription is suspended. Pay overdue invoices or export data.",
  },
  hi: {
    "common.loading": "लोड हो रहा है...",
    "common.save": "परिवर्तन सहेजें",
    "common.cancel": "रद्द करें",
    "common.search": "खोजें...",
    "common.export": "CSV निर्यात करें",
    "common.language": "भाषा",
    "auth.signIn": "साइन इन करें",
    "auth.signOut": "साइन आउट करें",
    "auth.register": "अभी पंजीकरण करें",
    "nav.dashboard": "डैशबोर्ड",
    "nav.students": "छात्र",
    "nav.academics": "शैक्षणिक",
    "nav.attendance": "उपस्थिति",
    "nav.fees": "शुल्क और वित्त",
    "nav.exams": "परीक्षा और परिणाम",
    "nav.transport": "परिवहन और GPS",
    "nav.notices": "सूचनाएं",
    "nav.settings": "सेटिंग्स",
    "nav.billing": "प्लान और बिलिंग",
    "portal.admin": "स्कूल एडमिन",
    "portal.teacher": "शिक्षक पोर्टल",
    "portal.parent": "अभिभावक पोर्टल",
    "portal.student": "छात्र पोर्टल",
    "entitlement.lockedTitle": "सुविधा सक्रिय नहीं है",
    "entitlement.upgradePrompt": "इस मॉड्यूल को अनलॉक करने के लिए अपना स्कूल प्लान अपग्रेड करें।",
    "entitlement.suspended": "स्कूल सदस्यता निलंबित है। बकाया चालान का भुगतान करें या डेटा निर्यात करें।",
  },
  ar: {
    "common.loading": "جاري التحميل...",
    "common.save": "حفظ التغييرات",
    "common.cancel": "إلغاء",
    "common.search": "بحث...",
    "common.export": "تصدير CSV",
    "common.language": "اللغة",
    "auth.signIn": "تسجيل الدخول",
    "auth.signOut": "تسجيل الخروج",
    "auth.register": "سجل الآن",
    "nav.dashboard": "لوحة التحكم",
    "nav.students": "الطلاب",
    "nav.academics": "الأكاديمية",
    "nav.attendance": "الحضور",
    "nav.fees": "الرسوم والمالية",
    "nav.exams": "الامتحانات والنتائج",
    "nav.transport": "النقل وتتبع GPS",
    "nav.notices": "الإعلانات",
    "nav.settings": "الإعدادات",
    "nav.billing": "الخطة والفوترة",
    "portal.admin": "إدارة المدرسة",
    "portal.teacher": "بوابة المعلم",
    "portal.parent": "بوابة ولي الأمر",
    "portal.student": "بوابة الطالب",
    "entitlement.lockedTitle": "الميزة غير مفعلة",
    "entitlement.upgradePrompt": "قم بترقية خطة اشتراك المدرسة لفتح هذه الوحدة.",
    "entitlement.suspended": "تم تعليق اشتراك المدرسة. ادفع الفواتير المستحقة أو قم بتصدير البيانات.",
  },
} as const satisfies Record<SupportedLocale, Record<string, string>>;

export type GlobalTranslationKey = keyof (typeof GLOBAL_MESSAGES)["en"];

export function tGlobal(
  locale: string | null | undefined,
  key: GlobalTranslationKey,
): string {
  const norm = normalizeLocale(locale);
  return GLOBAL_MESSAGES[norm][key] ?? GLOBAL_MESSAGES.en[key];
}

const CURRENCY_ZERO_DECIMALS = new Set(["JPY", "KRW"]);

/**
 * Formats integer minor units (e.g. paise, cents, fils) into a localized currency string.
 */
export function formatMinorCurrency(
  amountMinor: number,
  currencyCode: string = "INR",
  locale: string = "en-IN",
): string {
  const code = (currencyCode || "INR").trim().toUpperCase();
  const safeMinor = Number.isFinite(amountMinor) ? Math.round(amountMinor) : 0;
  const divisor = CURRENCY_ZERO_DECIMALS.has(code) ? 1 : 100;
  const majorValue = safeMinor / divisor;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      minimumFractionDigits: safeMinor % divisor === 0 ? 0 : 2,
      maximumFractionDigits: divisor === 1 ? 0 : 2,
    }).format(majorValue);
  } catch {
    return `${code} ${majorValue.toFixed(divisor === 1 ? 0 : 2)}`;
  }
}

export function formatTenantDate(
  isoOrDate: string | Date,
  options?: { locale?: string; timeZone?: string },
): string {
  const dt = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(dt.getTime())) return String(isoOrDate);
  try {
    return new Intl.DateTimeFormat(options?.locale || "en-IN", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      timeZone: options?.timeZone || "Asia/Kolkata",
    }).format(dt);
  } catch {
    return dt.toISOString().slice(0, 10);
  }
}
