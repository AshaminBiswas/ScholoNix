import React, { useEffect, useMemo, useState } from "react";
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient as SvgLinearGradient,
  Path,
  Polyline,
  Stop,
  Text as SvgText,
} from "react-native-svg";
import {
  ArrowDown,
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  GraduationCap,
  Layers,
  PieChart,
  Search,
  TrendingUp,
  Trophy,
  Upload,
  UserCheck,
  Users,
  X,
  XCircle,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
  type EvaluationExportFormat,
  type EvaluationSortBy,
  type ExamSubmissionSource,
  type StudentEvaluationRow,
  type StudentEvaluationStatus,
} from "@scholonix/mobile-shared";
import { useSmoothKeyTransition } from "@scholonix/mobile-ui";
import {
  AnimatedScaleTile,
  ErrorBanner,
  OfflineBanner,
  ScreenScaffold,
  StaggeredSection,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { resolveCachedExamPreview } from "../../src/lib/exam-preview-cache";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

type EvalTab = "evaluate" | "summary" | "report";

const ACTIVE_GRADIENT: readonly [string, string] = ["#7028E4", "#2878F0"];
const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "ST"
  );
}

function formatClassLabel(className: string, sectionName?: string | null): string {
  const sec = sectionName?.trim() || "A";
  return /^class\b/i.test(className) ? `${className} – ${sec}` : `Class ${className} – ${sec}`;
}

