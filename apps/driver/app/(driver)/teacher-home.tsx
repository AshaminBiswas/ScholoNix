import React, { useEffect, useMemo, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  Calendar,
  CalendarCheck,
  CalendarClock,
  CalendarOff,
  CheckCheck,
  ChevronRight,
  ClipboardList,
  FolderOpen,
  GraduationCap,
  Layers,
  LayoutGrid,
  NotebookPen,
  ShieldCheck,
  Users,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
  type PortalTimetableSlotItem,
} from "@scholonix/mobile-shared";
import {
  AppPermissionsModal,
  SimpleProgressBar,
  TeacherDashboardSkeleton,
  type AppPermissionItem,
} from "@scholonix/mobile-ui";
import { readCacheJsonSync, writeCacheJson } from "../../src/lib/storage";
import {
  AnimatedScaleTile,
  AttendanceProgressRing,
  ErrorBanner,
  OfflineBanner,
  PrimaryButton,
  ScreenScaffold,
  StaggeredSection,
  StatusBadge,
  TeacherDashboardHeader,
} from "../../src/components/ui";
import { TeacherVerificationModal } from "../../src/components/teacher-verification-modal";
import { useAppTheme } from "../../src/providers/app-providers";
import {
  getTeacherNotificationPermissionState,
  openDriverPermissionSettings,
  requestTeacherNotificationPermission,
} from "../../src/services/location-task";
import { useDriverStore } from "../../src/stores/driver-store";

const SESSION_OPTIONS = ["2026 – 2027", "2025 – 2026", "2024 – 2025"] as const;

function getTodayDayCode(): string {
  const day = new Date().getDay();
  const map: Record<number, string> = {
    0: "SUN",
    1: "MON",
    2: "TUE",
    3: "WED",
    4: "THU",
    5: "FRI",
    6: "SAT",
  };
  return map[day] ?? "MON";
}

function normalizeDayCode(raw: string): string {
  return raw.trim().slice(0, 3).toUpperCase();
}

