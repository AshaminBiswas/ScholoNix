import React, { useEffect, useMemo, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Globe,
  GraduationCap,
  Layers,
  LogOut,
  Mail,
  Moon,
  Palette,
  Phone,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  UserCheck,
  Users,
  X,
} from "lucide-react-native";
import {
  canSwitchStaffAppMode,
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
  TYPOGRAPHY,
  type MobileLocale,
  type ThemePreference,
} from "@scholonix/mobile-shared";
import { AppPermissionsModal, type AppPermissionItem } from "@scholonix/mobile-ui";
import {
  AnimatedScaleTile,
  AppCard,
  PrimaryButton,
  ScreenScaffold,
  StaggeredSection,
  StatusBadge,
  TeacherPageHeroHeader,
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

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "T";
  if (parts.length === 1) return (parts[0] ?? "T").slice(0, 2).toUpperCase();
  return `${parts[0]?.[0] ?? ""}${parts[parts.length - 1]?.[0] ?? ""}`.toUpperCase();
}

export default function DriverSettingsScreen() {
  const { t } = useTranslation();
  const { mode, colors } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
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
  const [signOutModalOpen, setSignOutModalOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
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

  const performSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await stopDriverBackgroundTracking();
      await signOut();
      setSignOutModalOpen(false);
      router.replace("/login" as Href);
    } finally {
      setSigningOut(false);
    }
  };

  const teacherProfile = teacherPortal?.teacher ?? null;
  const fullName = teacherProfile?.fullName ?? user?.name ?? t("tabs.teacherProfile");
  const schoolName = teacherPortal?.schoolInfo?.name ?? school?.name ?? t("common.driverAppName");
  const subjectsList = (teacherProfile?.subjects ?? []).filter(
    (s) => s && s.toLowerCase() !== "class teacher",
  );
  const assignedClasses = teacherProfile?.assignedClasses ?? [];
  const emailAddress =
    teacherPortal?.contactVerification?.email ?? teacherProfile?.email ?? user?.email ?? "—";
  const phoneNumber =
    teacherPortal?.contactVerification?.phone ?? teacherProfile?.phone ?? user?.phone ?? "—";
  const emailVerified = Boolean(
    teacherPortal?.contactVerification?.emailVerified ?? user?.emailVerified,
  );
  const phoneVerified = Boolean(
    teacherPortal?.contactVerification?.phoneVerified ?? user?.phoneVerified,
  );
  const allContactsVerified = emailVerified && phoneVerified;

  const hero = isTeacher ? (
    <TeacherPageHeroHeader
      title={t("teacher.teacherProfileTitle")}
      subtitle={
        teacherProfile
          ? `${teacherProfile.designation} · ${teacherProfile.department}`
          : schoolName
      }
      icon={<GraduationCap size={22} color="#FFFFFF" />}
      onBack={() => router.back()}
    />
  ) : undefined;

  return (
    <ScreenScaffold hero={hero} overlapOffset={isTeacher ? -20 : 0}>
      {!isTeacher ? (
        <TopHeaderBar
          title={t("driver.settingsTitle")}
          subtitle={`${user?.name ?? ""} · ${school?.name ?? ""}`}
        />
      ) : null}

      {/* TEACHER PROFILE IDENTITY CARD */}
      {isTeacher ? (
        <StaggeredSection index={0}>
          <View
            style={[
              styles.profileCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            {/* Avatar & Name Row */}
            <View style={styles.identityHeader}>
              <View
                style={[
                  styles.avatarCircle,
                  {
                    backgroundColor: tokens.lavenderBg,
                    borderColor: tokens.primary,
                  },
                ]}
              >
                <Text style={[styles.avatarInitials, { color: tokens.primary }]}>
                  {getInitials(fullName)}
                </Text>
              </View>

              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Text style={[styles.profileName, { color: tokens.textPrimary }]} numberOfLines={1}>
                  {fullName}
                </Text>
                <View style={styles.inlineMeta}>
                  <Briefcase size={13} color={tokens.primary} />
                  <Text style={[styles.profileRole, { color: tokens.textSecondary }]} numberOfLines={1}>
                    {teacherProfile
                      ? `${teacherProfile.designation} · ${teacherProfile.department}`
                      : user?.role ?? "TEACHER"}
                  </Text>
                </View>
                <View style={styles.inlineMeta}>
                  <Building2 size={13} color={tokens.textMuted} />
                  <Text style={[styles.schoolSub, { color: tokens.textMuted }]} numberOfLines={1}>
                    {schoolName}
                  </Text>
                </View>
              </View>

              {allContactsVerified ? (
                <View style={[styles.verifiedSeal, { backgroundColor: tokens.successTintBg }]}>
                  <CheckCircle2 size={14} color={tokens.successTintText} />
                  <Text style={[styles.verifiedSealText, { color: tokens.successTintText }]}>
                    {t("teacher.verifiedBadge")}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* 3-Column Faculty Metrics Strip */}
            <View
              style={[
                styles.metricsStrip,
                { backgroundColor: tokens.tileBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.metricCell}>
                <Text style={[styles.metricValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                  {teacherProfile?.employeeCode ?? "—"}
                </Text>
                <Text style={[styles.metricLabel, { color: tokens.textMuted }]} numberOfLines={1}>
                  Staff ID
                </Text>
              </View>
              <View style={[styles.metricDivider, { backgroundColor: tokens.surfaceBorder }]} />
              <View style={styles.metricCell}>
                <Text style={[styles.metricValue, { color: tokens.primary }]} numberOfLines={1}>
                  {teacherProfile ? `${teacherProfile.weeklyLoadPeriods}` : "0"}
                </Text>
                <Text style={[styles.metricLabel, { color: tokens.textMuted }]} numberOfLines={1}>
                  Periods/Wk
                </Text>
              </View>
              <View style={[styles.metricDivider, { backgroundColor: tokens.surfaceBorder }]} />
              <View style={styles.metricCell}>
                <Text style={[styles.metricValue, { color: tokens.electricBlue }]} numberOfLines={1}>
                  {assignedClasses.length}
                </Text>
                <Text style={[styles.metricLabel, { color: tokens.textMuted }]} numberOfLines={1}>
                  {t("teacher.classesStat")}
                </Text>
              </View>
            </View>

            {/* Contact Info & Verification Status */}
            <View
              style={[
                styles.contactBox,
                { backgroundColor: tokens.tileBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.contactRow}>
                <View style={[styles.contactIconWrap, { backgroundColor: tokens.lavenderBg }]}>
                  <Mail size={14} color={tokens.primary} />
                </View>
                <Text style={[styles.contactValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                  {emailAddress}
                </Text>
                <StatusBadge
                  label={emailVerified ? t("teacher.verifiedBadge") : t("teacher.pendingBadge")}
                  tone={emailVerified ? "success" : "warning"}
                />
              </View>

              <View style={[styles.contactDivider, { backgroundColor: tokens.surfaceBorder }]} />

              <View style={styles.contactRow}>
                <View style={[styles.contactIconWrap, { backgroundColor: tokens.blueTintBg }]}>
                  <Phone size={14} color={tokens.electricBlue} />
                </View>
                <Text style={[styles.contactValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                  {phoneNumber}
                </Text>
                <StatusBadge
                  label={phoneVerified ? t("teacher.verifiedBadge") : t("teacher.pendingBadge")}
                  tone={phoneVerified ? "success" : "warning"}
                />
              </View>
            </View>

            {!allContactsVerified ? (
              <AnimatedScaleTile
                onPress={() => setVerifyModalOpen(true)}
                style={[styles.verifyCta, { backgroundColor: tokens.deepPurple }]}
              >
                <ShieldCheck size={16} color="#FFFFFF" />
                <Text style={styles.verifyCtaText}>{t("teacher.verifyNowBtn")}</Text>
              </AnimatedScaleTile>
            ) : null}

            <AnimatedScaleTile
              onPress={() => router.push("/(driver)/teacher-edit-profile" as Href)}
              style={[
                styles.actionRowBtn,
                { backgroundColor: tokens.lavenderBg, borderWidth: 1, borderColor: tokens.tileBorder },
              ]}
            >
              <Text style={[styles.actionRowBtnText, { color: tokens.primary }]}>
                {t("editProfile.editButton")}
              </Text>
              <ChevronRight size={16} color={tokens.primary} />
            </AnimatedScaleTile>

            {/* Subjects & Classes Allocations */}
            {subjectsList.length > 0 ? (
              <View style={{ gap: 7 }}>
                <View style={styles.inlineMeta}>
                  <BookOpen size={14} color={tokens.primary} />
                  <Text style={[styles.subGroupTitle, { color: tokens.textMuted }]}>
                    {t("teacher.subjectsTaughtLabel")}
                  </Text>
                </View>
                <View style={styles.chipRow}>
                  {subjectsList.map((sub) => (
                    <View
                      key={sub}
                      style={[
                        styles.tagPill,
                        { backgroundColor: tokens.lavenderBg, borderColor: tokens.tileBorder },
                      ]}
                    >
                      <Text style={[styles.tagPillText, { color: tokens.primary }]}>{sub}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {assignedClasses.length > 0 ? (
              <View style={{ gap: 7 }}>
                <View style={styles.inlineMeta}>
                  <Layers size={14} color={tokens.electricBlue} />
                  <Text style={[styles.subGroupTitle, { color: tokens.textMuted }]}>
                    {t("teacher.classesAssigned", { count: assignedClasses.length })}
                  </Text>
                </View>
                <View style={styles.chipRow}>
                  {assignedClasses.map((cls) => (
                    <View
                      key={cls}
                      style={[
                        styles.tagPill,
                        { backgroundColor: tokens.blueTintBg, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <Text style={[styles.tagPillText, { color: tokens.blueTintText }]}>{cls}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        </StaggeredSection>
      ) : null}

      {/* TEACHER QUICK WORKSPACE LINKS */}
      {isTeacher ? (
        <StaggeredSection index={1}>
          <View
            style={[
              styles.cardBox,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={styles.iconRow}>
                <Sparkles size={17} color={tokens.primary} />
                <Text style={[styles.cardHeading, { color: tokens.textPrimary }]}>
                  {t("teacher.moreSubtitle")}
                </Text>
              </View>
            </View>
            <View style={styles.shortcutGrid}>
              {[
                {
                  key: "tasks",
                  label: t("teacher.pendingTasksTitle"),
                  icon: <ClipboardList size={18} color={tokens.pink} />,
                  bg: tokens.pinkTintBg,
                  route: "/(driver)/teacher-tasks",
                },
                {
                  key: "students",
                  label: t("teacher.studentsStat"),
                  icon: <Users size={18} color={tokens.electricBlue} />,
                  bg: tokens.blueTintBg,
                  route: "/(driver)/teacher-students",
                },
                {
                  key: "schedule",
                  label: t("tabs.teacherSchedule"),
                  icon: <CalendarClock size={18} color={tokens.success} />,
                  bg: tokens.successTintBg,
                  route: "/(driver)/teacher-schedule",
                },
              ].map((item) => (
                <View key={item.key} style={{ flex: 1 }}>
                  <AnimatedScaleTile
                    onPress={() => router.push(item.route as Href)}
                    style={[
                      styles.shortcutTile,
                      {
                        backgroundColor: tokens.tileBg,
                        borderColor: tokens.surfaceBorder,
                      },
                    ]}
                  >
                    <View style={[styles.shortcutIcon, { backgroundColor: item.bg }]}>
                      {item.icon}
                    </View>
                    <Text
                      style={[styles.shortcutLabel, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                    >
                      {item.label}
                    </Text>
                  </AnimatedScaleTile>
                </View>
              ))}
            </View>
          </View>
        </StaggeredSection>
      ) : null}

      {/* TEACHER NOTIFICATION PERMISSION OR DRIVER GPS PERMISSION */}
      <StaggeredSection index={2}>
        {isTeacher ? (
          <View
            style={[
              styles.cardBox,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={styles.iconRow}>
                <Bell size={18} color={tokens.primary} />
                <Text style={[styles.cardHeading, { color: tokens.textPrimary }]}>
                  {t("teacher.notificationsPermissionCard")}
                </Text>
              </View>
              <StatusBadge
                label={
                  notifPerm?.notifications
                    ? t("permissions.statusGranted")
                    : t("permissions.statusRequired")
                }
                tone={notifPerm?.notifications ? "success" : "warning"}
              />
            </View>
            <Text style={[styles.caption, { color: tokens.textMuted }]}>
              {t("permissions.notificationsDescTeacher")}
            </Text>
            {!notifPerm?.notifications ? (
              <AnimatedScaleTile
                onPress={() => setPermModalOpen(true)}
                style={[styles.actionRowBtn, { backgroundColor: tokens.lavenderBg }]}
              >
                <Text style={[styles.actionRowBtnText, { color: tokens.primary }]}>
                  {t("teacher.enableNotificationsBtn")}
                </Text>
                <ChevronRight size={16} color={tokens.primary} />
              </AnimatedScaleTile>
            ) : null}
          </View>
        ) : (
          <AppCard>
            <View style={styles.iconRow}>
              <ShieldCheck size={18} color={colors.brandAccent} />
              <Text style={[styles.cardHeading, { color: colors.textPrimary }]}>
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
      </StaggeredSection>

      {/* THEME SELECTOR */}
      <StaggeredSection index={3}>
        <View
          style={[
            styles.cardBox,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.iconRow}>
            <Palette size={18} color={tokens.primary} />
            <Text style={[styles.cardHeading, { color: tokens.textPrimary }]}>
              {t("profile.themeLabel")}
            </Text>
          </View>
          <View style={styles.segmentedRow}>
            {(
              [
                {
                  key: "light",
                  icon: (active: boolean) => (
                    <Sun size={15} color={active ? "#FFFFFF" : tokens.warning} />
                  ),
                },
                {
                  key: "dark",
                  icon: (active: boolean) => (
                    <Moon size={15} color={active ? "#FFFFFF" : tokens.primary} />
                  ),
                },
                {
                  key: "system",
                  icon: (active: boolean) => (
                    <Smartphone size={15} color={active ? "#FFFFFF" : tokens.textSecondary} />
                  ),
                },
              ] as Array<{ key: ThemePreference; icon: (active: boolean) => React.ReactNode }>
            ).map((opt) => {
              const active = themePreference === opt.key;
              return (
                <View key={opt.key} style={{ flex: 1 }}>
                  <AnimatedScaleTile
                    onPress={() => void setThemePreference(opt.key)}
                    style={[
                      styles.segmentBtn,
                      {
                        borderColor: active ? tokens.deepPurple : tokens.surfaceBorder,
                        backgroundColor: active ? tokens.deepPurple : tokens.tileBg,
                      },
                    ]}
                  >
                    {opt.icon(active)}
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? "#FFFFFF" : tokens.textPrimary },
                      ]}
                      numberOfLines={1}
                    >
                      {t(`profile.theme_${opt.key}`)}
                    </Text>
                  </AnimatedScaleTile>
                </View>
              );
            })}
          </View>
        </View>
      </StaggeredSection>

      {/* LANGUAGE SELECTOR */}
      <StaggeredSection index={4}>
        <View
          style={[
            styles.cardBox,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.iconRow}>
            <Globe size={18} color={tokens.electricBlue} />
            <Text style={[styles.cardHeading, { color: tokens.textPrimary }]}>
              {t("profile.languageLabel")}
            </Text>
          </View>
          <View style={styles.segmentedRow}>
            {(
              [
                { code: "en", label: "English" },
                { code: "hi", label: "हिन्दी" },
                { code: "ar", label: "العربية" },
              ] as Array<{ code: MobileLocale; label: string }>
            ).map((item) => {
              const active = locale === item.code;
              return (
                <View key={item.code} style={{ flex: 1 }}>
                  <AnimatedScaleTile
                    onPress={() => void setLocale(item.code)}
                    style={[
                      styles.segmentBtn,
                      {
                        borderColor: active ? tokens.deepPurple : tokens.surfaceBorder,
                        backgroundColor: active ? tokens.deepPurple : tokens.tileBg,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? "#FFFFFF" : tokens.textPrimary },
                      ]}
                      numberOfLines={1}
                    >
                      {item.label}
                    </Text>
                  </AnimatedScaleTile>
                </View>
              );
            })}
          </View>
        </View>
      </StaggeredSection>

      {/* DUAL-ROLE WORKSPACE SWITCHER (HIDDEN IN TEACHER-ONLY BUILD) */}
      {canSwitchMode && !isTeacher ? (
        <AppCard>
          <View style={styles.iconRow}>
            <UserCheck size={18} color={colors.brandAccent} />
            <Text style={[styles.cardHeading, { color: colors.textPrimary }]}>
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

      {/* SIGN OUT CTA */}
      <StaggeredSection index={5}>
        <AnimatedScaleTile
          onPress={() => setSignOutModalOpen(true)}
          style={[
            styles.signOutBtn,
            { backgroundColor: colors.dangerBg, borderColor: colors.dangerText },
          ]}
        >
          <LogOut size={17} color={colors.dangerText} />
          <Text style={[styles.signOutText, { color: colors.dangerText }]}>
            {t("common.signOut")}
          </Text>
        </AnimatedScaleTile>
      </StaggeredSection>

      {/* SIGN-OUT CONFIRMATION MODAL (WEB + MOBILE SAFE) */}
      <Modal
        visible={signOutModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!signingOut) setSignOutModalOpen(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: tokens.surfaceElevated,
                borderColor: tokens.surfaceBorder,
              },
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={styles.iconRow}>
                <View style={[styles.modalIconBox, { backgroundColor: colors.dangerBg }]}>
                  <LogOut size={18} color={colors.dangerText} />
                </View>
                <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                  {t("common.signOut")}
                </Text>
              </View>
              <Pressable
                onPress={() => setSignOutModalOpen(false)}
                disabled={signingOut}
                accessibilityLabel={t("common.close")}
                style={[styles.modalCloseBtn, webNoOutline]}
              >
                <X size={18} color={tokens.textMuted} />
              </Pressable>
            </View>

            <Text style={[styles.modalBody, { color: tokens.textSecondary }]}>
              {t("teacher.signOutConfirmBody")}
            </Text>

            <View style={styles.modalActionRow}>
              <Pressable
                onPress={() => setSignOutModalOpen(false)}
                disabled={signingOut}
                style={[
                  styles.modalCancelBtn,
                  webNoOutline,
                  {
                    backgroundColor: tokens.tileBg,
                    borderColor: tokens.surfaceBorder,
                  },
                ]}
              >
                <Text style={[styles.modalBtnText, { color: tokens.textPrimary }]}>
                  {t("common.cancel")}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void performSignOut()}
                disabled={signingOut}
                style={[
                  styles.modalConfirmBtn,
                  webNoOutline,
                  {
                    backgroundColor: colors.dangerText,
                    opacity: signingOut ? 0.65 : 1,
                  },
                ]}
              >
                <Text style={[styles.modalBtnText, { color: "#FFFFFF" }]}>
                  {t("common.signOut")}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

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
        initialEmailVerified={emailVerified}
        initialPhoneVerified={phoneVerified}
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
  profileCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 14,
    shadowColor: "#080B63",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 22,
    elevation: 6,
  },
  identityHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatarCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: { fontSize: 20, fontWeight: "800" },
  profileName: { fontSize: 18, fontWeight: "800" },
  inlineMeta: { flexDirection: "row", alignItems: "center", gap: 6 },
  profileRole: { fontSize: 12, fontWeight: "700", flexShrink: 1 },
  schoolSub: { fontSize: 11.5, fontWeight: "600", flexShrink: 1 },
  verifiedSeal: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  verifiedSealText: { fontSize: 11, fontWeight: "800" },
  metricsStrip: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 8,
  },
  metricCell: { flex: 1, alignItems: "center", gap: 2, paddingHorizontal: 4 },
  metricValue: { fontSize: 14, fontWeight: "800" },
  metricLabel: { fontSize: 10.5, fontWeight: "600" },
  metricDivider: { width: 1, height: 28 },
  contactBox: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingVertical: 3,
  },
  contactIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  contactValue: { flex: 1, fontSize: 12.5, fontWeight: "600" },
  contactDivider: { height: 1 },
  verifyCta: {
    minHeight: 44,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  verifyCtaText: { color: "#FFFFFF", fontSize: 13.5, fontWeight: "800" },
  subGroupTitle: { fontSize: 11.5, fontWeight: "700" },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  tagPill: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  tagPillText: { fontSize: 11.5, fontWeight: "700" },
  cardBox: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    shadowColor: "#080B63",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 3,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  iconRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  cardHeading: { fontSize: 15, fontWeight: "800" },
  caption: { fontSize: TYPOGRAPHY.captionSize, lineHeight: 18 },
  shortcutGrid: { flexDirection: "row", gap: 9 },
  shortcutTile: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 6,
    alignItems: "center",
    gap: 7,
  },
  shortcutIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  shortcutLabel: { fontSize: 11, fontWeight: "700", textAlign: "center" },
  actionRowBtn: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  actionRowBtnText: { fontSize: 13, fontWeight: "800" },
  segmentedRow: { flexDirection: "row", gap: 8 },
  segmentBtn: {
    minHeight: 42,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 8,
  },
  chipText: { fontSize: 12.5, fontWeight: "700" },
  signOutBtn: {
    minHeight: 48,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
  },
  signOutText: { fontSize: 14.5, fontWeight: "800" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 16, 36, 0.55)",
    justifyContent: "center",
    paddingHorizontal: 22,
  },
  modalCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 14,
    shadowColor: "#17172E",
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 14 },
    shadowRadius: 28,
    elevation: 14,
  },
  modalIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: { fontSize: 16.5, fontWeight: "800" },
  modalCloseBtn: { padding: 4 },
  modalBody: { fontSize: 13.5, lineHeight: 20, fontWeight: "500" },
  modalActionRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  modalCancelBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  modalConfirmBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBtnText: { fontSize: 13.5, fontWeight: "800" },
});
