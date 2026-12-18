import React, { useEffect, useMemo, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Award,
  Bell,
  BookOpen,
  Calendar,
  CalendarClock,
  CheckCheck,
  ClipboardCheck,
  ClipboardList,
  FolderOpen,
  GraduationCap,
  NotebookPen,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react-native";
import {
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
  TYPOGRAPHY,
} from "@scholonix/mobile-shared";
import { AppPermissionsModal, type AppPermissionItem } from "@scholonix/mobile-ui";
import {
  AppCard,
  ErrorBanner,
  LoadingSkeleton,
  OfflineBanner,
  PrimaryButton,
  ScreenScaffold,
  StatusBadge,
  TeacherHeroHeader,
  TeacherKpiCard,
} from "../../src/components/ui";
import { TeacherVerificationModal } from "../../src/components/teacher-verification-modal";
import { useAppTheme } from "../../src/providers/app-providers";
import {
  getTeacherNotificationPermissionState,
  openDriverPermissionSettings,
  requestTeacherNotificationPermission,
} from "../../src/services/location-task";
import { useDriverStore } from "../../src/stores/driver-store";

const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;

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
  const { mode, colors } = useAppTheme();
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
  const [notifPerm, setNotifPerm] = useState<{ notifications: boolean; canAskAgain: boolean } | null>(
    null,
  );
  const [permModalOpen, setPermModalOpen] = useState(false);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [permBusy, setPermBusy] = useState(false);
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [weeklyModalOpen, setWeeklyModalOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string>(() => {
    const today = getTodayDayCode();
    return today === "SUN" ? "MON" : today;
  });

  useEffect(() => {
    if (isOnline && pendingSyncCount > 0) {
      void flushOfflineQueue();
    }
  }, [flushOfflineQueue, isOnline, pendingSyncCount]);

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherPortal(),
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
  const classAssignments = portal?.classAssignments ?? [];
  const rosterCount = portal?.rosterStudents?.length ?? portal?.linkedStudents?.length ?? 0;
  const timetableSlots = useMemo(
    () => portal?.timetableSlots ?? portal?.timetable ?? [],
    [portal?.timetable, portal?.timetableSlots],
  );
  const notifications = portal?.notifications ?? [];
  const notices = portal?.notices ?? [];
  const upcomingEvents = portal?.upcomingEvents ?? portal?.events ?? [];
  const assignedExamPapers = portal?.assignedExamPapers ?? [];
  const pendingStudentLeaves = (portal?.studentLeaveRequests ?? []).filter(
    (item) => item.status === "PENDING",
  );
  const unreadNotifs = notifications.filter((n) => !n.read && !n.isRead);

  const todayCode = getTodayDayCode();
  const todaysPeriods = useMemo(
    () =>
      timetableSlots
        .filter((s) => normalizeDayCode(s.dayOfWeek) === todayCode)
        .sort((a, b) => a.periodNumber - b.periodNumber),
    [timetableSlots, todayCode],
  );

  const selectedDayPeriods = useMemo(
    () =>
      timetableSlots
        .filter((s) => normalizeDayCode(s.dayOfWeek) === selectedDay)
        .sort((a, b) => a.periodNumber - b.periodNumber),
    [timetableSlots, selectedDay],
  );

  const classTeacherSections = useMemo(
    () =>
      classAssignments
        .filter((a) => a.isClassTeacher)
        .map((a) => `${a.className}-${a.sectionName}`),
    [classAssignments],
  );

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
    <TeacherHeroHeader
      schoolName={schoolName}
      schoolLogoUrl={school?.logoUrl}
      teacherName={teacher?.fullName || user?.name || t("teacher.welcomeTag")}
      subtitle={
        teacher
          ? `${teacher.designation} · ${teacher.department} · ${teacher.employeeCode}`
          : t("teacher.welcomeTag")
      }
      badgeText={
        classTeacherSections.length > 0
          ? t("teacher.classTeacherOf", { sections: classTeacherSections.join(", ") })
          : teacher
            ? t("teacher.weeklyLoadLabel", { periods: teacher.weeklyLoadPeriods })
            : null
      }
      unreadCount={unreadNotifs.length}
      onPressNotifications={() => setNotifDrawerOpen(true)}
    />
  );

  return (
    <ScreenScaffold
      hero={hero}
      refreshing={portalQuery.isRefetching}
      onRefresh={() => void portalQuery.refetch()}
    >
      <OfflineBanner />

      {portalQuery.isLoading && !portal ? <LoadingSkeleton /> : null}
      {portalQuery.isError ? (
        <ErrorBanner
          message={
            portalQuery.error instanceof Error
              ? portalQuery.error.message
              : t("common.retry")
          }
          onRetry={() => void portalQuery.refetch()}
        />
      ) : null}

      {needsContactVerify ? (
        <AppCard
          style={{
            backgroundColor: colors.warningBg,
            borderColor: colors.warningText,
          }}
        >
          <View style={styles.rowBetween}>
            <View style={[styles.iconRow, { flex: 1 }]}>
              <ShieldCheck size={18} color={colors.warningText} />
              <Text style={[styles.caption, { color: colors.warningText, fontWeight: "700", flex: 1 }]}>
                {t("teacher.verifyBannerText")}
              </Text>
            </View>
            <Pressable
              onPress={() => setVerifyModalOpen(true)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: RADII.pill,
                backgroundColor: colors.brandPrimary,
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: "800", color: "#FFFFFF" }}>
                {t("teacher.verifyNowBtn")}
              </Text>
            </Pressable>
          </View>
        </AppCard>
      ) : null}

      {/* 2x2 Faculty KPIs */}
      <View style={styles.kpiGridRow}>
        <TeacherKpiCard
          icon={<BookOpen size={17} color="#6D28D9" />}
          iconBg={mode === "dark" ? "rgba(139, 92, 246, 0.22)" : "#F3E8FF"}
          label={t("tabs.teacherAcademics")}
          value={classAssignments.length}
          sublabel={
            teacher ? t("teacher.weeklyLoadLabel", { periods: teacher.weeklyLoadPeriods }) : undefined
          }
          onPress={() => router.push("/(driver)/teacher-academics" as Href)}
        />
        <TeacherKpiCard
          icon={<Users size={17} color="#059669" />}
          iconBg={mode === "dark" ? "rgba(16, 185, 129, 0.20)" : "#ECFDF5"}
          label={t("teacher.rosterTab")}
          value={rosterCount}
          sublabel={`${(portal?.todayAttendanceSessions ?? []).length} marked today`}
          onPress={() => router.push("/(driver)/teacher-academics?tab=roster" as Href)}
        />
      </View>

      <View style={styles.kpiGridRow}>
        <TeacherKpiCard
          icon={<ClipboardList size={17} color="#D97706" />}
          iconBg={mode === "dark" ? "rgba(245, 158, 11, 0.20)" : "#FEF3C7"}
          label={t("teacher.studentLeavesTitle")}
          value={pendingStudentLeaves.length}
          sublabel={
            pendingStudentLeaves.length > 0
              ? `${pendingStudentLeaves[0]?.studentName ?? ""}`
              : "All caught up"
          }
          onPress={() => router.push("/(driver)/teacher-academics?tab=studentLeaves" as Href)}
        />
        <TeacherKpiCard
          icon={<Award size={17} color="#0284C7" />}
          iconBg={mode === "dark" ? "rgba(14, 165, 233, 0.20)" : "#E0F2FE"}
          label={t("tabs.teacherMarks")}
          value={assignedExamPapers.length}
          sublabel={`${portal?.homeworkAssignments?.length ?? 0} homework active`}
          onPress={() => router.push("/(driver)/teacher-marks" as Href)}
        />
      </View>

      {/* Quick Actions */}
      <AppCard>
        <View style={styles.iconRow}>
          <Sparkles size={16} color={colors.brandAccent} />
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Quick Classroom Actions
          </Text>
        </View>
        <View style={styles.quickGrid}>
          {(
            [
              {
                label: t("teacher.markAttendance"),
                icon: <ClipboardCheck size={16} color={colors.brandAccent} />,
                route: "/(driver)/teacher-academics?tab=attendance",
              },
              {
                label: t("teacher.homeworkTab"),
                icon: <NotebookPen size={16} color="#059669" />,
                route: "/(driver)/teacher-academics?tab=homework",
              },
              {
                label: t("tabs.teacherMarks"),
                icon: <Award size={16} color="#0284C7" />,
                route: "/(driver)/teacher-marks",
              },
              {
                label: t("tabs.teacherResources"),
                icon: <FolderOpen size={16} color="#D97706" />,
                route: "/(driver)/teacher-resources",
              },
            ] as const
          ).map((item) => (
            <Pressable
              key={item.label}
              onPress={() => router.push(item.route as Href)}
              accessibilityRole="button"
              style={[
                styles.quickTile,
                {
                  backgroundColor: colors.backgroundSecondary,
                  borderColor: colors.border,
                },
              ]}
            >
              {item.icon}
              <Text style={[styles.quickTileLabel, { color: colors.textPrimary }]} numberOfLines={1}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </AppCard>

      {/* Pending Leave Banner */}
      {pendingStudentLeaves.length > 0 ? (
        <Pressable
          onPress={() => router.push("/(driver)/teacher-academics?tab=studentLeaves" as Href)}
          accessibilityRole="button"
        >
          <AppCard style={{ backgroundColor: colors.warningBg, borderColor: colors.border }}>
            <View style={styles.rowBetween}>
              <View style={styles.iconRow}>
                <ClipboardList size={18} color={colors.warningText} />
                <Text style={[styles.sectionTitle, { color: colors.warningText }]}>
                  {t("teacher.pendingStudentLeaves")}
                </Text>
              </View>
              <StatusBadge label={String(pendingStudentLeaves.length)} tone="warning" />
            </View>
            <Text style={[styles.caption, { color: colors.warningText }]}>
              {pendingStudentLeaves[0]?.studentName} ({pendingStudentLeaves[0]?.className}-
              {pendingStudentLeaves[0]?.sectionName}) · {pendingStudentLeaves[0]?.startDate}
            </Text>
          </AppCard>
        </Pressable>
      ) : null}

      {/* Today's Teaching Schedule */}
      <AppCard>
        <View style={styles.rowBetween}>
          <View style={styles.iconRow}>
            <CalendarClock size={17} color={colors.brandAccent} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {t("teacher.todayScheduleTitle")} ({todayCode})
            </Text>
          </View>
          {timetableSlots.length > 0 ? (
            <Pressable onPress={() => setWeeklyModalOpen(true)} accessibilityRole="button">
              <Text style={[styles.linkText, { color: colors.brandAccent }]}>
                {t("teacher.viewWeeklyBtn")}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {timetableSlots.length === 0 ? (
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            {t("teacher.noTimetable")}
          </Text>
        ) : todaysPeriods.length === 0 ? (
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            No periods scheduled for {todayCode}. Tap &ldquo;{t("teacher.viewWeeklyBtn")}&rdquo; to browse all days.
          </Text>
        ) : (
          todaysPeriods.map((slot) => (
            <View
              key={slot.id}
              style={[styles.rowItem, { borderTopColor: colors.border }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                  {slot.subjectName} · {slot.className}-{slot.sectionName}
                </Text>
                <Text style={[styles.caption, { color: colors.textMuted }]}>
                  {slot.startTime} - {slot.endTime}
                  {slot.roomNumber ? ` · Room ${slot.roomNumber}` : ""}
                </Text>
              </View>
              <StatusBadge label={`P${slot.periodNumber}`} tone="info" />
            </View>
          ))
        )}
      </AppCard>

      {/* Class & Subject Allocations */}
      <AppCard>
        <View style={styles.rowBetween}>
          <View style={styles.iconRow}>
            <GraduationCap size={17} color={colors.brandAccent} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Class &amp; Subject Allocations
            </Text>
          </View>
          <StatusBadge label={`${classAssignments.length}`} tone="brand" />
        </View>
        {classAssignments.length === 0 ? (
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            No classes or subjects mapped yet.
          </Text>
        ) : (
          classAssignments.map((item) => (
            <View
              key={item.id}
              style={[styles.rowItem, { borderTopColor: colors.border }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                  {item.subjectName}
                </Text>
                <Text style={[styles.caption, { color: colors.textMuted }]}>
                  {item.className} - {item.sectionName}
                  {item.weeklyPeriods ? ` · ${item.weeklyPeriods}p/wk` : ""}
                </Text>
              </View>
              {item.isClassTeacher ? (
                <StatusBadge label="Class Teacher" tone="success" />
              ) : (
                <StatusBadge label="Subject" tone="neutral" />
              )}
            </View>
          ))
        )}
      </AppCard>

      {/* Upcoming Events & School Notices */}
      <AppCard>
        <View style={styles.rowBetween}>
          <View style={styles.iconRow}>
            <Calendar size={17} color={colors.brandAccent} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {t("teacher.eventsTitle")} &amp; {t("teacher.noticesTitle")}
            </Text>
          </View>
          {unreadNotifs.length > 0 ? (
            <Pressable onPress={() => void handleMarkAllRead()} disabled={markingAllRead}>
              <Text style={[styles.linkText, { color: colors.brandAccent }]}>
                {t("teacher.markAllRead")}
              </Text>
            </Pressable>
          ) : null}
        </View>
        {upcomingEvents.length === 0 && notices.length === 0 ? (
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            No upcoming events or school notices published.
          </Text>
        ) : (
          <>
            {upcomingEvents.slice(0, 3).map((ev) => (
              <View key={ev.id} style={[styles.rowItem, { borderTopColor: colors.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>{ev.title}</Text>
                  <Text style={[styles.caption, { color: colors.textMuted }]}>
                    {ev.startDate.slice(0, 10)}
                    {ev.venue ? ` · ${ev.venue}` : ""}
                  </Text>
                </View>
                <StatusBadge label={ev.eventType} tone="info" />
              </View>
            ))}
            {notices.slice(0, 4).map((notice) => (
              <View key={notice.id} style={[styles.rowItem, { borderTopColor: colors.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                    {notice.title}
                  </Text>
                  <Text style={[styles.caption, { color: colors.textSecondary }]} numberOfLines={2}>
                    {notice.body}
                  </Text>
                </View>
                <StatusBadge label={notice.type} tone="brand" />
              </View>
            ))}
          </>
        )}
      </AppCard>

      {/* Weekly Timetable Modal */}
      <Modal
        visible={weeklyModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setWeeklyModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                {t("teacher.weeklyScheduleTitle")}
              </Text>
              <Pressable onPress={() => setWeeklyModalOpen(false)} accessibilityRole="button">
                <X size={20} color={colors.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.dayChipRow}>
              {WEEKDAYS.map((d) => {
                const active = selectedDay === d;
                return (
                  <Pressable
                    key={d}
                    onPress={() => setSelectedDay(d)}
                    style={[
                      styles.dayChip,
                      {
                        backgroundColor: active ? colors.brandPrimary : colors.backgroundSecondary,
                        borderColor: active ? colors.brandPrimary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: "800",
                        color: active ? colors.brandOnPrimary : colors.textPrimary,
                      }}
                    >
                      {d}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {selectedDayPeriods.length === 0 ? (
              <Text style={[styles.caption, { color: colors.textMuted, paddingVertical: 16 }]}>
                No periods assigned on {selectedDay}.
              </Text>
            ) : (
              selectedDayPeriods.map((slot) => (
                <View key={slot.id} style={[styles.rowItem, { borderTopColor: colors.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                      {slot.subjectName} · {slot.className}-{slot.sectionName}
                    </Text>
                    <Text style={[styles.caption, { color: colors.textMuted }]}>
                      {slot.startTime} - {slot.endTime}
                      {slot.roomNumber ? ` · Room ${slot.roomNumber}` : ""}
                    </Text>
                  </View>
                  <StatusBadge label={`P${slot.periodNumber}`} tone="info" />
                </View>
              ))
            )}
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
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={styles.iconRow}>
                <Bell size={18} color={colors.brandAccent} />
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                  {t("teacher.noticesTitle")}
                </Text>
              </View>
              <Pressable onPress={() => setNotifDrawerOpen(false)} accessibilityRole="button">
                <X size={20} color={colors.textPrimary} />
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
              <Text style={[styles.caption, { color: colors.textMuted, paddingVertical: 14 }]}>
                {t("notifications.emptyTitle")}
              </Text>
            ) : (
              notifications.slice(0, 12).map((notif) => {
                const isUnread = !notif.read && !notif.isRead;
                return (
                  <View key={notif.id} style={[styles.rowItem, { borderTopColor: colors.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                        {notif.title}
                      </Text>
                      <Text style={[styles.caption, { color: colors.textSecondary }]}>
                        {notif.message}
                      </Text>
                    </View>
                    {isUnread ? (
                      <StatusBadge label={t("notifications.unreadLabel")} tone="brand" />
                    ) : (
                      <CheckCheck size={15} color={colors.textMuted} />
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
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  iconRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, flexShrink: 1 },
  sectionTitle: { fontSize: TYPOGRAPHY.headingSize, fontWeight: "800" },
  itemTitle: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "700" },
  caption: { fontSize: TYPOGRAPHY.captionSize, lineHeight: 18 },
  linkText: { fontSize: TYPOGRAPHY.captionSize, fontWeight: "800" },
  kpiGridRow: { flexDirection: "row", gap: SPACING.md },
  quickGrid: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  quickTile: {
    width: "48%",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
  },
  quickTileLabel: { flex: 1, fontSize: 12, fontWeight: "700" },
  rowItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
  },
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
  dayChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginVertical: 4,
  },
  dayChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
});
