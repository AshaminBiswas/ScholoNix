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

const NON_SUBJECT_ROLE_LABELS = new Set([
  "class teacher",
  "subject teacher",
  "homeroom teacher",
  "class mentor",
  "mentor",
  "faculty",
  "teacher",
  "guardian",
  "all subjects",
]);

function isNonSubjectRoleLabel(raw: string | null | undefined): boolean {
  const normalized = (raw ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  return !normalized || NON_SUBJECT_ROLE_LABELS.has(normalized);
}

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
      const timetableTeachers = new Map<string, string>();
      for (const slot of res.payload.timetableSlots ?? []) {
        const sName = slot.subjectName?.trim().toLowerCase();
        const tName = slot.teacherName?.trim();
        if (sName && tName && !timetableTeachers.has(sName)) {
          timetableTeachers.set(sName, tName);
        }
      }
      return (res.payload.subjects ?? [])
        .filter((s) => !isNonSubjectRoleLabel(s.name))
        .map((s) => ({
          id: s.id,
          code: s.code ?? null,
          name: s.name,
          category: s.category ?? null,
          teacherName:
            s.teacherName ||
            timetableTeachers.get(s.name.trim().toLowerCase()) ||
            null,
          weeklyPeriods: s.weeklyPeriods ?? 0,
        }));
    }

    // Parent role: start from class curriculum subjects and enrich teachers from timetable & teacher links
    const teacherBySubject = new Map<string, string>();
    for (const slot of res.payload.timetableSlots ?? []) {
      const sName = slot.subjectName?.trim().toLowerCase();
      const tName = slot.teacherName?.trim();
      if (sName && tName && !teacherBySubject.has(sName)) {
        teacherBySubject.set(sName, tName);
      }
    }
    for (const tr of res.payload.teachers ?? []) {
      const sName = (tr.subjectName ?? tr.subject ?? "").trim();
      const tName = (tr.fullName ?? tr.name ?? "").trim();
      if (!sName || isNonSubjectRoleLabel(sName) || !tName) continue;
      const key = sName.toLowerCase();
      if (!teacherBySubject.has(key)) {
        teacherBySubject.set(key, tName);
      }
    }

    return (res.payload.subjects ?? [])
      .filter((s) => !isNonSubjectRoleLabel(s.name))
      .map((s) => ({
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
