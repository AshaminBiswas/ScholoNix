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

export interface ExamCardThemePalette {
  gradient: readonly [string, string];
  border: string;
}

export interface ResultsThemeTokens {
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
  donutScoreGood: string;
  donutScoreWarn: string;
  miniCardBg: string;
  miniCardBorder: string;
  statsInnerBg: string;
  statsInnerBorder: string;
  tableHeaderBg: string;
  iconBoxBg: string;
  bannerGoodGradient: readonly [string, string];
  bannerGoodBorder: string;
  bannerGoodIcon: string;
  bannerWarnGradient: readonly [string, string];
  bannerWarnBorder: string;
  bannerWarnIcon: string;
  pillCompleted: AttendanceStatusTone;
  pillPending: AttendanceStatusTone;
  pillFailed: AttendanceStatusTone;
  examCardThemes: readonly [
    ExamCardThemePalette,
    ExamCardThemePalette,
    ExamCardThemePalette,
    ExamCardThemePalette,
  ];
  highCardGradient: readonly [string, string];
  highCardBorder: string;
  highBadgeBg: string;
  highBadgeFg: string;
  lowCardGradient: readonly [string, string];
  lowCardBorder: string;
  lowBadgeBg: string;
  lowBadgeFg: string;
  downloadPillGradient: readonly [string, string];
  downloadPillBorder: string;
  downloadPillText: string;
  barTrackBg: string;
}

export function getResultsThemeTokens(mode: ResolvedThemeMode): ResultsThemeTokens {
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
      donutScoreGood: "#22C55E",
      donutScoreWarn: "#FBBF24",
      miniCardBg: "#1B1F44",
      miniCardBorder: "#31376E",
      statsInnerBg: "rgba(15, 19, 46, 0.72)",
      statsInnerBorder: "#2B3263",
      tableHeaderBg: "rgba(148, 163, 184, 0.08)",
      iconBoxBg: "rgba(165, 43, 255, 0.16)",
      bannerGoodGradient: ["#052E16", "#064E3B"],
      bannerGoodBorder: "rgba(52, 211, 153, 0.25)",
      bannerGoodIcon: "#4ADE80",
      bannerWarnGradient: ["#451A03", "#78350F"],
      bannerWarnBorder: "rgba(251, 191, 36, 0.28)",
      bannerWarnIcon: "#FBBF24",
      pillCompleted: { bg: "#064E3B", fg: "#6EE7B7", border: "#059669" },
      pillPending: { bg: "#78350F", fg: "#FDE68A", border: "#D97706" },
      pillFailed: { bg: "#7F1D1D", fg: "#FCA5A5", border: "#DC2626" },
      examCardThemes: [
        { gradient: ["#1E1944", "#281D59"], border: "#3F327D" },
        { gradient: ["#15214D", "#1A2C63"], border: "#2D478C" },
        { gradient: ["#0D2E2A", "#113D37"], border: "#1E5E54" },
        { gradient: ["#2D163E", "#3B1A52"], border: "#5A2A78" },
      ],
      highCardGradient: ["#082B1E", "#0C3B28"],
      highCardBorder: "#165C40",
      highBadgeBg: "#064E3B",
      highBadgeFg: "#6EE7B7",
      lowCardGradient: ["#2D1538", "#3B1B4A"],
      lowCardBorder: "#59286E",
      lowBadgeBg: "#7F1D1D",
      lowBadgeFg: "#FCA5A5",
      downloadPillGradient: ["#1F1A4B", "#282266"],
      downloadPillBorder: "#4A3FB5",
      downloadPillText: "#DDD6FE",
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
    donutScoreGood: "#22C55E",
    donutScoreWarn: "#F59E0B",
    miniCardBg: "#F1EEFF",
    miniCardBorder: "rgba(104, 21, 245, 0.10)",
    statsInnerBg: "rgba(255, 255, 255, 0.78)",
    statsInnerBorder: "rgba(255, 255, 255, 0.92)",
    tableHeaderBg: "rgba(8, 11, 99, 0.04)",
    iconBoxBg: "rgba(255, 255, 255, 0.85)",
    bannerGoodGradient: ["#E8F9EE", "#D3F4DF"],
    bannerGoodBorder: "rgba(22, 163, 74, 0.18)",
    bannerGoodIcon: "#16A34A",
    bannerWarnGradient: ["#FFF7E6", "#FFEBC2"],
    bannerWarnBorder: "rgba(217, 119, 6, 0.22)",
    bannerWarnIcon: "#B45309",
    pillCompleted: { bg: "#DCFCE7", fg: "#15803D", border: "#86EFAC" },
    pillPending: { bg: "#FEF3C7", fg: "#B45309", border: "#FCD34D" },
    pillFailed: { bg: "#FEE2E2", fg: "#B91C1C", border: "#FCA5A5" },
    examCardThemes: [
      { gradient: ["#F6F2FF", "#ECE6FF"], border: "#FFFFFF" },
      { gradient: ["#F0F6FF", "#E3EEFF"], border: "#FFFFFF" },
      { gradient: ["#EFFBF4", "#E2F6EB"], border: "#FFFFFF" },
      { gradient: ["#FDF3FA", "#F5E8FF"], border: "#FFFFFF" },
    ],
    highCardGradient: ["#EFFBF4", "#E3F6EC"],
    highCardBorder: "#FFFFFF",
    highBadgeBg: "#DCFCE7",
    highBadgeFg: "#15803D",
    lowCardGradient: ["#FDF4FA", "#F7ECFF"],
    lowCardBorder: "#FFFFFF",
    lowBadgeBg: "#FEE2E2",
    lowBadgeFg: "#B91C1C",
    downloadPillGradient: ["#F4F1FF", "#E9E6FF"],
    downloadPillBorder: "rgba(104, 21, 245, 0.18)",
    downloadPillText: "#1535D9",
    barTrackBg: "rgba(8, 11, 99, 0.08)",
  };
}

export interface FeesThemeTokens {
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
  textPaid: string;
  textDue: string;
  activeTabGradient: readonly [string, string, string];
  donutTrack: string;
  donutPaid: string;
  viewProfileBg: string;
  viewProfileBorder: string;
  viewProfileFg: string;
  miniCardBg: string;
  miniCardBorder: string;
  tableHeaderBg: string;
  tableTotalBg: string;
  sumTotalGradient: readonly [string, string];
  sumTotalBorder: string;
  sumPaidGradient: readonly [string, string];
  sumPaidBorder: string;
  sumUnpaidGradient: readonly [string, string];
  sumUnpaidBorder: string;
  sumValueGradient: readonly [string, string];
  sumValueBorder: string;
  invStripBg: string;
  tilePurpleBg: string;
  tilePurpleFg: string;
  tileBlueBg: string;
  tileBlueFg: string;
  outlineBtnBg: string;
  outlineBtnBorder: string;
  outlineBtnFg: string;
  pillPaid: AttendanceStatusTone;
  pillPartial: AttendanceStatusTone;
  pillUnpaid: AttendanceStatusTone;
  pillRefunded: AttendanceStatusTone;
  modalBg: string;
  inputBg: string;
  inputBorder: string;
}

