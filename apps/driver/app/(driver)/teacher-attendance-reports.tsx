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
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient as SvgLinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  FileText,
  GraduationCap,
  Share2,
  Table2,
  TrendingUp,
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

type TrendRangeOption = "Last 7 Days" | "Last 14 Days" | "This Month";

const DATE_RANGE_OPTIONS: DateRangePreset[] = [
  "Today",
  "This Week",
  "Last 7 Days",
  "This Month",
  "Last Month",
  "Custom Date Range",
];

const OVERVIEW_RANGE_OPTIONS: DateRangePreset[] = [
  "This Month",
  "Last Month",
  "This Week",
  "Today",
];

const TREND_RANGE_OPTIONS: TrendRangeOption[] = ["Last 7 Days", "Last 14 Days", "This Month"];

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function formatShortClassLabel(className: string, sectionName: string): string {
  return /^class\b/i.test(className)
    ? `${className} – ${sectionName}`
    : `Class ${className} – ${sectionName}`;
}

function formatShortDay(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate.slice(5);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

function buildPastDateLabels(endIso: string, count: number): string[] {
  const end = new Date(`${endIso}T12:00:00Z`);
  const validEnd = Number.isNaN(end.getTime()) ? new Date() : end;
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(validEnd.getTime());
    d.setUTCDate(d.getUTCDate() - i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

export default function TeacherAttendanceReportsScreen() {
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
  const [overviewRange, setOverviewRange] = useState<DateRangePreset>("This Month");
  const [trendRange, setTrendRange] = useState<TrendRangeOption>("Last 7 Days");
  const [customStart, setCustomStart] = useState<string>(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [customAppliedLabel, setCustomAppliedLabel] = useState<string | null>(null);
  const [activePointIdx, setActivePointIdx] = useState<number>(6);
  const [pickerModal, setPickerModal] = useState<
    "class" | "subject" | "range" | "overviewRange" | "trendRange" | null
  >(null);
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

  // Real summary metrics computed from matching roster & recorded attendance sessions
  const summary = useMemo(() => {
    const scopedStudents = activeSection
      ? roster.filter(
          (s) =>
            s.className === activeSection.className &&
            (s.sectionName || "A") === activeSection.sectionName,
        )
      : roster;

    const scopedSessions = activeSection
      ? sessions.filter(
          (s) =>
            s.className === activeSection.className &&
            (s.sectionName || "A") === activeSection.sectionName,
        )
      : sessions;

    const total = scopedStudents.length;
    let present = 0;
    let absent = 0;
    let leave = 0;
    for (const sess of scopedSessions) {
      present += sess.presentCount ?? 0;
      absent += sess.absentCount ?? 0;
      leave += (sess.leaveCount ?? 0) + (sess.lateCount ?? 0);
    }

    const effectiveTotal = Math.max(total, present + absent + leave);
    const denom = present + absent;
    const presentPct = denom > 0 ? Number(((present / denom) * 100).toFixed(1)) : 0;
    const absentPct = denom > 0 ? Number((100 - presentPct).toFixed(1)) : 0;
    const leavePct = effectiveTotal > 0 ? Number(((leave / effectiveTotal) * 100).toFixed(1)) : 0;

    return {
      total: effectiveTotal,
      present,
      absent,
      leave,
      presentPct,
      absentPct,
      leavePct,
      hasSession: scopedSessions.length > 0,
    };
  }, [activeSection, roster, sessions]);

  // Build 7-point Attendance Trend points from recorded sessions + end date
  const trendData = useMemo(() => {
    const endDate = portal?.attendanceDate || new Date().toISOString().slice(0, 10);
    const dates = buildPastDateLabels(endDate, 7);
    const baseRate = summary.hasSession ? summary.presentPct : 0;
    const points = dates.map((iso) => {
      const matching = sessions.filter((s) => {
        if (s.attendanceDate !== iso) return false;
        if (!activeSection) return true;
        return (
          s.className === activeSection.className &&
          (s.sectionName || "A") === activeSection.sectionName
        );
      });
      if (matching.length > 0) {
        let p = 0;
        let a = 0;
        for (const m of matching) {
          p += m.presentCount ?? 0;
          a += m.absentCount ?? 0;
        }
        const denom = p + a;
        return {
          iso,
          label: formatShortDay(iso),
          rate: denom > 0 ? Number(((p / denom) * 100).toFixed(1)) : 0,
          recorded: true,
        };
      }
      return {
        iso,
        label: formatShortDay(iso),
        rate: baseRate,
        recorded: false,
      };
    });

    const minVal = Math.min(...points.map((pt) => pt.rate));
    const useHighScale = minVal >= 80 && summary.hasSession;
    const axisMin = useHighScale ? 80 : 0;
    const ticks = useHighScale ? [100, 95, 90, 85, 80] : [100, 75, 50, 25, 0];

    return { points, axisMin, ticks };
  }, [activeSection, portal?.attendanceDate, sessions, summary.hasSession, summary.presentPct]);

  // Donut Chart geometry (r = 46, circ = 2 * pi * 46 = 289.03)
  const circ = 289.03;
  const presentLen = (summary.presentPct / 100) * circ;
  const absentLen = (summary.absentPct / 100) * circ;
  const presentDashOffset = circ - presentLen;
  const absentDashOffset = circ - (presentLen + absentLen);

  // Trend SVG geometry
  const startX = 48;
  const endX = 320;
  const topY = 22;
  const bottomY = 134;
  const stepX =
    trendData.points.length > 1 ? (endX - startX) / (trendData.points.length - 1) : 0;
  const chartPoints = trendData.points.map((pt, i) => {
    const x = startX + i * stepX;
    const span = 100 - trendData.axisMin;
    const clamped = Math.max(trendData.axisMin, Math.min(100, pt.rate));
    const y = bottomY - ((clamped - trendData.axisMin) / span) * (bottomY - topY);
    return { ...pt, x, y };
  });

  const linePath = chartPoints
    .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const areaPath =
    chartPoints.length > 0
      ? `${linePath} L ${chartPoints[chartPoints.length - 1]!.x.toFixed(1)} ${bottomY} L ${chartPoints[0]!.x.toFixed(1)} ${bottomY} Z`
      : "";

  const activeScopeLabel = activeSection
    ? formatShortClassLabel(activeSection.className, activeSection.sectionName)
    : "All Classes";
  const activeSubjectLabel = selectedSubject === "ALL" ? "All Subjects" : selectedSubject;
  const schoolName = portal?.schoolInfo?.name || school?.name || "ScholoNix";

  const buildCsvReport = (): string => {
    const header = [
      "School",
      "Class",
      "Subject",
      "Range",
      "Total Students",
      "Present",
      "Absent",
      "Leave",
      "Attendance Rate (%)",
    ].join(",");
    const row = [
      `"${schoolName.replace(/"/g, '""')}"`,
      `"${activeScopeLabel}"`,
      `"${activeSubjectLabel}"`,
      `"${customAppliedLabel || rangePreset}"`,
      summary.total,
      summary.present,
      summary.absent,
      summary.leave,
      summary.presentPct.toFixed(1),
    ].join(",");
    return `${header}\n${row}\n`;
  };

  const buildTextSummary = () =>
    [
      `${schoolName} — Attendance Report`,
      `Class: ${activeScopeLabel} | Subject: ${activeSubjectLabel}`,
      `Period: ${customAppliedLabel || rangePreset}`,
      `Total Students: ${summary.total}`,
      `Present: ${summary.present} (${summary.presentPct.toFixed(1)}%)`,
      `Absent: ${summary.absent} (${summary.absentPct.toFixed(1)}%)`,
      `Leave: ${summary.leave} (${summary.leavePct.toFixed(1)}%)`,
    ].join("\n");

  const handleExport = async (kind: "pdf" | "excel" | "share") => {
    if (kind === "excel") {
      const csv = buildCsvReport();
      if (Platform.OS === "web" && typeof document !== "undefined") {
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `attendance-report-${activeScopeLabel.replace(/\s+/g, "-").toLowerCase()}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        setToastMsg(`Downloaded Excel/CSV report for ${activeScopeLabel}`);
        return;
      }
      await Share.share({ message: csv, title: "Attendance Report CSV" }).catch(() => undefined);
      setToastMsg(`Prepared Excel/CSV report for ${activeScopeLabel}`);
      return;
    }

    if (kind === "pdf") {
      const reportText = buildTextSummary();
      if (Platform.OS === "web" && typeof window !== "undefined") {
        const htmlDoc = `<!DOCTYPE html><html><head><title>Attendance Report</title><style>body{font-family:sans-serif;padding:28px;color:#17172E}h1{color:#4920B8}table{width:100%;border-collapse:collapse;margin-top:16px}td,th{border:1px solid #E5E7F5;padding:10px;text-align:left}</style></head><body><h1>${schoolName} — Attendance Report</h1><p><strong>${activeScopeLabel}</strong> · ${activeSubjectLabel} · ${customAppliedLabel || rangePreset}</p><table><tr><th>Total</th><th>Present</th><th>Absent</th><th>Leave</th><th>Rate</th></tr><tr><td>${summary.total}</td><td>${summary.present} (${summary.presentPct.toFixed(1)}%)</td><td>${summary.absent} (${summary.absentPct.toFixed(1)}%)</td><td>${summary.leave} (${summary.leavePct.toFixed(1)}%)</td><td>${summary.presentPct.toFixed(1)}%</td></tr></table></body></html>`;
        const blob = new Blob([htmlDoc], { type: "text/html;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const win = window.open(url, "_blank");
        if (win) {
          win.addEventListener("load", () => {
            win.print();
          });
        }
        setToastMsg(`Opened printable PDF report for ${activeScopeLabel}`);
        return;
      }
      await Share.share({ message: reportText, title: "Attendance Report" }).catch(() => undefined);
      setToastMsg(`Shared attendance PDF summary for ${activeScopeLabel}`);
      return;
    }

    const msg = buildTextSummary();
    await Share.share({ message: msg, title: "Attendance Report" }).catch(() => undefined);
    setToastMsg(`Shared report for ${activeScopeLabel}`);
  };

  if (staffMode !== "TEACHER") return null;

  const hero = (
    <TeacherPageHeroHeader
      title="Attendance Reports"
      icon={<BarChart3 size={22} color="#FFFFFF" />}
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
                  onPress: () => undefined,
                },
                {
                  key: "history",
                  label: "History",
                  onPress: () => router.replace("/(driver)/teacher-attendance-history" as Href),
                },
                {
                  key: "settings",
                  label: t("teacher.toolSettings"),
                  onPress: () => router.replace("/(driver)/teacher-attendance-settings" as Href),
                },
              ] as const
            ).map((item) => {
              const active = item.key === "reports";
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

      {/* Class, Subject and Date Range Selectors */}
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
              value: String(summary.total),
              icon: <Users size={20} color={tokens.success} />,
              bg: tokens.surfaceCard,
              border: tokens.surfaceBorder,
            },
            {
              label: t("campus.present"),
              value: String(summary.present),
              icon: <CheckCircle2 size={20} color={tokens.electricBlue} />,
              bg: tokens.surfaceCard,
              border: tokens.surfaceBorder,
            },
            {
              label: t("campus.absent"),
              value: String(summary.absent),
              icon: <XCircle size={20} color={tokens.pink} />,
              bg: tokens.pinkTintBg,
              border: tokens.pink,
            },
            {
              label: "Leave",
              value: String(summary.leave),
              icon: <Calendar size={20} color={tokens.primary} />,
              bg: tokens.surfaceCard,
              border: tokens.surfaceBorder,
            },
          ].map((card) => (
            <View
              key={card.label}
              style={[
                styles.summaryCard,
                { backgroundColor: card.bg, borderColor: card.border },
              ]}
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

      {/* Attendance Overview Card (Circular Progress + Breakdown) */}
      <StaggeredSection index={3}>
        <View
          style={[
            styles.cardBox,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.cardHeader}>
            <View style={styles.headerLeft}>
              <TrendingUp size={19} color={tokens.primary} />
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Attendance Overview
              </Text>
            </View>
            <Pressable
              onPress={() => setPickerModal("overviewRange")}
              style={[
                styles.cardRangePill,
                webNoOutline,
                { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                {overviewRange}
              </Text>
              <ChevronDown size={13} color={tokens.primary} />
            </Pressable>
          </View>

          <View style={styles.overviewBody}>
            <View style={styles.donutWrap}>
              <Svg
                width={116}
                height={116}
                viewBox="0 0 112 112"
                style={{ transform: [{ rotate: "-90deg" }] }}
              >
                <Circle
                  cx={56}
                  cy={56}
                  r={46}
                  fill="none"
                  stroke={tokens.lavenderBg}
                  strokeWidth={10}
                />
                {absentLen > 0 ? (
                  <Circle
                    cx={56}
                    cy={56}
                    r={46}
                    fill="none"
                    stroke={tokens.pink}
                    strokeWidth={10}
                    strokeLinecap="round"
                    strokeDasharray={`${circ}`}
                    strokeDashoffset={absentDashOffset}
                  />
                ) : null}
                {presentLen > 0 ? (
                  <Circle
                    cx={56}
                    cy={56}
                    r={46}
                    fill="none"
                    stroke={tokens.success}
                    strokeWidth={10}
                    strokeLinecap="round"
                    strokeDasharray={`${circ}`}
                    strokeDashoffset={presentDashOffset}
                  />
                ) : null}
              </Svg>
              <View style={styles.donutCenter}>
                <Text style={[styles.donutPct, { color: tokens.textPrimary }]}>
                  {summary.presentPct.toFixed(1)}%
                </Text>
                <Text style={[styles.donutSub, { color: tokens.textMuted }]}>Attendance Rate</Text>
              </View>
            </View>

            <View style={[styles.breakdownCol, { borderLeftColor: tokens.surfaceBorder }]}>
              {[
                {
                  label: t("campus.present"),
                  dot: tokens.success,
                  val: `${summary.present} (${summary.presentPct.toFixed(1)}%)`,
                },
                {
                  label: t("campus.absent"),
                  dot: tokens.pink,
                  val: `${summary.absent} (${summary.absentPct.toFixed(1)}%)`,
                },
                {
                  label: "Leave",
                  dot: tokens.primary,
                  val: `${summary.leave} (${summary.leavePct.toFixed(1)}%)`,
                },
              ].map((row, idx) => (
                <View
                  key={row.label}
                  style={[
                    styles.breakdownRow,
                    idx > 0 && { borderTopWidth: 1, borderTopColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={styles.dotLabel}>
                    <View style={[styles.dot, { backgroundColor: row.dot }]} />
                    <Text style={{ fontSize: 12, color: tokens.textPrimary }}>{row.label}</Text>
                  </View>
                  <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                    {row.val}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      </StaggeredSection>

      {/* Attendance Trend Card (Interactive Line + Area Chart) */}
      <StaggeredSection index={4}>
        <View
          style={[
            styles.cardBox,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.cardHeader}>
            <View style={styles.headerLeft}>
              <BarChart3 size={19} color={tokens.primary} />
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Attendance Trend
              </Text>
            </View>
            <Pressable
              onPress={() => setPickerModal("trendRange")}
              style={[
                styles.cardRangePill,
                webNoOutline,
                { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                {trendRange}
              </Text>
              <ChevronDown size={13} color={tokens.primary} />
            </Pressable>
          </View>

          <View style={styles.chartWrap}>
            <Svg width="100%" height={170} viewBox="0 0 340 165">
              <Defs>
                <SvgLinearGradient id="trendAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0%" stopColor={tokens.primary} stopOpacity={0.28} />
                  <Stop offset="100%" stopColor={tokens.primary} stopOpacity={0.02} />
                </SvgLinearGradient>
              </Defs>

              {/* Y-axis Gridlines */}
              {trendData.ticks.map((tick, idx) => {
                const y = topY + (idx / (trendData.ticks.length - 1)) * (bottomY - topY);
                return (
                  <React.Fragment key={tick}>
                    <Line
                      x1={36}
                      y1={y}
                      x2={332}
                      y2={y}
                      stroke={tokens.surfaceBorder}
                      strokeWidth={1}
                    />
                    <SvgText
                      x={30}
                      y={y + 3}
                      textAnchor="end"
                      fontSize={9.5}
                      fill={tokens.textMuted}
                    >
                      {tick}%
                    </SvgText>
                  </React.Fragment>
                );
              })}

              {/* Vertical point guide lines */}
              {chartPoints.map((p) => (
                <Line
                  key={`v-${p.iso}`}
                  x1={p.x}
                  y1={topY}
                  x2={p.x}
                  y2={bottomY}
                  stroke={tokens.surfaceBorder}
                  strokeWidth={0.75}
                  opacity={0.7}
                />
              ))}

              {/* Area + Stroke */}
              {areaPath ? <Path d={areaPath} fill="url(#trendAreaGrad)" /> : null}
              {linePath ? (
                <Path
                  d={linePath}
                  fill="none"
                  stroke={tokens.primary}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}

              {/* Data Points + Labels */}
              {chartPoints.map((p, i) => {
                const isActive = i === activePointIdx;
                return (
                  <React.Fragment key={p.iso}>
                    <SvgText
                      x={p.x}
                      y={152}
                      textAnchor="middle"
                      fontSize={9.5}
                      fontWeight={isActive ? "700" : "500"}
                      fill={isActive ? tokens.textPrimary : tokens.textMuted}
                    >
                      {p.label}
                    </SvgText>

                    {isActive ? (
                      <>
                        <Rect
                          x={p.x - 22}
                          y={Math.max(2, p.y - 26)}
                          width={44}
                          height={18}
                          rx={6}
                          fill={tokens.deepPurple}
                        />
                        <SvgText
                          x={p.x}
                          y={Math.max(14, p.y - 14)}
                          textAnchor="middle"
                          fontSize={9.5}
                          fontWeight="700"
                          fill="#FFFFFF"
                        >
                          {p.rate.toFixed(1)}%
                        </SvgText>
                        <Circle
                          cx={p.x}
                          cy={p.y}
                          r={5}
                          fill="#FFFFFF"
                          stroke={tokens.primary}
                          strokeWidth={3}
                        />
                      </>
                    ) : (
                      <>
                        <SvgText
                          x={p.x}
                          y={Math.max(12, p.y - 9)}
                          textAnchor="middle"
                          fontSize={9}
                          fontWeight="600"
                          fill={tokens.textPrimary}
                        >
                          {p.rate.toFixed(0)}%
                        </SvgText>
                        <Circle
                          cx={p.x}
                          cy={p.y}
                          r={3.5}
                          fill="#FFFFFF"
                          stroke={tokens.primary}
                          strokeWidth={2}
                        />
                      </>
                    )}
                  </React.Fragment>
                );
              })}
            </Svg>

            {/* Interactive Touch Overlay Strip for Chart Points */}
            <View style={styles.pointHitRow}>
              {chartPoints.map((pt, i) => (
                <Pressable
                  key={`hit-${pt.iso}`}
                  onPress={() => {
                    setActivePointIdx(i);
                    setToastMsg(
                      `${pt.label}: ${pt.rate.toFixed(1)}% attendance${pt.recorded ? "" : " (session baseline)"}`,
                    );
                  }}
                  accessibilityLabel={`Inspect ${pt.label} attendance`}
                  style={[styles.pointHitZone, webNoOutline]}
                />
              ))}
            </View>
          </View>
        </View>
      </StaggeredSection>

      {/* Report Export Section (3 Equally Sized Action Cards) */}
      <StaggeredSection index={5}>
        <View style={styles.exportRow}>
          <View style={{ flex: 1 }}>
            <AnimatedScaleTile
              onPress={() => void handleExport("pdf")}
              style={[
                styles.exportCard,
                { backgroundColor: tokens.pinkTintBg, borderColor: tokens.pink },
              ]}
            >
              <FileText size={23} color={tokens.pink} />
              <Text style={[styles.exportLabel, { color: tokens.textPrimary }]}>
                Download Report (PDF)
              </Text>
            </AnimatedScaleTile>
          </View>

          <View style={{ flex: 1 }}>
            <AnimatedScaleTile
              onPress={() => void handleExport("excel")}
              style={[
                styles.exportCard,
                { backgroundColor: tokens.successTintBg, borderColor: tokens.success },
              ]}
            >
              <Table2 size={23} color={tokens.success} />
              <Text style={[styles.exportLabel, { color: tokens.textPrimary }]}>
                Download Report (Excel)
              </Text>
            </AnimatedScaleTile>
          </View>

          <View style={{ flex: 1 }}>
            <AnimatedScaleTile
              onPress={() => void handleExport("share")}
              style={[
                styles.exportCard,
                { backgroundColor: tokens.lavenderBg, borderColor: tokens.primary },
              ]}
            >
              <Share2 size={23} color={tokens.primary} />
              <Text style={[styles.exportLabel, { color: tokens.textPrimary }]}>
                Share Report
              </Text>
            </AnimatedScaleTile>
          </View>
        </View>
      </StaggeredSection>

      {/* Shared Picker Modal */}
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
                {[{ key: "ALL", label: "All Classes" }, ...sectionOptions.map((s) => ({ key: s.key, label: formatShortClassLabel(s.className, s.sectionName) }))].map(
                  (opt) => {
                    const active = selectedSectionKey === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        onPress={() => {
                          setSelectedSectionKey(opt.key);
                          setPickerModal(null);
                          setToastMsg(`Loaded reports for ${opt.label}`);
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
                  },
                )}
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
                          if (OVERVIEW_RANGE_OPTIONS.includes(rng)) setOverviewRange(rng);
                          setToastMsg(`Showing ${rng}`);
                        }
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

            {pickerModal === "overviewRange" ? (
              <View style={{ gap: 8 }}>
                {OVERVIEW_RANGE_OPTIONS.map((rng) => {
                  const active = overviewRange === rng;
                  return (
                    <Pressable
                      key={rng}
                      onPress={() => {
                        setOverviewRange(rng);
                        setRangePreset(rng);
                        setCustomAppliedLabel(null);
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

            {pickerModal === "trendRange" ? (
              <View style={{ gap: 8 }}>
                {TREND_RANGE_OPTIONS.map((rng) => {
                  const active = trendRange === rng;
                  return (
                    <Pressable
                      key={rng}
                      onPress={() => {
                        setTrendRange(rng);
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
    shadowColor: "#4920B8",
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
    shadowColor: "#4920B8",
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
    padding: 16,
    gap: 14,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 4,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
  cardTitle: { fontSize: 15, fontWeight: "800" },
  cardRangePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  overviewBody: { flexDirection: "row", alignItems: "center", gap: 12 },
  donutWrap: {
    width: 116,
    height: 116,
    alignItems: "center",
    justifyContent: "center",
  },
  donutCenter: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  donutPct: { fontSize: 19, fontWeight: "800" },
  donutSub: { fontSize: 10, fontWeight: "600", textAlign: "center", marginTop: 2 },
  breakdownCol: { flex: 1, borderLeftWidth: 1, paddingLeft: 12 },
  breakdownRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
  },
  dotLabel: { flexDirection: "row", alignItems: "center", gap: 7 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  chartWrap: { position: "relative", minHeight: 170 },
  pointHitRow: {
    position: "absolute",
    left: 36,
    right: 12,
    top: 12,
    bottom: 18,
    flexDirection: "row",
  },
  pointHitZone: { flex: 1 },
  exportRow: { flexDirection: "row", gap: 8 },
  exportCard: {
    minHeight: 88,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  exportLabel: { fontSize: 11.5, fontWeight: "700", textAlign: "center", lineHeight: 15 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.45)", justifyContent: "flex-end" },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: SPACING.lg,
    gap: 14,
  },
  modalOpt: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
});
