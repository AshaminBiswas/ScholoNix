export type WebsiteThemeId =
  | "scholonix-royal"
  | "ocean-indigo"
  | "emerald-campus"
  | "crimson-heritage"
  | "sunset-amber"
  | "midnight-teal"
  | "rose-berry"
  | "graphite-slate"
  | "aurora-cobalt"
  | "forest-sage"
  | "plum-noir"
  | "saffron-india";

export type WebsiteHeroLayout =
  | "classic-split"
  | "centered-editorial"
  | "reverse-split"
  | "executive-compact"
  | "bento-showcase";

export type WebsiteSectionKey =
  | "trust"
  | "why"
  | "security"
  | "studio"
  | "carousel"
  | "campus"
  | "pricing"
  | "cta";

export interface WebsiteThemePreset {
  id: WebsiteThemeId;
  name: string;
  tagline: string;
  layoutLabel: string;
  heroLayout: WebsiteHeroLayout;
  sectionOrder: readonly WebsiteSectionKey[];
  primary: string;
  primaryHover: string;
  darkBand: string;
  accent: string;
  softBg: string;
  lightSwatch: string;
  darkSwatch: string;
}

export const WEBSITE_THEMES: readonly WebsiteThemePreset[] = [
  {
    id: "scholonix-royal",
    name: "Royal Violet",
    tagline: "Signature split hero & balanced flow",
    layoutLabel: "Classic Split",
    heroLayout: "classic-split",
    sectionOrder: ["trust", "why", "security", "studio", "carousel", "campus", "pricing", "cta"],
    primary: "#673de6",
    primaryHover: "#5025d1",
    darkBand: "#2f1c6a",
    accent: "#38bdf8",
    softBg: "#EFEAFE",
    lightSwatch: "#F4F2FF",
    darkSwatch: "#090612",
  },
  {
    id: "ocean-indigo",
    name: "Ocean Indigo",
    tagline: "Centered editorial hero & Studio first",
    layoutLabel: "Centered Hero",
    heroLayout: "centered-editorial",
    sectionOrder: ["studio", "trust", "campus", "why", "security", "carousel", "pricing", "cta"],
    primary: "#2563eb",
    primaryHover: "#1d4ed8",
    darkBand: "#102a5c",
    accent: "#06b6d4",
    softBg: "#EFF6FF",
    lightSwatch: "#EFF6FF",
    darkSwatch: "#061126",
  },
  {
    id: "emerald-campus",
    name: "Emerald Campus",
    tagline: "Bento grid hero & 17 features upfront",
    layoutLabel: "Bento First",
    heroLayout: "bento-showcase",
    sectionOrder: ["carousel", "trust", "why", "studio", "campus", "pricing", "security", "cta"],
    primary: "#059669",
    primaryHover: "#047857",
    darkBand: "#064e3b",
    accent: "#14b8a6",
    softBg: "#ECFDF5",
    lightSwatch: "#ECFDF5",
    darkSwatch: "#041c17",
  },
  {
    id: "crimson-heritage",
    name: "Crimson Heritage",
    tagline: "Story-first editorial flow & warm gold",
    layoutLabel: "Story First",
    heroLayout: "reverse-split",
    sectionOrder: ["campus", "why", "studio", "trust", "carousel", "security", "pricing", "cta"],
    primary: "#dc2626",
    primaryHover: "#b91c1c",
    darkBand: "#4c0d1d",
    accent: "#f59e0b",
    softBg: "#FEF2F2",
    lightSwatch: "#FFF5F5",
    darkSwatch: "#1c070d",
  },
  {
    id: "sunset-amber",
    name: "Sunset Amber",
    tagline: "Conversion-led layout with Pricing early",
    layoutLabel: "Pricing First",
    heroLayout: "centered-editorial",
    sectionOrder: ["trust", "pricing", "studio", "why", "carousel", "campus", "security", "cta"],
    primary: "#ea580c",
    primaryHover: "#c2410c",
    darkBand: "#4a1d0a",
    accent: "#f59e0b",
    softBg: "#FFF7ED",
    lightSwatch: "#FFF7ED",
    darkSwatch: "#1c0d06",
  },
  {
    id: "midnight-teal",
    name: "Midnight Teal",
    tagline: "Compact hero spotlighting Automation Studio",
    layoutLabel: "Studio First",
    heroLayout: "executive-compact",
    sectionOrder: ["studio", "security", "carousel", "campus", "why", "trust", "pricing", "cta"],
    primary: "#0d9488",
    primaryHover: "#0f766e",
    darkBand: "#0b2e36",
    accent: "#22d3ee",
    softBg: "#F0FDFA",
    lightSwatch: "#F0FDFA",
    darkSwatch: "#06171c",
  },
  {
    id: "rose-berry",
    name: "Rose Berry",
    tagline: "Magazine flow leading with Why & Stories",
    layoutLabel: "Magazine Flow",
    heroLayout: "bento-showcase",
    sectionOrder: ["why", "campus", "carousel", "studio", "trust", "pricing", "security", "cta"],
    primary: "#e11d48",
    primaryHover: "#be123c",
    darkBand: "#3b0d2b",
    accent: "#ec4899",
    softBg: "#FFF1F2",
    lightSwatch: "#FFF1F2",
    darkSwatch: "#1a0714",
  },
  {
    id: "graphite-slate",
    name: "Graphite Slate",
    tagline: "Executive minimal with Security & Pricing up top",
    layoutLabel: "Executive",
    heroLayout: "executive-compact",
    sectionOrder: ["security", "pricing", "trust", "studio", "carousel", "campus", "why", "cta"],
    primary: "#4f46e5",
    primaryHover: "#4338ca",
    darkBand: "#0f172a",
    accent: "#6366f1",
    softBg: "#F1F5F9",
    lightSwatch: "#F1F5F9",
    darkSwatch: "#050914",
  },
  {
    id: "aurora-cobalt",
    name: "Aurora Cobalt",
    tagline: "Reverse split hero flowing into Timeline",
    layoutLabel: "Reverse Split",
    heroLayout: "reverse-split",
    sectionOrder: ["trust", "campus", "studio", "carousel", "security", "why", "pricing", "cta"],
    primary: "#1d4ed8",
    primaryHover: "#1e40af",
    darkBand: "#172554",
    accent: "#0891b2",
    softBg: "#DBEAFE",
    lightSwatch: "#EFF6FF",
    darkSwatch: "#050d21",
  },
  {
    id: "forest-sage",
    name: "Forest Sage",
    tagline: "Calm centered academy showcasing features first",
    layoutLabel: "Calm Academy",
    heroLayout: "centered-editorial",
    sectionOrder: ["why", "carousel", "trust", "studio", "campus", "security", "pricing", "cta"],
    primary: "#15803d",
    primaryHover: "#166534",
    darkBand: "#14532d",
    accent: "#0d9488",
    softBg: "#DCFCE7",
    lightSwatch: "#F0FDF4",
    darkSwatch: "#061b0e",
  },
  {
    id: "plum-noir",
    name: "Plum Noir",
    tagline: "Product theater with Carousel right below hero",
    layoutLabel: "Dark Theater",
    heroLayout: "classic-split",
    sectionOrder: ["carousel", "studio", "security", "campus", "why", "trust", "pricing", "cta"],
    primary: "#7e22ce",
    primaryHover: "#6b21a8",
    darkBand: "#2e1065",
    accent: "#f472b6",
    softBg: "#F3E8FF",
    lightSwatch: "#FAF5FF",
    darkSwatch: "#10051f",
  },
  {
    id: "saffron-india",
    name: "Saffron India",
    tagline: "India K-12 hub leading with DPDP & Trust",
    layoutLabel: "India K-12",
    heroLayout: "bento-showcase",
    sectionOrder: ["security", "trust", "why", "studio", "campus", "carousel", "pricing", "cta"],
    primary: "#d97706",
    primaryHover: "#b45309",
    darkBand: "#1e3a8a",
    accent: "#f59e0b",
    softBg: "#FEF3C7",
    lightSwatch: "#FFFBEB",
    darkSwatch: "#091533",
  },
];

