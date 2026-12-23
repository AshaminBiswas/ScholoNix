import React, { useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle } from "react-native-svg";
import {
  Award,
  BarChart3,
  BookOpen,
  CalendarCheck,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Layers,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  Users,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  type ReportHubArtifactDTO,
  type ReportsHubCategory,
  type ReportsHubFormat,
  type ReportsHubWorkspaceResponse,
} from "@scholonix/mobile-shared";

export type ReportsHubTab = "overview" | "academic" | "attendance" | "other";

const ACTIVE_GRADIENT: readonly [string, string, string] = ["#A52BFF", "#6815F5", "#1535D9"];
const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

const CATEGORY_TILES: Array<{
  category: ReportsHubCategory;
  title: string;
  subtitle: string;
  tone: "primary" | "warning" | "success" | "blue";
}> = [
  { category: "STUDENT_PROGRESS", title: "Student Progress", subtitle: "Overall academic", tone: "primary" },
  { category: "SUBJECT_WISE", title: "Subject-wise", subtitle: "By subject", tone: "warning" },
  { category: "EXAM_RESULT", title: "Exam Result", subtitle: "Marks & grades", tone: "primary" },
  { category: "ATTENDANCE_REGISTER", title: "Attendance", subtitle: "Daily & monthly", tone: "success" },
  { category: "ASSESSMENT", title: "Assessment", subtitle: "Quiz & test", tone: "success" },
  { category: "GRADE", title: "Grade Report", subtitle: "Distribution", tone: "primary" },
  { category: "HOMEWORK", title: "Homework", subtitle: "Submissions", tone: "blue" },
  { category: "CONSOLIDATED", title: "Consolidated", subtitle: "Full summary", tone: "success" },
];

export interface TeacherReportsHubViewProps {
  mode: "light" | "dark";
  workspace: ReportsHubWorkspaceResponse | undefined;
  activeTab: ReportsHubTab;
  onChangeTab: (tab: ReportsHubTab) => void;
  filters: {
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    period: string;
    search: string;
  };
  onChangeFilters: (patch: Partial<TeacherReportsHubViewProps["filters"]>) => void;
  generating?: boolean;
  onGenerateReport: (payload: {
    category: ReportsHubCategory;
    title: string;
    format: ReportsHubFormat;
    dateRangeLabel: string;
  }) => Promise<void>;
  onDownloadReport: (downloadUrl: string) => void;
  onDeleteReport: (artifactId: string) => Promise<void>;
}

