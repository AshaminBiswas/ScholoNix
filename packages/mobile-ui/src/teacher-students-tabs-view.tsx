import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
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
import {
  ArrowLeft,
  Award,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  Edit3,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Lock,
  Mail,
  MessageSquare,
  Percent,
  Phone,
  TrendingUp,
  Users,
  X,
  XCircle,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  SPACING,
  type ResolvedThemeMode,
  type TeacherRosterStudentItem,
  type TeacherStudentsReportSummary,
} from "@scholonix/mobile-shared";

export type TeacherStudentsTab = "list" | "attendance" | "performance" | "reports";
export type TeacherStudentReportKind = "list" | "attendance" | "performance" | "subjects";
export type TeacherStudentReportFormat = "pdf" | "csv";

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

function formatDob(raw?: string | null): string {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function StudentModuleTabBar({
  mode,
  activeTab,
  onSelectTab,
  labels,
}: {
  mode: ResolvedThemeMode;
  activeTab: TeacherStudentsTab;
  onSelectTab: (tab: TeacherStudentsTab) => void;
  labels?: Partial<Record<TeacherStudentsTab, string>>;
}) {
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const tabs: Array<{ key: TeacherStudentsTab; label: string }> = [
    { key: "list", label: labels?.list ?? "Student List" },
    { key: "attendance", label: labels?.attendance ?? "Attendance" },
    { key: "performance", label: labels?.performance ?? "Performance" },
    { key: "reports", label: labels?.reports ?? "Reports" },
  ];

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.tabBarWrap,
        { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
      ]}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabBarRow}
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          if (active) {
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: true }}
                onPress={() => onSelectTab(tab.key)}
                style={webNoOutline}
              >
                <LinearGradient
                  colors={[tokens.primary, tokens.deepPurple]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.tabPillActive}
                >
                  <Text style={styles.tabTextActive}>{tab.label}</Text>
                </LinearGradient>
              </Pressable>
            );
          }
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: false }}
              onPress={() => onSelectTab(tab.key)}
              style={[styles.tabPill, webNoOutline]}
            >
              <Text style={[styles.tabText, { color: tokens.textPrimary }]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function PickerChipModal({
  visible,
  title,
  options,
  selectedValue,
  onSelect,
  onClose,
  mode,
}: {
  visible: boolean;
  title: string;
  options: Array<{ value: string; label: string }>;
  selectedValue: string;
  onSelect: (value: string) => void;
  onClose: () => void;
  mode: ResolvedThemeMode;
}) {
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalOverlay} onPress={onClose}>
        <Pressable
          style={[
            styles.pickerSheet,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
          ]}
          onPress={(e) => e.stopPropagation?.()}
        >
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>{title}</Text>
            <Pressable onPress={onClose} style={webNoOutline} accessibilityLabel="Close">
              <X size={20} color={tokens.textMuted} />
            </Pressable>
          </View>
          <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 8 }}>
            {options.map((opt) => {
              const active = opt.value === selectedValue;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => {
                    onSelect(opt.value);
                    onClose();
                  }}
                  style={[
                    styles.pickerOption,
                    webNoOutline,
                    {
                      backgroundColor: active ? tokens.lavenderBg : tokens.surfaceCard,
                      borderColor: active ? tokens.primary : tokens.surfaceBorder,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 13.5,
                      fontWeight: active ? "800" : "600",
                      color: active ? tokens.primary : tokens.textPrimary,
                    }}
                  >
                    {opt.label}
                  </Text>
                  {active ? <CheckCircle2 size={16} color={tokens.primary} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function StudentAttendanceTabView({
  mode,
  summary,
  loading,
  error,
  onRetry,
  selectedDate,
  selectedClass,
  selectedSection,
  classOptions,
  sectionOptions,
  onChangeDate,
  onChangeClass,
  onChangeSection,
  onOpenStudent,
  onOpenFullReport,
}: {
  mode: ResolvedThemeMode;
  summary: TeacherStudentsReportSummary | undefined;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  selectedDate: string;
  selectedClass: string;
  selectedSection: string;
  classOptions: string[];
  sectionOptions: string[];
  onChangeDate: (iso: string) => void;
  onChangeClass: (cls: string) => void;
  onChangeSection: (sec: string) => void;
  onOpenStudent: (studentId: string) => void;
  onOpenFullReport: () => void;
}) {
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [sectionModalOpen, setSectionModalOpen] = useState(false);
  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [draftDate, setDraftDate] = useState(selectedDate);

  const att = summary?.attendance;
  const rows = att?.rows ?? [];

  const accents = [
    { bg: tokens.lavenderBg, fg: tokens.primary },
    { bg: tokens.blueTintBg, fg: tokens.electricBlue },
    { bg: tokens.warningTintBg, fg: tokens.warning },
    { bg: tokens.pinkTintBg, fg: tokens.pink },
  ] as const;

  return (
    <View style={{ gap: 12 }}>
      {/* 4 Summary Cards */}
      <View style={styles.metricGrid4}>
        <View
          style={[
            styles.metricCard4,
            { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.metricCardTop}>
            <View style={[styles.metricIconBox, { backgroundColor: tokens.surfaceElevated }]}>
              <Users size={14} color={tokens.primary} />
            </View>
            <Text style={[styles.metricValue4, { color: tokens.textPrimary }]}>
              {att?.total ?? 0}
            </Text>
          </View>
          <Text style={[styles.metricLabel4, { color: tokens.textPrimary }]} numberOfLines={1}>
            Total
          </Text>
        </View>

        <View
          style={[
            styles.metricCard4,
            { backgroundColor: tokens.successTintBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.metricCardTop}>
            <View style={[styles.metricIconBox, { backgroundColor: tokens.surfaceElevated }]}>
              <CheckCircle2 size={14} color={tokens.successTintText} />
            </View>
            <Text style={[styles.metricValue4, { color: tokens.textPrimary }]}>
              {att?.present ?? 0}
            </Text>
          </View>
          <Text style={[styles.metricLabel4, { color: tokens.successTintText }]} numberOfLines={1}>
            Present
          </Text>
        </View>

        <View
          style={[
            styles.metricCard4,
            { backgroundColor: tokens.pinkTintBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.metricCardTop}>
            <View style={[styles.metricIconBox, { backgroundColor: tokens.surfaceElevated }]}>
              <XCircle size={14} color={tokens.pinkTintText} />
            </View>
            <Text style={[styles.metricValue4, { color: tokens.textPrimary }]}>
              {att?.absent ?? 0}
            </Text>
          </View>
          <Text style={[styles.metricLabel4, { color: tokens.pinkTintText }]} numberOfLines={1}>
            Absent
          </Text>
        </View>

        <View
          style={[
            styles.metricCard4,
            { backgroundColor: tokens.blueTintBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.metricCardTop}>
            <View style={[styles.metricIconBox, { backgroundColor: tokens.surfaceElevated }]}>
              <Percent size={13} color={tokens.electricBlue} />
            </View>
            <Text style={[styles.metricValue4Sm, { color: tokens.textPrimary }]}>
              {att?.ratePct !== null && att?.ratePct !== undefined ? `${Math.round(att.ratePct)}%` : "—"}
            </Text>
          </View>
          <Text style={[styles.metricLabel4, { color: tokens.blueTintText }]} numberOfLines={1}>
            Rate
          </Text>
        </View>
      </View>

      {/* Date / Class / Section Filters */}
      <View style={styles.filterGrid3}>
        <Pressable
          onPress={() => {
            setDraftDate(selectedDate);
            setDateModalOpen(true);
          }}
          style={[
            styles.filterCard,
            webNoOutline,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Text style={[styles.filterCardLabel, { color: tokens.textMuted }]}>Date</Text>
          <Text style={[styles.filterCardValue, { color: tokens.textPrimary }]} numberOfLines={1}>
            {selectedDate}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setClassModalOpen(true)}
          style={[
            styles.filterCard,
            webNoOutline,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Text style={[styles.filterCardLabel, { color: tokens.textMuted }]}>Class</Text>
          <Text style={[styles.filterCardValue, { color: tokens.textPrimary }]} numberOfLines={1}>
            {selectedClass === "ALL" ? "All Classes" : selectedClass}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setSectionModalOpen(true)}
          style={[
            styles.filterCard,
            webNoOutline,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Text style={[styles.filterCardLabel, { color: tokens.textMuted }]}>Section</Text>
          <Text style={[styles.filterCardValue, { color: tokens.textPrimary }]} numberOfLines={1}>
            {selectedSection === "ALL" ? "All Sec" : `Sec ${selectedSection}`}
          </Text>
        </Pressable>
      </View>

      {error ? (
        <View
          style={[
            styles.inlineCard,
            { backgroundColor: tokens.pinkTintBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.pinkTintText, flex: 1 }}>
            {error}
          </Text>
          <Pressable onPress={onRetry} style={webNoOutline}>
            <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.primary }}>Retry</Text>
          </Pressable>
        </View>
      ) : null}

      {loading && rows.length === 0 ? (
        <View style={{ paddingVertical: 28, alignItems: "center" }}>
          <ActivityIndicator size="small" color={tokens.primary} />
        </View>
      ) : rows.length === 0 ? (
        <View
          style={[
            styles.emptyBox,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
          ]}
        >
          <CalendarCheck size={24} color={tokens.primary} />
          <Text style={{ fontSize: 14, fontWeight: "800", color: tokens.textPrimary }}>
            No attendance records found
          </Text>
          <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
            Mark attendance or adjust the selected class, section, or date.
          </Text>
        </View>
      ) : (
        <View style={{ gap: 9 }}>
          {rows.map((row, idx) => {
            const av = accents[idx % accents.length]!;
            const badge =
              row.dateStatus === "PRESENT"
                ? { bg: tokens.successTintBg, fg: tokens.successTintText, label: "Present" }
                : row.dateStatus === "ON_LEAVE"
                  ? { bg: tokens.warningTintBg, fg: tokens.warningTintText, label: "On Leave" }
                  : row.dateStatus === "ABSENT"
                    ? { bg: tokens.pinkTintBg, fg: tokens.pinkTintText, label: "Absent" }
                    : row.dateStatus === "LATE"
                      ? { bg: tokens.blueTintBg, fg: tokens.blueTintText, label: "Late" }
                      : { bg: tokens.surfaceCard, fg: tokens.textMuted, label: "Unmarked" };

            return (
              <Pressable
                key={row.studentId}
                onPress={() => onOpenStudent(row.studentId)}
                style={[
                  styles.rowCard,
                  webNoOutline,
                  { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={styles.rowLeft}>
                  <View style={[styles.avatarCircle, { backgroundColor: av.bg }]}>
                    <Text style={{ fontSize: 13, fontWeight: "800", color: av.fg }}>
                      {initialsOf(row.studentName)}
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.rowTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                      {row.studentName}
                    </Text>
                    <Text style={[styles.rowMeta, { color: tokens.textMuted }]} numberOfLines={1}>
                      Roll {row.rollNumber || row.admissionNumber} • Monthly:{" "}
                      {row.monthlyAttendancePct !== null ? `${row.monthlyAttendancePct}%` : "N/A"}
                    </Text>
                  </View>
                </View>
                <View style={[styles.statusPill, { backgroundColor: badge.bg }]}>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: badge.fg }}>
                    {badge.label}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      {/* Monthly Summary Card */}
      <View
        style={[
          styles.summaryCard,
          { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
        ]}
      >
        <View style={styles.summaryHeader}>
          <Text style={[styles.summaryTitle, { color: tokens.textPrimary }]}>
            {att?.monthLabel ?? "Monthly"} Summary
          </Text>
          <Pressable onPress={onOpenFullReport} style={webNoOutline}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
              Full Report →
            </Text>
          </Pressable>
        </View>
        <Text style={[styles.summarySub, { color: tokens.textMuted }]}>
          {att?.workingDays ?? 0} Working Days • Class Avg Attendance:{" "}
          {att?.classAvgPct !== null && att?.classAvgPct !== undefined
            ? `${att.classAvgPct}%`
            : "No sessions marked"}
        </Text>
      </View>

      <PickerChipModal
        visible={classModalOpen}
        title="Select Class"
        mode={mode}
        selectedValue={selectedClass}
        options={[
          { value: "ALL", label: "All Classes" },
          ...classOptions.map((c) => ({ value: c, label: c })),
        ]}
        onSelect={onChangeClass}
        onClose={() => setClassModalOpen(false)}
      />

      <PickerChipModal
        visible={sectionModalOpen}
        title="Select Section"
        mode={mode}
        selectedValue={selectedSection}
        options={[
          { value: "ALL", label: "All Sections" },
          ...sectionOptions.map((s) => ({ value: s, label: `Section ${s}` })),
        ]}
        onSelect={onChangeSection}
        onClose={() => setSectionModalOpen(false)}
      />

      <Modal
        visible={dateModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDateModalOpen(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setDateModalOpen(false)}>
          <Pressable
            style={[
              styles.pickerSheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
            onPress={(e) => e.stopPropagation?.()}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                Attendance Date (YYYY-MM-DD)
              </Text>
              <Pressable onPress={() => setDateModalOpen(false)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>
            <TextInput
              value={draftDate}
              onChangeText={setDraftDate}
              placeholder="2026-12-22"
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.inputBox,
                webNoOutline,
                {
                  backgroundColor: tokens.surfaceCard,
                  borderColor: tokens.surfaceBorder,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <Pressable
              onPress={() => {
                if (/^\d{4}-\d{2}-\d{2}$/.test(draftDate.trim())) {
                  onChangeDate(draftDate.trim());
                  setDateModalOpen(false);
                }
              }}
              style={webNoOutline}
            >
              <LinearGradient
                colors={[tokens.primary, tokens.deepPurple]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.primaryGradBtn}
              >
                <Text style={styles.primaryGradBtnText}>Apply Date</Text>
              </LinearGradient>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

export function StudentPerformanceTabView({
  mode,
  summary,
  loading,
  error,
  onRetry,
  selectedExamId,
  selectedClassSection,
  onChangeExamId,
  onChangeClassSection,
  onOpenStudent,
}: {
  mode: ResolvedThemeMode;
  summary: TeacherStudentsReportSummary | undefined;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  selectedExamId: string;
  selectedClassSection: string;
  onChangeExamId: (examId: string) => void;
  onChangeClassSection: (clsSec: string) => void;
  onOpenStudent: (studentId: string) => void;
}) {
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [classModalOpen, setClassModalOpen] = useState(false);

  const perf = summary?.performance;
  const rows = perf?.rows ?? [];
  const subjectAverages = perf?.subjectAverages ?? [];
  const availableExams = summary?.availableExams ?? [];
  const classSections = summary?.availableClassSections ?? [];

  const barColors = [
    { track: tokens.lavenderBg, fill: tokens.primary, label: tokens.primary },
    { track: tokens.blueTintBg, fill: tokens.electricBlue, label: tokens.blueTintText },
    { track: tokens.successTintBg, fill: tokens.successTintText, label: tokens.successTintText },
    { track: tokens.warningTintBg, fill: tokens.warning, label: tokens.warningTintText },
  ] as const;

  const accents = [
    { bg: tokens.lavenderBg, fg: tokens.primary },
    { bg: tokens.blueTintBg, fg: tokens.electricBlue },
    { bg: tokens.successTintBg, fg: tokens.successTintText },
  ] as const;

  return (
    <View style={{ gap: 12 }}>
      {/* 4 Performance Metric Cards */}
      <View style={styles.metricGrid4}>
        <View
          style={[
            styles.metricCardPerf,
            { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Text style={[styles.metricValue4, { color: tokens.primary }]}>
            {perf?.overallPct !== null && perf?.overallPct !== undefined
              ? `${Math.round(perf.overallPct)}%`
              : "—"}
          </Text>
          <Text style={[styles.metricLabel4, { color: tokens.textPrimary }]} numberOfLines={1}>
            Overall
          </Text>
        </View>
        <View
          style={[
            styles.metricCardPerf,
            { backgroundColor: tokens.blueTintBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Text style={[styles.metricValue4, { color: tokens.blueTintText }]}>
            {perf?.averageMarks !== null && perf?.averageMarks !== undefined
              ? Math.round(perf.averageMarks)
              : "—"}
          </Text>
          <Text style={[styles.metricLabel4, { color: tokens.blueTintText }]} numberOfLines={1}>
            Average
          </Text>
        </View>
        <View
          style={[
            styles.metricCardPerf,
            { backgroundColor: tokens.successTintBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Text style={[styles.metricValue4, { color: tokens.successTintText }]}>
            {perf?.highestMarks !== null && perf?.highestMarks !== undefined
              ? Math.round(perf.highestMarks)
              : "—"}
          </Text>
          <Text style={[styles.metricLabel4, { color: tokens.successTintText }]} numberOfLines={1}>
            Highest
          </Text>
        </View>
        <View
          style={[
            styles.metricCardPerf,
            { backgroundColor: tokens.pinkTintBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Text style={[styles.metricValue4, { color: tokens.pinkTintText }]}>
            {perf?.lowestMarks !== null && perf?.lowestMarks !== undefined
              ? Math.round(perf.lowestMarks)
              : "—"}
          </Text>
          <Text style={[styles.metricLabel4, { color: tokens.pinkTintText }]} numberOfLines={1}>
            Lowest
          </Text>
        </View>
      </View>

      {/* Exam & Class/Section Filters */}
      <View style={styles.filterGrid2}>
        <Pressable
          onPress={() => setExamModalOpen(true)}
          style={[
            styles.filterCard,
            webNoOutline,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Text style={[styles.filterCardLabel, { color: tokens.textMuted }]}>Examination</Text>
          <Text style={[styles.filterCardValue, { color: tokens.textPrimary }]} numberOfLines={1}>
            {perf?.examTitle || "Select Exam"}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setClassModalOpen(true)}
          style={[
            styles.filterCard,
            webNoOutline,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Text style={[styles.filterCardLabel, { color: tokens.textMuted }]}>Class & Section</Text>
          <Text style={[styles.filterCardValue, { color: tokens.textPrimary }]} numberOfLines={1}>
            {selectedClassSection === "ALL" ? "All Assigned" : selectedClassSection.replace("::", " – Sec ")}
          </Text>
        </Pressable>
      </View>

      {error ? (
        <View
          style={[
            styles.inlineCard,
            { backgroundColor: tokens.pinkTintBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.pinkTintText, flex: 1 }}>
            {error}
          </Text>
          <Pressable onPress={onRetry} style={webNoOutline}>
            <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.primary }}>Retry</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Subject-Wise Average */}
      <View
        style={[
          styles.summaryCard,
          { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder, gap: 10 },
        ]}
      >
        <Text style={[styles.summaryTitle, { color: tokens.textPrimary }]}>
          Subject-Wise Average
        </Text>
        {subjectAverages.length === 0 ? (
          <Text style={[styles.summarySub, { color: tokens.textMuted }]}>
            {loading
              ? "Loading subject performance..."
              : "No marks entered for this examination yet."}
          </Text>
        ) : (
          <View style={{ gap: 10 }}>
            {subjectAverages.map((subj, idx) => {
              const palette = barColors[idx % barColors.length]!;
              const widthPct = `${Math.max(4, Math.min(100, Math.round(subj.averagePct)))}%` as const;
              return (
                <View key={subj.subjectName} style={{ gap: 4 }}>
                  <View style={styles.summaryHeader}>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.textPrimary }}>
                      {subj.subjectName}
                    </Text>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: palette.label }}>
                      {subj.averagePct}%
                    </Text>
                  </View>
                  <View style={[styles.progressTrack, { backgroundColor: palette.track }]}>
                    <View
                      style={[
                        styles.progressFill,
                        { backgroundColor: palette.fill, width: widthPct },
                      ]}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* Student-wise Performance List */}
      {loading && rows.length === 0 ? (
        <View style={{ paddingVertical: 20, alignItems: "center" }}>
          <ActivityIndicator size="small" color={tokens.primary} />
        </View>
      ) : rows.length === 0 ? (
        <View
          style={[
            styles.emptyBox,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
          ]}
        >
          <TrendingUp size={24} color={tokens.primary} />
          <Text style={{ fontSize: 14, fontWeight: "800", color: tokens.textPrimary }}>
            No evaluated results yet
          </Text>
          <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
            Enter marks in Exams & Results to see student performance analytics here.
          </Text>
        </View>
      ) : (
        <View style={{ gap: 9 }}>
          {rows.map((row, idx) => {
            const av = accents[idx % accents.length]!;
            const isPass = row.resultStatus === "PASS";
            const gradeBg = isPass
              ? row.percentage >= 80
                ? tokens.successTintBg
                : tokens.blueTintBg
              : tokens.pinkTintBg;
            const gradeFg = isPass
              ? row.percentage >= 80
                ? tokens.successTintText
                : tokens.blueTintText
              : tokens.pinkTintText;

            return (
              <Pressable
                key={row.studentId}
                onPress={() => onOpenStudent(row.studentId)}
                style={[
                  styles.rowCard,
                  webNoOutline,
                  { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={styles.rowLeft}>
                  <View style={[styles.avatarCircle, { backgroundColor: av.bg }]}>
                    <Text style={{ fontSize: 13, fontWeight: "800", color: av.fg }}>
                      {initialsOf(row.studentName)}
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.rowTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                      {row.studentName} {row.rollNumber ? `(Roll ${row.rollNumber})` : ""}
                    </Text>
                    <Text style={[styles.rowMeta, { color: tokens.textMuted }]} numberOfLines={1}>
                      {row.obtainedMarks} / {row.maxMarks} • {row.percentage}% •{" "}
                      {row.resultStatus === "PASS"
                        ? "Pass"
                        : row.resultStatus === "ABSENT"
                          ? "Absent"
                          : "Fail"}
                    </Text>
                  </View>
                </View>
                <View style={[styles.statusPill, { backgroundColor: gradeBg }]}>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: gradeFg }}>
                    Grade {row.grade}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      <PickerChipModal
        visible={examModalOpen}
        title="Select Examination"
        mode={mode}
        selectedValue={selectedExamId || perf?.examId || ""}
        options={
          availableExams.length > 0
            ? availableExams.map((e) => ({
                value: e.examId,
                label: `${e.title} (${e.academicYear})`,
              }))
            : [{ value: "", label: "No exams scheduled" }]
        }
        onSelect={(val) => {
          if (val) onChangeExamId(val);
        }}
        onClose={() => setExamModalOpen(false)}
      />

      <PickerChipModal
        visible={classModalOpen}
        title="Select Class & Section"
        mode={mode}
        selectedValue={selectedClassSection}
        options={[
          { value: "ALL", label: "All Assigned Classes" },
          ...classSections.map((cs) => ({
            value: `${cs.className}::${cs.sectionName}`,
            label: `${cs.className} – Sec ${cs.sectionName} (${cs.studentCount})`,
          })),
        ]}
        onSelect={onChangeClassSection}
        onClose={() => setClassModalOpen(false)}
      />
    </View>
  );
}

export function StudentReportsTabView({
  mode,
  summary,
  selectedClassSection,
  selectedAcademicYear,
  onChangeClassSection,
  onChangeAcademicYear,
  onExport,
  exportingKey,
}: {
  mode: ResolvedThemeMode;
  summary: TeacherStudentsReportSummary | undefined;
  selectedClassSection: string;
  selectedAcademicYear: string;
  onChangeClassSection: (clsSec: string) => void;
  onChangeAcademicYear: (year: string) => void;
  onExport: (type: TeacherStudentReportKind, format: TeacherStudentReportFormat) => void;
  exportingKey: string | null;
}) {
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [yearModalOpen, setYearModalOpen] = useState(false);

  const classSections = summary?.availableClassSections ?? [];
  const academicYears = summary?.availableAcademicYears ?? [];
  const totalStudents = summary?.totalStudents ?? 0;

  const cards: Array<{
    type: TeacherStudentReportKind;
    title: string;
    subtitle: string;
    iconBg: string;
    iconColor: string;
    Icon: typeof Users;
  }> = [
    {
      type: "list",
      title: "Student List Report",
      subtitle: `Directory, roll & status • ${totalStudents} students`,
      iconBg: tokens.lavenderBg,
      iconColor: tokens.primary,
      Icon: Users,
    },
    {
      type: "attendance",
      title: "Student Attendance Report",
      subtitle: "Monthly attendance & leave log",
      iconBg: tokens.blueTintBg,
      iconColor: tokens.electricBlue,
      Icon: CalendarCheck,
    },
    {
      type: "performance",
      title: "Academic Performance",
      subtitle: "Exam totals, grades & pass rates",
      iconBg: tokens.successTintBg,
      iconColor: tokens.successTintText,
      Icon: Award,
    },
    {
      type: "subjects",
      title: "Subject-Wise Performance",
      subtitle: "Subject averages & top scorers",
      iconBg: tokens.warningTintBg,
      iconColor: tokens.warning,
      Icon: BookOpen,
    },
  ];

  return (
    <View style={{ gap: 12 }}>
      {/* Report Filters */}
      <View
        style={[
          styles.summaryCard,
          { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
        ]}
      >
        <View style={styles.filterGrid2}>
          <Pressable
            onPress={() => setClassModalOpen(true)}
            style={[
              styles.reportSelectBox,
              webNoOutline,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Text style={[styles.filterCardLabel, { color: tokens.textMuted }]}>
              Class & Section
            </Text>
            <Text style={[styles.filterCardValue, { color: tokens.textPrimary }]} numberOfLines={1}>
              {selectedClassSection === "ALL"
                ? "All Assigned"
                : selectedClassSection.replace("::", " – Sec ")}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setYearModalOpen(true)}
            style={[
              styles.reportSelectBox,
              webNoOutline,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Text style={[styles.filterCardLabel, { color: tokens.textMuted }]}>
              Academic Year
            </Text>
            <Text style={[styles.filterCardValue, { color: tokens.textPrimary }]} numberOfLines={1}>
              {selectedAcademicYear === "ALL" ? "All Years" : selectedAcademicYear}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Report Cards */}
      <View style={{ gap: 10 }}>
        {cards.map((card) => {
          const IconComp = card.Icon;
          const pdfKey = `${card.type}-pdf`;
          const csvKey = `${card.type}-csv`;
          return (
            <View
              key={card.type}
              style={[
                styles.reportCard,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.rowLeft}>
                <View style={[styles.reportIconBox, { backgroundColor: card.iconBg }]}>
                  <IconComp size={20} color={card.iconColor} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.rowTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                    {card.title}
                  </Text>
                  <Text style={[styles.rowMeta, { color: tokens.textMuted }]} numberOfLines={1}>
                    {card.subtitle}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Pressable
                  disabled={Boolean(exportingKey)}
                  onPress={() => onExport(card.type, "pdf")}
                  style={[
                    styles.exportBtn,
                    webNoOutline,
                    { backgroundColor: tokens.pinkTintBg, opacity: exportingKey ? 0.65 : 1 },
                  ]}
                >
                  {exportingKey === pdfKey ? (
                    <ActivityIndicator size="small" color={tokens.pinkTintText} />
                  ) : (
                    <>
                      <FileText size={12} color={tokens.pinkTintText} />
                      <Text style={{ fontSize: 11, fontWeight: "800", color: tokens.pinkTintText }}>
                        PDF
                      </Text>
                    </>
                  )}
                </Pressable>
                <Pressable
                  disabled={Boolean(exportingKey)}
                  onPress={() => onExport(card.type, "csv")}
                  style={[
                    styles.exportBtn,
                    webNoOutline,
                    { backgroundColor: tokens.successTintBg, opacity: exportingKey ? 0.65 : 1 },
                  ]}
                >
                  {exportingKey === csvKey ? (
                    <ActivityIndicator size="small" color={tokens.successTintText} />
                  ) : (
                    <>
                      <FileSpreadsheet size={12} color={tokens.successTintText} />
                      <Text style={{ fontSize: 11, fontWeight: "800", color: tokens.successTintText }}>
                        XLS
                      </Text>
                    </>
                  )}
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>

      <PickerChipModal
        visible={classModalOpen}
        title="Select Class & Section"
        mode={mode}
        selectedValue={selectedClassSection}
        options={[
          { value: "ALL", label: "All Assigned Classes" },
          ...classSections.map((cs) => ({
            value: `${cs.className}::${cs.sectionName}`,
            label: `${cs.className} – Sec ${cs.sectionName} (${cs.studentCount})`,
          })),
        ]}
        onSelect={onChangeClassSection}
        onClose={() => setClassModalOpen(false)}
      />

      <PickerChipModal
        visible={yearModalOpen}
        title="Select Academic Year"
        mode={mode}
        selectedValue={selectedAcademicYear}
        options={[
          { value: "ALL", label: "All Academic Years" },
          ...academicYears.map((y) => ({ value: y, label: y })),
        ]}
        onSelect={onChangeAcademicYear}
        onClose={() => setYearModalOpen(false)}
      />
    </View>
  );
}

export function StudentProfileDetailModal({
  mode,
  student,
  visible,
  onClose,
  onCallGuardian,
  onAddRemark,
  onOpenAttendance,
  onOpenPerformance,
  onOpenHomework,
  onSavePermittedFields,
  savingEdit,
}: {
  mode: ResolvedThemeMode;
  student: TeacherRosterStudentItem | null;
  visible: boolean;
  onClose: () => void;
  onCallGuardian: (stu: TeacherRosterStudentItem) => void;
  onAddRemark: (stu: TeacherRosterStudentItem) => void;
  onOpenAttendance: () => void;
  onOpenPerformance: () => void;
  onOpenHomework: () => void;
  onSavePermittedFields: (patch: {
    studentId: string;
    rollNumber: string;
    status: "ACTIVE" | "ON_LEAVE" | "INACTIVE";
  }) => Promise<void>;
  savingEdit: boolean;
}) {
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const [editOpen, setEditOpen] = useState(false);
  const [draftRoll, setDraftRoll] = useState("");
  const [draftStatus, setDraftStatus] = useState<"ACTIVE" | "ON_LEAVE" | "INACTIVE">("ACTIVE");

  const openEditModal = () => {
    if (!student) return;
    setDraftRoll(student.rollNumber ?? "");
    setDraftStatus(
      student.status === "ON_LEAVE"
        ? "ON_LEAVE"
        : student.status === "INACTIVE"
          ? "INACTIVE"
          : "ACTIVE",
    );
    setEditOpen(true);
  };

  if (!student) return null;

  const statusMeta =
    student.status === "ON_LEAVE"
      ? { bg: tokens.warningTintBg, fg: tokens.warningTintText, dot: tokens.warning, label: "On Leave" }
      : student.status === "INACTIVE"
        ? { bg: tokens.pinkTintBg, fg: tokens.pinkTintText, dot: tokens.pink, label: "Inactive" }
        : { bg: tokens.successTintBg, fg: tokens.successTintText, dot: tokens.successTintText, label: "Active" };

  const subjects =
    student.assignedSubjects && student.assignedSubjects.length > 0
      ? student.assignedSubjects
      : student.subjectName
        ? [student.subjectName]
        : [];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: tokens.canvasBg }}>
        {/* Gradient Header */}
        <LinearGradient
          colors={[tokens.deepPurple, tokens.primary, tokens.electricBlue]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.profileHeader}
        >
          <View style={styles.profileHeaderRow}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
              <Pressable
                onPress={onClose}
                accessibilityLabel="Back to Students"
                style={[styles.headerIconCircle, webNoOutline]}
              >
                <ArrowLeft size={18} color="#FFFFFF" />
              </Pressable>
              <Text style={styles.profileHeaderTitle} numberOfLines={1}>
                Student Profile
              </Text>
            </View>
            <Pressable
              onPress={openEditModal}
              style={[styles.headerEditPill, webNoOutline]}
            >
              <Edit3 size={14} color={tokens.deepPurple} />
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.deepPurple }}>Edit</Text>
            </Pressable>
          </View>
        </LinearGradient>

        <ScrollView
          contentContainerStyle={{ padding: SPACING.md, gap: 12, paddingBottom: 36 }}
          style={{ marginTop: -20 }}
        >
          {/* Identity Card */}
          <View
            style={[
              styles.profileCard,
              {
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                backgroundColor: tokens.surfaceElevated,
                borderColor: tokens.surfaceBorder,
              },
            ]}
          >
            <View style={[styles.profileAvatar, { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder }]}>
              <Text style={{ fontSize: 20, fontWeight: "800", color: tokens.primary }}>
                {initialsOf(student.studentName)}
              </Text>
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                <Text style={{ fontSize: 17, fontWeight: "800", color: tokens.textPrimary, flex: 1 }} numberOfLines={1}>
                  {student.studentName}
                </Text>
                <View style={[styles.dotBadge, { backgroundColor: statusMeta.bg }]}>
                  <View style={[styles.dotCircle, { backgroundColor: statusMeta.dot }]} />
                  <Text style={{ fontSize: 11, fontWeight: "700", color: statusMeta.fg }}>
                    {statusMeta.label}
                  </Text>
                </View>
              </View>
              <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                Class {student.className} – Sec {student.sectionName}
                {student.academicYear ? ` • ${student.academicYear}` : ""}
              </Text>
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                {student.classTeacherName
                  ? `Class Teacher: ${student.classTeacherName}`
                  : student.isClassTeacher
                    ? "You are the Class Teacher"
                    : "Subject Enrollment"}
              </Text>
            </View>
          </View>

          {/* Personal & Academic Details */}
          <View
            style={[
              styles.profileCard,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder, gap: 10 },
            ]}
          >
            <Text style={[styles.summaryTitle, { color: tokens.textPrimary }]}>
              Personal & Academic Details
            </Text>
            <View style={styles.detailGrid2}>
              <View style={[styles.detailTile, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}>
                <Text style={[styles.detailTileLabel, { color: tokens.textMuted }]}>Admission No.</Text>
                <Text style={[styles.detailTileVal, { color: tokens.textPrimary }]}>
                  {student.admissionNumber}
                </Text>
              </View>
              <View style={[styles.detailTile, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}>
                <Text style={[styles.detailTileLabel, { color: tokens.textMuted }]}>Roll Number</Text>
                <Text style={[styles.detailTileVal, { color: tokens.textPrimary }]}>
                  {student.rollNumber || "—"}
                </Text>
              </View>
              <View style={[styles.detailTile, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}>
                <Text style={[styles.detailTileLabel, { color: tokens.textMuted }]}>Date of Birth</Text>
                <Text style={[styles.detailTileVal, { color: tokens.textPrimary }]}>
                  {formatDob(student.dateOfBirth)}
                </Text>
              </View>
              <View style={[styles.detailTile, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}>
                <Text style={[styles.detailTileLabel, { color: tokens.textMuted }]}>Gender</Text>
                <Text style={[styles.detailTileVal, { color: tokens.textPrimary }]}>
                  {student.gender || "—"}
                </Text>
              </View>
            </View>
            {subjects.length > 0 ? (
              <View style={{ gap: 6 }}>
                <Text style={[styles.detailTileLabel, { color: tokens.textMuted }]}>
                  Assigned Subjects
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {subjects.map((sub, i) => {
                    const chipPalette = [
                      { bg: tokens.lavenderBg, fg: tokens.primary },
                      { bg: tokens.blueTintBg, fg: tokens.blueTintText },
                      { bg: tokens.successTintBg, fg: tokens.successTintText },
                    ][i % 3]!;
                    return (
                      <View key={sub} style={[styles.statusPill, { backgroundColor: chipPalette.bg }]}>
                        <Text style={{ fontSize: 11.5, fontWeight: "700", color: chipPalette.fg }}>
                          {sub}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </View>

          {/* Parent / Guardian */}
          <View
            style={[
              styles.profileCard,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder, gap: 6 },
            ]}
          >
            <Text style={[styles.summaryTitle, { color: tokens.textPrimary, marginBottom: 4 }]}>
              Parent / Guardian
            </Text>
            <View style={[styles.kvRow, { borderBottomColor: tokens.surfaceBorder }]}>
              <Text style={[styles.detailTileLabel, { color: tokens.textMuted }]}>Guardian Name</Text>
              <Text style={[styles.detailTileVal, { color: tokens.textPrimary }]}>
                {student.guardianName || "—"}
              </Text>
            </View>
            <Pressable
              onPress={() => onCallGuardian(student)}
              style={[styles.kvRow, webNoOutline, { borderBottomColor: tokens.surfaceBorder }]}
            >
              <Text style={[styles.detailTileLabel, { color: tokens.textMuted }]}>Contact Number</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Phone size={13} color={tokens.primary} />
                <Text style={[styles.detailTileVal, { color: tokens.primary }]}>
                  {student.guardianPhone || "—"}
                </Text>
              </View>
            </Pressable>
            <View style={[styles.kvRow, { borderBottomWidth: 0 }]}>
              <Text style={[styles.detailTileLabel, { color: tokens.textMuted }]}>Email Address</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Mail size={13} color={tokens.textMuted} />
                <Text style={[styles.detailTileVal, { color: tokens.textPrimary }]} numberOfLines={1}>
                  {student.guardianEmail || "—"}
                </Text>
              </View>
            </View>
          </View>

          {/* 3 Linked Academic Summary Tiles */}
          <View style={styles.summaryGrid3}>
            <Pressable
              onPress={() => {
                onClose();
                onOpenAttendance();
              }}
              style={[
                styles.miniSummaryTile,
                webNoOutline,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.detailTileLabel, { color: tokens.textMuted }]}>Attendance</Text>
              <Text style={[styles.miniSummaryValue, { color: tokens.successTintText }]}>
                {student.monthlyAttendancePct !== null && student.monthlyAttendancePct !== undefined
                  ? `${student.monthlyAttendancePct}%`
                  : "—"}
              </Text>
              <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primary }}>
                View Log →
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                onClose();
                onOpenPerformance();
              }}
              style={[
                styles.miniSummaryTile,
                webNoOutline,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.detailTileLabel, { color: tokens.textMuted }]}>Exam Avg</Text>
              <Text style={[styles.miniSummaryValue, { color: tokens.primary }]}>
                {student.examAveragePct !== null && student.examAveragePct !== undefined
                  ? `${student.examAveragePct}%`
                  : "—"}
              </Text>
              <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primary }}>
                {student.examGrade ? `Grade ${student.examGrade} →` : "View →"}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                onClose();
                onOpenHomework();
              }}
              style={[
                styles.miniSummaryTile,
                webNoOutline,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.detailTileLabel, { color: tokens.textMuted }]}>Homework</Text>
              <Text style={[styles.miniSummaryValue, { color: tokens.blueTintText }]}>
                {student.homeworkSubmittedCount ?? 0}/{student.homeworkTotalCount ?? 0}
              </Text>
              <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primary }}>
                Submitted →
              </Text>
            </Pressable>
          </View>

          {/* Action Buttons */}
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Pressable
              onPress={() => {
                onClose();
                onAddRemark(student);
              }}
              style={[{ flex: 1 }, webNoOutline]}
            >
              <LinearGradient
                colors={[tokens.primary, tokens.deepPurple]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.primaryGradBtn}
              >
                <MessageSquare size={15} color="#FFFFFF" />
                <Text style={styles.primaryGradBtnText}>Add Remark</Text>
              </LinearGradient>
            </Pressable>
            <Pressable
              onPress={() => onCallGuardian(student)}
              style={[
                styles.secondaryOutlineBtn,
                webNoOutline,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Phone size={15} color={tokens.primary} />
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primary }}>Call</Text>
            </Pressable>
          </View>
        </ScrollView>

        {/* Role-Restricted Edit Modal */}
        <Modal
          visible={editOpen}
          transparent
          animationType="slide"
          onRequestClose={() => setEditOpen(false)}
        >
          <View style={styles.modalOverlay}>
            <View
              style={[
                styles.pickerSheet,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder, gap: 14 },
              ]}
            >
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                    Edit Permitted Fields
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
                    <Lock size={12} color={tokens.textMuted} />
                    <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
                      Core admission & identity records are locked.
                    </Text>
                  </View>
                </View>
                <Pressable onPress={() => setEditOpen(false)} style={webNoOutline}>
                  <X size={20} color={tokens.textMuted} />
                </Pressable>
              </View>

              <View style={{ gap: 6 }}>
                <Text style={[styles.filterCardLabel, { color: tokens.textPrimary }]}>
                  Roll Number
                </Text>
                <TextInput
                  value={draftRoll}
                  onChangeText={setDraftRoll}
                  placeholder="Enter roll number"
                  placeholderTextColor={tokens.textMuted}
                  style={[
                    styles.inputBox,
                    webNoOutline,
                    {
                      backgroundColor: tokens.surfaceCard,
                      borderColor: tokens.surfaceBorder,
                      color: tokens.textPrimary,
                    },
                  ]}
                />
              </View>

              <View style={{ gap: 6 }}>
                <Text style={[styles.filterCardLabel, { color: tokens.textPrimary }]}>
                  Student Status
                </Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {(
                    [
                      { key: "ACTIVE", label: "Active" },
                      { key: "ON_LEAVE", label: "On Leave" },
                      { key: "INACTIVE", label: "Inactive" },
                    ] as const
                  ).map((opt) => {
                    const active = draftStatus === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        onPress={() => setDraftStatus(opt.key)}
                        style={[
                          styles.statusChoiceChip,
                          webNoOutline,
                          {
                            backgroundColor: active ? tokens.lavenderBg : tokens.surfaceCard,
                            borderColor: active ? tokens.primary : tokens.surfaceBorder,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12.5,
                            fontWeight: "700",
                            color: active ? tokens.primary : tokens.textPrimary,
                          }}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <Pressable
                disabled={savingEdit}
                onPress={async () => {
                  await onSavePermittedFields({
                    studentId: student.studentId,
                    rollNumber: draftRoll.trim(),
                    status: draftStatus,
                  });
                  setEditOpen(false);
                }}
                style={webNoOutline}
              >
                <LinearGradient
                  colors={[tokens.primary, tokens.deepPurple]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.primaryGradBtn, { opacity: savingEdit ? 0.65 : 1 }]}
                >
                  {savingEdit ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <GraduationCap size={15} color="#FFFFFF" />
                      <Text style={styles.primaryGradBtnText}>Save Changes</Text>
                    </>
                  )}
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </Modal>
      </View>
    </Modal>
  );
}

export function StudentRightActionPill({
  mode,
  label,
  icon,
  onPress,
}: {
  mode: ResolvedThemeMode;
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
}) {
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.headerEditPill,
        webNoOutline,
        { backgroundColor: tokens.surfaceElevated },
      ]}
    >
      {icon}
      <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.deepPurple }}>{label}</Text>
    </Pressable>
  );
}

export { ChevronRight };

const styles = StyleSheet.create({
  tabBarWrap: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    padding: 4,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 3,
  },
  tabBarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  tabPillActive: {
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  tabPill: {
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  tabTextActive: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
  tabText: { fontSize: 12, fontWeight: "600" },
  metricGrid4: {
    flexDirection: "row",
    gap: 6,
  },
  metricCard4: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 9,
    gap: 6,
    justifyContent: "space-between",
  },
  metricCardPerf: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 10,
    gap: 4,
    justifyContent: "space-between",
  },
  metricCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
  },
  metricIconBox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  metricValue4: { fontSize: 17, fontWeight: "800" },
  metricValue4Sm: { fontSize: 14.5, fontWeight: "800" },
  metricLabel4: { fontSize: 11, fontWeight: "600" },
  filterGrid3: { flexDirection: "row", gap: 6 },
  filterGrid2: { flexDirection: "row", gap: 8 },
  filterCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  reportSelectBox: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  filterCardLabel: { fontSize: 11, fontWeight: "600" },
  filterCardValue: { fontSize: 12.5, fontWeight: "700" },
  inlineCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  emptyBox: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 22,
    alignItems: "center",
    gap: 6,
  },
  rowCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
    shadowColor: "#4920B8",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 2,
  },
  rowLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minWidth: 0 },
  avatarCircle: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontSize: 13.5, fontWeight: "700" },
  rowMeta: { fontSize: 11.5, fontWeight: "500", marginTop: 1 },
  statusPill: { borderRadius: RADII.pill, paddingHorizontal: 10, paddingVertical: 5 },
  summaryCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 4,
    shadowColor: "#4920B8",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 2,
  },
  summaryHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  summaryTitle: { fontSize: 14.5, fontWeight: "800" },
  summarySub: { fontSize: 12, fontWeight: "500" },
  progressTrack: { height: 8, width: "100%", borderRadius: 99, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 99 },
  reportCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
    shadowColor: "#4920B8",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 2,
  },
  reportIconBox: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  exportBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 7,
    minWidth: 48,
    justifyContent: "center",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.48)",
    justifyContent: "flex-end",
  },
  pickerSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: SPACING.lg,
    gap: 12,
  },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  modalTitle: { fontSize: 16, fontWeight: "800" },
  pickerOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  inputBox: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
  },
  primaryGradBtn: {
    minHeight: 44,
    borderRadius: RADII.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 16,
  },
  primaryGradBtnText: { fontSize: 13, fontWeight: "700", color: "#FFFFFF" },
  secondaryOutlineBtn: {
    minHeight: 44,
    borderRadius: RADII.pill,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 18,
  },
  profileHeader: {
    paddingTop: Platform.OS === "ios" ? 56 : 36,
    paddingBottom: 38,
    paddingHorizontal: 16,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  profileHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  headerIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  profileHeaderTitle: { fontSize: 19, fontWeight: "800", color: "#FFFFFF" },
  headerEditPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: "#FFFFFF",
  },
  profileCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 18,
    elevation: 3,
  },
  profileAvatar: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  dotBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  dotCircle: { width: 6, height: 6, borderRadius: 3 },
  detailGrid2: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  detailTile: {
    width: "48%",
    flexGrow: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    gap: 2,
  },
  detailTileLabel: { fontSize: 11.5, fontWeight: "600" },
  detailTileVal: { fontSize: 13, fontWeight: "700" },
  kvRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  summaryGrid3: { flexDirection: "row", gap: 8 },
  miniSummaryTile: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    padding: 10,
    gap: 4,
    justifyContent: "space-between",
  },
  miniSummaryValue: { fontSize: 17, fontWeight: "800" },
  statusChoiceChip: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingVertical: 9,
  },
});