export function getFeesThemeTokens(mode: ResolvedThemeMode): FeesThemeTokens {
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
      textPaid: "#4ADE80",
      textDue: "#FCA5A5",
      activeTabGradient: ["#A52BFF", "#6815F5", "#1535D9"],
      donutTrack: "#272B4D",
      donutPaid: "#22C55E",
      viewProfileBg: "#1E2B58",
      viewProfileBorder: "rgba(147, 197, 253, 0.25)",
      viewProfileFg: "#93C5FD",
      miniCardBg: "#1B1F44",
      miniCardBorder: "#31376E",
      tableHeaderBg: "rgba(148, 163, 184, 0.08)",
      tableTotalBg: "#1A1E42",
      sumTotalGradient: ["#1F1A4B", "#282266"],
      sumTotalBorder: "#3F327D",
      sumPaidGradient: ["#082B1E", "#0C3B28"],
      sumPaidBorder: "#165C40",
      sumUnpaidGradient: ["#3A141D", "#4C1824"],
      sumUnpaidBorder: "#7F1D1D",
      sumValueGradient: ["#15214D", "#1A2C63"],
      sumValueBorder: "#2D478C",
      invStripBg: "#1B1F44",
      tilePurpleBg: "rgba(165, 43, 255, 0.18)",
      tilePurpleFg: "#D8B4FE",
      tileBlueBg: "rgba(0, 217, 255, 0.16)",
      tileBlueFg: "#67E8F9",
      outlineBtnBg: "#141731",
      outlineBtnBorder: "#4A3FB5",
      outlineBtnFg: "#C4B5FD",
      pillPaid: { bg: "#064E3B", fg: "#6EE7B7", border: "#059669" },
      pillPartial: { bg: "#78350F", fg: "#FDE68A", border: "#D97706" },
      pillUnpaid: { bg: "#7F1D1D", fg: "#FCA5A5", border: "#DC2626" },
      pillRefunded: { bg: "#1E3A8A", fg: "#BFDBFE", border: "#3B82F6" },
      modalBg: "#141731",
      inputBg: "#0C103A",
      inputBorder: "rgba(182, 156, 255, 0.32)",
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
    textPaid: "#15803D",
    textDue: "#B91C1C",
    activeTabGradient: ["#A52BFF", "#6815F5", "#1535D9"],
    donutTrack: "#ECEBFF",
    donutPaid: "#22C55E",
    viewProfileBg: "#EEF0FF",
    viewProfileBorder: "rgba(21, 53, 217, 0.14)",
    viewProfileFg: "#1535D9",
    miniCardBg: "#F1EEFF",
    miniCardBorder: "rgba(104, 21, 245, 0.08)",
    tableHeaderBg: "#EFEFFF",
    tableTotalBg: "#F2F0FF",
    sumTotalGradient: ["#F3F0FF", "#E7E2FF"],
    sumTotalBorder: "rgba(104, 21, 245, 0.12)",
    sumPaidGradient: ["#EAFAF1", "#D9F6E5"],
    sumPaidBorder: "rgba(25, 183, 106, 0.14)",
    sumUnpaidGradient: ["#FFF3EE", "#FFE5DC"],
    sumUnpaidBorder: "rgba(232, 75, 98, 0.14)",
    sumValueGradient: ["#EDF4FF", "#DCEAFF"],
    sumValueBorder: "rgba(21, 53, 217, 0.12)",
    invStripBg: "#F4F3FF",
    tilePurpleBg: "#F0E9FF",
    tilePurpleFg: "#6815F5",
    tileBlueBg: "#E6F2FF",
    tileBlueFg: "#075BFF",
    outlineBtnBg: "#FFFFFF",
    outlineBtnBorder: "rgba(104, 21, 245, 0.28)",
    outlineBtnFg: "#1535D9",
    pillPaid: { bg: "#DCFCE7", fg: "#15803D", border: "#86EFAC" },
    pillPartial: { bg: "#FEF3C7", fg: "#B45309", border: "#FCD34D" },
    pillUnpaid: { bg: "#FEE2E2", fg: "#B91C1C", border: "#FCA5A5" },
    pillRefunded: { bg: "#DBEAFE", fg: "#1D4ED8", border: "#93C5FD" },
    modalBg: "#FFFFFF",
    inputBg: "#F8F8FF",
    inputBorder: "rgba(8, 11, 99, 0.14)",
  };
}

export interface HomeworkSubjectTilePalette {
  bg: string;
  fg: string;
}

export interface HomeworkThemeTokens {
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
  viewPillBg: string;
  viewPillBorder: string;
  viewPillFg: string;
  pendingBannerGradient: readonly [string, string, string];
  pendingBannerBorder: string;
  completedBannerGradient: readonly [string, string, string];
  completedBannerBorder: string;
  completedCountBg: string;
  completedCountFg: string;
  pillUrgent: AttendanceStatusTone;
  pillSoon: AttendanceStatusTone;
  pillCompleted: AttendanceStatusTone;
  feedbackBg: string;
  feedbackBorder: string;
  attachmentBg: string;
  attachmentBorder: string;
  subjectTiles: {
    english: HomeworkSubjectTilePalette;
    math: HomeworkSubjectTilePalette;
    science: HomeworkSubjectTilePalette;
    social: HomeworkSubjectTilePalette;
  };
  modalBg: string;
}

export function getHomeworkThemeTokens(mode: ResolvedThemeMode): HomeworkThemeTokens {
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
      activeTabGradient: ["#A52BFF", "#6815F5", "#1535D9"],
      viewPillBg: "#241E54",
      viewPillBorder: "rgba(165, 43, 255, 0.35)",
      viewPillFg: "#DDD6FE",
      pendingBannerGradient: ["#331422", "#1B1536", "#381525"],
      pendingBannerBorder: "rgba(244, 63, 94, 0.28)",
      completedBannerGradient: ["#082B1E", "#131C3A", "#0C3B28"],
      completedBannerBorder: "rgba(52, 211, 153, 0.28)",
      completedCountBg: "#064E3B",
      completedCountFg: "#6EE7B7",
      pillUrgent: { bg: "#7F1D1D", fg: "#FCA5A5", border: "#DC2626" },
      pillSoon: { bg: "#78350F", fg: "#FDE68A", border: "#D97706" },
      pillCompleted: { bg: "#064E3B", fg: "#6EE7B7", border: "#059669" },
      feedbackBg: "rgba(16, 185, 129, 0.12)",
      feedbackBorder: "rgba(52, 211, 153, 0.26)",
      attachmentBg: "rgba(59, 130, 246, 0.12)",
      attachmentBorder: "rgba(147, 197, 253, 0.22)",
      subjectTiles: {
        english: { bg: "#2B1E54", fg: "#D8B4FE" },
        math: { bg: "#172A57", fg: "#93C5FD" },
        science: { bg: "#0B3829", fg: "#6EE7B7" },
        social: { bg: "#3B1948", fg: "#F0ABFC" },
      },
      modalBg: "#141731",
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
    divider: "rgba(8, 11, 99, 0.09)",
    textPrimary: "#080B63",
    textAccent: "#1535D9",
    textMuted: "#393E8D",
    activeTabGradient: ["#A52BFF", "#6815F5", "#1535D9"],
    viewPillBg: "#F4F2FF",
    viewPillBorder: "rgba(104, 21, 245, 0.18)",
    viewPillFg: "#6815F5",
    pendingBannerGradient: ["#FFF5F7", "#FFFFFF", "#FFEFF3"],
    pendingBannerBorder: "rgba(232, 75, 98, 0.18)",
    completedBannerGradient: ["#F0FDF4", "#FFFFFF", "#DDF8E8"],
    completedBannerBorder: "rgba(25, 183, 106, 0.22)",
    completedCountBg: "#DDF8E8",
    completedCountFg: "#166534",
    pillUrgent: { bg: "#FEE2E2", fg: "#B91C1C", border: "#FCA5A5" },
    pillSoon: { bg: "#FEF3C7", fg: "#B45309", border: "#FCD34D" },
    pillCompleted: { bg: "#DCFCE7", fg: "#166534", border: "#86EFAC" },
    feedbackBg: "rgba(16, 185, 129, 0.08)",
    feedbackBorder: "rgba(16, 185, 129, 0.20)",
    attachmentBg: "rgba(21, 53, 217, 0.06)",
    attachmentBorder: "rgba(21, 53, 217, 0.12)",
    subjectTiles: {
      english: { bg: "#EFE9FF", fg: "#6815F5" },
      math: { bg: "#E3F0FF", fg: "#075BFF" },
      science: { bg: "#E0F7EB", fg: "#146C34" },
      social: { bg: "#FFE4F2", fg: "#A21CAF" },
    },
    modalBg: "#FFFFFF",
  };
}

export interface EventSummaryTilePalette {
  gradient: readonly [string, string];
  border: string;
  icon: string;
  num: string;
}

export interface EventDateBlockPalette {
  gradient: readonly [string, string];
  fg: string;
}

export interface EventsThemeTokens {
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
  featuredScrim: readonly [string, string, string];
  sumPurple: EventSummaryTilePalette;
  sumCyan: EventSummaryTilePalette;
  sumPeach: EventSummaryTilePalette;
  sumGreen: EventSummaryTilePalette;
  dateBlocks: {
    purple: EventDateBlockPalette;
    cyan: EventDateBlockPalette;
    pink: EventDateBlockPalette;
    green: EventDateBlockPalette;
  };
  pillUpcoming: AttendanceStatusTone;
  pillOngoing: AttendanceStatusTone;
  pillCompleted: AttendanceStatusTone;
  pillCancelled: AttendanceStatusTone;
  pillPostponed: AttendanceStatusTone;
  ongoingNowBg: string;
  ongoingNowFg: string;
  updatesCardGradient: readonly [string, string];
  updatesCardBorder: string;
  dotActive: string;
  dotInactive: string;
  modalBg: string;
  inputBg: string;
  inputBorder: string;
}

