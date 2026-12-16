import React, { startTransition, useCallback } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useIsFocused, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { BookOpen, Clock, GraduationCap, UserCheck, Users } from "lucide-react-native";
import {
  RADII,
  SPACING,
  TYPOGRAPHY,
  type StudentPortalPayload,
  type TeacherPortalPayload,
} from "@scholonix/mobile-shared";
import {
  DashboardSkeleton,
  ParentDashboardView,
  useTabBarScrollVisibility,
  type CampusRouteTarget,
} from "@scholonix/mobile-ui";
import {
  AppCard,
  ErrorBanner,
  OfflineBanner,
  ScreenScaffold,
  StatusBadge,
  TopHeaderBar,
} from "../../src/components/ui";
import { useCampusPortalQuery } from "../../src/lib/use-campus-portal";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

export default function CampusHomeScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const { t } = useTranslation();
  const { mode, toggleTheme } = useAppTheme();

  const user = useCampusSessionStore((s) => s.user);
  const school = useCampusSessionStore((s) => s.school);
  const baseUrl = useCampusSessionStore((s) => s.baseUrl);
  const entitlements = useCampusSessionStore((s) => s.entitlements);
  const locale = useCampusSessionStore((s) => s.locale);
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const setSelectedChildId = useCampusSessionStore((s) => s.setSelectedChildId);
  const setLocale = useCampusSessionStore((s) => s.setLocale);
  const switchPortalRole = useCampusSessionStore((s) => s.switchPortalRole);
  const signOut = useCampusSessionStore((s) => s.signOut);

  const portalQuery = useCampusPortalQuery();

  const handleNavigateTarget = useCallback(
    (target: CampusRouteTarget) => {
      startTransition(() => {
        if (target === "index") {
          router.push("/(tabs)");
        } else if (target === "academics") {
          router.push("/(tabs)/academics");
        } else if (target === "attendance") {
          router.push("/(tabs)/attendance");
        } else if (target === "homework") {
          router.push("/(tabs)/homework");
        } else if (target === "events") {
          router.push("/(tabs)/events");
        } else if (target === "resources") {
          router.push("/(tabs)/resources");
        } else if (target === "results") {
          router.push("/(tabs)/results");
        } else if (target === "fees") {
          router.push("/(tabs)/fees");
        } else if (target === "updates") {
          router.push("/(tabs)/updates");
        } else if (target === "notifications") {
          router.push("/notifications");
        } else if (target === "transport") {
          router.push("/(tabs)/transport");
        } else {
          router.push("/(tabs)/more");
        }
      });
    },
    [router],
  );

  const handleSelectChild = useCallback(
    (id: string) => setSelectedChildId(id),
    [setSelectedChildId],
  );
  const handleSwitchRole = useCallback(
    (role: Parameters<typeof switchPortalRole>[0]) => {
      void switchPortalRole(role);
    },
    [switchPortalRole],
  );
  const handleChangeLocale = useCallback(
    (loc: Parameters<typeof setLocale>[0]) => {
      void setLocale(loc);
    },
    [setLocale],
  );
  const handleSignOut = useCallback(() => {
    void signOut();
  }, [signOut]);

  if (portalQuery.isLoading && !portalQuery.data) {
    return <DashboardSkeleton mode={mode} />;
  }

  if (portalQuery.isError) {
    return (
      <ScreenScaffold>
        <TopHeaderBar title={school?.name || t("tabs.home")} />
        <ErrorBanner
          message={
            portalQuery.error instanceof Error
              ? portalQuery.error.message
              : t("common.retry")
          }
          onRetry={() => void portalQuery.refetch()}
        />
      </ScreenScaffold>
    );
  }

  if (portalQuery.data?.role === "PARENT" && user) {
    return (
      <ParentDashboardView
        mode={mode}
        locale={locale}
        user={user}
        school={school}
        baseUrl={baseUrl}
        entitlements={entitlements}
        data={portalQuery.data.payload}
        selectedChildId={selectedChildId}
        onSelectChild={handleSelectChild}
        onSwitchRole={handleSwitchRole}
        onNavigate={handleNavigateTarget}
        onToggleTheme={toggleTheme}
        onChangeLocale={handleChangeLocale}
        onSignOut={handleSignOut}
        isFocused={isFocused}
      />
    );
  }

  return (
    <ScreenScaffold>
      <TopHeaderBar
        title={school?.name || t("tabs.home")}
        subtitle={user ? `${user.name} · ${activeRole ?? user.role}` : undefined}
      />
      <OfflineBanner />

      {portalQuery.data?.role === "STUDENT" ? (
        <StudentHomeSection data={portalQuery.data.payload} />
      ) : null}

      {portalQuery.data?.role === "TEACHER" ? (
        <TeacherHomeSection data={portalQuery.data.payload} />
      ) : null}
    </ScreenScaffold>
  );
}

