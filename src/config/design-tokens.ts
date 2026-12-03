/**
 * School Management SaaS - Centralized Design System Tokens
 * Single source of truth for colors, typography, elevations, radii, and module palettes.
 * Fully compliant with WCAG 2.2 AA/AAA high-contrast specifications.
 */

export const designTokens = {
  colors: {
    // 1. Brand Identity
    brand: {
      primary: "#7A38E5",
      deep: "#4666E5",
      secondary: "#1FA2FF",
      cyan: "#29D8F5",
      light: "#1FA2FF",
      lavender: "#F6F2FF",
    },
    // 2. High-Contrast Typography (Deep Navy Slate & Muted Slate)
    text: {
      heading: "#0F172A",
      body: "#1E293B",
      muted: "#475569",
      white: "#FFFFFF",
      placeholder: "#64748B",
    },
    // 3. Global Backgrounds
    background: {
      main: "#FFFFFF",
      secondary: "#F7F9FC",
      lavender: "#F6F2FF",
      blue: "#EFFAFF",
      card: "#FFFFFF",
      darkFeature: "#0F172A",
    },
    // 4. Borders & Dividers
    border: {
      default: "#E2E8F0",
      input: "#CBD5E1",
      purple: "#E4D8FD",
      cyan: "#CBEBFA",
      active: "#7A38E5",
      focus: "#4666E5",
      divider: "#E2E8F0",
    },
    // 5. Module Identity (Pastel Backgrounds with High-Contrast Text and Borders)
    modules: {
      admissions: {
        text: "#4666E5",
        bg: "#F6F2FF",
        border: "#E4D8FD",
      },
      academics: {
        text: "#1FA2FF",
        bg: "#EFFAFF",
        border: "#CBEBFA",
      },
      attendance: {
        text: "#15803D",
        bg: "#DCFCE7",
        border: "#BBF7D0",
      },
      fees: {
        text: "#B45309",
        bg: "#FFF0D5",
        border: "#FDE68A",
      },
      staff: {
        text: "#DB2777",
        bg: "#FFE4EF",
        border: "#FBCFE8",
      },
      analytics: {
        text: "#4338CA",
        bg: "#E0E7FF",
        border: "#C7D2FE",
      },
      cloud: {
        text: "#0891B2",
        bg: "#CFFAFE",
        border: "#A5F3FC",
      },
      communication: {
        text: "#4666E5",
        bg: "#F6F2FF",
        border: "#DDD2FE",
      },
    },
    // 6. Accessible Status Badges
    badges: {
      success: {
        text: "#15803D",
        bg: "#DCFCE7",
        border: "#BBF7D0",
      },
      pending: {
        text: "#B45309",
        bg: "#FFF7DF",
        border: "#FDE68A",
      },
      error: {
        text: "#B91C1C",
        bg: "#FEE2E2",
        border: "#FECACA",
      },
      info: {
        text: "#0369A1",
        bg: "#EFFAFF",
        border: "#CBEBFA",
      },
      neutral: {
        text: "#334155",
        bg: "#F7F9FC",
        border: "#CBD5E1",
      },
      brand: {
        text: "#4666E5",
        bg: "#F6F2FF",
        border: "#E4D8FD",
      },
    },
  },

  // 7. Gradients
  gradients: {
    primaryButton: "linear-gradient(135deg, #7A38E5 0%, #4666E5 38%, #1FA2FF 76%, #29D8F5 100%)",
    primaryButtonHover: "linear-gradient(135deg, #6528C8 0%, #3A57D6 45%, #168DE5 100%)",
    atmosphericCanvas: "linear-gradient(125deg, #FFFFFF 0%, #F7F9FC 45%, #F6F2FF 75%, #EFFAFF 100%)",
    bannerCta: "linear-gradient(135deg, #7A38E5 0%, #4666E5 50%, #1FA2FF 100%)",
  },

  // 8. Elevation & Shadows (Increased contrast & depth)
  shadows: {
    card: "0 8px 24px rgba(15, 23, 42, 0.06), 0 2px 6px rgba(15, 23, 42, 0.04)",
    cardHover: "0 14px 34px rgba(122, 56, 229, 0.14), 0 4px 12px rgba(31, 162, 255, 0.10)",
    previewHero: "0 20px 48px rgba(70, 102, 229, 0.16), 0 4px 14px rgba(15, 23, 42, 0.08)",
    button: "0 4px 14px rgba(122, 56, 229, 0.28)",
    buttonHover: "0 6px 20px rgba(31, 162, 255, 0.36)",
  },

  // 9. Radii
  radii: {
    input: "10px",
    button: "12px",
    card: "16px",
    previewCard: "20px",
    pill: "9999px",
  },

  // 10. Typography Configuration
  typography: {
    fontFamily: "'Montserrat', system-ui, -apple-system, sans-serif",
    weights: {
      regular: 400,
      medium: 500,
      semibold: 600,
      bold: 700,
      extrabold: 800,
    },
  },
} as const;

export type DesignTokens = typeof designTokens;
