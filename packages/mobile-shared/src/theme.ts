/**
 * Canonical ScholoNix SaaS & Mobile Design Tokens.
 * Ensures Light/Dark parity and >= 4.5:1 WCAG 2.2 AA text contrast across both themes.
 */
export type ResolvedThemeMode = "light" | "dark";

export interface ScholoNixThemeColors {
  mode: ResolvedThemeMode;
  background: string;
  backgroundSecondary: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  brandPrimary: string;
  brandAccent: string;
  brandOnPrimary: string;
  brandSoftBg: string;
  brandSoftBorder: string;
  successText: string;
  successBg: string;
  warningText: string;
  warningBg: string;
  dangerText: string;
  dangerBg: string;
  dangerSolidBg: string;
  dangerOnSolid: string;
  infoText: string;
  infoBg: string;
  tabBarBg: string;
  tabBarBorder: string;
  skeletonBase: string;
}

export const LIGHT_THEME: ScholoNixThemeColors = {
  mode: "light",
  background: "#F8FAFC",
  backgroundSecondary: "#F1F5F9",
  surface: "#FFFFFF",
  surfaceElevated: "#F5F7FD",
  border: "#E2E8F0",
  borderStrong: "#CBD5E1",
  textPrimary: "#0F172A",
  textSecondary: "#334155",
  textMuted: "#475569",
  brandPrimary: "#6D28D9",
  brandAccent: "#7C3AED",
  brandOnPrimary: "#FFFFFF",
  brandSoftBg: "#F3E8FF",
  brandSoftBorder: "#DDD6FE",
  successText: "#047857",
  successBg: "#ECFDF5",
  warningText: "#B45309",
  warningBg: "#FFFBEB",
  dangerText: "#DC2626",
  dangerBg: "#FEF2F2",
  dangerSolidBg: "#DC2626",
  dangerOnSolid: "#FFFFFF",
  infoText: "#0369A1",
  infoBg: "#F0F9FF",
  tabBarBg: "#FFFFFF",
  tabBarBorder: "#E2E8F0",
  skeletonBase: "#E2E8F0",
};

export const DARK_THEME: ScholoNixThemeColors = {
  mode: "dark",
  background: "#0B0F24",
  backgroundSecondary: "#10122A",
  surface: "#141731",
  surfaceElevated: "#1E1B4B",
  border: "#272B4D",
  borderStrong: "#3F4577",
  textPrimary: "#F8FAFC",
  textSecondary: "#CBD5E1",
  textMuted: "#94A3B8",
  brandPrimary: "#6D28D9",
  brandAccent: "#A78BFA",
  brandOnPrimary: "#FFFFFF",
  brandSoftBg: "#1E1B4B",
  brandSoftBorder: "#4C1D95",
  successText: "#34D399",
  successBg: "#064E3B",
  warningText: "#FBBF24",
  warningBg: "#451A03",
  dangerText: "#FCA5A5",
  dangerBg: "#450A0A",
  dangerSolidBg: "#DC2626",
  dangerOnSolid: "#FFFFFF",
  infoText: "#38BDF8",
  infoBg: "#0C4A6E",
  tabBarBg: "#10122A",
  tabBarBorder: "#272B4D",
  skeletonBase: "#1E2246",
};

export function getThemeColors(mode: ResolvedThemeMode): ScholoNixThemeColors {
  return mode === "dark" ? DARK_THEME : LIGHT_THEME;
}

export const GRADIENTS = {
  primaryVioletBlue: ["#7C3AED", "#3B82F6"] as const,
  heroVioletCyan: ["#4C1D95", "#0EA5E9"] as const,
  darkBackdrop: ["#0B0F24", "#111827"] as const,
  onboardingDarkBackdrop: ["#080B63", "#1535D9", "#080B63"] as const,
  onboardingLightBackdrop: ["#F8FAFC", "#EEF2FF", "#F5F3FF"] as const,
  onboardingCta: ["#A52BFF", "#6815F5", "#075BFF"] as const,
};

export interface OnboardingThemeTokens {
  backdropGradient: readonly [string, string, string];
  ctaGradient: readonly [string, string, string];
  ctaText: string;
  headlineText: string;
  subtitleText: string;
  bodyText: string;
  skipText: string;
  glassCardBg: string;
  glassCardBorder: string;
  glassTileBg: string;
  glassTileBorder: string;
  glassRowBg: string;
  glassRowBorder: string;
  tileLabel: string;
  tileIcon: string;
  dotActive: string;
  dotInactive: string;
  waveTopStart: string;
  waveTopEnd: string;
  waveBottomStart: string;
  waveBottomMid: string;
  waveBottomEnd: string;
  ambientRingBorder: string;
  checkBadgeColors: readonly [string, string];
  emblemPrimary: string;
  emblemAccent: string;
}

