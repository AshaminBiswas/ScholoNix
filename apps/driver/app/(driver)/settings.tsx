import React, { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Bell,
  Briefcase,
  Globe,
  GraduationCap,
  LogOut,
  Mail,
  Palette,
  Phone,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react-native";
import {
  canSwitchStaffAppMode,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
  TYPOGRAPHY,
  type MobileLocale,
  type ThemePreference,
} from "@scholonix/mobile-shared";
import { AppPermissionsModal, type AppPermissionItem } from "@scholonix/mobile-ui";
import {
  AppCard,
  PrimaryButton,
  ScreenScaffold,
  StatusBadge,
  TeacherHeroHeader,
  TopHeaderBar,
} from "../../src/components/ui";
import { TeacherVerificationModal } from "../../src/components/teacher-verification-modal";
import { useAppTheme } from "../../src/providers/app-providers";
import {
  type DriverPermissionSnapshot,
  ensureDriverLocationPermissions,
  getDriverPermissionState,
  getTeacherNotificationPermissionState,
  openDriverPermissionSettings,
  requestTeacherNotificationPermission,
  stopDriverBackgroundTracking,
} from "../../src/services/location-task";
import { useDriverStore } from "../../src/stores/driver-store";

export default function DriverSettingsScreen() {
  const { t } = useTranslation();
  const { mode, colors } = useAppTheme();
  const router = useRouter();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const school = useDriverStore((s) => s.school);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const setPreferredStaffMode = useDriverStore((s) => s.setPreferredStaffMode);
  const themePreference = useDriverStore((s) => s.themePreference);
  const locale = useDriverStore((s) => s.locale);
  const setThemePreference = useDriverStore((s) => s.setThemePreference);
  const setLocale = useDriverStore((s) => s.setLocale);
  const signOut = useDriverStore((s) => s.signOut);
  const getClient = useDriverStore((s) => s.getClient);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);
  const canSwitchMode = canSwitchStaffAppMode(user);
  const isTeacher = staffMode === "TEACHER";

  const [perms, setPerms] = useState<DriverPermissionSnapshot | null>(null);
  const [notifPerm, setNotifPerm] = useState<{ notifications: boolean; canAskAgain: boolean } | null>(
    null,
  );
  const [permModalOpen, setPermModalOpen] = useState(false);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [permBusy, setPermBusy] = useState(false);

  const { data: teacherPortal } = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token) && isTeacher,
    queryFn: () => getClient().getTeacherPortal(),
    staleTime: 60_000,
  });

  useEffect(() => {
    let active = true;
    if (isTeacher) {
      getTeacherNotificationPermissionState()
        .then((res) => {
          if (active) setNotifPerm(res);
        })
        .catch(() => {
          // ignore
        });
    } else {
      getDriverPermissionState()
        .then((res) => {
          if (active) setPerms(res);
        })
        .catch(() => {
          // ignore
        });
    }
    return () => {
      active = false;
    };
  }, [isTeacher]);

  const handleRequestPerms = async () => {
    setPermBusy(true);
    try {
      if (isTeacher) {
        const granted = await requestTeacherNotificationPermission();
        const updated = await getTeacherNotificationPermissionState();
        setNotifPerm(updated);
        if (granted) {
          setPermModalOpen(false);
        }
      } else {
        const res = await ensureDriverLocationPermissions();
        const updated = await getDriverPermissionState();
        setPerms(updated);
        if (res.foreground && res.notifications) {
          setPermModalOpen(false);
        }
      }
    } finally {
      setPermBusy(false);
    }
  };

  const teacherModalItems: AppPermissionItem[] = [
    {
      id: "notifications",
      icon: "notifications",
      title: t("permissions.notificationsTitle"),
      description: t("permissions.notificationsDescTeacher"),
      status: notifPerm?.notifications
        ? "granted"
        : notifPerm?.canAskAgain === false
          ? "denied"
          : "undetermined",
    },
  ];

  const driverModalItems: AppPermissionItem[] = [
    {
      id: "foreground",
      icon: "location",
      title: t("permissions.locationTitle"),
      description: t("permissions.locationDescDriver"),
      status: perms?.foreground
        ? "granted"
        : perms?.canAskAgain === false
          ? "denied"
          : "undetermined",
    },
    {
      id: "background",
      icon: "backgroundLocation",
      title: t("permissions.backgroundLocationTitle"),
      description: t("permissions.backgroundLocationDescDriver"),
      status: perms?.background
        ? "granted"
        : perms?.canAskAgain === false
          ? "denied"
          : "undetermined",
    },
    {
      id: "notifications",
      icon: "notifications",
      title: t("permissions.notificationsTitle"),
      description: t("permissions.notificationsDescDriver"),
      status: perms?.notifications ? "granted" : "undetermined",
    },
  ];

  const handleSignOut = () => {
    Alert.alert(t("common.signOut"), t("driver.settingsTitle"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.signOut"),
        style: "destructive",
        onPress: () => {
          void (async () => {
            await stopDriverBackgroundTracking();
            await signOut();
            router.replace("/login" as Href);
          })();
        },
      },
    ]);
  };

  const teacherProfile = teacherPortal?.teacher ?? null;
  const unreadNotifs = (teacherPortal?.notifications ?? []).filter(
    (n) => !n.read && !n.isRead,
  ).length;
  const subjectsList = (teacherProfile?.subjects ?? []).filter(
    (s) => s && s.toLowerCase() !== "class teacher",
  );
  const assignedClasses = teacherProfile?.assignedClasses ?? [];

  const hero = isTeacher ? (
    <TeacherHeroHeader
      schoolName={teacherPortal?.schoolInfo?.name ?? school?.name ?? "ScholoNix"}
      schoolLogoUrl={school?.logoUrl}
      teacherName={teacherProfile?.fullName ?? user?.name ?? t("teacher.welcomeTag")}
      subtitle={
        teacherProfile
          ? `${teacherProfile.designation} · ${teacherProfile.employeeCode}`
          : t("tabs.teacherProfile")
      }
      badgeText={teacherProfile?.department ?? t("driver.teacherModeLabel")}
      unreadCount={unreadNotifs}
      onPressNotifications={() => router.push("/(driver)/teacher-home" as Href)}
    />
  ) : undefined;

  return (
    <ScreenScaffold hero={hero}>
      {!isTeacher ? (
        <TopHeaderBar
          title={t("driver.settingsTitle")}
          subtitle={`${user?.name ?? ""} · ${school?.name ?? ""}`}
        />
      ) : null}

      {/* TEACHER PROFILE DETAILS */}
      {isTeacher ? (
        <AppCard>
          <View style={styles.rowBetween}>
            <View style={styles.iconRow}>
              <GraduationCap size={18} color={colors.brandAccent} />
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                {t("teacher.teacherProfileTitle")}
              </Text>
            </View>
            {teacherProfile ? (
              <StatusBadge label={teacherProfile.employeeCode} tone="brand" />
            ) : null}
          </View>

          <View style={[styles.infoBox, { backgroundColor: colors.backgroundSecondary, borderColor: colors.border }]}>
            <View style={styles.infoLine}>
              <Briefcase size={14} color={colors.brandAccent} />
              <Text style={[styles.infoText, { color: colors.textPrimary }]}>
                {teacherProfile
                  ? `${teacherProfile.designation} · ${teacherProfile.department}`
                  : user?.role ?? "TEACHER"}
              </Text>
            </View>
            {teacherProfile ? (
              <View style={styles.infoLine}>
                <Sparkles size={14} color={colors.brandAccent} />
                <Text style={[styles.infoText, { color: colors.textSecondary }]}>
                  {t("teacher.weeklyLoadLabel", { periods: teacherProfile.weeklyLoadPeriods })}
                </Text>
              </View>
            ) : null}
            <View style={styles.infoLine}>
              <Mail size={14} color={colors.textMuted} />
              <Text style={[styles.infoText, { color: colors.textSecondary }]}>
                {teacherPortal?.contactVerification?.email ??
                  teacherProfile?.email ??
                  user?.email ??
                  "—"}
              </Text>
              <StatusBadge
                label={
                  (teacherPortal?.contactVerification?.emailVerified ?? user?.emailVerified)
                    ? t("teacher.verifiedBadge")
                    : t("teacher.pendingBadge")
                }
                tone={
                  (teacherPortal?.contactVerification?.emailVerified ?? user?.emailVerified)
                    ? "success"
                    : "warning"
                }
              />
            </View>
            <View style={styles.infoLine}>
              <Phone size={14} color={colors.textMuted} />
              <Text style={[styles.infoText, { color: colors.textSecondary }]}>
                {teacherPortal?.contactVerification?.phone ??
                  teacherProfile?.phone ??
                  user?.phone ??
                  "—"}
              </Text>
              <StatusBadge
                label={
                  (teacherPortal?.contactVerification?.phoneVerified ?? user?.phoneVerified)
                    ? t("teacher.verifiedBadge")
                    : t("teacher.pendingBadge")
                }
                tone={
                  (teacherPortal?.contactVerification?.phoneVerified ?? user?.phoneVerified)
                    ? "success"
                    : "warning"
                }
              />
            </View>
          </View>

          {!(
            (teacherPortal?.contactVerification?.emailVerified ?? user?.emailVerified) &&
            (teacherPortal?.contactVerification?.phoneVerified ?? user?.phoneVerified)
          ) ? (
            <PrimaryButton
              label={t("teacher.verifyNowBtn")}
              onPress={() => setVerifyModalOpen(true)}
            />
          ) : null}

          {subjectsList.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={[styles.caption, { color: colors.textMuted, fontWeight: "700" }]}>
                {t("teacher.subjectsTaughtLabel")}
              </Text>
              <View style={styles.chipRow}>
                {subjectsList.map((sub) => (
                  <StatusBadge key={sub} label={sub} tone="info" />
                ))}
              </View>
            </View>
          ) : null}

          {assignedClasses.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={[styles.caption, { color: colors.textMuted, fontWeight: "700" }]}>
                {t("teacher.classesAssigned", { count: assignedClasses.length })}
              </Text>
              <View style={styles.chipRow}>
                {assignedClasses.map((cls) => (
                  <StatusBadge key={cls} label={cls} tone="neutral" />
                ))}
              </View>
            </View>
          ) : null}
        </AppCard>
      ) : null}

      {/* TEACHER NOTIFICATION PERMISSION OR DRIVER GPS PERMISSION */}
      {isTeacher ? (
        <AppCard>
          <View style={styles.rowBetween}>
            <View style={styles.iconRow}>
              <Bell size={18} color={colors.brandAccent} />
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                {t("teacher.notificationsPermissionCard")}
              </Text>
            </View>
            <StatusBadge
              label={notifPerm?.notifications ? t("permissions.statusGranted") : t("permissions.statusRequired")}
              tone={notifPerm?.notifications ? "success" : "warning"}
            />
          </View>
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            {t("permissions.notificationsDescTeacher")}
          </Text>
          {!notifPerm?.notifications ? (
            <PrimaryButton
              label={t("teacher.enableNotificationsBtn")}
              onPress={() => setPermModalOpen(true)}
            />
          ) : null}
        </AppCard>
      ) : (
        <AppCard>
          <View style={styles.iconRow}>
            <ShieldCheck size={18} color={colors.brandAccent} />
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {t("driver.gpsStatus")}
            </Text>
          </View>
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            Foreground GPS: {perms?.foreground ? "Granted" : "Required"} · Background GPS:{" "}
            {perms?.background ? "Granted" : "Recommended"}
          </Text>
          <PrimaryButton
            label={t("permissions.allowAllCta")}
            onPress={() => setPermModalOpen(true)}
          />
        </AppCard>
      )}

      {/* THEME SELECTOR */}
      <AppCard>
        <View style={styles.iconRow}>
          <Palette size={18} color={colors.brandAccent} />
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t("profile.themeLabel")}
          </Text>
        </View>
        <View style={styles.chipRow}>
          {(["light", "dark", "system"] as ThemePreference[]).map((opt) => {
            const active = themePreference === opt;
            return (
              <Pressable
                key={opt}
                onPress={() => void setThemePreference(opt)}
                style={[
                  styles.chip,
                  {
                    borderColor: active ? colors.brandAccent : colors.border,
                    backgroundColor: active ? colors.brandAccent : colors.backgroundSecondary,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? "#FFFFFF" : colors.textPrimary },
                  ]}
                >
                  {t(`profile.theme_${opt}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </AppCard>

      {/* LANGUAGE SELECTOR */}
      <AppCard>
        <View style={styles.iconRow}>
          <Globe size={18} color={colors.brandAccent} />
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t("profile.languageLabel")}
          </Text>
        </View>
        <View style={styles.chipRow}>
          {(
            [
              { code: "en", label: "English" },
              { code: "hi", label: "हिन्दी" },
              { code: "ar", label: "العربية" },
            ] as Array<{ code: MobileLocale; label: string }>
          ).map((item) => {
            const active = locale === item.code;
            return (
              <Pressable
                key={item.code}
                onPress={() => void setLocale(item.code)}
                style={[
                  styles.chip,
                  {
                    borderColor: active ? colors.brandAccent : colors.border,
                    backgroundColor: active ? colors.brandAccent : colors.backgroundSecondary,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? "#FFFFFF" : colors.textPrimary },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </AppCard>

      {/* DUAL-ROLE WORKSPACE SWITCHER (ONLY IF STAFF HOLDS BOTH DRIVER & TEACHER ACCESS) */}
      {canSwitchMode ? (
        <AppCard>
          <View style={styles.iconRow}>
            <UserCheck size={18} color={colors.brandAccent} />
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {t("driver.portalModeTitle")}
            </Text>
          </View>
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            {isTeacher ? t("driver.teacherModeLabel") : t("driver.driverModeLabel")}
          </Text>
          <PrimaryButton
            label={
              isTeacher
                ? t("driver.switchToDriverMode")
                : t("driver.switchToTeacherMode")
            }
            onPress={() => {
              const target = isTeacher ? "DRIVER" : "TEACHER";
              void (async () => {
                if (target === "TEACHER") {
                  await stopDriverBackgroundTracking();
                }
                await setPreferredStaffMode(target);
                router.replace(
                  (target === "TEACHER" ? "/(driver)/teacher-home" : "/(driver)") as Href,
                );
              })();
            }}
          />
        </AppCard>
      ) : null}

      <Pressable
        onPress={handleSignOut}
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

      <TeacherVerificationModal
        visible={verifyModalOpen}
        initialEmail={
          teacherPortal?.contactVerification?.email ??
          teacherProfile?.email ??
          user?.email
        }
        initialPhone={
          teacherPortal?.contactVerification?.phone ??
          teacherProfile?.phone ??
          user?.phone
        }
        initialEmailVerified={Boolean(
          teacherPortal?.contactVerification?.emailVerified ?? user?.emailVerified,
        )}
        initialPhoneVerified={Boolean(
          teacherPortal?.contactVerification?.phoneVerified ?? user?.phoneVerified,
        )}
        onDismiss={() => setVerifyModalOpen(false)}
      />

      <AppPermissionsModal
        visible={permModalOpen}
        mode={mode}
        locale={locale}
        appSurface="driver"
        subtitle={
          isTeacher
            ? t("permissions.modalSubtitleTeacher")
            : t("permissions.modalSubtitleDriver")
        }
        items={isTeacher ? teacherModalItems : driverModalItems}
        busy={permBusy}
        canAskAgain={
          isTeacher
            ? notifPerm?.canAskAgain ?? true
            : perms?.canAskAgain ?? true
        }
        onAllowAll={handleRequestPerms}
        onOpenSettings={() => void openDriverPermissionSettings()}
        onDismiss={() => setPermModalOpen(false)}
      />
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  iconRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  title: { fontSize: TYPOGRAPHY.headingSize, fontWeight: "800" },
  caption: { fontSize: TYPOGRAPHY.captionSize },
  infoBox: {
    borderRadius: RADII.input,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 8,
  },
  infoLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  infoText: { fontSize: TYPOGRAPHY.captionSize, fontWeight: "600", flex: 1 },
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
