import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { buildPortalFeeBreakdownAndInvoices } from "../../../src/modules/fees/calculator";
import {
  normalizeAndValidateUtr,
  resolveValidatedPaymentReceiverConfig,
} from "../../../src/modules/fees/upi-validation";
import {
  DARK_THEME,
  LIGHT_THEME,
  MemoryQueueStorage,
  MobileApiError,
  OfflineActionQueue,
  PRODUCTION_SAAS_API_URL,
  ScholoNixMobileClient,
  ar,
  buildExamResultPdf,
  buildFeePdf,
  canSwitchStaffAppMode,
  contrastRatio,
  createMobileI18n,
  en,
  evaluatePasswordStrength,
  formatInrFromPaise,
  getAcademicsThemeTokens,
  getAttendanceThemeTokens,
  getEventsThemeTokens,
  getFeesThemeTokens,
  getHomeworkThemeTokens,
  getLoginThemeTokens,
  getNotificationsThemeTokens,
  getOnboardingThemeTokens,
  getParentDashboardTokens,
  getProfileThemeTokens,
  getRecoveryThemeTokens,
  getResourcesThemeTokens,
  getResultsThemeTokens,
  getSubjectsThemeTokens,
  getTeacherAppThemeTokens,
  getTransportThemeTokens,
  hi,
  isCampusStudentOrParentAuthorized,
  isCleartextLocalhostUrl,
  isDriverSurfaceAuthorized,
  isExpiredSignedMediaUrl,
  isModuleEnabled,
  isRtlLocale,
  liveBusMutationSchema,
  mobileLoginSchema,
  resolveActiveCampusRole,
  resolveActiveStaffAppMode,
  resolveDefaultMobileApiUrl,
  resolveHydratedMobileApiUrl,
  resolveLoginIdentifier,
  resolveRecoveryIdentifier,
  resolveValidMediaUrl,
  validateLoginCredential,
  type EffectiveTenantEntitlements,
  type MobileAuthUser,
} from "../../../packages/mobile-shared/src";

function collectLeafKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...collectLeafKeys(v as Record<string, unknown>, next));
    } else {
      keys.push(next);
    }
  }
  return keys.sort();
}