export function getOnboardingThemeTokens(mode: ResolvedThemeMode): OnboardingThemeTokens {
  if (mode === "dark") {
    return {
      backdropGradient: GRADIENTS.onboardingDarkBackdrop,
      ctaGradient: GRADIENTS.onboardingCta,
      ctaText: "#FFFFFF",
      headlineText: "#FFFFFF",
      subtitleText: "#DFE0FF",
      bodyText: "#FFFFFF",
      skipText: "#DFE0FF",
      glassCardBg: "rgba(165, 43, 255, 0.24)",
      glassCardBorder: "rgba(255, 255, 255, 0.40)",
      glassTileBg: "rgba(84, 22, 198, 0.80)",
      glassTileBorder: "rgba(255, 255, 255, 0.35)",
      glassRowBg: "rgba(165, 43, 255, 0.22)",
      glassRowBorder: "rgba(255, 255, 255, 0.18)",
      tileLabel: "#FFFFFF",
      tileIcon: "#FFFFFF",
      dotActive: "#FFFFFF",
      dotInactive: "rgba(158, 164, 251, 0.45)",
      waveTopStart: "#6815F5",
      waveTopEnd: "#E83CFF",
      waveBottomStart: "#E83CFF",
      waveBottomMid: "#00D9FF",
      waveBottomEnd: "#FFFFFF",
      ambientRingBorder: "rgba(232, 60, 255, 0.35)",
      checkBadgeColors: ["#E83CFF", "#6815F5"],
      emblemPrimary: "#FFFFFF",
      emblemAccent: "#D2B8FF",
    };
  }

  return {
    backdropGradient: GRADIENTS.onboardingLightBackdrop,
    ctaGradient: ["#7C3AED", "#6D28D9", "#1D4ED8"],
    ctaText: "#FFFFFF",
    headlineText: "#080B63",
    subtitleText: "#312E81",
    bodyText: "#334155",
    skipText: "#4338CA",
    glassCardBg: "rgba(255, 255, 255, 0.88)",
    glassCardBorder: "rgba(109, 40, 217, 0.24)",
    glassTileBg: "rgba(255, 255, 255, 0.94)",
    glassTileBorder: "rgba(109, 40, 217, 0.22)",
    glassRowBg: "rgba(109, 40, 217, 0.08)",
    glassRowBorder: "rgba(109, 40, 217, 0.16)",
    tileLabel: "#080B63",
    tileIcon: "#6D28D9",
    dotActive: "#6D28D9",
    dotInactive: "rgba(109, 40, 217, 0.28)",
    waveTopStart: "#6D28D9",
    waveTopEnd: "#A52BFF",
    waveBottomStart: "#7C3AED",
    waveBottomMid: "#0EA5E9",
    waveBottomEnd: "#1535D9",
    ambientRingBorder: "rgba(109, 40, 217, 0.24)",
    checkBadgeColors: ["#A52BFF", "#6815F5"],
    emblemPrimary: "#6D28D9",
    emblemAccent: "#1535D9",
  };
}

export interface LoginThemeTokens extends OnboardingThemeTokens {
  segmentedBg: string;
  segmentedBorder: string;
  segmentedActiveColors: readonly [string, string, string];
  segmentedActiveText: string;
  segmentedInactiveText: string;
  inputBg: string;
  inputBorder: string;
  inputFocusBorder: string;
  inputText: string;
  inputPlaceholder: string;
  inputIcon: string;
  loginCtaGradient: readonly [string, string, string, string];
  feedbackErrorBg: string;
  feedbackErrorBorder: string;
  feedbackErrorText: string;
  feedbackSuccessBg: string;
  feedbackSuccessBorder: string;
  feedbackSuccessText: string;
  landscapeGroundStart: string;
  landscapeGroundEnd: string;
  buildingMainStart: string;
  buildingMainEnd: string;
  buildingSideStart: string;
  buildingSideEnd: string;
  buildingWindowFill: string;
  cloudFill: string;
}