export const WEBSITE_THEME_IDS: readonly WebsiteThemeId[] = WEBSITE_THEMES.map((t) => t.id);

export function getWebsiteThemePreset(themeId: WebsiteThemeId | string | undefined): WebsiteThemePreset {
  return WEBSITE_THEMES.find((t) => t.id === themeId) ?? WEBSITE_THEMES[0]!;
}

export interface WebsitePublicConfig {
  showLoginOnWebsite: boolean;
  showRegisterOnWebsite: boolean;
  websiteTheme: WebsiteThemeId;
}

/**
 * Default public website configuration:
 * - Login & Register/Onboarding buttons are DISABLED/HIDDEN on the website
 *   until explicitly turned ON inside Company Admin Panel -> Plans -> Settings.
 * - Theme defaults to ScholoNix signature Royal Violet (classic split layout).
 */
export const DEFAULT_WEBSITE_CONFIG: WebsitePublicConfig = {
  showLoginOnWebsite: false,
  showRegisterOnWebsite: false,
  websiteTheme: "scholonix-royal",
};

export function isWebsiteThemeId(value: unknown): value is WebsiteThemeId {
  return (
    typeof value === "string" &&
    (WEBSITE_THEME_IDS as readonly string[]).includes(value)
  );
}

export function normalizeWebsiteConfig(raw: unknown): WebsitePublicConfig {
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    showLoginOnWebsite:
      typeof src.showLoginOnWebsite === "boolean"
        ? src.showLoginOnWebsite
        : DEFAULT_WEBSITE_CONFIG.showLoginOnWebsite,
    showRegisterOnWebsite:
      typeof src.showRegisterOnWebsite === "boolean"
        ? src.showRegisterOnWebsite
        : DEFAULT_WEBSITE_CONFIG.showRegisterOnWebsite,
    websiteTheme: isWebsiteThemeId(src.websiteTheme)
      ? src.websiteTheme
      : DEFAULT_WEBSITE_CONFIG.websiteTheme,
  };
}
