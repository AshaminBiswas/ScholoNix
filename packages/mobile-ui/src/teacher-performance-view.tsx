import React, { useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle, Defs, Line, Path, Stop, Text as SvgText, LinearGradient as SvgGrad } from "react-native-svg";
import {
  AlertTriangle,
  ArrowUpDown,
  Award,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  Search,
  TrendingDown,
  TrendingUp,
  Trophy,
  UserCheck,
  Users,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  type PerformanceBandFilter,
  type PerformanceExportFormat,
  type PerformanceGradeBandDTO,
  type PerformanceReportType,
  type PerformanceStudentRowDTO,
  type PerformanceWorkspaceResponse,
} from "@scholonix/mobile-shared";

export type PerformanceTab = "overview" | "students" | "trends" | "reports";

const ACTIVE_GRADIENT: readonly [string, string, string] = ["#A52BFF", "#6815F5", "#1535D9"];
const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

const REPORT_DEFS: Array<{
  type: PerformanceReportType;
  title: string;
  desc: string;
  tone: "primary" | "blue" | "pink";
}> = [
  {
    type: "CLASS_SUMMARY",
    title: "Class Performance Summary",
    desc: "Grade distribution & class average",
    tone: "primary",
  },
  {
    type: "STUDENT_PROGRESS",
    title: "Student-wise Progress Sheet",
    desc: "Individual scores across assessments",
    tone: "blue",
  },
  {
    type: "AT_RISK",
    title: "At-Risk Students Report",
    desc: "Students scoring below 60% threshold",
    tone: "pink",
  },
];

export interface TeacherPerformanceViewProps {
  mode: "light" | "dark";
  workspace: PerformanceWorkspaceResponse | undefined;
  activeTab: PerformanceTab;
  onChangeTab: (tab: PerformanceTab) => void;
  filters: {
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    band: PerformanceBandFilter;
    sort: "rank" | "lowest";
    search: string;
    trendRange: "5" | "4" | "term";
  };
  onChangeFilters: (patch: Partial<TeacherPerformanceViewProps["filters"]>) => void;
  exporting?: boolean;
  onExportReport: (payload: {
    reportType: PerformanceReportType;
    format: PerformanceExportFormat;
  }) => Promise<void>;
  onOpenArtifact: (downloadUrl: string) => void;
}