export function getLoginThemeTokens(mode: ResolvedThemeMode): LoginThemeTokens {
  const base = getOnboardingThemeTokens(mode);
  if (mode === "dark") {
    return {
      ...base,
      segmentedBg: "rgba(8, 11, 99, 0.42)",
      segmentedBorder: "rgba(255, 255, 255, 0.24)",
      segmentedActiveColors: ["#FFFFFF", "#E8DDFF", "#C9B2FF"],
      segmentedActiveText: "#080B63",
      segmentedInactiveText: "#FFFFFF",
      inputBg: "rgba(21, 53, 217, 0.28)",
      inputBorder: "rgba(255, 255, 255, 0.28)",
      inputFocusBorder: "#00D9FF",
      inputText: "#FFFFFF",
      inputPlaceholder: "rgba(223, 224, 255, 0.78)",
      inputIcon: "rgba(255, 255, 255, 0.90)",
      loginCtaGradient: ["#E83CFF", "#A52BFF", "#075BFF", "#00D9FF"],
      feedbackErrorBg: "rgba(232, 60, 255, 0.25)",
      feedbackErrorBorder: "rgba(232, 60, 255, 0.65)",
      feedbackErrorText: "#FFFFFF",
      feedbackSuccessBg: "rgba(0, 217, 255, 0.20)",
      feedbackSuccessBorder: "rgba(0, 217, 255, 0.55)",
      feedbackSuccessText: "#FFFFFF",
      landscapeGroundStart: "#6815F5",
      landscapeGroundEnd: "#075BFF",
      buildingMainStart: "#FFFFFF",
      buildingMainEnd: "#C8B6FF",
      buildingSideStart: "#EFEAFF",
      buildingSideEnd: "#A88EFF",
      buildingWindowFill: "#1535D9",
      cloudFill: "rgba(255, 255, 255, 0.16)",
    };
  }

  return {
    ...base,
    segmentedBg: "rgba(109, 40, 217, 0.09)",
    segmentedBorder: "rgba(109, 40, 217, 0.20)",
    segmentedActiveColors: ["#7C3AED", "#6D28D9", "#1535D9"],
    segmentedActiveText: "#FFFFFF",
    segmentedInactiveText: "#1E1B4B",
    inputBg: "rgba(255, 255, 255, 0.92)",
    inputBorder: "rgba(109, 40, 217, 0.24)",
    inputFocusBorder: "#6D28D9",
    inputText: "#0F172A",
    inputPlaceholder: "#475569",
    inputIcon: "#4338CA",
    loginCtaGradient: ["#A52BFF", "#6D28D9", "#1535D9", "#075BFF"],
    feedbackErrorBg: "#FEF2F2",
    feedbackErrorBorder: "#DC2626",
    feedbackErrorText: "#991B1B",
    feedbackSuccessBg: "#ECFDF5",
    feedbackSuccessBorder: "#047857",
    feedbackSuccessText: "#065F46",
    landscapeGroundStart: "#C4B5FD",
    landscapeGroundEnd: "#93C5FD",
    buildingMainStart: "#6D28D9",
    buildingMainEnd: "#1535D9",
    buildingSideStart: "#7C3AED",
    buildingSideEnd: "#2563EB",
    buildingWindowFill: "#EEF2FF",
    cloudFill: "rgba(109, 40, 217, 0.12)",
  };
}

export interface ParentDashboardThemeTokens {
  mode: ResolvedThemeMode;
  canvasGradient: readonly [string, string, string];
  headerGradient: readonly [string, string, string];
  cardBg: string;
  cardBorder: string;
  glassCardBg: string;
  glassCardBorder: string;
  textPrimary: string;
  textMuted: string;
  paidText: string;
  dueText: string;
  presentBg: string;
  presentText: string;
  navBg: string;
  navBorder: string;
  navInactiveText: string;
  navActiveColors: readonly [string, string, string];
  drawerBg: string;
  drawerText: string;
  drawerSurfaceGradient: readonly [string, string];
  drawerWaveFill: string;
  drawerSeparator: string;
  drawerIcon: string;
  drawerChevron: string;
  drawerSecondaryBg: string;
  drawerSecondaryBorder: string;
  drawerLogoutGradient: readonly [string, string];
  drawerLogoutBorder: string;
  drawerLogoutText: string;
  drawerFooterBg: string;
  tileGradients: {
    attendance: readonly [string, string];
    results: readonly [string, string];
    fees: readonly [string, string];
    homework: readonly [string, string];
    events: readonly [string, string];
    study: readonly [string, string];
    transport: readonly [string, string];
    notices: readonly [string, string];
  };
  tileIcons: {
    attendance: string;
    results: string;
    fees: string;
    homework: string;
    events: string;
    study: string;
    transport: string;
    notices: string;
  };
  tileText: string;
  tileBorder: string;
}

