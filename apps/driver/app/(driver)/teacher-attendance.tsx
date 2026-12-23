import React, { useEffect, useMemo, useState } from "react";
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import {
  BarChart3,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Sliders,
  UserCheck,
  Users,
  UserX,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
} from "@scholonix/mobile-shared";
import { configureSmoothLayout, useSmoothKeyTransition } from "@scholonix/mobile-ui";
import {
  AnimatedScaleTile,
  ErrorBanner,
  OfflineBanner,
  ScreenScaffold,
  StaggeredSection,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { readSecureValue } from "../../src/lib/storage";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

type AttendanceTab = "mark" | "reports" | "history" | "settings";
type AttendanceMark = "PRESENT" | "ABSENT" | "LEAVE";

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function initialsOf(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] ?? "")
      .join("")
      .toUpperCase() || "ST"
  );
}

function isIsoDate(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

function shiftIsoDate(iso: string, deltaDays: number): string {
  const base = isIsoDate(iso) ? new Date(`${iso}T12:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) return new Date().toISOString().slice(0, 10);
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

function getWeekdayName(iso: string): string {
  if (!isIsoDate(iso)) return "";
  const d = new Date(`${iso.trim()}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? "" : WEEKDAY_NAMES[d.getUTCDay()] ?? "";
}

function isSundayIso(iso: string): boolean {
  return getWeekdayName(iso) === "Sunday";
}

function formatShortClassLabel(className: string, sectionName: string): string {
  return /^class\b/i.test(className)
    ? `${className} – ${sectionName}`
    : `Class ${className} – ${sectionName}`;
}

export default function TeacherAttendanceScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const router = useRouter();
  const params = useLocalSearchParams<{ section?: string; tab?: string }>();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const sendTeacherAction = useDriverStore((s) => s.sendTeacherAction);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [activeTab, setActiveTab] = useState<AttendanceTab>("mark");

  useEffect(() => {
    if (params.tab === "reports") {
      router.replace("/(driver)/teacher-attendance-reports" as Href);
    } else if (params.tab === "history") {
      router.replace("/(driver)/teacher-attendance-history" as Href);
    } else if (params.tab === "settings") {
      router.replace("/(driver)/teacher-attendance-settings" as Href);
    } else if (params.tab === "mark") {
      setActiveTab("mark");
    }
  }, [params.tab, router]);
  const [selectedSectionKey, setSelectedSectionKey] = useState<string>("");
  const [selectedSubject, setSelectedSubject] = useState<string>("ALL");
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [marksByStudentId, setMarksByStudentId] = useState<Record<string, AttendanceMark | "">>({});
  const [selectedRows, setSelectedRows] = useState<Record<string, boolean>>({});

  // Dropdown & picker modals
  const [bulkMenuOpen, setBulkMenuOpen] = useState(false);
  const [pickerModal, setPickerModal] = useState<"class" | "subject" | "date" | null>(null);

  // Settings tab preferences (Class Teacher must explicitly mark Present/Absent/Leave)
  const [defaultAllPresent, setDefaultAllPresent] = useState(false);
  const [subjectWiseMode, setSubjectWiseMode] = useState(false);
  const [correctionReason, setCorrectionReason] = useState("");
  const [overrideSunday, setOverrideSunday] = useState(false);
  const [workingDaysPref, setWorkingDaysPref] = useState<string[]>([
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ]);

  // Save & feedback states
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const tabMotion = useSmoothKeyTransition(activeTab, 4);

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherPortal(),
    staleTime: 30_000,
  });

  const portal = portalQuery.data;
  const roster = useMemo(() => portal?.rosterStudents ?? [], [portal?.rosterStudents]);
  const assignments = useMemo(() => portal?.classAssignments ?? [], [portal?.classAssignments]);

  useEffect(() => {
    const serverDate = portal?.attendanceDate;
    if (serverDate && isIsoDate(serverDate)) {
      setSelectedDate((prev) => prev || serverDate);
    }
  }, [portal?.attendanceDate]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    setOverrideSunday(false);
  }, [selectedDate]);

  useEffect(() => {
    let active = true;
    readSecureValue("scholonix_teacher_attendance_settings_v1")
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw) as { workingDays?: string[]; defaultStatus?: string };
        if (Array.isArray(parsed.workingDays) && parsed.workingDays.length > 0) {
          setWorkingDaysPref(parsed.workingDays);
        }
        if (parsed.defaultStatus === "Present") {
          setDefaultAllPresent(true);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // Normalized section list from classAssignments, rosterStudents, and teacher.assignedClasses
  const sectionOptions = useMemo(() => {
    const map = new Map<
      string,
      { key: string; className: string; sectionName: string; isClassTeacher: boolean }
    >();
    for (const a of assignments) {
      const sec = a.sectionName || "A";
      const key = `${a.className}::${sec}`;
      const existing = map.get(key);
      if (existing) {
        if (a.isClassTeacher) existing.isClassTeacher = true;
      } else {
        map.set(key, {
          key,
          className: a.className,
          sectionName: sec,
          isClassTeacher: Boolean(a.isClassTeacher),
        });
      }
    }
    for (const s of roster) {
      const sec = s.sectionName || "A";
      const key = `${s.className}::${sec}`;
      const existing = map.get(key);
      if (existing) {
        if (s.isClassTeacher) existing.isClassTeacher = true;
      } else {
        map.set(key, {
          key,
          className: s.className,
          sectionName: sec,
          isClassTeacher: Boolean(s.isClassTeacher),
        });
      }
    }
    for (const rawCls of portal?.teacher?.assignedClasses ?? []) {
      const parts = rawCls
        .split(/[-–·]/)
        .map((p) => p.trim())
        .filter(Boolean);
      const className = parts[0] ?? rawCls;
      const sectionName = parts[1] ?? "A";
      const key = `${className}::${sectionName}`;
      if (!map.has(key)) {
        map.set(key, { key, className, sectionName, isClassTeacher: false });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => Number(b.isClassTeacher) - Number(a.isClassTeacher),
    );
  }, [assignments, portal?.teacher?.assignedClasses, roster]);

  useEffect(() => {
    if (params.section && sectionOptions.some((s) => s.key === params.section)) {
      setSelectedSectionKey(params.section);
      return;
    }
    if (!selectedSectionKey && sectionOptions.length > 0) {
      setSelectedSectionKey(sectionOptions[0]!.key);
    }
  }, [params.section, sectionOptions, selectedSectionKey]);

  const activeSection =
    sectionOptions.find((s) => s.key === selectedSectionKey) ?? sectionOptions[0] ?? null;

  const selectedWeekdayName = getWeekdayName(selectedDate);
  const isSundayDate = isSundayIso(selectedDate);
  const isWeeklyOff =
    isSundayDate || (Boolean(selectedWeekdayName) && !workingDaysPref.includes(selectedWeekdayName));
  const isMarkingBlockedByWeeklyOff = isWeeklyOff && !overrideSunday;
  const isClassTeacherForActiveSection = Boolean(
    activeSection?.isClassTeacher || assignments.length === 0,
  );
  const isBlockedNonClassTeacher = !subjectWiseMode && !isClassTeacherForActiveSection;

  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    if (activeSection) {
      for (const a of assignments) {
        if (
          a.className === activeSection.className &&
          (a.sectionName || "A") === activeSection.sectionName &&
          a.subjectName &&
          a.subjectName.toLowerCase() !== "class teacher"
        ) {
          set.add(a.subjectName);
        }
      }
    }
    for (const sub of portal?.teacher?.subjects ?? []) {
      if (sub && sub.toLowerCase() !== "class teacher") set.add(sub);
    }
    return Array.from(set);
  }, [activeSection, assignments, portal?.teacher?.subjects]);

  useEffect(() => {
    if (subjectOptions.length > 0 && selectedSubject !== "ALL" && !subjectOptions.includes(selectedSubject)) {
      setSelectedSubject(subjectOptions[0]!);
    } else if (subjectOptions.length > 0 && selectedSubject === "ALL" && subjectWiseMode) {
      setSelectedSubject(subjectOptions[0]!);
    }
  }, [selectedSubject, subjectOptions, subjectWiseMode]);

  const sectionStudents = useMemo(() => {
    if (!activeSection) return [];
    return roster.filter(
      (s) => s.className === activeSection.className && (s.sectionName || "A") === activeSection.sectionName,
    );
  }, [activeSection, roster]);

  // Seed per-student status from today's recorded session (or defaultAllPresent)
  useEffect(() => {
    if (!activeSection) return;
    const session = (portal?.todayAttendanceSessions ?? []).find(
      (s) =>
        s.className === activeSection.className &&
        (s.sectionName || "A") === activeSection.sectionName &&
        s.attendanceDate === selectedDate,
    );
    const next: Record<string, AttendanceMark | ""> = {};
    for (const stu of sectionStudents) {
      const existing = session?.statusByStudentId?.[stu.studentId];
      if (existing === "ABSENT") next[stu.studentId] = "ABSENT";
      else if (existing === "LEAVE" || existing === "EXCUSED" || existing === "LATE") {
        next[stu.studentId] = "LEAVE";
      } else if (existing === "PRESENT") {
        next[stu.studentId] = "PRESENT";
      } else {
        next[stu.studentId] = defaultAllPresent ? "PRESENT" : "";
      }
    }
    setMarksByStudentId(next);
    setSelectedRows({});
  }, [activeSection, defaultAllPresent, portal?.todayAttendanceSessions, sectionStudents, selectedDate]);

  // Live overview counts for the 4-column card
  const overviewStats = useMemo(() => {
    const total = sectionStudents.length;
    let present = 0;
    let absent = 0;
    let leave = 0;
    for (const stu of sectionStudents) {
      const st = marksByStudentId[stu.studentId];
      if (st === "PRESENT") present += 1;
      else if (st === "ABSENT") absent += 1;
      else if (st === "LEAVE") leave += 1;
    }
    const rate = total > 0 ? ((present / total) * 100).toFixed(1) : "0.0";
    return { total, present, absent, leave, rate };
  }, [marksByStudentId, sectionStudents]);

  // Class summary rows for Reports tab
  const reportRows = useMemo(() => {
    const sessions = portal?.todayAttendanceSessions ?? [];
    return sectionOptions.map((sec) => {
      const stus = roster.filter(
        (r) => r.className === sec.className && (r.sectionName || "A") === sec.sectionName,
      );
      const sess = sessions.find(
        (s) => s.className === sec.className && (s.sectionName || "A") === sec.sectionName,
      );
      const total = sess?.totalStudents ?? stus.length;
      const present = sess?.presentCount ?? 0;
      const absent = sess?.absentCount ?? 0;
      const leave = (sess?.leaveCount ?? 0) + (sess?.lateCount ?? 0);
      const pct = total > 0 ? Math.round((present / total) * 100) : 0;
      return {
        ...sec,
        total,
        present,
        absent,
        leave,
        pct,
        recorded: Boolean(sess),
      };
    });
  }, [portal?.todayAttendanceSessions, roster, sectionOptions]);

  const setStudentStatus = (studentId: string, status: AttendanceMark | "") => {
    setMarksByStudentId((prev) => ({ ...prev, [studentId]: status }));
  };

  const applyBulkAction = (
    action: "all-present" | "sel-present" | "sel-absent" | "sel-leave" | "sel-clear",
  ) => {
    setBulkMenuOpen(false);
    if (action === "all-present") {
      const next: Record<string, AttendanceMark | ""> = {};
      for (const stu of sectionStudents) next[stu.studentId] = "PRESENT";
      setMarksByStudentId(next);
      setToast({ ok: true, text: "Marked all students Present" });
      return;
    }

    const picked = sectionStudents.filter((s) => selectedRows[s.studentId]);
    if (picked.length === 0) {
      setToast({ ok: false, text: "Select at least one student first" });
      return;
    }

    const statusMap: Record<
      "sel-present" | "sel-absent" | "sel-leave" | "sel-clear",
      AttendanceMark | ""
    > = {
      "sel-present": "PRESENT",
      "sel-absent": "ABSENT",
      "sel-leave": "LEAVE",
      "sel-clear": "",
    };
    const nextStatus = statusMap[action];
    setMarksByStudentId((prev) => {
      const copy = { ...prev };
      for (const stu of picked) copy[stu.studentId] = nextStatus;
      return copy;
    });

    const msgMap = {
      "sel-present": `Marked ${picked.length} selected Present`,
      "sel-absent": `Marked ${picked.length} selected Absent`,
      "sel-leave": `Marked ${picked.length} selected on Leave`,
      "sel-clear": `Cleared status for ${picked.length} selected`,
    };
    setToast({ ok: true, text: msgMap[action] });
  };

  const handleSaveAttendance = async () => {
    if (!activeSection || sectionStudents.length === 0 || saving) return;
    if (!isIsoDate(selectedDate)) {
      setToast({ ok: false, text: "Please enter a valid YYYY-MM-DD date" });
      return;
    }
    if (isMarkingBlockedByWeeklyOff) {
      setToast({
        ok: false,
        text: `${selectedWeekdayName || "Sunday"} is a weekly off by default. Enable override or pick a working day.`,
      });
      return;
    }
    if (isBlockedNonClassTeacher) {
      setToast({
        ok: false,
        text: "Only the assigned Class Teacher can mark daily Present/Absent attendance for this section.",
      });
      return;
    }

    const unmarked = sectionStudents.find((stu) => !marksByStudentId[stu.studentId]);
    if (unmarked) {
      setToast({ ok: false, text: `Mark status for ${unmarked.studentName} before saving` });
      return;
    }

    setSaving(true);
    setJustSaved(false);
    try {
      const res = await sendTeacherAction(
        {
          action: "MARK_CLASS_ATTENDANCE",
          attendanceDate: selectedDate.trim(),
          className: activeSection.className,
          sectionName: activeSection.sectionName,
          subjectName:
            subjectWiseMode && selectedSubject && selectedSubject !== "ALL"
              ? selectedSubject
              : undefined,
          overrideHoliday: isWeeklyOff && overrideSunday,
          correctionReason: correctionReason.trim() || undefined,
          entries: sectionStudents.map((stu) => ({
            studentId: stu.studentId,
            status: marksByStudentId[stu.studentId] || "PRESENT",
          })),
        },
        true,
      );
      setJustSaved(true);
      setToast({
        ok: true,
        text: res.queued ? t("teacher.attendanceQueued") : t("teacher.attendanceSaved"),
      });
      setTimeout(() => setJustSaved(false), 1800);
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setToast({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setSaving(false);
    }
  };

  if (staffMode !== "TEACHER") return null;

  const accents = [
    { bg: tokens.lavenderBg, fg: tokens.primary },
    { bg: tokens.blueTintBg, fg: tokens.electricBlue },
    { bg: tokens.warningTintBg, fg: tokens.warning },
    { bg: tokens.pinkTintBg, fg: tokens.pink },
  ] as const;

  const hero = (
    <TeacherPageHeroHeader
      title={t("campus.attendance")}
      icon={<CalendarCheck size={22} color="#FFFFFF" />}
      onBack={() => router.back()}
    />
  );

  const selectedCount = Object.values(selectedRows).filter(Boolean).length;

  return (
    <View style={{ flex: 1 }}>
      <ScreenScaffold
        hero={hero}
        overlapOffset={-18}
        contentBottomPadding={activeTab === "mark" ? 172 : 136}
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

        {/* 4-Column Attendance Overview Card Overlapping Hero */}
        <StaggeredSection index={0}>
          <View
            style={[
              styles.overviewCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            {[
              {
                label: "Total Students",
                value: String(overviewStats.total),
                icon: <Users size={20} color={tokens.success} />,
              },
              {
                label: t("campus.present"),
                value: String(overviewStats.present),
                icon: <CheckCircle2 size={20} color={tokens.electricBlue} />,
              },
              {
                label: t("campus.absent"),
                value: String(overviewStats.absent),
                icon: <UserX size={20} color={tokens.pink} />,
              },
              {
                label: t("campus.attendance"),
                value: `${overviewStats.rate}%`,
                icon: <BarChart3 size={20} color={tokens.warning} />,
              },
            ].map((stat, idx) => (
              <View
                key={stat.label}
                style={[
                  styles.statCol,
                  idx > 0 && { borderLeftWidth: 1, borderLeftColor: tokens.surfaceBorder },
                ]}
              >
                {stat.icon}
                <Text style={[styles.statVal, { color: tokens.textPrimary }]} numberOfLines={1}>
                  {stat.value}
                </Text>
                <Text style={[styles.statLbl, { color: tokens.textMuted }]} numberOfLines={1}>
                  {stat.label}
                </Text>
              </View>
            ))}
          </View>
        </StaggeredSection>

        {/* Attendance Navigation Tabs */}
        <StaggeredSection index={1}>
          <View
            style={[
              styles.tabShell,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabScroll}>
              {(
                [
                  { key: "mark", label: t("teacher.markAttendance") },
                  { key: "reports", label: t("teacher.toolReports") },
                  { key: "history", label: "History" },
                  { key: "settings", label: t("teacher.toolSettings") },
                ] as Array<{ key: AttendanceTab; label: string }>
              ).map((tabItem) => {
                const active = activeTab === tabItem.key;
                return (
                  <Pressable
                    key={tabItem.key}
                    onPress={() => {
                      if (tabItem.key === "reports") {
                        router.replace("/(driver)/teacher-attendance-reports" as Href);
                        return;
                      }
                      if (tabItem.key === "history") {
                        router.replace("/(driver)/teacher-attendance-history" as Href);
                        return;
                      }
                      if (tabItem.key === "settings") {
                        router.replace("/(driver)/teacher-attendance-settings" as Href);
                        return;
                      }
                      configureSmoothLayout();
                      setActiveTab(tabItem.key);
                      setBulkMenuOpen(false);
                    }}
                    style={webNoOutline}
                  >
                    {active ? (
                      <LinearGradient
                        colors={[tokens.primary, tokens.deepPurple]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.tabActiveGrad}
                      >
                        <Text style={styles.tabTextActive}>{tabItem.label}</Text>
                      </LinearGradient>
                    ) : (
                      <View style={styles.tabIdleBtn}>
                        <Text style={[styles.tabTextIdle, { color: tokens.textPrimary }]}>
                          {tabItem.label}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </StaggeredSection>

        {toast ? (
          <View
            style={[
              styles.toastBanner,
              { backgroundColor: toast.ok ? tokens.successTintBg : tokens.pinkTintBg },
            ]}
          >
            <CheckCircle2
              size={15}
              color={toast.ok ? tokens.successTintText : tokens.pinkTintText}
            />
            <Text
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: toast.ok ? tokens.successTintText : tokens.pinkTintText,
                flex: 1,
              }}
            >
              {toast.text}
            </Text>
          </View>
        ) : null}

        <Animated.View style={[{ gap: SPACING.md }, tabMotion]}>
          {/* TAB 1: MARK ATTENDANCE */}
          {activeTab === "mark" ? (
            <>
              {/* 3 Context Selectors Row: Class | Subject | Date */}
              <View style={styles.selectorRow}>
                <AnimatedScaleTile
                  onPress={() => setPickerModal("class")}
                  style={[
                    styles.selectorPill,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={[styles.selectorText, { color: tokens.textPrimary }]} numberOfLines={1}>
                    {activeSection
                      ? formatShortClassLabel(activeSection.className, activeSection.sectionName)
                      : "Select Class"}
                  </Text>
                  <ChevronDown size={14} color={tokens.textMuted} />
                </AnimatedScaleTile>

                <AnimatedScaleTile
                  onPress={() => setPickerModal("subject")}
                  style={[
                    styles.selectorPill,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={[styles.selectorText, { color: tokens.textPrimary }]} numberOfLines={1}>
                    {selectedSubject === "ALL"
                      ? subjectOptions[0] ?? "Daily Register"
                      : selectedSubject}
                  </Text>
                  <ChevronDown size={14} color={tokens.textMuted} />
                </AnimatedScaleTile>

                <AnimatedScaleTile
                  onPress={() => setPickerModal("date")}
                  style={[
                    styles.selectorPill,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Calendar size={13} color={tokens.primary} />
                  <Text style={[styles.selectorText, { color: tokens.textPrimary }]} numberOfLines={1}>
                    {selectedDate}
                  </Text>
                </AnimatedScaleTile>
              </View>

              {/* Sunday / Weekly Off Notice Banner */}
              {isWeeklyOff ? (
                <View
                  style={[
                    styles.sectionCard,
                    {
                      backgroundColor: overrideSunday ? tokens.warningTintBg : tokens.lavenderBg,
                      borderColor: overrideSunday ? tokens.warning : tokens.primary,
                      paddingVertical: 12,
                      gap: 8,
                    },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: "800",
                          color: overrideSunday ? tokens.warningTintText : tokens.primary,
                        }}
                      >
                        {selectedWeekdayName || "Sunday"} — Weekly Off by Default
                      </Text>
                      <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
                        {overrideSunday
                          ? "Special working day override enabled. Class Teacher can mark attendance."
                          : "Every Sunday is closed by default. Pick a working day (Mon–Sat) or enable override below."}
                      </Text>
                    </View>
                    <Switch
                      value={overrideSunday}
                      onValueChange={setOverrideSunday}
                      accessibilityLabel="Override Weekly Off"
                      trackColor={{ false: tokens.surfaceBorder, true: tokens.warning }}
                    />
                  </View>
                </View>
              ) : null}

              {/* Class Teacher Authorization Banner */}
              {isBlockedNonClassTeacher ? (
                <View
                  style={[
                    styles.sectionCard,
                    {
                      backgroundColor: tokens.pinkTintBg,
                      borderColor: tokens.pink,
                      paddingVertical: 11,
                      gap: 4,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: "800", color: tokens.pinkTintText }}>
                    Class Teacher Only
                  </Text>
                  <Text style={{ fontSize: 11.5, color: tokens.pinkTintText }}>
                    Daily Present, Absent &amp; Leave attendance must be marked by the assigned Class Teacher for{" "}
                    {activeSection ? formatShortClassLabel(activeSection.className, activeSection.sectionName) : "this class"}.
                  </Text>
                </View>
              ) : null}

              {/* Student Attendance List Card */}
              <View
                style={[
                  styles.listCard,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={[styles.listCardHeader, { borderBottomColor: tokens.surfaceBorder }]}>
                  <View style={styles.listHeaderLeft}>
                    <Users size={19} color={tokens.primary} />
                    <Text style={[styles.listTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                      {activeSection
                        ? formatShortClassLabel(activeSection.className, activeSection.sectionName)
                        : "Class Roster"}{" "}
                      <Text style={{ fontWeight: "500", fontSize: 12, color: tokens.textMuted }}>
                        ({sectionStudents.length})
                      </Text>
                    </Text>
                  </View>

                  <View style={{ position: "relative" }}>
                    <Pressable
                      onPress={() => setBulkMenuOpen((prev) => !prev)}
                      accessibilityRole="button"
                      style={[
                        styles.bulkPill,
                        webNoOutline,
                        { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                        {selectedCount > 0 ? `Bulk (${selectedCount})` : "Mark All Present"}
                      </Text>
                      <ChevronDown size={13} color={tokens.primary} />
                    </Pressable>

                    {bulkMenuOpen ? (
                      <View
                        style={[
                          styles.bulkMenu,
                          { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                        ]}
                      >
                        {(
                          [
                            { id: "all-present", label: "Mark All Present" },
                            { id: "sel-present", label: "Mark Selected Present" },
                            { id: "sel-absent", label: "Mark Selected Absent" },
                            { id: "sel-leave", label: "Mark Selected on Leave" },
                            { id: "sel-clear", label: "Clear Selected Status" },
                          ] as const
                        ).map((opt) => (
                          <Pressable
                            key={opt.id}
                            onPress={() => applyBulkAction(opt.id)}
                            style={[styles.bulkOption, webNoOutline]}
                          >
                            <Text
                              style={{
                                fontSize: 12,
                                fontWeight: "600",
                                color: opt.id === "sel-clear" ? tokens.textMuted : tokens.textPrimary,
                              }}
                            >
                              {opt.label}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    ) : null}
                  </View>
                </View>

                {sectionStudents.length === 0 ? (
                  <View style={styles.emptyWrap}>
                    <Users size={26} color={tokens.primary} />
                    <Text style={{ fontSize: 13.5, fontWeight: "700", color: tokens.textPrimary }}>
                      No students assigned to this class yet
                    </Text>
                    <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
                      Switch class above or pull down to refresh roster data.
                    </Text>
                  </View>
                ) : (
                  sectionStudents.map((stu, idx) => {
                    const accent = accents[idx % accents.length]!;
                    const currentMark = marksByStudentId[stu.studentId] ?? "";
                    const isChecked = Boolean(selectedRows[stu.studentId]);
                    return (
                      <View
                        key={stu.studentId}
                        style={[
                          styles.studentRow,
                          idx > 0 && { borderTopWidth: 1, borderTopColor: tokens.surfaceBorder },
                        ]}
                      >
                        <View style={styles.studentTopRow}>
                          <Pressable
                            onPress={() =>
                              setSelectedRows((prev) => ({
                                ...prev,
                                [stu.studentId]: !prev[stu.studentId],
                              }))
                            }
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: isChecked }}
                            accessibilityLabel={`Select ${stu.studentName}`}
                            style={[
                              styles.rowCheckbox,
                              webNoOutline,
                              {
                                borderColor: isChecked ? tokens.primary : tokens.surfaceBorder,
                                backgroundColor: isChecked ? tokens.primary : tokens.surfaceElevated,
                              },
                            ]}
                          >
                            {isChecked ? <Check size={11} color="#FFFFFF" /> : null}
                          </Pressable>

                          <View style={[styles.avatarCircle, { backgroundColor: accent.bg }]}>
                            <Text style={{ fontSize: 12.5, fontWeight: "800", color: accent.fg }}>
                              {initialsOf(stu.studentName)}
                            </Text>
                          </View>

                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={[styles.studentName, { color: tokens.textPrimary }]} numberOfLines={1}>
                              {stu.studentName}
                            </Text>
                            <Text style={[styles.studentRoll, { color: tokens.textMuted }]} numberOfLines={1}>
                              Roll No: {stu.rollNumber || stu.admissionNumber}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.attBtnGrid}>
                          {/* Present */}
                          <Pressable
                            onPress={() => setStudentStatus(stu.studentId, "PRESENT")}
                            style={[
                              styles.attBtn,
                              webNoOutline,
                              {
                                backgroundColor: tokens.successTintBg,
                                borderColor: currentMark === "PRESENT" ? tokens.success : "transparent",
                                borderWidth: currentMark === "PRESENT" ? 1.5 : 1,
                                opacity: currentMark === "PRESENT" ? 1 : 0.72,
                              },
                            ]}
                          >
                            <Check size={14} color={tokens.successTintText} />
                            <Text style={[styles.attBtnText, { color: tokens.successTintText }]}>
                              {t("campus.present")}
                            </Text>
                          </Pressable>

                          {/* Absent */}
                          <Pressable
                            onPress={() => setStudentStatus(stu.studentId, "ABSENT")}
                            style={[
                              styles.attBtn,
                              webNoOutline,
                              {
                                backgroundColor: tokens.pinkTintBg,
                                borderColor: currentMark === "ABSENT" ? tokens.pink : "transparent",
                                borderWidth: currentMark === "ABSENT" ? 1.5 : 1,
                                opacity: currentMark === "ABSENT" ? 1 : 0.76,
                              },
                            ]}
                          >
                            <X size={14} color={tokens.pinkTintText} />
                            <Text style={[styles.attBtnText, { color: tokens.pinkTintText }]}>
                              {t("campus.absent")}
                            </Text>
                          </Pressable>

                          {/* Leave */}
                          <Pressable
                            onPress={() => setStudentStatus(stu.studentId, "LEAVE")}
                            style={[
                              styles.attBtn,
                              webNoOutline,
                              {
                                backgroundColor: tokens.lavenderBg,
                                borderColor: currentMark === "LEAVE" ? tokens.primary : "transparent",
                                borderWidth: currentMark === "LEAVE" ? 1.5 : 1,
                                opacity: currentMark === "LEAVE" ? 1 : 0.8,
                              },
                            ]}
                          >
                            <Calendar size={13} color={tokens.primary} />
                            <Text style={[styles.attBtnText, { color: tokens.primary }]}>Leave</Text>
                          </Pressable>
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            </>
          ) : null}

          {/* TAB 2: REPORTS */}
          {activeTab === "reports" ? (
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.sectionHeaderRow}>
                <BarChart3 size={18} color={tokens.primary} />
                <Text style={[styles.sectionHeading, { color: tokens.textPrimary }]}>
                  Class Attendance Summary
                </Text>
              </View>

              {reportRows.length === 0 ? (
                <Text style={{ fontSize: 12.5, color: tokens.textMuted }}>
                  No class sections available yet.
                </Text>
              ) : (
                reportRows.map((row) => (
                  <View
                    key={row.key}
                    style={[
                      styles.reportRowCard,
                      { backgroundColor: tokens.tileBg, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.textPrimary }}>
                        {formatShortClassLabel(row.className, row.sectionName)}
                      </Text>
                      <View
                        style={[
                          styles.statusTag,
                          {
                            backgroundColor: row.recorded ? tokens.successTintBg : tokens.warningTintBg,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: "700",
                            color: row.recorded ? tokens.successTintText : tokens.warningTintText,
                          }}
                        >
                          {row.recorded ? `${row.pct}% Present` : "Not Marked"}
                        </Text>
                      </View>
                    </View>

                    <View style={[styles.progressTrack, { backgroundColor: tokens.surfaceBorder }]}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            width: `${row.pct}%`,
                            backgroundColor: row.recorded ? tokens.success : tokens.textMuted,
                          },
                        ]}
                      />
                    </View>

                    <View style={styles.rowBetween}>
                      <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
                        Total {row.total} · Present {row.present} · Absent {row.absent} · Leave{" "}
                        {row.leave}
                      </Text>
                      <Pressable
                        onPress={() => {
                          setSelectedSectionKey(row.key);
                          setActiveTab("mark");
                        }}
                        style={webNoOutline}
                      >
                        <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                          Open Register
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ))
              )}
            </View>
          ) : null}

          {/* TAB 3: HISTORY */}
          {activeTab === "history" ? (
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.sectionHeaderRow}>
                <Clock size={18} color={tokens.electricBlue} />
                <Text style={[styles.sectionHeading, { color: tokens.textPrimary }]}>
                  Recorded Attendance Sessions
                </Text>
              </View>

              {(portal?.todayAttendanceSessions ?? []).length === 0 ? (
                <Text style={{ fontSize: 12.5, color: tokens.textMuted }}>
                  No attendance sessions submitted yet for {selectedDate}. Switch to Mark Attendance to record today&apos;s register.
                </Text>
              ) : (
                (portal?.todayAttendanceSessions ?? []).map((sess, idx) => (
                  <View
                    key={`${sess.className}-${sess.sectionName}-${idx}`}
                    style={[
                      styles.reportRowCard,
                      { backgroundColor: tokens.tileBg, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <View>
                        <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.textPrimary }}>
                          {formatShortClassLabel(sess.className, sess.sectionName)}
                        </Text>
                        <Text style={{ fontSize: 11.5, color: tokens.textMuted, marginTop: 2 }}>
                          Date: {sess.attendanceDate} · Total: {sess.totalStudents}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => {
                          setSelectedSectionKey(`${sess.className}::${sess.sectionName || "A"}`);
                          setSelectedDate(sess.attendanceDate);
                          setActiveTab("mark");
                        }}
                        style={[
                          styles.editHistBtn,
                          webNoOutline,
                          { backgroundColor: tokens.lavenderBg },
                        ]}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                          Edit
                        </Text>
                      </Pressable>
                    </View>
                    <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.successTintText }}>
                      Present: {sess.presentCount} · Absent: {sess.absentCount} · Leave:{" "}
                      {(sess.leaveCount ?? 0) + (sess.lateCount ?? 0)}
                    </Text>
                  </View>
                ))
              )}
            </View>
          ) : null}

          {/* TAB 4: SETTINGS */}
          {activeTab === "settings" ? (
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.sectionHeaderRow}>
                <Sliders size={18} color={tokens.primary} />
                <Text style={[styles.sectionHeading, { color: tokens.textPrimary }]}>
                  Attendance Register Preferences
                </Text>
              </View>

              <View
                style={[
                  styles.prefRow,
                  { backgroundColor: tokens.tileBg, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13.5, fontWeight: "700", color: tokens.textPrimary }}>
                    Pre-mark students Present
                  </Text>
                  <Text style={{ fontSize: 11.5, color: tokens.textMuted, marginTop: 2 }}>
                    Default unmarked registers to Present for faster roll call.
                  </Text>
                </View>
                <Switch
                  value={defaultAllPresent}
                  onValueChange={setDefaultAllPresent}
                  trackColor={{ false: tokens.surfaceBorder, true: tokens.primary }}
                />
              </View>

              <View
                style={[
                  styles.prefRow,
                  { backgroundColor: tokens.tileBg, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13.5, fontWeight: "700", color: tokens.textPrimary }}>
                    Subject-wise Attendance Tag
                  </Text>
                  <Text style={{ fontSize: 11.5, color: tokens.textMuted, marginTop: 2 }}>
                    Include the selected subject when submitting class attendance.
                  </Text>
                </View>
                <Switch
                  value={subjectWiseMode}
                  onValueChange={setSubjectWiseMode}
                  trackColor={{ false: tokens.surfaceBorder, true: tokens.primary }}
                />
              </View>

              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.textMuted }}>
                  Correction / Late Submission Note (optional)
                </Text>
                <TextInput
                  value={correctionReason}
                  onChangeText={setCorrectionReason}
                  placeholder="e.g. Updated after morning assembly..."
                  placeholderTextColor={tokens.textMuted}
                  style={[
                    styles.reasonInput,
                    webNoOutline,
                    {
                      backgroundColor: tokens.tileBg,
                      borderColor: tokens.surfaceBorder,
                      color: tokens.textPrimary,
                    },
                  ]}
                />
              </View>
            </View>
          ) : null}
        </Animated.View>
      </ScreenScaffold>

      {/* Fixed Prominent Full-Width Save Attendance CTA above Floating Tab Bar */}
      {activeTab === "mark" ? (
        <View style={styles.stickySaveWrap} pointerEvents="box-none">
          <Pressable
            onPress={() => void handleSaveAttendance()}
            disabled={
              saving ||
              sectionStudents.length === 0 ||
              isMarkingBlockedByWeeklyOff ||
              isBlockedNonClassTeacher
            }
            style={[
              webNoOutline,
              {
                opacity:
                  sectionStudents.length === 0 ||
                  isMarkingBlockedByWeeklyOff ||
                  isBlockedNonClassTeacher
                    ? 0.55
                    : 1,
              },
            ]}
          >
            <LinearGradient
              colors={[tokens.primary, tokens.deepPurple]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.stickySaveBtn}
            >
              {justSaved ? (
                <CheckCircle2 size={20} color="#FFFFFF" />
              ) : saving ? (
                <UserCheck size={20} color="#FFFFFF" />
              ) : (
                <Check size={20} color="#FFFFFF" />
              )}
              <Text style={styles.stickySaveText}>
                {saving
                  ? "Saving Attendance..."
                  : isMarkingBlockedByWeeklyOff
                    ? `${selectedWeekdayName || "Sunday"} — Weekly Off`
                    : isBlockedNonClassTeacher
                      ? "Class Teacher Required"
                      : justSaved
                        ? "Attendance Saved"
                        : "Save Attendance"}
              </Text>
            </LinearGradient>
          </Pressable>
        </View>
      ) : null}

      {/* Context Selector Modal (Class / Subject / Date) */}
      <Modal
        visible={Boolean(pickerModal)}
        transparent
        animationType="slide"
        onRequestClose={() => setPickerModal(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 17, fontWeight: "800", color: tokens.textPrimary }}>
                {pickerModal === "class"
                  ? "Select Class"
                  : pickerModal === "subject"
                    ? "Select Subject"
                    : "Attendance Date"}
              </Text>
              <Pressable onPress={() => setPickerModal(null)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            {pickerModal === "class" ? (
              <View style={{ gap: 8 }}>
                {sectionOptions.map((sec) => {
                  const active = sec.key === activeSection?.key;
                  return (
                    <Pressable
                      key={sec.key}
                      onPress={() => {
                        setSelectedSectionKey(sec.key);
                        setPickerModal(null);
                      }}
                      style={[
                        styles.modalOption,
                        webNoOutline,
                        {
                          backgroundColor: active ? tokens.lavenderBg : tokens.tileBg,
                          borderColor: active ? tokens.primary : tokens.surfaceBorder,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 14,
                          fontWeight: "700",
                          color: active ? tokens.primary : tokens.textPrimary,
                        }}
                      >
                        {formatShortClassLabel(sec.className, sec.sectionName)}
                        {sec.isClassTeacher ? " · Class Teacher" : " · Subject"}
                      </Text>
                      {active ? <Check size={16} color={tokens.primary} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {pickerModal === "subject" ? (
              <View style={{ gap: 8 }}>
                {["ALL", ...subjectOptions].map((sub) => {
                  const active = selectedSubject === sub;
                  return (
                    <Pressable
                      key={sub}
                      onPress={() => {
                        setSelectedSubject(sub);
                        setSubjectWiseMode(sub !== "ALL");
                        setPickerModal(null);
                      }}
                      style={[
                        styles.modalOption,
                        webNoOutline,
                        {
                          backgroundColor: active ? tokens.lavenderBg : tokens.tileBg,
                          borderColor: active ? tokens.primary : tokens.surfaceBorder,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 14,
                          fontWeight: "700",
                          color: active ? tokens.primary : tokens.textPrimary,
                        }}
                      >
                        {sub === "ALL" ? "All / Daily Register" : sub}
                      </Text>
                      {active ? <Check size={16} color={tokens.primary} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {pickerModal === "date" ? (
              <View style={{ gap: 12 }}>
                <View style={styles.dateStepperRow}>
                  <Pressable
                    onPress={() => setSelectedDate((d) => shiftIsoDate(d, -1))}
                    style={[
                      styles.dateStepBtn,
                      webNoOutline,
                      { backgroundColor: tokens.tileBg, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <ChevronLeft size={18} color={tokens.textPrimary} />
                  </Pressable>
                  <TextInput
                    value={selectedDate}
                    onChangeText={setSelectedDate}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={tokens.textMuted}
                    style={[
                      styles.dateInput,
                      webNoOutline,
                      {
                        backgroundColor: tokens.tileBg,
                        borderColor: tokens.surfaceBorder,
                        color: tokens.textPrimary,
                      },
                    ]}
                  />
                  <Pressable
                    onPress={() => setSelectedDate((d) => shiftIsoDate(d, 1))}
                    style={[
                      styles.dateStepBtn,
                      webNoOutline,
                      { backgroundColor: tokens.tileBg, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <ChevronRight size={18} color={tokens.textPrimary} />
                  </Pressable>
                </View>

                <Pressable
                  onPress={() => {
                    setSelectedDate(new Date().toISOString().slice(0, 10));
                    setPickerModal(null);
                  }}
                  style={[styles.todayPillBtn, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
                >
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primary }}>
                    Jump to Today
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  overviewCard: {
    position: "relative",
    zIndex: 30,
    flexDirection: "row",
    borderRadius: 24,
    borderWidth: 1,
    paddingVertical: 14,
    shadowColor: "#080B63",
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 22,
    elevation: 8,
  },
  statCol: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 4, gap: 2 },
  statVal: { fontSize: 17, fontWeight: "800", marginTop: 2 },
  statLbl: { fontSize: 10.5, fontWeight: "600", textAlign: "center" },
  tabShell: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 4,
    shadowColor: "#080B63",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 2,
  },
  tabScroll: { flexDirection: "row", alignItems: "center", gap: 4 },
  tabActiveGrad: { borderRadius: 13, paddingHorizontal: 14, paddingVertical: 8 },
  tabTextActive: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
  tabIdleBtn: { borderRadius: 13, paddingHorizontal: 12, paddingVertical: 8 },
  tabTextIdle: { fontSize: 12, fontWeight: "700" },
  toastBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  selectorRow: { flexDirection: "row", gap: 7 },
  selectorPill: {
    flex: 1,
    minHeight: 40,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
  },
  selectorText: { flex: 1, fontSize: 11.5, fontWeight: "700" },
  listCard: {
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 12,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 4,
    overflow: "visible",
  },
  listCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 4,
    paddingBottom: 12,
    borderBottomWidth: 1,
    zIndex: 20,
  },
  listHeaderLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  listTitle: { fontSize: 15, fontWeight: "700" },
  bulkPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  bulkMenu: {
    position: "absolute",
    right: 0,
    top: 36,
    width: 196,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 4,
    shadowColor: "#17172E",
    shadowOpacity: 0.22,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 20,
    elevation: 14,
    zIndex: 40,
  },
  bulkOption: { paddingHorizontal: 12, paddingVertical: 9 },
  emptyWrap: { paddingVertical: 28, alignItems: "center", gap: 8 },
  studentRow: { gap: 10, paddingVertical: 12, paddingHorizontal: 4 },
  studentTopRow: { flexDirection: "row", alignItems: "center", gap: 9 },
  rowCheckbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  studentName: { fontSize: 13.5, fontWeight: "700" },
  studentRoll: { fontSize: 11.5, fontWeight: "500", marginTop: 1 },
  attBtnGrid: { flexDirection: "row", gap: 7, paddingLeft: 27 },
  attBtn: {
    flex: 1,
    minHeight: 34,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 6,
  },
  attBtnText: { fontSize: 12, fontWeight: "700" },
  sectionCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  sectionHeaderRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  sectionHeading: { fontSize: 15, fontWeight: "800" },
  reportRowCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  statusTag: { borderRadius: RADII.pill, paddingHorizontal: 9, paddingVertical: 3 },
  progressTrack: { height: 7, borderRadius: 4, overflow: "hidden" },
  progressFill: { height: 7, borderRadius: 4 },
  editHistBtn: { borderRadius: RADII.pill, paddingHorizontal: 12, paddingVertical: 5 },
  prefRow: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  reasonInput: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  stickySaveWrap: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: Platform.OS === "ios" ? 96 : 84,
    zIndex: 35,
  },
  stickySaveBtn: {
    minHeight: 52,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: "#6815F5",
    shadowOpacity: 0.42,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 22,
    elevation: 10,
  },
  stickySaveText: { fontSize: 15, fontWeight: "800", color: "#FFFFFF" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.45)", justifyContent: "flex-end" },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: SPACING.lg,
    gap: 14,
  },
  modalOption: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dateStepperRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  dateStepBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  dateInput: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    textAlign: "center",
    fontSize: 14,
    fontWeight: "700",
  },
  todayPillBtn: {
    borderRadius: RADII.pill,
    paddingVertical: 10,
    alignItems: "center",
  },
});