export function TeacherReportsHubView({
  mode,
  workspace,
  activeTab,
  onChangeTab,
  filters,
  onChangeFilters,
  generating = false,
  onGenerateReport,
  onDownloadReport,
  onDeleteReport,
}: TeacherReportsHubViewProps) {
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const isDark = mode === "dark";

  const [modalOpen, setModalOpen] = useState(false);
  const [modalCategory, setModalCategory] = useState<ReportsHubCategory>("CUSTOM");
  const [modalHeading, setModalHeading] = useState("Generate Custom Report");
  const [reportTitle, setReportTitle] = useState("");
  const [format, setFormat] = useState<ReportsHubFormat>("PDF");
  const [dateRange, setDateRange] = useState("This Term");

  const stats = workspace?.stats ?? {
    totalStudents: 0,
    generatedCount: 0,
    pendingCount: 0,
    notAvailableCount: 0,
    downloadsCount: 0,
    completionPct: 0,
  };
  const attMetrics = workspace?.attendanceMetrics ?? {
    avgAttendancePct: 0,
    workingDays: 0,
    below75Count: 0,
  };
  const recentReports = workspace?.recentReports ?? [];
  const academicReports = workspace?.academicReports ?? [];
  const attendanceReports = workspace?.attendanceReports ?? [];
  const otherReports = workspace?.otherReports ?? [];
  const filterOptions = workspace?.filterOptions ?? {
    academicYears: ["2026-2027", "2025-2026"],
    classes: [],
    subjects: [],
    periods: ["This Term", "Last 30 Days", "Full Year"],
  };

  const cardBg = { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder };

  const ringCircumference = 251.2;
  const ringOffset =
    ringCircumference -
    (Math.max(0, Math.min(100, stats.completionPct)) / 100) * ringCircumference;

  const currentClassLabel = useMemo(() => {
    if (filters.className === "ALL") return "All Classes";
    const found = filterOptions.classes.find(
      (c) => c.className === filters.className && c.sectionName === filters.sectionName,
    );
    return found?.label ?? `${filters.className} – ${filters.sectionName}`;
  }, [filterOptions.classes, filters.className, filters.sectionName]);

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

  const openModalFor = (category: ReportsHubCategory, heading: string, defaultTitle: string) => {
    setModalCategory(category);
    setModalHeading(heading);
    setReportTitle(defaultTitle);
    setFormat("PDF");
    setDateRange(filters.period || "This Term");
    setModalOpen(true);
  };

  const handleSubmitModal = async () => {
    const clean = reportTitle.trim();
    if (clean.length < 2) return;
    await onGenerateReport({
      category: modalCategory,
      title: clean,
      format,
      dateRangeLabel: dateRange,
    });
    setModalOpen(false);
  };

  const tileIcon = (category: ReportsHubCategory, tone: "primary" | "warning" | "success" | "blue") => {
    const color =
      tone === "warning"
        ? tokens.warningTintText
        : tone === "success"
          ? tokens.successTintText
          : tone === "blue"
            ? tokens.blueTintText
            : tokens.primary;
    switch (category) {
      case "STUDENT_PROGRESS":
        return <GraduationCap size={17} color={color} />;
      case "SUBJECT_WISE":
        return <BarChart3 size={17} color={color} />;
      case "EXAM_RESULT":
        return <Award size={17} color={color} />;
      case "ATTENDANCE_REGISTER":
        return <ClipboardCheck size={17} color={color} />;
      case "ASSESSMENT":
        return <TrendingUp size={17} color={color} />;
      case "GRADE":
        return <FileCheck2 size={17} color={color} />;
      case "HOMEWORK":
        return <BookOpen size={17} color={color} />;
      default:
        return <Download size={17} color={color} />;
    }
  };

  const toneBg = (tone: "primary" | "warning" | "success" | "blue") => {
    if (tone === "warning") return tokens.warningTintBg;
    if (tone === "success") return tokens.successTintBg;
    if (tone === "blue") return tokens.blueTintBg;
    return tokens.lavenderBg;
  };

  const renderArtifactRow = (rep: ReportHubArtifactDTO, showDelete = false) => {
    const isPdf = rep.format === "PDF";
    const fmtBg = isPdf ? tokens.pinkTintBg : tokens.successTintBg;
    const fmtText = isPdf ? tokens.pinkTintText : tokens.successTintText;
    const statusBg =
      rep.status === "READY" ? tokens.successTintBg : tokens.warningTintBg;
    const statusText =
      rep.status === "READY" ? tokens.successTintText : tokens.warningTintText;
    const statusLabel =
      rep.status === "READY" ? "Ready" : rep.status === "SCHEDULED" ? "Scheduled" : "Pending";

    return (
      <View key={rep.id} style={[styles.artifactCard, cardBg]}>
        <View style={[styles.fmtBadge, { backgroundColor: fmtBg }]}>
          <Text style={{ fontSize: 10.5, fontWeight: "800", color: fmtText }}>
            {isPdf ? "PDF" : "XLS"}
          </Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary }]}>
            {rep.title}
          </Text>
          <Text numberOfLines={1} style={[styles.cardMeta, { color: tokens.textSecondary }]}>
            {rep.categoryLabel} • {rep.createdAt.slice(0, 10)}
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={[styles.badgePill, { backgroundColor: statusBg }]}>
            <Text style={{ fontSize: 10.5, fontWeight: "700", color: statusText }}>
              {statusLabel}
            </Text>
          </View>
          <Pressable
            accessibilityLabel={`Download ${rep.title}`}
            onPress={() => onDownloadReport(rep.downloadUrl)}
            style={[styles.circleBtn, { backgroundColor: tokens.lavenderBg }]}
          >
            <Download size={15} color={tokens.primary} />
          </Pressable>
          {showDelete ? (
            <Pressable
              accessibilityLabel={`Delete ${rep.title}`}
              onPress={() => void onDeleteReport(rep.id)}
              style={[styles.circleBtn, { backgroundColor: tokens.pinkTintBg }]}
            >
              <Trash2 size={14} color={tokens.pinkTintText} />
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  };

  const tabs: Array<{ key: ReportsHubTab; label: string }> = [
    { key: "overview", label: "Overview" },
    { key: "academic", label: "Academic" },
    { key: "attendance", label: "Attendance" },
    { key: "other", label: "Other Reports" },
  ];

  const totalCount = stats.generatedCount + stats.pendingCount + stats.notAvailableCount;
  const genPct = totalCount > 0 ? Math.round((stats.generatedCount / totalCount) * 100) : 0;
  const pendPct = totalCount > 0 ? Math.round((stats.pendingCount / totalCount) * 100) : 0;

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
              { label: "Total\nStudents", val: stats.totalStudents, bg: tokens.lavenderBg, icon: <Users size={16} color={tokens.primary} /> },
              { label: "Reports\nGenerated", val: stats.generatedCount, bg: tokens.successTintBg, icon: <TrendingUp size={16} color={tokens.successTintText} /> },
              { label: "Pending\nReports", val: stats.pendingCount, bg: tokens.warningTintBg, icon: <CalendarCheck size={16} color={tokens.warningTintText} /> },
              { label: "Downloads", val: stats.downloadsCount, bg: tokens.lavenderBg, icon: <Download size={16} color={tokens.primary} /> },
            ].map((item) => (
              <View key={item.label} style={[styles.statCard, cardBg]}>
                <View style={[styles.statIconWrap, { backgroundColor: item.bg }]}>{item.icon}</View>
                <Text style={[styles.statVal, { color: tokens.textPrimary }]}>{item.val}</Text>
                <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>{item.label}</Text>
              </View>
            ))}
          </View>

          {/* Report Status Ring */}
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
                  {stats.completionPct}%
                </Text>
                <Text style={[styles.ringSub, { color: tokens.textSecondary }]}>
                  Reports Completed
                </Text>
              </View>
            </View>

            <View style={[styles.summaryRight, { borderLeftColor: tokens.surfaceBorder }]}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Report Status</Text>
              <View style={{ gap: 8, marginTop: 8 }}>
                {[
                  { label: "Generated", count: stats.generatedCount, pct: genPct, dot: tokens.success },
                  { label: "Pending", count: stats.pendingCount, pct: pendPct, dot: tokens.electricBlue },
                  { label: "Not Available", count: stats.notAvailableCount, pct: 0, dot: isDark ? "#64748B" : "#CBD5E1" },
                ].map((r) => (
                  <View key={r.label} style={styles.rowBetween}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <View style={[styles.dot, { backgroundColor: r.dot }]} />
                      <Text style={[styles.smallText, { color: tokens.textPrimary }]}>{r.label}</Text>
                    </View>
                    <Text style={[styles.smallBold, { color: tokens.textPrimary }]}>
                      {r.count} ({r.pct}%)
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </View>

          {/* Generate Reports Grid */}
          <View style={styles.rowBetween}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Layers size={18} color={tokens.primary} />
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                Generate Reports
              </Text>
            </View>
            <Pressable
              onPress={() =>
                openModalFor("CUSTOM", "Generate Custom Report", `${currentClassLabel} – Custom Summary`)
              }
              style={[styles.customBtn, cardBg, { borderColor: tokens.primary }]}
            >
              <Plus size={14} color={tokens.primary} />
              <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                Custom Report
              </Text>
            </Pressable>
          </View>

          <View style={styles.grid2}>
            {CATEGORY_TILES.map((tile) => (
              <Pressable
                key={tile.category}
                onPress={() =>
                  openModalFor(tile.category, tile.title, `${currentClassLabel} – ${tile.title} Report`)
                }
                style={[styles.catTile, cardBg]}
              >
                <View style={[styles.catIconWrap, { backgroundColor: toneBg(tile.tone) }]}>
                  {tileIcon(tile.category, tile.tone)}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={[styles.catTitle, { color: tokens.textPrimary }]}>
                    {tile.title}
                  </Text>
                  <Text numberOfLines={1} style={[styles.catSub, { color: tokens.textSecondary }]}>
                    {tile.subtitle}
                  </Text>
                </View>
                <ChevronRight size={15} color={tokens.textSecondary} />
              </Pressable>
            ))}
          </View>

          {/* Recent Reports */}
          <View style={[styles.rowBetween, { marginTop: 4 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Clock size={18} color={tokens.primary} />
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                Recent Reports
              </Text>
            </View>
            <Pressable onPress={() => onChangeTab("academic")} style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                View All
              </Text>
              <ChevronRight size={15} color={tokens.primary} />
            </Pressable>
          </View>

          {recentReports.length === 0 ? (
            <View style={[styles.emptyCard, cardBg]}>
              <Text style={[styles.emptySub, { color: tokens.textSecondary }]}>
                Tap any category tile above or Custom Report to generate your first PDF or Excel report.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 8 }}>{recentReports.map((r) => renderArtifactRow(r, false))}</View>
          )}
        </View>
      ) : null}

      {/* TAB 2: ACADEMIC */}
      {activeTab === "academic" ? (
        <View style={{ gap: 10 }}>
          <View style={[styles.searchBox, cardBg]}>
            <Search size={16} color={tokens.textSecondary} />
            <TextInput
              value={filters.search}
              onChangeText={(text) => onChangeFilters({ search: text })}
              placeholder="Search exam, grade or progress reports..."
              placeholderTextColor={tokens.textSecondary}
              style={[styles.searchInput, { color: tokens.textPrimary }, webNoOutline]}
            />
          </View>

          {academicReports.length === 0 ? (
            <View style={[styles.emptyCard, cardBg]}>
              <Text style={[styles.emptySub, { color: tokens.textSecondary }]}>
                No academic reports generated yet.
              </Text>
              <Pressable
                onPress={() =>
                  openModalFor("EXAM_RESULT", "Exam Result Report", `${currentClassLabel} – Exam Result Summary`)
                }
                style={{ marginTop: 8 }}
              >
                <Text style={{ color: tokens.primary, fontWeight: "700", fontSize: 13 }}>
                  + Generate Academic Report
                </Text>
              </Pressable>
            </View>
          ) : (
            academicReports.map((r) => renderArtifactRow(r, true))
          )}
        </View>
      ) : null}

      {/* TAB 3: ATTENDANCE */}
      {activeTab === "attendance" ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={[styles.highlightCard, cardBg]}>
              <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>Avg Attendance</Text>
              <Text style={[styles.highlightVal, { color: tokens.successTintText }]}>
                {attMetrics.avgAttendancePct}%
              </Text>
            </View>
            <View style={[styles.highlightCard, cardBg]}>
              <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>Working Days</Text>
              <Text style={[styles.highlightVal, { color: tokens.textPrimary }]}>
                {attMetrics.workingDays}
              </Text>
            </View>
            <View style={[styles.highlightCard, cardBg]}>
              <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>Below 75%</Text>
              <Text style={[styles.highlightVal, { color: tokens.pinkTintText }]}>
                {attMetrics.below75Count}
              </Text>
            </View>
          </View>

          {[
            {
              category: "ATTENDANCE_REGISTER" as const,
              title: "Monthly Attendance Register",
              desc: "Day-by-day student presence log",
              format: "PDF" as const,
              cta: "Export PDF",
            },
            {
              category: "ATTENDANCE_LOW" as const,
              title: "Low Attendance Alert List",
              desc: "Students below 75% threshold",
              format: "CSV" as const,
              cta: "Export XLS",
            },
            {
              category: "ATTENDANCE_TERM" as const,
              title: "Term-wise Attendance Summary",
              desc: "Cumulative term percentage",
              format: "PDF" as const,
              cta: "Export PDF",
            },
          ].map((def) => (
            <View key={def.category} style={[styles.actionCard, cardBg]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>{def.title}</Text>
                <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>{def.desc}</Text>
              </View>
              <Pressable
                disabled={generating}
                onPress={() =>
                  void onGenerateReport({
                    category: def.category,
                    title: `${currentClassLabel} – ${def.title}`,
                    format: def.format,
                    dateRangeLabel: filters.period || "This Term",
                  })
                }
              >
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.exportPill}
                >
                  <Text style={styles.exportPillText}>{def.cta}</Text>
                </LinearGradient>
              </Pressable>
            </View>
          ))}

          {attendanceReports.length > 0 ? (
            <View style={{ gap: 8, marginTop: 4 }}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                Generated Attendance Reports
              </Text>
              {attendanceReports.map((r) => renderArtifactRow(r, true))}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* TAB 4: OTHER REPORTS */}
      {activeTab === "other" ? (
        <View style={{ gap: 10 }}>
          {[
            {
              category: "ASSESSMENT" as const,
              title: "Assessment Analytics Report",
              desc: "Quiz, assignment & test scores",
              tone: "success" as const,
            },
            {
              category: "HOMEWORK" as const,
              title: "Homework Completion Report",
              desc: "Submission rates & late entries",
              tone: "blue" as const,
            },
            {
              category: "SYLLABUS" as const,
              title: "Syllabus Coverage Report",
              desc: "Unit-wise completion status",
              tone: "primary" as const,
            },
          ].map((def) => (
            <View key={def.category} style={[styles.actionCard, cardBg]}>
              <View style={[styles.catIconWrap, { backgroundColor: toneBg(def.tone) }]}>
                {tileIcon(def.category, def.tone)}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  {def.title}
                </Text>
                <Text numberOfLines={1} style={[styles.cardMeta, { color: tokens.textSecondary }]}>
                  {def.desc}
                </Text>
              </View>
              <Pressable
                onPress={() =>
                  openModalFor(def.category, def.title, `${currentClassLabel} – ${def.title}`)
                }
              >
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.exportPill}
                >
                  <Text style={styles.exportPillText}>Export</Text>
                </LinearGradient>
              </Pressable>
            </View>
          ))}

          <View style={[styles.actionCard, cardBg]}>
            <View style={[styles.catIconWrap, { backgroundColor: tokens.warningTintBg }]}>
              <Clock size={18} color={tokens.warningTintText} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Scheduled Weekly Digest
              </Text>
              <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>
                Auto-generated every Friday
              </Text>
            </View>
            <View style={[styles.badgePill, { backgroundColor: tokens.warningTintBg }]}>
              <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.warningTintText }}>
                Scheduled
              </Text>
            </View>
          </View>

          {otherReports.length > 0 ? (
            <View style={{ gap: 8, marginTop: 4 }}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                Saved Other Reports
              </Text>
              {otherReports.map((r) => renderArtifactRow(r, true))}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* GENERATE CUSTOM REPORT MODAL */}
      <Modal
        visible={modalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, cardBg]}>
            <View style={[styles.modalHeader, { borderBottomColor: tokens.surfaceBorder }]}>
              <Text numberOfLines={1} style={[styles.sectionTitle, { color: tokens.textPrimary, flex: 1 }]}>
                {modalHeading}
              </Text>
              <Pressable
                accessibilityLabel="Close modal"
                onPress={() => setModalOpen(false)}
                style={[styles.circleBtn, { backgroundColor: tokens.surfaceCard }]}
              >
                <X size={16} color={tokens.textSecondary} />
              </Pressable>
            </View>

            <View style={{ gap: 10, marginTop: 12 }}>
              <View>
                <Text style={[styles.fieldLabel, { color: tokens.textSecondary }]}>Report Title</Text>
                <TextInput
                  value={reportTitle}
                  onChangeText={setReportTitle}
                  placeholder="Enter report title"
                  placeholderTextColor={tokens.textSecondary}
                  style={[
                    styles.input,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder, color: tokens.textPrimary },
                    webNoOutline,
                  ]}
                />
              </View>

              <View>
                <Text style={[styles.fieldLabel, { color: tokens.textSecondary }]}>Export Format</Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {(["PDF", "CSV"] as const).map((fmt) => {
                    const active = format === fmt;
                    return (
                      <Pressable
                        key={fmt}
                        onPress={() => setFormat(fmt)}
                        style={[
                          styles.formatChoice,
                          {
                            backgroundColor: active ? tokens.lavenderBg : tokens.surfaceCard,
                            borderColor: active ? tokens.primary : tokens.surfaceBorder,
                          },
                        ]}
                      >
                        {fmt === "PDF" ? (
                          <FileText size={16} color={tokens.primary} />
                        ) : (
                          <FileSpreadsheet size={16} color={tokens.successTintText} />
                        )}
                        <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.textPrimary }}>
                          {fmt === "PDF" ? "PDF Document" : "Excel Sheet"}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View>
                <Text style={[styles.fieldLabel, { color: tokens.textSecondary }]}>Date Range</Text>
                <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                  {["This Term", "Last 30 Days", "Full Year"].map((rng) => {
                    const active = dateRange === rng;
                    return (
                      <Pressable
                        key={rng}
                        onPress={() => setDateRange(rng)}
                        style={[
                          styles.rangePill,
                          {
                            backgroundColor: active ? tokens.lavenderBg : tokens.surfaceCard,
                            borderColor: active ? tokens.primary : tokens.surfaceBorder,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: "700",
                            color: active ? tokens.primary : tokens.textPrimary,
                          }}
                        >
                          {rng}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <Text style={{ fontSize: 11, color: tokens.textSecondary }}>
                Stored on {workspace?.storage.activeProvider === "r2" ? "Cloudflare R2" : "ImageKit / Storage"} with tenant isolation.
              </Text>
            </View>

            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 14 }}>
              <Pressable
                onPress={() => setModalOpen(false)}
                style={[styles.cancelBtn, { backgroundColor: tokens.surfaceCard }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.textSecondary }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable disabled={generating} onPress={() => void handleSubmitModal()}>
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.submitBtn}
                >
                  <Text style={styles.exportPillText}>
                    {generating ? "Generating..." : "Generate & Save"}
                  </Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  filterCard: { flexDirection: "row", gap: 6, borderRadius: 16, borderWidth: 1, padding: 6 },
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
  tabBar: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, borderWidth: 1, padding: 4 },
  tabPill: { borderRadius: 999, paddingVertical: 7, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" },
  tabText: { fontSize: 11, fontWeight: "700" },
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
  statIconWrap: { width: 30, height: 30, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  statVal: { fontSize: 16, fontWeight: "800" },
  statLabel: { fontSize: 10, fontWeight: "600", textAlign: "center", lineHeight: 13 },
  summaryCard: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, borderWidth: 1, padding: 14 },
  ringWrap: { width: 110, height: 110, alignItems: "center", justifyContent: "center" },
  ringCenter: { position: "absolute", alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  ringPct: { fontSize: 18, fontWeight: "800" },
  ringSub: { fontSize: 9.5, fontWeight: "600", textAlign: "center", marginTop: 1 },
  summaryRight: { flex: 1, borderLeftWidth: 1, paddingLeft: 12 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  smallText: { fontSize: 12, fontWeight: "500" },
  smallBold: { fontSize: 12, fontWeight: "700" },
  sectionTitle: { fontSize: 14.5, fontWeight: "800" },
  customBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  grid2: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  catTile: {
    width: "48.8%",
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  catIconWrap: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  catTitle: { fontSize: 12.5, fontWeight: "700" },
  catSub: { fontSize: 10.5, fontWeight: "500" },
  artifactCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
  },
  fmtBadge: { width: 38, height: 38, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontSize: 13, fontWeight: "700" },
  cardMeta: { fontSize: 11.5, fontWeight: "500" },
  badgePill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  circleBtn: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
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
  actionCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  exportPill: { borderRadius: 999, paddingHorizontal: 13, paddingVertical: 7 },
  exportPillText: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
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
  fieldLabel: { fontSize: 11.5, fontWeight: "600", marginBottom: 4 },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, fontWeight: "500" },
  formatChoice: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
  },
  rangePill: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 6 },
  cancelBtn: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 },
  submitBtn: { borderRadius: 999, paddingHorizontal: 18, paddingVertical: 9 },
});
