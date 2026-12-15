import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { LogOut, MapPin } from "lucide-react-native";
import {
  RADII,
  SPACING,
  TYPOGRAPHY,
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

  const user = useDriverStore((s) => s.user);
  const themePreference = useDriverStore((s) => s.themePreference);
  const setThemePreference = useDriverStore((s) => s.setThemePreference);
  const signOut = useDriverStore((s) => s.signOut);

  const [permStatus, setPermStatus] = useState<{ foreground: boolean; background: boolean } | null>(
    null,
  );

  const handleRequestPermissions = async () => {
    const res = await ensureDriverLocationPermissions();
    setPermStatus(res);
  };

  const handleSignOut = async () => {
    await stopDriverBackgroundTracking();
    await signOut();
  };

  const themes: readonly ThemePreference[] = ["light", "dark", "system"];

  return (
    <ScreenScaffold>
      <TopHeaderBar title={t("tabs.settings")} subtitle={user?.email || user?.phone || undefined} />
      <OfflineBanner />

      <AppCard>
        <Text style={[styles.title, { color: colors.textPrimary }]}>{user?.name}</Text>
        <Text style={[styles.caption, { color: colors.textMuted }]}>
          {user?.role} · {user?.phone || user?.email}
        </Text>
      </AppCard>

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