describe("@scholonix/mobile-shared", () => {
  it("enforces WCAG 2.2 AA (>= 4.5:1) contrast across both Light and Dark themes", () => {
    for (const theme of [LIGHT_THEME, DARK_THEME]) {
      expect(contrastRatio(theme.textPrimary, theme.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.textPrimary, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.textSecondary, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.textMuted, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.brandOnPrimary, theme.brandPrimary)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.dangerOnSolid, theme.dangerSolidBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.successText, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.warningText, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.infoText, theme.surface)).toBeGreaterThanOrEqual(4.5);
    }

    const lightOnboard = getOnboardingThemeTokens("light");
    const darkOnboard = getOnboardingThemeTokens("dark");
    expect(contrastRatio(lightOnboard.headlineText, "#EEF2FF")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightOnboard.bodyText, "#F5F3FF")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightOnboard.ctaText, "#6D28D9")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkOnboard.headlineText, "#080B63")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkOnboard.subtitleText, "#080B63")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkOnboard.ctaText, "#6815F5")).toBeGreaterThanOrEqual(4.5);

    const lightLogin = getLoginThemeTokens("light");
    const darkLogin = getLoginThemeTokens("dark");
    expect(contrastRatio(lightLogin.inputText, "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightLogin.inputPlaceholder, "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightLogin.segmentedActiveText, "#6D28D9")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkLogin.inputText, "#1535D9")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkLogin.segmentedActiveText, "#E8DDFF")).toBeGreaterThanOrEqual(4.5);

    const lightDash = getParentDashboardTokens("light");
    const darkDash = getParentDashboardTokens("dark");
    expect(contrastRatio(lightDash.textPrimary, lightDash.cardBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightDash.textMuted, lightDash.cardBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightDash.paidText, lightDash.cardBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightDash.dueText, lightDash.cardBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightDash.presentText, lightDash.presentBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightDash.tileText, lightDash.tileGradients.attendance[0])).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkDash.textPrimary, "#141731")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkDash.textMuted, "#141731")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkDash.paidText, "#141731")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkDash.dueText, "#141731")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkDash.presentText, darkDash.presentBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkDash.tileText, "#080B24")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightDash.drawerText, lightDash.drawerBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightDash.drawerIcon, lightDash.drawerBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightDash.drawerLogoutText, lightDash.drawerLogoutGradient[0])).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkDash.drawerText, darkDash.drawerBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkDash.drawerIcon, darkDash.drawerBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkDash.drawerLogoutText, darkDash.drawerLogoutGradient[0])).toBeGreaterThanOrEqual(4.5);

    const lightNotif = getNotificationsThemeTokens("light");
    const darkNotif = getNotificationsThemeTokens("dark");
    expect(contrastRatio(lightNotif.textPrimary, lightNotif.cardUnreadBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightNotif.textMuted, lightNotif.cardUnreadBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightNotif.filterInactiveText, "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightNotif.iconBoxes.events.fg, lightNotif.iconBoxes.events.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightNotif.iconBoxes.fees.fg, lightNotif.iconBoxes.fees.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightNotif.iconBoxes.academic.fg, lightNotif.iconBoxes.academic.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightNotif.iconBoxes.results.fg, lightNotif.iconBoxes.results.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightNotif.iconBoxes.other.fg, lightNotif.iconBoxes.other.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkNotif.textPrimary, darkNotif.cardUnreadBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkNotif.textMuted, darkNotif.cardUnreadBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkNotif.filterInactiveText, "#141731")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkNotif.iconBoxes.events.fg, darkNotif.iconBoxes.events.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkNotif.iconBoxes.fees.fg, darkNotif.iconBoxes.fees.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkNotif.iconBoxes.academic.fg, darkNotif.iconBoxes.academic.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkNotif.iconBoxes.results.fg, darkNotif.iconBoxes.results.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkNotif.iconBoxes.other.fg, darkNotif.iconBoxes.other.bg)).toBeGreaterThanOrEqual(4.5);

    const lightAtt = getAttendanceThemeTokens("light");
    const darkAtt = getAttendanceThemeTokens("dark");
    expect(contrastRatio(lightAtt.textPrimary, lightAtt.cardBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightAtt.textAccent, lightAtt.cardBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightAtt.textMuted, lightAtt.cardBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightAtt.pillPresent.fg, lightAtt.pillPresent.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightAtt.pillAbsent.fg, lightAtt.pillAbsent.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightAtt.pillLeave.fg, lightAtt.pillLeave.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightAtt.pillHoliday.fg, lightAtt.pillHoliday.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkAtt.textPrimary, darkAtt.cardBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkAtt.textAccent, darkAtt.cardBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkAtt.textMuted, darkAtt.cardBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkAtt.pillPresent.fg, darkAtt.pillPresent.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkAtt.pillAbsent.fg, darkAtt.pillAbsent.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkAtt.pillLeave.fg, darkAtt.pillLeave.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkAtt.pillHoliday.fg, darkAtt.pillHoliday.bg)).toBeGreaterThanOrEqual(4.5);
    for (const attTheme of [lightAtt, darkAtt]) {
      expect(contrastRatio(attTheme.weekDefaultPill.fg, attTheme.weekDefaultPill.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(attTheme.weekWeekendPill.fg, attTheme.weekWeekendPill.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(attTheme.cellPresent.fg, attTheme.cellPresent.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(attTheme.cellAbsent.fg, attTheme.cellAbsent.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(attTheme.cellLeave.fg, attTheme.cellLeave.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(attTheme.cellNotWorking.fg, attTheme.cellNotWorking.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(attTheme.cellNotWorkingWeekend.fg, attTheme.cellNotWorkingWeekend.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(attTheme.pillNotWorking.fg, attTheme.pillNotWorking.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(attTheme.calArrowBtn.fg, attTheme.calArrowBtn.bg)).toBeGreaterThanOrEqual(4.5);
    }

    // Password Recovery WCAG 2.2 AA contrast in Light & Dark modes
    const lightRec = getRecoveryThemeTokens("light");
    const darkRec = getRecoveryThemeTokens("dark");
    expect(contrastRatio(lightRec.otpBoxText, lightRec.otpBoxBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightRec.reqTextMet, "#EEF2FF")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightRec.reqTextUnmet, "#EEF2FF")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightRec.linkAccent, "#EEF2FF")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkRec.otpBoxText, "#080B63")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkRec.reqTextMet, "#080B63")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkRec.reqTextUnmet, "#080B63")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkRec.linkAccent, "#080B63")).toBeGreaterThanOrEqual(4.5);

    // Parent/Campus Profile WCAG 2.2 AA contrast in Light & Dark modes
    const lightProf = getProfileThemeTokens("light");
    const darkProf = getProfileThemeTokens("dark");
    expect(contrastRatio(lightProf.verifiedText, lightProf.verifiedBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightProf.editingBadgeText, lightProf.editingBadgeBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightProf.logoutText, lightProf.logoutBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightProf.editFieldText, lightProf.editFieldBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightProf.accentCountText, "#ECEBFF")).toBeGreaterThanOrEqual(4.5);

    // Teacher App Redesign WCAG 2.2 AA contrast in Light & Dark modes
    for (const teacherTheme of [getTeacherAppThemeTokens("light"), getTeacherAppThemeTokens("dark")]) {
      expect(contrastRatio(teacherTheme.textPrimary, teacherTheme.surfaceCard)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(teacherTheme.textPrimary, teacherTheme.tileBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(teacherTheme.textMuted, teacherTheme.surfaceCard)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(teacherTheme.lavenderText, teacherTheme.lavenderBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(teacherTheme.successTintText, teacherTheme.successTintBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(teacherTheme.warningTintText, teacherTheme.warningTintBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(teacherTheme.pinkTintText, teacherTheme.pinkTintBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(teacherTheme.blueTintText, teacherTheme.blueTintBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(teacherTheme.tealTintText, teacherTheme.tealTintBg)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(darkProf.verifiedText, darkProf.verifiedBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkProf.editingBadgeText, darkProf.editingBadgeBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkProf.logoutText, darkProf.logoutBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkProf.editFieldText, darkProf.editFieldBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkProf.accentCountText, "#0C103A")).toBeGreaterThanOrEqual(4.5);

    // Results WCAG 2.2 AA contrast in Light & Dark modes
    const lightRes = getResultsThemeTokens("light");
    const darkRes = getResultsThemeTokens("dark");
    for (const resTheme of [lightRes, darkRes]) {
      expect(contrastRatio(resTheme.textPrimary, resTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.textAccent, resTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.textMuted, resTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.textPrimary, resTheme.miniCardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.pillCompleted.fg, resTheme.pillCompleted.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.pillPending.fg, resTheme.pillPending.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.pillFailed.fg, resTheme.pillFailed.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.highBadgeFg, resTheme.highBadgeBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.lowBadgeFg, resTheme.lowBadgeBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.downloadPillText, resTheme.downloadPillGradient[0])).toBeGreaterThanOrEqual(4.5);
      for (const cardTheme of resTheme.examCardThemes) {
        expect(contrastRatio(resTheme.textPrimary, cardTheme.gradient[0])).toBeGreaterThanOrEqual(4.5);
      }
    }

    // Fees WCAG 2.2 AA contrast in Light & Dark modes
    const lightFees = getFeesThemeTokens("light");
    const darkFees = getFeesThemeTokens("dark");
    for (const feesTheme of [lightFees, darkFees]) {
      expect(contrastRatio(feesTheme.textPrimary, feesTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(feesTheme.textAccent, feesTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(feesTheme.textMuted, feesTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(feesTheme.textPaid, feesTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(feesTheme.textDue, feesTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(feesTheme.textPrimary, feesTheme.miniCardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(feesTheme.viewProfileFg, feesTheme.viewProfileBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(feesTheme.pillPaid.fg, feesTheme.pillPaid.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(feesTheme.pillPartial.fg, feesTheme.pillPartial.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(feesTheme.pillUnpaid.fg, feesTheme.pillUnpaid.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(feesTheme.pillRefunded.fg, feesTheme.pillRefunded.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(feesTheme.textPrimary, feesTheme.sumTotalGradient[0])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(feesTheme.textPrimary, feesTheme.sumPaidGradient[0])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(feesTheme.textDue, feesTheme.sumUnpaidGradient[0])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(feesTheme.textPrimary, feesTheme.sumValueGradient[0])).toBeGreaterThanOrEqual(4.5);
    }

    // Homework WCAG 2.2 AA contrast in Light & Dark modes
    const lightHw = getHomeworkThemeTokens("light");
    const darkHw = getHomeworkThemeTokens("dark");
    for (const hwTheme of [lightHw, darkHw]) {
      expect(contrastRatio(hwTheme.textPrimary, hwTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hwTheme.textAccent, hwTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hwTheme.textMuted, hwTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hwTheme.viewPillFg, hwTheme.viewPillBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hwTheme.completedCountFg, hwTheme.completedCountBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hwTheme.pillUrgent.fg, hwTheme.pillUrgent.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hwTheme.pillSoon.fg, hwTheme.pillSoon.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hwTheme.pillCompleted.fg, hwTheme.pillCompleted.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hwTheme.subjectTiles.english.fg, hwTheme.subjectTiles.english.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hwTheme.subjectTiles.math.fg, hwTheme.subjectTiles.math.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hwTheme.subjectTiles.science.fg, hwTheme.subjectTiles.science.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hwTheme.subjectTiles.social.fg, hwTheme.subjectTiles.social.bg)).toBeGreaterThanOrEqual(4.5);
    }

    // Events WCAG 2.2 AA contrast in Light & Dark modes
    const lightEvents = getEventsThemeTokens("light");
    const darkEvents = getEventsThemeTokens("dark");
    for (const evTheme of [lightEvents, darkEvents]) {
      expect(contrastRatio(evTheme.textPrimary, evTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(evTheme.textAccent, evTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(evTheme.textMuted, evTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(evTheme.textPrimary, evTheme.modalBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(evTheme.textPrimary, evTheme.inputBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(evTheme.ongoingNowFg, evTheme.ongoingNowBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(evTheme.pillUpcoming.fg, evTheme.pillUpcoming.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(evTheme.pillOngoing.fg, evTheme.pillOngoing.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(evTheme.pillCompleted.fg, evTheme.pillCompleted.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(evTheme.pillCancelled.fg, evTheme.pillCancelled.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(evTheme.pillPostponed.fg, evTheme.pillPostponed.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(evTheme.sumPurple.num, evTheme.sumPurple.gradient[0])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(evTheme.sumCyan.num, evTheme.sumCyan.gradient[0])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(evTheme.sumPeach.num, evTheme.sumPeach.gradient[0])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(evTheme.sumGreen.num, evTheme.sumGreen.gradient[0])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(evTheme.dateBlocks.purple.fg, evTheme.dateBlocks.purple.gradient[0])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(evTheme.dateBlocks.cyan.fg, evTheme.dateBlocks.cyan.gradient[0])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(evTheme.dateBlocks.pink.fg, evTheme.dateBlocks.pink.gradient[0])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(evTheme.dateBlocks.green.fg, evTheme.dateBlocks.green.gradient[0])).toBeGreaterThanOrEqual(4.5);
    }

    // Resources WCAG 2.2 AA contrast in Light & Dark modes
    const lightResources = getResourcesThemeTokens("light");
    const darkResources = getResourcesThemeTokens("dark");
    for (const resTheme of [lightResources, darkResources]) {
      expect(contrastRatio(resTheme.textPrimary, resTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.textAccent, resTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.textMuted, resTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.textPrimary, resTheme.itemBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.textMuted, resTheme.itemBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.actionBtnFg, resTheme.actionBtnBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.textPrimary, resTheme.modalBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.textPrimary, resTheme.previewPaperBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.badgePdfRed.fg, resTheme.badgePdfRed.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.badgePdfPurple.fg, resTheme.badgePdfPurple.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.badgeVideoBlue.fg, resTheme.badgeVideoBlue.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.badgeWorksheetGreen.fg, resTheme.badgeWorksheetGreen.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.playerFg, resTheme.playerBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.playerMuted, resTheme.playerBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.speedActiveFg, resTheme.speedActiveBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.speedIdleFg, resTheme.speedIdleBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(resTheme.toastFg, resTheme.toastBg)).toBeGreaterThanOrEqual(4.5);
      for (const palette of Object.values(resTheme.subjectPalettes)) {
        expect(contrastRatio(palette.fg, palette.gradient[0])).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(palette.fg, palette.gradient[1])).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(palette.countFg, palette.gradient[0])).toBeGreaterThanOrEqual(4.5);
      }
    }

    // Transport WCAG 2.2 AA contrast in Light & Dark modes
    const lightTransport = getTransportThemeTokens("light");
    const darkTransport = getTransportThemeTokens("dark");
    for (const trTheme of [lightTransport, darkTransport]) {
      expect(contrastRatio(trTheme.textPrimary, trTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.textAccent, trTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.textMuted, trTheme.cardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.textPrimary, trTheme.innerCardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.textMuted, trTheme.innerCardBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.badgeLive.fg, trTheme.badgeLive.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.badgeProgress.fg, trTheme.badgeProgress.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.badgeUpcoming.fg, trTheme.badgeUpcoming.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.badgeAlert.fg, trTheme.badgeAlert.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.badgeSos.fg, trTheme.badgeSos.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.badgeIdle.fg, trTheme.badgeIdle.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.badgeAnnouncement.fg, trTheme.badgeAnnouncement.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.shortcutLiveFg, trTheme.shortcutLiveBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.shortcutBusFg, trTheme.shortcutBusBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.shortcutRouteFg, trTheme.shortcutRouteBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.shortcutDriverFg, trTheme.shortcutDriverBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.shortcutUpdatesFg, trTheme.shortcutUpdatesBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.secondaryBtnFg, trTheme.secondaryBtnBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.mapLabelFg, trTheme.mapLabelBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(trTheme.toastFg, trTheme.toastBg)).toBeGreaterThanOrEqual(4.5);
    }

    // Subjects WCAG 2.2 AA contrast in Light & Dark modes
    const lightSubjects = getSubjectsThemeTokens("light");
    const darkSubjects = getSubjectsThemeTokens("dark");
    for (const subjTheme of [lightSubjects, darkSubjects]) {
      const surfaceHex = subjTheme.mode === "dark" ? "#141731" : "#FFFFFF";
      expect(contrastRatio(subjTheme.textPrimary, surfaceHex)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(subjTheme.textRoyal, surfaceHex)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(subjTheme.textMuted, surfaceHex)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(subjTheme.statusGreen, surfaceHex)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(subjTheme.textPurple, surfaceHex)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(subjTheme.textPrimary, subjTheme.modalBg)).toBeGreaterThanOrEqual(4.5);
      for (const pal of Object.values(subjTheme.palettes)) {
        expect(contrastRatio(pal.fg, pal.bg)).toBeGreaterThanOrEqual(4.5);
      }
    }

    // Academics WCAG 2.2 AA contrast in Light & Dark modes
    const lightAcademics = getAcademicsThemeTokens("light");
    const darkAcademics = getAcademicsThemeTokens("dark");
    for (const acadTheme of [lightAcademics, darkAcademics]) {
      const surfaceHex = acadTheme.mode === "dark" ? "#151936" : "#FFFFFF";
      expect(contrastRatio(acadTheme.textPrimary, surfaceHex)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(acadTheme.textRoyal, surfaceHex)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(acadTheme.textMuted, surfaceHex)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(acadTheme.textPurple, surfaceHex)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(acadTheme.textPrimary, acadTheme.modalBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(acadTheme.periodBadge.fg, acadTheme.periodBadge.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(acadTheme.classBadge.fg, acadTheme.classBadge.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(acadTheme.breakBanner.iconFg, acadTheme.breakBanner.iconBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(acadTheme.feedbackSuccess.fg, acadTheme.feedbackSuccess.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(acadTheme.feedbackError.fg, acadTheme.feedbackError.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(acadTheme.dangerChip.fg, acadTheme.dangerChip.bg)).toBeGreaterThanOrEqual(4.5);
      for (const fc of Object.values(acadTheme.featureCards)) {
        expect(contrastRatio(fc.iconFg, fc.iconBg)).toBeGreaterThanOrEqual(4.5);
      }
      for (const tile of Object.values(acadTheme.subjectTiles)) {
        expect(contrastRatio(tile.fg, tile.bg)).toBeGreaterThanOrEqual(4.5);
      }
      for (const badge of Object.values(acadTheme.leaveBadges)) {
        expect(contrastRatio(badge.fg, badge.bg)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("maintains full i18n key parity across en, hi, ar and marks Arabic as RTL", () => {
    const enKeys = collectLeafKeys(en);
    const hiKeys = collectLeafKeys(hi);
    const arKeys = collectLeafKeys(ar);

    expect(hiKeys).toEqual(enKeys);
    expect(arKeys).toEqual(enKeys);
    expect(isRtlLocale("ar")).toBe(true);
    expect(isRtlLocale("en")).toBe(false);
    expect(isRtlLocale("hi")).toBe(false);

    const i18n = createMobileI18n("hi");
    expect(i18n.t("tabs.home")).toBe("होम");
  });

  it("validates login and live bus schemas cleanly", () => {
    expect(() =>
      mobileLoginSchema.parse({
        identifier: "parent@school.example",
        appSurface: "campus",
      }),
    ).toThrow();

    const parsed = mobileLoginSchema.parse({
      identifier: "driver@school.example",
      password: "Password123!",
      appSurface: "driver",
    });
    expect(parsed.appSurface).toBe("driver");

    const ping = liveBusMutationSchema.parse({
      action: "INGEST_GPS_PING",
      tripId: "trip_1",
      lat: 18.5204,
      lng: 73.8567,
      speedKmh: 35,
    });
    expect(ping.action).toBe("INGEST_GPS_PING");

    expect(
      resolveLoginIdentifier({
        method: "userid",
        userId: "  STU-2026-01 ",
        email: "",
        countryCode: "+91",
        phone: "",
      }),
    ).toEqual({ valid: true, identifier: "STU-2026-01" });

    expect(
      resolveLoginIdentifier({
        method: "email",
        userId: "",
        email: "bad-email",
        countryCode: "+91",
        phone: "",
      }),
    ).toEqual({ valid: false, errorKey: "auth.errEmail" });

    expect(
      resolveLoginIdentifier({
        method: "phone",
        userId: "",
        email: "",
        countryCode: "+91",
        phone: "98765-43210",
      }),
    ).toEqual({ valid: true, identifier: "+919876543210" });

    expect(validateLoginCredential({ authMode: "password", password: "123", otpCode: "" })).toEqual({
      valid: false,
      errorKey: "auth.errPassword",
    });
    expect(validateLoginCredential({ authMode: "otp", password: "", otpCode: "123456" })).toEqual({
      valid: true,
    });
  });

  it("checks role surface gates, entitlements, and exact minor-unit INR formatting", () => {
    const entitlements = {
      planTier: "PROFESSIONAL",
      planCode: "professional",
      planName: "Professional",
      modules: {
        feeLedgers: true,
        transportLiveGps: true,
        portalParent: true,
        portalStudent: true,
        portalTeacher: true,
      },
    } as unknown as EffectiveTenantEntitlements;

    expect(isModuleEnabled(entitlements, "feeLedgers")).toBe(true);
    expect(
      resolveActiveCampusRole({
        id: "u1",
        loginId: "L1",
        name: "Parent One",
        email: null,
        phone: null,
        role: "PARENT",
        activeRole: "TEACHER",
        authorizedRoles: ["PARENT", "TEACHER"],
        schoolId: "s1",
        mustChangePassword: false,
        passwordStatus: "UPDATED",
      }),
    ).toBe("TEACHER");

    expect(
      isDriverSurfaceAuthorized({
        id: "d1",
        loginId: null,
        name: "Driver",
        email: null,
        phone: null,
        role: "DRIVER",
        authorizedRoles: [],
        schoolId: "s1",
        mustChangePassword: false,
        passwordStatus: "UPDATED",
      }),
    ).toBe(true);

    expect(
      isDriverSurfaceAuthorized({
        id: "t1",
        loginId: null,
        name: "Teacher",
        email: null,
        phone: null,
        role: "TEACHER",
        authorizedRoles: [],
        schoolId: "s1",
        mustChangePassword: false,
        passwordStatus: "UPDATED",
      }),
    ).toBe(true);

    expect(
      isDriverSurfaceAuthorized({
        id: "p1",
        loginId: null,
        name: "Parent",
        email: null,
        phone: null,
        role: "PARENT",
        authorizedRoles: ["PARENT"],
        schoolId: "s1",
        mustChangePassword: false,
        passwordStatus: "UPDATED",
      }),
    ).toBe(false);

    expect(
      isCampusStudentOrParentAuthorized({
        id: "t1",
        loginId: null,
        name: "Teacher",
        email: null,
        phone: null,
        role: "TEACHER",
        authorizedRoles: ["TEACHER"],
        schoolId: "s1",
        mustChangePassword: false,
        passwordStatus: "UPDATED",
      }),
    ).toBe(false);

    expect(
      isCampusStudentOrParentAuthorized({
        id: "p2",
        loginId: null,
        name: "Parent",
        email: null,
        phone: null,
        role: "PARENT",
        authorizedRoles: ["PARENT"],
        schoolId: "s1",
        mustChangePassword: false,
        passwordStatus: "UPDATED",
      }),
    ).toBe(true);

    expect(
      resolveActiveStaffAppMode(
        {
          id: "t1",
          loginId: null,
          name: "Teacher",
          email: null,
          phone: null,
          role: "TEACHER",
          authorizedRoles: ["TEACHER"],
          schoolId: "s1",
          mustChangePassword: false,
          passwordStatus: "UPDATED",
        },
        "DRIVER",
      ),
    ).toBe("TEACHER");

    expect(
      resolveActiveStaffAppMode(
        {
          id: "d1",
          loginId: null,
          name: "Driver",
          email: null,
          phone: null,
          role: "DRIVER",
          authorizedRoles: [],
          schoolId: "s1",
          mustChangePassword: false,
          passwordStatus: "UPDATED",
        },
        "TEACHER",
      ),
    ).toBe("DRIVER");

    const adminUser: MobileAuthUser = {
      id: "a1",
      loginId: null,
      name: "Admin",
      email: null,
      phone: null,
      role: "SCHOOL_ADMIN",
      authorizedRoles: [],
      schoolId: "s1",
      mustChangePassword: false,
      passwordStatus: "UPDATED",
    };
    expect(canSwitchStaffAppMode(adminUser)).toBe(true);
    expect(resolveActiveStaffAppMode(adminUser, null)).toBe("TEACHER");
    expect(resolveActiveStaffAppMode(adminUser, "DRIVER")).toBe("DRIVER");

    expect(formatInrFromPaise(125000)).toBe("₹1,250");
    expect(formatInrFromPaise(125050)).toBe("₹1,250.50");
  });

  it("attaches Bearer token, parses API errors, and invokes onUnauthorized on 401", async () => {
    const onUnauthorized = vi.fn();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, transport: { assigned: false, stops: [] } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { code: "UNAUTHENTICATED", message: "Token revoked" } }),
          { status: 401, headers: { "content-type": "application/json" } },
        ),
      );

    const client = new ScholoNixMobileClient({
      baseUrl: "https://school.scholonix.example/",
      getToken: async () => "tok_test_123",
      onUnauthorized,
      fetchImpl: fetchMock,
    });

    const tr = await client.getCampusTransport("stu_1");
    expect(tr.success).toBe(true);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "https://school.scholonix.example/api/mobile/transport?studentId=stu_1",
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer tok_test_123" }),
      }),
    );

    expect(client.buildLiveStreamUrl("trip/1")).toBe(
      "https://school.scholonix.example/api/school/transport/live/stream?tripId=trip%2F1",
    );

    await expect(client.getTransportWorkspace()).rejects.toBeInstanceOf(MobileApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it("flushes offline queue items in FIFO order, retains on transient failure, and drops terminal errors", async () => {
    const storage = new MemoryQueueStorage();
    const queue = new OfflineActionQueue<{ seq: number }>({
      storageKey: "test_q",
      storage,
    });

    await queue.enqueue("PING", { seq: 1 });
    await queue.enqueue("BAD", { seq: 2 });
    await queue.enqueue("PING", { seq: 3 });

    const first = await queue.flush(async (item) => {
      if (item.payload.seq === 1) return { ok: true };
      if (item.payload.seq === 2) return { ok: false, drop: true, error: "400" };
      return { ok: false, error: "Offline" };
    });

    expect(first).toEqual({ processed: 1, dropped: 1, remaining: 1 });
    const rest = await queue.list();
    expect(rest[0]?.payload.seq).toBe(3);
    expect(rest[0]?.attempts).toBe(1);

    const rehydrated = new OfflineActionQueue<{ seq: number }>({
      storageKey: "test_q",
      storage,
    });
    const second = await rehydrated.flush(async () => ({ ok: true }));
    expect(second).toEqual({ processed: 1, dropped: 0, remaining: 0 });
  });

  it("keeps Campus App strictly free of background location while Driver App configures it", () => {
    const campusCfg = JSON.parse(
      fs.readFileSync(path.resolve("apps/campus/app.json"), "utf8"),
    ) as { expo: { android?: { blockedPermissions?: string[] }; ios?: { infoPlist?: Record<string, unknown> } } };

    const driverCfg = JSON.parse(
      fs.readFileSync(path.resolve("apps/driver/app.json"), "utf8"),
    ) as { expo: { android?: { permissions?: string[] }; ios?: { infoPlist?: Record<string, unknown> } } };

    expect(campusCfg.expo.android?.blockedPermissions).toContain(
      "android.permission.ACCESS_BACKGROUND_LOCATION",
    );
    expect(campusCfg.expo.ios?.infoPlist?.UIBackgroundModes).toBeUndefined();

    expect(driverCfg.expo.android?.permissions).toContain(
      "ACCESS_BACKGROUND_LOCATION",
    );
    expect(driverCfg.expo.android?.permissions).toContain(
      "ACCESS_FINE_LOCATION",
    );
    expect(driverCfg.expo.ios?.infoPlist?.UIBackgroundModes).toContain("location");
  });
});

describe("password recovery flow contracts", () => {
  it("resolves email and phone recovery identifiers to backend OTP channels", () => {
    expect(
      resolveRecoveryIdentifier({
        method: "email",
        email: " Parent.User@School.edu ",
        countryCode: "+91",
        phone: "",
      }),
    ).toEqual({
      valid: true,
      identifier: "parent.user@school.edu",
      channel: "EMAIL",
    });

    expect(
      resolveRecoveryIdentifier({
        method: "phone",
        email: "",
        countryCode: "+91",
        phone: "98765 43210",
      }),
    ).toEqual({
      valid: true,
      identifier: "+919876543210",
      channel: "SMS",
    });

    expect(
      resolveRecoveryIdentifier({
        method: "email",
        email: "invalid-email",
        countryCode: "+91",
        phone: "",
      }),
    ).toEqual({
      valid: false,
      errorKey: "auth.errEmail",
    });
  });

  it("evaluates all 5 password strength requirements accurately", () => {
    const weak = evaluatePasswordStrength("abc12");
    expect(weak.allMet).toBe(false);
    expect(weak.rules).toEqual({
      length: false,
      upper: false,
      lower: true,
      number: true,
      special: false,
    });

    const missingSpecial = evaluatePasswordStrength("ScholoNix2026");
    expect(missingSpecial.allMet).toBe(false);
    expect(missingSpecial.rules.special).toBe(false);

    const strong = evaluatePasswordStrength("ScholoNix@2026");
    expect(strong.allMet).toBe(true);
    expect(Object.values(strong.rules).every(Boolean)).toBe(true);
  });

  it("calls POST /api/auth/reset-password with expected payload", async () => {
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: { reset: true } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const client = new ScholoNixMobileClient({
      baseUrl: "http://localhost:3000/",
      fetchImpl: fetchSpy as unknown as typeof fetch,
    });

    await client.resetPassword({
      recipient: "parent@school.edu",
      channel: "email",
      verificationToken: "tok_abc123",
      password: "NewPassword@123",
      confirmPassword: "NewPassword@123",
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://localhost:3000/api/auth/reset-password");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      recipient: "parent@school.edu",
      channel: "email",
      verificationToken: "tok_abc123",
      password: "NewPassword@123",
      confirmPassword: "NewPassword@123",
    });
  });

  it("never binds ScholoNixMobileClient instance as `this` when invoking fetch", async () => {
    let wasReceiverClient = true;
    function strictWindowFetch(this: unknown): Promise<Response> {
      if (this !== undefined && this !== globalThis) {
        wasReceiverClient = true;
        return Promise.reject(
          new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation"),
        );
      }
      wasReceiverClient = false;
      return Promise.resolve(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    }

    const client = new ScholoNixMobileClient({
      baseUrl: "http://localhost:3000",
      fetchImpl: strictWindowFetch as unknown as typeof fetch,
    });

    await expect(
      client.login({
        identifier: "SNX-P-SNX2-786195",
        password: "SecretPassword@1",
        appSurface: "campus",
      }),
    ).resolves.toEqual({ ok: true });
    expect(wasReceiverClient).toBe(false);
  });

  it("never resolves cleartext localhost in production APK builds and evicts stale persisted localhost URLs", () => {
    expect(isCleartextLocalhostUrl("http://localhost:3000")).toBe(true);
    expect(isCleartextLocalhostUrl("http://127.0.0.1:3000/")).toBe(true);
    expect(isCleartextLocalhostUrl("http://10.0.2.2:3000")).toBe(true);
    expect(isCleartextLocalhostUrl("https://www.scholonix.com")).toBe(false);

    // Production fallback when EXPO_PUBLIC_API_URL is unset or accidentally localhost
    expect(resolveDefaultMobileApiUrl({ envUrl: "", isProduction: true })).toBe(
      PRODUCTION_SAAS_API_URL,
    );
    expect(
      resolveDefaultMobileApiUrl({ envUrl: "http://localhost:3000", isProduction: true }),
    ).toBe(PRODUCTION_SAAS_API_URL);
    expect(
      resolveDefaultMobileApiUrl({
        envUrl: "https://www.scholonix.com/",
        isProduction: true,
      }),
    ).toBe("https://www.scholonix.com");

    // Local dev mode keeps http://localhost:3000
    expect(resolveDefaultMobileApiUrl({ envUrl: "", isProduction: false })).toBe(
      "http://localhost:3000",
    );

    // Hydration cleans stale SecureStore http://localhost:3000 in production builds
    expect(
      resolveHydratedMobileApiUrl("http://localhost:3000", PRODUCTION_SAAS_API_URL, {
        isProduction: true,
      }),
    ).toEqual({ url: PRODUCTION_SAAS_API_URL, clearedStale: true });

    expect(
      resolveHydratedMobileApiUrl("https://school.scholonix.com/", PRODUCTION_SAAS_API_URL, {
        isProduction: true,
      }),
    ).toEqual({ url: "https://school.scholonix.com", clearedStale: false });

    expect(
      resolveHydratedMobileApiUrl("http://localhost:3000", "http://localhost:3000", {
        isProduction: false,
      }),
    ).toEqual({ url: "http://localhost:3000", clearedStale: false });
  });

  it("generates a valid single-page PDF-1.4 exam marksheet report", () => {
    const pdf = buildExamResultPdf({
      schoolName: "Greenwood Public School",
      studentName: "Ananya Biswas",
      studentMeta: "Class 5  •  Section A",
      examTitle: "Half Yearly Examination (Term-1)",
      examDate: "Dec 2026",
      academicYear: "2026–27",
      obtainedMarks: 528,
      maxMarks: 600,
      percentage: 88,
      grade: "A",
      subjects: [
        { subject: "English", marksObtained: 92, maxMarks: 100, percentage: 92, grade: "A+" },
        { subject: "Mathematics", marksObtained: 88, maxMarks: 100, percentage: 88, grade: "A" },
      ],
    });

    expect(pdf.startsWith("%PDF-1.4\n")).toBe(true);
    expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(pdf).toContain("Greenwood Public School");
    expect(pdf).toContain("Ananya Biswas");
    expect(pdf).toContain("Half Yearly Examination \\(Term-1\\)");
    expect(pdf).toContain("528 / 600");
    expect(pdf).toContain("English");
  });

  it("generates a valid single-page PDF-1.4 fee invoice / receipt document", () => {
    const pdf = buildFeePdf({
      schoolName: "Demo Public School",
      documentTitle: "Fee Invoice INV-2026-001",
      studentName: "Demo Student",
      studentMeta: "Class 5 - Section A",
      admissionNumber: "STU10001",
      academicYear: "2026-27",
      referenceLabel: "Due: 30 Dec 2026",
      summaryRightTop: "Total: Rs 6,000",
      summaryRightBottom: "Paid: Rs 6,000 | Balance: Rs 0",
      headers: ["FEE HEAD", "AMOUNT", "PAID", "DUE"],
      rows: [
        { label: "Tuition Fee", col1: "Rs 6,000", col2: "Rs 6,000", col3: "Rs 0" },
      ],
      footerSummary: "Status: PAID",
    });

    expect(pdf.startsWith("%PDF-1.4\n")).toBe(true);
    expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(pdf).toContain("Demo Public School");
    expect(pdf).toContain("Fee Invoice INV-2026-001");
    expect(pdf).toContain("Tuition Fee");
  });

  it("detects and clears expired ImageKit / signed media URLs", () => {
    const expiredIk =
      "https://ik.imagekit.io/demo/school/photo.jpg?ik-t=1700000000&ik-s=abc";
    const freshIk =
      "https://ik.imagekit.io/demo/school/photo.jpg?ik-t=1900000000&ik-s=abc";
    const plainUrl = "https://ik.imagekit.io/demo/school/public-logo.png";

    const fixedNowMs = 1797352583 * 1000;
    expect(isExpiredSignedMediaUrl(expiredIk, fixedNowMs)).toBe(true);
    expect(resolveValidMediaUrl(expiredIk, fixedNowMs)).toBeNull();
    expect(isExpiredSignedMediaUrl(freshIk, fixedNowMs)).toBe(false);
    expect(resolveValidMediaUrl(freshIk, fixedNowMs)).toBe(freshIk);
    expect(isExpiredSignedMediaUrl(plainUrl, fixedNowMs)).toBe(false);
    expect(resolveValidMediaUrl(plainUrl, fixedNowMs)).toBe(plainUrl);
  });

  it("pins Android Gradle wrapper to Kotlin-2.2-compatible 9.4.1 in Campus & Driver apps", async () => {
    const req = createRequire(import.meta.url);
    const campusApp = JSON.parse(
      fs.readFileSync(path.resolve("apps/campus/app.json"), "utf8"),
    ) as { expo: { plugins: unknown[] } };
    const driverApp = JSON.parse(
      fs.readFileSync(path.resolve("apps/driver/app.json"), "utf8"),
    ) as { expo: { plugins: unknown[] } };

    for (const appCfg of [campusApp, driverApp]) {
      const entry = appCfg.expo.plugins.find(
        (p) =>
          Array.isArray(p) &&
          p[0] === "../../packages/mobile-shared/gradle-wrapper-plugin.js",
      ) as [string, { version?: string }] | undefined;
      expect(entry?.[1]?.version).toBe("9.4.1");
    }

    const withGradleWrapper = req(
      path.resolve("packages/mobile-shared/gradle-wrapper-plugin.js"),
    ) as (
      cfg: { name: string; slug: string; mods?: Record<string, unknown> },
      props?: { version?: string },
    ) => {
      mods?: {
        android?: {
          dangerous?: (cfg: {
            modRequest: { platformProjectRoot: string };
          }) => Promise<unknown>;
        };
      };
    };

    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "scholonix-gradle-"));
    try {
      const wrapperDir = path.join(tmpRoot, "gradle", "wrapper");
      fs.mkdirSync(wrapperDir, { recursive: true });
      const wrapperPath = path.join(wrapperDir, "gradle-wrapper.properties");
      fs.writeFileSync(
        wrapperPath,
        [
          "distributionBase=GRADLE_USER_HOME",
          "distributionPath=wrapper/dists",
          "distributionUrl=https\\://services.gradle.org/distributions/gradle-9.9.4-bin.zip",
          "distributionSha256Sum=stalehash123",
          "validateDistributionUrl=true",
        ].join("\n"),
        "utf8",
      );

      const modded = withGradleWrapper({ name: "Test", slug: "test" }, { version: "9.4.1" });
      await modded.mods?.android?.dangerous?.({
        modRequest: { platformProjectRoot: tmpRoot },
      });

      const updated = fs.readFileSync(wrapperPath, "utf8");
      expect(updated).toContain(
        "distributionUrl=https\\://services.gradle.org/distributions/gradle-9.4.1-bin.zip",
      );
      expect(updated).not.toContain("gradle-9.9.4-bin.zip");
      expect(updated).not.toContain("distributionSha256Sum");
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it("credits category-targeted fee payments to matching assignments first in buildPortalFeeBreakdownAndInvoices", () => {
    const out = buildPortalFeeBreakdownAndInvoices({
      assignments: [
        {
          id: "a1",
          feeHeadId: "h1",
          feeHeadName: "Tuition Fee",
          category: "TUITION",
          academicYear: "2026 – 2027",
          amountPaise: 500_000,
          dueDate: "2026-04-10",
          assignedAt: "2026-04-01T00:00:00.000Z",
        },
        {
          id: "a2",
          feeHeadId: "h2",
          feeHeadName: "Transport Fee",
          category: "TRANSPORT",
          academicYear: "2026 – 2027",
          amountPaise: 150_000,
          dueDate: "2026-05-10",
          assignedAt: "2026-04-01T00:00:00.000Z",
        },
      ],
      concessionPaise: 0,
      paidPaise: 150_000,
      payments: [{ feeHeadLabel: "Transport Fee", amountPaise: 150_000 }],
      todayIso: "2026-12-17",
    });

    const tuition = out.feeAssignments.find((a) => a.id === "a1");
    const transport = out.feeAssignments.find((a) => a.id === "a2");
    expect(transport).toMatchObject({ paidPaise: 150_000, duePaise: 0 });
    expect(tuition).toMatchObject({ paidPaise: 0, duePaise: 500_000 });
    expect(out.invoices.find((i) => i.id === "inv-a2")?.status).toBe("PAID");
    expect(out.invoices.find((i) => i.id === "inv-a1")?.status).toBe("OVERDUE");
  });

  it("never renders teacher relation labels like Class Teacher as a subject in Campus Subjects", () => {
    const subjectsScreenSource = fs.readFileSync(
      path.resolve("apps/campus/app/(tabs)/subjects.tsx"),
      "utf8",
    );
    const subjectsViewSource = fs.readFileSync(
      path.resolve("packages/mobile-ui/src/subjects-view.tsx"),
      "utf8",
    );
    expect(subjectsScreenSource).toContain("isNonSubjectRoleLabel");
    expect(subjectsScreenSource).not.toContain("id: `tr_${tr.id}`");
    expect(subjectsViewSource).toContain('"class teacher"');
  });

  it("validates school UPI ID, Indian mobile + handle VPA derivation, placeholder rejection, and UTR format", () => {
    const mobileCfg = resolveValidatedPaymentReceiverConfig({
      receiverType: "MOBILE_UPI",
      merchantPhone: "+91 98765 43210",
      upiHandle: "@okaxis",
      payeeName: "Sunrise Public School",
      isUpiActive: true,
      schoolName: "Sunrise Public School",
    });
    expect(mobileCfg.upiId).toBe("9876543210@okaxis");
    expect(mobileCfg.merchantPhone).toBe("9876543210");

    expect(() =>
      resolveValidatedPaymentReceiverConfig({
        receiverType: "UPI_ID",
        upiId: "school@upi",
        payeeName: "Sunrise Public School",
        isUpiActive: true,
        schoolName: "Sunrise Public School",
      }),
    ).toThrow(/Placeholder UPI ID/);

    expect(() =>
      resolveValidatedPaymentReceiverConfig({
        receiverType: "MOBILE_UPI",
        merchantPhone: "12345",
        upiHandle: "@ybl",
        payeeName: "Sunrise Public School",
        isUpiActive: true,
        schoolName: "Sunrise Public School",
      }),
    ).toThrow(/Invalid mobile number/);

    expect(normalizeAndValidateUtr(" 432198765432 ")).toBe("432198765432");
    expect(() => normalizeAndValidateUtr("12")).toThrow(/valid 10/);
  });
});