export function getParentDashboardTokens(mode: ResolvedThemeMode): ParentDashboardThemeTokens {
  if (mode === "dark") {
    return {
      mode: "dark",
      canvasGradient: ["#080B24", "#0D1138", "#0B0F2E"],
      headerGradient: ["#080B63", "#1535D9", "#6815F5"],
      cardBg: "rgba(20, 23, 49, 0.94)",
      cardBorder: "#272B4D",
      glassCardBg: "rgba(24, 28, 66, 0.92)",
      glassCardBorder: "#39407A",
      textPrimary: "#F8FAFC",
      textMuted: "#CBD5E1",
      paidText: "#34D399",
      dueText: "#FCA5A5",
      presentBg: "#064E3B",
      presentText: "#34D399",
      navBg: "rgba(20, 23, 49, 0.96)",
      navBorder: "#2E3363",
      navInactiveText: "#CBD5E1",
      navActiveColors: ["#A52BFF", "#6815F5", "#1535D9"],
      drawerBg: "#11142D",
      drawerText: "#F8FAFC",
      drawerSurfaceGradient: ["#11142D", "#0B0E24"],
      drawerWaveFill: "#11142D",
      drawerSeparator: "rgba(139, 166, 255, 0.14)",
      drawerIcon: "#A78BFA",
      drawerChevron: "#94A3B8",
      drawerSecondaryBg: "rgba(20, 24, 58, 0.92)",
      drawerSecondaryBorder: "#2E356B",
      drawerLogoutGradient: ["#3B1120", "#2A0E1B"],
      drawerLogoutBorder: "rgba(248, 113, 113, 0.35)",
      drawerLogoutText: "#FCA5A5",
      drawerFooterBg: "rgba(11, 14, 36, 0.96)",
      tileGradients: {
        attendance: ["rgba(104, 21, 245, 0.30)", "rgba(84, 22, 198, 0.22)"],
        results: ["rgba(7, 91, 255, 0.30)", "rgba(21, 53, 217, 0.22)"],
        fees: ["rgba(220, 38, 38, 0.28)", "rgba(153, 27, 27, 0.22)"],
        homework: ["rgba(165, 43, 255, 0.28)", "rgba(104, 21, 245, 0.22)"],
        events: ["rgba(14, 165, 233, 0.28)", "rgba(3, 105, 161, 0.22)"],
        study: ["rgba(21, 53, 217, 0.30)", "rgba(30, 27, 75, 0.28)"],
        transport: ["rgba(16, 185, 129, 0.26)", "rgba(6, 78, 59, 0.24)"],
        notices: ["rgba(232, 60, 255, 0.26)", "rgba(157, 23, 77, 0.22)"],
      },
      tileIcons: {
        attendance: "#C4B5FD",
        results: "#60A5FA",
        fees: "#FCA5A5",
        homework: "#E879F9",
        events: "#38BDF8",
        study: "#93C5FD",
        transport: "#34D399",
        notices: "#F472B6",
      },
      tileText: "#F8FAFC",
      tileBorder: "#32386E",
    };
  }

  return {
    mode: "light",
    canvasGradient: ["#ECEBFF", "#F1EFFF", "#E8ECFF"],
    headerGradient: ["#080B63", "#1535D9", "#6815F5"],
    cardBg: "#FFFFFF",
    cardBorder: "#E2E8F0",
    glassCardBg: "rgba(255, 255, 255, 0.94)",
    glassCardBorder: "#FFFFFF",
    textPrimary: "#080B63",
    textMuted: "#393E8D",
    paidText: "#15803D",
    dueText: "#DC2626",
    presentBg: "#DCFCE7",
    presentText: "#15803D",
    navBg: "rgba(255, 255, 255, 0.96)",
    navBorder: "#E2E8F0",
    navInactiveText: "#080B63",
    navActiveColors: ["#A52BFF", "#6815F5", "#1535D9"],
    drawerBg: "#FFFFFF",
    drawerText: "#080B63",
    drawerSurfaceGradient: ["#FFFFFF", "#F7F5FF"],
    drawerWaveFill: "#FFFFFF",
    drawerSeparator: "rgba(104, 21, 245, 0.10)",
    drawerIcon: "#6815F5",
    drawerChevron: "rgba(8, 11, 99, 0.68)",
    drawerSecondaryBg: "rgba(255, 255, 255, 0.92)",
    drawerSecondaryBorder: "rgba(182, 156, 255, 0.35)",
    drawerLogoutGradient: ["#FFEAF0", "#FFF4F7"],
    drawerLogoutBorder: "rgba(185, 28, 28, 0.16)",
    drawerLogoutText: "#B91C1C",
    drawerFooterBg: "rgba(247, 245, 255, 0.94)",
    tileGradients: {
      attendance: ["#F3EDFF", "#E7DCFF"],
      results: ["#EBF5FF", "#D9ECFF"],
      fees: ["#FFF1EE", "#FFE0DA"],
      homework: ["#F5ECFF", "#E8D9FF"],
      events: ["#E8F8FF", "#D4F0FF"],
      study: ["#ECEEFF", "#DCE1FF"],
      transport: ["#EAFAF1", "#D3F4E2"],
      notices: ["#FFEFF7", "#FFD9EC"],
    },
    tileIcons: {
      attendance: "#6815F5",
      results: "#075BFF",
      fees: "#DC2626",
      homework: "#9333EA",
      events: "#0284C7",
      study: "#1535D9",
      transport: "#047857",
      notices: "#DB2777",
    },
    tileText: "#080B63",
    tileBorder: "#FFFFFF",
  };
}