export default function TeacherHomeScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const router = useRouter();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const school = useDriverStore((s) => s.school);
  const locale = useDriverStore((s) => s.locale);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const needsPermissionPrompt = useDriverStore((s) => s.needsPermissionPrompt);
  const dismissPermissionPrompt = useDriverStore((s) => s.dismissPermissionPrompt);
  const contactVerificationDismissed = useDriverStore((s) => s.contactVerificationDismissed);
  const dismissContactVerification = useDriverStore((s) => s.dismissContactVerification);
  const isOnline = useDriverStore((s) => s.isOnline);
  const pendingSyncCount = useDriverStore((s) => s.pendingSyncCount);
  const flushOfflineQueue = useDriverStore((s) => s.flushOfflineQueue);
  const sendTeacherAction = useDriverStore((s) => s.sendTeacherAction);
  const getClient = useDriverStore((s) => s.getClient);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);
  const [selectedSession, setSelectedSession] = useState<string>(SESSION_OPTIONS[0]);
  const [notifPerm, setNotifPerm] = useState<{ notifications: boolean; canAskAgain: boolean } | null>(
    null,
  );
  const [permModalOpen, setPermModalOpen] = useState(false);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [permBusy, setPermBusy] = useState(false);
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<PortalTimetableSlotItem | null>(null);

  useEffect(() => {
    if (isOnline && pendingSyncCount > 0) {
      void flushOfflineQueue();
    }
  }, [flushOfflineQueue, isOnline, pendingSyncCount]);

  const portalCacheKey = `scholonix_driver_portal_${user?.id || "anon"}`;
  const cachedPortal = useMemo(
    () => (user?.id ? readCacheJsonSync<Awaited<ReturnType<ReturnType<typeof getClient>["getTeacherPortal"]>>>(portalCacheKey) : null),
    [portalCacheKey, user?.id],
  );

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", user?.id || token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    initialData: cachedPortal ?? undefined,
    initialDataUpdatedAt: cachedPortal ? 0 : undefined,
    queryFn: async () => {
      const data = await getClient().getTeacherPortal();
      await writeCacheJson(portalCacheKey, data);
      return data;
    },
  });

  const contactVerif = portalQuery.data?.contactVerification;
  const emailVerifiedFlag = Boolean(
    contactVerif ? contactVerif.emailVerified : user?.emailVerified,
  );
  const phoneVerifiedFlag = Boolean(
    contactVerif ? contactVerif.phoneVerified : user?.phoneVerified,
  );
  const needsContactVerify = Boolean(
    staffMode === "TEACHER" &&
      user?.role?.toUpperCase() === "TEACHER" &&
      (!emailVerifiedFlag || !phoneVerifiedFlag),
  );

  useEffect(() => {
    if (needsContactVerify && !contactVerificationDismissed) {
      setVerifyModalOpen(true);
    } else if (!needsContactVerify) {
      setVerifyModalOpen(false);
    }
  }, [contactVerificationDismissed, needsContactVerify]);

  useEffect(() => {
    if (staffMode !== "TEACHER" || !needsPermissionPrompt) return;
    if (needsContactVerify && !contactVerificationDismissed) return;
    let mounted = true;
    getTeacherNotificationPermissionState()
      .then((snap) => {
        if (!mounted) return;
        setNotifPerm(snap);
        if (Platform.OS === "web" || snap.notifications) {
          dismissPermissionPrompt();
          setPermModalOpen(false);
        } else {
          setPermModalOpen(true);
        }
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [
    contactVerificationDismissed,
    dismissPermissionPrompt,
    needsContactVerify,
    needsPermissionPrompt,
    staffMode,
  ]);

  const handleAllowNotifications = async () => {
    setPermBusy(true);
    try {
      const granted = await requestTeacherNotificationPermission();
      const updated = await getTeacherNotificationPermissionState();
      setNotifPerm(updated);
      if (granted) {
        dismissPermissionPrompt();
        setPermModalOpen(false);
      } else if (!updated.canAskAgain) {
        await openDriverPermissionSettings();
      }
    } finally {
      setPermBusy(false);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAllRead(true);
    try {
      await sendTeacherAction(
        { action: "MARK_NOTIFICATION_READ", notificationId: "ALL" },
        true,
      );
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } finally {
      setMarkingAllRead(false);
    }
  };

  const portal = portalQuery.data;
  const teacher = portal?.teacher;
  const schoolName = portal?.schoolInfo?.name || school?.name || t("common.driverAppName");
  const classAssignments = useMemo(() => portal?.classAssignments ?? [], [portal?.classAssignments]);
  const classesCount = Math.max(classAssignments.length, teacher?.assignedClasses?.length ?? 0);
  const rosterCount = portal?.rosterStudents?.length ?? portal?.linkedStudents?.length ?? 0;
  const uniqueSubjectsCount = useMemo(() => {
    const set = new Set<string>();
    for (const s of teacher?.subjects ?? []) {
      if (s && s.toLowerCase() !== "class teacher") set.add(s);
    }
    for (const a of classAssignments) {
      if (a.subjectName) set.add(a.subjectName);
    }
    return set.size;
  }, [classAssignments, teacher?.subjects]);

  const timetableSlots = useMemo(
    () => portal?.timetableSlots ?? portal?.timetable ?? [],
    [portal?.timetable, portal?.timetableSlots],
  );
  const notifications = portal?.notifications ?? [];
  const pendingStudentLeaves = (portal?.studentLeaveRequests ?? []).filter(
    (item) => item.status === "PENDING",
  );
  const unreadNotifs = notifications.filter((n) => !n.read && !n.isRead);
  const tasksCount = pendingStudentLeaves.length + (portal?.assignedExamPapers?.length ?? 0);

  const todayCode = getTodayDayCode();
  const todaysPeriods = useMemo(
    () =>
      timetableSlots
        .filter((s) => normalizeDayCode(s.dayOfWeek) === todayCode)
        .sort((a, b) => a.periodNumber - b.periodNumber),
    [timetableSlots, todayCode],
  );

  // Live attendance metrics for the circular progress card
  const attendanceStats = useMemo(() => {
    const sessions = portal?.todayAttendanceSessions ?? [];
    let present = 0;
    let total = 0;
    for (const sess of sessions) {
      present += sess.presentCount ?? 0;
      total += sess.totalStudents ?? 0;
    }
    if (total === 0) {
      return { present: 0, total: rosterCount, pct: rosterCount > 0 ? 0 : 100 };
    }
    return {
      present,
      total,
      pct: Math.round((present / total) * 100),
    };
  }, [portal?.todayAttendanceSessions, rosterCount]);

  if (staffMode !== "TEACHER") {
    return null;
  }

  const teacherPermissionItems: AppPermissionItem[] = [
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

  const hero = (
    <TeacherDashboardHeader
      schoolName={schoolName}
      schoolLogoUrl={school?.logoUrl}
      teacherName={teacher?.fullName || user?.name || t("teacher.welcomeTag")}
      roleBadge={
        teacher
          ? `${teacher.designation}${teacher.department ? ` · ${teacher.department}` : ""}`
          : user?.role ?? null
      }
      unreadCount={unreadNotifs.length}
      sessionValue={selectedSession}
      sessionOptions={SESSION_OPTIONS}
      onSelectSession={(next) => setSelectedSession(next)}
      onPressNotifications={() => setNotifDrawerOpen(true)}
      onPressMessages={() => router.push("/(driver)/teacher-messages" as Href)}
      onPressAvatar={() => router.push("/(driver)/settings" as Href)}
    />
  );

  const quickModules = [
    {
      key: "attendance",
      label: t("campus.attendance"),
      gradient: tokens.tileGradients.attendance,
      icon: <CalendarCheck size={22} color={tokens.tileIcons.attendance} />,
      route: "/(driver)/teacher-attendance",
    },
    {
      key: "homework",
      label: t("teacher.homeworkTab"),
      gradient: tokens.tileGradients.homework,
      icon: <NotebookPen size={22} color={tokens.tileIcons.homework} />,
      route: "/(driver)/teacher-homework",
    },
    {
      key: "exams",
      label: t("teacher.quickExams"),
      gradient: tokens.tileGradients.results,
      icon: <Award size={22} color={tokens.tileIcons.results} />,
      route: "/(driver)/teacher-exams",
    },
    {
      key: "study",
      label: t("teacher.toolLibrary"),
      gradient: tokens.tileGradients.study,
      icon: <Layers size={22} color={tokens.tileIcons.study} />,
      route: "/(driver)/teacher-resources",
    },
    {
      key: "leave",
      label: t("campus.leave"),
      gradient: tokens.tileGradients.fees,
      icon: <CalendarOff size={22} color={tokens.tileIcons.fees} />,
      route: "/(driver)/teacher-academics?tab=studentLeaves",
    },
    {
      key: "students",
      label: t("teacher.rosterTab"),
      gradient: tokens.tileGradients.events,
      icon: <Users size={22} color={tokens.tileIcons.events} />,
      route: "/(driver)/teacher-students",
    },
    {
      key: "timetable",
      label: t("campus.timetable"),
      gradient: tokens.tileGradients.transport,
      icon: <CalendarClock size={22} color={tokens.tileIcons.transport} />,
      route: "/(driver)/teacher-schedule",
    },
    {
      key: "more",
      label: t("teacher.moreTitle"),
      gradient: tokens.tileGradients.notices,
      icon: <LayoutGrid size={22} color={tokens.tileIcons.notices} />,
      route: "/(driver)/teacher-more",
    },
  ] as const;

  const displayedClasses =
    todaysPeriods.length > 0
      ? todaysPeriods.slice(0, 4)
      : classAssignments.slice(0, 3).map((a, idx) => ({
          id: a.id,
          dayOfWeek: todayCode,
          periodNumber: idx + 1,
          startTime: `${String(9 + idx).padStart(2, "0")}:00`,
          endTime: `${String(9 + idx).padStart(2, "0")}:45`,
          subjectName: a.subjectName,
          className: a.className,
          sectionName: a.sectionName,
          roomNumber: null,
        }));

  if (portalQuery.isLoading && !portalQuery.data) {
    return <TeacherDashboardSkeleton mode={mode} />;
  }

  return (
    <ScreenScaffold
      hero={hero}
      overlapOffset={-24}
      refreshing={portalQuery.isRefetching}
      onRefresh={() => void portalQuery.refetch()}
    >
      <OfflineBanner />

      {portalQuery.isError ? (
        <ErrorBanner
          message={
            portalQuery.error instanceof Error ? portalQuery.error.message : t("common.retry")
          }
          onRetry={() => void portalQuery.refetch()}
        />
      ) : null}

      {/* Overlapping 4-Column Teacher Overview Stats Card */}
      <StaggeredSection index={0}>
        <View
          style={[
            styles.statsCard,
            {
              backgroundColor: tokens.glassCardBg,
              borderColor: tokens.glassCardBorder,
            },
          ]}
        >
          {[
            {
              label: t("teacher.classesStat"),
              value: classesCount,
              icon: <Users size={22} color={tokens.primary} />,
              onPress: () => router.push("/(driver)/teacher-academics" as Href),
            },
            {
              label: t("teacher.studentsStat"),
              value: rosterCount,
              icon: <GraduationCap size={22} color={tokens.electricBlue} />,
              onPress: () => router.push("/(driver)/teacher-students" as Href),
            },
            {
              label: t("teacher.subjectsStat"),
              value: uniqueSubjectsCount,
              icon: <BookOpen size={22} color={tokens.success} />,
              onPress: () => router.push("/(driver)/teacher-subjects" as Href),
            },
            {
              label: t("teacher.tasksStat"),
              value: tasksCount,
              icon: <ClipboardList size={22} color={tokens.pink} />,
              onPress: () => router.push("/(driver)/teacher-tasks" as Href),
            },
          ].map((stat, idx) => (
            <View
              key={stat.label}
              style={[
                styles.statCol,
                idx > 0 && { borderLeftWidth: 1, borderLeftColor: tokens.surfaceBorder },
              ]}
            >
              <AnimatedScaleTile onPress={stat.onPress} style={styles.statInner}>
                {stat.icon}
                <Text style={[styles.statNumber, { color: tokens.textPrimary }]} numberOfLines={1}>
                  {stat.value}
                </Text>
                <Text style={[styles.statLabel, { color: tokens.textMuted }]} numberOfLines={1}>
                  {stat.label}
                </Text>
              </AnimatedScaleTile>
            </View>
          ))}
        </View>
      </StaggeredSection>

      {/* Simple 1-Tap Daily Action Card (keeps existing color theme, removes hunting) */}
      <StaggeredSection index={1}>
        <Pressable
          onPress={() => router.push("/(driver)/teacher-attendance" as Href)}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.quickActionCard,
            {
              backgroundColor: tokens.surfaceCard,
              borderColor: tokens.surfaceBorder,
              opacity: pressed ? 0.9 : 1,
            },
          ]}
        >
          <View style={styles.quickActionTop}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.quickActionTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                {t("campus.attendance")} · {attendanceStats.pct}%
              </Text>
              <Text style={[styles.quickActionSub, { color: tokens.textMuted }]} numberOfLines={1}>
                {t("teacher.presentOutOf", {
                  present: attendanceStats.present,
                  total: attendanceStats.total,
                })}
              </Text>
            </View>
            <View style={[styles.quickActionBtn, { backgroundColor: tokens.primary }]}>
              <Text style={styles.quickActionBtnText}>{t("teacher.markAttendance")}</Text>
              <ArrowRight size={14} color="#FFFFFF" />
            </View>
          </View>
          <SimpleProgressBar
            ratio={attendanceStats.total > 0 ? attendanceStats.present / attendanceStats.total : 0}
            height={7}
            fillColor={tokens.success}
            trackColor={mode === "dark" ? "rgba(148,163,184,0.2)" : "rgba(104,21,245,0.12)"}
          />
        </Pressable>
      </StaggeredSection>

      {/* Verification Reminder */}
      {needsContactVerify ? (
        <StaggeredSection index={1}>
          <View
            style={[
              styles.verifyCard,
              { backgroundColor: tokens.warningTintBg, borderColor: tokens.warning },
            ]}
          >
            <View style={styles.rowGap}>
              <ShieldCheck size={18} color={tokens.warningTintText} />
              <Text style={[styles.verifyText, { color: tokens.warningTintText }]}>
                {t("teacher.verifyBannerText")}
              </Text>
            </View>
            <Pressable
              onPress={() => setVerifyModalOpen(true)}
              style={[styles.verifyBtn, { backgroundColor: tokens.deepPurple }]}
            >
              <Text style={styles.verifyBtnText}>{t("teacher.verifyNowBtn")}</Text>
            </Pressable>
          </View>
        </StaggeredSection>
      ) : null}

      {/* Quick Access Modules (4x2 Grid — Parent App Pastel Gradients) */}
      <StaggeredSection index={2}>
        <View style={styles.quickGrid}>
          {quickModules.map((item) => (
            <View key={item.key} style={styles.quickCell}>
              <AnimatedScaleTile
                onPress={() => router.push(item.route as Href)}
                accessibilityLabel={item.label}
              >
                <LinearGradient
                  colors={item.gradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 0.9, y: 1 }}
                  style={[styles.quickTile, { borderColor: tokens.tileBorder }]}
                >
                  {item.icon}
                  <Text
                    style={[styles.quickTileLabel, { color: tokens.textPrimary }]}
                    numberOfLines={2}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                  >
                    {item.label}
                  </Text>
                </LinearGradient>
              </AnimatedScaleTile>
            </View>
          ))}
        </View>
      </StaggeredSection>

      {/* Today's Classes Vertical Timeline */}
      <StaggeredSection index={3}>
        <View
          style={[
            styles.elevatedCard,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.cardHeaderRow}>
            <View style={styles.rowGap}>
              <Calendar size={18} color={tokens.primary} />
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                {t("teacher.todaysClassesHeading")}
              </Text>
            </View>

            <AnimatedScaleTile
              onPress={() => router.push("/(driver)/teacher-schedule" as Href)}
              style={[styles.pillCta, { backgroundColor: tokens.lavenderBg }]}
            >
              <Text style={[styles.pillCtaText, { color: tokens.primary }]}>
                {t("teacher.viewFullSchedule")}
              </Text>
              <ArrowRight size={14} color={tokens.primary} />
            </AnimatedScaleTile>
          </View>

          {displayedClasses.length === 0 ? (
            <Text style={[styles.emptyCopy, { color: tokens.textMuted }]}>
              {t("teacher.noTimetable")}
            </Text>
          ) : (
            <View style={styles.timelineWrap}>
              <View style={[styles.timelineRail, { backgroundColor: tokens.lavenderBg }]} />
              {displayedClasses.map((slot) => (
                <View key={slot.id} style={styles.timelineRow}>
                  <View
                    style={[
                      styles.timelineDot,
                      {
                        backgroundColor: tokens.primary,
                        borderColor: tokens.surfaceCard,
                      },
                    ]}
                  />
                  <View style={styles.timelineMain}>
                    <View style={[styles.timeBadge, { backgroundColor: tokens.lavenderBg }]}>
                      <Text style={[styles.timeBadgeText, { color: tokens.lavenderText }]}>
                        {slot.startTime} – {slot.endTime}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.slotTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                        {slot.className || "Class"} {slot.sectionName ? `– ${slot.sectionName}` : ""}
                      </Text>
                      <Text style={[styles.slotSub, { color: tokens.textMuted }]} numberOfLines={1}>
                        {slot.subjectName}
                        {slot.roomNumber ? ` · Room ${slot.roomNumber}` : ""}
                      </Text>
                    </View>
                  </View>

                  <AnimatedScaleTile
                    onPress={() => setSelectedSlot(slot)}
                    accessibilityLabel={`Open ${slot.className} ${slot.subjectName}`}
                    style={[
                      styles.chevronBtn,
                      {
                        backgroundColor: tokens.surfaceElevated,
                        borderColor: tokens.surfaceBorder,
                      },
                    ]}
                  >
                    <ChevronRight size={17} color={tokens.primary} />
                  </AnimatedScaleTile>
                </View>
              ))}
            </View>
          )}
        </View>
      </StaggeredSection>

      {/* Attendance & Homework 2-Column Tinted Overview Cards */}
      <StaggeredSection index={4}>
        <View style={styles.twoColRow}>
          <View style={{ flex: 1 }}>
            <AnimatedScaleTile
              onPress={() => router.push("/(driver)/teacher-attendance" as Href)}
              style={[styles.tintedCard, { backgroundColor: tokens.successTintBg }]}
            >
              <AttendanceProgressRing
                percentage={attendanceStats.pct}
                ringColor={tokens.success}
                trackColor={mode === "dark" ? "rgba(167,243,208,0.22)" : "rgba(6,95,70,0.16)"}
                textColor={tokens.successTintText}
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.tintedTitle, { color: tokens.successTintText }]} numberOfLines={1}>
                  {t("teacher.attendanceSummaryCard")}
                </Text>
                <Text style={[styles.tintedSub, { color: tokens.successTintText }]} numberOfLines={1}>
                  {t("teacher.presentOutOf", {
                    present: attendanceStats.present,
                    total: attendanceStats.total,
                  })}
                </Text>
              </View>
            </AnimatedScaleTile>
          </View>

          <View style={{ flex: 1 }}>
            <AnimatedScaleTile
              onPress={() => router.push("/(driver)/teacher-homework" as Href)}
              style={[styles.tintedCard, { backgroundColor: tokens.warningTintBg }]}
            >
              <FolderOpen size={26} color={tokens.warning} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.tintedMetric, { color: tokens.warningTintText }]}>
                  {portal?.homeworkAssignments?.length ?? 0}
                </Text>
                <Text style={[styles.tintedTitle, { color: tokens.warningTintText }]} numberOfLines={1}>
                  {t("teacher.homeworkSummaryCard")}
                </Text>
              </View>
            </AnimatedScaleTile>
          </View>
        </View>
      </StaggeredSection>

      {/* Class Quick-Action Sheet (from Timeline Chevron) */}
      <Modal
        visible={Boolean(selectedSlot)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedSlot(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  {selectedSlot?.className} {selectedSlot?.sectionName ? `– ${selectedSlot.sectionName}` : ""}
                </Text>
                <Text style={[styles.emptyCopy, { color: tokens.textMuted }]}>
                  {selectedSlot?.subjectName} · {selectedSlot?.startTime} – {selectedSlot?.endTime}
                </Text>
              </View>
              <Pressable onPress={() => setSelectedSlot(null)} accessibilityRole="button">
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>

            <View style={{ gap: SPACING.sm, marginTop: SPACING.xs }}>
              <PrimaryButton
                label={t("teacher.logClassSession")}
                onPress={() => {
                  setSelectedSlot(null);
                  router.push("/(driver)/teacher-schedule?tab=daily" as Href);
                }}
              />
              <PrimaryButton
                label={t("teacher.markAttendance")}
                variant="secondary"
                onPress={() => {
                  setSelectedSlot(null);
                  router.push("/(driver)/teacher-attendance" as Href);
                }}
              />
              <PrimaryButton
                label={t("teacher.assignHomeworkTitle")}
                variant="secondary"
                onPress={() => {
                  setSelectedSlot(null);
                  router.push("/(driver)/teacher-homework?tab=create" as Href);
                }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Notifications Drawer Modal */}
      <Modal
        visible={notifDrawerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setNotifDrawerOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <View style={styles.rowGap}>
                <Bell size={18} color={tokens.primary} />
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  {t("notifications.title")}
                </Text>
              </View>
              <Pressable onPress={() => setNotifDrawerOpen(false)} accessibilityRole="button">
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>

            {unreadNotifs.length > 0 ? (
              <PrimaryButton
                label={t("teacher.markAllRead")}
                onPress={() => void handleMarkAllRead()}
                loading={markingAllRead}
                variant="secondary"
              />
            ) : null}

            {notifications.length === 0 ? (
              <Text style={[styles.emptyCopy, { color: tokens.textMuted, paddingVertical: 14 }]}>
                {t("notifications.emptyTitle")}
              </Text>
            ) : (
              notifications.slice(0, 10).map((notif) => {
                const isUnread = !notif.read && !notif.isRead;
                return (
                  <View
                    key={notif.id}
                    style={[styles.notifRow, { borderTopColor: tokens.surfaceBorder }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.slotTitle, { color: tokens.textPrimary }]}>
                        {notif.title}
                      </Text>
                      <Text style={[styles.slotSub, { color: tokens.textSecondary }]}>
                        {notif.message}
                      </Text>
                    </View>
                    {isUnread ? (
                      <StatusBadge label={t("notifications.unreadLabel")} tone="brand" />
                    ) : (
                      <CheckCheck size={15} color={tokens.textMuted} />
                    )}
                  </View>
                );
              })
            )}
          </View>
        </View>
      </Modal>

      <TeacherVerificationModal
        visible={verifyModalOpen}
        initialEmail={contactVerif?.email ?? teacher?.email ?? user?.email}
        initialPhone={contactVerif?.phone ?? teacher?.phone ?? user?.phone}
        initialEmailVerified={emailVerifiedFlag}
        initialPhoneVerified={phoneVerifiedFlag}
        onDismiss={() => {
          dismissContactVerification();
          setVerifyModalOpen(false);
        }}
      />

      <AppPermissionsModal
        visible={permModalOpen}
        mode={mode}
        locale={locale}
        appSurface="driver"
        subtitle={t("permissions.modalSubtitleTeacher")}
        items={teacherPermissionItems}
        busy={permBusy}
        canAskAgain={notifPerm?.canAskAgain ?? true}
        onAllowAll={handleAllowNotifications}
        onOpenSettings={() => void openDriverPermissionSettings()}
        onDismiss={() => {
          dismissPermissionPrompt();
          setPermModalOpen(false);
        }}
      />
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  statsCard: {
    position: "relative",
    zIndex: 30,
    flexDirection: "row",
    borderRadius: 24,
    borderWidth: 1,
    paddingVertical: 14,
    shadowColor: "#080B63",
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 20,
    elevation: 4,
  },
  statCol: { flex: 1 },
  statInner: { alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 4 },
  statNumber: { fontSize: 21, fontWeight: "800", marginTop: 2 },
  statLabel: { fontSize: 11, fontWeight: "600", textAlign: "center" },
  verifyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  rowGap: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  verifyText: { flex: 1, fontSize: 12, fontWeight: "700" },
  verifyBtn: { borderRadius: RADII.pill, paddingHorizontal: 12, paddingVertical: 7 },
  verifyBtnText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  quickGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -5,
  },
  quickCell: {
    width: "25%",
    padding: 5,
  },
  quickTile: {
    minHeight: 74,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 4,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  quickTileLabel: {
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 14,
  },
  elevatedCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 14,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 4,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cardTitle: { fontSize: 15, fontWeight: "800" },
  pillCta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  pillCtaText: { fontSize: 11, fontWeight: "700" },
  emptyCopy: { fontSize: 12, fontWeight: "500" },
  timelineWrap: {
    position: "relative",
    paddingLeft: 18,
    gap: 14,
  },
  timelineRail: {
    position: "absolute",
    left: 4.5,
    top: 12,
    bottom: 12,
    width: 2,
  },
  timelineRow: {
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  timelineDot: {
    position: "absolute",
    left: -18,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
  },
  timelineMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  timeBadge: {
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  timeBadgeText: { fontSize: 11, fontWeight: "700" },
  slotTitle: { fontSize: 13, fontWeight: "700" },
  slotSub: { fontSize: 11.5, fontWeight: "500", marginTop: 1 },
  chevronBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  twoColRow: {
    flexDirection: "row",
    gap: 12,
  },
  tintedCard: {
    minHeight: 82,
    borderRadius: 20,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    shadowColor: "#0B825B",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 3,
  },
  tintedTitle: { fontSize: 13, fontWeight: "800" },
  tintedSub: { fontSize: 11.5, fontWeight: "600", marginTop: 2, opacity: 0.88 },
  tintedMetric: { fontSize: 22, fontWeight: "800", lineHeight: 25 },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.52)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.sm,
    maxHeight: "82%",
  },
  notifRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  quickActionCard: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  quickActionTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  quickActionTitle: { fontSize: 15, fontWeight: "800" },
  quickActionSub: { fontSize: 12, fontWeight: "600", marginTop: 2 },
  quickActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    minHeight: 40,
  },
  quickActionBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
});
