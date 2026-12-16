import React, { useMemo } from "react";
import { useIsFocused, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  SubjectsView,
  type SubjectCurriculumInput,
} from "@scholonix/mobile-ui";
import { useCampusPortalQuery } from "../../src/lib/use-campus-portal";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

export default function SubjectsScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const { t } = useTranslation();
  const { mode } = useAppTheme();

  const user = useCampusSessionStore((s) => s.user);
  const locale = useCampusSessionStore((s) => s.locale);
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const setSelectedChildId = useCampusSessionStore((s) => s.setSelectedChildId);

  const portalQuery = useCampusPortalQuery();
  const res = portalQuery.data;

  const isParent = res?.role === "PARENT";
  const selectedChild =
    res?.role === "PARENT"
      ? res.payload.selectedChild
      : res?.role === "STUDENT"
        ? res.payload.student
        : null;

  const childrenList = useMemo(
    () =>
      res?.role === "PARENT"
        ? res.payload.children.map((w) => ({
            studentId: w.studentId,
            studentName: w.studentName,
            grade: w.grade,
            section: w.section,
          }))
        : [],
    [res],
  );

  const guardianName = useMemo(() => {
    if (res?.role === "PARENT" && res.payload.guardian?.fullName) {
      return res.payload.guardian.fullName;
    }
    if (res?.role === "TEACHER" && res.payload.teacher?.fullName) {
      return res.payload.teacher.fullName;
    }
    if (res?.role === "STUDENT" && res.payload.student?.studentName) {
      return res.payload.student.studentName;
    }
    return user?.name || t("dashboard.campusUserFallback");
  }, [res, t, user?.name]);

  const roleLabel =
    activeRole === "STUDENT"
      ? t("common.student")
      : activeRole === "TEACHER"
        ? t("common.teacher")
        : t("dashboard.parentRole");

  const subjectsList = useMemo<SubjectCurriculumInput[]>(() => {
    if (!res) return [];

    if (res.role === "TEACHER") {
      const teacherName = res.payload.teacher?.fullName ?? null;
      const bySubject = new Map<string, SubjectCurriculumInput>();
      for (const ca of res.payload.classAssignments ?? []) {
        const cleanName = ca.subjectName.trim();
        if (!cleanName) continue;
        const key = cleanName.toLowerCase();
        const classLabel = ca.sectionName
          ? `${ca.className} • ${ca.sectionName}`
          : ca.className;
        const existing = bySubject.get(key);
        if (!existing) {
          bySubject.set(key, {
            id: ca.id,
            code: ca.subjectCode ?? null,
            name: cleanName,
            category: ca.subjectCategory ?? null,
            teacherName,
            weeklyPeriods: ca.weeklyPeriods ?? 0,
            assignedClasses: classLabel ? [classLabel] : [],
          });
        } else {
          existing.weeklyPeriods =
            (existing.weeklyPeriods ?? 0) + (ca.weeklyPeriods ?? 0);
          if (classLabel && !existing.assignedClasses?.includes(classLabel)) {
            existing.assignedClasses = [
              ...(existing.assignedClasses ?? []),
              classLabel,
            ];
          }
        }
      }
      return Array.from(bySubject.values());
    }

    if (res.role === "STUDENT") {
      return (res.payload.subjects ?? []).map((s) => ({
        id: s.id,
        code: s.code ?? null,
        name: s.name,
        category: s.category ?? null,
        teacherName: s.teacherName ?? null,
        weeklyPeriods: s.weeklyPeriods ?? 0,
      }));
    }

    // Parent role: start from class curriculum subjects and backfill teachers from guardian links
    const teacherBySubject = new Map<string, string>();
    for (const tr of res.payload.teachers ?? []) {
      const sName = (tr.subjectName ?? tr.subject ?? "").trim().toLowerCase();
      const tName = (tr.fullName ?? tr.name ?? "").trim();
      if (sName && tName && !teacherBySubject.has(sName)) {
        teacherBySubject.set(sName, tName);
      }
    }

    const baseSubjects: SubjectCurriculumInput[] = (
      res.payload.subjects ?? []
    ).map((s) => ({
      id: s.id,
      code: s.code ?? null,
      name: s.name,
      category: s.category ?? null,
      teacherName:
        s.teacherName ||
        teacherBySubject.get(s.name.trim().toLowerCase()) ||
        null,
      weeklyPeriods: s.weeklyPeriods ?? 0,
    }));

    for (const tr of res.payload.teachers ?? []) {
      const sName = (tr.subjectName ?? tr.subject ?? "").trim();
      const tName = (tr.fullName ?? tr.name ?? "").trim();
      if (!sName) continue;
      if (
        !baseSubjects.some(
          (b) => b.name.trim().toLowerCase() === sName.toLowerCase(),
        )
      ) {
        baseSubjects.push({
          id: `tr_${tr.id}`,
          name: sName,
          teacherName: tName || null,
        });
      }
    }

    return baseSubjects;
  }, [res]);

  const homeworkItems =
    res && res.role !== "TEACHER" ? res.payload.homework ?? [] : [];
  const studyResources =
    res && res.role !== "TEACHER" ? res.payload.studyResources ?? [] : [];
  const examResults =
    res && res.role !== "TEACHER" ? res.payload.examResults ?? [] : [];
  const timetableSlots = res
    ? res.role === "TEACHER"
      ? res.payload.timetable ?? []
      : res.payload.timetableSlots ?? res.payload.timetable ?? []
    : [];

  return (
    <SubjectsView
      mode={mode}
      locale={locale}
      role={
        res?.role === "TEACHER"
          ? "TEACHER"
          : res?.role === "STUDENT"
            ? "STUDENT"
            : "PARENT"
      }
      guardianName={guardianName}
      roleLabel={roleLabel}
      selectedChild={selectedChild}
      childrenList={childrenList}
      selectedChildId={selectedChildId}
      subjects={subjectsList}
      homeworkItems={homeworkItems}
      studyResources={studyResources}
      examResults={examResults}
      timetableSlots={timetableSlots}
      loading={portalQuery.isLoading && !portalQuery.data}
      refreshing={portalQuery.isRefetching}
      errorMessage={
        portalQuery.isError && !portalQuery.data
          ? portalQuery.error instanceof Error
            ? portalQuery.error.message
            : t("common.retry")
          : null
      }
      onRefresh={() => void portalQuery.refetch()}
      onSelectChild={isParent ? (id) => setSelectedChildId(id) : undefined}
      onOpenStudyMaterial={(subjectName) =>
        router.push({
          pathname: "/(tabs)/resources",
          params: { subject: subjectName },
        })
      }
      onOpenAssignments={(subjectName) =>
        router.push({
          pathname: "/(tabs)/homework",
          params: { subject: subjectName },
        })
      }
      onBack={() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace("/(tabs)");
        }
      }}
      isFocused={isFocused}
    />
  );
}