export interface NotificationsThemeTokens {
  mode: ResolvedThemeMode;
  canvasGradient: readonly [string, string, string];
  headerGradient: readonly [string, string, string];
  filterGlassBg: string;
  filterGlassBorder: string;
  filterActiveGradient: readonly [string, string, string];
  filterInactiveText: string;
  cardUnreadBg: string;
  cardUnreadBorder: string;
  cardReadBg: string;
  cardReadBorder: string;
  textPrimary: string;
  textMuted: string;
  unreadDot: string;
  modalAccentText: string;
  iconBoxes: {
    events: { bg: string; fg: string };
    fees: { bg: string; fg: string };
    academic: { bg: string; fg: string };
    results: { bg: string; fg: string };
    other: { bg: string; fg: string };
  };
}

export function getNotificationsThemeTokens(mode: ResolvedThemeMode): NotificationsThemeTokens {
  if (mode === "dark") {
    return {
      mode: "dark",
      canvasGradient: ["#080B24", "#0D1138", "#0B0F2E"],
      headerGradient: ["#080B63", "#1535D9", "#6815F5"],
      filterGlassBg: "rgba(20, 23, 49, 0.92)",
      filterGlassBorder: "#2E356B",
      filterActiveGradient: ["#A52BFF", "#6815F5", "#1535D9"],
      filterInactiveText: "#E2E8F0",
      cardUnreadBg: "#141731",
      cardUnreadBorder: "rgba(165, 43, 255, 0.42)",
      cardReadBg: "#10132A",
      cardReadBorder: "#272B4D",
      textPrimary: "#F8FAFC",
      textMuted: "#CBD5E1",
      unreadDot: "#A855F7",
      modalAccentText: "#C4B5FD",
      iconBoxes: {
        events: { bg: "#2E1065", fg: "#DDD6FE" },
        fees: { bg: "#064E3B", fg: "#6EE7B7" },
        academic: { bg: "#0C4A6E", fg: "#7DD3FC" },
        results: { bg: "#78350F", fg: "#FDE68A" },
        other: { bg: "#831843", fg: "#F9A8D4" },
      },
    };
  }

  return {
    mode: "light",
    canvasGradient: ["#ECEBFF", "#F1EFFF", "#E8ECFF"],
    headerGradient: ["#080B63", "#1535D9", "#6815F5"],
    filterGlassBg: "rgba(255, 255, 255, 0.92)",
    filterGlassBorder: "#FFFFFF",
    filterActiveGradient: ["#A52BFF", "#6815F5", "#1535D9"],
    filterInactiveText: "#080B63",
    cardUnreadBg: "#FFFFFF",
    cardUnreadBorder: "rgba(104, 21, 245, 0.16)",
    cardReadBg: "#F7F7FF",
    cardReadBorder: "#FFFFFF",
    textPrimary: "#080B63",
    textMuted: "#393E8D",
    unreadDot: "#6815F5",
    modalAccentText: "#6815F5",
    iconBoxes: {
      events: { bg: "#EFE8FF", fg: "#6815F5" },
      fees: { bg: "#DCFCE7", fg: "#15803D" },
      academic: { bg: "#E0F2FE", fg: "#0369A1" },
      results: { bg: "#FEF3C7", fg: "#B45309" },
      other: { bg: "#FCE7F3", fg: "#BE185D" },
    },
  };
}

export interface AttendanceStatusTone {
  bg: string;
  fg: string;
  border: string;
}

