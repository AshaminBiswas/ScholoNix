import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { BookOpen, CheckCircle2 } from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  resolveActiveStaffAppMode,
  type TeacherSyllabusTopicStatus,
} from "@scholonix/mobile-shared";
import {
  TeacherSyllabusView,
  type TeacherSyllabusSaveUnitPayload,
} from "@scholonix/mobile-ui";
import {
  ErrorBanner,
  OfflineBanner,
  ScreenScaffold,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherSyllabusScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const router = useRouter();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const sendTeacherAction = useDriverStore((s) => s.sendTeacherAction);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [saving, setSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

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
  const units = useMemo(() => portal?.syllabusUnits ?? [], [portal?.syllabusUnits]);

  const classSectionOptions = useMemo(() => {
    const map = new Map<string, { className: string; sectionName: string }>();
    for (const ca of portal?.classAssignments ?? []) {
      const sec = ca.sectionName || "A";
      const key = `${ca.className}::${sec}`;
      if (!map.has(key)) map.set(key, { className: ca.className, sectionName: sec });
    }
    for (const stu of portal?.rosterStudents ?? []) {
      const key = `${stu.className}::${stu.sectionName}`;
      if (!map.has(key)) map.set(key, { className: stu.className, sectionName: stu.sectionName });
    }
    return Array.from(map.values());
  }, [portal?.classAssignments, portal?.rosterStudents]);

  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    for (const ca of portal?.classAssignments ?? []) if (ca.subjectName) set.add(ca.subjectName);
    for (const s of portal?.teacher?.subjects ?? []) if (s) set.add(s);
    return Array.from(set).sort();
  }, [portal?.classAssignments, portal?.teacher?.subjects]);

  const academicYearDefault =
    portal?.classAssignments?.[0]?.academicYear ??
    portal?.rosterStudents?.[0]?.academicYear ??
    "2026-2027";

  const handleSaveUnit = async (payload: TeacherSyllabusSaveUnitPayload) => {
    setSaving(true);
    try {
      await sendTeacherAction(
        {
          action: "SAVE_SYLLABUS_UNIT",
          ...payload,
        },
        false,
      );
      setToastMsg(t("teacherSyllabus.saved", { defaultValue: "Syllabus unit saved." }));
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateTopicStatus = async (
    unitId: string,
    topicId: string,
    status: TeacherSyllabusTopicStatus,
  ) => {
    setSaving(true);
    try {
      await sendTeacherAction(
        {
          action: "UPDATE_SYLLABUS_TOPIC_STATUS",
          unitId,
          topicId,
          status,
        },
        false,
      );
      setToastMsg("Topic progress updated.");
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateUnitDates = async (
    updates: Array<{ unitId: string; targetDate: string | null }>,
  ) => {
    setSaving(true);
    try {
      await sendTeacherAction(
        {
          action: "UPDATE_SYLLABUS_UNIT_DATES",
          updates,
        },
        false,
      );
      setToastMsg(
        t("teacherSyllabus.scheduleUpdated", { defaultValue: "Syllabus schedule updated." }),
      );
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUnit = async (unitId: string) => {
    setSaving(true);
    try {
      await sendTeacherAction(
        {
          action: "DELETE_SYLLABUS_UNIT",
          unitId,
        },
        false,
      );
      setToastMsg("Syllabus unit deleted.");
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setSaving(false);
    }
  };

  if (staffMode !== "TEACHER") return null;

  const hero = (
    <TeacherPageHeroHeader
      title={t("teacherSyllabus.title", { defaultValue: "Syllabus" })}
      subtitle={portal?.schoolInfo?.name}
      icon={<BookOpen size={22} color="#FFFFFF" />}
      onBack={() => router.back()}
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

      <TeacherSyllabusView
        mode={mode}
        units={units}
        classSectionOptions={classSectionOptions}
        subjectOptions={subjectOptions}
        academicYearDefault={academicYearDefault}
        teacherName={portal?.teacher?.fullName ?? user?.name ?? "Teacher"}
        tabLabels={{
          overview: t("teacherSyllabus.tabOverview", { defaultValue: "Overview" }),
          subjects: t("teacherSyllabus.tabSubjects", { defaultValue: "Subjects" }),
          progress: t("teacherSyllabus.tabProgress", { defaultValue: "Progress" }),
          planning: t("teacherSyllabus.tabPlanning", { defaultValue: "Planning" }),
        }}
        onSaveUnit={handleSaveUnit}
        onUpdateTopicStatus={handleUpdateTopicStatus}
        onUpdateUnitDates={handleUpdateUnitDates}
        onDeleteUnit={handleDeleteUnit}
        saving={saving}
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
