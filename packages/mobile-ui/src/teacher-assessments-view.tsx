import React, { useEffect, useMemo, useState } from "react";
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
import Svg, { Circle } from "react-native-svg";
import {
  Check,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileText,
  Laptop,
  Layers,
  Paperclip,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  type AssessmentDTO,
  type AssessmentStatus,
  type AssessmentSubmissionStatus,
  type AssessmentType,
  type AssessmentsWorkspaceResponse,
} from "@scholonix/mobile-shared";

export type AssessmentsTab = "overview" | "list" | "submissions" | "analytics";

const ACTIVE_GRADIENT: readonly [string, string, string] = ["#A52BFF", "#6815F5", "#1535D9"];
const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

const TYPE_OPTIONS: Array<{ value: AssessmentType; label: string }> = [
  { value: "UNIT_TEST", label: "Unit Test" },
  { value: "QUIZ", label: "Quiz" },
  { value: "ASSIGNMENT", label: "Assignment" },
  { value: "WORKSHEET", label: "Worksheet" },
];

const STATUS_FILTERS: Array<{ value: "ALL" | AssessmentSubmissionStatus; label: string }> = [
  { value: "ALL", label: "All" },
  { value: "SUBMITTED", label: "Submitted" },
  { value: "LATE", label: "Late" },
  { value: "PENDING", label: "Pending" },
];

function typeLabel(type: AssessmentType): string {
  return TYPE_OPTIONS.find((o) => o.value === type)?.label ?? type;
}

function formatDueDate(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const m = Number(parts[1]) - 1;
  return `${parts[2]} ${months[m] ?? parts[1]} ${parts[0]}`;
}

