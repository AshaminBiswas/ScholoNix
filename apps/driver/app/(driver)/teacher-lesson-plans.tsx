import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { CheckCircle2, ClipboardList } from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  resolveActiveStaffAppMode,
  type TeacherLessonPlanStatus,
} from "@scholonix/mobile-shared";
import {
  LessonPlanHeroIllustration,
  TeacherLessonPlansView,
  type TeacherLessonPlanSavePayload,
} from "@scholonix/mobile-ui";
import {
  ErrorBanner,
  OfflineBanner,
  ScreenScaffold,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherLessonPlansScreen() {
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
  const plans = useMemo(() => portal?.lessonPlans ?? [], [portal?.lessonPlans]);
  const templates = useMemo(() => portal?.lessonPlanTemplates ?? [], [portal?.lessonPlanTemplates]);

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
    for (const ca of portal?.classAssignments ?? []) {
      if (ca.subjectName) set.add(ca.subjectName);
    }
    for (const subj of portal?.teacher?.subjects ?? []) {
      if (subj) set.add(subj);
    }
    return Array.from(set).sort();
  }, [portal?.classAssignments, portal?.teacher?.subjects]);

  const academicYearDefault =
    portal?.classAssignments?.[0]?.academicYear ??
    portal?.rosterStudents?.[0]?.academicYear ??
    "2026-2027";

  const handleSavePlan = async (payload: TeacherLessonPlanSavePayload) => {
    setSaving(true);
    try {
      await sendTeacherAction(
        {
          action: "SAVE_LESSON_PLAN",
          ...payload,
        },
        false,
      );
      setToastMsg(
        payload.status === "DRAFT"
          ? t("teacherLessonPlan.savedDraft", { defaultValue: "Lesson plan saved as draft." })
          : t("teacherLessonPlan.published", { defaultValue: "Lesson plan published successfully." }),
      );
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateStatus = async (planId: string, status: TeacherLessonPlanStatus) => {
    setSaving(true);
    try {
      await sendTeacherAction(
        {
          action: "UPDATE_LESSON_PLAN_STATUS",
          planId,
          status,
        },
        false,
      );
      setToastMsg("Lesson plan status updated.");
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePlan = async (planId: string) => {
    setSaving(true);
    try {
      await sendTeacherAction(
        {
          action: "DELETE_LESSON_PLAN",
          planId,
        },
        false,
      );
      setToastMsg("Lesson plan deleted.");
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
      title={t("teacherLessonPlan.title", { defaultValue: "Lesson Plan" })}
      subtitle={portal?.schoolInfo?.name}
      icon={<ClipboardList size={22} color="#FFFFFF" />}
      onBack={() => router.back()}
      rightAction={<LessonPlanHeroIllustration />}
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

      <TeacherLessonPlansView
        mode={mode}
        plans={plans}
        templates={templates}
        classSectionOptions={classSectionOptions}
        subjectOptions={subjectOptions}
        academicYearDefault={academicYearDefault}
        tabLabels={{
          plans: t("teacherLessonPlan.tabPlans", { defaultValue: "Lesson Plans" }),
          create: t("teacherLessonPlan.tabCreate", { defaultValue: "Create Plan" }),
          templates: t("teacherLessonPlan.tabTemplates", { defaultValue: "Templates" }),
          reports: t("teacherLessonPlan.tabReports", { defaultValue: "Reports" }),
        }}
        onSavePlan={handleSavePlan}
        onUpdateStatus={handleUpdateStatus}
        onDeletePlan={handleDeletePlan}
        onOpenStudyMaterial={() => router.push("/(driver)/teacher-resources" as Href)}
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