export interface AttendanceThemeTokens {
  mode: ResolvedThemeMode;
  canvasGradient: readonly [string, string, string];
  headerGradient: readonly [string, string, string];
  cardBg: string;
  cardBorder: string;
  glassCardBg: string;
  glassCardBorder: string;
  divider: string;
  textPrimary: string;
  textAccent: string;
  textMuted: string;
  activeTabGradient: readonly [string, string, string];
  donutTrack: string;
  donutPresent: string;
  donutAbsent: string;
  donutLeave: string;
  dotPresent: string;
  dotAbsent: string;
  dotLeave: string;
  dotTotal: string;
  bannerGoodGradient: readonly [string, string];
  bannerGoodBorder: string;
  bannerGoodIcon: string;
  bannerWarnGradient: readonly [string, string];
  bannerWarnBorder: string;
  bannerWarnIcon: string;
  pillPresent: AttendanceStatusTone;
  pillAbsent: AttendanceStatusTone;
  pillLeave: AttendanceStatusTone;
  pillHoliday: AttendanceStatusTone;
  pillWeekend: AttendanceStatusTone;
  pillNotWorking: AttendanceStatusTone;
  calArrowBtn: AttendanceStatusTone;
  weekDefaultPill: { bg: string; fg: string };
  weekWeekendPill: { bg: string; fg: string };
  cellPresent: AttendanceStatusTone;
  cellAbsent: AttendanceStatusTone;
  cellLeave: AttendanceStatusTone;
  cellNotWorking: AttendanceStatusTone;
  cellNotWorkingWeekend: AttendanceStatusTone;
  barTrackBg: string;
}

export function getAttendanceThemeTokens(mode: ResolvedThemeMode): AttendanceThemeTokens {
  if (mode === "dark") {
    return {
      mode: "dark",
      canvasGradient: ["#080B24", "#0D1138", "#0B0F2E"],
      headerGradient: ["#080B63", "#1535D9", "#6815F5"],
      cardBg: "#141731",
      cardBorder: "#272B4D",
      glassCardBg: "rgba(24, 28, 66, 0.94)",
      glassCardBorder: "#39407A",
      divider: "rgba(148, 163, 184, 0.16)",
      textPrimary: "#F8FAFC",
      textAccent: "#93C5FD",
      textMuted: "#CBD5E1",
      activeTabGradient: ["#8B2BFF", "#6815F5", "#1535D9"],
      donutTrack: "#272B4D",
      donutPresent: "#22C55E",
      donutAbsent: "#FB7185",
      donutLeave: "#FBBF24",
      dotPresent: "#22C55E",
      dotAbsent: "#FB7185",
      dotLeave: "#FBBF24",
      dotTotal: "#A78BFA",
      bannerGoodGradient: ["#052E16", "#064E3B"],
      bannerGoodBorder: "rgba(52, 211, 153, 0.25)",
      bannerGoodIcon: "#4ADE80",
      bannerWarnGradient: ["#451A03", "#78350F"],
      bannerWarnBorder: "rgba(251, 191, 36, 0.28)",
      bannerWarnIcon: "#FBBF24",
      pillPresent: { bg: "#064E3B", fg: "#6EE7B7", border: "#059669" },
      pillAbsent: { bg: "#7F1D1D", fg: "#FCA5A5", border: "#DC2626" },
      pillLeave: { bg: "#78350F", fg: "#FDE68A", border: "#D97706" },
      pillHoliday: { bg: "#1E1B4B", fg: "#C7D2FE", border: "#4338CA" },
      pillWeekend: { bg: "#161938", fg: "#94A3B8", border: "#2E3363" },
      pillNotWorking: { bg: "#1E1B4B", fg: "#C7D2FE", border: "#4338CA" },
      calArrowBtn: { bg: "#1E2352", fg: "#93C5FD", border: "#323A78" },
      weekDefaultPill: { bg: "#1E2352", fg: "#C7D2FE" },
      weekWeekendPill: { bg: "#4C1D3D", fg: "#F9A8D4" },
      cellPresent: { bg: "#052E16", fg: "#6EE7B7", border: "#065F46" },
      cellAbsent: { bg: "#450A0A", fg: "#FCA5A5", border: "#7F1D1D" },
      cellLeave: { bg: "#451A03", fg: "#FDE68A", border: "#78350F" },
      cellNotWorking: { bg: "#181C42", fg: "#C7D2FE", border: "#2D336B" },
      cellNotWorkingWeekend: { bg: "#2B1433", fg: "#F9A8D4", border: "#502159" },
      barTrackBg: "rgba(148, 163, 184, 0.18)",
    };
  }

  return {
    mode: "light",
    canvasGradient: ["#ECEBFF", "#F1EFFF", "#E8ECFF"],
    headerGradient: ["#080B63", "#1535D9", "#6815F5"],
    cardBg: "#FFFFFF",
    cardBorder: "#E5E7EB",
    glassCardBg: "rgba(255, 255, 255, 0.94)",
    glassCardBorder: "#FFFFFF",
    divider: "rgba(8, 11, 99, 0.10)",
    textPrimary: "#080B63",
    textAccent: "#1535D9",
    textMuted: "#393E8D",
    activeTabGradient: ["#8B2BFF", "#6815F5", "#1535D9"],
    donutTrack: "#ECEBFF",
    donutPresent: "#22C55E",
    donutAbsent: "#FF5A6E",
    donutLeave: "#F59E0B",
    dotPresent: "#22C55E",
    dotAbsent: "#F43F5E",
    dotLeave: "#F59E0B",
    dotTotal: "#B69CFF",
    bannerGoodGradient: ["#E8F9EE", "#D3F4DF"],
    bannerGoodBorder: "rgba(22, 163, 74, 0.18)",
    bannerGoodIcon: "#16A34A",
    bannerWarnGradient: ["#FFF7E6", "#FFEBC2"],
    bannerWarnBorder: "rgba(217, 119, 6, 0.22)",
    bannerWarnIcon: "#B45309",
    pillPresent: { bg: "#DCFCE7", fg: "#15803D", border: "#86EFAC" },
    pillAbsent: { bg: "#FEE2E2", fg: "#B91C1C", border: "#FCA5A5" },
    pillLeave: { bg: "#FEF3C7", fg: "#B45309", border: "#FCD34D" },
    pillHoliday: { bg: "#ECEBFF", fg: "#393E8D", border: "#D5D2FF" },
    pillWeekend: { bg: "#F4F3FF", fg: "#4B5563", border: "#E5E7EB" },
    pillNotWorking: { bg: "#ECEBFF", fg: "#393E8D", border: "#D5D2FF" },
    calArrowBtn: { bg: "#EEF0FF", fg: "#1535D9", border: "rgba(21, 53, 217, 0.12)" },
    weekDefaultPill: { bg: "#EEF0FF", fg: "#080B63" },
    weekWeekendPill: { bg: "#FCE7F3", fg: "#9D174D" },
    cellPresent: { bg: "#E6F9ED", fg: "#15803D", border: "#DCFCE7" },
    cellAbsent: { bg: "#FEE2E2", fg: "#B91C1C", border: "#FECACA" },
    cellLeave: { bg: "#FEF3C7", fg: "#B45309", border: "#FDE68A" },
    cellNotWorking: { bg: "#F4F3FF", fg: "#4C3F91", border: "#ECEBFF" },
    cellNotWorkingWeekend: { bg: "#F9F5FF", fg: "#9D174D", border: "#F3E8FF" },
    barTrackBg: "rgba(8, 11, 99, 0.08)",
  };
}

