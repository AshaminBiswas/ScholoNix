import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useTranslation } from "react-i18next";
import { Briefcase, Globe, LogOut, MapPin } from "lucide-react-native";
import {
  canSwitchStaffAppMode,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
  TYPOGRAPHY,
  type MobileLocale,
  type StaffAppMode,
  type ThemePreference,
} from "@scholonix/mobile-shared";
import {
  AppCard,
  OfflineBanner,
  PrimaryButton,
  ScreenScaffold,
  StatusBadge,
  TopHeaderBar,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import {
  ensureDriverLocationPermissions,
  stopDriverBackgroundTracking,
} from "../../src/services/location-task";
import { useDriverStore } from "../../src/stores/driver-store";

export default function DriverSettingsScreen() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const router = useRouter();

  const user = useDriverStore((s) => s.user);
  const school = useDriverStore((s) => s.school);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const setPreferredStaffMode = useDriverStore((s) => s.setPreferredStaffMode);
  const themePreference = useDriverStore((s) => s.themePreference);
  const setThemePreference = useDriverStore((s) => s.setThemePreference);
  const locale = useDriverStore((s) => s.locale);
  const setLocale = useDriverStore((s) => s.setLocale);
  const signOut = useDriverStore((s) => s.signOut);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);
  const canSwitchMode = canSwitchStaffAppMode(user);

  const [permStatus, setPermStatus] = useState<{ foreground: boolean; background: boolean } | null>(
    null,
  );

  const handleRequestPermissions = async () => {
    const res = await ensureDriverLocationPermissions();
    setPermStatus(res);
  };

  const handleSwitchStaffMode = async (nextMode: StaffAppMode) => {
    if (nextMode === "TEACHER") {
      await stopDriverBackgroundTracking().catch(() => undefined);
    }
    await setPreferredStaffMode(nextMode);
    router.replace((nextMode === "TEACHER" ? "/(driver)/teacher-home" : "/(driver)") as Href);
  };

  const handleSignOut = async () => {
    await stopDriverBackgroundTracking().catch(() => undefined);
    await signOut();
  };

  const themes: readonly ThemePreference[] = ["light", "dark", "system"];
  const locales: readonly { id: MobileLocale; label: string }[] = [
    { id: "en", label: "EN" },
    { id: "hi", label: "HI" },
    { id: "ar", label: "AR" },
  ];

  return (
    <ScreenScaffold>
      <TopHeaderBar
        title={t("tabs.settings")}
        subtitle={school?.name || user?.email || user?.phone || undefined}
      />
      <OfflineBanner />

      <AppCard>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm }}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>{user?.name}</Text>
            <Text style={[styles.caption, { color: colors.textMuted }]}>
              {user?.role} · {user?.phone || user?.email}
            </Text>
          </View>
          <StatusBadge
            label={staffMode === "TEACHER" ? t("driver.teacherModeLabel") : t("driver.driverModeLabel")}
            tone="brand"
          />
        </View>
      </AppCard>

      {canSwitchMode ? (
        <AppCard>
          <View style={styles.iconRow}>
            <Briefcase size={17} color={colors.brandAccent} />
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {t("driver.portalModeTitle")}
            </Text>
          </View>
          <View style={styles.chipRow}>
            {(
              [
                { mode: "TEACHER", label: t("driver.switchToTeacherMode") },
                { mode: "DRIVER", label: t("driver.switchToDriverMode") },
              ] as const
            ).map((opt) => {
              const active = staffMode === opt.mode;
              return (
                <Pressable
                  key={opt.mode}
                  onPress={() => void handleSwitchStaffMode(opt.mode)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.brandPrimary : colors.backgroundSecondary,
                      borderColor: active ? colors.brandPrimary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? colors.brandOnPrimary : colors.textPrimary },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </AppCard>
      ) : null}

      {staffMode === "DRIVER" ? (
        <AppCard>
          <View style={styles.iconRow}>
            <MapPin size={17} color={colors.brandAccent} />
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {t("driver.gpsStatus")}
            </Text>
          </View>
          <Text style={[styles.caption, { color: colors.textSecondary }]}>
            {t("driver.gpsPermissionRequired")}
          </Text>
          {permStatus ? (
            <StatusBadge
              label={`FG: ${permStatus.foreground ? "OK" : "NO"} · BG: ${permStatus.background ? "OK" : "NO"}`}
              tone={permStatus.background ? "success" : "warning"}
            />
          ) : null}
          <PrimaryButton
            label={t("driver.requestGps")}
            onPress={() => void handleRequestPermissions()}
            variant="secondary"
          />
        </AppCard>
      ) : (
        <AppCard>
          <View style={styles.iconRow}>
            <MapPin size={17} color={colors.textMuted} />
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {t("driver.gpsStatus")}
            </Text>
          </View>
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            {t("driver.driverGpsNotRequired")}
          </Text>
        </AppCard>
      )}

      <AppCard>
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          {t("common.themeLabel")}
        </Text>
        <View style={styles.chipRow}>
          {themes.map((pref) => {
            const active = themePreference === pref;
            return (
              <Pressable
                key={pref}
                onPress={() => void setThemePreference(pref)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.brandPrimary : colors.backgroundSecondary,
                    borderColor: active ? colors.brandPrimary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? colors.brandOnPrimary : colors.textPrimary },
                  ]}
                >
                  {pref.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </AppCard>

      <AppCard>
        <View style={styles.iconRow}>
          <Globe size={17} color={colors.brandAccent} />
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t("common.languageLabel")}
          </Text>
        </View>
        <View style={styles.chipRow}>
          {locales.map((loc) => {
            const active = locale === loc.id;
            return (
              <Pressable
                key={loc.id}
                onPress={() => void setLocale(loc.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.brandPrimary : colors.backgroundSecondary,
                    borderColor: active ? colors.brandPrimary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? colors.brandOnPrimary : colors.textPrimary },
                  ]}
                >
                  {loc.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </AppCard>

      <Pressable
        onPress={() => void handleSignOut()}
        style={[
          styles.signOutBtn,
          { backgroundColor: colors.dangerBg, borderColor: colors.dangerText },
        ]}
      >
        <LogOut size={16} color={colors.dangerText} />
        <Text style={[styles.signOutText, { color: colors.dangerText }]}>
          {t("common.signOut")}
        </Text>
      </Pressable>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  iconRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  title: { fontSize: TYPOGRAPHY.headingSize, fontWeight: "800" },
  caption: { fontSize: TYPOGRAPHY.captionSize },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  chip: {
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
  },
  chipText: { fontSize: TYPOGRAPHY.captionSize, fontWeight: "700" },
  signOutBtn: {
    minHeight: 46,
    borderRadius: RADII.button,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
  },
  signOutText: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "800" },
});
