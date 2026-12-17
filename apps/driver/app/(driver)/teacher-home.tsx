import React, { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Bell, BookOpen, CalendarClock, ClipboardList, GraduationCap } from "lucide-react-native";
import {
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
  TopHeaderBar,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import {
  getTeacherNotificationPermissionState,
  openDriverPermissionSettings,
  requestTeacherNotificationPermission,
} from "../../src/services/location-task";
import { useDriverStore } from "../../src/stores/driver-store";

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
  const [permBusy, setPermBusy] = useState(false);
  const [markingAllRead, setMarkingAllRead] = useState(false);

  useEffect(() => {
    if (isOnline && pendingSyncCount > 0) {
      void flushOfflineQueue();
    }
  }, [flushOfflineQueue, isOnline, pendingSyncCount]);

  useEffect(() => {
    if (staffMode !== "TEACHER" || !needsPermissionPrompt) return;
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
  }, [dismissPermissionPrompt, needsPermissionPrompt, staffMode]);

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherPortal(),
  });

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

  if (staffMode !== "TEACHER") {
    return null;
  }

  const portal = portalQuery.data;
  const teacher = portal?.teacher;
  const schoolName = portal?.schoolInfo?.name || school?.name || t("common.driverAppName");
  const classAssignments = portal?.classAssignments ?? [];
  const timetable = portal?.timetable ?? [];
  const notifications = portal?.notifications ?? [];
  const pendingStudentLeaves = (portal?.studentLeaveRequests ?? []).filter(
    (item) => item.status === "PENDING",
  );
  const unreadNotifs = notifications.filter((n) => !n.read && !n.isRead);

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

  return (
    <ScreenScaffold>
      <TopHeaderBar
        title={schoolName}
        subtitle={`${teacher?.fullName || user?.name || ""} · ${t("teacher.welcomeTag")}`}
      />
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

      <AppCard>
        <View style={styles.rowBetween}>
          <View style={styles.iconRow}>
            <GraduationCap size={18} color={colors.brandAccent} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {teacher?.fullName || user?.name}
            </Text>
          </View>
          <StatusBadge
            label={t("teacher.classesAssigned", { count: classAssignments.length })}
            tone="brand"
          />
        </View>
        {teacher ? (
          <Text style={[styles.caption, { color: colors.textSecondary }]}>
            {teacher.designation} · {teacher.department} · {teacher.employeeCode}
          </Text>
        ) : null}
        {classAssignments.some((a) => a.isClassTeacher) ? (
          <Text style={[styles.caption, { color: colors.brandAccent, fontWeight: "700" }]}>
            {t("teacher.classTeacherOf", {
              sections: classAssignments
                .filter((a) => a.isClassTeacher)
                .map((a) => `${a.className}-${a.sectionName}`)
                .join(", "),
            })}
          </Text>
        ) : null}
      </AppCard>

      {pendingStudentLeaves.length > 0 ? (
        <Pressable
          onPress={() => router.push("/(driver)/teacher-academics" as Href)}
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
              {pendingStudentLeaves[0]?.sectionName})
            </Text>
          </AppCard>
        </Pressable>
      ) : null}

      <AppCard>
        <View style={styles.rowBetween}>
          <View style={styles.iconRow}>
            <BookOpen size={17} color={colors.brandAccent} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {t("tabs.teacherAcademics")}
            </Text>
          </View>
          <Pressable onPress={() => router.push("/(driver)/teacher-academics" as Href)}>
            <Text style={[styles.linkText, { color: colors.brandAccent }]}>
              {t("teacher.markAttendance")}
            </Text>
          </Pressable>
        </View>
        {classAssignments.length === 0 ? (
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            {t("teacher.noTimetable")}
          </Text>
        ) : (
          classAssignments.slice(0, 6).map((item) => (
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
              ) : null}
            </View>
          ))
        )}
      </AppCard>

      <AppCard>
        <View style={styles.iconRow}>
          <CalendarClock size={17} color={colors.brandAccent} />
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("teacher.timetableTitle")}
          </Text>
        </View>
        {timetable.length === 0 ? (
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            {t("teacher.noTimetable")}
          </Text>
        ) : (
          timetable.slice(0, 6).map((slot) => (
            <View
              key={slot.id}
              style={[styles.rowItem, { borderTopColor: colors.border }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                  {slot.subjectName} ({slot.className}-{slot.sectionName})
                </Text>
                <Text style={[styles.caption, { color: colors.textMuted }]}>
                  {slot.dayOfWeek} · {slot.startTime} - {slot.endTime}
                  {slot.roomNumber ? ` · Room ${slot.roomNumber}` : ""}
                </Text>
              </View>
              <StatusBadge label={`P${slot.periodNumber}`} tone="info" />
            </View>
          ))
        )}
      </AppCard>

      <AppCard>
        <View style={styles.rowBetween}>
          <View style={styles.iconRow}>
            <Bell size={17} color={colors.brandAccent} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {t("teacher.noticesTitle")}
            </Text>
          </View>
          {unreadNotifs.length > 0 ? (
            <PrimaryButton
              label={t("teacher.markAllRead")}
              onPress={() => void handleMarkAllRead()}
              loading={markingAllRead}
              variant="secondary"
            />
          ) : null}
        </View>
        {notifications.length === 0 ? (
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            {t("notifications.emptyTitle")}
          </Text>
        ) : (
          notifications.slice(0, 5).map((notif) => (
            <View
              key={notif.id}
              style={[styles.rowItem, { borderTopColor: colors.border }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                  {notif.title}
                </Text>
                <Text style={[styles.caption, { color: colors.textSecondary }]}>
                  {notif.message}
                </Text>
              </View>
              {!notif.read && !notif.isRead ? (
                <StatusBadge label={t("notifications.unreadLabel")} tone="brand" />
              ) : null}
            </View>
          ))
        )}
      </AppCard>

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
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  iconRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, flexShrink: 1 },
  sectionTitle: { fontSize: TYPOGRAPHY.headingSize, fontWeight: "800" },
  itemTitle: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "700" },
  caption: { fontSize: TYPOGRAPHY.captionSize, lineHeight: 18 },
  linkText: { fontSize: TYPOGRAPHY.captionSize, fontWeight: "700" },
  rowItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
  },
});