export function getEventsThemeTokens(mode: ResolvedThemeMode): EventsThemeTokens {
  if (mode === "dark") {
    return {
      mode: "dark",
      canvasGradient: ["#080B24", "#0D1138", "#0B0F2E"],
      headerGradient: ["#10167A", "#1725B8", "#4310C8"],
      cardBg: "#141731",
      cardBorder: "#272B4D",
      glassCardBg: "rgba(24, 28, 66, 0.94)",
      glassCardBorder: "#39407A",
      divider: "rgba(148, 163, 184, 0.16)",
      textPrimary: "#F8FAFC",
      textAccent: "#93C5FD",
      textMuted: "#CBD5E1",
      activeTabGradient: ["#D83BFF", "#813BFF", "#4310C8"],
      featuredScrim: ["#1725B8", "#4310C8", "#7E22CE"],
      sumPurple: {
        gradient: ["#1F1A4B", "#282266"],
        border: "#3F327D",
        icon: "#C4B5FD",
        num: "#F8FAFC",
      },
      sumCyan: {
        gradient: ["#0D2A3F", "#123854"],
        border: "#1E567E",
        icon: "#67E8F9",
        num: "#E0F2FE",
      },
      sumPeach: {
        gradient: ["#382012", "#4B2B17"],
        border: "#78350F",
        icon: "#FBBF24",
        num: "#FEF3C7",
      },
      sumGreen: {
        gradient: ["#082B1E", "#0C3B28"],
        border: "#165C40",
        icon: "#4ADE80",
        num: "#DCFCE7",
      },
      dateBlocks: {
        purple: { gradient: ["#281D59", "#342675"], fg: "#DDD6FE" },
        cyan: { gradient: ["#102F47", "#153D5C"], fg: "#A5F3FC" },
        pink: { gradient: ["#3F1634", "#541B45"], fg: "#FBCFE8" },
        green: { gradient: ["#0B3827", "#104A34"], fg: "#A7F3D0" },
      },
      pillUpcoming: { bg: "#2B1E54", fg: "#DDD6FE", border: "#6D28D9" },
      pillOngoing: { bg: "#064E3B", fg: "#6EE7B7", border: "#059669" },
      pillCompleted: { bg: "#1E3A8A", fg: "#BFDBFE", border: "#3B82F6" },
      pillCancelled: { bg: "#7F1D1D", fg: "#FCA5A5", border: "#DC2626" },
      pillPostponed: { bg: "#78350F", fg: "#FDE68A", border: "#D97706" },
      ongoingNowBg: "#15803D",
      ongoingNowFg: "#FFFFFF",
      updatesCardGradient: ["#1E1944", "#281D59"],
      updatesCardBorder: "#3F327D",
      dotActive: "#A855F7",
      dotInactive: "#39407A",
      modalBg: "#141731",
      inputBg: "#0C103A",
      inputBorder: "rgba(182, 156, 255, 0.32)",
    };
  }

  return {
    mode: "light",
    canvasGradient: ["#ECEBFF", "#F4F3FF", "#EAE9FF"],
    headerGradient: ["#10167A", "#1725B8", "#4310C8"],
    cardBg: "#FFFFFF",
    cardBorder: "#E5E7EB",
    glassCardBg: "rgba(255, 255, 255, 0.94)",
    glassCardBorder: "#FFFFFF",
    divider: "rgba(8, 11, 99, 0.09)",
    textPrimary: "#080B63",
    textAccent: "#1535D9",
    textMuted: "#393E8D",
    activeTabGradient: ["#D83BFF", "#813BFF", "#4310C8"],
    featuredScrim: ["#1725B8", "#4310C8", "#7E22CE"],
    sumPurple: {
      gradient: ["#F6F2FF", "#ECE4FF"],
      border: "rgba(129, 59, 255, 0.16)",
      icon: "#6815F5",
      num: "#171638",
    },
    sumCyan: {
      gradient: ["#EEFBFF", "#DCF6FF"],
      border: "rgba(0, 207, 255, 0.24)",
      icon: "#0284C7",
      num: "#0B4F8A",
    },
    sumPeach: {
      gradient: ["#FFF6EE", "#FFEBD9"],
      border: "rgba(245, 166, 35, 0.24)",
      icon: "#B45309",
      num: "#9A2B18",
    },
    sumGreen: {
      gradient: ["#EDFCF2", "#DCF7E6"],
      border: "rgba(25, 183, 106, 0.24)",
      icon: "#15803D",
      num: "#0F6E42",
    },
    dateBlocks: {
      purple: { gradient: ["#F3EDFF", "#E7DCFF"], fg: "#4310C8" },
      cyan: { gradient: ["#E8FAFF", "#D2F2FF"], fg: "#0B4F8A" },
      pink: { gradient: ["#FFEFF7", "#FFD9EC"], fg: "#9D174D" },
      green: { gradient: ["#E4F9EB", "#CFF4DC"], fg: "#0F6E42" },
    },
    pillUpcoming: { bg: "#EFE9FF", fg: "#5B21B6", border: "#DDD6FE" },
    pillOngoing: { bg: "#DCFCE7", fg: "#15803D", border: "#86EFAC" },
    pillCompleted: { bg: "#DBEAFE", fg: "#1D4ED8", border: "#93C5FD" },
    pillCancelled: { bg: "#FEE2E2", fg: "#B91C1C", border: "#FCA5A5" },
    pillPostponed: { bg: "#FEF3C7", fg: "#B45309", border: "#FCD34D" },
    ongoingNowBg: "#15803D",
    ongoingNowFg: "#FFFFFF",
    updatesCardGradient: ["#F3EEFF", "#EBE4FF"],
    updatesCardBorder: "#FFFFFF",
    dotActive: "#4310C8",
    dotInactive: "#C7C5E8",
    modalBg: "#FFFFFF",
    inputBg: "#F8F8FF",
    inputBorder: "rgba(8, 11, 99, 0.14)",
  };
}

export interface SubjectCategoryPalette {
  gradient: readonly [string, string];
  fg: string;
  icon: string;
  countFg: string;
}

export interface ResourcesThemeTokens {
  mode: ResolvedThemeMode;
  canvasGradient: readonly [string, string, string];
  headerGradient: readonly [string, string, string];
  cardBg: string;
  cardBorder: string;
  glassCardBg: string;
  glassCardBorder: string;
  itemBg: string;
  itemBorder: string;
  divider: string;
  textPrimary: string;
  textAccent: string;
  textMuted: string;
  textPurple: string;
  activeTabGradient: readonly [string, string, string];
  playBtnGradient: readonly [string, string];
  actionBtnBg: string;
  actionBtnFg: string;
  subjectActiveRing: string;
  subjectPalettes: {
    math: SubjectCategoryPalette;
    english: SubjectCategoryPalette;
    science: SubjectCategoryPalette;
    bengali: SubjectCategoryPalette;
    social: SubjectCategoryPalette;
  };
  badgePdfRed: { bg: string; fg: string };
  badgePdfPurple: { bg: string; fg: string };
  badgeVideoBlue: { bg: string; fg: string };
  badgeWorksheetGreen: { bg: string; fg: string };
  notebookBox: {
    gradient: readonly [string, string];
    border: string;
    icon: string;
  };
  playerBg: string;
  playerSurface: string;
  playerFg: string;
  playerMuted: string;
  playerAccent: string;
  speedActiveBg: string;
  speedActiveFg: string;
  speedIdleBg: string;
  speedIdleFg: string;
  modalBg: string;
  inputBg: string;
  inputBorder: string;
  previewSurfaceBg: string;
  previewPaperBg: string;
  toastBg: string;
  toastFg: string;
}