export interface RecoveryThemeTokens extends LoginThemeTokens {
  otpBoxBg: string;
  otpBoxBorder: string;
  otpBoxFocusBg: string;
  otpBoxFocusBorder: string;
  otpBoxText: string;
  reqCardBg: string;
  reqCardBorder: string;
  reqDotMetBg: string;
  reqDotUnmetBg: string;
  reqDotInvalidBg: string;
  reqTextMet: string;
  reqTextUnmet: string;
  linkAccent: string;
}

export function getRecoveryThemeTokens(mode: ResolvedThemeMode): RecoveryThemeTokens {
  const base = getLoginThemeTokens(mode);
  if (mode === "dark") {
    return {
      ...base,
      otpBoxBg: "rgba(255, 255, 255, 0.08)",
      otpBoxBorder: "rgba(255, 255, 255, 0.30)",
      otpBoxFocusBg: "rgba(104, 21, 245, 0.42)",
      otpBoxFocusBorder: "#FFFFFF",
      otpBoxText: "#FFFFFF",
      reqCardBg: "rgba(21, 53, 217, 0.24)",
      reqCardBorder: "rgba(255, 255, 255, 0.24)",
      reqDotMetBg: "#A52BFF",
      reqDotUnmetBg: "rgba(223, 224, 255, 0.18)",
      reqDotInvalidBg: "rgba(220, 38, 38, 0.30)",
      reqTextMet: "#FFFFFF",
      reqTextUnmet: "#DFE0FF",
      linkAccent: "#67E8F9",
    };
  }

  return {
    ...base,
    otpBoxBg: "#FFFFFF",
    otpBoxBorder: "#C4B5FD",
    otpBoxFocusBg: "#F5F3FF",
    otpBoxFocusBorder: "#6815F5",
    otpBoxText: "#080B63",
    reqCardBg: "rgba(238, 242, 255, 0.90)",
    reqCardBorder: "#C4B5FD",
    reqDotMetBg: "#6815F5",
    reqDotUnmetBg: "#E2E8F0",
    reqDotInvalidBg: "#FEE2E2",
    reqTextMet: "#080B63",
    reqTextUnmet: "#393E8D",
    linkAccent: "#1535D9",
  };
}