export function TeacherPerformanceView({
  mode,
  workspace,
  activeTab,
  onChangeTab,
  filters,
  onChangeFilters,
  exporting = false,
  onExportReport,
  onOpenArtifact,
}: TeacherPerformanceViewProps) {
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const isDark = mode === "dark";

  const [selectedStudent, setSelectedStudent] = useState<PerformanceStudentRowDTO | null>(null);
  const [exportModalReport, setExportModalReport] = useState<{
    type: PerformanceReportType;
    title: string;
  } | null>(null);
  const [exportStatusMsg, setExportStatusMsg] = useState<string | null>(null);

  const stats = workspace?.stats ?? {
    totalStudents: 0,
    classAverage: 0,
    above75: 0,
    mid60to74: 0,
    below60: 0,
    termGain: 0,
    peakAvg: 0,
    passRate: 0,
  };
  const gradeDistribution = workspace?.gradeDistribution ?? [];
  const trend = useMemo(() => workspace?.trend ?? [], [workspace?.trend]);
  const subjectComparison = workspace?.subjectComparison ?? [];
  const topPerformers = workspace?.topPerformers ?? [];
  const students = workspace?.students ?? [];
  const exportsList = workspace?.exports ?? [];
  const filterOptions = workspace?.filterOptions ?? {
    academicYears: ["2026-2027", "2025-2026"],
    classes: [],
    subjects: [],
  };

  const cardBg = { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder };

  const ringCircumference = 251.2;
  const ringOffset =
    ringCircumference -
    (Math.max(0, Math.min(100, stats.classAverage)) / 100) * ringCircumference;

  const toneDotColor = (tone: PerformanceGradeBandDTO["tone"]) => {
    if (tone === "success") return tokens.success;
    if (tone === "blue") return tokens.electricBlue;
    if (tone === "primary") return tokens.primary;
    if (tone === "warning") return tokens.warning;
    return tokens.pink;
  };

  const handleCycleFilter = (kind: "year" | "class" | "subject") => {
    if (kind === "year") {
      const list = filterOptions.academicYears;
      if (list.length <= 1) return;
      const idx = list.indexOf(filters.academicYear);
      onChangeFilters({ academicYear: list[(idx + 1) % list.length] ?? list[0]! });
      return;
    }
    if (kind === "class") {
      const list = [
        { className: "ALL", sectionName: "ALL", label: "All Classes" },
        ...filterOptions.classes,
      ];
      if (list.length <= 1) return;
      const idx = list.findIndex(
        (c) => c.className === filters.className && c.sectionName === filters.sectionName,
      );
      const next = list[(idx + 1) % list.length] ?? list[0]!;
      onChangeFilters({ className: next.className, sectionName: next.sectionName });
      return;
    }
    const list = ["ALL", ...filterOptions.subjects];
    if (list.length <= 1) return;
    const idx = list.indexOf(filters.subjectName);
    onChangeFilters({ subjectName: list[(idx + 1) % list.length] ?? "ALL" });
  };

  const currentClassLabel = useMemo(() => {
    if (filters.className === "ALL") return "All Classes";
    const found = filterOptions.classes.find(
      (c) => c.className === filters.className && c.sectionName === filters.sectionName,
    );
    return found?.label ?? `${filters.className} – ${filters.sectionName}`;
  }, [filterOptions.classes, filters.className, filters.sectionName]);

  // Smooth SVG Bezier Trend Chart Geometry
  const chart = useMemo(() => {
    if (trend.length === 0) return null;
    const startX = 46;
    const endX = 312;
    const stepX = trend.length > 1 ? (endX - startX) / (trend.length - 1) : 0;
    const yFor = (val: number) => {
      const clamped = Math.max(40, Math.min(100, val));
      return 126 - ((clamped - 40) / 60) * 110;
    };
    const coords = trend.map((pt, idx) => ({
      x: trend.length === 1 ? 179 : Math.round(startX + idx * stepX),
      y: Math.round(yFor(pt.averagePct) * 10) / 10,
      label: pt.label,
      val: pt.averagePct,
    }));
    let lineD = "";
    coords.forEach((c, i) => {
      if (i === 0) {
        lineD += `M ${c.x} ${c.y}`;
      } else {
        const prev = coords[i - 1]!;
        const cx = (prev.x + c.x) / 2;
        lineD += ` C ${cx} ${prev.y}, ${cx} ${c.y}, ${c.x} ${c.y}`;
      }
    });
    const last = coords[coords.length - 1]!;
    const first = coords[0]!;
    const areaD = `${lineD} L ${last.x} 126 L ${first.x} 126 Z`;
    return { coords, lineD, areaD };
  }, [trend]);

  const tabs: Array<{ key: PerformanceTab; label: string }> = [
    { key: "overview", label: "Overview" },
    { key: "students", label: "Students" },
    { key: "trends", label: "Trends" },
    { key: "reports", label: "Reports" },
  ];

  const handleRunExport = async (format: PerformanceExportFormat) => {
    if (!exportModalReport) return;
    setExportStatusMsg(null);
    await onExportReport({ reportType: exportModalReport.type, format });
    setExportStatusMsg(
      `${exportModalReport.title} (${format === "CSV" ? "Excel Sheet" : "PDF Report"}) saved & ready.`,
    );
  };

  return (
    <View style={{ gap: 12 }}>
      {/* Filters */}
      <View style={[styles.filterCard, cardBg]}>
        <Pressable
          onPress={() => handleCycleFilter("year")}
          style={[styles.filterChip, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}
        >
          <Text numberOfLines={1} style={[styles.filterText, { color: tokens.textPrimary }]}>
            {filters.academicYear || "2026-2027"}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => handleCycleFilter("class")}
          style={[styles.filterChip, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}
        >
          <Text numberOfLines={1} style={[styles.filterText, { color: tokens.textPrimary }]}>
            {currentClassLabel}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => handleCycleFilter("subject")}
          style={[styles.filterChip, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}
        >
          <Text numberOfLines={1} style={[styles.filterText, { color: tokens.textPrimary }]}>
            {filters.subjectName === "ALL" ? "All Subjects" : filters.subjectName}
          </Text>
        </Pressable>
      </View>

      {/* 4 Pill Tabs */}
      <View style={[styles.tabBar, cardBg]}>
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => onChangeTab(tab.key)}
              style={{ flex: 1 }}
            >
              {active ? (
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.tabPill}
                >
                  <Text numberOfLines={1} style={[styles.tabText, { color: "#FFFFFF" }]}>
                    {tab.label}
                  </Text>
                </LinearGradient>
              ) : (
                <View style={styles.tabPill}>
                  <Text numberOfLines={1} style={[styles.tabText, { color: tokens.textSecondary }]}>
                    {tab.label}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "overview" ? (
        <View style={{ gap: 12 }}>
          <View style={styles.statsRow}>
            {[
              {
                label: "Total\nStudents",
                value: String(stats.totalStudents),
                bg: tokens.lavenderBg,
                icon: <Users size={16} color={tokens.primary} />,
              },
              {
                label: "Class\nAverage",
                value: `${stats.classAverage}%`,
                bg: tokens.successTintBg,
                icon: <TrendingUp size={16} color={tokens.successTintText} />,
              },
              {
                label: "Above\n75%",
                value: String(stats.above75),
                bg: tokens.warningTintBg,
                icon: <Trophy size={16} color={tokens.warningTintText} />,
              },
              {
                label: "Below\n60%",
                value: String(stats.below60),
                bg: tokens.pinkTintBg,
                icon: <AlertTriangle size={16} color={tokens.pinkTintText} />,
              },
            ].map((item) => (
              <View key={item.label} style={[styles.statCard, cardBg]}>
                <View style={[styles.statIconWrap, { backgroundColor: item.bg }]}>{item.icon}</View>
                <Text style={[styles.statVal, { color: tokens.textPrimary }]}>{item.value}</Text>
                <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>{item.label}</Text>
              </View>
            ))}
          </View>

          {/* Ring & Grade Distribution */}
          <View style={[styles.summaryCard, cardBg]}>
            <View style={styles.ringWrap}>
              <Svg width={110} height={110} viewBox="0 0 100 100">
                <Circle
                  cx={50}
                  cy={50}
                  r={40}
                  fill="none"
                  stroke={isDark ? "rgba(139,92,246,0.2)" : "#F1ECFF"}
                  strokeWidth={10}
                />
                <Circle
                  cx={50}
                  cy={50}
                  r={40}
                  fill="none"
                  stroke={tokens.success}
                  strokeWidth={10}
                  strokeLinecap="round"
                  strokeDasharray={`${ringCircumference}`}
                  strokeDashoffset={ringOffset}
                  transform="rotate(-90 50 50)"
                />
              </Svg>
              <View style={styles.ringCenter}>
                <Text style={[styles.ringPct, { color: tokens.textPrimary }]}>
                  {stats.classAverage}%
                </Text>
                <Text style={[styles.ringSub, { color: tokens.textSecondary }]}>
                  Overall Performance
                </Text>
              </View>
            </View>

            <View style={[styles.summaryRight, { borderLeftColor: tokens.surfaceBorder }]}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                Performance by Grade
              </Text>
              <View style={{ gap: 6, marginTop: 8 }}>
                {gradeDistribution.map((g) => (
                  <View key={g.grade} style={styles.rowBetween}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                      <View style={[styles.dot, { backgroundColor: toneDotColor(g.tone) }]} />
                      <Text numberOfLines={1} style={[styles.smallText, { color: tokens.textPrimary }]}>
                        {g.label}
                      </Text>
                    </View>
                    <Text style={[styles.smallBold, { color: tokens.textPrimary }]}>
                      {g.count} ({g.pct}%)
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </View>

          {/* Smooth SVG Trend Chart */}
          <View style={[styles.cardBlock, cardBg]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                Performance Trend
              </Text>
              <Pressable
                onPress={() =>
                  onChangeFilters({
                    trendRange:
                      filters.trendRange === "5"
                        ? "4"
                        : filters.trendRange === "4"
                          ? "term"
                          : "5",
                  })
                }
                style={[
                  styles.rangePill,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.textPrimary }}>
                  {filters.trendRange === "5"
                    ? "Last 5 Assessments"
                    : filters.trendRange === "4"
                      ? "Last 4"
                      : "Full Term"}
                </Text>
              </Pressable>
            </View>

            {chart ? (
              <View style={{ marginTop: 10 }}>
                <Svg width="100%" height={160} viewBox="0 0 340 155">
                  <Defs>
                    <SvgGrad id="perfAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0%" stopColor="#6815F5" stopOpacity="0.26" />
                      <Stop offset="100%" stopColor="#6815F5" stopOpacity="0.02" />
                    </SvgGrad>
                  </Defs>
                  {[
                    { val: "100%", y: 16 },
                    { val: "80%", y: 52 },
                    { val: "60%", y: 89 },
                    { val: "40%", y: 126 },
                  ].map((line) => (
                    <React.Fragment key={line.val}>
                      <Line
                        x1={34}
                        y1={line.y}
                        x2={326}
                        y2={line.y}
                        stroke={tokens.surfaceBorder}
                        strokeDasharray={line.val === "40%" ? undefined : "3 3"}
                      />
                      <SvgText
                        x={28}
                        y={line.y + 3}
                        textAnchor="end"
                        fontSize={10}
                        fill={tokens.textSecondary}
                      >
                        {line.val}
                      </SvgText>
                    </React.Fragment>
                  ))}
                  <Path d={chart.areaD} fill="url(#perfAreaGrad)" />
                  <Path
                    d={chart.lineD}
                    fill="none"
                    stroke={tokens.primary}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                  />
                  {chart.coords.map((c, idx) => (
                    <React.Fragment key={`${c.label}-${idx}`}>
                      <Circle
                        cx={c.x}
                        cy={c.y}
                        r={4}
                        fill={tokens.surfaceElevated}
                        stroke={tokens.primary}
                        strokeWidth={2.2}
                      />
                      <SvgText
                        x={c.x}
                        y={c.y - 9}
                        textAnchor="middle"
                        fontSize={10}
                        fontWeight="700"
                        fill={tokens.textPrimary}
                      >
                        {c.val}%
                      </SvgText>
                      <SvgText
                        x={c.x}
                        y={145}
                        textAnchor="middle"
                        fontSize={9.5}
                        fill={tokens.textSecondary}
                      >
                        {c.label}
                      </SvgText>
                    </React.Fragment>
                  ))}
                </Svg>
              </View>
            ) : (
              <Text style={[styles.emptySub, { color: tokens.textSecondary, marginTop: 12 }]}>
                Grade assessments in the Assessments module to populate trend analytics.
              </Text>
            )}
          </View>

          {/* Top Performers */}
          <View style={[styles.cardBlock, cardBg]}>
            <View style={[styles.rowBetween, { paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: tokens.surfaceBorder }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Award size={18} color={tokens.primary} />
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  Top Performers
                </Text>
              </View>
              <Pressable onPress={() => onChangeTab("students")} style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                  View All
                </Text>
                <ChevronRight size={15} color={tokens.primary} />
              </Pressable>
            </View>

            {topPerformers.length === 0 ? (
              <Text style={[styles.emptySub, { color: tokens.textSecondary, marginTop: 10 }]}>
                No evaluated students yet for this selection.
              </Text>
            ) : (
              <View style={{ marginTop: 4 }}>
                {topPerformers.map((s, idx) => {
                  const rankBg =
                    idx === 0
                      ? tokens.warningTintBg
                      : idx === 1
                        ? tokens.lavenderBg
                        : tokens.blueTintBg;
                  const rankText =
                    idx === 0
                      ? tokens.warningTintText
                      : idx === 1
                        ? tokens.primary
                        : tokens.blueTintText;
                  return (
                    <Pressable
                      key={s.studentId}
                      onPress={() => setSelectedStudent(s)}
                      style={[
                        styles.performerRow,
                        idx < topPerformers.length - 1
                          ? { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: tokens.surfaceBorder }
                          : null,
                      ]}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                        <View style={[styles.rankCircle, { backgroundColor: rankBg }]}>
                          <Text style={{ fontSize: 12, fontWeight: "800", color: rankText }}>
                            {s.rank}
                          </Text>
                        </View>
                        <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                          {s.studentName}
                        </Text>
                      </View>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <View style={[styles.badgePill, { backgroundColor: tokens.successTintBg }]}>
                          <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.successTintText }}>
                            {s.averagePct}%
                          </Text>
                        </View>
                        <TrendingUp size={16} color={tokens.successTintText} />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        </View>
      ) : null}

      {/* TAB 2: STUDENTS */}
      {activeTab === "students" ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={[styles.searchBox, cardBg, { flex: 1 }]}>
              <Search size={16} color={tokens.textSecondary} />
              <TextInput
                value={filters.search}
                onChangeText={(text) => onChangeFilters({ search: text })}
                placeholder="Search student or roll no..."
                placeholderTextColor={tokens.textSecondary}
                style={[styles.searchInput, { color: tokens.textPrimary }, webNoOutline]}
              />
            </View>
            <Pressable
              onPress={() =>
                onChangeFilters({ sort: filters.sort === "rank" ? "lowest" : "rank" })
              }
              style={[styles.sortBtn, cardBg]}
            >
              <ArrowUpDown size={15} color={tokens.primary} />
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.textPrimary }}>
                {filters.sort === "rank" ? "Rank" : "Lowest"}
              </Text>
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {[
              { key: "all" as const, label: `All (${stats.totalStudents})` },
              { key: "above75" as const, label: `Above 75% (${stats.above75})` },
              { key: "mid" as const, label: `60% – 74% (${stats.mid60to74})` },
              { key: "below60" as const, label: `Below 60% (${stats.below60})` },
            ].map((chip) => {
              const active = filters.band === chip.key;
              return (
                <Pressable key={chip.key} onPress={() => onChangeFilters({ band: chip.key })}>
                  {active ? (
                    <LinearGradient
                      colors={ACTIVE_GRADIENT}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.filterPill}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: "700", color: "#FFFFFF" }}>
                        {chip.label}
                      </Text>
                    </LinearGradient>
                  ) : (
                    <View style={[styles.filterPill, cardBg, { borderWidth: 1 }]}>
                      <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.textPrimary }}>
                        {chip.label}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>

          {students.length === 0 ? (
            <View style={[styles.emptyCard, cardBg]}>
              <Text style={[styles.emptySub, { color: tokens.textSecondary }]}>
                No students match the selected filter.
              </Text>
            </View>
          ) : (
            students.map((s) => {
              const pillBg =
                s.averagePct >= 75
                  ? tokens.successTintBg
                  : s.averagePct >= 60
                    ? tokens.warningTintBg
                    : tokens.pinkTintBg;
              const pillText =
                s.averagePct >= 75
                  ? tokens.successTintText
                  : s.averagePct >= 60
                    ? tokens.warningTintText
                    : tokens.pinkTintText;
              const positive = s.trendDelta >= 0;
              return (
                <Pressable
                  key={s.studentId}
                  onPress={() => setSelectedStudent(s)}
                  style={[styles.studentRow, cardBg]}
                >
                  <View style={[styles.rankCircle, { backgroundColor: tokens.lavenderBg }]}>
                    <Text style={{ fontSize: 11.5, fontWeight: "800", color: tokens.primary }}>
                      #{s.rank}
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      {s.studentName}
                    </Text>
                    <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>
                      Roll {s.rollNumber || "—"} • Grade {s.grade}
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View style={[styles.badgePill, { backgroundColor: pillBg }]}>
                      <Text style={{ fontSize: 11.5, fontWeight: "700", color: pillText }}>
                        {s.averagePct}%
                      </Text>
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                      {positive ? (
                        <TrendingUp size={14} color={tokens.successTintText} />
                      ) : (
                        <TrendingDown size={14} color={tokens.pinkTintText} />
                      )}
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: "700",
                          color: positive ? tokens.successTintText : tokens.pinkTintText,
                        }}
                      >
                        {s.trendLabel}
                      </Text>
                    </View>
                  </View>
                </Pressable>
              );
            })
          )}
        </View>
      ) : null}

      {/* TAB 3: TRENDS */}
      {activeTab === "trends" ? (
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={[styles.highlightCard, cardBg]}>
              <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>Term Gain</Text>
              <Text style={[styles.highlightVal, { color: tokens.successTintText }]}>
                {stats.termGain >= 0 ? `+${stats.termGain}%` : `${stats.termGain}%`}
              </Text>
            </View>
            <View style={[styles.highlightCard, cardBg]}>
              <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>Peak Avg</Text>
              <Text style={[styles.highlightVal, { color: tokens.textPrimary }]}>
                {stats.peakAvg}%
              </Text>
            </View>
            <View style={[styles.highlightCard, cardBg]}>
              <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>Pass Rate</Text>
              <Text style={[styles.highlightVal, { color: tokens.primary }]}>
                {stats.passRate}%
              </Text>
            </View>
          </View>

          <View style={[styles.cardBlock, cardBg]}>
            <View style={[styles.rowBetween, { paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: tokens.surfaceBorder }]}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                Assessment Progression
              </Text>
              <Pressable
                onPress={() =>
                  onChangeFilters({
                    trendRange: filters.trendRange === "4" ? "term" : "4",
                  })
                }
                style={[
                  styles.rangePill,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.textPrimary }}>
                  {filters.trendRange === "4" ? "Recent 4" : "All Terms"}
                </Text>
              </Pressable>
            </View>
            <View style={{ gap: 12, marginTop: 10 }}>
              {trend.length === 0 ? (
                <Text style={[styles.emptySub, { color: tokens.textSecondary }]}>
                  No progression data yet.
                </Text>
              ) : (
                trend.map((pt) => (
                  <View key={pt.id} style={{ gap: 4 }}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                          {pt.fullTitle}
                        </Text>
                        <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>
                          {pt.date}
                        </Text>
                      </View>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <View style={[styles.badgePill, { backgroundColor: tokens.lavenderBg }]}>
                          <Text style={{ fontSize: 10.5, fontWeight: "700", color: tokens.primary }}>
                            {pt.deltaLabel}
                          </Text>
                        </View>
                        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                          {pt.averagePct}%
                        </Text>
                      </View>
                    </View>
                    <View
                      style={[
                        styles.barTrack,
                        { backgroundColor: isDark ? "rgba(139,92,246,0.18)" : "#F1ECFF" },
                      ]}
                    >
                      <LinearGradient
                        colors={["#6815F5", "#1535D9"]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={{
                          height: "100%",
                          borderRadius: 999,
                          width: `${Math.max(0, Math.min(100, pt.averagePct))}%`,
                        }}
                      />
                    </View>
                  </View>
                ))
              )}
            </View>
          </View>

          <View style={[styles.cardBlock, cardBg]}>
            <Text
              style={[
                styles.sectionTitle,
                {
                  color: tokens.textPrimary,
                  paddingBottom: 8,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: tokens.surfaceBorder,
                },
              ]}
            >
              Subject Comparison
            </Text>
            <View style={{ gap: 10, marginTop: 10 }}>
              {subjectComparison.length === 0 ? (
                <Text style={[styles.emptySub, { color: tokens.textSecondary }]}>
                  Evaluate multiple subjects to compare averages.
                </Text>
              ) : (
                subjectComparison.map((sub) => (
                  <View key={sub.subjectName} style={styles.rowBetween}>
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      {sub.subjectName}
                    </Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <View style={[styles.badgePill, { backgroundColor: tokens.successTintBg }]}>
                        <Text style={{ fontSize: 10.5, fontWeight: "700", color: tokens.successTintText }}>
                          {sub.deltaLabel}
                        </Text>
                      </View>
                      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        {sub.averagePct}%
                      </Text>
                    </View>
                  </View>
                ))
              )}
            </View>
          </View>
        </View>
      ) : null}

      {/* TAB 4: REPORTS */}
      {activeTab === "reports" ? (
        <View style={{ gap: 10 }}>
          {REPORT_DEFS.map((rep) => {
            const iconBg =
              rep.tone === "primary"
                ? tokens.lavenderBg
                : rep.tone === "blue"
                  ? tokens.blueTintBg
                  : tokens.pinkTintBg;
            const iconNode =
              rep.tone === "primary" ? (
                <FileText size={19} color={tokens.primary} />
              ) : rep.tone === "blue" ? (
                <UserCheck size={19} color={tokens.blueTintText} />
              ) : (
                <AlertTriangle size={19} color={tokens.pinkTintText} />
              );
            return (
              <View key={rep.type} style={[styles.reportCard, cardBg]}>
                <View style={[styles.reportIconWrap, { backgroundColor: iconBg }]}>{iconNode}</View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    {rep.title}
                  </Text>
                  <Text numberOfLines={1} style={[styles.cardMeta, { color: tokens.textSecondary }]}>
                    {rep.desc}
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    setExportStatusMsg(null);
                    setExportModalReport({ type: rep.type, title: rep.title });
                  }}
                >
                  <LinearGradient
                    colors={ACTIVE_GRADIENT}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.exportPill}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>Export</Text>
                  </LinearGradient>
                </Pressable>
              </View>
            );
          })}

          {exportsList.length > 0 ? (
            <View style={[styles.cardBlock, cardBg, { marginTop: 4 }]}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary, marginBottom: 6 }]}>
                Saved Exports ({workspace?.storage.activeProvider === "r2" ? "Cloudflare R2" : "ImageKit / Storage"})
              </Text>
              {exportsList.slice(0, 6).map((art) => (
                <Pressable
                  key={art.id}
                  onPress={() => onOpenArtifact(art.downloadUrl)}
                  style={[styles.performerRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.surfaceBorder }]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={[styles.smallBold, { color: tokens.textPrimary }]}>
                      {art.reportTitle} ({art.format})
                    </Text>
                    <Text numberOfLines={1} style={[styles.cardMeta, { color: tokens.textSecondary }]}>
                      {art.fileName} • {art.rowCount} rows
                    </Text>
                  </View>
                  <Download size={16} color={tokens.primary} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Student Detail Modal */}
      <Modal
        visible={Boolean(selectedStudent)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedStudent(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, cardBg]}>
            <View style={[styles.modalHeader, { borderBottomColor: tokens.surfaceBorder }]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  {selectedStudent?.studentName}
                </Text>
                <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>
                  Roll #{selectedStudent?.rollNumber || "—"} • {currentClassLabel}
                </Text>
              </View>
              <Pressable
                accessibilityLabel="Close student details"
                onPress={() => setSelectedStudent(null)}
                style={[styles.closeBtn, { backgroundColor: tokens.surfaceCard }]}
              >
                <X size={16} color={tokens.textSecondary} />
              </Pressable>
            </View>
            {selectedStudent ? (
              <View style={{ gap: 10, marginTop: 12 }}>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <View style={[styles.miniKpi, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}>
                    <Text style={[styles.statVal, { color: tokens.textPrimary }]}>
                      {selectedStudent.averagePct}%
                    </Text>
                    <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>Average</Text>
                  </View>
                  <View style={[styles.miniKpi, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}>
                    <Text style={[styles.statVal, { color: tokens.primary }]}>
                      {selectedStudent.grade}
                    </Text>
                    <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>Grade</Text>
                  </View>
                  <View style={[styles.miniKpi, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}>
                    <Text style={[styles.statVal, { color: tokens.textPrimary }]}>
                      {selectedStudent.attendancePct !== null
                        ? `${selectedStudent.attendancePct}%`
                        : "—"}
                    </Text>
                    <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>Attendance</Text>
                  </View>
                </View>

                <View style={[styles.breakdownBox, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}>
                  <Text style={[styles.smallBold, { color: tokens.textPrimary, marginBottom: 6 }]}>
                    Assessment Breakdown
                  </Text>
                  {selectedStudent.assessments.map((a) => (
                    <View key={a.assessmentId} style={[styles.rowBetween, { paddingVertical: 4 }]}>
                      <Text numberOfLines={1} style={[styles.cardMeta, { color: tokens.textSecondary, flex: 1 }]}>
                        {a.title}
                      </Text>
                      <Text style={[styles.smallBold, { color: tokens.textPrimary }]}>
                        {a.percentage}% ({a.marksObtained}/{a.totalMarks})
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Export Format Modal */}
      <Modal
        visible={Boolean(exportModalReport)}
        transparent
        animationType="slide"
        onRequestClose={() => setExportModalReport(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, cardBg]}>
            <View style={[styles.modalHeader, { borderBottomColor: tokens.surfaceBorder }]}>
              <Text numberOfLines={1} style={[styles.sectionTitle, { color: tokens.textPrimary, flex: 1 }]}>
                {exportModalReport?.title}
              </Text>
              <Pressable
                accessibilityLabel="Close export modal"
                onPress={() => setExportModalReport(null)}
                style={[styles.closeBtn, { backgroundColor: tokens.surfaceCard }]}
              >
                <X size={16} color={tokens.textSecondary} />
              </Pressable>
            </View>
            <Text style={[styles.cardMeta, { color: tokens.textSecondary, marginTop: 8 }]}>
              Choose a format to export and archive on {workspace?.storage.activeProvider === "r2" ? "Cloudflare R2" : "ImageKit / Storage"}.
            </Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
              <Pressable
                disabled={exporting}
                onPress={() => void handleRunExport("PDF")}
                style={[
                  styles.formatBtn,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <FileText size={18} color={tokens.primary} />
                <Text style={[styles.smallBold, { color: tokens.textPrimary }]}>PDF Report</Text>
              </Pressable>
              <Pressable
                disabled={exporting}
                onPress={() => void handleRunExport("CSV")}
                style={[
                  styles.formatBtn,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <FileSpreadsheet size={18} color={tokens.successTintText} />
                <Text style={[styles.smallBold, { color: tokens.textPrimary }]}>Excel Sheet</Text>
              </Pressable>
            </View>
            {exportStatusMsg ? (
              <View style={[styles.banner, { backgroundColor: tokens.successTintBg, marginTop: 10 }]}>
                <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.successTintText }}>
                  {exportStatusMsg}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  filterCard: {
    flexDirection: "row",
    gap: 6,
    borderRadius: 16,
    borderWidth: 1,
    padding: 6,
  },
  filterChip: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  filterText: { fontSize: 12, fontWeight: "700" },
  tabBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    padding: 4,
  },
  tabPill: {
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  tabText: { fontSize: 11.5, fontWeight: "700" },
  statsRow: { flexDirection: "row", gap: 6 },
  statCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: "center",
    gap: 4,
  },
  statIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  statVal: { fontSize: 16, fontWeight: "800" },
  statLabel: { fontSize: 10, fontWeight: "600", textAlign: "center", lineHeight: 13 },
  summaryCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  ringWrap: { width: 110, height: 110, alignItems: "center", justifyContent: "center" },
  ringCenter: { position: "absolute", alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  ringPct: { fontSize: 18, fontWeight: "800" },
  ringSub: { fontSize: 9.5, fontWeight: "600", textAlign: "center", marginTop: 1 },
  summaryRight: { flex: 1, borderLeftWidth: 1, paddingLeft: 12 },
  cardBlock: { borderRadius: 18, borderWidth: 1, padding: 14 },
  sectionTitle: { fontSize: 14.5, fontWeight: "800" },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  smallText: { fontSize: 11.5, fontWeight: "500" },
  smallBold: { fontSize: 12, fontWeight: "700" },
  rangePill: { borderRadius: 9, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5 },
  performerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 9, gap: 8 },
  rankCircle: { width: 29, height: 29, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontSize: 13, fontWeight: "700" },
  cardMeta: { fontSize: 11.5, fontWeight: "500" },
  badgePill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchInput: { flex: 1, fontSize: 13, fontWeight: "500", paddingVertical: 0 },
  sortBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  filterPill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  studentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
  },
  highlightCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: "center",
    gap: 3,
  },
  highlightVal: { fontSize: 17, fontWeight: "800" },
  barTrack: { height: 8, borderRadius: 999, overflow: "hidden" },
  reportCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  reportIconWrap: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  exportPill: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  emptyCard: { borderRadius: 16, borderWidth: 1, padding: 18, alignItems: "center" },
  emptySub: { fontSize: 12, textAlign: "center" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "flex-end",
    padding: 16,
  },
  modalCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    maxWidth: 460,
    width: "100%",
    alignSelf: "center",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  closeBtn: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  miniKpi: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 9,
    alignItems: "center",
  },
  breakdownBox: { borderRadius: 14, borderWidth: 1, padding: 12 },
  formatBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
  },
  banner: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
});