export function getResourcesThemeTokens(mode: ResolvedThemeMode): ResourcesThemeTokens {
  if (mode === "dark") {
    return {
      mode: "dark",
      canvasGradient: ["#090A1A", "#10122A", "#0C0E24"],
      headerGradient: ["#0B0F47", "#161F8F", "#38129A"],
      cardBg: "#141731",
      cardBorder: "#272B4D",
      glassCardBg: "rgba(20, 23, 49, 0.94)",
      glassCardBorder: "#2E3360",
      itemBg: "#1A1E3F",
      itemBorder: "#2D3366",
      divider: "rgba(182, 156, 255, 0.2)",
      textPrimary: "#F3F5FF",
      textAccent: "#93C5FD",
      textMuted: "#B8BEE0",
      textPurple: "#C4B5FD",
      activeTabGradient: ["#D83BFF", "#813BFF", "#4310C8"],
      playBtnGradient: ["#A52BFF", "#6815F5"],
      actionBtnBg: "#261E54",
      actionBtnFg: "#C4B5FD",
      subjectActiveRing: "#A78BFA",
      subjectPalettes: {
        math: {
          gradient: ["#21174A", "#2C1F63"],
          fg: "#DDD6FE",
          icon: "#C4B5FD",
          countFg: "#C4B5FD",
        },
        english: {
          gradient: ["#102447", "#153263"],
          fg: "#DBEAFE",
          icon: "#93C5FD",
          countFg: "#BFDBFE",
        },
        science: {
          gradient: ["#092E20", "#0E422E"],
          fg: "#DCFCE7",
          icon: "#86EFAC",
          countFg: "#BBF7D0",
        },
        bengali: {
          gradient: ["#3E1328", "#541A37"],
          fg: "#FCE7F3",
          icon: "#F9A8D4",
          countFg: "#FBCFE8",
        },
        social: {
          gradient: ["#0D2940", "#133959"],
          fg: "#E0F2FE",
          icon: "#7DD3FC",
          countFg: "#BAE6FD",
        },
      },
      badgePdfRed: { bg: "#B91C1C", fg: "#FFFFFF" },
      badgePdfPurple: { bg: "#6D28D9", fg: "#FFFFFF" },
      badgeVideoBlue: { bg: "#0369A1", fg: "#FFFFFF" },
      badgeWorksheetGreen: { bg: "#15803D", fg: "#FFFFFF" },
      notebookBox: {
        gradient: ["#261B54", "#342473"],
        border: "rgba(167, 139, 250, 0.45)",
        icon: "#DDD6FE",
      },
      playerBg: "#131233",
      playerSurface: "#1E1B4B",
      playerFg: "#FFFFFF",
      playerMuted: "#DFE0FF",
      playerAccent: "#00D9FF",
      speedActiveBg: "#6815F5",
      speedActiveFg: "#FFFFFF",
      speedIdleBg: "#28255E",
      speedIdleFg: "#E2E8F0",
      modalBg: "#141731",
      inputBg: "#0C103A",
      inputBorder: "rgba(182, 156, 255, 0.32)",
      previewSurfaceBg: "#1A1D42",
      previewPaperBg: "#10132D",
      toastBg: "#1E1B4B",
      toastFg: "#FFFFFF",
    };
  }

  return {
    mode: "light",
    canvasGradient: ["#ECEBFF", "#F4F3FF", "#EAE9FF"],
    headerGradient: ["#10167A", "#1725B8", "#4310C8"],
    cardBg: "#FFFFFF",
    cardBorder: "#E5E7EB",
    glassCardBg: "rgba(255, 255, 255, 0.94)",
    glassCardBorder: "#FFFFFF",
    itemBg: "#F8F7FF",
    itemBorder: "#E2DFFC",
    divider: "rgba(129, 59, 255, 0.16)",
    textPrimary: "#080B63",
    textAccent: "#1535D9",
    textMuted: "#393E8D",
    textPurple: "#6815F5",
    activeTabGradient: ["#D83BFF", "#813BFF", "#4310C8"],
    playBtnGradient: ["#A52BFF", "#6815F5"],
    actionBtnBg: "#EFE9FF",
    actionBtnFg: "#1535D9",
    subjectActiveRing: "#813BFF",
    subjectPalettes: {
      math: {
        gradient: ["#F3EEFF", "#E9E0FF"],
        fg: "#4310C8",
        icon: "#5B21B6",
        countFg: "#4C1D95",
      },
      english: {
        gradient: ["#EEF6FF", "#DCEBFF"],
        fg: "#1E40AF",
        icon: "#1D4ED8",
        countFg: "#1E3A8A",
      },
      science: {
        gradient: ["#EDFCF2", "#DCF7E6"],
        fg: "#166534",
        icon: "#15803D",
        countFg: "#14532D",
      },
      bengali: {
        gradient: ["#FFF1F2", "#FFE2E6"],
        fg: "#9F1239",
        icon: "#BE123C",
        countFg: "#881337",
      },
      social: {
        gradient: ["#EEFBFF", "#DCF6FF"],
        fg: "#075985",
        icon: "#0369A1",
        countFg: "#0C4A6E",
      },
    },
    badgePdfRed: { bg: "#C81E3A", fg: "#FFFFFF" },
    badgePdfPurple: { bg: "#6815F5", fg: "#FFFFFF" },
    badgeVideoBlue: { bg: "#0369A1", fg: "#FFFFFF" },
    badgeWorksheetGreen: { bg: "#15803D", fg: "#FFFFFF" },
    notebookBox: {
      gradient: ["#F5F0FF", "#EAE0FF"],
      border: "rgba(129, 59, 255, 0.35)",
      icon: "#5B21B6",
    },
    playerBg: "#131233",
    playerSurface: "#1E1B4B",
    playerFg: "#FFFFFF",
    playerMuted: "#DFE0FF",
    playerAccent: "#00D9FF",
    speedActiveBg: "#6815F5",
    speedActiveFg: "#FFFFFF",
    speedIdleBg: "#28255E",
    speedIdleFg: "#E2E8F0",
    modalBg: "#FFFFFF",
    inputBg: "#F8F8FF",
    inputBorder: "rgba(8, 11, 99, 0.14)",
    previewSurfaceBg: "#F4F1FF",
    previewPaperBg: "#FFFFFF",
    toastBg: "#080B63",
    toastFg: "#FFFFFF",
  };
}

export interface TransportBadgePalette {
  bg: string;
  fg: string;
  border: string;
  dot: string;
}

export interface TransportThemeTokens {
  mode: ResolvedThemeMode;
  canvasGradient: readonly [string, string, string];
  headerGradient: readonly [string, string, string];
  cardBg: string;
  cardBorder: string;
  glassCardBg: string;
  glassCardBorder: string;
  innerCardBg: string;
  innerCardBorder: string;
  divider: string;
  textPrimary: string;
  textAccent: string;
  textMuted: string;
  badgeLive: TransportBadgePalette;
  badgeProgress: TransportBadgePalette;
  badgeUpcoming: TransportBadgePalette;
  badgeAlert: TransportBadgePalette;
  badgeSos: TransportBadgePalette;
  badgeIdle: TransportBadgePalette;
  badgeAnnouncement: TransportBadgePalette;
  shortcutLiveBg: string;
  shortcutLiveFg: string;
  shortcutBusBg: string;
  shortcutBusFg: string;
  shortcutRouteBg: string;
  shortcutRouteFg: string;
  shortcutDriverBg: string;
  shortcutDriverFg: string;
  shortcutUpdatesBg: string;
  shortcutUpdatesFg: string;
  mapBg: string;
  mapGridStroke: string;
  mapRoadBase: string;
  mapRouteActive: string;
  mapRouteDone: string;
  mapRouteUpcoming: string;
  mapSchoolPinBg: string;
  mapHomePinBg: string;
  mapStopPinBg: string;
  mapBusMarkerBg: string;
  mapBusMarkerFg: string;
  mapLabelBg: string;
  mapLabelFg: string;
  ctaGradient: readonly [string, string, string];
  ctaText: string;
  activeTabGradient: readonly [string, string, string];
  secondaryBtnBg: string;
  secondaryBtnBorder: string;
  secondaryBtnFg: string;
  modalBg: string;
  inputBg: string;
  inputBorder: string;
  toastBg: string;
  toastFg: string;
}