function formatTime(iso: string | null): string {
  if (!iso) return "Not submitted";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export interface CreateAssessmentFormPayload {
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  title: string;
  type: AssessmentType;
  totalMarks: number;
  dueDate: string;
  instructions?: string;
  assignNow: boolean;
  attachment?: {
    provider: "imagekit" | "r2" | "local" | "memory";
    storageKey: string;
    url: string;
    fileId: string | null;
    fileName: string;
  } | null;
}

export interface TeacherAssessmentsViewProps {
  mode: "light" | "dark";
  workspace: AssessmentsWorkspaceResponse | undefined;
  activeTab: AssessmentsTab;
  onChangeTab: (tab: AssessmentsTab) => void;
  filters: {
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    type: "ALL" | AssessmentType;
    submissionStatus: "ALL" | AssessmentSubmissionStatus;
    assessmentId: string;
    search: string;
  };
  onChangeFilters: (patch: Partial<TeacherAssessmentsViewProps["filters"]>) => void;
  saving?: boolean;
  uploading?: boolean;
  onCreateAssessment: (payload: CreateAssessmentFormPayload) => Promise<void>;
  onAssignAssessment: (assessmentId: string) => Promise<void>;
  onDeleteAssessment: (assessmentId: string) => Promise<void>;
  onSaveSubmissions: (payload: {
    assessmentId: string;
    entries: Array<{
      studentId: string;
      marksObtained: number | null;
      status?: AssessmentSubmissionStatus;
    }>;
  }) => Promise<void>;
  onUploadAttachment?: () => Promise<{
    storageProvider: "imagekit" | "r2" | "local" | "memory";
    storageKey: string;
    assetUrl: string;
    fileId: string | null;
    fileName: string;
  } | null>;
  onOpenAsset: (url: string) => void;
}

export function TeacherAssessmentsView({
  mode,
  workspace,
  activeTab,
  onChangeTab,
  filters,
  onChangeFilters,
  saving = false,
  uploading = false,
  onCreateAssessment,
  onAssignAssessment,
  onDeleteAssessment,
  onSaveSubmissions,
  onUploadAttachment,
  onOpenAsset,
}: TeacherAssessmentsViewProps) {
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const isDark = mode === "dark";

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [type, setType] = useState<AssessmentType>("UNIT_TEST");
  const [totalMarks, setTotalMarks] = useState("50");
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [instructions, setInstructions] = useState("");
  const [assignNow, setAssignNow] = useState(true);
  const [attachment, setAttachment] = useState<CreateAssessmentFormPayload["attachment"]>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [evalSavedBanner, setEvalSavedBanner] = useState(false);

  // Local marks draft keyed by `${assessmentId}::${studentId}`
  const [draftMarks, setDraftMarks] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!evalSavedBanner) return;
    const id = setTimeout(() => setEvalSavedBanner(false), 3000);
    return () => clearTimeout(id);
  }, [evalSavedBanner]);

  const stats = workspace?.stats ?? {
    total: 0,
    assigned: 0,
    evaluated: 0,
    pending: 0,
    inProgress: 0,
    notAssigned: 0,
    completionPct: 0,
  };
  const assessments = useMemo(() => workspace?.assessments ?? [], [workspace?.assessments]);
  const submissions = useMemo(() => workspace?.submissions ?? [], [workspace?.submissions]);
  const analytics = workspace?.analytics ?? { byType: [], topPerformers: [] };
  const filterOptions = workspace?.filterOptions ?? {
    academicYears: ["2026-2027", "2025-2026"],
    classes: [],
    subjects: [],
  };

  const selectedAssessment: AssessmentDTO | undefined = useMemo(
    () =>
      assessments.find((a) => a.id === filters.assessmentId) ??
      assessments.find((a) => a.id === workspace?.filters.assessmentId) ??
      assessments[0],
    [assessments, filters.assessmentId, workspace?.filters.assessmentId],
  );

  // Completion ring geometry
  const ringCircumference = 251.2;
  const ringOffset =
    ringCircumference - (Math.max(0, Math.min(100, stats.completionPct)) / 100) * ringCircumference;

  const evalPct = stats.total > 0 ? Math.round((stats.evaluated / stats.total) * 100) : 0;
  const progPct = stats.total > 0 ? Math.round((stats.inProgress / stats.total) * 100) : 0;
  const unassPct = stats.total > 0 ? Math.round((stats.notAssigned / stats.total) * 100) : 0;

  const statusBadgeStyle = (status: AssessmentStatus) => {
    if (status === "EVALUATED") {
      return { bg: tokens.successTintBg, text: tokens.successTintText, label: "Evaluated" };
    }
    if (status === "IN_PROGRESS") {
      return { bg: tokens.blueTintBg, text: tokens.blueTintText, label: "In Progress" };
    }
    return {
      bg: isDark ? "rgba(148,163,184,0.14)" : "#F7F8FF",
      text: tokens.textSecondary,
      label: "Not Assigned",
    };
  };

  const submissionBadgeStyle = (status: AssessmentSubmissionStatus) => {
    if (status === "SUBMITTED") {
      return { bg: tokens.successTintBg, text: tokens.successTintText, label: "Submitted" };
    }
    if (status === "LATE") {
      return { bg: tokens.warningTintBg, text: tokens.warningTintText, label: "Late" };
    }
    return { bg: tokens.pinkTintBg, text: tokens.pinkTintText, label: "Pending" };
  };

  const typeIconNode = (t: AssessmentType) => {
    if (t === "UNIT_TEST") {
      return { bg: tokens.lavenderBg, icon: <FileText size={19} color={tokens.primary} /> };
    }
    if (t === "ASSIGNMENT") {
      return { bg: tokens.blueTintBg, icon: <Laptop size={19} color={tokens.blueTintText} /> };
    }
    if (t === "QUIZ") {
      return { bg: tokens.warningTintBg, icon: <ClipboardCheck size={19} color={tokens.warningTintText} /> };
    }
    return { bg: tokens.pinkTintBg, icon: <ClipboardList size={19} color={tokens.pinkTintText} /> };
  };

  const barColorForType = (t: AssessmentType): string => {
    if (t === "UNIT_TEST") return tokens.primary;
    if (t === "ASSIGNMENT") return tokens.electricBlue;
    if (t === "QUIZ") return tokens.success;
    return tokens.warning;
  };

  const handleCycleFilter = (kind: "year" | "class" | "subject") => {
    if (kind === "year") {
      const years = filterOptions.academicYears;
      if (years.length <= 1) return;
      const idx = years.indexOf(filters.academicYear);
      const next = years[(idx + 1) % years.length] ?? years[0]!;
      onChangeFilters({ academicYear: next });
      return;
    }
    if (kind === "class") {
      const list = [{ className: "ALL", sectionName: "ALL", label: "All Classes" }, ...filterOptions.classes];
      if (list.length <= 1) return;
      const idx = list.findIndex(
        (c) => c.className === filters.className && c.sectionName === filters.sectionName,
      );
      const next = list[(idx + 1) % list.length] ?? list[0]!;
      onChangeFilters({ className: next.className, sectionName: next.sectionName, assessmentId: "" });
      return;
    }
    const subjects = ["ALL", ...filterOptions.subjects];
    if (subjects.length <= 1) return;
    const idx = subjects.indexOf(filters.subjectName);
    const next = subjects[(idx + 1) % subjects.length] ?? "ALL";
    onChangeFilters({ subjectName: next, assessmentId: "" });
  };

  const currentClassLabel = useMemo(() => {
    if (filters.className === "ALL") return "All Classes";
    const found = filterOptions.classes.find(
      (c) => c.className === filters.className && c.sectionName === filters.sectionName,
    );
    return found?.label ?? `${filters.className} – ${filters.sectionName}`;
  }, [filterOptions.classes, filters.className, filters.sectionName]);

  const handleOpenCreate = () => {
    setTitle("");
    setType("UNIT_TEST");
    setTotalMarks("50");
    setInstructions("");
    setAssignNow(true);
    setAttachment(null);
    setFormError(null);
    setCreateOpen(true);
  };

  const handlePickUpload = async () => {
    if (!onUploadAttachment) return;
    const uploaded = await onUploadAttachment();
    if (uploaded) {
      setAttachment({
        provider: uploaded.storageProvider,
        storageKey: uploaded.storageKey,
        url: uploaded.assetUrl,
        fileId: uploaded.fileId,
        fileName: uploaded.fileName,
      });
    }
  };

  const handleSubmitCreate = async () => {
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      setFormError("Enter an assessment title.");
      return;
    }
    const marksNum = Number(totalMarks);
    if (!Number.isFinite(marksNum) || marksNum < 1 || marksNum > 500) {
      setFormError("Total marks must be between 1 and 500.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate.trim())) {
      setFormError("Due date must use YYYY-MM-DD.");
      return;
    }
    const firstClass = filterOptions.classes[0];
    const targetClass = filters.className !== "ALL" ? filters.className : firstClass?.className || "Class 10";
    const targetSection = filters.sectionName !== "ALL" ? filters.sectionName : firstClass?.sectionName || "A";
    const targetSubject =
      filters.subjectName !== "ALL"
        ? filters.subjectName
        : filterOptions.subjects[0] || "Mathematics";

    setFormError(null);
    await onCreateAssessment({
      academicYear: filters.academicYear || "2026-2027",
      className: targetClass,
      sectionName: targetSection,
      subjectName: targetSubject,
      title: cleanTitle,
      type,
      totalMarks: Math.round(marksNum),
      dueDate: dueDate.trim(),
      instructions: instructions.trim() || undefined,
      assignNow,
      attachment,
    });
    setCreateOpen(false);
  };

  const handleSaveMarksBatch = async () => {
    if (!selectedAssessment || submissions.length === 0) return;
    const entries = submissions.map((s) => {
      const key = `${selectedAssessment.id}::${s.studentId}`;
      const raw = draftMarks[key] !== undefined ? draftMarks[key] : s.marksObtained !== null ? String(s.marksObtained) : "";
      const parsed = raw.trim() === "" ? null : Number(raw);
      return {
        studentId: s.studentId,
        marksObtained: parsed !== null && Number.isFinite(parsed) ? parsed : null,
      };
    });
    await onSaveSubmissions({ assessmentId: selectedAssessment.id, entries });
    setEvalSavedBanner(true);
  };

  const tabs: Array<{ key: AssessmentsTab; label: string }> = [
    { key: "overview", label: "Overview" },
    { key: "list", label: "Assessments" },
    { key: "submissions", label: "Submissions" },
    { key: "analytics", label: "Analytics" },
  ];

  const cardBg = { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder };

  return (
    <View style={{ gap: 12 }}>
      {/* Filter Bar */}
      <View style={[styles.filterCard, cardBg]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Switch academic year"
          onPress={() => handleCycleFilter("year")}
          style={[styles.filterChip, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}
        >
          <Text numberOfLines={1} style={[styles.filterText, { color: tokens.textPrimary }]}>
            {filters.academicYear || "2026-2027"}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Switch class and section"
          onPress={() => handleCycleFilter("class")}
          style={[styles.filterChip, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}
        >
          <Text numberOfLines={1} style={[styles.filterText, { color: tokens.textPrimary }]}>
            {currentClassLabel}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Switch subject"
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
          {/* 4 KPI Stat Cards */}
          <View style={styles.statsRow}>
            {[
              {
                label: "Total\nAssessments",
                value: stats.total,
                bg: tokens.lavenderBg,
                icon: <ClipboardList size={16} color={tokens.primary} />,
              },
              {
                label: "Assigned",
                value: stats.assigned,
                bg: tokens.blueTintBg,
                icon: <Users size={16} color={tokens.blueTintText} />,
              },
              {
                label: "Evaluated",
                value: stats.evaluated,
                bg: tokens.successTintBg,
                icon: <Check size={16} color={tokens.successTintText} />,
              },
              {
                label: "Pending",
                value: stats.pending,
                bg: tokens.lavenderBg,
                icon: <Clock size={16} color={tokens.primary} />,
              },
            ].map((item) => (
              <View key={item.label} style={[styles.statCard, cardBg]}>
                <View style={[styles.statIconWrap, { backgroundColor: item.bg }]}>{item.icon}</View>
                <Text style={[styles.statVal, { color: tokens.textPrimary }]}>{item.value}</Text>
                <Text numberOfLines={2} style={[styles.statLabel, { color: tokens.textSecondary }]}>
                  {item.label}
                </Text>
              </View>
            ))}
          </View>

          {/* Completion Ring & Assessment Summary */}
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
                <Text style={[styles.ringSub, { color: tokens.textSecondary }]}>Completion</Text>
              </View>
            </View>

            <View style={[styles.summaryRight, { borderLeftColor: tokens.surfaceBorder }]}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                Assessment Summary
              </Text>
              <View style={{ gap: 8, marginTop: 8 }}>
                {[
                  { label: "Evaluated", count: stats.evaluated, pct: evalPct, dot: tokens.success },
                  { label: "In Progress", count: stats.inProgress, pct: progPct, dot: tokens.electricBlue },
                  {
                    label: "Not Assigned",
                    count: stats.notAssigned,
                    pct: unassPct,
                    dot: isDark ? "#64748B" : "#CBD5E1",
                  },
                ].map((row) => (
                  <View key={row.label} style={styles.summaryRow}>
                    <View style={styles.summaryDotRow}>
                      <View style={[styles.dot, { backgroundColor: row.dot }]} />
                      <Text style={[styles.summaryLabel, { color: tokens.textPrimary }]}>
                        {row.label}
                      </Text>
                    </View>
                    <Text style={[styles.summaryVal, { color: tokens.textPrimary }]}>
                      {row.count} ({row.pct}%)
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </View>

          {/* Recent Assessments Header + Create CTA */}
          <View style={styles.recentHeader}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
              <Layers size={18} color={tokens.primary} />
              <Text numberOfLines={1} style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                Recent Assessments
              </Text>
            </View>
            <Pressable accessibilityRole="button" onPress={handleOpenCreate}>
              <LinearGradient
                colors={ACTIVE_GRADIENT}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.createBtn}
              >
                <Plus size={15} color="#FFFFFF" />
                <Text style={styles.createBtnText}>Create Assessment</Text>
              </LinearGradient>
            </Pressable>
          </View>

          {assessments.length === 0 ? (
            <View style={[styles.emptyCard, cardBg]}>
              <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                No assessments yet
              </Text>
              <Text style={[styles.emptySub, { color: tokens.textSecondary }]}>
                Tap Create Assessment to assign a unit test, quiz, assignment, or worksheet.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              {assessments.slice(0, 6).map((item) => {
                const iconDef = typeIconNode(item.type);
                const badge = statusBadgeStyle(item.status);
                const meta =
                  item.status === "EVALUATED" && item.averagePct !== null
                    ? `Avg: ${item.averagePct}%`
                    : item.status === "IN_PROGRESS"
                      ? `${item.submittedCount}/${item.totalStudents || 0} Submitted`
                      : null;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    onPress={() => {
                      onChangeFilters({ assessmentId: item.id });
                      onChangeTab("submissions");
                    }}
                    style={[styles.recentCard, cardBg]}
                  >
                    <View style={[styles.recentIconWrap, { backgroundColor: iconDef.bg }]}>
                      {iconDef.icon}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        {item.title}
                      </Text>
                      <Text numberOfLines={1} style={[styles.cardMeta, { color: tokens.textSecondary }]}>
                        {item.subjectName} | {formatDueDate(item.dueDate)}
                      </Text>
                    </View>
                    <View style={{ alignItems: "flex-end", gap: 3 }}>
                      <View style={[styles.badgePill, { backgroundColor: badge.bg }]}>
                        <Text style={[styles.badgeText, { color: badge.text }]}>{badge.label}</Text>
                      </View>
                      {meta ? (
                        <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>{meta}</Text>
                      ) : null}
                    </View>
                    <ChevronRight size={16} color={tokens.textSecondary} />
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      ) : null}

      {/* TAB 2: ALL ASSESSMENTS */}
      {activeTab === "list" ? (
        <View style={{ gap: 10 }}>
          <View style={[styles.searchBox, cardBg]}>
            <Search size={16} color={tokens.textSecondary} />
            <TextInput
              value={filters.search}
              onChangeText={(text) => onChangeFilters({ search: text })}
              placeholder="Search assessments or topics..."
              placeholderTextColor={tokens.textSecondary}
              style={[styles.searchInput, { color: tokens.textPrimary }, webNoOutline]}
            />
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {[{ value: "ALL" as const, label: "All" }, ...TYPE_OPTIONS].map((opt) => {
              const active = filters.type === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  accessibilityRole="button"
                  onPress={() => onChangeFilters({ type: opt.value })}
                >
                  {active ? (
                    <LinearGradient
                      colors={ACTIVE_GRADIENT}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.filterPill}
                    >
                      <Text style={[styles.filterPillText, { color: "#FFFFFF" }]}>{opt.label}</Text>
                    </LinearGradient>
                  ) : (
                    <View style={[styles.filterPill, cardBg, { borderWidth: 1 }]}>
                      <Text style={[styles.filterPillText, { color: tokens.textPrimary }]}>
                        {opt.label}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>

          {assessments.length === 0 ? (
            <View style={[styles.emptyCard, cardBg]}>
              <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                No matching assessments
              </Text>
              <Pressable onPress={handleOpenCreate} style={{ marginTop: 8 }}>
                <Text style={{ color: tokens.primary, fontWeight: "700", fontSize: 13 }}>
                  + Create Assessment
                </Text>
              </Pressable>
            </View>
          ) : (
            assessments.map((item) => {
              const badge = statusBadgeStyle(item.status);
              const isAssigned = item.status !== "NOT_ASSIGNED";
              return (
                <View key={item.id} style={[styles.listCard, cardBg]}>
                  <View style={styles.listTop}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={[styles.typeBadge, { backgroundColor: tokens.lavenderBg }]}>
                        <Text style={[styles.typeBadgeText, { color: tokens.primary }]}>
                          {typeLabel(item.type)}
                        </Text>
                      </View>
                      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        {item.title}
                      </Text>
                      <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>
                        {item.totalMarks} Marks • Due {formatDueDate(item.dueDate)}
                      </Text>
                      {item.attachmentUrl ? (
                        <Pressable
                          onPress={() => onOpenAsset(item.attachmentUrl!)}
                          style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}
                        >
                          <Paperclip size={13} color={tokens.primary} />
                          <Text numberOfLines={1} style={{ fontSize: 11, color: tokens.primary, fontWeight: "600" }}>
                            {item.attachmentFileName || "Attachment"}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                    <View style={[styles.badgePill, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.badgeText, { color: badge.text }]}>{badge.label}</Text>
                    </View>
                  </View>

                  <View style={[styles.listFooter, { borderTopColor: tokens.surfaceBorder }]}>
                    <Pressable
                      disabled={saving || isAssigned}
                      onPress={() => void onAssignAssessment(item.id)}
                    >
                      {isAssigned ? (
                        <View style={[styles.assignPill, { backgroundColor: tokens.lavenderBg }]}>
                          <Text style={[styles.assignPillText, { color: tokens.primary }]}>
                            Assigned
                          </Text>
                        </View>
                      ) : (
                        <LinearGradient
                          colors={ACTIVE_GRADIENT}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                          style={styles.assignPill}
                        >
                          <Text style={[styles.assignPillText, { color: "#FFFFFF" }]}>
                            Assign Now
                          </Text>
                        </LinearGradient>
                      )}
                    </Pressable>

                    <Pressable
                      accessibilityLabel="Delete assessment"
                      disabled={saving}
                      onPress={() => void onDeleteAssessment(item.id)}
                      style={[styles.deleteBtn, { backgroundColor: tokens.pinkTintBg }]}
                    >
                      <Trash2 size={15} color={tokens.pinkTintText} />
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </View>
      ) : null}

      {/* TAB 3: SUBMISSIONS */}
      {activeTab === "submissions" ? (
        <View style={{ gap: 10 }}>
          {assessments.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {assessments.map((a) => {
                const active = selectedAssessment?.id === a.id;
                return (
                  <Pressable
                    key={a.id}
                    onPress={() => onChangeFilters({ assessmentId: a.id })}
                    style={[
                      styles.pickerPill,
                      {
                        backgroundColor: active ? tokens.lavenderBg : tokens.surfaceElevated,
                        borderColor: active ? tokens.primary : tokens.surfaceBorder,
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: active ? tokens.primary : tokens.textPrimary,
                      }}
                    >
                      {a.title}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {STATUS_FILTERS.map((opt) => {
                const active = filters.submissionStatus === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => onChangeFilters({ submissionStatus: opt.value })}
                  >
                    {active ? (
                      <LinearGradient
                        colors={ACTIVE_GRADIENT}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.filterPill}
                      >
                        <Text style={[styles.filterPillText, { color: "#FFFFFF" }]}>{opt.label}</Text>
                      </LinearGradient>
                    ) : (
                      <View style={[styles.filterPill, cardBg, { borderWidth: 1 }]}>
                        <Text style={[styles.filterPillText, { color: tokens.textPrimary }]}>
                          {opt.label}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>

            <Pressable disabled={saving || !selectedAssessment || submissions.length === 0} onPress={() => void handleSaveMarksBatch()}>
              <LinearGradient
                colors={ACTIVE_GRADIENT}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={[styles.saveBtn, { opacity: saving || !selectedAssessment ? 0.55 : 1 }]}
              >
                <Text style={styles.createBtnText}>{saving ? "Saving..." : "Save"}</Text>
              </LinearGradient>
            </Pressable>
          </View>

          {evalSavedBanner ? (
            <View style={[styles.banner, { backgroundColor: tokens.successTintBg }]}>
              <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.successTintText }}>
                Evaluations saved and synced.
              </Text>
            </View>
          ) : null}

          {!selectedAssessment || submissions.length === 0 ? (
            <View style={[styles.emptyCard, cardBg]}>
              <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                No student submissions yet
              </Text>
              <Text style={[styles.emptySub, { color: tokens.textSecondary }]}>
                Select an assessment with enrolled students to enter and sync marks.
              </Text>
            </View>
          ) : (
            submissions.map((sub) => {
              const badge = submissionBadgeStyle(sub.status);
              const draftKey = `${selectedAssessment.id}::${sub.studentId}`;
              const val =
                draftMarks[draftKey] !== undefined
                  ? draftMarks[draftKey]
                  : sub.marksObtained !== null
                    ? String(sub.marksObtained)
                    : "";
              return (
                <View key={sub.id} style={[styles.subRow, cardBg]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary, flexShrink: 1 }]}>
                        {sub.studentName}
                      </Text>
                      <View style={[styles.badgePill, { backgroundColor: badge.bg }]}>
                        <Text style={[styles.badgeText, { color: badge.text }]}>{badge.label}</Text>
                      </View>
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 3 }}>
                      <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>
                        {formatTime(sub.submittedAt)}
                      </Text>
                      {sub.attachmentUrl ? (
                        <Pressable onPress={() => onOpenAsset(sub.attachmentUrl!)}>
                          <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.primary }}>
                            View File
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>

                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <TextInput
                      value={val}
                      onChangeText={(text) =>
                        setDraftMarks((prev) => ({
                          ...prev,
                          [draftKey]: text.replace(/[^0-9.]/g, ""),
                        }))
                      }
                      placeholder="—"
                      placeholderTextColor={tokens.textSecondary}
                      keyboardType="numeric"
                      accessibilityLabel={`Marks for ${sub.studentName}`}
                      style={[
                        styles.marksInput,
                        {
                          backgroundColor: tokens.surfaceCard,
                          borderColor: tokens.surfaceBorder,
                          color: tokens.textPrimary,
                        },
                        webNoOutline,
                      ]}
                    />
                    <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>
                      /{selectedAssessment.totalMarks}
                    </Text>
                  </View>
                </View>
              );
            })
          )}
        </View>
      ) : null}

      {/* TAB 4: ANALYTICS */}
      {activeTab === "analytics" ? (
        <View style={{ gap: 12 }}>
          <View style={[styles.analyticsCard, cardBg]}>
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              Average Score by Type
            </Text>
            <View style={{ gap: 12, marginTop: 8 }}>
              {analytics.byType.map((row) => (
                <View key={row.type}>
                  <View style={styles.summaryRow}>
                    <Text style={[styles.summaryLabel, { color: tokens.textPrimary }]}>
                      {row.label}
                    </Text>
                    <Text style={[styles.summaryVal, { color: tokens.textPrimary }]}>
                      {row.averagePct}%
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.barTrack,
                      { backgroundColor: isDark ? "rgba(139,92,246,0.18)" : "#F1ECFF" },
                    ]}
                  >
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.max(0, Math.min(100, row.averagePct))}%`,
                          backgroundColor: barColorForType(row.type),
                        },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>
          </View>

          <View style={[styles.analyticsCard, cardBg]}>
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              Top Performers
            </Text>
            {analytics.topPerformers.length === 0 ? (
              <Text style={[styles.emptySub, { color: tokens.textSecondary, marginTop: 6 }]}>
                Evaluate submissions to populate top performers.
              </Text>
            ) : (
              <View style={{ marginTop: 6 }}>
                {analytics.topPerformers.map((p, idx) => (
                  <View
                    key={p.studentId}
                    style={[
                      styles.performerRow,
                      idx < analytics.topPerformers.length - 1
                        ? { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: tokens.surfaceBorder }
                        : null,
                    ]}
                  >
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      {p.studentName}
                    </Text>
                    <View
                      style={[
                        styles.badgePill,
                        {
                          backgroundColor:
                            p.averagePct >= 90 ? tokens.successTintBg : tokens.blueTintBg,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.badgeText,
                          {
                            color:
                              p.averagePct >= 90 ? tokens.successTintText : tokens.blueTintText,
                          },
                        ]}
                      >
                        {p.averagePct}% Avg
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>
      ) : null}

      {/* CREATE ASSESSMENT MODAL */}
      <Modal
        visible={createOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCreateOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, cardBg]}>
            <View style={[styles.modalHeader, { borderBottomColor: tokens.surfaceBorder }]}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                Create Assessment
              </Text>
              <Pressable
                accessibilityLabel="Close modal"
                onPress={() => setCreateOpen(false)}
                style={[styles.closeBtn, { backgroundColor: tokens.surfaceCard }]}
              >
                <X size={16} color={tokens.textSecondary} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 440 }} contentContainerStyle={{ gap: 10, paddingTop: 10 }}>
              <View>
                <Text style={[styles.fieldLabel, { color: tokens.textSecondary }]}>
                  Assessment Title
                </Text>
                <TextInput
                  value={title}
                  onChangeText={setTitle}
                  placeholder="e.g., Unit Test – 4"
                  placeholderTextColor={tokens.textSecondary}
                  style={[
                    styles.input,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder, color: tokens.textPrimary },
                    webNoOutline,
                  ]}
                />
              </View>

              <View>
                <Text style={[styles.fieldLabel, { color: tokens.textSecondary }]}>Type</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                  {TYPE_OPTIONS.map((opt) => {
                    const selected = type === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        onPress={() => setType(opt.value)}
                        style={[
                          styles.typeChoice,
                          {
                            backgroundColor: selected ? tokens.lavenderBg : tokens.surfaceCard,
                            borderColor: selected ? tokens.primary : tokens.surfaceBorder,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "600",
                            color: selected ? tokens.primary : tokens.textPrimary,
                          }}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: tokens.textSecondary }]}>
                    Total Marks
                  </Text>
                  <TextInput
                    value={totalMarks}
                    onChangeText={(t) => setTotalMarks(t.replace(/[^0-9]/g, ""))}
                    keyboardType="numeric"
                    style={[
                      styles.input,
                      { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder, color: tokens.textPrimary },
                      webNoOutline,
                    ]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: tokens.textSecondary }]}>
                    Due Date (YYYY-MM-DD)
                  </Text>
                  <TextInput
                    value={dueDate}
                    onChangeText={setDueDate}
                    placeholder="2026-12-30"
                    placeholderTextColor={tokens.textSecondary}
                    style={[
                      styles.input,
                      { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder, color: tokens.textPrimary },
                      webNoOutline,
                    ]}
                  />
                </View>
              </View>

              <View>
                <Text style={[styles.fieldLabel, { color: tokens.textSecondary }]}>
                  Instructions (Optional)
                </Text>
                <TextInput
                  value={instructions}
                  onChangeText={setInstructions}
                  multiline
                  numberOfLines={3}
                  placeholder="Guidelines for students..."
                  placeholderTextColor={tokens.textSecondary}
                  style={[
                    styles.input,
                    {
                      minHeight: 68,
                      textAlignVertical: "top",
                      backgroundColor: tokens.surfaceCard,
                      borderColor: tokens.surfaceBorder,
                      color: tokens.textPrimary,
                    },
                    webNoOutline,
                  ]}
                />
              </View>

              {onUploadAttachment ? (
                <Pressable
                  disabled={uploading}
                  onPress={() => void handlePickUpload()}
                  style={[
                    styles.uploadBtn,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Upload size={15} color={tokens.primary} />
                  <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.textPrimary, flex: 1 }}>
                    {uploading
                      ? "Uploading..."
                      : attachment
                        ? attachment.fileName
                        : "Attach PDF / Image / Doc (ImageKit / R2)"}
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => setAssignNow((v) => !v)}
                style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 }}
              >
                <View
                  style={[
                    styles.checkbox,
                    {
                      backgroundColor: assignNow ? tokens.primary : "transparent",
                      borderColor: assignNow ? tokens.primary : tokens.surfaceBorder,
                    },
                  ]}
                >
                  {assignNow ? <Check size={12} color="#FFFFFF" /> : null}
                </View>
                <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.textPrimary }}>
                  Assign immediately to Student & Parent Apps
                </Text>
              </Pressable>

              {formError ? (
                <Text style={{ fontSize: 12, color: tokens.pinkTintText, fontWeight: "600" }}>
                  {formError}
                </Text>
              ) : null}
            </ScrollView>

            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
              <Pressable
                onPress={() => setCreateOpen(false)}
                style={[styles.cancelBtn, { backgroundColor: tokens.surfaceCard }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.textSecondary }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable disabled={saving} onPress={() => void handleSubmitCreate()}>
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.submitBtn}
                >
                  <Text style={styles.createBtnText}>
                    {saving ? "Saving..." : assignNow ? "Save & Assign" : "Save Draft"}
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
  ringWrap: {
    width: 110,
    height: 110,
    alignItems: "center",
    justifyContent: "center",
  },
  ringCenter: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  ringPct: { fontSize: 18, fontWeight: "800" },
  ringSub: { fontSize: 10.5, fontWeight: "600", marginTop: 1 },
  summaryRight: {
    flex: 1,
    borderLeftWidth: 1,
    paddingLeft: 12,
  },
  sectionTitle: { fontSize: 14.5, fontWeight: "800" },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  summaryDotRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  summaryLabel: { fontSize: 12, fontWeight: "600" },
  summaryVal: { fontSize: 12, fontWeight: "700" },
  recentHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 2,
  },
  createBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  createBtnText: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
  recentCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
  },
  recentIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { fontSize: 13.5, fontWeight: "700" },
  cardMeta: { fontSize: 11.5, fontWeight: "500" },
  badgePill: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  badgeText: { fontSize: 10.5, fontWeight: "700" },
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
  filterPill: {
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 6,
  },
  filterPillText: { fontSize: 12, fontWeight: "700" },
  pickerPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    maxWidth: 200,
  },
  listCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  listTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  typeBadge: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  typeBadgeText: { fontSize: 10.5, fontWeight: "700" },
  listFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 9,
  },
  assignPill: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  assignPillText: { fontSize: 12, fontWeight: "700" },
  deleteBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtn: {
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  banner: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  subRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderRadius: 16,
    borderWidth: 1,
    padding: 11,
  },
  marksInput: {
    width: 54,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 6,
    textAlign: "center",
    fontSize: 13.5,
    fontWeight: "700",
  },
  analyticsCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  barTrack: {
    height: 8,
    borderRadius: 999,
    overflow: "hidden",
    marginTop: 5,
  },
  barFill: {
    height: "100%",
    borderRadius: 999,
  },
  performerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 9,
  },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    alignItems: "center",
    gap: 4,
  },
  emptyTitle: { fontSize: 14, fontWeight: "700" },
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
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  fieldLabel: { fontSize: 11.5, fontWeight: "600", marginBottom: 4 },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    fontWeight: "500",
  },
  typeChoice: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  uploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtn: {
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  submitBtn: {
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
});
