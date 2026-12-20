import React, { useEffect, useMemo, useState } from "react";
import {
  Animated,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Award,
  BarChart3,
  BookOpenCheck,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  Filter,
  MessageSquarePlus,
  NotebookPen,
  Phone,
  Search,
  SearchX,
  Send,
  UserCheck,
  Users,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
  TYPOGRAPHY,
} from "@scholonix/mobile-shared";
import { configureSmoothLayout, useSmoothKeyTransition } from "@scholonix/mobile-ui";
import {
  AnimatedScaleTile,
  AppCard,
  ErrorBanner,
  OfflineBanner,
  PrimaryButton,
  ScreenScaffold,
  StaggeredSection,
  StatusBadge,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

type AcademicsTab = "classes" | "attendance" | "homework" | "roster" | "studentLeaves" | "myLeave";
type AttendanceMark = "PRESENT" | "ABSENT" | "LATE";
type LeaveFilter = "ALL" | "PENDING" | "APPROVED" | "REJECTED";
type TeacherLeaveCode = "CASUAL" | "SICK" | "EARNED" | "DUTY" | "UNPAID";
type StudentRemarkKind = "REMARK" | "TASK" | "ACHIEVEMENT";

const VALID_TABS: AcademicsTab[] = [
  "classes",
  "attendance",
  "homework",
  "roster",
  "studentLeaves",
  "myLeave",
];
const TEACHER_LEAVE_CODES: TeacherLeaveCode[] = ["CASUAL", "SICK", "EARNED", "DUTY", "UNPAID"];
const REMARK_KINDS: StudentRemarkKind[] = ["REMARK", "TASK", "ACHIEVEMENT"];
const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function getTomorrowIsoDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

function isIsoDate(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

export default function TeacherAcademicsScreen() {
  const { t } = useTranslation();
  const { mode, colors } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const isTeacherLead = Boolean(preferredStaffMode);
  void isTeacherLead;
  const getClient = useDriverStore((s) => s.getClient);
  const sendTeacherAction = useDriverStore((s) => s.sendTeacherAction);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [activeTab, setActiveTab] = useState<AcademicsTab>("classes");
  const [selectedSectionKey, setSelectedSectionKey] = useState<string>("");
  const [classSearchOpen, setClassSearchOpen] = useState(false);
  const [classSearchQuery, setClassSearchQuery] = useState("");
  const [classFilterOpen, setClassFilterOpen] = useState(false);
  const [appliedClassFilters, setAppliedClassFilters] = useState({
    grade: "ALL",
    section: "ALL",
    minAttendance: "ALL",
  });
  const [draftClassFilters, setDraftClassFilters] = useState(appliedClassFilters);
  const [attendanceMode, setAttendanceMode] = useState<"DAY" | "SUBJECT">("DAY");
  const [selectedSubject, setSelectedSubject] = useState<string>("");
  const [attendanceSearch, setAttendanceSearch] = useState("");
  const [marksByStudentId, setMarksByStudentId] = useState<Record<string, AttendanceMark>>({});
  const [savingAttendance, setSavingAttendance] = useState(false);

  // Homework form
  const [hwSubject, setHwSubject] = useState("");
  const [hwTitle, setHwTitle] = useState("");
  const [hwDueDate, setHwDueDate] = useState<string>(getTomorrowIsoDate);
  const [hwNotes, setHwNotes] = useState("");
  const [assigningHw, setAssigningHw] = useState(false);

  // Roster & Student Remark modal
  const [rosterSearch, setRosterSearch] = useState("");
  const [remarkTarget, setRemarkTarget] = useState<{
    studentId: string;
    studentName: string;
  } | null>(null);
  const [remarkKind, setRemarkKind] = useState<StudentRemarkKind>("REMARK");
  const [remarkTitle, setRemarkTitle] = useState("");
  const [remarkBody, setRemarkBody] = useState("");
  const [savingRemark, setSavingRemark] = useState(false);

  // Student Leaves review
  const [leaveFilter, setLeaveFilter] = useState<LeaveFilter>("ALL");
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  // Teacher Leave request form
  const [leaveType, setLeaveType] = useState<TeacherLeaveCode>("CASUAL");
  const [fromDate, setFromDate] = useState(new Date().toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState("");
  const [submittingLeave, setSubmittingLeave] = useState(false);

  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [selectedClassKey, setSelectedClassKey] = useState<string | null>(null);

  useEffect(() => {
    if (params.tab && VALID_TABS.includes(params.tab as AcademicsTab)) {
      setActiveTab(params.tab as AcademicsTab);
    } else {
      setActiveTab("classes");
    }
  }, [params.tab]);

  const {
    data: portal,
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token) && staffMode === "TEACHER",
    queryFn: () => getClient().getTeacherPortal(),
    staleTime: 30_000,
  });

  const roster = useMemo(() => portal?.rosterStudents ?? [], [portal?.rosterStudents]);
  const assignments = useMemo(() => portal?.classAssignments ?? [], [portal?.classAssignments]);

  const sectionOptions = useMemo(() => {
    const map = new Map<string, { key: string; className: string; sectionName: string }>();
    for (const a of assignments) {
      const key = `${a.className}::${a.sectionName}`;
      if (!map.has(key)) {
        map.set(key, { key, className: a.className, sectionName: a.sectionName });
      }
    }
    for (const s of roster) {
      const key = `${s.className}::${s.sectionName}`;
      if (!map.has(key)) {
        map.set(key, { key, className: s.className, sectionName: s.sectionName });
      }
    }
    return Array.from(map.values());
  }, [assignments, roster]);

  useEffect(() => {
    if (!selectedSectionKey && sectionOptions.length > 0) {
      setSelectedSectionKey(sectionOptions[0]!.key);
    }
  }, [sectionOptions, selectedSectionKey]);

  const activeSection =
    sectionOptions.find((s) => s.key === selectedSectionKey) ?? sectionOptions[0] ?? null;

  const sectionSubjects = useMemo(() => {
    const set = new Set<string>();
    if (activeSection) {
      for (const a of assignments) {
        if (
          a.className === activeSection.className &&
          a.sectionName === activeSection.sectionName &&
          a.subjectName &&
          a.subjectName.toLowerCase() !== "class teacher"
        ) {
          set.add(a.subjectName);
        }
      }
    }
    for (const sub of portal?.teacher?.subjects ?? []) {
      if (sub && sub.toLowerCase() !== "class teacher") {
        set.add(sub);
      }
    }
    return Array.from(set);
  }, [activeSection, assignments, portal?.teacher?.subjects]);

  useEffect(() => {
    if (sectionSubjects.length > 0) {
      if (!selectedSubject || !sectionSubjects.includes(selectedSubject)) {
        setSelectedSubject(sectionSubjects[0]!);
      }
      if (!hwSubject || !sectionSubjects.includes(hwSubject)) {
        setHwSubject(sectionSubjects[0]!);
      }
    }
  }, [hwSubject, sectionSubjects, selectedSubject]);

  const sectionStudents = useMemo(() => {
    if (!activeSection) return [];
    return roster.filter(
      (s) => s.className === activeSection.className && s.sectionName === activeSection.sectionName,
    );
  }, [activeSection, roster]);

  useEffect(() => {
    if (!activeSection) return;
    const session = (portal?.todayAttendanceSessions ?? []).find(
      (s) => s.className === activeSection.className && s.sectionName === activeSection.sectionName,
    );
    const next: Record<string, AttendanceMark> = {};
    for (const stu of sectionStudents) {
      const existing = session?.statusByStudentId?.[stu.studentId];
      next[stu.studentId] = existing === "ABSENT" || existing === "LATE" ? existing : "PRESENT";
    }
    setMarksByStudentId(next);
  }, [activeSection, portal?.todayAttendanceSessions, sectionStudents]);

  const attendanceCounts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    for (const stu of sectionStudents) {
      const m = marksByStudentId[stu.studentId] ?? "PRESENT";
      if (m === "ABSENT") absent += 1;
      else if (m === "LATE") late += 1;
      else present += 1;
    }
    return { present, absent, late, total: sectionStudents.length };
  }, [marksByStudentId, sectionStudents]);

  const filteredAttendanceStudents = useMemo(() => {
    const q = attendanceSearch.trim().toLowerCase();
    if (!q) return sectionStudents;
    return sectionStudents.filter(
      (stu) =>
        stu.studentName.toLowerCase().includes(q) ||
        stu.admissionNumber.toLowerCase().includes(q) ||
        (stu.rollNumber ?? "").toLowerCase().includes(q),
    );
  }, [attendanceSearch, sectionStudents]);

  const filteredRosterStudents = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    if (!q) return sectionStudents;
    return sectionStudents.filter(
      (stu) =>
        stu.studentName.toLowerCase().includes(q) ||
        stu.admissionNumber.toLowerCase().includes(q) ||
        (stu.rollNumber ?? "").toLowerCase().includes(q) ||
        (stu.guardianName ?? "").toLowerCase().includes(q),
    );
  }, [rosterSearch, sectionStudents]);

  const studentLeaves = useMemo(() => portal?.studentLeaveRequests ?? [], [portal?.studentLeaveRequests]);
  const filteredStudentLeaves = useMemo(() => {
    if (leaveFilter === "ALL") return studentLeaves;
    return studentLeaves.filter((l) => l.status === leaveFilter);
  }, [leaveFilter, studentLeaves]);

  const myLeaveRequests = portal?.leaveRequests ?? [];
  const homeworkList = portal?.homeworkAssignments ?? [];
  const tabMotion = useSmoothKeyTransition(activeTab, 6);

  // Build My Classes overview cards with real student count & attendance %
  const myClassCards = useMemo(() => {
    const sessList = portal?.todayAttendanceSessions ?? [];
    const map = new Map<
      string,
      {
        key: string;
        className: string;
        sectionName: string;
        subjects: string[];
        isClassTeacher: boolean;
      }
    >();
    for (const a of assignments) {
      const sec = a.sectionName || "A";
      const key = `${a.className}::${sec}`;
      const existing = map.get(key) ?? {
        key,
        className: a.className,
        sectionName: sec,
        subjects: [],
        isClassTeacher: false,
      };
      if (a.subjectName && a.subjectName.toLowerCase() !== "class teacher" && !existing.subjects.includes(a.subjectName)) {
        existing.subjects.push(a.subjectName);
      }
      if (a.isClassTeacher) existing.isClassTeacher = true;
      map.set(key, existing);
    }
    if (map.size === 0) {
      for (const s of roster) {
        const sec = s.sectionName || "A";
        const key = `${s.className}::${sec}`;
        if (!map.has(key)) {
          map.set(key, {
            key,
            className: s.className,
            sectionName: sec,
            subjects: (portal?.teacher?.subjects ?? []).filter(
              (sub) => sub && sub.toLowerCase() !== "class teacher",
            ),
            isClassTeacher: true,
          });
        }
      }
    }
    if (map.size === 0) {
      for (const rawCls of portal?.teacher?.assignedClasses ?? []) {
        const parts = rawCls.split(/[-–·]/).map((p) => p.trim()).filter(Boolean);
        const className = parts[0] ?? rawCls;
        const sec = parts[1] ?? "A";
        const key = `${className}::${sec}`;
        if (!map.has(key)) {
          map.set(key, {
            key,
            className,
            sectionName: sec,
            subjects: (portal?.teacher?.subjects ?? []).filter(
              (sub) => sub && sub.toLowerCase() !== "class teacher",
            ),
            isClassTeacher: true,
          });
        }
      }
    }
    return Array.from(map.values()).map((c) => {
      const stus = roster.filter(
        (s) => s.className === c.className && s.sectionName === c.sectionName,
      );
      const sess = sessList.find(
        (s) => s.className === c.className && s.sectionName === c.sectionName,
      );
      const total = sess?.totalStudents ?? stus.length;
      const present = sess?.presentCount ?? total;
      const pct = total > 0 ? Math.round((present / total) * 100) : 100;
      return {
        ...c,
        studentCount: stus.length,
        attendancePct: pct,
        subjectLine:
          (c.subjects[0] ?? "General") + (c.isClassTeacher ? " (Main)" : ""),
      };
    });
  }, [
    assignments,
    portal?.teacher?.assignedClasses,
    portal?.teacher?.subjects,
    portal?.todayAttendanceSessions,
    roster,
  ]);

  const classGradeOpts = useMemo(
    () => Array.from(new Set(myClassCards.map((c) => c.className))),
    [myClassCards],
  );
  const classSecOpts = useMemo(
    () => Array.from(new Set(myClassCards.map((c) => c.sectionName))),
    [myClassCards],
  );

  const filteredClassCards = useMemo(() => {
    const q = classSearchQuery.trim().toLowerCase();
    return myClassCards.filter((c) => {
      if (appliedClassFilters.grade !== "ALL" && c.className !== appliedClassFilters.grade) {
        return false;
      }
      if (appliedClassFilters.section !== "ALL" && c.sectionName !== appliedClassFilters.section) {
        return false;
      }
      if (
        appliedClassFilters.minAttendance !== "ALL" &&
        c.attendancePct < Number(appliedClassFilters.minAttendance)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        `${c.className} ${c.sectionName}`.toLowerCase().includes(q) ||
        c.subjectLine.toLowerCase().includes(q)
      );
    });
  }, [appliedClassFilters, classSearchQuery, myClassCards]);

  const hasClassFilters =
    appliedClassFilters.grade !== "ALL" ||
    appliedClassFilters.section !== "ALL" ||
    appliedClassFilters.minAttendance !== "ALL";

  const handleMarkAllPresent = () => {
    const next: Record<string, AttendanceMark> = {};
    for (const stu of sectionStudents) {
      next[stu.studentId] = "PRESENT";
    }
    setMarksByStudentId(next);
  };

  const handleSaveAttendance = async () => {
    if (!activeSection || sectionStudents.length === 0) return;
    setSavingAttendance(true);
    setBanner(null);
    try {
      const res = await sendTeacherAction(
        {
          action: "MARK_CLASS_ATTENDANCE",
          attendanceDate: portal?.attendanceDate || new Date().toISOString().slice(0, 10),
          className: activeSection.className,
          sectionName: activeSection.sectionName,
          subjectName: attendanceMode === "SUBJECT" && selectedSubject ? selectedSubject : undefined,
          entries: sectionStudents.map((stu) => ({
            studentId: stu.studentId,
            status: marksByStudentId[stu.studentId] ?? "PRESENT",
          })),
        },
        true,
      );
      setBanner({
        ok: true,
        text: res.queued ? t("teacher.attendanceQueued") : t("teacher.attendanceSaved"),
      });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setSavingAttendance(false);
    }
  };

  const handleAssignHomework = async () => {
    if (!activeSection || !hwSubject.trim() || hwTitle.trim().length < 2) return;
    if (!isIsoDate(hwDueDate)) {
      setBanner({ ok: false, text: t("teacher.dueDateLabel") });
      return;
    }
    setAssigningHw(true);
    setBanner(null);
    try {
      const res = await sendTeacherAction(
        {
          action: "ASSIGN_CLASS_HOMEWORK",
          className: activeSection.className,
          sectionName: activeSection.sectionName,
          subject: hwSubject.trim(),
          title: hwTitle.trim(),
          dueDate: hwDueDate.trim(),
          remarks: hwNotes.trim() || null,
        },
        false,
      );
      const created = Number((res.response as { createdCount?: number } | undefined)?.createdCount ?? sectionStudents.length);
      setHwTitle("");
      setHwNotes("");
      setBanner({
        ok: true,
        text: t("teacher.homeworkAssignedMsg", { count: created }),
      });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setAssigningHw(false);
    }
  };

  const handleSaveRemark = async () => {
    if (!remarkTarget || remarkBody.trim().length < 3) return;
    setSavingRemark(true);
    setBanner(null);
    try {
      await sendTeacherAction(
        {
          action: "ADD_STUDENT_REMARK",
          studentId: remarkTarget.studentId,
          kind: remarkKind,
          title: remarkTitle.trim() || null,
          body: remarkBody.trim(),
        },
        false,
      );
      setRemarkTarget(null);
      setRemarkTitle("");
      setRemarkBody("");
      setBanner({ ok: true, text: t("teacher.remarkSavedMsg") });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setSavingRemark(false);
    }
  };

  const handleReviewStudentLeave = async (
    requestId: string,
    decision: "APPROVED" | "REJECTED",
  ) => {
    setReviewingId(requestId);
    setBanner(null);
    try {
      await sendTeacherAction(
        {
          action: "REVIEW_STUDENT_LEAVE_REQUEST",
          requestId,
          status: decision,
          reviewerNote: reviewNotes[requestId]?.trim() || null,
        },
        false,
      );
      setBanner({
        ok: true,
        text: decision === "APPROVED" ? t("teacher.leaveApprovedMsg") : t("teacher.leaveRejectedMsg"),
      });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setReviewingId(null);
    }
  };

  const handleSubmitTeacherLeave = async () => {
    if (!portal?.teacher?.id || leaveReason.trim().length < 5) return;
    if (!isIsoDate(fromDate) || !isIsoDate(toDate)) {
      setBanner({ ok: false, text: "YYYY-MM-DD" });
      return;
    }
    setSubmittingLeave(true);
    setBanner(null);
    try {
      await sendTeacherAction(
        {
          action: "SUBMIT_LEAVE_REQUEST",
          teacherId: portal.teacher.id,
          leaveType,
          fromDate: fromDate.trim(),
          toDate: toDate.trim(),
          reason: leaveReason.trim(),
        },
        false,
      );
      setLeaveReason("");
      setBanner({ ok: true, text: t("teacher.teacherLeaveSubmitted") });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setSubmittingLeave(false);
    }
  };

  const isClassesView = activeTab === "classes";

  const hero = (
    <TeacherPageHeroHeader
      title={
        isClassesView
          ? t("tabs.teacherAcademics")
          : activeTab === "attendance"
            ? t("teacher.markAttendance")
            : activeTab === "homework"
              ? t("teacher.homeworkTab")
              : activeTab === "roster"
                ? t("teacher.rosterTab")
                : activeTab === "studentLeaves"
                  ? t("teacher.studentLeavesTitle")
                  : t("teacher.myLeaveTitle")
      }
      subtitle={
        !isClassesView && activeSection
          ? `${activeSection.className} · ${activeSection.sectionName}`
          : undefined
      }
      icon={<Users size={22} color="#FFFFFF" />}
      onBack={
        !isClassesView
          ? () => router.replace("/(driver)/teacher-academics" as Href)
          : undefined
      }
    />
  );

  if (staffMode !== "TEACHER") {
    return null;
  }

  const selectedClassCard = myClassCards.find((c) => c.key === selectedClassKey) ?? null;

  return (
    <ScreenScaffold
      hero={hero}
      overlapOffset={0}
      refreshing={isRefetching && !isLoading}
      onRefresh={() => void refetch()}
    >
      <OfflineBanner />

      {error ? (
        <ErrorBanner
          message={error instanceof Error ? error.message : t("common.retry")}
          onRetry={() => void refetch()}
        />
      ) : null}

      {banner ? (
        <AppCard
          style={{
            borderColor: banner.ok ? colors.successText : colors.dangerText,
            backgroundColor: banner.ok ? colors.successBg : colors.dangerBg,
          }}
        >
          <Text
            style={{
              fontSize: TYPOGRAPHY.captionSize,
              fontWeight: "700",
              color: banner.ok ? colors.successText : colors.dangerText,
            }}
          >
            {banner.text}
          </Text>
        </AppCard>
      ) : null}

      <Animated.View style={[{ gap: SPACING.md }, tabMotion]}>

      {/* TAB 0: MY CLASSES OVERVIEW (Standalone Classes Screen) */}
      {isClassesView ? (
        <View style={{ gap: 14 }}>
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 18, fontWeight: "800", color: tokens.textPrimary }}>
              {t("teacher.myClassesTitle")}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <AnimatedScaleTile
                onPress={() => {
                  configureSmoothLayout();
                  setClassSearchOpen((p) => !p);
                }}
                accessibilityLabel={t("teacher.searchClassesPlaceholder")}
                style={[
                  styles.iconCircleBtn,
                  { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                ]}
              >
                <Search size={18} color={tokens.textPrimary} />
              </AnimatedScaleTile>
              <AnimatedScaleTile
                onPress={() => {
                  setDraftClassFilters(appliedClassFilters);
                  setClassFilterOpen(true);
                }}
                accessibilityLabel={t("teacher.filterClasses")}
                style={[
                  styles.iconCircleBtn,
                  { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                ]}
              >
                <Filter size={18} color={tokens.textPrimary} />
                {hasClassFilters ? (
                  <View style={[styles.filterPinkDot, { backgroundColor: tokens.primary }]} />
                ) : null}
              </AnimatedScaleTile>
            </View>
          </View>

          {classSearchOpen ? (
            <View
              style={[
                styles.searchWrap,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Search size={16} color={tokens.textMuted} />
              <TextInput
                value={classSearchQuery}
                onChangeText={setClassSearchQuery}
                placeholder={t("teacher.searchClassesPlaceholder")}
                placeholderTextColor={tokens.textMuted}
                style={[styles.searchInput, webNoOutline, { color: tokens.textPrimary }]}
              />
              {classSearchQuery.length > 0 ? (
                <Pressable onPress={() => setClassSearchQuery("")} style={webNoOutline}>
                  <X size={16} color={tokens.textMuted} />
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {hasClassFilters ? (
            <View style={styles.chipRow}>
              {appliedClassFilters.grade !== "ALL" ? (
                <View style={[styles.activeFilterChip, { backgroundColor: tokens.lavenderBg }]}>
                  <Text style={[styles.activeFilterText, { color: tokens.primary }]}>
                    {appliedClassFilters.grade}
                  </Text>
                </View>
              ) : null}
              {appliedClassFilters.section !== "ALL" ? (
                <View style={[styles.activeFilterChip, { backgroundColor: tokens.lavenderBg }]}>
                  <Text style={[styles.activeFilterText, { color: tokens.primary }]}>
                    Section {appliedClassFilters.section}
                  </Text>
                </View>
              ) : null}
              {appliedClassFilters.minAttendance !== "ALL" ? (
                <View style={[styles.activeFilterChip, { backgroundColor: tokens.lavenderBg }]}>
                  <Text style={[styles.activeFilterText, { color: tokens.primary }]}>
                    {appliedClassFilters.minAttendance}%+ Attendance
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {filteredClassCards.length === 0 ? (
            <View
              style={[
                styles.emptyClassCard,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={[styles.emptyIconCircle, { backgroundColor: tokens.lavenderBg }]}>
                <SearchX size={24} color={tokens.primary} />
              </View>
              <Text style={{ fontSize: 15, fontWeight: "700", color: tokens.textPrimary }}>
                No matching classes
              </Text>
              <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
                Try adjusting your search or filter criteria.
              </Text>
              <Pressable
                onPress={() => {
                  const empty = { grade: "ALL", section: "ALL", minAttendance: "ALL" };
                  setAppliedClassFilters(empty);
                  setDraftClassFilters(empty);
                  setClassSearchQuery("");
                }}
                style={[styles.resetPillBtn, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
              >
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                  {t("teacher.resetFilters")}
                </Text>
              </Pressable>
            </View>
          ) : (
            filteredClassCards.map((cls, idx) => {
              const pal = [
                { bar: tokens.primary, bg: tokens.lavenderBg, fg: tokens.primary },
                { bar: tokens.electricBlue, bg: tokens.blueTintBg, fg: tokens.electricBlue },
                { bar: tokens.warning, bg: tokens.warningTintBg, fg: tokens.warning },
                { bar: tokens.pink, bg: tokens.pinkTintBg, fg: tokens.pink },
              ][idx % 4]!;
              const classHeading = /^class\b/i.test(cls.className)
                ? `${cls.className} – ${cls.sectionName}`
                : `Class ${cls.className} – ${cls.sectionName}`;
              return (
                <StaggeredSection key={cls.key} index={idx}>
                  <AnimatedScaleTile
                    onPress={() => {
                      setSelectedSectionKey(cls.key);
                      setSelectedClassKey(cls.key);
                    }}
                    style={[
                      styles.myClassCard,
                      { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <View style={[styles.classAccentBar, { backgroundColor: pal.bar }]} />
                      <View style={[styles.classIconBox, { backgroundColor: pal.bg }]}>
                        <Users size={21} color={pal.fg} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 15, fontWeight: "700", color: tokens.textPrimary }} numberOfLines={1}>
                          {classHeading}
                        </Text>
                        <Text style={{ fontSize: 12, color: tokens.textMuted }} numberOfLines={1}>
                          {cls.subjectLine}
                        </Text>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
                          <Users size={13} color={tokens.textMuted} />
                          <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
                            {cls.studentCount} Students
                          </Text>
                        </View>
                      </View>
                    </View>

                    <View
                      style={[
                        styles.classRightCol,
                        { borderLeftColor: tokens.surfaceBorder },
                      ]}
                    >
                      <View style={[styles.attMiniBox, { backgroundColor: tokens.successTintBg }]}>
                        <BarChart3 size={17} color={tokens.success} />
                        <View>
                          <Text style={{ fontSize: 12.5, fontWeight: "800", color: tokens.textPrimary }}>
                            {cls.attendancePct}%
                          </Text>
                          <Text style={{ fontSize: 10.5, fontWeight: "600", color: tokens.textMuted }}>
                            Attendance
                          </Text>
                        </View>
                      </View>
                      <ChevronRight size={18} color={tokens.textMuted} />
                    </View>
                  </AnimatedScaleTile>
                </StaggeredSection>
              );
            })
          )}
        </View>
      ) : null}

      {/* Shared Section Selector for Class-scoped tabs */}
      {!isLoading &&
      (activeTab === "attendance" || activeTab === "homework" || activeTab === "roster") &&
      sectionOptions.length > 0 ? (
        <AppCard>
          <Text style={[styles.caption, { color: colors.textMuted, fontWeight: "700" }]}>
            {t("teacher.selectSection")}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {sectionOptions.map((sec) => {
              const selected = activeSection?.key === sec.key;
              return (
                <Pressable
                  key={sec.key}
                  onPress={() => setSelectedSectionKey(sec.key)}
                  style={[
                    styles.chip,
                    {
                      borderColor: selected ? colors.brandAccent : colors.border,
                      backgroundColor: selected ? colors.brandSoftBg : colors.backgroundSecondary,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "700",
                      color: selected ? colors.brandAccent : colors.textPrimary,
                    }}
                  >
                    {sec.className} · {sec.sectionName}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </AppCard>
      ) : null}

      {/* TAB 1: ATTENDANCE */}
      {!isLoading && activeTab === "attendance" ? (
        <AppCard>
          <View style={styles.rowBetween}>
            <View style={styles.iconRow}>
              <ClipboardCheck size={18} color={colors.brandAccent} />
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                {t("teacher.markAttendance")}
              </Text>
            </View>
            <StatusBadge
              label={portal?.attendanceDate ?? new Date().toISOString().slice(0, 10)}
              tone="info"
            />
          </View>

          {/* Day-Start vs Subject-Wise Mode */}
          <View style={styles.modeSwitchRow}>
            {(
              [
                { key: "DAY", label: t("teacher.dayStartMode") },
                { key: "SUBJECT", label: t("teacher.subjectWiseMode") },
              ] as const
            ).map((opt) => {
              const selected = attendanceMode === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setAttendanceMode(opt.key)}
                  style={[
                    styles.modePill,
                    {
                      backgroundColor: selected ? colors.brandSoftBg : colors.backgroundSecondary,
                      borderColor: selected ? colors.brandAccent : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "700",
                      color: selected ? colors.brandAccent : colors.textSecondary,
                    }}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {attendanceMode === "SUBJECT" && sectionSubjects.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {sectionSubjects.map((sub) => {
                const selected = selectedSubject === sub;
                return (
                  <Pressable
                    key={sub}
                    onPress={() => setSelectedSubject(sub)}
                    style={[
                      styles.chip,
                      {
                        borderColor: selected ? colors.brandAccent : colors.border,
                        backgroundColor: selected ? colors.brandAccent : colors.backgroundSecondary,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: selected ? "#FFFFFF" : colors.textPrimary,
                      }}
                    >
                      {sub}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          {/* Summary Bar + Mark All Present */}
          <View style={[styles.summaryBar, { backgroundColor: colors.backgroundSecondary, borderColor: colors.border }]}>
            <View style={styles.summaryCounts}>
              <Text style={[styles.summaryStat, { color: colors.successText }]}>
                {t("teacher.presentShort")}: {attendanceCounts.present}
              </Text>
              <Text style={[styles.summaryStat, { color: colors.dangerText }]}>
                {t("teacher.absentShort")}: {attendanceCounts.absent}
              </Text>
              <Text style={[styles.summaryStat, { color: colors.warningText }]}>
                {t("teacher.lateShort")}: {attendanceCounts.late}
              </Text>
            </View>
            <Pressable
              onPress={handleMarkAllPresent}
              style={[styles.allPresentBtn, { backgroundColor: colors.successBg }]}
            >
              <CheckCheck size={14} color={colors.successText} />
              <Text style={{ fontSize: 11, fontWeight: "800", color: colors.successText }}>
                {t("teacher.allPresentBtn")}
              </Text>
            </Pressable>
          </View>

          {/* Search box */}
          <View
            style={[
              styles.searchWrap,
              { borderColor: colors.border, backgroundColor: colors.backgroundSecondary },
            ]}
          >
            <Search size={15} color={colors.textMuted} />
            <TextInput
              value={attendanceSearch}
              onChangeText={setAttendanceSearch}
              placeholder={t("teacher.searchStudentsPlaceholder")}
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.brandAccent}
              style={[styles.searchInput, { color: colors.textPrimary }]}
            />
          </View>

          {filteredAttendanceStudents.length === 0 ? (
            <Text style={[styles.caption, { color: colors.textMuted }]}>
              {t("teacher.noPendingLeaves")}
            </Text>
          ) : (
            filteredAttendanceStudents.map((stu) => {
              const current = marksByStudentId[stu.studentId] ?? "PRESENT";
              return (
                <View
                  key={stu.studentId}
                  style={[styles.studentRow, { borderBottomColor: colors.border }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                      {stu.studentName}
                    </Text>
                    <Text style={[styles.caption, { color: colors.textMuted }]}>
                      {stu.rollNumber ? `Roll ${stu.rollNumber} · ` : ""}
                      {stu.admissionNumber}
                    </Text>
                  </View>
                  <View style={styles.markBtns}>
                    {(
                      [
                        { code: "PRESENT", label: t("teacher.presentShort"), bg: colors.successBg, fg: colors.successText },
                        { code: "ABSENT", label: t("teacher.absentShort"), bg: colors.dangerBg, fg: colors.dangerText },
                        { code: "LATE", label: t("teacher.lateShort"), bg: colors.warningBg, fg: colors.warningText },
                      ] as const
                    ).map((opt) => {
                      const selected = current === opt.code;
                      return (
                        <Pressable
                          key={opt.code}
                          onPress={() =>
                            setMarksByStudentId((prev) => ({
                              ...prev,
                              [stu.studentId]: opt.code,
                            }))
                          }
                          accessibilityLabel={`${stu.studentName} ${opt.code}`}
                          style={[
                            styles.markPill,
                            {
                              backgroundColor: selected ? opt.bg : colors.backgroundSecondary,
                              borderColor: selected ? opt.fg : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: "800",
                              color: selected ? opt.fg : colors.textSecondary,
                            }}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })
          )}

          <PrimaryButton
            label={t("teacher.saveAttendance")}
            onPress={() => void handleSaveAttendance()}
            loading={savingAttendance}
            disabled={sectionStudents.length === 0}
          />
        </AppCard>
      ) : null}

      {/* TAB 2: HOMEWORK */}
      {!isLoading && activeTab === "homework" ? (
        <>
          <AppCard>
            <View style={styles.iconRow}>
              <BookOpenCheck size={18} color={colors.brandAccent} />
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                {t("teacher.assignHomeworkTitle")}
              </Text>
            </View>

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              {t("teacher.subjectLabel")}
            </Text>
            {sectionSubjects.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {sectionSubjects.map((sub) => {
                  const selected = hwSubject === sub;
                  return (
                    <Pressable
                      key={sub}
                      onPress={() => setHwSubject(sub)}
                      style={[
                        styles.chip,
                        {
                          borderColor: selected ? colors.brandAccent : colors.border,
                          backgroundColor: selected ? colors.brandAccent : colors.backgroundSecondary,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "700",
                          color: selected ? "#FFFFFF" : colors.textPrimary,
                        }}
                      >
                        {sub}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            <TextInput
              value={hwSubject}
              onChangeText={setHwSubject}
              placeholder={t("teacher.subjectLabel")}
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.brandAccent}
              style={[
                styles.input,
                { borderColor: colors.border, backgroundColor: colors.backgroundSecondary, color: colors.textPrimary },
              ]}
            />

            <TextInput
              value={hwTitle}
              onChangeText={setHwTitle}
              placeholder={t("teacher.homeworkTitlePlaceholder")}
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.brandAccent}
              style={[
                styles.input,
                { borderColor: colors.border, backgroundColor: colors.backgroundSecondary, color: colors.textPrimary },
              ]}
            />

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              {t("teacher.dueDateLabel")}
            </Text>
            <TextInput
              value={hwDueDate}
              onChangeText={setHwDueDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.brandAccent}
              style={[
                styles.input,
                { borderColor: colors.border, backgroundColor: colors.backgroundSecondary, color: colors.textPrimary },
              ]}
            />

            <TextInput
              value={hwNotes}
              onChangeText={setHwNotes}
              placeholder={t("teacher.homeworkNotesPlaceholder")}
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.brandAccent}
              multiline
              style={[
                styles.textArea,
                { borderColor: colors.border, backgroundColor: colors.backgroundSecondary, color: colors.textPrimary },
              ]}
            />

            <PrimaryButton
              label={t("teacher.assignHomeworkTitle")}
              onPress={() => void handleAssignHomework()}
              loading={assigningHw}
              disabled={!activeSection || !hwSubject.trim() || hwTitle.trim().length < 2}
              icon={<Send size={15} color="#FFFFFF" />}
            />
          </AppCard>

          <AppCard>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {t("teacher.homeworkTab")} ({homeworkList.length})
            </Text>
            {homeworkList.length === 0 ? (
              <Text style={[styles.caption, { color: colors.textMuted }]}>
                {t("teacher.noHomeworkYet")}
              </Text>
            ) : (
              homeworkList.map((hw) => (
                <View
                  key={hw.id}
                  style={[
                    styles.leaveCard,
                    { borderColor: colors.border, backgroundColor: colors.backgroundSecondary },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <Text style={[styles.itemTitle, { color: colors.textPrimary, flex: 1 }]}>
                      {hw.title}
                    </Text>
                    <StatusBadge label={hw.subject} tone="brand" />
                  </View>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.caption, { color: colors.textSecondary }]}>
                      {hw.className} · {hw.sectionName} · Due {hw.dueDate}
                    </Text>
                    <StatusBadge
                      label={t("teacher.submissionsLabel", {
                        submitted: hw.submittedCount,
                        total: hw.totalStudents,
                      })}
                      tone={hw.submittedCount >= hw.totalStudents && hw.totalStudents > 0 ? "success" : "info"}
                    />
                  </View>
                  {hw.remarks ? (
                    <Text style={[styles.caption, { color: colors.textMuted }]}>{hw.remarks}</Text>
                  ) : null}
                </View>
              ))
            )}
          </AppCard>
        </>
      ) : null}

      {/* TAB 3: STUDENT ROSTER & GUARDIAN DIRECTORY */}
      {!isLoading && activeTab === "roster" ? (
        <AppCard>
          <View style={styles.rowBetween}>
            <View style={styles.iconRow}>
              <Users size={18} color={colors.brandAccent} />
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                {t("teacher.rosterTab")} ({filteredRosterStudents.length})
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.searchWrap,
              { borderColor: colors.border, backgroundColor: colors.backgroundSecondary },
            ]}
          >
            <Search size={15} color={colors.textMuted} />
            <TextInput
              value={rosterSearch}
              onChangeText={setRosterSearch}
              placeholder={t("teacher.searchStudentsPlaceholder")}
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.brandAccent}
              style={[styles.searchInput, { color: colors.textPrimary }]}
            />
          </View>

          {filteredRosterStudents.length === 0 ? (
            <Text style={[styles.caption, { color: colors.textMuted }]}>
              {t("teacher.noPendingLeaves")}
            </Text>
          ) : (
            filteredRosterStudents.map((stu) => (
              <View
                key={stu.studentId}
                style={[
                  styles.leaveCard,
                  { borderColor: colors.border, backgroundColor: colors.backgroundSecondary },
                ]}
              >
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                      {stu.studentName}
                    </Text>
                    <Text style={[styles.caption, { color: colors.textMuted }]}>
                      {stu.className}-{stu.sectionName} ·{" "}
                      {stu.rollNumber ? `Roll ${stu.rollNumber} · ` : ""}
                      {stu.admissionNumber}
                    </Text>
                  </View>
                  {stu.isClassTeacher ? <StatusBadge label="Class Teacher" tone="brand" /> : null}
                </View>

                {stu.guardianName || stu.guardianPhone ? (
                  <Text style={[styles.caption, { color: colors.textSecondary }]}>
                    {stu.guardianName ?? "Guardian"}
                    {stu.guardianPhone ? ` · ${stu.guardianPhone}` : ""}
                  </Text>
                ) : null}

                <View style={styles.actionRow}>
                  {stu.guardianPhone ? (
                    <Pressable
                      onPress={() => void Linking.openURL(`tel:${stu.guardianPhone}`)}
                      style={[styles.decisionBtn, { backgroundColor: colors.successBg }]}
                    >
                      <Phone size={13} color={colors.successText} />
                      <Text style={{ fontSize: 12, fontWeight: "700", color: colors.successText }}>
                        {t("teacher.callParentBtn")}
                      </Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    onPress={() => {
                      setRemarkTarget({ studentId: stu.studentId, studentName: stu.studentName });
                      setRemarkKind("REMARK");
                      setRemarkTitle("");
                      setRemarkBody("");
                    }}
                    style={[styles.decisionBtn, { backgroundColor: colors.brandSoftBg }]}
                  >
                    <MessageSquarePlus size={13} color={colors.brandAccent} />
                    <Text style={{ fontSize: 12, fontWeight: "700", color: colors.brandAccent }}>
                      {t("teacher.addRemarkBtn")}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ))
          )}
        </AppCard>
      ) : null}

      {/* TAB 4: STUDENT LEAVES */}
      {!isLoading && activeTab === "studentLeaves" ? (
        <AppCard>
          <View style={styles.rowBetween}>
            <View style={styles.iconRow}>
              <UserCheck size={18} color={colors.brandAccent} />
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                {t("teacher.studentLeavesTitle")}
              </Text>
            </View>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {(
              [
                { key: "ALL", label: t("teacher.filterAll") },
                { key: "PENDING", label: t("teacher.filterPending") },
                { key: "APPROVED", label: t("teacher.filterApproved") },
                { key: "REJECTED", label: t("teacher.filterRejected") },
              ] as const
            ).map((f) => {
              const selected = leaveFilter === f.key;
              return (
                <Pressable
                  key={f.key}
                  onPress={() => setLeaveFilter(f.key)}
                  style={[
                    styles.chip,
                    {
                      borderColor: selected ? colors.brandAccent : colors.border,
                      backgroundColor: selected ? colors.brandAccent : colors.backgroundSecondary,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "700",
                      color: selected ? "#FFFFFF" : colors.textPrimary,
                    }}
                  >
                    {f.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {filteredStudentLeaves.length === 0 ? (
            <Text style={[styles.caption, { color: colors.textMuted }]}>
              {t("teacher.noPendingLeaves")}
            </Text>
          ) : (
            filteredStudentLeaves.map((req) => (
              <View
                key={req.id}
                style={[
                  styles.leaveCard,
                  { borderColor: colors.border, backgroundColor: colors.backgroundSecondary },
                ]}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.itemTitle, { color: colors.textPrimary, flex: 1 }]}>
                    {req.studentName} ({req.className}-{req.sectionName})
                  </Text>
                  <StatusBadge
                    label={req.status}
                    tone={
                      req.status === "APPROVED"
                        ? "success"
                        : req.status === "REJECTED"
                          ? "danger"
                          : "warning"
                    }
                  />
                </View>
                <Text style={[styles.caption, { color: colors.textSecondary }]}>
                  {req.leaveType} ·{" "}
                  {t("teacher.leaveDatesHint", {
                    from: req.startDate ?? "",
                    to: req.endDate ?? "",
                  })}
                </Text>
                <Text style={[styles.caption, { color: colors.textPrimary }]}>{req.reason}</Text>

                {req.reviewerNote ? (
                  <Text style={[styles.caption, { color: colors.textMuted }]}>
                    Note: {req.reviewerNote}
                  </Text>
                ) : null}

                {req.status === "PENDING" ? (
                  <>
                    <TextInput
                      value={reviewNotes[req.id] ?? ""}
                      onChangeText={(txt) =>
                        setReviewNotes((prev) => ({ ...prev, [req.id]: txt }))
                      }
                      placeholder={t("teacher.reviewerNotePlaceholder")}
                      placeholderTextColor={colors.textMuted}
                      selectionColor={colors.brandAccent}
                      style={[
                        styles.input,
                        {
                          borderColor: colors.border,
                          backgroundColor: colors.surface,
                          color: colors.textPrimary,
                          marginTop: 4,
                        },
                      ]}
                    />
                    <View style={styles.actionRow}>
                      <Pressable
                        disabled={reviewingId === req.id}
                        onPress={() => void handleReviewStudentLeave(req.id, "APPROVED")}
                        style={[styles.decisionBtn, { backgroundColor: colors.successBg }]}
                      >
                        <Check size={14} color={colors.successText} />
                        <Text style={{ fontSize: 12, fontWeight: "700", color: colors.successText }}>
                          {t("teacher.approveLeave")}
                        </Text>
                      </Pressable>
                      <Pressable
                        disabled={reviewingId === req.id}
                        onPress={() => void handleReviewStudentLeave(req.id, "REJECTED")}
                        style={[styles.decisionBtn, { backgroundColor: colors.dangerBg }]}
                      >
                        <X size={14} color={colors.dangerText} />
                        <Text style={{ fontSize: 12, fontWeight: "700", color: colors.dangerText }}>
                          {t("teacher.rejectLeave")}
                        </Text>
                      </Pressable>
                    </View>
                  </>
                ) : null}
              </View>
            ))
          )}
        </AppCard>
      ) : null}

      {/* TAB 5: MY LEAVE (TO HEADMASTER) */}
      {!isLoading && activeTab === "myLeave" ? (
        <>
          <AppCard>
            <View style={styles.iconRow}>
              <FileCheck2 size={18} color={colors.brandAccent} />
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                {t("teacher.myLeaveTitle")}
              </Text>
            </View>
            <Text style={[styles.caption, { color: colors.textMuted }]}>
              {t("teacher.headmasterApprovalHint")}
            </Text>

            <View style={styles.chipRow}>
              {TEACHER_LEAVE_CODES.map((code) => {
                const selected = leaveType === code;
                return (
                  <Pressable
                    key={code}
                    onPress={() => setLeaveType(code)}
                    style={[
                      styles.chip,
                      {
                        borderColor: selected ? colors.brandAccent : colors.border,
                        backgroundColor: selected ? colors.brandAccent : colors.backgroundSecondary,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: selected ? "#FFFFFF" : colors.textPrimary,
                      }}
                    >
                      {t(`teacher.leaveTypes.${code}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.dateRow}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.caption, { color: colors.textMuted }]}>From</Text>
                <TextInput
                  value={fromDate}
                  onChangeText={setFromDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.textMuted}
                  selectionColor={colors.brandAccent}
                  style={[
                    styles.input,
                    { borderColor: colors.border, backgroundColor: colors.backgroundSecondary, color: colors.textPrimary },
                  ]}
                />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.caption, { color: colors.textMuted }]}>To</Text>
                <TextInput
                  value={toDate}
                  onChangeText={setToDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.textMuted}
                  selectionColor={colors.brandAccent}
                  style={[
                    styles.input,
                    { borderColor: colors.border, backgroundColor: colors.backgroundSecondary, color: colors.textPrimary },
                  ]}
                />
              </View>
            </View>

            <TextInput
              value={leaveReason}
              onChangeText={setLeaveReason}
              placeholder={t("academics.reasonPlaceholder")}
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.brandAccent}
              multiline
              style={[
                styles.textArea,
                { borderColor: colors.border, backgroundColor: colors.backgroundSecondary, color: colors.textPrimary },
              ]}
            />

            <PrimaryButton
              label={t("teacher.submitTeacherLeave")}
              onPress={() => void handleSubmitTeacherLeave()}
              loading={submittingLeave}
              disabled={!portal?.teacher?.id || leaveReason.trim().length < 5}
              icon={<CalendarDays size={15} color="#FFFFFF" />}
            />
          </AppCard>

          <AppCard>
            {myLeaveRequests.length === 0 ? (
              <Text style={[styles.caption, { color: colors.textMuted }]}>
                {t("teacher.noPendingLeaves")}
              </Text>
            ) : (
              myLeaveRequests.map((req) => (
                <View
                  key={req.id}
                  style={[
                    styles.leaveCard,
                    { borderColor: colors.border, backgroundColor: colors.backgroundSecondary },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                      {t(`teacher.leaveTypes.${req.leaveType}`, { defaultValue: req.leaveType })}
                      {req.daysCount ? ` · ${req.daysCount}d` : ""}
                    </Text>
                    <StatusBadge
                      label={req.status}
                      tone={
                        req.status === "APPROVED"
                          ? "success"
                          : req.status === "REJECTED"
                            ? "danger"
                            : "warning"
                      }
                    />
                  </View>
                  <Text style={[styles.caption, { color: colors.textMuted }]}>
                    {t("teacher.leaveDatesHint", {
                      from: req.fromDate ?? req.startDate ?? "",
                      to: req.toDate ?? req.endDate ?? "",
                    })}
                  </Text>
                  <Text style={[styles.caption, { color: colors.textSecondary }]}>{req.reason}</Text>
                  {req.reviewerName || req.reviewerNote ? (
                    <Text style={[styles.caption, { color: colors.brandAccent }]}>
                      {req.reviewerName ? `${req.reviewerName}: ` : ""}
                      {req.reviewerNote ?? ""}
                    </Text>
                  ) : null}
                </View>
              ))
            )}
          </AppCard>
        </>
      ) : null}

      {/* Student Remark Modal */}
      <Modal
        visible={Boolean(remarkTarget)}
        transparent
        animationType="slide"
        onRequestClose={() => setRemarkTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
                {t("teacher.addRemarkBtn")} · {remarkTarget?.studentName}
              </Text>
              <Pressable onPress={() => setRemarkTarget(null)}>
                <X size={20} color={colors.textMuted} />
              </Pressable>
            </View>

            <View style={styles.chipRow}>
              {REMARK_KINDS.map((kind) => {
                const selected = remarkKind === kind;
                return (
                  <Pressable
                    key={kind}
                    onPress={() => setRemarkKind(kind)}
                    style={[
                      styles.chip,
                      {
                        borderColor: selected ? colors.brandAccent : colors.border,
                        backgroundColor: selected ? colors.brandAccent : colors.backgroundSecondary,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: selected ? "#FFFFFF" : colors.textPrimary,
                      }}
                    >
                      {kind}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={remarkTitle}
              onChangeText={setRemarkTitle}
              placeholder="Title (optional)"
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.brandAccent}
              style={[
                styles.input,
                { borderColor: colors.border, backgroundColor: colors.backgroundSecondary, color: colors.textPrimary },
              ]}
            />

            <TextInput
              value={remarkBody}
              onChangeText={setRemarkBody}
              placeholder={t("teacher.remarkPlaceholder")}
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.brandAccent}
              multiline
              style={[
                styles.textArea,
                { borderColor: colors.border, backgroundColor: colors.backgroundSecondary, color: colors.textPrimary },
              ]}
            />

            <PrimaryButton
              label={t("teacher.saveRemarkBtn")}
              onPress={() => void handleSaveRemark()}
              loading={savingRemark}
              disabled={remarkBody.trim().length < 3}
            />
          </View>
        </View>
      </Modal>
      </Animated.View>

      {/* Class Details Quick-Action Sheet */}
      <Modal
        visible={Boolean(selectedClassCard)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedClassKey(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            {selectedClassCard ? (
              <>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                      {/^class\b/i.test(selectedClassCard.className)
                        ? `${selectedClassCard.className} – ${selectedClassCard.sectionName}`
                        : `Class ${selectedClassCard.className} – ${selectedClassCard.sectionName}`}
                    </Text>
                    <Text style={[styles.caption, { color: tokens.textMuted }]}>
                      {selectedClassCard.subjectLine} · {selectedClassCard.studentCount} Students ·{" "}
                      {selectedClassCard.attendancePct}% Attendance
                    </Text>
                  </View>
                  <Pressable onPress={() => setSelectedClassKey(null)} style={webNoOutline}>
                    <X size={20} color={tokens.textMuted} />
                  </Pressable>
                </View>

                <View style={{ gap: 9 }}>
                  <AnimatedScaleTile
                    onPress={() => {
                      setSelectedClassKey(null);
                      router.push(
                        `/(driver)/teacher-attendance?section=${encodeURIComponent(selectedClassCard.key)}` as Href,
                      );
                    }}
                    style={[styles.classActionItem, { backgroundColor: tokens.lavenderBg }]}
                  >
                    <CalendarCheck size={18} color={tokens.primary} />
                    <Text style={[styles.classActionText, { color: tokens.primary }]}>
                      {t("teacher.markAttendance")}
                    </Text>
                    <ChevronRight size={16} color={tokens.primary} />
                  </AnimatedScaleTile>

                  <AnimatedScaleTile
                    onPress={() => {
                      setSelectedClassKey(null);
                      router.push(
                        `/(driver)/teacher-homework?section=${encodeURIComponent(selectedClassCard.key)}` as Href,
                      );
                    }}
                    style={[styles.classActionItem, { backgroundColor: tokens.warningTintBg }]}
                  >
                    <NotebookPen size={18} color={tokens.warning} />
                    <Text style={[styles.classActionText, { color: tokens.warningTintText }]}>
                      {t("teacher.homeworkTab")}
                    </Text>
                    <ChevronRight size={16} color={tokens.warning} />
                  </AnimatedScaleTile>

                  <AnimatedScaleTile
                    onPress={() => {
                      setSelectedClassKey(null);
                      router.push("/(driver)/teacher-students" as Href);
                    }}
                    style={[styles.classActionItem, { backgroundColor: tokens.blueTintBg }]}
                  >
                    <Users size={18} color={tokens.electricBlue} />
                    <Text style={[styles.classActionText, { color: tokens.blueTintText }]}>
                      {t("teacher.studentsStat")}
                    </Text>
                    <ChevronRight size={16} color={tokens.electricBlue} />
                  </AnimatedScaleTile>

                  <AnimatedScaleTile
                    onPress={() => {
                      setSelectedClassKey(null);
                      router.push("/(driver)/teacher-exams" as Href);
                    }}
                    style={[styles.classActionItem, { backgroundColor: tokens.successTintBg }]}
                  >
                    <Award size={18} color={tokens.success} />
                    <Text style={[styles.classActionText, { color: tokens.successTintText }]}>
                      {t("teacher.quickExams")}
                    </Text>
                    <ChevronRight size={16} color={tokens.success} />
                  </AnimatedScaleTile>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Filter Classes Bottom Sheet */}
      <Modal
        visible={classFilterOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setClassFilterOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {t("teacher.filterClasses")}
              </Text>
              <Pressable onPress={() => setClassFilterOpen(false)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            <View style={{ gap: 10 }}>
              <Text style={[styles.caption, { color: tokens.textMuted, fontWeight: "700" }]}>
                Class / Grade
              </Text>
              <View style={styles.chipRow}>
                {["ALL", ...classGradeOpts].map((val) => {
                  const active = draftClassFilters.grade === val;
                  return (
                    <Pressable
                      key={val}
                      onPress={() => setDraftClassFilters((d) => ({ ...d, grade: val }))}
                      style={[
                        styles.chip,
                        webNoOutline,
                        {
                          backgroundColor: active ? tokens.deepPurple : tokens.surfaceCard,
                          borderColor: active ? tokens.deepPurple : tokens.surfaceBorder,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: "700", color: active ? "#FFFFFF" : tokens.textPrimary }}>
                        {val === "ALL" ? "All" : val}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.caption, { color: tokens.textMuted, fontWeight: "700" }]}>
                Section
              </Text>
              <View style={styles.chipRow}>
                {["ALL", ...classSecOpts].map((val) => {
                  const active = draftClassFilters.section === val;
                  return (
                    <Pressable
                      key={val}
                      onPress={() => setDraftClassFilters((d) => ({ ...d, section: val }))}
                      style={[
                        styles.chip,
                        webNoOutline,
                        {
                          backgroundColor: active ? tokens.deepPurple : tokens.surfaceCard,
                          borderColor: active ? tokens.deepPurple : tokens.surfaceBorder,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: "700", color: active ? "#FFFFFF" : tokens.textPrimary }}>
                        {val === "ALL" ? "All" : `Section ${val}`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.caption, { color: tokens.textMuted, fontWeight: "700" }]}>
                Attendance Range
              </Text>
              <View style={styles.chipRow}>
                {["ALL", "94", "95"].map((val) => {
                  const active = draftClassFilters.minAttendance === val;
                  return (
                    <Pressable
                      key={val}
                      onPress={() => setDraftClassFilters((d) => ({ ...d, minAttendance: val }))}
                      style={[
                        styles.chip,
                        webNoOutline,
                        {
                          backgroundColor: active ? tokens.deepPurple : tokens.surfaceCard,
                          borderColor: active ? tokens.deepPurple : tokens.surfaceBorder,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: "700", color: active ? "#FFFFFF" : tokens.textPrimary }}>
                        {val === "ALL" ? "All" : `${val}% & above`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pressable
                onPress={() => {
                  const empty = { grade: "ALL", section: "ALL", minAttendance: "ALL" };
                  setAppliedClassFilters(empty);
                  setDraftClassFilters(empty);
                  setClassSearchQuery("");
                  setClassFilterOpen(false);
                }}
                style={[
                  styles.modePill,
                  webNoOutline,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                  {t("teacher.resetFilters")}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setAppliedClassFilters(draftClassFilters);
                  setClassFilterOpen(false);
                }}
                style={[
                  styles.modePill,
                  webNoOutline,
                  { backgroundColor: tokens.deepPurple, borderColor: tokens.deepPurple },
                ]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                  {t("teacher.applyFilters")}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  iconRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  sectionTitle: { fontSize: TYPOGRAPHY.headingSize, fontWeight: "800" },
  fieldLabel: { fontSize: 12, fontWeight: "700" },
  itemTitle: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "700" },
  caption: { fontSize: TYPOGRAPHY.captionSize, lineHeight: 18 },
  tabRow: { flexDirection: "row", gap: SPACING.xs, paddingVertical: 2 },
  tabChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  tabChipText: { fontSize: 12, fontWeight: "700" },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADII.pill, borderWidth: 1 },
  modeSwitchRow: { flexDirection: "row", gap: SPACING.xs },
  modePill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
  },
  summaryBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    borderRadius: RADII.input,
    borderWidth: 1,
  },
  summaryCounts: { flexDirection: "row", gap: SPACING.md },
  summaryStat: { fontSize: 12, fontWeight: "800" },
  allPresentBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs,
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    height: 42,
  },
  searchInput: { flex: 1, fontSize: TYPOGRAPHY.captionSize, paddingVertical: 0 },
  studentRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
  },
  markBtns: { flexDirection: "row", gap: 6 },
  markPill: {
    width: 36,
    height: 36,
    borderRadius: RADII.input,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  leaveCard: {
    borderRadius: RADII.input,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 6,
  },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm, marginTop: 4 },
  decisionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
  },
  dateRow: { flexDirection: "row", gap: SPACING.sm },
  input: {
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: TYPOGRAPHY.bodySize,
  },
  textArea: {
    minHeight: 84,
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: TYPOGRAPHY.bodySize,
    textAlignVertical: "top",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "flex-end",
  },
  modalCard: {
    borderTopLeftRadius: RADII.card,
    borderTopRightRadius: RADII.card,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  iconCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  filterPinkDot: {
    position: "absolute",
    top: 7,
    right: 7,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  myClassCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderRadius: 22,
    borderWidth: 1,
    padding: 14,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 4,
  },
  classAccentBar: { width: 4, height: 48, borderRadius: 4 },
  classIconBox: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  classRightCol: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderLeftWidth: 1,
    paddingLeft: 10,
  },
  attMiniBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  activeFilterChip: {
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  activeFilterText: { fontSize: 11.5, fontWeight: "700" },
  emptyClassCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  resetPillBtn: {
    marginTop: 4,
    borderRadius: RADII.pill,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  classActionItem: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  classActionText: { flex: 1, fontSize: 13.5, fontWeight: "700" },
});