function StudentHomeSection({ data }: { data: StudentPortalPayload }) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();

  if (!data.linked || !data.student) {
    return (
      <AppCard>
        <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
          {t("common.noData")}
        </Text>
      </AppCard>
    );
  }

  const pendingHomework = data.homework.filter((h) => h.status !== "SUBMITTED").length;
  const slots = data.timetableSlots ?? data.timetable ?? [];

  return (
    <View style={styles.stack}>
      <AppCard style={{ backgroundColor: colors.brandSoftBg, borderColor: colors.brandSoftBorder }}>
        <StatusBadge
          label={`${data.student.currentGrade} - ${data.student.currentSection}`}
          tone="brand"
        />
        <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
          {data.student.studentName}
        </Text>
        <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
          {data.student.admissionNumber} · {data.student.currentAcademicYear}
        </Text>
      </AppCard>

      <View style={styles.kpiGrid}>
        <AppCard style={styles.kpiCard}>
          <UserCheck size={18} color={colors.successText} />
          <Text style={[styles.kpiValue, { color: colors.textPrimary }]}>
            {data.attendanceSummary.attendancePct}%
          </Text>
          <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>
            {t("campus.attendance")}
          </Text>
        </AppCard>

        <AppCard style={styles.kpiCard}>
          <BookOpen size={18} color={colors.infoText} />
          <Text style={[styles.kpiValue, { color: colors.textPrimary }]}>
            {pendingHomework}
          </Text>
          <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>
            {t("campus.pending")}
          </Text>
        </AppCard>
      </View>

      {slots.length > 0 ? (
        <AppCard>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
            {t("campus.timetable")}
          </Text>
          {slots.slice(0, 4).map((slot) => (
            <View
              key={slot.id}
              style={[
                styles.rowItem,
                { backgroundColor: colors.backgroundSecondary, borderColor: colors.border },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                  {slot.subjectName}
                </Text>
                <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                  {slot.dayOfWeek} · {slot.startTime}–{slot.endTime}
                </Text>
              </View>
              <Clock size={16} color={colors.brandAccent} />
            </View>
          ))}
        </AppCard>
      ) : null}
    </View>
  );
}

function TeacherHomeSection({ data }: { data: TeacherPortalPayload }) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const isFocused = useIsFocused();
  const handleTabBarScroll = useTabBarScrollVisibility(isFocused);

  if (!data.linked || !data.teacher) {
    return (
      <AppCard>
        <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
          {t("common.noData")}
        </Text>
      </AppCard>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.stack}
      showsVerticalScrollIndicator={false}
      onScroll={handleTabBarScroll}
      scrollEventThrottle={16}
    >
      <AppCard style={{ backgroundColor: colors.brandSoftBg, borderColor: colors.brandSoftBorder }}>
        <StatusBadge label={data.teacher.department} tone="brand" />
        <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
          {data.teacher.fullName}
        </Text>
        <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
          {data.teacher.employeeCode} · {data.teacher.designation}
        </Text>
      </AppCard>

      <View style={styles.kpiGrid}>
        <AppCard style={styles.kpiCard}>
          <GraduationCap size={18} color={colors.infoText} />
          <Text style={[styles.kpiValue, { color: colors.textPrimary }]}>
            {data.classAssignments.length}
          </Text>
          <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>
            {t("campus.todayClasses")}
          </Text>
        </AppCard>

        <AppCard style={styles.kpiCard}>
          <Users size={18} color={colors.successText} />
          <Text style={[styles.kpiValue, { color: colors.textPrimary }]}>
            {(data.rosterStudents ?? data.linkedStudents).length}
          </Text>
          <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>
            {t("campus.markAttendance")}
          </Text>
        </AppCard>
      </View>

      <AppCard>
        <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
          {t("campus.todayClasses")}
        </Text>
        {data.classAssignments.slice(0, 5).map((ca) => (
          <View
            key={ca.id}
            style={[
              styles.rowItem,
              { backgroundColor: colors.backgroundSecondary, borderColor: colors.border },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                {ca.className} - {ca.sectionName}
              </Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                {ca.subjectName}
              </Text>
            </View>
            {ca.isClassTeacher ? <StatusBadge label="CT" tone="success" /> : null}
          </View>
        ))}
      </AppCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING.md },
  kpiGrid: { flexDirection: "row", gap: SPACING.md },
  kpiCard: { flex: 1, gap: 6 },
  kpiValue: { fontSize: TYPOGRAPHY.displaySize, fontWeight: "800" },
  kpiLabel: { fontSize: TYPOGRAPHY.captionSize, fontWeight: "600" },
  cardTitle: { fontSize: TYPOGRAPHY.headingSize, fontWeight: "800" },
  rowItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: RADII.input,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  rowTitle: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "700" },
  rowSub: { fontSize: TYPOGRAPHY.captionSize, marginTop: 2 },
});