export function getTransportThemeTokens(mode: ResolvedThemeMode): TransportThemeTokens {
  if (mode === "dark") {
    return {
      mode: "dark",
      canvasGradient: ["#080B24", "#0D1138", "#0B0F2E"],
      headerGradient: ["#080B63", "#1535D9", "#6815F5"],
      cardBg: "#141731",
      cardBorder: "#272B4D",
      glassCardBg: "rgba(24, 28, 66, 0.94)",
      glassCardBorder: "#39407A",
      innerCardBg: "#1B1F44",
      innerCardBorder: "#2E356B",
      divider: "rgba(148, 163, 184, 0.16)",
      textPrimary: "#F8FAFC",
      textAccent: "#93C5FD",
      textMuted: "#CBD5E1",
      badgeLive: { bg: "#064E3B", fg: "#6EE7B7", border: "#059669", dot: "#34D399" },
      badgeProgress: { bg: "#3B0764", fg: "#E9D5FF", border: "#7E22CE", dot: "#C084FC" },
      badgeUpcoming: { bg: "#1E3A8A", fg: "#BFDBFE", border: "#2563EB", dot: "#60A5FA" },
      badgeAlert: { bg: "#7C2D12", fg: "#FED7AA", border: "#EA580C", dot: "#FB923C" },
      badgeSos: { bg: "#7F1D1D", fg: "#FECACA", border: "#DC2626", dot: "#F87171" },
      badgeIdle: { bg: "#312E81", fg: "#C7D2FE", border: "#4F46E5", dot: "#818CF8" },
      badgeAnnouncement: { bg: "#831843", fg: "#FBCFE8", border: "#DB2777", dot: "#F472B6" },
      shortcutLiveBg: "#1E3A8A",
      shortcutLiveFg: "#BFDBFE",
      shortcutBusBg: "#831843",
      shortcutBusFg: "#FBCFE8",
      shortcutRouteBg: "#3B0764",
      shortcutRouteFg: "#E9D5FF",
      shortcutDriverBg: "#064E3B",
      shortcutDriverFg: "#6EE7B7",
      shortcutUpdatesBg: "#7C2D12",
      shortcutUpdatesFg: "#FED7AA",
      mapBg: "#0F1535",
      mapGridStroke: "rgba(147, 197, 253, 0.14)",
      mapRoadBase: "rgba(30, 41, 89, 0.90)",
      mapRouteActive: "#60A5FA",
      mapRouteDone: "#34D399",
      mapRouteUpcoming: "#475569",
      mapSchoolPinBg: "#3B82F6",
      mapHomePinBg: "#10B981",
      mapStopPinBg: "#8B5CF6",
      mapBusMarkerBg: "#FACC15",
      mapBusMarkerFg: "#080B63",
      mapLabelBg: "#1B1F44",
      mapLabelFg: "#F8FAFC",
      ctaGradient: ["#8B2BFF", "#6815F5", "#1535D9"],
      ctaText: "#FFFFFF",
      activeTabGradient: ["#8B2BFF", "#6815F5", "#1535D9"],
      secondaryBtnBg: "#1E2452",
      secondaryBtnBorder: "#3B468C",
      secondaryBtnFg: "#C7D2FE",
      modalBg: "#141731",
      inputBg: "#1B1F44",
      inputBorder: "#31376E",
      toastBg: "#312E81",
      toastFg: "#F8FAFC",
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
    innerCardBg: "#F8F8FF",
    innerCardBorder: "rgba(8, 11, 99, 0.08)",
    divider: "rgba(8, 11, 99, 0.10)",
    textPrimary: "#080B63",
    textAccent: "#1535D9",
    textMuted: "#393E8D",
    badgeLive: { bg: "#DCFCE7", fg: "#166534", border: "#86EFAC", dot: "#16A34A" },
    badgeProgress: { bg: "#F3E8FF", fg: "#6B21A8", border: "#D8B4FE", dot: "#7C3AED" },
    badgeUpcoming: { bg: "#DBEAFE", fg: "#1D4ED8", border: "#93C5FD", dot: "#2563EB" },
    badgeAlert: { bg: "#FFEDD5", fg: "#9A3412", border: "#FDBA74", dot: "#EA580C" },
    badgeSos: { bg: "#FEE2E2", fg: "#991B1B", border: "#FCA5A5", dot: "#DC2626" },
    badgeIdle: { bg: "#E0E7FF", fg: "#3730A3", border: "#C7D2FE", dot: "#4F46E5" },
    badgeAnnouncement: { bg: "#FCE7F3", fg: "#9D174D", border: "#F9A8D4", dot: "#DB2777" },
    shortcutLiveBg: "#DBEAFE",
    shortcutLiveFg: "#1D4ED8",
    shortcutBusBg: "#FCE7F3",
    shortcutBusFg: "#9D174D",
    shortcutRouteBg: "#F3E8FF",
    shortcutRouteFg: "#6B21A8",
    shortcutDriverBg: "#DCFCE7",
    shortcutDriverFg: "#166534",
    shortcutUpdatesBg: "#FFEDD5",
    shortcutUpdatesFg: "#9A3412",
    mapBg: "#EDE9FE",
    mapGridStroke: "rgba(104, 21, 245, 0.14)",
    mapRoadBase: "rgba(255, 255, 255, 0.88)",
    mapRouteActive: "#1535D9",
    mapRouteDone: "#16A34A",
    mapRouteUpcoming: "#94A3B8",
    mapSchoolPinBg: "#080B63",
    mapHomePinBg: "#16A34A",
    mapStopPinBg: "#6815F5",
    mapBusMarkerBg: "#FACC15",
    mapBusMarkerFg: "#080B63",
    mapLabelBg: "#FFFFFF",
    mapLabelFg: "#080B63",
    ctaGradient: ["#8B2BFF", "#6815F5", "#1535D9"],
    ctaText: "#FFFFFF",
    activeTabGradient: ["#8B2BFF", "#6815F5", "#1535D9"],
    secondaryBtnBg: "#EEF2FF",
    secondaryBtnBorder: "rgba(21, 53, 217, 0.22)",
    secondaryBtnFg: "#1535D9",
    modalBg: "#FFFFFF",
    inputBg: "#F8F8FF",
    inputBorder: "rgba(8, 11, 99, 0.14)",
    toastBg: "#080B63",
    toastFg: "#FFFFFF",
  };
}

export interface NoticesThemeTokens {
  mode: ResolvedThemeMode;
  canvasGradient: [string, string, string];
  headerGradient: [string, string, string];
  cardBg: string;
  cardBorder: string;
  glassCardBg: string;
  glassCardBorder: string;
  summaryGradient: [string, string];
  summaryBorder: string;
  textPrimary: string;
  textAccent: string;
  textMuted: string;
  textPurple: string;
  activeTabGradient: [string, string, string];
  inactiveTabBg: string;
  inactiveTabBorder: string;
  unreadBadgeActiveBg: string;
  unreadBadgeActiveFg: string;
  unreadBadgeIdleBg: string;
  unreadBadgeIdleFg: string;
  unreadDotColor: string;
  starGold: string;
  modalBg: string;
  inputBg: string;
  inputBorder: string;
  attachmentBg: string;
  attachmentBorder: string;
  variants: {
    pink: { bar: string; iconBg: string; iconFg: string };
    purple: { bar: string; iconBg: string; iconFg: string };
    green: { bar: string; iconBg: string; iconFg: string };
    blue: { bar: string; iconBg: string; iconFg: string };
    amber: { bar: string; iconBg: string; iconFg: string };
  };
  pills: {
    important: { bg: string; fg: string };
    event: { bg: string; fg: string };
    announcement: { bg: string; fg: string };
    holiday: { bg: string; fg: string };
    academics: { bg: string; fg: string };
    exam: { bg: string; fg: string };
    fees: { bg: string; fg: string };
    meeting: { bg: string; fg: string };
    archived: { bg: string; fg: string };
    newTag: { bg: string; fg: string };
  };
}

export function getNoticesThemeTokens(mode: ResolvedThemeMode): NoticesThemeTokens {
  if (mode === "dark") {
    return {
      mode: "dark",
      canvasGradient: ["#090A1A", "#10122A", "#0C0E24"],
      headerGradient: ["#0B0F47", "#161F8F", "#38129A"],
      cardBg: "rgba(20, 23, 49, 0.94)",
      cardBorder: "#2E3360",
      glassCardBg: "rgba(20, 23, 49, 0.94)",
      glassCardBorder: "#2E3360",
      summaryGradient: ["rgba(38, 27, 84, 0.95)", "rgba(26, 20, 62, 0.95)"],
      summaryBorder: "#362C7A",
      textPrimary: "#F3F5FF",
      textAccent: "#93C5FD",
      textMuted: "#B8BEE0",
      textPurple: "#C4B5FD",
      activeTabGradient: ["#813BFF", "#6815F5", "#4310C8"],
      inactiveTabBg: "rgba(20, 23, 49, 0.94)",
      inactiveTabBorder: "#2E3360",
      unreadBadgeActiveBg: "#FFFFFF",
      unreadBadgeActiveFg: "#BE185D",
      unreadBadgeIdleBg: "#E11D48",
      unreadBadgeIdleFg: "#FFFFFF",
      unreadDotColor: "#A855F7",
      starGold: "#FBBF24",
      modalBg: "#141731",
      inputBg: "#141731",
      inputBorder: "#2E3360",
      attachmentBg: "rgba(129, 59, 255, 0.14)",
      attachmentBorder: "rgba(167, 139, 250, 0.35)",
      variants: {
        pink: { bar: "#EC4899", iconBg: "#2C184A", iconFg: "#E879F9" },
        purple: { bar: "#813BFF", iconBg: "#251C54", iconFg: "#C4B5FD" },
        green: { bar: "#22C55E", iconBg: "#0A3222", iconFg: "#4ADE80" },
        blue: { bar: "#38BDF8", iconBg: "#0E294A", iconFg: "#60A5FA" },
        amber: { bar: "#F59E0B", iconBg: "#38240B", iconFg: "#FBBF24" },
      },
      pills: {
        important: { bg: "#4C1D29", fg: "#FDA4AF" },
        event: { bg: "#2E1F5E", fg: "#DDD6FE" },
        announcement: { bg: "#0C3554", fg: "#7DD3FC" },
        holiday: { bg: "#0E3B28", fg: "#86EFAC" },
        academics: { bg: "#2E1F5E", fg: "#DDD6FE" },
        exam: { bg: "#0C3554", fg: "#7DD3FC" },
        fees: { bg: "#422709", fg: "#FCD34D" },
        meeting: { bg: "#172E66", fg: "#93C5FD" },
        archived: { bg: "#262B45", fg: "#CBD5E1" },
        newTag: { bg: "#4C1634", fg: "#F9A8D4" },
      },
    };
  }

  return {
    mode: "light",
    canvasGradient: ["#ECEBFF", "#F4F3FF", "#EAE9FF"],
    headerGradient: ["#10167A", "#1725B8", "#4310C8"],
    cardBg: "rgba(255, 255, 255, 0.94)",
    cardBorder: "#FFFFFF",
    glassCardBg: "rgba(255, 255, 255, 0.94)",
    glassCardBorder: "#FFFFFF",
    summaryGradient: ["#F4F2FF", "#EAE7FF"],
    summaryBorder: "#FFFFFF",
    textPrimary: "#080B63",
    textAccent: "#1535D9",
    textMuted: "#55547A",
    textPurple: "#6815F5",
    activeTabGradient: ["#813BFF", "#6815F5", "#4310C8"],
    inactiveTabBg: "rgba(255, 255, 255, 0.94)",
    inactiveTabBorder: "#FFFFFF",
    unreadBadgeActiveBg: "#FFFFFF",
    unreadBadgeActiveFg: "#BE185D",
    unreadBadgeIdleBg: "#E11D48",
    unreadBadgeIdleFg: "#FFFFFF",
    unreadDotColor: "#6815F5",
    starGold: "#F59E0B",
    modalBg: "#FFFFFF",
    inputBg: "rgba(255, 255, 255, 0.94)",
    inputBorder: "#FFFFFF",
    attachmentBg: "rgba(104, 21, 245, 0.06)",
    attachmentBorder: "rgba(104, 21, 245, 0.16)",
    variants: {
      pink: { bar: "#EC4899", iconBg: "#EFEAFF", iconFg: "#6815F5" },
      purple: { bar: "#813BFF", iconBg: "#EFEAFF", iconFg: "#5B21B6" },
      green: { bar: "#16B95A", iconBg: "#E4F9EB", iconFg: "#0B6E34" },
      blue: { bar: "#0EA5E9", iconBg: "#E5F4FF", iconFg: "#1D4ED8" },
      amber: { bar: "#F59E0B", iconBg: "#FFF4DC", iconFg: "#B45309" },
    },
    pills: {
      important: { bg: "#FFE4E9", fg: "#B91C1C" },
      event: { bg: "#EDE8FF", fg: "#5B21B6" },
      announcement: { bg: "#E0F2FE", fg: "#0369A1" },
      holiday: { bg: "#DCFCE7", fg: "#0B6E34" },
      academics: { bg: "#EDE8FF", fg: "#5B21B6" },
      exam: { bg: "#E0F2FE", fg: "#0369A1" },
      fees: { bg: "#FEF3C7", fg: "#B45309" },
      meeting: { bg: "#E0F2FE", fg: "#1D4ED8" },
      archived: { bg: "#E5E7EB", fg: "#374151" },
      newTag: { bg: "#FFE4ED", fg: "#BE185D" },
    },
  };
}

export type SubjectPaletteVariant =
  | "purple"
  | "blue"
  | "green"
  | "cyan"
  | "pink"
  | "violet"
  | "orange";

export interface SubjectsThemeTokens {
  mode: ResolvedThemeMode;
  canvasGradient: [string, string, string];
  headerGradient: [string, string, string];
  cardBg: string;
  cardBorder: string;
  glassCardBg: string;
  glassCardBorder: string;
  summaryBannerGradient: [string, string];
  summaryBannerBorder: string;
  textPrimary: string;
  textRoyal: string;
  textMuted: string;
  textPurple: string;
  statusGreen: string;
  activeTabGradient: [string, string, string];
  inactiveTabBg: string;
  inactiveTabBorder: string;
  progressTrackBg: string;
  progressFillGradient: [string, string, string];
  chevronBg: string;
  chevronFg: string;
  inputBg: string;
  inputBorder: string;
  placeholderText: string;
  modalOverlayBg: string;
  modalBg: string;
  modalBorder: string;
  modalSummaryBg: string;
  modalSummaryBorder: string;
  outlineBtnBg: string;
  outlineBtnBorder: string;
  palettes: Record<SubjectPaletteVariant, { bg: string; fg: string }>;
}

export function getSubjectsThemeTokens(mode: ResolvedThemeMode): SubjectsThemeTokens {
  if (mode === "dark") {
    return {
      mode: "dark",
      canvasGradient: ["#090A1A", "#10122A", "#0C0E24"],
      headerGradient: ["#0B0F47", "#161F8F", "#38129A"],
      cardBg: "rgba(20, 23, 49, 0.94)",
      cardBorder: "#2E3360",
      glassCardBg: "rgba(20, 23, 49, 0.94)",
      glassCardBorder: "#2E3360",
      summaryBannerGradient: ["rgba(38, 27, 84, 0.95)", "rgba(26, 20, 62, 0.95)"],
      summaryBannerBorder: "#362C7A",
      textPrimary: "#F3F5FF",
      textRoyal: "#93C5FD",
      textMuted: "#B8BEE0",
      textPurple: "#C4B5FD",
      statusGreen: "#4ADE80",
      activeTabGradient: ["#813BFF", "#6815F5", "#4310C8"],
      inactiveTabBg: "rgba(20, 23, 49, 0.94)",
      inactiveTabBorder: "#2E3360",
      progressTrackBg: "#23274D",
      progressFillGradient: ["#813BFF", "#38BDF8", "#00CFFF"],
      chevronBg: "rgba(167, 139, 250, 0.16)",
      chevronFg: "#C4B5FD",
      inputBg: "#141731",
      inputBorder: "#2E3360",
      placeholderText: "#8C93BA",
      modalOverlayBg: "rgba(9, 10, 26, 0.72)",
      modalBg: "#141731",
      modalBorder: "#2E3360",
      modalSummaryBg: "rgba(129, 59, 255, 0.12)",
      modalSummaryBorder: "rgba(167, 139, 250, 0.28)",
      outlineBtnBg: "rgba(20, 23, 49, 0.96)",
      outlineBtnBorder: "rgba(167, 139, 250, 0.36)",
      palettes: {
        purple: { bg: "#291E5A", fg: "#C4B5FD" },
        blue: { bg: "#132954", fg: "#60A5FA" },
        green: { bg: "#0D3523", fg: "#4ADE80" },
        cyan: { bg: "#0D334D", fg: "#38BDF8" },
        pink: { bg: "#451934", fg: "#F472B6" },
        violet: { bg: "#321C58", fg: "#D8B4FE" },
        orange: { bg: "#3F260B", fg: "#FBBF24" },
      },
    };
  }

  return {
    mode: "light",
    canvasGradient: ["#ECEBFF", "#F4F3FF", "#EAE9FF"],
    headerGradient: ["#10167A", "#1725B8", "#4310C8"],
    cardBg: "rgba(255, 255, 255, 0.94)",
    cardBorder: "#FFFFFF",
    glassCardBg: "rgba(255, 255, 255, 0.94)",
    glassCardBorder: "#FFFFFF",
    summaryBannerGradient: ["#EBE8FF", "#F4F3FF"],
    summaryBannerBorder: "#FFFFFF",
    textPrimary: "#080B63",
    textRoyal: "#1535D9",
    textMuted: "#55547A",
    textPurple: "#6815F5",
    statusGreen: "#0B6E34",
    activeTabGradient: ["#813BFF", "#6815F5", "#4310C8"],
    inactiveTabBg: "rgba(255, 255, 255, 0.94)",
    inactiveTabBorder: "#FFFFFF",
    progressTrackBg: "#E6E4FA",
    progressFillGradient: ["#6815F5", "#075BFF", "#00CFFF"],
    chevronBg: "rgba(129, 59, 255, 0.1)",
    chevronFg: "#1535D9",
    inputBg: "rgba(255, 255, 255, 0.94)",
    inputBorder: "#FFFFFF",
    placeholderText: "#6E6D96",
    modalOverlayBg: "rgba(8, 11, 99, 0.42)",
    modalBg: "#FFFFFF",
    modalBorder: "#EAE8FF",
    modalSummaryBg: "rgba(129, 59, 255, 0.06)",
    modalSummaryBorder: "rgba(129, 59, 255, 0.18)",
    outlineBtnBg: "#FFFFFF",
    outlineBtnBorder: "rgba(129, 59, 255, 0.28)",
    palettes: {
      purple: { bg: "#EFEAFF", fg: "#6815F5" },
      blue: { bg: "#E5F2FF", fg: "#1D4ED8" },
      green: { bg: "#E4F9EB", fg: "#0B6E34" },
      cyan: { bg: "#E0F7FF", fg: "#0369A1" },
      pink: { bg: "#FFE4EF", fg: "#BE185D" },
      violet: { bg: "#F3E8FF", fg: "#7E22CE" },
      orange: { bg: "#FFF2E0", fg: "#B45309" },
    },
  };
}

export type AcademicsSubjectColorKey =
  | "blue"
  | "pink"
  | "green"
  | "purple"
  | "cyan"
  | "teal"
  | "orange";

export interface AcademicsThemeTokens {
  mode: ResolvedThemeMode;
  canvasGradient: [string, string, string];
  headerGradient: [string, string, string];
  cardBg: string;
  cardBorder: string;
  glassCardBg: string;
  glassCardBorder: string;
  innerCardBg: string;
  innerCardBorder: string;
  textPrimary: string;
  textRoyal: string;
  textMuted: string;
  textPurple: string;
  activeTabGradient: [string, string, string];
  inactiveTabBg: string;
  inactiveTabBorder: string;
  chevronBtnBg: string;
  chevronBtnFg: string;
  inputBg: string;
  inputBorder: string;
  placeholderText: string;
  modalOverlayBg: string;
  modalBg: string;
  modalBorder: string;
  modalSummaryBg: string;
  modalSummaryBorder: string;
  outlineBtnBg: string;
  outlineBtnBorder: string;
  featureCards: {
    purple: { gradient: [string, string, string]; border: string; iconBg: string; iconFg: string };
    blue: { gradient: [string, string, string]; border: string; iconBg: string; iconFg: string };
    green: { gradient: [string, string, string]; border: string; iconBg: string; iconFg: string };
  };
  periodBadge: { bg: string; fg: string };
  classBadge: { bg: string; fg: string };
  breakBanner: { gradient: [string, string]; border: string; iconBg: string; iconFg: string };
  subjectTiles: Record<AcademicsSubjectColorKey, { bg: string; fg: string }>;
  leaveBadges: {
    pending: { bg: string; fg: string };
    approved: { bg: string; fg: string };
    rejected: { bg: string; fg: string };
    cancelled: { bg: string; fg: string };
  };
  feedbackSuccess: { bg: string; border: string; fg: string };
  feedbackError: { bg: string; border: string; fg: string };
  dangerChip: { bg: string; border: string; fg: string };
}

export function getAcademicsThemeTokens(mode: ResolvedThemeMode): AcademicsThemeTokens {
  if (mode === "dark") {
    return {
      mode: "dark",
      canvasGradient: ["#090A1A", "#10122A", "#0C0E24"],
      headerGradient: ["#0B0F47", "#161F8F", "#38129A"],
      cardBg: "rgba(20, 23, 49, 0.94)",
      cardBorder: "#2E3360",
      glassCardBg: "rgba(20, 23, 49, 0.94)",
      glassCardBorder: "#2E3360",
      innerCardBg: "#191E40",
      innerCardBorder: "#2E3566",
      textPrimary: "#F3F5FF",
      textRoyal: "#93C5FD",
      textMuted: "#B8BEE0",
      textPurple: "#C4B5FD",
      activeTabGradient: ["#813BFF", "#6815F5", "#4310C8"],
      inactiveTabBg: "rgba(20, 23, 49, 0.94)",
      inactiveTabBorder: "#2E3360",
      chevronBtnBg: "#252B54",
      chevronBtnFg: "#93C5FD",
      inputBg: "#181C3E",
      inputBorder: "#323A6F",
      placeholderText: "#8E96C0",
      modalOverlayBg: "rgba(9, 10, 26, 0.72)",
      modalBg: "#141731",
      modalBorder: "#2E3360",
      modalSummaryBg: "rgba(129, 59, 255, 0.12)",
      modalSummaryBorder: "rgba(167, 139, 250, 0.28)",
      outlineBtnBg: "#1A1F42",
      outlineBtnBorder: "#3E377D",
      featureCards: {
        purple: {
          gradient: ["#1A173B", "#231B50", "#291E5A"],
          border: "#362C7A",
          iconBg: "#2E2268",
          iconFg: "#C4B5FD",
        },
        blue: {
          gradient: ["#131C3D", "#16244F", "#172B5E"],
          border: "#28407A",
          iconBg: "#1A326B",
          iconFg: "#93C5FD",
        },
        green: {
          gradient: ["#102424", "#123029", "#13382D"],
          border: "#225444",
          iconBg: "#134230",
          iconFg: "#6EE7B7",
        },
      },
      periodBadge: { bg: "#291E5A", fg: "#DDD6FE" },
      classBadge: { bg: "#0D3523", fg: "#86EFAC" },
      breakBanner: {
        gradient: ["#2E2209", "#3B2B0D"],
        border: "#785312",
        iconBg: "#4A340E",
        iconFg: "#FDE68A",
      },
      subjectTiles: {
        blue: { bg: "#132954", fg: "#60A5FA" },
        pink: { bg: "#451934", fg: "#F472B6" },
        green: { bg: "#0D3523", fg: "#4ADE80" },
        purple: { bg: "#291E5A", fg: "#C4B5FD" },
        cyan: { bg: "#0D334D", fg: "#38BDF8" },
        teal: { bg: "#0C3535", fg: "#2DD4BF" },
        orange: { bg: "#3F260B", fg: "#FBBF24" },
      },
      leaveBadges: {
        pending: { bg: "#3F260B", fg: "#FCD34D" },
        approved: { bg: "#0D3523", fg: "#86EFAC" },
        rejected: { bg: "#4A1620", fg: "#FCA5A5" },
        cancelled: { bg: "#262B45", fg: "#CBD5E1" },
      },
      feedbackSuccess: { bg: "#0D3523", border: "#1E5C3D", fg: "#86EFAC" },
      feedbackError: { bg: "#4A1620", border: "#7F2333", fg: "#FECACA" },
      dangerChip: { bg: "#451621", border: "#7F2333", fg: "#FCA5A5" },
    };
  }

  return {
    mode: "light",
    canvasGradient: ["#ECEBFF", "#F4F3FF", "#EAE9FF"],
    headerGradient: ["#10167A", "#1725B8", "#4310C8"],
    cardBg: "rgba(255, 255, 255, 0.94)",
    cardBorder: "#FFFFFF",
    glassCardBg: "rgba(255, 255, 255, 0.94)",
    glassCardBorder: "#FFFFFF",
    innerCardBg: "#FFFFFF",
    innerCardBorder: "#E9E3FF",
    textPrimary: "#080B63",
    textRoyal: "#1535D9",
    textMuted: "#55547A",
    textPurple: "#6815F5",
    activeTabGradient: ["#813BFF", "#6815F5", "#4310C8"],
    inactiveTabBg: "rgba(255, 255, 255, 0.94)",
    inactiveTabBorder: "#FFFFFF",
    chevronBtnBg: "#FFFFFF",
    chevronBtnFg: "#1535D9",
    inputBg: "#FFFFFF",
    inputBorder: "#DDD6FE",
    placeholderText: "#6E6D96",
    modalOverlayBg: "rgba(8, 11, 99, 0.42)",
    modalBg: "#FFFFFF",
    modalBorder: "#EAE8FF",
    modalSummaryBg: "rgba(129, 59, 255, 0.06)",
    modalSummaryBorder: "rgba(129, 59, 255, 0.18)",
    outlineBtnBg: "#FFFFFF",
    outlineBtnBorder: "#CFC2FF",
    featureCards: {
      purple: {
        gradient: ["#FFFFFF", "#F4F0FF", "#E9E0FF"],
        border: "#FFFFFF",
        iconBg: "#EFEAFF",
        iconFg: "#6815F5",
      },
      blue: {
        gradient: ["#FFFFFF", "#EFF6FF", "#E0EFFF"],
        border: "#FFFFFF",
        iconBg: "#E5F2FF",
        iconFg: "#1D4ED8",
      },
      green: {
        gradient: ["#FFFFFF", "#ECFDF5", "#D9F9E8"],
        border: "#FFFFFF",
        iconBg: "#E4F9EB",
        iconFg: "#0B6E34",
      },
    },
    periodBadge: { bg: "#EFEAFF", fg: "#4310C8" },
    classBadge: { bg: "#E4F9EB", fg: "#0B6E34" },
    breakBanner: {
      gradient: ["#FEF3C7", "#FFFBEB"],
      border: "#FDE68A",
      iconBg: "#FDE68A",
      iconFg: "#92400E",
    },
    subjectTiles: {
      blue: { bg: "#E5F2FF", fg: "#1D4ED8" },
      pink: { bg: "#FFE4EF", fg: "#BE185D" },
      green: { bg: "#E4F9EB", fg: "#0B6E34" },
      purple: { bg: "#EFEAFF", fg: "#6815F5" },
      cyan: { bg: "#E0F7FF", fg: "#0369A1" },
      teal: { bg: "#E6FFFA", fg: "#0F766E" },
      orange: { bg: "#FFF2E0", fg: "#B45309" },
    },
    leaveBadges: {
      pending: { bg: "#FFF2E0", fg: "#9A3412" },
      approved: { bg: "#E4F9EB", fg: "#0B6E34" },
      rejected: { bg: "#FEE2E2", fg: "#B91C1C" },
      cancelled: { bg: "#EEF0F5", fg: "#334155" },
    },
    feedbackSuccess: { bg: "#ECFDF5", border: "#A7F3D0", fg: "#065F46" },
    feedbackError: { bg: "#FEF2F2", border: "#FECACA", fg: "#991B1B" },
    dangerChip: { bg: "#FEF2F2", border: "#FECACA", fg: "#B91C1C" },
  };
}

export interface TeacherAppThemeTokens {
  mode: ResolvedThemeMode;
  canvasBg: string;
  canvasGradient: readonly [string, string, string];
  headerGradient: readonly [string, string, string];
  sessionPillBg: string;
  sessionPillBorder: string;
  surfaceCard: string;
  surfaceElevated: string;
  surfaceBorder: string;
  glassCardBg: string;
  glassCardBorder: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  deepPurple: string;
  electricBlue: string;
  tileBg: string;
  tileBorder: string;
  tileGradients: ParentDashboardThemeTokens["tileGradients"];
  tileIcons: ParentDashboardThemeTokens["tileIcons"];
  lavenderBg: string;
  lavenderText: string;
  success: string;
  successTintBg: string;
  successTintText: string;
  warning: string;
  warningTintBg: string;
  warningTintText: string;
  pink: string;
  pinkTintBg: string;
  pinkTintText: string;
  blueTintBg: string;
  blueTintText: string;
  teal: string;
  tealTintBg: string;
  tealTintText: string;
  navBg: string;
  navBorder: string;
  navActiveGradient: readonly [string, string, string];
}

export function getTeacherAppThemeTokens(mode: ResolvedThemeMode): TeacherAppThemeTokens {
  const parent = getParentDashboardTokens(mode);

  if (mode === "dark") {
    return {
      mode: "dark",
      canvasBg: "#080B24",
      canvasGradient: parent.canvasGradient,
      headerGradient: parent.headerGradient,
      sessionPillBg: "rgba(165, 43, 255, 0.34)",
      sessionPillBorder: "rgba(255, 255, 255, 0.28)",
      surfaceCard: parent.cardBg,
      surfaceElevated: "#181C42",
      surfaceBorder: parent.cardBorder,
      glassCardBg: parent.glassCardBg,
      glassCardBorder: parent.glassCardBorder,
      textPrimary: parent.textPrimary,
      textSecondary: "#E2E8F0",
      textMuted: parent.textMuted,
      primary: "#A78BFA",
      deepPurple: "#6815F5",
      electricBlue: "#8BA6FF",
      tileBg: "#181C42",
      tileBorder: parent.tileBorder,
      tileGradients: parent.tileGradients,
      tileIcons: parent.tileIcons,
      lavenderBg: "#251E4D",
      lavenderText: "#DDD6FE",
      success: "#34D399",
      successTintBg: parent.presentBg,
      successTintText: parent.presentText,
      warning: "#FBBF24",
      warningTintBg: "#451A03",
      warningTintText: "#FDE68A",
      pink: "#F472B6",
      pinkTintBg: "#500724",
      pinkTintText: "#FBCFE8",
      blueTintBg: "#0C4A6E",
      blueTintText: "#BAE6FD",
      teal: "#2DD4BF",
      tealTintBg: "#134E4A",
      tealTintText: "#99F6E4",
      navBg: parent.navBg,
      navBorder: parent.navBorder,
      navActiveGradient: parent.navActiveColors,
    };
  }

  return {
    mode: "light",
    canvasBg: "#ECEBFF",
    canvasGradient: parent.canvasGradient,
    headerGradient: parent.headerGradient,
    sessionPillBg: "rgba(165, 43, 255, 0.38)",
    sessionPillBorder: "rgba(255, 255, 255, 0.30)",
    surfaceCard: parent.cardBg,
    surfaceElevated: "#FFFFFF",
    surfaceBorder: parent.cardBorder,
    glassCardBg: parent.glassCardBg,
    glassCardBorder: parent.glassCardBorder,
    textPrimary: parent.textPrimary,
    textSecondary: "#242A6B",
    textMuted: parent.textMuted,
    primary: "#6815F5",
    deepPurple: "#080B63",
    electricBlue: "#1535D9",
    tileBg: "#F3EDFF",
    tileBorder: "#FFFFFF",
    tileGradients: parent.tileGradients,
    tileIcons: parent.tileIcons,
    lavenderBg: "#EFEAFF",
    lavenderText: "#6815F5",
    success: "#15803D",
    successTintBg: parent.presentBg,
    successTintText: parent.presentText,
    warning: "#B45309",
    warningTintBg: "#FEF3C7",
    warningTintText: "#92400E",
    pink: "#DB2777",
    pinkTintBg: "#FFEFF7",
    pinkTintText: "#9D174D",
    blueTintBg: "#EBF5FF",
    blueTintText: "#1535D9",
    teal: "#0D9488",
    tealTintBg: "#E6F7F5",
    tealTintText: "#0F766E",
    navBg: parent.navBg,
    navBorder: parent.navBorder,
    navActiveGradient: parent.navActiveColors,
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
