import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import {
  BookOpen,
  Calendar,
  CalendarDays,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  GraduationCap,
  List,
  Users,
  X,
  XCircle,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
} from "@scholonix/mobile-shared";
import { configureSmoothLayout } from "@scholonix/mobile-ui";
import {
  AnimatedScaleTile,
  ErrorBanner,
  OfflineBanner,
  ScreenScaffold,
  StaggeredSection,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

type DateRangePreset =
  | "Today"
  | "This Week"
  | "Last 7 Days"
  | "This Month"
  | "Last Month"
  | "Custom Date Range";

type ViewMode = "list" | "calendar";

interface HistoryRecordItem {
  id: string;
  isoDate: string;
  day: string;
  month: string;
  sectionKey: string;
  classLabel: string;
  subjectLabel: string;
  total: number;
  present: number;
  absent: number;
  leave: number;
}

const DATE_RANGE_OPTIONS: DateRangePreset[] = [
  "Today",
  "This Week",
  "Last 7 Days",
  "This Month",
  "Last Month",
  "Custom Date Range",
];

const PAGE_SIZE = 7;

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function formatShortClassLabel(className: string, sectionName: string): string {
  return /^class\b/i.test(className)
    ? `${className} – ${sectionName}`
    : `Class ${className} – ${sectionName}`;
}

function parseIsoDayMonth(isoDate: string): { day: string; month: string } {
  const d = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) {
    return { day: isoDate.slice(8, 10) || "01", month: "—" };
  }
  return {
    day: String(d.getUTCDate()).padStart(2, "0"),
    month: d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }),
  };
}

function isWithinDateRange(
  iso: string,
  preset: DateRangePreset,
  customStart: string,
  customEnd: string,
  anchorIso: string,
): boolean {
  const recDate = new Date(`${iso}T12:00:00Z`);
  const anchor = new Date(`${anchorIso}T12:00:00Z`);
  if (Number.isNaN(recDate.getTime()) || Number.isNaN(anchor.getTime())) return true;

  if (preset === "Today") {
    return iso === anchorIso;
  }
  if (preset === "Last 7 Days" || preset === "This Week") {
    const start = new Date(anchor.getTime());
    start.setUTCDate(start.getUTCDate() - 6);
    return recDate >= start && recDate <= anchor;
  }
  if (preset === "This Month") {
    return (
      recDate.getUTCFullYear() === anchor.getUTCFullYear() &&
      recDate.getUTCMonth() === anchor.getUTCMonth()
    );
  }
  if (preset === "Last Month") {
    const m = anchor.getUTCMonth() === 0 ? 11 : anchor.getUTCMonth() - 1;
    const y = anchor.getUTCMonth() === 0 ? anchor.getUTCFullYear() - 1 : anchor.getUTCFullYear();
    return recDate.getUTCFullYear() === y && recDate.getUTCMonth() === m;
  }
  if (preset === "Custom Date Range") {
    const s = new Date(`${customStart}T00:00:00Z`);
    const e = new Date(`${customEnd}T23:59:59Z`);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return true;
    return recDate >= s && recDate <= e;
  }
  return true;
}

export default function TeacherAttendanceHistoryScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const router = useRouter();
  const params = useLocalSearchParams<{ section?: string }>();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const school = useDriverStore((s) => s.school);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [selectedSectionKey, setSelectedSectionKey] = useState<string>("ALL");
  const [selectedSubject, setSelectedSubject] = useState<string>("ALL");
  const [rangePreset, setRangePreset] = useState<DateRangePreset>("This Month");
  const [customStart, setCustomStart] = useState<string>(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [customAppliedLabel, setCustomAppliedLabel] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [calendarCursor, setCalendarCursor] = useState<{ year: number; month: number }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedCalendarIso, setSelectedCalendarIso] = useState<string | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<HistoryRecordItem | null>(null);
  const [pickerModal, setPickerModal] = useState<"class" | "subject" | "range" | null>(null);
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
  const roster = useMemo(() => portal?.rosterStudents ?? [], [portal?.rosterStudents]);
  const assignments = useMemo(() => portal?.classAssignments ?? [], [portal?.classAssignments]);
  const sessions = useMemo(
    () => portal?.todayAttendanceSessions ?? [],
    [portal?.todayAttendanceSessions],
  );

  // Normalized class section options
  const sectionOptions = useMemo(() => {
    const map = new Map<string, { key: string; className: string; sectionName: string }>();
    for (const a of assignments) {
      const sec = a.sectionName || "A";
      const key = `${a.className}::${sec}`;
      if (!map.has(key)) map.set(key, { key, className: a.className, sectionName: sec });
    }
    for (const s of roster) {
      const sec = s.sectionName || "A";
      const key = `${s.className}::${sec}`;
      if (!map.has(key)) map.set(key, { key, className: s.className, sectionName: sec });
    }
    for (const rawCls of portal?.teacher?.assignedClasses ?? []) {
      const parts = rawCls
        .split(/[-–·]/)
        .map((p) => p.trim())
        .filter(Boolean);
      const className = parts[0] ?? rawCls;
      const sectionName = parts[1] ?? "A";
      const key = `${className}::${sectionName}`;
      if (!map.has(key)) map.set(key, { key, className, sectionName });
    }
    return Array.from(map.values());
  }, [assignments, portal?.teacher?.assignedClasses, roster]);

  useEffect(() => {
    if (params.section && sectionOptions.some((s) => s.key === params.section)) {
      setSelectedSectionKey(params.section);
    } else if (selectedSectionKey === "ALL" && sectionOptions.length === 1) {
      setSelectedSectionKey(sectionOptions[0]!.key);
    }
  }, [params.section, sectionOptions, selectedSectionKey]);

  const activeSection =
    selectedSectionKey === "ALL"
      ? null
      : sectionOptions.find((s) => s.key === selectedSectionKey) ?? null;

  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    for (const a of assignments) {
      if (a.subjectName && a.subjectName.toLowerCase() !== "class teacher") {
        if (!activeSection || a.className === activeSection.className) {
          set.add(a.subjectName);
        }
      }
    }
    for (const sub of portal?.teacher?.subjects ?? []) {
      if (sub && sub.toLowerCase() !== "class teacher") set.add(sub);
    }
    return Array.from(set);
  }, [activeSection, assignments, portal?.teacher?.subjects]);

  const anchorDateIso = portal?.attendanceDate || new Date().toISOString().slice(0, 10);

  // Build real History Records from recorded attendance sessions
  const allHistoryRecords = useMemo<HistoryRecordItem[]>(() => {
    const fallbackSubject = subjectOptions[0] ?? "Daily Register";
    return sessions
      .map((sess, idx) => {
        const sec = sess.sectionName || "A";
        const key = `${sess.className}::${sec}`;
        const matchedAssign = assignments.find(
          (a) => a.className === sess.className && (a.sectionName || "A") === sec,
        );
        const { day, month } = parseIsoDayMonth(sess.attendanceDate);
        return {
          id: `${key}-${sess.attendanceDate}-${idx}`,
          isoDate: sess.attendanceDate,
          day,
          month,
          sectionKey: key,
          classLabel: formatShortClassLabel(sess.className, sec),
          subjectLabel:
            matchedAssign?.subjectName && matchedAssign.subjectName.toLowerCase() !== "class teacher"
              ? matchedAssign.subjectName
              : fallbackSubject,
          total: sess.totalStudents ?? 0,
          present: sess.presentCount ?? 0,
          absent: sess.absentCount ?? 0,
          leave: (sess.leaveCount ?? 0) + (sess.lateCount ?? 0),
        };
      })
      .sort((a, b) => b.isoDate.localeCompare(a.isoDate));
  }, [assignments, sessions, subjectOptions]);

  const filteredRecords = useMemo(() => {
    return allHistoryRecords.filter((rec) => {
      if (activeSection && rec.sectionKey !== activeSection.key) return false;
      if (
        selectedSubject !== "ALL" &&
        rec.subjectLabel.toLowerCase() !== selectedSubject.toLowerCase() &&
        rec.subjectLabel !== "Daily Register"
      ) {
        return false;
      }
      return isWithinDateRange(
        rec.isoDate,
        rangePreset,
        customStart,
        customEnd,
        anchorDateIso,
      );
    });
  }, [
    activeSection,
    allHistoryRecords,
    anchorDateIso,
    customEnd,
    customStart,
    rangePreset,
    selectedSubject,
  ]);

  // 4-Column Summary Stats
  const summaryStats = useMemo(() => {
    const scopedStudents = activeSection
      ? roster.filter(
          (s) =>
            s.className === activeSection.className &&
            (s.sectionName || "A") === activeSection.sectionName,
        )
      : roster;
    const totalStudents = scopedStudents.length;

    if (filteredRecords.length === 0) {
      return {
        totalStudents,
        avgPresent: 0,
        avgAbsent: 0,
        avgRate: "0.0%",
      };
    }

    const sumPresent = filteredRecords.reduce((acc, r) => acc + r.present, 0);
    const sumAbsent = filteredRecords.reduce((acc, r) => acc + r.absent, 0);
    const sumTotal = filteredRecords.reduce((acc, r) => acc + r.total, 0);
    const avgPresent = Math.round(sumPresent / filteredRecords.length);
    const avgAbsent = Math.round(sumAbsent / filteredRecords.length);
    const avgRate =
      sumTotal > 0 ? `${((sumPresent / sumTotal) * 100).toFixed(1)}%` : "0.0%";

    return {
      totalStudents: Math.max(totalStudents, avgPresent + avgAbsent),
      avgPresent,
      avgAbsent,
      avgRate,
    };
  }, [activeSection, filteredRecords, roster]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pagedRecords = filteredRecords.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // Calendar grid for active month
  const calendarModel = useMemo(() => {
    const { year, month } = calendarCursor;
    const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const monthTitle = new Date(Date.UTC(year, month, 1)).toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });

    const recordsByIso = new Map<string, HistoryRecordItem[]>();
    for (const r of filteredRecords) {
      const existing = recordsByIso.get(r.isoDate) ?? [];
      existing.push(r);
      recordsByIso.set(r.isoDate, existing);
    }

    const cells: Array<{
      key: string;
      dayNum: number | null;
      isoDate: string | null;
      dayRecords: HistoryRecordItem[];
    }> = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push({ key: `blank-${i}`, dayNum: null, isoDate: null, dayRecords: [] });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({
        key: iso,
        dayNum: d,
        isoDate: iso,
        dayRecords: recordsByIso.get(iso) ?? [],
      });
    }
    return { monthTitle, cells };
  }, [calendarCursor, filteredRecords]);

  const activeScopeLabel = activeSection
    ? formatShortClassLabel(activeSection.className, activeSection.sectionName)
    : "All Classes";
  const activeSubjectLabel = selectedSubject === "ALL" ? "All Subjects" : selectedSubject;
  const schoolName = portal?.schoolInfo?.name || school?.name || "ScholoNix";

  const handleExport = async (kind: "excel" | "pdf") => {
    if (kind === "excel") {
      const header = ["Date", "Class", "Subject", "Total", "Present", "Absent", "Leave"].join(",");
      const rows = filteredRecords.map((r) =>
        [r.isoDate, `"${r.classLabel}"`, `"${r.subjectLabel}"`, r.total, r.present, r.absent, r.leave].join(","),
      );
      const csv = `${header}\n${rows.join("\n")}\n`;
      if (Platform.OS === "web" && typeof document !== "undefined") {
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `attendance-history-${activeScopeLabel.replace(/\s+/g, "-").toLowerCase()}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        setToastMsg(`Downloaded Excel/CSV history for ${activeScopeLabel}`);
        return;
      }
      await Share.share({ message: csv, title: "Attendance History CSV" }).catch(() => undefined);
      setToastMsg(`Prepared Excel/CSV history for ${activeScopeLabel}`);
      return;
    }

    const lines = filteredRecords
      .map((r) => `${r.isoDate} | ${r.classLabel} | P:${r.present} A:${r.absent} L:${r.leave}`)
      .join("\n");
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const htmlRows = filteredRecords
        .map(
          (r) =>
            `<tr><td>${r.isoDate}</td><td>${r.classLabel}</td><td>${r.subjectLabel}</td><td>${r.present}</td><td>${r.absent}</td><td>${r.leave}</td></tr>`,
        )
        .join("");
      const docHtml = `<!DOCTYPE html><html><head><title>Attendance History</title><style>body{font-family:sans-serif;padding:24px;color:#17172E}h1{color:#080B63}table{width:100%;border-collapse:collapse;margin-top:12px}td,th{border:1px solid #E5E7F5;padding:8px;text-align:left}</style></head><body><h1>${schoolName} — Attendance History</h1><p><strong>${activeScopeLabel}</strong> · ${activeSubjectLabel} · ${customAppliedLabel || rangePreset}</p><table><tr><th>Date</th><th>Class</th><th>Subject</th><th>Present</th><th>Absent</th><th>Leave</th></tr>${htmlRows || '<tr><td colspan="6">No records in selected range</td></tr>'}</table></body></html>`;
      const blob = new Blob([docHtml], { type: "text/html;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const win = window.open(url, "_blank");
      if (win) {
        win.addEventListener("load", () => {
          win.print();
        });
      }
      setToastMsg(`Opened printable PDF history for ${activeScopeLabel}`);
      return;
    }
    await Share.share({
      message: `${schoolName} — Attendance History (${activeScopeLabel})\n${lines || "No records"}`,
      title: "Attendance History PDF Summary",
    }).catch(() => undefined);
    setToastMsg(`Shared PDF history summary for ${activeScopeLabel}`);
  };

  if (staffMode !== "TEACHER") return null;

  const hero = (
    <TeacherPageHeroHeader
      title="Attendance History"
      icon={<CalendarDays size={22} color="#FFFFFF" />}
      onBack={() => router.back()}
    />
  );

  return (
    <ScreenScaffold
      hero={hero}
      overlapOffset={-18}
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

      {/* Top Navigation Tabs Overlapping Hero */}
      <StaggeredSection index={0}>
        <View
          style={[
            styles.tabShell,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabScroll}>
            {(
              [
                {
                  key: "mark",
                  label: t("teacher.markAttendance"),
                  onPress: () => router.replace("/(driver)/teacher-attendance?tab=mark" as Href),
                },
                {
                  key: "reports",
                  label: t("teacher.toolReports"),
                  onPress: () => router.replace("/(driver)/teacher-attendance-reports" as Href),
                },
                {
                  key: "history",
                  label: "History",
                  onPress: () => undefined,
                },
                {
                  key: "settings",
                  label: t("teacher.toolSettings"),
                  onPress: () => router.replace("/(driver)/teacher-attendance-settings" as Href),
                },
              ] as const
            ).map((item) => {
              const active = item.key === "history";
              return (
                <Pressable key={item.key} onPress={item.onPress} style={webNoOutline}>
                  {active ? (
                    <LinearGradient
                      colors={[tokens.primary, tokens.deepPurple]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.tabActiveGrad}
                    >
                      <Text style={styles.tabTextActive}>{item.label}</Text>
                    </LinearGradient>
                  ) : (
                    <View style={styles.tabIdleBtn}>
                      <Text style={[styles.tabTextIdle, { color: tokens.textPrimary }]}>
                        {item.label}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </StaggeredSection>

      {/* Class, Subject & Date Range Filters */}
      <StaggeredSection index={1}>
        <View style={{ gap: 8 }}>
          <View style={styles.selectorRow}>
            <AnimatedScaleTile
              onPress={() => setPickerModal("class")}
              style={[
                styles.selectorPill,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <GraduationCap size={14} color={tokens.primary} />
              <Text style={[styles.selectorText, { color: tokens.textPrimary }]} numberOfLines={1}>
                {activeScopeLabel}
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
              <BookOpen size={14} color={tokens.primary} />
              <Text style={[styles.selectorText, { color: tokens.textPrimary }]} numberOfLines={1}>
                {activeSubjectLabel}
              </Text>
              <ChevronDown size={14} color={tokens.textMuted} />
            </AnimatedScaleTile>

            <AnimatedScaleTile
              onPress={() => setPickerModal("range")}
              style={[
                styles.selectorPill,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Calendar size={14} color={tokens.primary} />
              <Text style={[styles.selectorText, { color: tokens.textPrimary }]} numberOfLines={1}>
                {customAppliedLabel || rangePreset}
              </Text>
              <ChevronDown size={14} color={tokens.textMuted} />
            </AnimatedScaleTile>
          </View>

          {rangePreset === "Custom Date Range" ? (
            <View
              style={[
                styles.customPanel,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.customLabel, { color: tokens.textMuted }]}>From</Text>
                <TextInput
                  value={customStart}
                  onChangeText={setCustomStart}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={tokens.textMuted}
                  style={[
                    styles.customInput,
                    webNoOutline,
                    { borderColor: tokens.surfaceBorder, color: tokens.textPrimary },
                  ]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.customLabel, { color: tokens.textMuted }]}>To</Text>
                <TextInput
                  value={customEnd}
                  onChangeText={setCustomEnd}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={tokens.textMuted}
                  style={[
                    styles.customInput,
                    webNoOutline,
                    { borderColor: tokens.surfaceBorder, color: tokens.textPrimary },
                  ]}
                />
              </View>
              <Pressable
                onPress={() => {
                  setCustomAppliedLabel(`${customStart.slice(5)} – ${customEnd.slice(5)}`);
                  setCurrentPage(1);
                  setToastMsg(`Applied range ${customStart} to ${customEnd}`);
                }}
                style={[styles.customApplyBtn, webNoOutline, { backgroundColor: tokens.deepPurple }]}
              >
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>Apply</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </StaggeredSection>

      {toastMsg ? (
        <View style={[styles.toastBanner, { backgroundColor: tokens.successTintBg }]}>
          <CheckCircle2 size={15} color={tokens.successTintText} />
          <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.successTintText, flex: 1 }}>
            {toastMsg}
          </Text>
        </View>
      ) : null}

      {/* 4 Equal-Width Summary Cards */}
      <StaggeredSection index={2}>
        <View style={styles.summaryGrid}>
          {[
            {
              label: "Total Students",
              value: String(summaryStats.totalStudents),
              icon: <Users size={20} color={tokens.success} />,
              bg: tokens.surfaceCard,
              border: tokens.surfaceBorder,
            },
            {
              label: "Avg. Present",
              value: String(summaryStats.avgPresent),
              icon: <CheckCircle2 size={20} color={tokens.electricBlue} />,
              bg: tokens.surfaceCard,
              border: tokens.surfaceBorder,
            },
            {
              label: "Avg. Absent",
              value: String(summaryStats.avgAbsent),
              icon: <XCircle size={20} color={tokens.pink} />,
              bg: tokens.pinkTintBg,
              border: tokens.pink,
            },
            {
              label: "Avg. Attendance",
              value: summaryStats.avgRate,
              icon: <Calendar size={20} color={tokens.primary} />,
              bg: tokens.surfaceCard,
              border: tokens.surfaceBorder,
            },
          ].map((card) => (
            <View
              key={card.label}
              style={[styles.summaryCard, { backgroundColor: card.bg, borderColor: card.border }]}
            >
              {card.icon}
              <Text style={[styles.summaryVal, { color: tokens.textPrimary }]} numberOfLines={1}>
                {card.value}
              </Text>
              <Text style={[styles.summaryLbl, { color: tokens.textMuted }]} numberOfLines={1}>
                {card.label}
              </Text>
            </View>
          ))}
        </View>
      </StaggeredSection>

      {/* Attendance Records Card (List View + Calendar View + Pagination) */}
      <StaggeredSection index={3}>
        <View
          style={[
            styles.cardBox,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={[styles.recordsHeader, { borderBottomColor: tokens.surfaceBorder }]}>
            <View style={styles.headerLeft}>
              <CalendarRange size={19} color={tokens.primary} />
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Records</Text>
            </View>

            {/* Segmented List View / Calendar Toggle */}
            <View
              style={[
                styles.viewToggleGroup,
                { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Pressable
                onPress={() => {
                  configureSmoothLayout();
                  setViewMode("list");
                }}
                style={webNoOutline}
              >
                {viewMode === "list" ? (
                  <LinearGradient
                    colors={[tokens.primary, tokens.deepPurple]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.toggleActiveGrad}
                  >
                    <List size={13} color="#FFFFFF" />
                    <Text style={styles.toggleActiveText}>List View</Text>
                  </LinearGradient>
                ) : (
                  <View style={styles.toggleIdle}>
                    <List size={13} color={tokens.primary} />
                    <Text style={[styles.toggleIdleText, { color: tokens.textPrimary }]}>
                      List View
                    </Text>
                  </View>
                )}
              </Pressable>

              <Pressable
                onPress={() => {
                  configureSmoothLayout();
                  setViewMode("calendar");
                }}
                style={webNoOutline}
              >
                {viewMode === "calendar" ? (
                  <LinearGradient
                    colors={[tokens.primary, tokens.deepPurple]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.toggleActiveGrad}
                  >
                    <Calendar size={13} color="#FFFFFF" />
                    <Text style={styles.toggleActiveText}>Calendar</Text>
                  </LinearGradient>
                ) : (
                  <View style={styles.toggleIdle}>
                    <Calendar size={13} color={tokens.primary} />
                    <Text style={[styles.toggleIdleText, { color: tokens.textPrimary }]}>
                      Calendar
                    </Text>
                  </View>
                )}
              </Pressable>
            </View>
          </View>

          {viewMode === "list" ? (
            <>
              {pagedRecords.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <CalendarDays size={26} color={tokens.primary} />
                  <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.textPrimary }}>
                    No attendance records in this range
                  </Text>
                  <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
                    Submit daily attendance to populate session history here.
                  </Text>
                  <Pressable
                    onPress={() => router.replace("/(driver)/teacher-attendance?tab=mark" as Href)}
                    style={[styles.openMarkBtn, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                      {t("teacher.markAttendance")}
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View>
                  {pagedRecords.map((rec, idx) => (
                    <Pressable
                      key={rec.id}
                      onPress={() => setSelectedRecord(rec)}
                      style={[
                        styles.historyRow,
                        webNoOutline,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: tokens.surfaceBorder },
                      ]}
                    >
                      <View style={styles.rowLeft}>
                        <View style={[styles.dateBadge, { backgroundColor: tokens.lavenderBg }]}>
                          <Text style={[styles.dateDay, { color: tokens.textPrimary }]}>
                            {rec.day}
                          </Text>
                          <Text style={[styles.dateMonth, { color: tokens.textMuted }]}>
                            {rec.month}
                          </Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text
                            style={[styles.rowClass, { color: tokens.textPrimary }]}
                            numberOfLines={1}
                          >
                            {rec.classLabel}
                          </Text>
                          <Text
                            style={[styles.rowSubj, { color: tokens.textMuted }]}
                            numberOfLines={1}
                          >
                            {rec.subjectLabel}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.rowCounts}>
                        <View style={[styles.statMiniBox, { backgroundColor: tokens.successTintBg }]}>
                          <Text style={[styles.statMiniLbl, { color: tokens.successTintText }]}>
                            Present
                          </Text>
                          <Text style={[styles.statMiniNum, { color: tokens.textPrimary }]}>
                            {rec.present}
                          </Text>
                        </View>
                        <View style={[styles.statMiniBox, { backgroundColor: tokens.pinkTintBg }]}>
                          <Text style={[styles.statMiniLbl, { color: tokens.pinkTintText }]}>
                            Absent
                          </Text>
                          <Text style={[styles.statMiniNum, { color: tokens.textPrimary }]}>
                            {rec.absent}
                          </Text>
                        </View>
                        <View style={[styles.statMiniBox, { backgroundColor: tokens.lavenderBg }]}>
                          <Text style={[styles.statMiniLbl, { color: tokens.primary }]}>Leave</Text>
                          <Text style={[styles.statMiniNum, { color: tokens.textPrimary }]}>
                            {rec.leave}
                          </Text>
                        </View>
                        <ChevronRight size={16} color={tokens.textMuted} />
                      </View>
                    </Pressable>
                  ))}

                  {/* Pagination Footer */}
                  <View style={[styles.paginationRow, { borderTopColor: tokens.surfaceBorder }]}>
                    <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
                      Showing {(safePage - 1) * PAGE_SIZE + 1} –{" "}
                      {Math.min(safePage * PAGE_SIZE, filteredRecords.length)} of{" "}
                      {filteredRecords.length} records
                    </Text>

                    <View style={styles.pageBtns}>
                      <Pressable
                        disabled={safePage <= 1}
                        onPress={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        style={[
                          styles.pageBtn,
                          webNoOutline,
                          {
                            backgroundColor: tokens.surfaceElevated,
                            borderColor: tokens.surfaceBorder,
                            opacity: safePage <= 1 ? 0.4 : 1,
                          },
                        ]}
                      >
                        <ChevronLeft size={15} color={tokens.textPrimary} />
                      </Pressable>

                      {Array.from({ length: totalPages }).map((_, i) => {
                        const p = i + 1;
                        const active = p === safePage;
                        return (
                          <Pressable
                            key={p}
                            onPress={() => setCurrentPage(p)}
                            style={[
                              styles.pageBtn,
                              webNoOutline,
                              {
                                backgroundColor: active ? tokens.primary : tokens.surfaceElevated,
                                borderColor: active ? tokens.primary : tokens.surfaceBorder,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                fontSize: 12,
                                fontWeight: "700",
                                color: active ? "#FFFFFF" : tokens.textPrimary,
                              }}
                            >
                              {p}
                            </Text>
                          </Pressable>
                        );
                      })}

                      <Pressable
                        disabled={safePage >= totalPages}
                        onPress={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        style={[
                          styles.pageBtn,
                          webNoOutline,
                          {
                            backgroundColor: tokens.surfaceElevated,
                            borderColor: tokens.surfaceBorder,
                            opacity: safePage >= totalPages ? 0.4 : 1,
                          },
                        ]}
                      >
                        <ChevronRight size={15} color={tokens.textPrimary} />
                      </Pressable>
                    </View>
                  </View>
                </View>
              )}
            </>
          ) : (
            /* Calendar View Panel */
            <View style={{ gap: 10, paddingTop: 4 }}>
              <View style={styles.calHeader}>
                <Pressable
                  onPress={() =>
                    setCalendarCursor((c) =>
                      c.month === 0
                        ? { year: c.year - 1, month: 11 }
                        : { year: c.year, month: c.month - 1 },
                    )
                  }
                  style={[styles.calNavBtn, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
                >
                  <ChevronLeft size={16} color={tokens.primary} />
                </Pressable>
                <Text style={{ fontSize: 14, fontWeight: "800", color: tokens.textPrimary }}>
                  {calendarModel.monthTitle}
                </Text>
                <Pressable
                  onPress={() =>
                    setCalendarCursor((c) =>
                      c.month === 11
                        ? { year: c.year + 1, month: 0 }
                        : { year: c.year, month: c.month + 1 },
                    )
                  }
                  style={[styles.calNavBtn, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
                >
                  <ChevronRight size={16} color={tokens.primary} />
                </Pressable>
              </View>

              <View style={styles.calWeekRow}>
                {["S", "M", "T", "W", "T", "F", "S"].map((lbl, idx) => (
                  <Text
                    key={`${lbl}-${idx}`}
                    style={[styles.calWeekday, { color: tokens.textMuted }]}
                  >
                    {lbl}
                  </Text>
                ))}
              </View>

              <View style={styles.calGrid}>
                {calendarModel.cells.map((cell) => {
                  if (!cell.dayNum || !cell.isoDate) {
                    return <View key={cell.key} style={styles.calCell} />;
                  }
                  const hasData = cell.dayRecords.length > 0;
                  const isSelected = selectedCalendarIso === cell.isoDate;
                  return (
                    <Pressable
                      key={cell.key}
                      disabled={!hasData}
                      onPress={() => {
                        setSelectedCalendarIso(cell.isoDate);
                        const first = cell.dayRecords[0];
                        if (first) {
                          setToastMsg(
                            `${first.day} ${first.month}: ${first.present} Present, ${first.absent} Absent`,
                          );
                        }
                      }}
                      style={[
                        styles.calCell,
                        webNoOutline,
                        hasData && {
                          backgroundColor: isSelected ? tokens.primary : tokens.lavenderBg,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: hasData ? "700" : "500",
                          color: isSelected
                            ? "#FFFFFF"
                            : hasData
                              ? tokens.textPrimary
                              : tokens.textMuted,
                          opacity: hasData ? 1 : 0.48,
                        }}
                      >
                        {cell.dayNum}
                      </Text>
                      {hasData ? (
                        <View
                          style={[
                            styles.calDot,
                            { backgroundColor: isSelected ? "#FFFFFF" : tokens.success },
                          ]}
                        />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </View>
      </StaggeredSection>

      {/* Bottom Export Actions (2 Equal Cards) */}
      <StaggeredSection index={4}>
        <View style={styles.exportRow}>
          <View style={{ flex: 1 }}>
            <AnimatedScaleTile
              onPress={() => void handleExport("excel")}
              style={[
                styles.exportCard,
                { backgroundColor: tokens.successTintBg, borderColor: tokens.success },
              ]}
            >
              <Download size={20} color={tokens.success} />
              <Text style={[styles.exportText, { color: tokens.textPrimary }]}>
                Download History (Excel)
              </Text>
            </AnimatedScaleTile>
          </View>

          <View style={{ flex: 1 }}>
            <AnimatedScaleTile
              onPress={() => void handleExport("pdf")}
              style={[
                styles.exportCard,
                { backgroundColor: tokens.pinkTintBg, borderColor: tokens.pink },
              ]}
            >
              <FileText size={20} color={tokens.pink} />
              <Text style={[styles.exportText, { color: tokens.textPrimary }]}>
                Download History (PDF)
              </Text>
            </AnimatedScaleTile>
          </View>
        </View>
      </StaggeredSection>

      {/* Filter Modal */}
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
            <View style={styles.cardHeader}>
              <Text style={{ fontSize: 17, fontWeight: "800", color: tokens.textPrimary }}>
                {pickerModal === "class"
                  ? "Select Class"
                  : pickerModal === "subject"
                    ? "Select Subject"
                    : "Select Date Range"}
              </Text>
              <Pressable onPress={() => setPickerModal(null)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            {pickerModal === "class" ? (
              <View style={{ gap: 8 }}>
                {[
                  { key: "ALL", label: "All Classes" },
                  ...sectionOptions.map((s) => ({
                    key: s.key,
                    label: formatShortClassLabel(s.className, s.sectionName),
                  })),
                ].map((opt) => {
                  const active = selectedSectionKey === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => {
                        setSelectedSectionKey(opt.key);
                        setCurrentPage(1);
                        setPickerModal(null);
                        setToastMsg(`Loaded history for ${opt.label}`);
                      }}
                      style={[
                        styles.modalOpt,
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
                        {opt.label}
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
                        setCurrentPage(1);
                        setPickerModal(null);
                        setToastMsg(`Filtered by ${sub === "ALL" ? "All Subjects" : sub}`);
                      }}
                      style={[
                        styles.modalOpt,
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
                        {sub === "ALL" ? "All Subjects" : sub}
                      </Text>
                      {active ? <Check size={16} color={tokens.primary} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {pickerModal === "range" ? (
              <View style={{ gap: 8 }}>
                {DATE_RANGE_OPTIONS.map((rng) => {
                  const active = rangePreset === rng;
                  return (
                    <Pressable
                      key={rng}
                      onPress={() => {
                        setRangePreset(rng);
                        if (rng !== "Custom Date Range") {
                          setCustomAppliedLabel(null);
                          setToastMsg(`Showing ${rng}`);
                        }
                        setCurrentPage(1);
                        setPickerModal(null);
                      }}
                      style={[
                        styles.modalOpt,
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
                        {rng}
                      </Text>
                      {active ? <Check size={16} color={tokens.primary} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Session Detail Modal */}
      <Modal
        visible={Boolean(selectedRecord)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedRecord(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.cardHeader}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 17, fontWeight: "800", color: tokens.textPrimary }}>
                  {selectedRecord?.classLabel}
                </Text>
                <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                  {selectedRecord?.isoDate} · {selectedRecord?.subjectLabel}
                </Text>
              </View>
              <Pressable onPress={() => setSelectedRecord(null)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            <View style={styles.detailStatsRow}>
              <View style={[styles.detailPill, { backgroundColor: tokens.successTintBg }]}>
                <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.successTintText }}>
                  Present: {selectedRecord?.present ?? 0}
                </Text>
              </View>
              <View style={[styles.detailPill, { backgroundColor: tokens.pinkTintBg }]}>
                <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.pinkTintText }}>
                  Absent: {selectedRecord?.absent ?? 0}
                </Text>
              </View>
              <View style={[styles.detailPill, { backgroundColor: tokens.lavenderBg }]}>
                <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primary }}>
                  Leave: {selectedRecord?.leave ?? 0}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={() => {
                const secKey = selectedRecord?.sectionKey;
                setSelectedRecord(null);
                router.replace(
                  `/(driver)/teacher-attendance?tab=mark${secKey ? `&section=${encodeURIComponent(secKey)}` : ""}` as Href,
                );
              }}
              style={webNoOutline}
            >
              <LinearGradient
                colors={[tokens.primary, tokens.deepPurple]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.editSessionBtn}
              >
                <Text style={{ fontSize: 13.5, fontWeight: "800", color: "#FFFFFF" }}>
                  Edit Attendance Register
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  tabShell: {
    position: "relative",
    zIndex: 30,
    borderRadius: 18,
    borderWidth: 1,
    padding: 4,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 6,
  },
  tabScroll: { flexDirection: "row", alignItems: "center", gap: 4 },
  tabActiveGrad: { borderRadius: 13, paddingHorizontal: 14, paddingVertical: 8 },
  tabTextActive: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
  tabIdleBtn: { borderRadius: 13, paddingHorizontal: 11, paddingVertical: 8 },
  tabTextIdle: { fontSize: 12, fontWeight: "700" },
  selectorRow: { flexDirection: "row", gap: 6 },
  selectorPill: {
    flex: 1,
    minHeight: 40,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  selectorText: { flex: 1, fontSize: 11.5, fontWeight: "700" },
  customPanel: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  customLabel: { fontSize: 11, fontWeight: "700", marginBottom: 4 },
  customInput: {
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 8,
    fontSize: 12,
    fontWeight: "600",
  },
  customApplyBtn: {
    height: 36,
    borderRadius: 10,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  toastBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  summaryGrid: { flexDirection: "row", gap: 7 },
  summaryCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    shadowColor: "#080B63",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 3,
  },
  summaryVal: { fontSize: 17, fontWeight: "800", marginTop: 2 },
  summaryLbl: { fontSize: 10.5, fontWeight: "600", textAlign: "center" },
  cardBox: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 14,
    gap: 10,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 4,
  },
  recordsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 7, flex: 1 },
  cardTitle: { fontSize: 15, fontWeight: "800" },
  viewToggleGroup: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 2,
  },
  toggleActiveGrad: {
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  toggleActiveText: { fontSize: 11.5, fontWeight: "700", color: "#FFFFFF" },
  toggleIdle: {
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  toggleIdleText: { fontSize: 11.5, fontWeight: "700" },
  emptyWrap: { paddingVertical: 26, alignItems: "center", gap: 8 },
  openMarkBtn: { borderRadius: RADII.pill, paddingHorizontal: 14, paddingVertical: 8, marginTop: 4 },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 10,
  },
  rowLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 9, minWidth: 0 },
  dateBadge: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  dateDay: { fontSize: 13.5, fontWeight: "800", lineHeight: 15 },
  dateMonth: { fontSize: 10.5, fontWeight: "600", lineHeight: 12 },
  rowClass: { fontSize: 13, fontWeight: "700" },
  rowSubj: { fontSize: 11.5, fontWeight: "500", marginTop: 1 },
  rowCounts: { flexDirection: "row", alignItems: "center", gap: 4 },
  statMiniBox: {
    minWidth: 40,
    borderRadius: 9,
    paddingHorizontal: 5,
    paddingVertical: 4,
    alignItems: "center",
  },
  statMiniLbl: { fontSize: 9.5, fontWeight: "700" },
  statMiniNum: { fontSize: 12.5, fontWeight: "800" },
  paginationRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  pageBtns: { flexDirection: "row", alignItems: "center", gap: 4 },
  pageBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  calHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  calNavBtn: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  calWeekRow: { flexDirection: "row" },
  calWeekday: { flex: 1, textAlign: "center", fontSize: 11, fontWeight: "700" },
  calGrid: { flexDirection: "row", flexWrap: "wrap" },
  calCell: {
    width: "14.285%",
    aspectRatio: 1.05,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 2,
  },
  calDot: { width: 4, height: 4, borderRadius: 2, marginTop: 2 },
  exportRow: { flexDirection: "row", gap: 8 },
  exportCard: {
    minHeight: 54,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  exportText: { fontSize: 12, fontWeight: "700", flexShrink: 1 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.45)", justifyContent: "flex-end" },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: SPACING.lg,
    gap: 14,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  modalOpt: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  detailStatsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  detailPill: { borderRadius: RADII.pill, paddingHorizontal: 12, paddingVertical: 6 },
  editSessionBtn: {
    minHeight: 46,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
});