export default function TeacherExamEvaluationScreen() {
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const isDark = mode === "dark";
  const { width: viewportWidth } = useWindowDimensions();
  const isCompact = viewportWidth < 380;
  const contentMaxWidth = viewportWidth >= 1024 ? 860 : viewportWidth >= 680 ? 640 : 480;

  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{
    examId?: string;
    examSource?: string;
    tab?: string;
  }>();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const isOnline = useDriverStore((s) => s.isOnline);
  const getClient = useDriverStore((s) => s.getClient);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [activeTab, setActiveTab] = useState<EvalTab>(
    params.tab === "summary" || params.tab === "report" ? params.tab : "evaluate",
  );
  const [selectedExamId, setSelectedExamId] = useState<string | undefined>(
    params.examId?.trim() || undefined,
  );
  const [selectedExamSource, setSelectedExamSource] = useState<ExamSubmissionSource | undefined>(
    params.examSource === "mock" || params.examSource === "paper"
      ? params.examSource
      : undefined,
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | StudentEvaluationStatus>("all");
  const [resultFilter, setResultFilter] = useState<"all" | "PASSED" | "FAILED">("all");
  const [sortBy, setSortBy] = useState<EvaluationSortBy>("roll");
  const [advFilterOpen, setAdvFilterOpen] = useState(false);
  const [repFilterOpen, setRepFilterOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [bulkMenuOpen, setBulkMenuOpen] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState<"summary" | "report" | null>(null);
  const [examPickerOpen, setExamPickerOpen] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 5;

  // Evaluation Workspace Modal State
  const [evalRow, setEvalRow] = useState<StudentEvaluationRow | null>(null);
  const [qMarksDraft, setQMarksDraft] = useState<Record<string, string>>({});
  const [feedbackDraft, setFeedbackDraft] = useState("");
  const [isAbsentDraft, setIsAbsentDraft] = useState(false);
  const [savingEval, setSavingEval] = useState(false);

  // Publish Results Modal State
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const tabMotion = useSmoothKeyTransition(activeTab, 8);

  useEffect(() => {
    if (params.examId) setSelectedExamId(params.examId.trim());
    if (params.examSource === "mock" || params.examSource === "paper") {
      setSelectedExamSource(params.examSource);
    }
    if (params.tab === "evaluate" || params.tab === "summary" || params.tab === "report") {
      setActiveTab(params.tab);
    }
  }, [params.examId, params.examSource, params.tab]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const {
    data: workspace,
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useQuery({
    queryKey: [
      "teacher-exam-evaluation",
      token,
      selectedExamId ?? "default",
      selectedExamSource ?? "auto",
      searchQuery,
      statusFilter,
      activeTab === "report" ? resultFilter : "all",
      sortBy,
      page,
      pageSize,
    ],
    enabled: Boolean(token) && staffMode === "TEACHER",
    placeholderData: (previousData) => previousData,
    queryFn: () =>
      getClient().getExamEvaluation({
        examId: selectedExamId,
        examSource: selectedExamSource,
        search: searchQuery.trim() || undefined,
        status: activeTab === "evaluate" ? statusFilter : "all",
        result: activeTab === "report" ? resultFilter : "all",
        sortBy,
        page,
        pageSize,
      }),
  });

  const cachedExamPreview = useMemo(
    () =>
      resolveCachedExamPreview(queryClient, token, selectedExamId, selectedExamSource),
    [queryClient, selectedExamId, selectedExamSource, token],
  );
  const selectedExam = workspace?.selectedExam ?? cachedExamPreview.selectedExam;
  const availableExams = workspace?.availableExams ?? cachedExamPreview.availableExams;
  const overview = workspace?.overview ?? {
    totalStudents: 0,
    evaluatedCount: 0,
    pendingCount: 0,
    notAttemptedCount: 0,
    evaluatedPct: 0,
    pendingPct: 0,
    notAttemptedPct: 0,
    awardedMarksSum: 0,
    possibleMarksSum: 0,
    passedCount: 0,
    failedCount: 0,
    passedPct: 0,
    failedPct: 0,
    highestMarks: 0,
    lowestMarks: 0,
    averageMarks: 0,
    passPercentage: 0,
  };
  const gradeBuckets = useMemo(() => workspace?.gradeBuckets ?? [], [workspace?.gradeBuckets]);
  const rows = useMemo(() => workspace?.rows ?? [], [workspace?.rows]);

  const surfaceCardBg = isDark ? tokens.surfaceCard : "#FFFFFF";
  const subtleBorder = isDark ? tokens.surfaceBorder : "#E5E7F5";
  const subSurfaceBg = isDark ? tokens.surfaceElevated : "#F7F8FF";

  const ringRadius = 39;
  const ringCirc = 2 * Math.PI * ringRadius;
  const evalRingOffset = ringCirc * (1 - Math.min(100, Math.max(0, overview.evaluatedPct)) / 100);

  // Donut segments for Marking Summary & Evaluation Report
  const donutSegments = useMemo(() => {
    const r = 38;
    const circ = 2 * Math.PI * r;
    const totalEval = Math.max(
      1,
      gradeBuckets.reduce((acc, b) => acc + b.count, 0),
    );
    let offset = 0;
    return gradeBuckets.map((b) => {
      const fraction = b.count / totalEval;
      const len = fraction * circ;
      const seg = {
        ...b,
        dasharray: `${len.toFixed(2)} ${circ.toFixed(2)}`,
        dashoffset: `${(-offset).toFixed(2)}`,
      };
      offset += len;
      return seg;
    });
  }, [gradeBuckets]);

  const trendPolylinePoints = useMemo(() => {
    const order = ["A+", "A", "B", "C", "D"] as const;
    const maxPct = Math.max(25, ...gradeBuckets.map((b) => b.pct));
    const xs = [35, 95, 155, 215, 275];
    const pts = order.map((g, idx) => {
      const bucket = gradeBuckets.find((b) => b.grade === g);
      const pct = bucket?.pct ?? 0;
      const y = Math.round(70 - (pct / maxPct) * 52);
      return { grade: g, x: xs[idx]!, y };
    });
    const polyline = pts.map((p) => `${p.x},${p.y}`).join(" ");
    const areaPath =
      pts.length > 0
        ? `M ${pts[0]!.x} ${pts[0]!.y} ` +
          pts
            .slice(1)
            .map((p) => `L ${p.x} ${p.y}`)
            .join(" ") +
          ` L ${pts[pts.length - 1]!.x} 75 L ${pts[0]!.x} 75 Z`
        : "";
    return { pts, polyline, areaPath };
  }, [gradeBuckets]);

  const openEvaluationModal = (row: StudentEvaluationRow) => {
    const nextDraft: Record<string, string> = {};
    for (const q of row.questions) {
      nextDraft[q.questionId] = String(
        row.status === "NOT_ATTEMPTED" ? 0 : q.awardedMarks,
      );
    }
    setQMarksDraft(nextDraft);
    setFeedbackDraft(row.teacherFeedback || "");
    setIsAbsentDraft(row.status === "NOT_ATTEMPTED");
    setEvalRow(row);
  };

  const liveModalTotal = useMemo(() => {
    if (!evalRow) return 0;
    if (isAbsentDraft) return 0;
    return evalRow.questions.reduce((acc, q) => {
      const raw = Number(qMarksDraft[q.questionId] ?? 0);
      const safe = Number.isFinite(raw) ? Math.min(q.maxMarks, Math.max(0, raw)) : 0;
      return acc + safe;
    }, 0);
  }, [evalRow, isAbsentDraft, qMarksDraft]);

  const handleSaveStudentEvaluation = async (isDraft: boolean) => {
    if (!evalRow || !selectedExam) return;
    if (!isOnline) {
      setToast({ ok: false, text: "Connect to internet to save evaluation." });
      return;
    }
    setSavingEval(true);
    try {
      const qMarksNum: Record<string, number> = {};
      for (const q of evalRow.questions) {
        const raw = Number(qMarksDraft[q.questionId] ?? 0);
        qMarksNum[q.questionId] = Number.isFinite(raw)
          ? Math.min(q.maxMarks, Math.max(0, raw))
          : 0;
      }

      await getClient().mutateExamEvaluation({
        action: isDraft ? "SAVE_EVALUATION_DRAFT" : "SUBMIT_EVALUATION",
        examId: selectedExam.id,
        examSource: selectedExam.source,
        studentId: evalRow.studentId,
        questionMarks: qMarksNum,
        totalMarksObtained: liveModalTotal,
        isAbsent: isAbsentDraft,
        teacherFeedback: feedbackDraft.trim(),
      });

      setEvalRow(null);
      await queryClient.invalidateQueries({ queryKey: ["teacher-exam-evaluation"] });
      await queryClient.invalidateQueries({ queryKey: ["teacher-exam-submissions"] });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      setToast({
        ok: true,
        text: isDraft
          ? "Evaluation draft saved"
          : `Evaluation submitted (${liveModalTotal} / ${selectedExam.totalMarks})`,
      });
    } catch (err) {
      setToast({
        ok: false,
        text: err instanceof Error ? err.message : "Could not save evaluation.",
      });
    } finally {
      setSavingEval(false);
    }
  };

  const handleBulkAction = async (op: "reviewed" | "export-all" | "export-pending") => {
    setBulkMenuOpen(false);
    if (!selectedExam) return;

    if (op === "export-all" || op === "export-pending") {
      await handleExport(op === "export-pending" ? "pending" : "excel");
      return;
    }

    const chosenIds = rows.filter((r) => selectedIds[r.studentId]).map((r) => r.studentId);
    const idsToMark = chosenIds.length > 0 ? chosenIds : rows.map((r) => r.studentId);
    if (idsToMark.length === 0) return;

    try {
      await getClient().mutateExamEvaluation({
        action: "BULK_MARK_REVIEWED",
        examId: selectedExam.id,
        examSource: selectedExam.source,
        studentIds: idsToMark,
      });
      setSelectedIds({});
      await queryClient.invalidateQueries({ queryKey: ["teacher-exam-evaluation"] });
      setToast({ ok: true, text: `Marked ${idsToMark.length} student(s) as reviewed` });
    } catch (err) {
      setToast({
        ok: false,
        text: err instanceof Error ? err.message : "Bulk action failed.",
      });
    }
  };

  const handlePublishResults = async (allowWithPending = false) => {
    if (!selectedExam) {
      setToast({ ok: false, text: "Select an exam before publishing results." });
      return;
    }
    setPublishing(true);
    try {
      await getClient().mutateExamEvaluation({
        action: "PUBLISH_RESULTS",
        examId: selectedExam.id,
        examSource: selectedExam.source,
        allowWithPending,
      });
      setPublishModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["teacher-exam-evaluation"] });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      setToast({ ok: true, text: `Results published for ${selectedExam.title}` });
    } catch (err) {
      setToast({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to publish results.",
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleExport = async (format: EvaluationExportFormat) => {
    setDownloadMenuOpen(null);
    if (!selectedExam) return;
    try {
      const exported = await getClient().downloadExamEvaluationReport({
        examId: selectedExam.id,
        examSource: selectedExam.source,
        format,
      });

      if (Platform.OS === "web" && typeof window !== "undefined") {
        if (format === "pdf" && exported.htmlPreview) {
          const printWin = window.open("", "_blank", "noopener,noreferrer");
          if (printWin) {
            printWin.document.write(exported.htmlPreview);
            printWin.document.close();
            printWin.focus();
            setTimeout(() => printWin.print(), 250);
          } else {
            const blob = new Blob([exported.htmlPreview], { type: "text/html;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = exported.filename;
            a.click();
            URL.revokeObjectURL(url);
          }
        } else {
          const blob = new Blob([exported.content], { type: exported.mimeType });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = exported.filename;
          a.click();
          URL.revokeObjectURL(url);
        }
      } else {
        await Share.share({
          title: exported.filename,
          message:
            format === "pdf"
              ? `${selectedExam.title} Evaluation Report — Evaluated: ${overview.evaluatedCount}/${overview.totalStudents}, Avg: ${overview.averageMarks}, Pass %: ${overview.passPercentage}%`
              : exported.content,
        });
      }

      setToast({ ok: true, text: `Exported Evaluation (${format.toUpperCase()})` });
    } catch (err) {
      setToast({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to export evaluation data.",
      });
    }
  };

  const renderEvalStatusPill = (status: StudentEvaluationRow["status"]) => {
    if (status === "EVALUATED") {
      return (
        <View style={[styles.statusPill, { backgroundColor: tokens.successTintBg }]}>
          <Check size={11} color={tokens.success} />
          <Text style={[styles.statusPillText, { color: tokens.successTintText }]}>Evaluated</Text>
        </View>
      );
    }
    if (status === "PENDING") {
      return (
        <View style={[styles.statusPill, { backgroundColor: tokens.warningTintBg }]}>
          <Clock size={11} color={tokens.warning} />
          <Text style={[styles.statusPillText, { color: tokens.warningTintText }]}>Pending</Text>
        </View>
      );
    }
    return (
      <View style={[styles.statusPill, { backgroundColor: tokens.pinkTintBg }]}>
        <X size={11} color={tokens.pink} />
        <Text style={[styles.statusPillText, { color: tokens.pinkTintText }]}>Not Attempted</Text>
      </View>
    );
  };

  const renderGradePill = (grade: string | null) => {
    if (!grade) return <Text style={[styles.tdMuted, { color: tokens.textMuted }]}>—</Text>;
    const cfg =
      grade === "A+"
        ? { bg: tokens.successTintBg, txt: tokens.successTintText }
        : grade === "A"
          ? { bg: tokens.blueTintBg, txt: tokens.blueTintText }
          : grade === "B"
            ? { bg: tokens.lavenderBg, txt: tokens.primary }
            : grade === "C"
              ? { bg: tokens.warningTintBg, txt: tokens.warningTintText }
              : { bg: tokens.pinkTintBg, txt: tokens.pinkTintText };
    return (
      <View style={[styles.gradePill, { backgroundColor: cfg.bg }]}>
        <Text style={[styles.gradePillText, { color: cfg.txt }]}>{grade}</Text>
      </View>
    );
  };

  const startIndex = (page - 1) * pageSize;
  const totalFiltered = workspace?.totalFiltered ?? 0;
  const totalPages = workspace?.totalPages ?? 1;
  const allOnPageChecked = rows.length > 0 && rows.every((r) => Boolean(selectedIds[r.studentId]));

  const hero = (
    <TeacherPageHeroHeader
      title="Evaluation"
      subtitle="Evaluate student responses and assign marks"
      icon={<CheckSquare size={20} color="#FFFFFF" />}
      onBack={() =>
        router.canGoBack()
          ? router.back()
          : router.push("/(driver)/teacher-exams" as Href)
      }
      rightAction={
        <View style={{ minWidth: 68, alignItems: "flex-end" }}>
          {availableExams.length > 1 ? (
            <Pressable
              onPress={() => setExamPickerOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Switch exam"
              style={({ pressed }) => [
                styles.heroSwitchChip,
                webNoOutline,
                { opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <Text style={styles.heroSwitchText}>Switch</Text>
              <ChevronDown size={13} color="#FFFFFF" />
            </Pressable>
          ) : null}
        </View>
      }
    />
  );

  return (
    <>
      <ScreenScaffold
        hero={hero}
        overlapOffset={-16}
        refreshing={isRefetching}
        onRefresh={() => void refetch()}
      >
        <View
          style={{
            width: "100%",
            maxWidth: contentMaxWidth,
            alignSelf: "center",
            gap: SPACING.md,
          }}
        >
          <OfflineBanner />
          {error ? (
            <ErrorBanner
              message={error instanceof Error ? error.message : "Failed to load evaluation data."}
              onRetry={() => void refetch()}
            />
          ) : null}

          {/* Exam Information Card */}
          <StaggeredSection index={0}>
            <View
              style={[
                styles.card,
                styles.examInfoCard,
                { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
              ]}
            >
              <View style={styles.examInfoRow}>
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.examInfoIcon}
                >
                  <FileText size={21} color="#FFFFFF" />
                </LinearGradient>

                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.examTitleTop}>
                    <Text style={[styles.examTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                      {isLoading && !selectedExam
                        ? "Loading exam details..."
                        : selectedExam?.title ?? "No Exam Selected"}
                    </Text>

                    {selectedExam ? (
                      <View
                        style={[
                          styles.examStatusBadge,
                          {
                            backgroundColor:
                              workspace?.resultsPublished || selectedExam.status === "COMPLETED"
                                ? tokens.success
                                : tokens.primary,
                          },
                        ]}
                      >
                        <Check size={11} color="#FFFFFF" />
                        <Text style={styles.examStatusBadgeText}>
                          {workspace?.resultsPublished
                            ? "Published"
                            : selectedExam.status === "COMPLETED"
                              ? "Completed"
                              : "Active"}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {selectedExam ? (
                    <View style={styles.examChipsRow}>
                      <View style={[styles.infoChip, { backgroundColor: tokens.lavenderBg }]}>
                        <BookOpen size={12} color={tokens.primary} />
                        <Text style={[styles.infoChipText, { color: tokens.textPrimary }]}>
                          {selectedExam.subjectName}
                        </Text>
                      </View>
                      <View style={[styles.infoChip, { backgroundColor: tokens.lavenderBg }]}>
                        <GraduationCap size={12} color={tokens.primary} />
                        <Text style={[styles.infoChipText, { color: tokens.textPrimary }]}>
                          {formatClassLabel(selectedExam.className, selectedExam.sectionName)}
                        </Text>
                      </View>
                      <View style={[styles.infoChip, { backgroundColor: tokens.lavenderBg }]}>
                        <Layers size={12} color={tokens.primary} />
                        <Text style={[styles.infoChipText, { color: tokens.textPrimary }]}>
                          {selectedExam.examType}
                        </Text>
                      </View>
                    </View>
                  ) : isLoading ? (
                    <View style={styles.examChipsRow}>
                      <View style={[styles.infoChip, { backgroundColor: subSurfaceBg, minWidth: 74, height: 22 }]} />
                      <View style={[styles.infoChip, { backgroundColor: subSurfaceBg, minWidth: 88, height: 22 }]} />
                    </View>
                  ) : null}
                </View>
              </View>
            </View>
          </StaggeredSection>

          {/* 3-Tab Navigation */}
          <StaggeredSection index={1}>
            <View style={[styles.tabBarCard, { backgroundColor: surfaceCardBg, borderColor: subtleBorder }]}>
              {(
                [
                  { key: "evaluate", label: "Evaluate Responses", icon: "check" },
                  { key: "summary", label: "Marking Summary", icon: "chart" },
                  { key: "report", label: "Evaluation Report", icon: "doc" },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.key;
                return (
                  <Pressable
                    key={tab.key}
                    onPress={() => {
                      setDownloadMenuOpen(null);
                      setBulkMenuOpen(false);
                      setActiveTab(tab.key);
                      setPage(1);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    style={[{ flex: 1 }, webNoOutline]}
                  >
                    {active ? (
                      <LinearGradient
                        colors={ACTIVE_GRADIENT}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.tabPillActive}
                      >
                        {tab.icon === "check" ? (
                          <CheckSquare size={13} color="#FFFFFF" />
                        ) : tab.icon === "chart" ? (
                          <BarChart3 size={13} color="#FFFFFF" />
                        ) : (
                          <FileText size={13} color="#FFFFFF" />
                        )}
                        <Text style={styles.tabPillActiveText} numberOfLines={1}>
                          {tab.label}
                        </Text>
                      </LinearGradient>
                    ) : (
                      <View style={styles.tabPillIdle}>
                        {tab.icon === "check" ? (
                          <CheckSquare size={13} color={tokens.textMuted} />
                        ) : tab.icon === "chart" ? (
                          <BarChart3 size={13} color={tokens.textMuted} />
                        ) : (
                          <FileText size={13} color={tokens.textMuted} />
                        )}
                        <Text style={[styles.tabPillIdleText, { color: tokens.textPrimary }]} numberOfLines={1}>
                          {tab.label}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </StaggeredSection>

          <Animated.View style={[{ gap: SPACING.md }, tabMotion]}>
            {activeTab === "evaluate" ? (
              <>
                {/* TAB 1: Evaluation Overview Card */}
                <View style={[styles.card, { backgroundColor: surfaceCardBg, borderColor: subtleBorder }]}>
                  <View style={styles.cardHeaderBetween}>
                    <View style={styles.rowIconTitle}>
                      <BarChart3 size={18} color={tokens.primary} />
                      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        Evaluation Overview
                      </Text>
                    </View>
                    <View style={[styles.pctPill, { backgroundColor: tokens.lavenderBg }]}>
                      <Text style={[styles.pctPillText, { color: tokens.primary }]}>
                        {overview.evaluatedPct}% Done
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.overviewBody,
                      isCompact && { flexDirection: "column", alignItems: "stretch" },
                    ]}
                  >
                    <View style={styles.ringContainer}>
                      <Svg width={94} height={94} viewBox="0 0 96 96">
                        <Circle
                          cx={48}
                          cy={48}
                          r={ringRadius}
                          fill="none"
                          stroke={isDark ? "#2A2B50" : "#E5E7F5"}
                          strokeWidth={7}
                        />
                        <Circle
                          cx={48}
                          cy={48}
                          r={ringRadius}
                          fill="none"
                          stroke={tokens.primary}
                          strokeWidth={7}
                          strokeLinecap="round"
                          strokeDasharray={`${ringCirc}`}
                          strokeDashoffset={evalRingOffset}
                          transform="rotate(-90 48 48)"
                        />
                      </Svg>
                      <View style={styles.ringCenterText}>
                        <Text style={[styles.ringPctValue, { color: tokens.textPrimary }]}>
                          {overview.evaluatedCount}/{overview.totalStudents}
                        </Text>
                        <Text style={[styles.ringSubLabel, { color: tokens.textMuted }]}>
                          Evaluated
                        </Text>
                      </View>
                    </View>

                    <View style={styles.statGrid4}>
                      <View style={[styles.statTile, { backgroundColor: tokens.successTintBg }]}>
                        <Users size={15} color={tokens.success} />
                        <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                          {overview.totalStudents}
                        </Text>
                        <Text style={[styles.statLbl, { color: tokens.textMuted }]}>Total</Text>
                      </View>
                      <View style={[styles.statTile, { backgroundColor: tokens.lavenderBg }]}>
                        <CheckCircle2 size={15} color={tokens.primary} />
                        <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                          {overview.evaluatedCount}
                        </Text>
                        <Text style={[styles.pctTag, { color: tokens.primary }]}>
                          ({overview.evaluatedPct}%)
                        </Text>
                      </View>
                      <View style={[styles.statTile, { backgroundColor: tokens.warningTintBg }]}>
                        <Clock size={15} color={tokens.warning} />
                        <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                          {overview.pendingCount}
                        </Text>
                        <Text style={[styles.pctTag, { color: tokens.warningTintText }]}>
                          ({overview.pendingPct}%)
                        </Text>
                      </View>
                      <View style={[styles.statTile, { backgroundColor: tokens.pinkTintBg }]}>
                        <XCircle size={15} color={tokens.pink} />
                        <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                          {overview.notAttemptedCount}
                        </Text>
                        <Text style={[styles.pctTag, { color: tokens.pinkTintText }]}>
                          ({overview.notAttemptedPct}%)
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={[styles.progressStrip, { borderTopColor: subtleBorder }]}>
                    <View style={styles.cardHeaderBetween}>
                      <Text style={[styles.bodySm, { color: tokens.textMuted }]}>
                        Overall Progress ·{" "}
                        <Text style={{ color: tokens.warningTintText, fontWeight: "700" }}>
                          {overview.pendingCount} remaining
                        </Text>
                      </Text>
                      <Text style={[styles.tdName, { color: tokens.textPrimary }]}>
                        {overview.awardedMarksSum.toLocaleString()} /{" "}
                        {overview.possibleMarksSum.toLocaleString()} marks
                      </Text>
                    </View>
                    <View style={[styles.progressTrack, { backgroundColor: subSurfaceBg }]}>
                      <LinearGradient
                        colors={ACTIVE_GRADIENT}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={[
                          styles.progressFill,
                          { width: `${Math.min(100, Math.max(0, overview.evaluatedPct))}%` },
                        ]}
                      />
                    </View>
                  </View>
                </View>

                {/* TAB 1: Marks Overview Card */}
                <View style={[styles.card, { backgroundColor: surfaceCardBg, borderColor: subtleBorder }]}>
                  <View style={[styles.rowIconTitle, { marginBottom: 10 }]}>
                    <Layers size={18} color={tokens.primary} />
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Marks Overview
                    </Text>
                  </View>

                  <View style={styles.marksGrid2}>
                    <View style={[styles.markStatBox, { backgroundColor: subSurfaceBg }]}>
                      <View style={[styles.markStatIcon, { backgroundColor: tokens.lavenderBg }]}>
                        <Award size={16} color={tokens.primary} />
                      </View>
                      <View>
                        <Text style={[styles.markStatVal, { color: tokens.textPrimary }]}>
                          {selectedExam?.totalMarks ?? 0}
                        </Text>
                        <Text style={[styles.bodySm, { color: tokens.textMuted }]}>Total Marks</Text>
                      </View>
                    </View>

                    <View style={[styles.markStatBox, { backgroundColor: subSurfaceBg }]}>
                      <View style={[styles.markStatIcon, { backgroundColor: tokens.blueTintBg }]}>
                        <BarChart3 size={16} color={tokens.electricBlue} />
                      </View>
                      <View>
                        <Text style={[styles.markStatVal, { color: tokens.textPrimary }]}>
                          {overview.averageMarks}
                        </Text>
                        <Text style={[styles.bodySm, { color: tokens.textMuted }]}>Class Average</Text>
                      </View>
                    </View>

                    <View style={[styles.markStatBox, { backgroundColor: subSurfaceBg }]}>
                      <View style={[styles.markStatIcon, { backgroundColor: tokens.successTintBg }]}>
                        <TrendingUp size={16} color={tokens.success} />
                      </View>
                      <View>
                        <Text style={[styles.markStatVal, { color: tokens.textPrimary }]}>
                          {overview.highestMarks}
                        </Text>
                        <Text style={[styles.bodySm, { color: tokens.textMuted }]}>Highest Marks</Text>
                      </View>
                    </View>

                    <View style={[styles.markStatBox, { backgroundColor: subSurfaceBg }]}>
                      <View style={[styles.markStatIcon, { backgroundColor: tokens.pinkTintBg }]}>
                        <ArrowDown size={16} color={tokens.pink} />
                      </View>
                      <View>
                        <Text style={[styles.markStatVal, { color: tokens.textPrimary }]}>
                          {overview.lowestMarks}
                        </Text>
                        <Text style={[styles.bodySm, { color: tokens.textMuted }]}>Lowest Marks</Text>
                      </View>
                    </View>
                  </View>
                </View>

                {/* TAB 1: Student Evaluation List Card */}
                <View style={[styles.card, { backgroundColor: surfaceCardBg, borderColor: subtleBorder }]}>
                  <View style={styles.cardHeaderBetween}>
                    <View style={styles.rowIconTitle}>
                      <Users size={18} color={tokens.primary} />
                      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        Student Evaluation List ({overview.totalStudents})
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => setAdvFilterOpen((p) => !p)}
                      accessibilityLabel="Advanced filters and bulk actions"
                      style={[
                        styles.filterIconBtn,
                        webNoOutline,
                        { backgroundColor: advFilterOpen ? tokens.primary : tokens.lavenderBg },
                      ]}
                    >
                      <Filter size={15} color={advFilterOpen ? "#FFFFFF" : tokens.primary} />
                    </Pressable>
                  </View>

                  <View
                    style={[
                      styles.searchInputWrap,
                      { backgroundColor: subSurfaceBg, borderColor: subtleBorder, marginBottom: 10 },
                    ]}
                  >
                    <Search size={15} color={tokens.textMuted} />
                    <TextInput
                      value={searchQuery}
                      onChangeText={(txt) => {
                        setSearchQuery(txt);
                        setPage(1);
                      }}
                      placeholder="Search name or roll..."
                      placeholderTextColor={tokens.textMuted}
                      style={[styles.searchInput, webNoOutline, { color: tokens.textPrimary }]}
                    />
                  </View>

                  <View style={styles.filterPillsWrap}>
                    {(
                      [
                        { key: "all", label: `All (${overview.totalStudents})` },
                        { key: "EVALUATED", label: `Evaluated (${overview.evaluatedCount})` },
                        { key: "PENDING", label: `Pending (${overview.pendingCount})` },
                        { key: "NOT_ATTEMPTED", label: `Not Attempted (${overview.notAttemptedCount})` },
                      ] as const
                    ).map((pill) => {
                      const active = statusFilter === pill.key;
                      return (
                        <Pressable
                          key={pill.key}
                          onPress={() => {
                            setStatusFilter(pill.key);
                            setPage(1);
                          }}
                          style={[
                            styles.filterPill,
                            webNoOutline,
                            {
                              backgroundColor: active ? tokens.primary : subSurfaceBg,
                              borderColor: active ? tokens.primary : subtleBorder,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.filterPillText,
                              { color: active ? "#FFFFFF" : tokens.textPrimary },
                            ]}
                          >
                            {pill.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {advFilterOpen ? (
                    <View
                      style={[
                        styles.advPanel,
                        { backgroundColor: subSurfaceBg, borderColor: subtleBorder },
                      ]}
                    >
                      <View style={styles.sortRow}>
                        <Text style={[styles.bodySm, { color: tokens.textMuted }]}>Sort by:</Text>
                        {(["roll", "name", "status", "marks"] as const).map((s) => (
                          <Pressable
                            key={s}
                            onPress={() => setSortBy(s)}
                            style={[
                              styles.sortChip,
                              webNoOutline,
                              {
                                backgroundColor: sortBy === s ? tokens.primary : surfaceCardBg,
                                borderColor: sortBy === s ? tokens.primary : subtleBorder,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.filterPillText,
                                { color: sortBy === s ? "#FFFFFF" : tokens.textPrimary },
                              ]}
                            >
                              {s.toUpperCase()}
                            </Text>
                          </Pressable>
                        ))}
                      </View>

                      <View style={[styles.bulkBar, { borderTopColor: subtleBorder }]}>
                        <Pressable
                          onPress={() => {
                            const next: Record<string, boolean> = {};
                            if (!allOnPageChecked) {
                              for (const r of rows) next[r.studentId] = true;
                            }
                            setSelectedIds(next);
                          }}
                          style={[styles.selectPageBtn, webNoOutline]}
                        >
                          <View
                            style={[
                              styles.checkSquare,
                              {
                                borderColor: tokens.primary,
                                backgroundColor: allOnPageChecked ? tokens.primary : "transparent",
                              },
                            ]}
                          >
                            {allOnPageChecked ? <Check size={11} color="#FFFFFF" /> : null}
                          </View>
                          <Text style={[styles.filterPillText, { color: tokens.textPrimary }]}>
                            Select Page
                          </Text>
                        </Pressable>

                        <View style={{ position: "relative" }}>
                          <Pressable
                            onPress={() => setBulkMenuOpen((p) => !p)}
                            style={[styles.bulkActionBtn, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
                          >
                            <Text style={[styles.filterPillText, { color: tokens.primary }]}>
                              Bulk Actions
                            </Text>
                            <ChevronDown size={13} color={tokens.primary} />
                          </Pressable>

                          {bulkMenuOpen ? (
                            <View
                              style={[
                                styles.dropdownMenu,
                                { backgroundColor: surfaceCardBg, borderColor: subtleBorder, top: 34, right: 0 },
                              ]}
                            >
                              <Pressable
                                onPress={() => void handleBulkAction("reviewed")}
                                style={[styles.dropdownItem, webNoOutline]}
                              >
                                <Text style={[styles.dropdownItemText, { color: tokens.textPrimary }]}>
                                  Mark Selected as Reviewed
                                </Text>
                              </Pressable>
                              <Pressable
                                onPress={() => void handleBulkAction("export-all")}
                                style={[styles.dropdownItem, webNoOutline]}
                              >
                                <Text style={[styles.dropdownItemText, { color: tokens.textPrimary }]}>
                                  Export Evaluation Data
                                </Text>
                              </Pressable>
                              <Pressable
                                onPress={() => void handleBulkAction("export-pending")}
                                style={[styles.dropdownItem, webNoOutline]}
                              >
                                <Text style={[styles.dropdownItemText, { color: tokens.textPrimary }]}>
                                  Export Pending Students
                                </Text>
                              </Pressable>
                            </View>
                          ) : null}
                        </View>
                      </View>
                    </View>
                  ) : null}

                  {isLoading && !workspace ? (
                    <View style={styles.listLoadingReserve}>
                      {[0, 1, 2, 3, 4].map((slot) => (
                        <View
                          key={slot}
                          style={[
                            styles.listPlaceholderRow,
                            { backgroundColor: subSurfaceBg, borderColor: subtleBorder },
                          ]}
                        />
                      ))}
                    </View>
                  ) : rows.length === 0 ? (
                    <View style={styles.emptyBox}>
                      <View style={[styles.emptyIconCircle, { backgroundColor: tokens.lavenderBg }]}>
                        <UserCheck size={20} color={tokens.primary} />
                      </View>
                      <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                        {selectedExam ? "No students match your filters" : "No exam roster available"}
                      </Text>
                    </View>
                  ) : (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View style={{ minWidth: 460, flex: 1 }}>
                        <View style={[styles.tableHeaderRow, { borderBottomColor: subtleBorder }]}>
                          <Text style={[styles.thCell, { width: 28, color: tokens.textMuted }]}>#</Text>
                          <Text style={[styles.thCell, { width: 150, color: tokens.textMuted }]}>
                            Student Name
                          </Text>
                          <Text style={[styles.thCell, { width: 64, color: tokens.textMuted }]}>
                            Roll No.
                          </Text>
                          <Text style={[styles.thCell, { width: 110, color: tokens.textMuted }]}>
                            Status
                          </Text>
                          <Text style={[styles.thCell, { width: 82, color: tokens.textMuted }]}>
                            Marks / {selectedExam?.totalMarks ?? 50}
                          </Text>
                          <Text
                            style={[
                              styles.thCell,
                              { width: 52, textAlign: "right", color: tokens.textMuted },
                            ]}
                          >
                            Action
                          </Text>
                        </View>

                        {rows.map((row, idx) => (
                          <View
                            key={row.id}
                            style={[styles.tableBodyRow, { borderBottomColor: subtleBorder }]}
                          >
                            <Text style={[styles.tdSerial, { width: 28, color: tokens.textMuted }]}>
                              {startIndex + idx + 1}
                            </Text>
                            <View style={[styles.studentNameCell, { width: 150 }]}>
                              <View
                                style={[
                                  styles.avatarBadge,
                                  { backgroundColor: tokens.lavenderBg, borderColor: subtleBorder },
                                ]}
                              >
                                <Text style={[styles.avatarInitials, { color: tokens.primary }]}>
                                  {getInitials(row.studentName)}
                                </Text>
                              </View>
                              <Text style={[styles.tdName, { color: tokens.textPrimary }]} numberOfLines={1}>
                                {row.studentName}
                              </Text>
                            </View>
                            <Text style={[styles.tdMuted, { width: 64, color: tokens.textMuted }]}>
                              {row.rollNumber}
                            </Text>
                            <View style={{ width: 110, alignItems: "flex-start" }}>
                              {renderEvalStatusPill(row.status)}
                            </View>
                            <View style={{ width: 82, alignItems: "flex-start" }}>
                              {row.marksObtained !== null ? (
                                <View style={[styles.marksChip, { backgroundColor: tokens.lavenderBg }]}>
                                  <Text style={[styles.marksChipText, { color: tokens.primary }]}>
                                    {row.marksObtained} / {row.totalMarks}
                                  </Text>
                                </View>
                              ) : (
                                <Text style={[styles.tdMuted, { color: tokens.textMuted }]}>—</Text>
                              )}
                            </View>
                            <View style={{ width: 52, alignItems: "flex-end" }}>
                              <Pressable
                                onPress={() => openEvaluationModal(row)}
                                accessibilityLabel={`Evaluate ${row.studentName}`}
                                style={[
                                  styles.rowActionBtn,
                                  webNoOutline,
                                  { backgroundColor: subSurfaceBg, borderColor: subtleBorder },
                                ]}
                              >
                                {row.status === "PENDING" ? (
                                  <Edit3 size={14} color={tokens.primary} />
                                ) : (
                                  <Eye size={14} color={tokens.primary} />
                                )}
                              </Pressable>
                            </View>
                          </View>
                        ))}
                      </View>
                    </ScrollView>
                  )}

                  {totalFiltered > 0 ? (
                    <View style={[styles.paginationFooter, { borderTopColor: subtleBorder }]}>
                      <Text style={[styles.bodySm, { color: tokens.textMuted }]}>
                        Showing {startIndex + 1}–{Math.min(startIndex + pageSize, totalFiltered)}{" "}
                        of {totalFiltered}
                      </Text>
                      <View style={styles.paginationControls}>
                        <Pressable
                          disabled={page <= 1}
                          onPress={() => setPage((p) => Math.max(1, p - 1))}
                          style={[
                            styles.pageBtn,
                            webNoOutline,
                            {
                              backgroundColor: subSurfaceBg,
                              borderColor: subtleBorder,
                              opacity: page <= 1 ? 0.4 : 1,
                            },
                          ]}
                        >
                          <ChevronLeft size={15} color={tokens.textPrimary} />
                        </Pressable>
                        <Text style={[styles.pageLabel, { color: tokens.textPrimary }]}>
                          {page} / {totalPages}
                        </Text>
                        <Pressable
                          disabled={page >= totalPages}
                          onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                          style={[
                            styles.pageBtn,
                            webNoOutline,
                            {
                              backgroundColor: subSurfaceBg,
                              borderColor: subtleBorder,
                              opacity: page >= totalPages ? 0.4 : 1,
                            },
                          ]}
                        >
                          <ChevronRight size={15} color={tokens.textPrimary} />
                        </Pressable>
                      </View>
                    </View>
                  ) : null}
                </View>
              </>
            ) : activeTab === "summary" ? (
              <>
                {/* TAB 2: Marking Summary Card */}
                <View
                  style={[
                    styles.card,
                    {
                      backgroundColor: surfaceCardBg,
                      borderColor: subtleBorder,
                      zIndex: downloadMenuOpen === "summary" ? 30 : 1,
                    },
                  ]}
                >
                  <View style={styles.cardHeaderBetween}>
                    <View style={[styles.rowIconTitle, { flex: 1, minWidth: 0 }]}>
                      <BarChart3 size={18} color={tokens.primary} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                          Marking Summary
                        </Text>
                        <Text style={[styles.bodySm, { color: tokens.textMuted }]}>
                          Overall marks distribution and performance analysis.
                        </Text>
                      </View>
                    </View>

                    <View style={{ position: "relative" }}>
                      <Pressable
                        onPress={() =>
                          setDownloadMenuOpen((p) => (p === "summary" ? null : "summary"))
                        }
                        style={[
                          styles.downloadPillSm,
                          webNoOutline,
                          { backgroundColor: subSurfaceBg, borderColor: subtleBorder },
                        ]}
                      >
                        <Download size={13} color={tokens.primary} />
                        <Text style={[styles.downloadBtnText, { color: tokens.primary }]}>
                          Download Summary
                        </Text>
                        <ChevronDown size={13} color={tokens.primary} />
                      </Pressable>

                      {downloadMenuOpen === "summary" ? (
                        <View
                          style={[
                            styles.dropdownMenu,
                            { backgroundColor: surfaceCardBg, borderColor: subtleBorder, top: 36, right: 0 },
                          ]}
                        >
                          <Pressable
                            onPress={() => void handleExport("pdf")}
                            style={[styles.dropdownItem, webNoOutline]}
                          >
                            <FileText size={15} color={tokens.pink} />
                            <Text style={[styles.dropdownItemText, { color: tokens.textPrimary }]}>
                              PDF Summary
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => void handleExport("summary")}
                            style={[styles.dropdownItem, webNoOutline]}
                          >
                            <FileSpreadsheet size={15} color={tokens.success} />
                            <Text style={[styles.dropdownItemText, { color: tokens.textPrimary }]}>
                              Excel (.csv)
                            </Text>
                          </Pressable>
                        </View>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.statGrid4}>
                    <View style={[styles.reportMetricCard, { backgroundColor: tokens.lavenderBg }]}>
                      <Users size={15} color={tokens.primary} />
                      <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                        {overview.totalStudents}
                      </Text>
                      <Text style={[styles.statLbl, { color: tokens.textMuted }]}>Total</Text>
                    </View>
                    <View style={[styles.reportMetricCard, { backgroundColor: tokens.successTintBg }]}>
                      <CheckCircle2 size={15} color={tokens.success} />
                      <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                        {overview.evaluatedCount}
                      </Text>
                      <Text style={[styles.pctTag, { color: tokens.successTintText }]}>
                        ({overview.evaluatedPct}%)
                      </Text>
                    </View>
                    <View style={[styles.reportMetricCard, { backgroundColor: tokens.warningTintBg }]}>
                      <Clock size={15} color={tokens.warning} />
                      <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                        {overview.pendingCount}
                      </Text>
                      <Text style={[styles.pctTag, { color: tokens.warningTintText }]}>
                        ({overview.pendingPct}%)
                      </Text>
                    </View>
                    <View style={[styles.reportMetricCard, { backgroundColor: tokens.pinkTintBg }]}>
                      <XCircle size={15} color={tokens.pink} />
                      <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                        {overview.notAttemptedCount}
                      </Text>
                      <Text style={[styles.pctTag, { color: tokens.pinkTintText }]}>
                        ({overview.notAttemptedPct}%)
                      </Text>
                    </View>
                  </View>

                  {/* Multi-Segment Grade Distribution Donut */}
                  <View
                    style={[
                      styles.analyticsBox,
                      { backgroundColor: subSurfaceBg, borderColor: subtleBorder },
                    ]}
                  >
                    <View style={styles.ringContainer}>
                      <Svg width={94} height={94} viewBox="0 0 96 96">
                        <Circle
                          cx={48}
                          cy={48}
                          r={38}
                          fill="none"
                          stroke={isDark ? "#2A2B50" : "#E5E7F5"}
                          strokeWidth={10}
                        />
                        {donutSegments.map((seg) =>
                          seg.count > 0 ? (
                            <Circle
                              key={seg.grade}
                              cx={48}
                              cy={48}
                              r={38}
                              fill="none"
                              stroke={seg.color}
                              strokeWidth={10}
                              strokeDasharray={seg.dasharray}
                              strokeDashoffset={seg.dashoffset}
                              transform="rotate(-90 48 48)"
                            />
                          ) : null,
                        )}
                      </Svg>
                      <View style={styles.ringCenterText}>
                        <Text style={[styles.ringPctValue, { color: tokens.textPrimary }]}>
                          {overview.evaluatedCount}
                        </Text>
                        <Text style={[styles.ringSubLabel, { color: tokens.textMuted }]}>
                          Evaluated
                        </Text>
                      </View>
                    </View>

                    <View style={{ flex: 1, gap: 6 }}>
                      {gradeBuckets.map((b) => (
                        <View key={b.grade} style={styles.legendRow}>
                          <View style={styles.legendLeft}>
                            <View style={[styles.legendDot, { backgroundColor: b.color }]} />
                            <Text style={[styles.legendText, { color: tokens.textPrimary }]}>
                              {b.rangeLabel} ({b.grade})
                            </Text>
                          </View>
                          <Text style={[styles.legendVal, { color: tokens.textPrimary }]}>
                            {b.count} ({b.pct}%)
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>

                  {/* Class Performance Highlights */}
                  <View
                    style={[
                      styles.insightsBox,
                      { backgroundColor: subSurfaceBg, borderColor: subtleBorder },
                    ]}
                  >
                    <View style={styles.rowIconTitle}>
                      <BarChart3 size={15} color={tokens.primary} />
                      <Text style={[styles.tdName, { color: tokens.textPrimary }]}>
                        Class Performance
                      </Text>
                    </View>
                    <View style={[styles.insightRow, { backgroundColor: surfaceCardBg }]}>
                      <Text style={[styles.bodySm, { color: tokens.textPrimary }]}>
                        Highest Marks
                      </Text>
                      <View style={[styles.countChip, { backgroundColor: tokens.successTintBg }]}>
                        <Text style={[styles.countChipText, { color: tokens.successTintText }]}>
                          {overview.highestMarks} / {selectedExam?.totalMarks ?? 50}
                        </Text>
                      </View>
                    </View>
                    <View style={[styles.insightRow, { backgroundColor: surfaceCardBg }]}>
                      <Text style={[styles.bodySm, { color: tokens.textPrimary }]}>
                        Average Marks
                      </Text>
                      <View style={[styles.countChip, { backgroundColor: tokens.blueTintBg }]}>
                        <Text style={[styles.countChipText, { color: tokens.blueTintText }]}>
                          {overview.averageMarks} / {selectedExam?.totalMarks ?? 50}
                        </Text>
                      </View>
                    </View>
                    <View style={[styles.insightRow, { backgroundColor: surfaceCardBg }]}>
                      <Text style={[styles.bodySm, { color: tokens.textPrimary }]}>
                        Lowest Marks
                      </Text>
                      <View style={[styles.countChip, { backgroundColor: tokens.pinkTintBg }]}>
                        <Text style={[styles.countChipText, { color: tokens.pinkTintText }]}>
                          {overview.lowestMarks} / {selectedExam?.totalMarks ?? 50}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>

                {/* TAB 2: Grade Summary Card */}
                <View style={[styles.card, { backgroundColor: surfaceCardBg, borderColor: subtleBorder }]}>
                  <View style={[styles.rowIconTitle, { marginBottom: 8 }]}>
                    <Award size={18} color={tokens.primary} />
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Grade Summary
                    </Text>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={{ minWidth: 370, flex: 1 }}>
                      <View style={[styles.tableHeaderRow, { borderBottomColor: subtleBorder }]}>
                        <Text style={[styles.thCell, { width: 78, color: tokens.textMuted }]}>
                          Grade
                        </Text>
                        {gradeBuckets.map((b) => (
                          <View key={b.grade} style={{ width: 64, alignItems: "center" }}>
                            {renderGradePill(`${b.grade} (${b.rangeLabel})`)}
                          </View>
                        ))}
                      </View>
                      <View style={[styles.tableBodyRow, { borderBottomColor: subtleBorder }]}>
                        <Text style={[styles.thCell, { width: 78, color: tokens.textMuted }]}>
                          Students
                        </Text>
                        {gradeBuckets.map((b) => (
                          <Text
                            key={b.grade}
                            style={[
                              styles.tdName,
                              { width: 64, textAlign: "center", color: tokens.textPrimary },
                            ]}
                          >
                            {b.count}
                          </Text>
                        ))}
                      </View>
                      <View style={[styles.tableBodyRow, { borderBottomWidth: 0 }]}>
                        <Text style={[styles.thCell, { width: 78, color: tokens.textMuted }]}>
                          Percentage
                        </Text>
                        {gradeBuckets.map((b) => (
                          <Text
                            key={b.grade}
                            style={[
                              styles.tdMuted,
                              { width: 64, textAlign: "center", color: tokens.textMuted },
                            ]}
                          >
                            {b.pct}%
                          </Text>
                        ))}
                      </View>
                    </View>
                  </ScrollView>
                </View>

                {/* TAB 2: Subject-wise Performance & Trend Line Chart */}
                <View style={[styles.card, { backgroundColor: surfaceCardBg, borderColor: subtleBorder }]}>
                  <View style={[styles.rowIconTitle, { marginBottom: 8 }]}>
                    <Layers size={18} color={tokens.primary} />
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Subject-wise Performance
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.subjectSummaryBox,
                      { backgroundColor: subSurfaceBg, borderColor: subtleBorder },
                    ]}
                  >
                    {[
                      { label: "Total Marks", value: String(selectedExam?.totalMarks ?? 0) },
                      { label: "Highest Marks", value: String(overview.highestMarks) },
                      { label: "Lowest Marks", value: String(overview.lowestMarks) },
                      { label: "Class Average", value: String(overview.averageMarks) },
                      {
                        label: `Pass Percentage (≥ ${selectedExam?.passingMarks ?? 20})`,
                        value: `${overview.passPercentage}%`,
                        pill: true,
                      },
                    ].map((row, idx, arr) => (
                      <View
                        key={row.label}
                        style={[
                          styles.subjectPerfRow,
                          idx < arr.length - 1 && {
                            borderBottomWidth: 1,
                            borderBottomColor: subtleBorder,
                          },
                        ]}
                      >
                        <Text style={[styles.bodySm, { color: tokens.textMuted }]}>{row.label}</Text>
                        {row.pill ? (
                          <View style={[styles.countChip, { backgroundColor: tokens.successTintBg }]}>
                            <Text style={[styles.countChipText, { color: tokens.successTintText }]}>
                              {row.value}
                            </Text>
                          </View>
                        ) : (
                          <Text style={[styles.tdName, { color: tokens.textPrimary }]}>
                            {row.value}
                          </Text>
                        )}
                      </View>
                    ))}
                  </View>

                  <View
                    style={[
                      styles.trendBox,
                      { backgroundColor: subSurfaceBg, borderColor: subtleBorder, marginTop: 12 },
                    ]}
                  >
                    <View style={[styles.rowIconTitle, { marginBottom: 6 }]}>
                      <TrendingUp size={15} color={tokens.primary} />
                      <Text style={[styles.tdName, { color: tokens.textPrimary }]}>
                        Performance Trend
                      </Text>
                    </View>
                    <Svg width="100%" height={92} viewBox="0 0 300 92">
                      <Defs>
                        <SvgLinearGradient id="evalTrendGrad" x1="0" y1="0" x2="0" y2="1">
                          <Stop offset="0%" stopColor={tokens.primary} stopOpacity="0.28" />
                          <Stop offset="100%" stopColor={tokens.primary} stopOpacity="0.02" />
                        </SvgLinearGradient>
                      </Defs>
                      <Line x1={20} y1={20} x2={285} y2={20} stroke={subtleBorder} strokeWidth={1} />
                      <Line x1={20} y1={45} x2={285} y2={45} stroke={subtleBorder} strokeWidth={1} />
                      <Line x1={20} y1={70} x2={285} y2={70} stroke={subtleBorder} strokeWidth={1} />
                      {trendPolylinePoints.areaPath ? (
                        <Path d={trendPolylinePoints.areaPath} fill="url(#evalTrendGrad)" />
                      ) : null}
                      {trendPolylinePoints.polyline ? (
                        <Polyline
                          fill="none"
                          stroke={tokens.primary}
                          strokeWidth={2.5}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={trendPolylinePoints.polyline}
                        />
                      ) : null}
                      {trendPolylinePoints.pts.map((p) => (
                        <Circle
                          key={p.grade}
                          cx={p.x}
                          cy={p.y}
                          r={4}
                          fill={surfaceCardBg}
                          stroke={tokens.primary}
                          strokeWidth={2}
                        />
                      ))}
                      {trendPolylinePoints.pts.map((p) => (
                        <SvgText
                          key={`lbl-${p.grade}`}
                          x={p.x}
                          y={88}
                          textAnchor="middle"
                          fill={tokens.textMuted}
                          fontSize={10}
                          fontWeight="600"
                        >
                          {p.grade}
                        </SvgText>
                      ))}
                    </Svg>
                  </View>
                </View>
              </>
            ) : (
              <>
                {/* TAB 3: Evaluation Report Overview Card */}
                <View
                  style={[
                    styles.card,
                    {
                      backgroundColor: surfaceCardBg,
                      borderColor: subtleBorder,
                      zIndex: downloadMenuOpen === "report" ? 30 : 1,
                    },
                  ]}
                >
                  <View style={styles.cardHeaderBetween}>
                    <View style={[styles.rowIconTitle, { flex: 1, minWidth: 0 }]}>
                      <BarChart3 size={18} color={tokens.primary} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                          Evaluation Report
                        </Text>
                        <Text style={[styles.bodySm, { color: tokens.textMuted }]}>
                          Comprehensive evaluation, marks and performance report.
                        </Text>
                      </View>
                    </View>

                    <View style={{ position: "relative" }}>
                      <Pressable
                        onPress={() =>
                          setDownloadMenuOpen((p) => (p === "report" ? null : "report"))
                        }
                        style={[
                          styles.downloadPillSm,
                          webNoOutline,
                          { backgroundColor: subSurfaceBg, borderColor: subtleBorder },
                        ]}
                      >
                        <Download size={13} color={tokens.primary} />
                        <Text style={[styles.downloadBtnText, { color: tokens.primary }]}>
                          Download Report
                        </Text>
                        <ChevronDown size={13} color={tokens.primary} />
                      </Pressable>

                      {downloadMenuOpen === "report" ? (
                        <View
                          style={[
                            styles.dropdownMenu,
                            { backgroundColor: surfaceCardBg, borderColor: subtleBorder, top: 36, right: 0 },
                          ]}
                        >
                          <Pressable
                            onPress={() => void handleExport("pdf")}
                            style={[styles.dropdownItem, webNoOutline]}
                          >
                            <FileText size={15} color={tokens.pink} />
                            <Text style={[styles.dropdownItemText, { color: tokens.textPrimary }]}>
                              Download PDF
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => void handleExport("excel")}
                            style={[styles.dropdownItem, webNoOutline]}
                          >
                            <FileSpreadsheet size={15} color={tokens.success} />
                            <Text style={[styles.dropdownItemText, { color: tokens.textPrimary }]}>
                              Export Excel (.csv)
                            </Text>
                          </Pressable>
                        </View>
                      ) : null}
                    </View>
                  </View>

                  {/* 4 Summary Tiles */}
                  <View style={styles.statGrid4}>
                    <View style={[styles.reportMetricCard, { backgroundColor: tokens.lavenderBg }]}>
                      <Users size={15} color={tokens.primary} />
                      <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                        {overview.totalStudents}
                      </Text>
                      <Text style={[styles.statLbl, { color: tokens.textMuted }]}>
                        Total Students
                      </Text>
                    </View>
                    <View style={[styles.reportMetricCard, { backgroundColor: tokens.successTintBg }]}>
                      <CheckCircle2 size={15} color={tokens.success} />
                      <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                        {overview.evaluatedCount}
                      </Text>
                      <Text style={[styles.pctTag, { color: tokens.successTintText }]}>
                        ({overview.evaluatedPct}%)
                      </Text>
                    </View>
                    <View style={[styles.reportMetricCard, { backgroundColor: tokens.warningTintBg }]}>
                      <Clock size={15} color={tokens.warning} />
                      <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                        {overview.pendingCount}
                      </Text>
                      <Text style={[styles.pctTag, { color: tokens.warningTintText }]}>
                        ({overview.pendingPct}%)
                      </Text>
                    </View>
                    <View style={[styles.reportMetricCard, { backgroundColor: tokens.pinkTintBg }]}>
                      <XCircle size={15} color={tokens.pink} />
                      <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                        {overview.notAttemptedCount}
                      </Text>
                      <Text style={[styles.pctTag, { color: tokens.pinkTintText }]}>
                        ({overview.notAttemptedPct}%)
                      </Text>
                    </View>
                  </View>

                  {/* Result Summary */}
                  <View
                    style={[
                      styles.analyticsBox,
                      {
                        backgroundColor: subSurfaceBg,
                        borderColor: subtleBorder,
                        flexDirection: "column",
                        alignItems: "stretch",
                      },
                    ]}
                  >
                    <View style={styles.cardHeaderBetween}>
                      <View style={styles.rowIconTitle}>
                        <Trophy size={15} color={tokens.primary} />
                        <Text style={[styles.tdName, { color: tokens.textPrimary }]}>
                          Result Summary
                        </Text>
                      </View>
                      <View style={[styles.pctPill, { backgroundColor: tokens.lavenderBg }]}>
                        <Text style={[styles.pctPillText, { color: tokens.primary }]}>
                          Pass Criteria : ≥ {selectedExam?.passingMarks ?? 20} Marks
                        </Text>
                      </View>
                    </View>

                    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                      <View style={styles.ringContainer}>
                        <Svg width={92} height={92} viewBox="0 0 96 96">
                          <Circle
                            cx={48}
                            cy={48}
                            r={ringRadius}
                            fill="none"
                            stroke={isDark ? "#2A2B50" : "#E5E7F5"}
                            strokeWidth={8}
                          />
                          <Circle
                            cx={48}
                            cy={48}
                            r={ringRadius}
                            fill="none"
                            stroke={tokens.primary}
                            strokeWidth={8}
                            strokeLinecap="round"
                            strokeDasharray={`${ringCirc}`}
                            strokeDashoffset={evalRingOffset}
                            transform="rotate(-90 48 48)"
                          />
                        </Svg>
                        <View style={styles.ringCenterText}>
                          <Text style={[styles.ringPctValue, { color: tokens.textPrimary }]}>
                            {overview.evaluatedPct}%
                          </Text>
                          <Text style={[styles.ringSubLabel, { color: tokens.textMuted }]}>
                            Completion
                          </Text>
                        </View>
                      </View>

                      <View style={{ flex: 1, gap: 6 }}>
                        <View style={styles.legendRow}>
                          <View style={styles.legendLeft}>
                            <View style={[styles.legendDot, { backgroundColor: tokens.success }]} />
                            <Text style={[styles.legendText, { color: tokens.textPrimary }]}>
                              Passed
                            </Text>
                          </View>
                          <Text style={[styles.legendVal, { color: tokens.textPrimary }]}>
                            {overview.passedCount} ({overview.passedPct}%)
                          </Text>
                        </View>
                        <View style={styles.legendRow}>
                          <View style={styles.legendLeft}>
                            <View style={[styles.legendDot, { backgroundColor: tokens.pink }]} />
                            <Text style={[styles.legendText, { color: tokens.textPrimary }]}>
                              Failed
                            </Text>
                          </View>
                          <Text style={[styles.legendVal, { color: tokens.textPrimary }]}>
                            {overview.failedCount} ({overview.failedPct}%)
                          </Text>
                        </View>
                        <View style={styles.legendRow}>
                          <View style={styles.legendLeft}>
                            <View style={[styles.legendDot, { backgroundColor: tokens.primary }]} />
                            <Text style={[styles.legendText, { color: tokens.textPrimary }]}>
                              Not Attempted
                            </Text>
                          </View>
                          <Text style={[styles.legendVal, { color: tokens.textPrimary }]}>
                            {overview.notAttemptedCount} ({overview.notAttemptedPct}%)
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>

                  {/* Grade Distribution Donut */}
                  <View
                    style={[
                      styles.analyticsBox,
                      { backgroundColor: subSurfaceBg, borderColor: subtleBorder, marginTop: 10 },
                    ]}
                  >
                    <View style={{ flex: 1, gap: 6 }}>
                      <View style={[styles.rowIconTitle, { marginBottom: 4 }]}>
                        <PieChart size={15} color={tokens.primary} />
                        <Text style={[styles.tdName, { color: tokens.textPrimary }]}>
                          Grade Distribution
                        </Text>
                      </View>
                      {gradeBuckets.map((b) => (
                        <View key={b.grade} style={styles.legendRow}>
                          <View style={styles.legendLeft}>
                            <View style={[styles.legendDot, { backgroundColor: b.color }]} />
                            <Text style={[styles.legendText, { color: tokens.textPrimary }]}>
                              {b.grade} ({b.rangeLabel})
                            </Text>
                          </View>
                          <Text style={[styles.legendVal, { color: tokens.textPrimary }]}>
                            {b.count} ({b.pct}%)
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                </View>

                {/* TAB 3: Student-wise Evaluation Report Table */}
                <View style={[styles.card, { backgroundColor: surfaceCardBg, borderColor: subtleBorder }]}>
                  <View style={styles.cardHeaderBetween}>
                    <View style={styles.rowIconTitle}>
                      <Users size={18} color={tokens.primary} />
                      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        Student-wise Evaluation Report ({overview.totalStudents})
                      </Text>
                    </View>

                    <Pressable
                      onPress={() => setRepFilterOpen((p) => !p)}
                      style={[
                        styles.filterIconBtn,
                        webNoOutline,
                        { backgroundColor: repFilterOpen ? tokens.primary : tokens.lavenderBg },
                      ]}
                    >
                      <Filter size={15} color={repFilterOpen ? "#FFFFFF" : tokens.primary} />
                    </Pressable>
                  </View>

                  <View
                    style={[
                      styles.searchInputWrap,
                      { backgroundColor: subSurfaceBg, borderColor: subtleBorder, marginBottom: 10 },
                    ]}
                  >
                    <Search size={15} color={tokens.textMuted} />
                    <TextInput
                      value={searchQuery}
                      onChangeText={(txt) => {
                        setSearchQuery(txt);
                        setPage(1);
                      }}
                      placeholder="Search by name or roll no..."
                      placeholderTextColor={tokens.textMuted}
                      style={[styles.searchInput, webNoOutline, { color: tokens.textPrimary }]}
                    />
                  </View>

                  {repFilterOpen ? (
                    <View style={styles.filterPillsWrap}>
                      {(["all", "PASSED", "FAILED"] as const).map((rf) => {
                        const active = resultFilter === rf;
                        return (
                          <Pressable
                            key={rf}
                            onPress={() => {
                              setResultFilter(rf);
                              setPage(1);
                            }}
                            style={[
                              styles.filterPill,
                              webNoOutline,
                              {
                                backgroundColor: active ? tokens.primary : subSurfaceBg,
                                borderColor: active ? tokens.primary : subtleBorder,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.filterPillText,
                                { color: active ? "#FFFFFF" : tokens.textPrimary },
                              ]}
                            >
                              {rf === "all" ? "All" : rf === "PASSED" ? "Passed" : "Failed"}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}

                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={{ minWidth: 480, flex: 1 }}>
                      <View style={[styles.tableHeaderRow, { borderBottomColor: subtleBorder }]}>
                        <Text style={[styles.thCell, { width: 26, color: tokens.textMuted }]}>#</Text>
                        <Text style={[styles.thCell, { width: 145, color: tokens.textMuted }]}>
                          Student Name
                        </Text>
                        <Text style={[styles.thCell, { width: 62, color: tokens.textMuted }]}>
                          Roll No.
                        </Text>
                        <Text style={[styles.thCell, { width: 76, color: tokens.textMuted }]}>
                          Marks / {selectedExam?.totalMarks ?? 50}
                        </Text>
                        <Text style={[styles.thCell, { width: 46, color: tokens.textMuted }]}>%</Text>
                        <Text style={[styles.thCell, { width: 48, color: tokens.textMuted }]}>
                          Grade
                        </Text>
                        <Text
                          style={[
                            styles.thCell,
                            { width: 74, textAlign: "right", color: tokens.textMuted },
                          ]}
                        >
                          Result
                        </Text>
                      </View>

                      {rows.map((row, idx) => (
                        <Pressable
                          key={row.id}
                          onPress={() => openEvaluationModal(row)}
                          style={[styles.tableBodyRow, { borderBottomColor: subtleBorder }]}
                        >
                          <Text style={[styles.tdSerial, { width: 26, color: tokens.textMuted }]}>
                            {startIndex + idx + 1}
                          </Text>
                          <Text
                            style={[styles.tdName, { width: 145, color: tokens.textPrimary, paddingRight: 6 }]}
                            numberOfLines={1}
                          >
                            {row.studentName}
                          </Text>
                          <Text style={[styles.tdMuted, { width: 62, color: tokens.textMuted }]}>
                            {row.rollNumber}
                          </Text>
                          <View style={{ width: 76 }}>
                            <View
                              style={[
                                styles.marksChip,
                                {
                                  backgroundColor:
                                    row.result === "FAILED"
                                      ? tokens.pinkTintBg
                                      : tokens.lavenderBg,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.marksChipText,
                                  {
                                    color:
                                      row.result === "FAILED"
                                        ? tokens.pinkTintText
                                        : tokens.primary,
                                  },
                                ]}
                              >
                                {row.marksObtained ?? "—"}
                              </Text>
                            </View>
                          </View>
                          <Text style={[styles.tdMuted, { width: 46, color: tokens.textPrimary }]}>
                            {row.percentage !== null ? `${row.percentage}%` : "—"}
                          </Text>
                          <View style={{ width: 48 }}>{renderGradePill(row.grade)}</View>
                          <View style={{ width: 74, alignItems: "flex-end" }}>
                            {row.result === "PASSED" ? (
                              <View style={[styles.countChip, { backgroundColor: tokens.successTintBg }]}>
                                <Text style={[styles.countChipText, { color: tokens.successTintText }]}>
                                  Passed
                                </Text>
                              </View>
                            ) : row.result === "FAILED" ? (
                              <View style={[styles.countChip, { backgroundColor: tokens.pinkTintBg }]}>
                                <Text style={[styles.countChipText, { color: tokens.pinkTintText }]}>
                                  Failed
                                </Text>
                              </View>
                            ) : (
                              <View style={[styles.countChip, { backgroundColor: tokens.warningTintBg }]}>
                                <Text style={[styles.countChipText, { color: tokens.warningTintText }]}>
                                  {row.result === "NOT_ATTEMPTED" ? "Missed" : "Pending"}
                                </Text>
                              </View>
                            )}
                          </View>
                        </Pressable>
                      ))}
                    </View>
                  </ScrollView>

                  {totalFiltered > 0 ? (
                    <View style={[styles.paginationFooter, { borderTopColor: subtleBorder }]}>
                      <Text style={[styles.bodySm, { color: tokens.textMuted }]}>
                        Showing {startIndex + 1}–{Math.min(startIndex + pageSize, totalFiltered)}{" "}
                        of {totalFiltered}
                      </Text>
                      <View style={styles.paginationControls}>
                        <Pressable
                          disabled={page <= 1}
                          onPress={() => setPage((p) => Math.max(1, p - 1))}
                          style={[
                            styles.pageBtn,
                            webNoOutline,
                            {
                              backgroundColor: subSurfaceBg,
                              borderColor: subtleBorder,
                              opacity: page <= 1 ? 0.4 : 1,
                            },
                          ]}
                        >
                          <ChevronLeft size={15} color={tokens.textPrimary} />
                        </Pressable>
                        <Text style={[styles.pageLabel, { color: tokens.textPrimary }]}>
                          {page} / {totalPages}
                        </Text>
                        <Pressable
                          disabled={page >= totalPages}
                          onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                          style={[
                            styles.pageBtn,
                            webNoOutline,
                            {
                              backgroundColor: subSurfaceBg,
                              borderColor: subtleBorder,
                              opacity: page >= totalPages ? 0.4 : 1,
                            },
                          ]}
                        >
                          <ChevronRight size={15} color={tokens.textPrimary} />
                        </Pressable>
                      </View>
                    </View>
                  ) : null}
                </View>
              </>
            )}
          </Animated.View>

          {/* Bottom Action Buttons */}
          <StaggeredSection index={2}>
            <View style={styles.bottomActionsGrid}>
              <AnimatedScaleTile
                onPress={() => router.push("/(driver)/teacher-exams" as Href)}
                containerStyle={{ flex: 1 }}
                style={[
                  styles.bottomBackBtn,
                  { backgroundColor: surfaceCardBg, borderColor: tokens.primary },
                ]}
              >
                <ArrowLeft size={16} color={tokens.primary} />
                <Text style={[styles.bottomBackText, { color: tokens.primary }]} numberOfLines={1}>
                  Back to Exam
                </Text>
              </AnimatedScaleTile>

              <AnimatedScaleTile
                onPress={() => {
                  if (!selectedExam) {
                    setToast({ ok: false, text: "No exam available to publish." });
                    return;
                  }
                  setPublishModalOpen(true);
                }}
                containerStyle={{ flex: 1 }}
                style={{ width: "100%", opacity: selectedExam ? 1 : 0.55 }}
              >
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.bottomEvalBtn}
                >
                  <Check size={16} color="#FFFFFF" />
                  <Text style={styles.bottomEvalText} numberOfLines={1}>
                    {workspace?.resultsPublished ? "Results Published" : "Publish Results"}
                  </Text>
                </LinearGradient>
              </AnimatedScaleTile>
            </View>
          </StaggeredSection>
        </View>
      </ScreenScaffold>

      {toast ? (
        <View pointerEvents="none" style={styles.floatingToastWrap}>
          <View
            style={[
              styles.toastBanner,
              {
                backgroundColor: toast.ok ? tokens.successTintBg : tokens.pinkTintBg,
                borderColor: toast.ok ? tokens.success : tokens.pink,
              },
            ]}
          >
            {toast.ok ? (
              <CheckCircle2 size={16} color={tokens.success} />
            ) : (
              <XCircle size={16} color={tokens.pink} />
            )}
            <Text
              style={[
                styles.toastText,
                { color: toast.ok ? tokens.successTintText : tokens.pinkTintText },
              ]}
            >
              {toast.text}
            </Text>
          </View>
        </View>
      ) : null}

      {/* Exam Switcher Modal */}
      <Modal
        visible={examPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setExamPickerOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setExamPickerOpen(false)}>
          <Pressable
            onPress={() => {}}
            style={[styles.modalCard, { backgroundColor: surfaceCardBg, borderColor: subtleBorder }]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: subtleBorder }]}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Select Exam</Text>
              <Pressable
                onPress={() => setExamPickerOpen(false)}
                style={[styles.closeCircle, webNoOutline, { backgroundColor: subSurfaceBg }]}
              >
                <X size={16} color={tokens.textMuted} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 340 }}>
              <View style={{ gap: 8, paddingTop: 10 }}>
                {availableExams.map((ex) => {
                  const isCurrent = selectedExam?.id === ex.id && selectedExam?.source === ex.source;
                  return (
                    <Pressable
                      key={`${ex.source}:${ex.id}`}
                      onPress={() => {
                        setSelectedExamId(ex.id);
                        setSelectedExamSource(ex.source);
                        setPage(1);
                        setExamPickerOpen(false);
                      }}
                      style={[
                        styles.examOptionCard,
                        webNoOutline,
                        {
                          backgroundColor: isCurrent ? tokens.lavenderBg : subSurfaceBg,
                          borderColor: isCurrent ? tokens.primary : subtleBorder,
                        },
                      ]}
                    >
                      <Text style={[styles.tdName, { color: tokens.textPrimary }]}>{ex.title}</Text>
                      <Text style={[styles.bodySm, { color: tokens.textMuted }]}>
                        {ex.subjectName} · {formatClassLabel(ex.className, ex.sectionName)} ·{" "}
                        {ex.examType}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Individual Student Evaluation Workspace Modal */}
      <Modal
        visible={evalRow !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setEvalRow(null)}
      >
        <Pressable
          style={[styles.modalBackdrop, { justifyContent: "flex-end", paddingHorizontal: 10 }]}
          onPress={() => setEvalRow(null)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.wsModalCard,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            {evalRow ? (
              <>
                <LinearGradient
                  colors={["#4920B8", "#7028E4"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.wsModalHeader}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                    <View style={styles.wsAvatarCircle}>
                      <Text style={styles.wsAvatarText}>{getInitials(evalRow.studentName)}</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.wsTitle} numberOfLines={1}>
                        {evalRow.studentName}
                      </Text>
                      <Text style={styles.wsSub} numberOfLines={1}>
                        Roll {evalRow.rollNumber} · {formatClassLabel(evalRow.className, evalRow.sectionName)} ·{" "}
                        {selectedExam?.subjectName}
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => setEvalRow(null)}
                    style={[styles.wsCloseBtn, webNoOutline]}
                  >
                    <X size={16} color="#FFFFFF" />
                  </Pressable>
                </LinearGradient>

                {/* Live Total Score Bar */}
                <View
                  style={[
                    styles.wsScoreBar,
                    { backgroundColor: tokens.lavenderBg, borderBottomColor: subtleBorder },
                  ]}
                >
                  <Text style={[styles.tdName, { color: tokens.textPrimary }]}>
                    Total Obtained Marks
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Pressable
                      onPress={() => setIsAbsentDraft((p) => !p)}
                      style={[
                        styles.absentToggle,
                        webNoOutline,
                        {
                          backgroundColor: isAbsentDraft ? tokens.pinkTintBg : surfaceCardBg,
                          borderColor: isAbsentDraft ? tokens.pink : subtleBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterPillText,
                          { color: isAbsentDraft ? tokens.pinkTintText : tokens.textMuted },
                        ]}
                      >
                        {isAbsentDraft ? "Absent" : "Mark Absent"}
                      </Text>
                    </Pressable>
                    <Text style={[styles.wsTotalText, { color: tokens.primary }]}>
                      {liveModalTotal} / {evalRow.totalMarks}
                    </Text>
                  </View>
                </View>

                <ScrollView style={{ maxHeight: 330, padding: 14 }}>
                  <View style={{ gap: 10 }}>
                    {evalRow.questions.map((q, idx) => (
                      <View
                        key={q.questionId}
                        style={[
                          styles.wsQuestionCard,
                          { backgroundColor: subSurfaceBg, borderColor: subtleBorder },
                        ]}
                      >
                        <View style={styles.cardHeaderBetween}>
                          <View style={[styles.countChip, { backgroundColor: tokens.lavenderBg }]}>
                            <Text style={[styles.countChipText, { color: tokens.primary }]}>
                              {q.questionType}
                              {q.isObjective ? " (Auto)" : ""}
                            </Text>
                          </View>
                          <Text style={[styles.bodySm, { color: tokens.textMuted }]}>
                            Max: {q.maxMarks}
                          </Text>
                        </View>
                        <Text style={[styles.tdName, { color: tokens.textPrimary }]}>
                          Q{idx + 1}. {q.prompt}
                        </Text>
                        <Text style={[styles.bodySm, { color: tokens.textMuted, marginTop: 4 }]}>
                          Student: {isAbsentDraft ? "Absent / Not attempted" : q.studentResponse || "—"}
                        </Text>
                        {q.answerKey ? (
                          <Text style={[styles.bodySm, { color: tokens.success, marginTop: 2 }]}>
                            Key: {q.answerKey}
                          </Text>
                        ) : null}

                        <View style={styles.wsAwardRow}>
                          <Text style={[styles.tdName, { color: tokens.textPrimary }]}>
                            Marks Awarded
                          </Text>
                          <TextInput
                            editable={!isAbsentDraft}
                            keyboardType="numeric"
                            value={isAbsentDraft ? "0" : qMarksDraft[q.questionId] ?? "0"}
                            onChangeText={(txt) => {
                              const cleaned = txt.replace(/[^0-9.]/g, "");
                              setQMarksDraft((prev) => ({
                                ...prev,
                                [q.questionId]: cleaned,
                              }));
                            }}
                            style={[
                              styles.wsMarkInput,
                              webNoOutline,
                              {
                                backgroundColor: surfaceCardBg,
                                borderColor: subtleBorder,
                                color: tokens.textPrimary,
                              },
                            ]}
                          />
                        </View>
                      </View>
                    ))}
                  </View>
                </ScrollView>

                <View style={{ paddingHorizontal: 14, paddingBottom: 10 }}>
                  <Text style={[styles.bodySm, { color: tokens.textMuted, marginBottom: 4 }]}>
                    Teacher Feedback
                  </Text>
                  <TextInput
                    value={feedbackDraft}
                    onChangeText={setFeedbackDraft}
                    placeholder="Add overall remarks for the student..."
                    placeholderTextColor={tokens.textMuted}
                    style={[
                      styles.feedbackInput,
                      webNoOutline,
                      {
                        backgroundColor: subSurfaceBg,
                        borderColor: subtleBorder,
                        color: tokens.textPrimary,
                      },
                    ]}
                  />
                </View>

                <View style={[styles.wsFooter, { borderTopColor: subtleBorder, backgroundColor: subSurfaceBg }]}>
                  <Pressable
                    disabled={savingEval}
                    onPress={() => void handleSaveStudentEvaluation(true)}
                    style={[
                      styles.modalCloseBtn,
                      webNoOutline,
                      { flex: 1, alignItems: "center", borderColor: tokens.primary },
                    ]}
                  >
                    <Text style={[styles.filterPillText, { color: tokens.primary }]}>
                      Save Draft
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={savingEval}
                    onPress={() => void handleSaveStudentEvaluation(false)}
                    style={[{ flex: 1 }, webNoOutline]}
                  >
                    <LinearGradient
                      colors={ACTIVE_GRADIENT}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={[styles.modalEvalBtn, { alignItems: "center" }]}
                    >
                      <Text style={styles.modalEvalText}>
                        {savingEval ? "Saving..." : "Submit Evaluation"}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                </View>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Publish Confirmation Modal */}
      <Modal
        visible={publishModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPublishModalOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setPublishModalOpen(false)}>
          <Pressable
            onPress={() => {}}
            style={[styles.modalCard, { backgroundColor: surfaceCardBg, borderColor: subtleBorder }]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 }}>
              <View style={[styles.emptyIconCircle, { backgroundColor: tokens.lavenderBg, width: 36, height: 36 }]}>
                <Upload size={17} color={tokens.primary} />
              </View>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Publish Exam Results?
              </Text>
            </View>
            <Text style={[styles.bodySm, { color: tokens.textMuted, marginBottom: 14 }]}>
              {overview.pendingCount > 0
                ? `${overview.pendingCount} pending evaluation(s) remain. You can review pending students first or publish currently evaluated results now.`
                : `All ${overview.evaluatedCount} attempted submissions are evaluated. Publish results to students and parents now?`}
            </Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {overview.pendingCount > 0 ? (
                <Pressable
                  onPress={() => {
                    setPublishModalOpen(false);
                    setActiveTab("evaluate");
                    setStatusFilter("PENDING");
                    setPage(1);
                  }}
                  style={[
                    styles.modalCloseBtn,
                    webNoOutline,
                    { flex: 1, alignItems: "center", justifyContent: "center", borderColor: tokens.primary },
                  ]}
                >
                  <Text style={[styles.filterPillText, { color: tokens.primary }]}>
                    Review Pending
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => setPublishModalOpen(false)}
                  style={[
                    styles.modalCloseBtn,
                    webNoOutline,
                    { flex: 1, alignItems: "center", justifyContent: "center", borderColor: subtleBorder },
                  ]}
                >
                  <Text style={[styles.filterPillText, { color: tokens.textPrimary }]}>Cancel</Text>
                </Pressable>
              )}
              <Pressable
                disabled={publishing || !selectedExam}
                onPress={() => void handlePublishResults(overview.pendingCount > 0)}
                style={[
                  { flex: 1, opacity: publishing || !selectedExam ? 0.5 : 1 },
                  webNoOutline,
                ]}
              >
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.modalEvalBtn, { alignItems: "center", justifyContent: "center" }]}
                >
                  <Text style={styles.modalEvalText}>
                    {publishing
                      ? "Publishing..."
                      : overview.pendingCount > 0
                        ? "Publish Anyway"
                        : "Confirm Publish"}
                  </Text>
                </LinearGradient>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  heroSwitchChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.2)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
  },
  heroSwitchText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  floatingToastWrap: {
    position: "absolute",
    top: 76,
    left: 16,
    right: 16,
    zIndex: 80,
    alignItems: "center",
  },
  toastBanner: {
    width: "100%",
    maxWidth: 480,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.card,
    paddingHorizontal: 12,
    paddingVertical: 10,
    shadowColor: "#17172E",
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  toastText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  examInfoCard: {
    minHeight: 86,
  },
  listLoadingReserve: {
    minHeight: 276,
    gap: 8,
    paddingTop: 6,
  },
  listPlaceholderRow: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
  },
  examInfoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  examInfoIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  examTitleTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  examTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 20,
  },
  examStatusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  examStatusBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  examChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 8,
  },
  infoChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  infoChipText: {
    fontSize: 11,
    fontWeight: "600",
  },
  tabBarCard: {
    flexDirection: "row",
    gap: 4,
    padding: 5,
    borderRadius: 20,
    borderWidth: 1,
  },
  tabPillActive: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 14,
  },
  tabPillActiveText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  tabPillIdle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 14,
  },
  tabPillIdleText: {
    fontSize: 11,
    fontWeight: "700",
  },
  cardHeaderBetween: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 10,
  },
  rowIconTitle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  bodySm: {
    fontSize: 12,
    fontWeight: "500",
  },
  pctPill: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  pctPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  overviewBody: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  ringContainer: {
    width: 94,
    height: 94,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
  },
  ringCenterText: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  ringPctValue: {
    fontSize: 15,
    fontWeight: "800",
  },
  ringSubLabel: {
    fontSize: 10,
    fontWeight: "600",
  },
  statGrid4: {
    flex: 1,
    flexDirection: "row",
    gap: 6,
  },
  statTile: {
    flex: 1,
    minHeight: 74,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  reportMetricCard: {
    flex: 1,
    minHeight: 82,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  statNum: {
    fontSize: 15,
    fontWeight: "800",
    marginTop: 4,
  },
  statLbl: {
    fontSize: 10,
    fontWeight: "600",
    textAlign: "center",
    marginTop: 2,
  },
  pctTag: {
    fontSize: 11,
    fontWeight: "700",
    marginTop: 1,
  },
  progressStrip: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
  },
  marksGrid2: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  markStatBox: {
    width: "48%",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    padding: 10,
  },
  markStatIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  markStatVal: {
    fontSize: 15,
    fontWeight: "800",
  },
  searchInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 12,
    paddingVertical: 2,
  },
  filterIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  filterPillsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 10,
  },
  filterPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  filterPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  advPanel: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    gap: 8,
    marginBottom: 10,
  },
  sortRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  sortChip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  bulkBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 8,
    borderTopWidth: 1,
  },
  selectPageBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  checkSquare: {
    width: 17,
    height: 17,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  bulkActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  dropdownMenu: {
    position: "absolute",
    width: 205,
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    zIndex: 50,
    shadowColor: "#17172E",
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  dropdownItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  dropdownItemText: {
    fontSize: 12,
    fontWeight: "600",
  },
  tableHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  thCell: {
    fontSize: 11,
    fontWeight: "700",
  },
  tableBodyRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  tdSerial: {
    fontSize: 12,
    fontWeight: "600",
  },
  studentNameCell: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingRight: 6,
  },
  avatarBadge: {
    width: 28,
    height: 28,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    fontSize: 10,
    fontWeight: "800",
  },
  tdName: {
    fontSize: 12,
    fontWeight: "700",
  },
  tdMuted: {
    fontSize: 12,
    fontWeight: "500",
    paddingRight: 6,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  marksChip: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  marksChipText: {
    fontSize: 11,
    fontWeight: "700",
  },
  gradePill: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  gradePillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  rowActionBtn: {
    width: 34,
    height: 28,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyBox: {
    paddingVertical: 22,
    alignItems: "center",
    gap: 6,
  },
  emptyIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  paginationFooter: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  paginationControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pageBtn: {
    width: 28,
    height: 28,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pageLabel: {
    fontSize: 12,
    fontWeight: "700",
    paddingHorizontal: 4,
  },
  downloadPillSm: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  downloadBtnText: {
    fontSize: 11,
    fontWeight: "700",
  },
  analyticsBox: {
    marginTop: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  legendRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  legendLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 999,
  },
  legendText: {
    fontSize: 12,
    fontWeight: "600",
  },
  legendVal: {
    fontSize: 12,
    fontWeight: "700",
  },
  insightsBox: {
    marginTop: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    gap: 6,
  },
  insightRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  countChip: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  countChipText: {
    fontSize: 11,
    fontWeight: "700",
  },
  subjectSummaryBox: {
    borderRadius: 14,
    borderWidth: 1,
  },
  subjectPerfRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  trendBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
  },
  bottomActionsGrid: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 4,
  },
  bottomBackBtn: {
    width: "100%",
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1.5,
    paddingHorizontal: 12,
  },
  bottomBackText: {
    fontSize: 13,
    fontWeight: "700",
  },
  bottomEvalBtn: {
    width: "100%",
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
  },
  bottomEvalText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  modalCard: {
    width: "100%",
    maxWidth: 400,
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  closeCircle: {
    width: 32,
    height: 32,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  examOptionCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 3,
  },
  wsModalCard: {
    width: "100%",
    maxWidth: 420,
    borderRadius: 24,
    borderWidth: 1,
    overflow: "hidden",
  },
  wsModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  wsAvatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.22)",
    alignItems: "center",
    justifyContent: "center",
  },
  wsAvatarText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  wsTitle: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  wsSub: {
    color: "rgba(255,255,255,0.88)",
    fontSize: 11,
    fontWeight: "500",
  },
  wsCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  wsScoreBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  absentToggle: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  wsTotalText: {
    fontSize: 15,
    fontWeight: "800",
  },
  wsQuestionCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  wsAwardRow: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  wsMarkInput: {
    width: 78,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    textAlign: "right",
    fontSize: 13,
    fontWeight: "700",
  },
  feedbackInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 12,
  },
  wsFooter: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
    borderTopWidth: 1,
  },
  modalCloseBtn: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  modalEvalBtn: {
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  modalEvalText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
});
