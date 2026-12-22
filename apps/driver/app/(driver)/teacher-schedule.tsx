import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { CalendarClock, CheckCircle2 } from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  resolveActiveStaffAppMode,
} from "@scholonix/mobile-shared";
import {
  configureSmoothLayout,
  TeacherTimetableView,
  TimetableHeroIllustration,
  type TeacherTimetableMainTab,
} from "@scholonix/mobile-ui";
import {
  ErrorBanner,
  OfflineBanner,
  ScreenScaffold,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherScheduleScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const sendTeacherAction = useDriverStore((s) => s.sendTeacherAction);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [activeTab, setActiveTab] = useState<TeacherTimetableMainTab>("my");
  const [savingLog, setSavingLog] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    if (params.tab === "class" || params.tab === "weekly") {
      setActiveTab("class");
    } else if (params.tab === "exam") {
      setActiveTab("exam");
    } else if (params.tab === "my" || params.tab === "daily") {
      setActiveTab("my");
    }
  }, [params.tab]);

  useEffect(() => {
    if (!toastMsg) return;
    const id = setTimeout(() => setToastMsg(null), 2600);
    return () => clearTimeout(id);
  }, [toastMsg]);

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherPortal(),
    staleTime: 30_000,
  });

  const portal = portalQuery.data;
  const mySlots = useMemo(
    () => portal?.timetableSlots ?? portal?.timetable ?? [],
    [portal?.timetable, portal?.timetableSlots],
  );
  const classSlots = useMemo(
    () => portal?.classTimetableSlots ?? mySlots,
    [mySlots, portal?.classTimetableSlots],
  );
  const examPapers = useMemo(() => portal?.assignedExamPapers ?? [], [portal?.assignedExamPapers]);
  const rosterStudents = useMemo(() => portal?.rosterStudents ?? [], [portal?.rosterStudents]);
  const dailyClassLogs = useMemo(() => portal?.dailyClassLogs ?? [], [portal?.dailyClassLogs]);

  const handleSaveDailyLog = async (payload: {
    sessionDate: string;
    periodNumber: number;
    className: string;
    sectionName: string;
    subjectName: string;
    topicTaught: string;
    summary: string | null;
  }) => {
    setSavingLog(true);
    try {
      const res = await sendTeacherAction(
        {
          action: "LOG_DAILY_CLASS",
          ...payload,
        },
        true,
      );
      setToastMsg(res.queued ? t("campus.queuedAttendance") : t("teacher.dailyLogSavedMsg"));
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setSavingLog(false);
    }
  };

  if (staffMode !== "TEACHER") return null;

  const hero = (
    <TeacherPageHeroHeader
      title={t("teacherTimetable.title", { defaultValue: "Timetable" })}
      subtitle={portal?.schoolInfo?.name || t("teacher.timetableTitle")}
      icon={<CalendarClock size={22} color="#FFFFFF" />}
      onBack={() => router.replace("/(driver)/teacher-home" as Href)}
      rightAction={<TimetableHeroIllustration />}
    />
  );

  return (
    <ScreenScaffold
      hero={hero}
      overlapOffset={-16}
      refreshing={portalQuery.isRefetching}
      onRefresh={() => void portalQuery.refetch()}
    >
      <OfflineBanner />
      {portalQuery.isError ? (
        <ErrorBanner
          message={portalQuery.error instanceof Error ? portalQuery.error.message : t("common.retry")}
          onRetry={() => void portalQuery.refetch()}
        />
      ) : null}

      {toastMsg ? (
        <View style={[styles.toastBanner, { backgroundColor: tokens.successTintBg }]}>
          <CheckCircle2 size={15} color={tokens.successTintText} />
          <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.successTintText, flex: 1 }}>
            {toastMsg}
          </Text>
        </View>
      ) : null}

      <TeacherTimetableView
        mode={mode}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          configureSmoothLayout();
          setActiveTab(tab);
        }}
        tabLabels={{
          my: t("teacherTimetable.myTab", { defaultValue: "My Timetable" }),
          class: t("teacherTimetable.classTab", { defaultValue: "Class Timetable" }),
          exam: t("teacherTimetable.examTab", { defaultValue: "Exam Timetable" }),
        }}
        teacherName={portal?.teacher?.fullName ?? user?.name ?? "Teacher"}
        mySlots={mySlots}
        classSlots={classSlots}
        examPapers={examPapers}
        rosterStudents={rosterStudents}
        dailyClassLogs={dailyClassLogs}
        onOpenAttendance={() => router.push("/(driver)/teacher-attendance" as Href)}
        onOpenHomework={() => router.push("/(driver)/teacher-homework" as Href)}
        onOpenExams={() => router.push("/(driver)/teacher-exams" as Href)}
        onSaveDailyLog={handleSaveDailyLog}
        savingLog={savingLog}
      />
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  toastBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
});