export interface ProfileThemeTokens extends ParentDashboardThemeTokens {
  verifiedBg: string;
  verifiedText: string;
  editingBadgeBg: string;
  editingBadgeText: string;
  iconTilePurpleBg: string;
  iconTilePurpleFg: string;
  iconTileBlueBg: string;
  iconTileBlueFg: string;
  rowSepColor: string;
  editFieldBg: string;
  editFieldBorder: string;
  editFieldFocusBorder: string;
  editFieldText: string;
  editFieldPlaceholder: string;
  ctaGradient: readonly [string, string, string];
  logoutBg: string;
  logoutBorder: string;
  logoutText: string;
  switchTrackOn: string;
  switchTrackOff: string;
  switchThumb: string;
  accentCountText: string;
  modalBg: string;
}

export function getProfileThemeTokens(mode: ResolvedThemeMode): ProfileThemeTokens {
  const base = getParentDashboardTokens(mode);
  if (mode === "dark") {
    return {
      ...base,
      verifiedBg: "#064E3B",
      verifiedText: "#A7F3D0",
      editingBadgeBg: "#3B0764",
      editingBadgeText: "#E9D5FF",
      iconTilePurpleBg: "rgba(165, 43, 255, 0.24)",
      iconTilePurpleFg: "#E9D5FF",
      iconTileBlueBg: "rgba(0, 217, 255, 0.18)",
      iconTileBlueFg: "#67E8F9",
      rowSepColor: "rgba(223, 224, 255, 0.14)",
      editFieldBg: "#0C103A",
      editFieldBorder: "rgba(182, 156, 255, 0.35)",
      editFieldFocusBorder: "#00D9FF",
      editFieldText: "#FFFFFF",
      editFieldPlaceholder: "#94A3B8",
      ctaGradient: ["#A52BFF", "#6815F5", "#1535D9"],
      logoutBg: "#3F1221",
      logoutBorder: "rgba(252, 165, 165, 0.32)",
      logoutText: "#FECACA",
      switchTrackOn: "#A52BFF",
      switchTrackOff: "#334155",
      switchThumb: "#FFFFFF",
      accentCountText: "#67E8F9",
      modalBg: "#14184D",
    };
  }

  return {
    ...base,
    verifiedBg: "#DCFCE7",
    verifiedText: "#166534",
    editingBadgeBg: "#EDE9FE",
    editingBadgeText: "#5B21B6",
    iconTilePurpleBg: "rgba(104, 21, 245, 0.10)",
    iconTilePurpleFg: "#6815F5",
    iconTileBlueBg: "rgba(21, 53, 217, 0.10)",
    iconTileBlueFg: "#1535D9",
    rowSepColor: "rgba(104, 21, 245, 0.09)",
    editFieldBg: "#F4F3FF",
    editFieldBorder: "rgba(104, 21, 245, 0.25)",
    editFieldFocusBorder: "#6815F5",
    editFieldText: "#080B63",
    editFieldPlaceholder: "#64748B",
    ctaGradient: ["#A52BFF", "#6815F5", "#1535D9"],
    logoutBg: "#FFEAF0",
    logoutBorder: "rgba(185, 28, 28, 0.22)",
    logoutText: "#B91C1C",
    switchTrackOn: "#6815F5",
    switchTrackOff: "#CBD5E1",
    switchThumb: "#FFFFFF",
    accentCountText: "#1535D9",
    modalBg: "#FFFFFF",
  };
}

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const RADII = {
  button: 10,
  input: 10,
  card: 16,
  hero: 22,
  pill: 9999,
} as const;

export const BRAND_FONT_FAMILY = "Montserrat";
export const BRAND_FONT_BOLD = "Montserrat-Bold";

export const TYPOGRAPHY = {
  fontFamily: BRAND_FONT_FAMILY,
  fontBold: BRAND_FONT_BOLD,
  displaySize: 24,
  titleSize: 18,
  headingSize: 15,
  bodySize: 14,
  captionSize: 12,
  microSize: 11,
} as const;

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length !== 6) {
    throw new Error(`Expected 6-digit hex color, received '${hex}'`);
  }
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex).map((c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4),
  ) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Computes WCAG 2.2 contrast ratio between two hex colors (1 to 21).
 */
export function contrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = relativeLuminance(foregroundHex);
  const l2 = relativeLuminance(backgroundHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}
