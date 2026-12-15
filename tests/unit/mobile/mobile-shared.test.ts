import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  DARK_THEME,
  LIGHT_THEME,
  MemoryQueueStorage,
  MobileApiError,
  OfflineActionQueue,
  PRODUCTION_SAAS_API_URL,
  ScholoNixMobileClient,
  ar,
  contrastRatio,
  createMobileI18n,
  en,
  evaluatePasswordStrength,
  formatInrFromPaise,
  getAttendanceThemeTokens,
  getLoginThemeTokens,
  getNotificationsThemeTokens,
  getOnboardingThemeTokens,
  getParentDashboardTokens,
  getProfileThemeTokens,
  getRecoveryThemeTokens,
  hi,
  isCleartextLocalhostUrl,
  isDriverSurfaceAuthorized,
  isModuleEnabled,
  isRtlLocale,
  liveBusMutationSchema,
  mobileLoginSchema,
  resolveActiveCampusRole,
  resolveDefaultMobileApiUrl,
  resolveHydratedMobileApiUrl,
  resolveLoginIdentifier,
  resolveRecoveryIdentifier,
  validateLoginCredential,
  type EffectiveTenantEntitlements,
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
    expect(contrastRatio(darkProf.verifiedText, darkProf.verifiedBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkProf.editingBadgeText, darkProf.editingBadgeBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkProf.logoutText, darkProf.logoutBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkProf.editFieldText, darkProf.editFieldBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkProf.accentCountText, "#0C103A")).toBeGreaterThanOrEqual(4.5);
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
});
