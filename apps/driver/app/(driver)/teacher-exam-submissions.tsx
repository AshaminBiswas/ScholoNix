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
import Svg, { Circle } from "react-native-svg";
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  FolderArchive,
  GraduationCap,
  Layers,
  Mail,
  MailCheck,
  Search,
  Send,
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
  type ExamSubmissionExportFormat,
  type ExamSubmissionSource,
  type ExamSubmissionStatus,
  type ExamSubmissionStudentRow,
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

type SubmissionTab = "submissions" | "reports";
type ExportMenuSource = "overview" | "reportsTop" | "reportsTable" | null;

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

export default function TeacherExamSubmissionsScreen() {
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

  const [activeTab, setActiveTab] = useState<SubmissionTab>(
    params.tab === "reports" ? "reports" : "submissions",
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
  const [statusFilter, setStatusFilter] = useState<"all" | ExamSubmissionStatus>("all");
  const [filterBarOpen, setFilterBarOpen] = useState(false);
  const [reportDateFilter, setReportDateFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const pageSize = 5;

  const [examPickerOpen, setExamPickerOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState<ExportMenuSource>(null);
  const [selectedStudentRow, setSelectedStudentRow] = useState<ExamSubmissionStudentRow | null>(null);
  const [modalMode, setModalMode] = useState<"answers" | "details">("answers");

  const [busyStudentId, setBusyStudentId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const tabMotion = useSmoothKeyTransition(activeTab, 8);

  useEffect(() => {
    if (params.examId) setSelectedExamId(params.examId.trim());
    if (params.examSource === "mock" || params.examSource === "paper") {
      setSelectedExamSource(params.examSource);
    }
    if (params.tab === "submissions" || params.tab === "reports") {
      setActiveTab(params.tab);
    }
  }, [params.examId, params.examSource, params.tab]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const {
    data: workspace,
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useQuery({
    queryKey: [
      "teacher-exam-submissions",
      token,
      selectedExamId ?? "default",
      selectedExamSource ?? "auto",
      searchQuery,
      statusFilter,
      activeTab === "reports" ? reportDateFilter : "all",
      page,
      pageSize,
    ],
    enabled: Boolean(token) && staffMode === "TEACHER",
    placeholderData: (previousData) => previousData,
    queryFn: () =>
      getClient().getExamSubmissions({
        examId: selectedExamId,
        examSource: selectedExamSource,
        search: searchQuery.trim() || undefined,
        status: statusFilter,
        dateFilter: activeTab === "reports" && reportDateFilter !== "all" ? reportDateFilter : undefined,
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
  const summary = workspace?.summary ?? {
    totalStudents: 0,
    submittedCount: 0,
    pendingCount: 0,
    notAttemptedCount: 0,
    submittedPct: 0,
    pendingPct: 0,
    notAttemptedPct: 0,
    averageTimeMinutes: 0,
  };
  const rows = useMemo(() => workspace?.rows ?? [], [workspace?.rows]);
  const trend = workspace?.trend ?? [];
  const classBreakdown = workspace?.classBreakdown ?? [];

  const surfaceCardBg = isDark ? tokens.surfaceCard : "#FFFFFF";
  const subtleBorder = isDark ? tokens.surfaceBorder : "#E5E7F5";
  const subSurfaceBg = isDark ? tokens.surfaceElevated : "#F7F8FF";

  const ringRadius = 39;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.min(100, Math.max(0, summary.submittedPct)) / 100);

  const uniqueDates = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      if (r.submittedAt) set.add(r.submittedAt.slice(0, 10));
    }
    if (selectedExam?.scheduledDate) set.add(selectedExam.scheduledDate.slice(0, 10));
    return Array.from(set);
  }, [rows, selectedExam?.scheduledDate]);

  const handleSendReminder = async (student: ExamSubmissionStudentRow) => {
    if (!selectedExam) return;
    if (!isOnline) {
      setToast({ ok: false, text: "Connect to internet to send student reminders." });
      return;
    }
    setBusyStudentId(student.studentId);
    try {
      await getClient().mutateExamSubmission({
        action: "SEND_REMINDER",
        examId: selectedExam.id,
        examSource: selectedExam.source,
        studentId: student.studentId,
      });
      await queryClient.invalidateQueries({ queryKey: ["teacher-exam-submissions"] });
      setToast({
        ok: true,
        text: `Reminder sent to ${student.studentName} (Roll ${student.rollNumber})`,
      });
    } catch (err) {
      setToast({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to send reminder.",
      });
    } finally {
      setBusyStudentId(null);
    }
  };

  const handleBulkRemind = async () => {
    if (!selectedExam) return;
    if (!isOnline) {
      setToast({ ok: false, text: "Connect to internet to send bulk reminders." });
      return;
    }
    setBulkBusy(true);
    try {
      const res = await getClient().mutateExamSubmission({
        action: "BULK_SEND_REMINDERS",
        examId: selectedExam.id,
        examSource: selectedExam.source,
        statuses: ["PENDING", "NOT_ATTEMPTED"],
      });
      await queryClient.invalidateQueries({ queryKey: ["teacher-exam-submissions"] });
      const sentCount = Number(res.sentCount ?? 0);
      setToast({
        ok: true,
        text:
          sentCount > 0
            ? `Sent reminder to ${sentCount} pending student(s).`
            : "All students have already submitted.",
      });
    } catch (err) {
      setToast({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to send bulk reminders.",
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleUpdateStudentStatus = async (
    student: ExamSubmissionStudentRow,
    nextStatus: ExamSubmissionStatus,
  ) => {
    if (!selectedExam) return;
    setUpdatingStatus(true);
    try {
      await getClient().mutateExamSubmission({
        action: "UPDATE_SUBMISSION_STATUS",
        examId: selectedExam.id,
        examSource: selectedExam.source,
        studentId: student.studentId,
        status: nextStatus,
      });
      setSelectedStudentRow((prev) =>
        prev ? { ...prev, status: nextStatus } : null,
      );
      await queryClient.invalidateQueries({ queryKey: ["teacher-exam-submissions"] });
      setToast({
        ok: true,
        text: `Updated ${student.studentName} to ${nextStatus.replace("_", " ")}`,
      });
    } catch (err) {
      setToast({
        ok: false,
        text: err instanceof Error ? err.message : "Could not update submission status.",
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleExport = async (format: ExamSubmissionExportFormat) => {
    setExportMenuOpen(null);
    if (!selectedExam) return;
    setExportBusy(true);
    try {
      const exported = await getClient().downloadExamSubmissionReport({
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
              ? `${selectedExam.title} Report — Total: ${summary.totalStudents}, Submitted: ${summary.submittedCount} (${summary.submittedPct}%), Pending: ${summary.pendingCount}`
              : exported.content,
        });
      }

      const labels: Record<ExamSubmissionExportFormat, string> = {
        pdf: "Generated printable PDF submission report",
        excel: "Exported Excel (.csv) submission report",
        student: "Downloaded Student-wise report",
        class: "Downloaded Class-wise report",
        answers: "Exported all student answer sheets",
      };
      setToast({ ok: true, text: labels[format] });
    } catch (err) {
      setToast({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to export submission report.",
      });
    } finally {
      setExportBusy(false);
    }
  };

  const renderStatusPill = (status: ExamSubmissionStatus) => {
    if (status === "SUBMITTED") {
      return (
        <View style={[styles.statusPill, { backgroundColor: tokens.successTintBg }]}>
          <Check size={11} color={tokens.success} />
          <Text style={[styles.statusPillText, { color: tokens.successTintText }]}>Submitted</Text>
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

  const renderExportDropdown = (
    source: Exclude<ExportMenuSource, null>,
    options: Array<{ format: ExamSubmissionExportFormat; label: string; color: string; icon: "pdf" | "csv" | "student" | "class" | "answers" }>,
    positionStyle?: Record<string, number>,
  ) => {
    if (exportMenuOpen !== source) return null;
    return (
      <View
        style={[
          styles.dropdownMenu,
          {
            backgroundColor: surfaceCardBg,
            borderColor: subtleBorder,
          },
          positionStyle,
        ]}
      >
        {options.map((opt) => (
          <Pressable
            key={opt.format}
            onPress={() => void handleExport(opt.format)}
            style={({ pressed }) => [
              styles.dropdownItem,
              webNoOutline,
              {
                backgroundColor: pressed ? tokens.lavenderBg : "transparent",
              },
            ]}
          >
            {opt.icon === "pdf" ? (
              <FileText size={16} color={opt.color} />
            ) : opt.icon === "csv" ? (
              <FileSpreadsheet size={16} color={opt.color} />
            ) : opt.icon === "student" ? (
              <Users size={16} color={opt.color} />
            ) : opt.icon === "class" ? (
              <GraduationCap size={16} color={opt.color} />
            ) : (
              <FolderArchive size={16} color={opt.color} />
            )}
            <Text style={[styles.dropdownItemText, { color: tokens.textPrimary }]}>
              {opt.label}
            </Text>
          </Pressable>
        ))}
      </View>
    );
  };

  const hero = (
    <TeacherPageHeroHeader
      title="Submission"
      subtitle="View and manage student exam submissions"
      icon={<ClipboardCheck size={20} color="#FFFFFF" />}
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

  const goToEvaluate = () => {
    const qs = selectedExam
      ? `?examId=${encodeURIComponent(selectedExam.id)}&examSource=${selectedExam.source}`
      : "";
    router.push(`/(driver)/teacher-exam-evaluation${qs}` as Href);
  };

  const startRowIndex = (page - 1) * pageSize;
  const totalFiltered = workspace?.totalFiltered ?? 0;
  const totalPages = workspace?.totalPages ?? 1;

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
              message={error instanceof Error ? error.message : "Failed to load exam submissions."}
              onRetry={() => void refetch()}
            />
          ) : null}

          {/* Exam Information Card */}
          <StaggeredSection index={0}>
            <View
              style={[
                styles.card,
                styles.examInfoCard,
                {
                  backgroundColor: surfaceCardBg,
                  borderColor: subtleBorder,
                },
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
                    <Text
                      style={[styles.examTitle, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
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
                              selectedExam.status === "COMPLETED"
                                ? tokens.success
                                : selectedExam.status === "DRAFT"
                                  ? tokens.warning
                                  : tokens.primary,
                          },
                        ]}
                      >
                        <Check size={11} color="#FFFFFF" />
                        <Text style={styles.examStatusBadgeText}>
                          {selectedExam.status === "COMPLETED"
                            ? "Completed"
                            : selectedExam.status === "DRAFT"
                              ? "Draft"
                              : "Published"}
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
                  ) : (
                    <Text style={[styles.bodySm, { color: tokens.textMuted, marginTop: 8 }]}>
                      Create or schedule an exam to track student submissions and reports.
                    </Text>
                  )}
                </View>
              </View>
            </View>
          </StaggeredSection>

          {/* Two-Tab Navigation (Submissions | Reports) */}
          <StaggeredSection index={1}>
            <View
              style={[
                styles.tabBarCard,
                {
                  backgroundColor: surfaceCardBg,
                  borderColor: subtleBorder,
                },
              ]}
            >
              {(["submissions", "reports"] as const).map((tabKey) => {
                const active = activeTab === tabKey;
                const label = tabKey === "submissions" ? "Submissions" : "Reports";
                return (
                  <Pressable
                    key={tabKey}
                    onPress={() => {
                      setExportMenuOpen(null);
                      setActiveTab(tabKey);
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
                        {tabKey === "submissions" ? (
                          <Send size={15} color="#FFFFFF" />
                        ) : (
                          <Clock size={15} color="#FFFFFF" />
                        )}
                        <Text style={styles.tabPillActiveText}>{label}</Text>
                      </LinearGradient>
                    ) : (
                      <View style={styles.tabPillIdle}>
                        {tabKey === "submissions" ? (
                          <Send size={15} color={tokens.primary} />
                        ) : (
                          <Clock size={15} color={tokens.textMuted} />
                        )}
                        <Text style={[styles.tabPillIdleText, { color: tokens.textPrimary }]}>
                          {label}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </StaggeredSection>

          <Animated.View style={[{ gap: SPACING.md }, tabMotion]}>
            {activeTab === "submissions" ? (
              <>
                {/* TAB 1: Submission Overview Card */}
                <View
                  style={[
                    styles.card,
                    { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                  ]}
                >
                  <View style={styles.cardHeaderBetween}>
                    <View style={styles.rowIconTitle}>
                      <BarChart3 size={18} color={tokens.primary} />
                      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        Submission Overview
                      </Text>
                    </View>
                    <View style={[styles.endPill, { backgroundColor: tokens.lavenderBg }]}>
                      <Clock size={12} color={tokens.primary} />
                      <Text style={[styles.endPillText, { color: tokens.primary }]}>
                        {selectedExam?.acceptingSubmissions ? "Accepting" : "Submission Ended"}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.overviewBody,
                      isCompact && { flexDirection: "column", alignItems: "stretch" },
                    ]}
                  >
                    {/* SVG Progress Ring */}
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
                          strokeDasharray={`${ringCircumference}`}
                          strokeDashoffset={ringOffset}
                          transform="rotate(-90 48 48)"
                        />
                      </Svg>
                      <View style={styles.ringCenterText}>
                        <Text style={[styles.ringPctValue, { color: tokens.textPrimary }]}>
                          {summary.submittedPct}%
                        </Text>
                        <Text style={[styles.ringSubLabel, { color: tokens.textMuted }]}>
                          Submitted
                        </Text>
                      </View>
                    </View>

                    {/* 4 Stat Tiles */}
                    <View style={styles.statGrid4}>
                      <View style={[styles.statTile, { backgroundColor: tokens.successTintBg }]}>
                        <Users size={15} color={tokens.success} />
                        <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                          {summary.totalStudents}
                        </Text>
                        <Text style={[styles.statLbl, { color: tokens.textMuted }]} numberOfLines={2}>
                          Total Students
                        </Text>
                      </View>
                      <View style={[styles.statTile, { backgroundColor: tokens.lavenderBg }]}>
                        <CheckCircle2 size={15} color={tokens.primary} />
                        <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                          {summary.submittedCount}
                        </Text>
                        <Text style={[styles.statLbl, { color: tokens.textMuted }]} numberOfLines={2}>
                          Submitted
                        </Text>
                      </View>
                      <View style={[styles.statTile, { backgroundColor: tokens.warningTintBg }]}>
                        <Clock size={15} color={tokens.warning} />
                        <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                          {summary.pendingCount}
                        </Text>
                        <Text style={[styles.statLbl, { color: tokens.textMuted }]} numberOfLines={2}>
                          Pending
                        </Text>
                      </View>
                      <View style={[styles.statTile, { backgroundColor: tokens.pinkTintBg }]}>
                        <XCircle size={15} color={tokens.pink} />
                        <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                          {summary.notAttemptedCount}
                        </Text>
                        <Text style={[styles.statLbl, { color: tokens.textMuted }]} numberOfLines={2}>
                          Not Attempted
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>

                {/* TAB 1: Submission List Card */}
                <View
                  style={[
                    styles.card,
                    { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                  ]}
                >
                  <View style={styles.listHeaderRow}>
                    <View style={styles.rowIconTitle}>
                      <Users size={18} color={tokens.primary} />
                      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        Submission List ({summary.totalStudents})
                      </Text>
                    </View>

                    {summary.pendingCount + summary.notAttemptedCount > 0 ? (
                      <Pressable
                        onPress={() => void handleBulkRemind()}
                        disabled={bulkBusy}
                        style={({ pressed }) => [
                          styles.bulkRemindBtn,
                          webNoOutline,
                          {
                            backgroundColor: tokens.lavenderBg,
                            borderColor: subtleBorder,
                            opacity: bulkBusy ? 0.6 : pressed ? 0.85 : 1,
                          },
                        ]}
                      >
                        <Mail size={13} color={tokens.primary} />
                        <Text style={[styles.bulkRemindText, { color: tokens.primary }]}>
                          {bulkBusy ? "Sending..." : "Remind Pending"}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>

                  <View style={styles.searchRow}>
                    <View
                      style={[
                        styles.searchInputWrap,
                        {
                          backgroundColor: subSurfaceBg,
                          borderColor: subtleBorder,
                        },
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
                    <Pressable
                      onPress={() => setFilterBarOpen((prev) => !prev)}
                      accessibilityRole="button"
                      accessibilityLabel="Filter by submission status"
                      style={[
                        styles.filterIconBtn,
                        webNoOutline,
                        {
                          backgroundColor: filterBarOpen ? tokens.primary : tokens.lavenderBg,
                        },
                      ]}
                    >
                      <Filter size={16} color={filterBarOpen ? "#FFFFFF" : tokens.primary} />
                    </Pressable>
                  </View>

                  {filterBarOpen ? (
                    <View style={[styles.filterBar, { borderBottomColor: subtleBorder }]}>
                      {(
                        [
                          { key: "all", label: `All (${summary.totalStudents})` },
                          { key: "SUBMITTED", label: `Submitted (${summary.submittedCount})` },
                          { key: "PENDING", label: `Pending (${summary.pendingCount})` },
                          { key: "NOT_ATTEMPTED", label: `Not Attempted (${summary.notAttemptedCount})` },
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
                                { color: active ? "#FFFFFF" : tokens.textMuted },
                              ]}
                            >
                              {pill.label}
                            </Text>
                          </Pressable>
                        );
                      })}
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
                        {selectedExam ? "No matching students found" : "No exam roster available"}
                      </Text>
                      <Text style={[styles.emptySub, { color: tokens.textMuted }]}>
                        {selectedExam
                          ? "Try clearing your search or status filter."
                          : "Create or schedule an exam with enrolled students to view submissions."}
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
                          <Text style={[styles.thCell, { width: 112, color: tokens.textMuted }]}>
                            Status
                          </Text>
                          <Text style={[styles.thCell, { width: 110, color: tokens.textMuted }]}>
                            Submitted On
                          </Text>
                          <Text
                            style={[
                              styles.thCell,
                              { width: 54, textAlign: "right", color: tokens.textMuted },
                            ]}
                          >
                            Action
                          </Text>
                        </View>

                        {rows.map((row, idx) => {
                          const isSubmitted = row.status === "SUBMITTED";
                          const isBusy = busyStudentId === row.studentId;
                          const isReminded = Boolean(row.reminderSentAt);
                          return (
                            <View
                              key={row.id}
                              style={[styles.tableBodyRow, { borderBottomColor: subtleBorder }]}
                            >
                              <Text
                                style={[
                                  styles.tdSerial,
                                  { width: 28, color: tokens.textMuted },
                                ]}
                              >
                                {startRowIndex + idx + 1}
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
                                <Text
                                  style={[styles.tdName, { color: tokens.textPrimary }]}
                                  numberOfLines={1}
                                >
                                  {row.studentName}
                                </Text>
                              </View>
                              <Text
                                style={[styles.tdMuted, { width: 64, color: tokens.textMuted }]}
                              >
                                {row.rollNumber}
                              </Text>
                              <View style={{ width: 112, alignItems: "flex-start" }}>
                                {renderStatusPill(row.status)}
                              </View>
                              <Text
                                style={[styles.tdMuted, { width: 110, color: tokens.textMuted }]}
                                numberOfLines={1}
                              >
                                {row.submittedLabel}
                              </Text>
                              <View style={{ width: 54, alignItems: "flex-end" }}>
                                {isSubmitted ? (
                                  <Pressable
                                    onPress={() => {
                                      setModalMode("answers");
                                      setSelectedStudentRow(row);
                                    }}
                                    accessibilityRole="button"
                                    accessibilityLabel={`View answer sheet for ${row.studentName}`}
                                    style={[
                                      styles.rowActionBtn,
                                      webNoOutline,
                                      {
                                        backgroundColor: subSurfaceBg,
                                        borderColor: subtleBorder,
                                      },
                                    ]}
                                  >
                                    <Eye size={14} color={tokens.primary} />
                                  </Pressable>
                                ) : (
                                  <Pressable
                                    onPress={() => void handleSendReminder(row)}
                                    disabled={isBusy}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Send reminder to ${row.studentName}`}
                                    style={[
                                      styles.rowActionBtn,
                                      webNoOutline,
                                      {
                                        backgroundColor: isReminded
                                          ? tokens.successTintBg
                                          : subSurfaceBg,
                                        borderColor: isReminded ? tokens.success : subtleBorder,
                                        opacity: isBusy ? 0.5 : 1,
                                      },
                                    ]}
                                  >
                                    {isReminded ? (
                                      <MailCheck size={14} color={tokens.success} />
                                    ) : (
                                      <Mail size={14} color={tokens.primary} />
                                    )}
                                  </Pressable>
                                )}
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    </ScrollView>
                  )}

                  {totalFiltered > 0 ? (
                    <View style={[styles.paginationFooter, { borderTopColor: subtleBorder }]}>
                      <Text style={[styles.bodySm, { color: tokens.textMuted }]}>
                        Showing {startRowIndex + 1}–{Math.min(startRowIndex + pageSize, totalFiltered)}{" "}
                        of {totalFiltered}
                      </Text>
                      <View style={styles.paginationControls}>
                        <Pressable
                          disabled={page <= 1}
                          onPress={() => setPage((p) => Math.max(1, p - 1))}
                          accessibilityLabel="Previous page"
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
                          accessibilityLabel="Next page"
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

                {/* TAB 1: Download Submissions Card */}
                <View
                  style={[
                    styles.card,
                    {
                      backgroundColor: surfaceCardBg,
                      borderColor: subtleBorder,
                      zIndex: exportMenuOpen === "overview" ? 30 : 1,
                    },
                  ]}
                >
                  <View style={styles.downloadCardRow}>
                    <LinearGradient
                      colors={ACTIVE_GRADIENT}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.examInfoIcon}
                    >
                      <Download size={20} color="#FFFFFF" />
                    </LinearGradient>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        Download Submissions
                      </Text>
                      <Text style={[styles.bodySm, { color: tokens.textMuted, marginTop: 2 }]}>
                        Get student responses, answer sheets and submission report.
                      </Text>
                    </View>

                    <View style={{ position: "relative" }}>
                      <Pressable
                        onPress={() =>
                          setExportMenuOpen((prev) => (prev === "overview" ? null : "overview"))
                        }
                        disabled={exportBusy || !selectedExam}
                        style={[
                          styles.downloadDropdownBtn,
                          webNoOutline,
                          {
                            backgroundColor: surfaceCardBg,
                            borderColor: tokens.primary,
                            opacity: exportBusy || !selectedExam ? 0.5 : 1,
                          },
                        ]}
                      >
                        <Download size={13} color={tokens.primary} />
                        <Text style={[styles.downloadBtnText, { color: tokens.primary }]}>
                          Download Report
                        </Text>
                        <ChevronDown size={13} color={tokens.primary} />
                      </Pressable>

                      {renderExportDropdown(
                        "overview",
                        [
                          { format: "pdf", label: "Download PDF Report", color: tokens.pink, icon: "pdf" },
                          { format: "excel", label: "Export Excel (.csv)", color: tokens.success, icon: "csv" },
                          { format: "answers", label: "All Answer Sheets", color: tokens.primary, icon: "answers" },
                        ],
                        { bottom: 42, right: 0 },
                      )}
                    </View>
                  </View>
                </View>
              </>
            ) : (
              <>
                {/* TAB 2: Submission Reports & Analytics Card */}
                <View
                  style={[
                    styles.card,
                    {
                      backgroundColor: surfaceCardBg,
                      borderColor: subtleBorder,
                      zIndex: exportMenuOpen === "reportsTop" ? 30 : 1,
                    },
                  ]}
                >
                  <View style={styles.cardHeaderBetween}>
                    <View style={[styles.rowIconTitle, { flex: 1, minWidth: 0 }]}>
                      <BarChart3 size={19} color={tokens.primary} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                          Submission Reports
                        </Text>
                        <Text style={[styles.bodySm, { color: tokens.textMuted }]}>
                          Detailed submission statistics and downloadable reports.
                        </Text>
                      </View>
                    </View>

                    <View style={{ position: "relative" }}>
                      <Pressable
                        onPress={() =>
                          setExportMenuOpen((prev) =>
                            prev === "reportsTop" ? null : "reportsTop",
                          )
                        }
                        disabled={exportBusy || !selectedExam}
                        style={[
                          styles.downloadPillSm,
                          webNoOutline,
                          {
                            backgroundColor: subSurfaceBg,
                            borderColor: subtleBorder,
                            opacity: exportBusy || !selectedExam ? 0.5 : 1,
                          },
                        ]}
                      >
                        <Download size={13} color={tokens.primary} />
                        <Text style={[styles.downloadBtnText, { color: tokens.primary }]}>
                          Download Report
                        </Text>
                        <ChevronDown size={13} color={tokens.primary} />
                      </Pressable>

                      {renderExportDropdown(
                        "reportsTop",
                        [
                          { format: "pdf", label: "PDF Report", color: tokens.pink, icon: "pdf" },
                          { format: "excel", label: "Excel Report (.csv)", color: tokens.success, icon: "csv" },
                          { format: "student", label: "Student-wise Report", color: tokens.primary, icon: "student" },
                          { format: "class", label: "Class-wise Report", color: tokens.electricBlue, icon: "class" },
                        ],
                        { top: 38, right: 0 },
                      )}
                    </View>
                  </View>

                  {/* 4 Summary Metric Cards */}
                  <View style={styles.statGrid4}>
                    <View style={[styles.reportMetricCard, { backgroundColor: tokens.lavenderBg }]}>
                      <Users size={15} color={tokens.primary} />
                      <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                        {summary.totalStudents}
                      </Text>
                      <Text style={[styles.statLbl, { color: tokens.textMuted }]}>
                        Total Students
                      </Text>
                    </View>
                    <View style={[styles.reportMetricCard, { backgroundColor: tokens.successTintBg }]}>
                      <CheckCircle2 size={15} color={tokens.success} />
                      <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                        {summary.submittedCount}
                      </Text>
                      <Text style={[styles.statLbl, { color: tokens.textMuted }]}>Submitted</Text>
                      <Text style={[styles.pctTag, { color: tokens.successTintText }]}>
                        ({summary.submittedPct}%)
                      </Text>
                    </View>
                    <View style={[styles.reportMetricCard, { backgroundColor: tokens.warningTintBg }]}>
                      <Clock size={15} color={tokens.warning} />
                      <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                        {summary.pendingCount}
                      </Text>
                      <Text style={[styles.statLbl, { color: tokens.textMuted }]}>Pending</Text>
                      <Text style={[styles.pctTag, { color: tokens.warningTintText }]}>
                        ({summary.pendingPct}%)
                      </Text>
                    </View>
                    <View style={[styles.reportMetricCard, { backgroundColor: tokens.pinkTintBg }]}>
                      <XCircle size={15} color={tokens.pink} />
                      <Text style={[styles.statNum, { color: tokens.textPrimary }]}>
                        {summary.notAttemptedCount}
                      </Text>
                      <Text style={[styles.statLbl, { color: tokens.textMuted }]}>Not Attempted</Text>
                      <Text style={[styles.pctTag, { color: tokens.pinkTintText }]}>
                        ({summary.notAttemptedPct}%)
                      </Text>
                    </View>
                  </View>

                  {/* Donut Rate + Legend */}
                  <View
                    style={[
                      styles.analyticsBox,
                      { backgroundColor: subSurfaceBg, borderColor: subtleBorder },
                    ]}
                  >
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
                          strokeDasharray={`${ringCircumference}`}
                          strokeDashoffset={ringOffset}
                          transform="rotate(-90 48 48)"
                        />
                      </Svg>
                      <View style={styles.ringCenterText}>
                        <Text style={[styles.ringPctValue, { color: tokens.textPrimary }]}>
                          {summary.submittedPct}%
                        </Text>
                        <Text style={[styles.ringSubLabel, { color: tokens.textMuted }]}>Rate</Text>
                      </View>
                    </View>

                    <View style={{ flex: 1, gap: 8 }}>
                      <View style={styles.legendRow}>
                        <View style={styles.legendLeft}>
                          <View style={[styles.legendDot, { backgroundColor: tokens.success }]} />
                          <Text style={[styles.legendText, { color: tokens.textPrimary }]}>
                            Submitted
                          </Text>
                        </View>
                        <Text style={[styles.legendVal, { color: tokens.textPrimary }]}>
                          {summary.submittedCount} ({summary.submittedPct}%)
                        </Text>
                      </View>
                      <View style={styles.legendRow}>
                        <View style={styles.legendLeft}>
                          <View style={[styles.legendDot, { backgroundColor: tokens.warning }]} />
                          <Text style={[styles.legendText, { color: tokens.textPrimary }]}>
                            Pending
                          </Text>
                        </View>
                        <Text style={[styles.legendVal, { color: tokens.textPrimary }]}>
                          {summary.pendingCount} ({summary.pendingPct}%)
                        </Text>
                      </View>
                      <View style={styles.legendRow}>
                        <View style={styles.legendLeft}>
                          <View style={[styles.legendDot, { backgroundColor: tokens.pink }]} />
                          <Text style={[styles.legendText, { color: tokens.textPrimary }]}>
                            Not Attempted
                          </Text>
                        </View>
                        <Text style={[styles.legendVal, { color: tokens.textPrimary }]}>
                          {summary.notAttemptedCount} ({summary.notAttemptedPct}%)
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* 7-Bar Submission Trend Chart */}
                  <View
                    style={[
                      styles.trendBox,
                      { backgroundColor: subSurfaceBg, borderColor: subtleBorder },
                    ]}
                  >
                    <View style={styles.cardHeaderBetween}>
                      <View style={styles.rowIconTitle}>
                        <BarChart3 size={16} color={tokens.primary} />
                        <View>
                          <Text style={[styles.trendTitle, { color: tokens.textPrimary }]}>
                            Submission Trend
                          </Text>
                          <Text style={[styles.bodySm, { color: tokens.textMuted }]}>
                            Submissions by date & time
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.trendDate, { color: tokens.primary }]}>
                        {workspace?.trendDateLabel ?? "Today"}
                      </Text>
                    </View>

                    <View style={[styles.barsGrid, { borderBottomColor: subtleBorder }]}>
                      {trend.map((pt, idx) => (
                        <View key={pt.label} style={styles.barSlot}>
                          <View
                            style={[
                              styles.barFill,
                              {
                                height: `${pt.pctOfMax}%`,
                                backgroundColor:
                                  idx >= 4
                                    ? tokens.primary
                                    : idx >= 2
                                      ? tokens.electricBlue
                                      : tokens.lavenderBg,
                              },
                            ]}
                          />
                        </View>
                      ))}
                    </View>
                    <View style={styles.barLabelsRow}>
                      {trend.map((pt) => (
                        <Text key={pt.label} style={[styles.barLabel, { color: tokens.textMuted }]}>
                          {pt.label}
                        </Text>
                      ))}
                    </View>
                  </View>
                </View>

                {/* TAB 2: Class-wise Submission Card */}
                <View
                  style={[
                    styles.card,
                    { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                  ]}
                >
                  <View style={styles.rowIconTitle}>
                    <Layers size={18} color={tokens.primary} />
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Class-wise Submission{" "}
                      {selectedExam ? `(${selectedExam.className})` : ""}
                    </Text>
                  </View>

                  {classBreakdown.length === 0 ? (
                    <Text style={[styles.bodySm, { color: tokens.textMuted, marginTop: 8 }]}>
                      No class sections found for this exam yet.
                    </Text>
                  ) : (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View style={{ minWidth: 360, flex: 1, marginTop: 8 }}>
                        <View style={[styles.tableHeaderRow, { borderBottomColor: subtleBorder }]}>
                          <Text style={[styles.thCell, { width: 76, color: tokens.textMuted }]}>
                            Section
                          </Text>
                          <Text
                            style={[
                              styles.thCell,
                              { width: 48, textAlign: "center", color: tokens.textMuted },
                            ]}
                          >
                            Total
                          </Text>
                          <Text
                            style={[
                              styles.thCell,
                              { width: 68, textAlign: "center", color: tokens.textMuted },
                            ]}
                          >
                            Submitted
                          </Text>
                          <Text
                            style={[
                              styles.thCell,
                              { width: 58, textAlign: "center", color: tokens.textMuted },
                            ]}
                          >
                            Pending
                          </Text>
                          <Text
                            style={[
                              styles.thCell,
                              { width: 56, textAlign: "center", color: tokens.textMuted },
                            ]}
                          >
                            Not Att.
                          </Text>
                          <Text
                            style={[
                              styles.thCell,
                              { width: 56, textAlign: "right", color: tokens.textMuted },
                            ]}
                          >
                            Rate
                          </Text>
                        </View>

                        {classBreakdown.map((cls) => (
                          <View
                            key={`${cls.className}-${cls.sectionName}`}
                            style={[styles.tableBodyRow, { borderBottomColor: subtleBorder }]}
                          >
                            <View style={{ width: 76, alignItems: "flex-start" }}>
                              <View style={[styles.sectionPill, { backgroundColor: tokens.lavenderBg }]}>
                                <Text style={[styles.sectionPillText, { color: tokens.primary }]}>
                                  {cls.label}
                                </Text>
                              </View>
                            </View>
                            <Text
                              style={[
                                styles.tdName,
                                { width: 48, textAlign: "center", color: tokens.textPrimary },
                              ]}
                            >
                              {cls.totalStudents}
                            </Text>
                            <View style={{ width: 68, alignItems: "center" }}>
                              <View style={[styles.countChip, { backgroundColor: tokens.successTintBg }]}>
                                <Text style={[styles.countChipText, { color: tokens.successTintText }]}>
                                  {cls.submittedCount}
                                </Text>
                              </View>
                            </View>
                            <View style={{ width: 58, alignItems: "center" }}>
                              <View style={[styles.countChip, { backgroundColor: tokens.warningTintBg }]}>
                                <Text style={[styles.countChipText, { color: tokens.warningTintText }]}>
                                  {cls.pendingCount}
                                </Text>
                              </View>
                            </View>
                            <View style={{ width: 56, alignItems: "center" }}>
                              <View style={[styles.countChip, { backgroundColor: tokens.pinkTintBg }]}>
                                <Text style={[styles.countChipText, { color: tokens.pinkTintText }]}>
                                  {cls.notAttemptedCount}
                                </Text>
                              </View>
                            </View>
                            <View style={{ width: 56, alignItems: "flex-end" }}>
                              <LinearGradient
                                colors={ACTIVE_GRADIENT}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.rateBadge}
                              >
                                <Text style={styles.rateBadgeText}>{cls.submissionRatePct}%</Text>
                              </LinearGradient>
                            </View>
                          </View>
                        ))}
                      </View>
                    </ScrollView>
                  )}
                </View>

                {/* TAB 2: Submission Report (Students) Card */}
                <View
                  style={[
                    styles.card,
                    {
                      backgroundColor: surfaceCardBg,
                      borderColor: subtleBorder,
                      zIndex: exportMenuOpen === "reportsTable" ? 30 : 1,
                    },
                  ]}
                >
                  <View style={styles.cardHeaderBetween}>
                    <View style={styles.rowIconTitle}>
                      <Users size={18} color={tokens.primary} />
                      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        Submission Report (Students)
                      </Text>
                    </View>

                    <View style={{ position: "relative" }}>
                      <Pressable
                        onPress={() =>
                          setExportMenuOpen((prev) =>
                            prev === "reportsTable" ? null : "reportsTable",
                          )
                        }
                        disabled={exportBusy || !selectedExam}
                        style={[
                          styles.downloadPillSm,
                          webNoOutline,
                          {
                            backgroundColor: subSurfaceBg,
                            borderColor: subtleBorder,
                            opacity: exportBusy || !selectedExam ? 0.5 : 1,
                          },
                        ]}
                      >
                        <Download size={13} color={tokens.primary} />
                        <Text style={[styles.downloadBtnText, { color: tokens.primary }]}>
                          Export (PDF/Excel)
                        </Text>
                        <ChevronDown size={13} color={tokens.primary} />
                      </Pressable>

                      {renderExportDropdown(
                        "reportsTable",
                        [
                          { format: "pdf", label: "PDF Report", color: tokens.pink, icon: "pdf" },
                          { format: "excel", label: "Excel Report (.csv)", color: tokens.success, icon: "csv" },
                          { format: "student", label: "Student-wise Report", color: tokens.primary, icon: "student" },
                          { format: "class", label: "Class-wise Report", color: tokens.electricBlue, icon: "class" },
                        ],
                        { top: 38, right: 0 },
                      )}
                    </View>
                  </View>

                  {/* Quick Date Filter Pills */}
                  {uniqueDates.length > 0 ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      style={{ marginTop: 8, marginBottom: 4 }}
                    >
                      <View style={{ flexDirection: "row", gap: 6 }}>
                        {[
                          { key: "all", label: "All Dates" },
                          ...uniqueDates.map((d) => ({ key: d, label: d })),
                          { key: "none", label: "No Submission" },
                        ].map((dOpt) => {
                          const active = reportDateFilter === dOpt.key;
                          return (
                            <Pressable
                              key={dOpt.key}
                              onPress={() => {
                                setReportDateFilter(dOpt.key);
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
                                  { color: active ? "#FFFFFF" : tokens.textMuted },
                                ]}
                              >
                                {dOpt.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </ScrollView>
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
                    <Text style={[styles.bodySm, { color: tokens.textMuted, paddingVertical: 16, textAlign: "center" }]}>
                      No student records match the selected date or status filter.
                    </Text>
                  ) : (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View style={{ minWidth: 460, flex: 1, marginTop: 6 }}>
                        <View style={[styles.tableHeaderRow, { borderBottomColor: subtleBorder }]}>
                          <Text style={[styles.thCell, { width: 28, color: tokens.textMuted }]}>#</Text>
                          <Text style={[styles.thCell, { width: 150, color: tokens.textMuted }]}>
                            Student Name
                          </Text>
                          <Text style={[styles.thCell, { width: 64, color: tokens.textMuted }]}>
                            Roll No.
                          </Text>
                          <Text style={[styles.thCell, { width: 112, color: tokens.textMuted }]}>
                            Status
                          </Text>
                          <Text style={[styles.thCell, { width: 110, color: tokens.textMuted }]}>
                            Submitted On
                          </Text>
                          <Text
                            style={[
                              styles.thCell,
                              { width: 54, textAlign: "right", color: tokens.textMuted },
                            ]}
                          >
                            Action
                          </Text>
                        </View>

                        {rows.map((row, idx) => {
                          const isPending = row.status === "PENDING";
                          const isBusy = busyStudentId === row.studentId;
                          return (
                            <View
                              key={row.id}
                              style={[styles.tableBodyRow, { borderBottomColor: subtleBorder }]}
                            >
                              <Text style={[styles.tdSerial, { width: 28, color: tokens.textMuted }]}>
                                {startRowIndex + idx + 1}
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
                                <Text
                                  style={[styles.tdName, { color: tokens.textPrimary }]}
                                  numberOfLines={1}
                                >
                                  {row.studentName}
                                </Text>
                              </View>
                              <Text style={[styles.tdMuted, { width: 64, color: tokens.textMuted }]}>
                                {row.rollNumber}
                              </Text>
                              <View style={{ width: 112, alignItems: "flex-start" }}>
                                {renderStatusPill(row.status)}
                              </View>
                              <Text
                                style={[styles.tdMuted, { width: 110, color: tokens.textMuted }]}
                                numberOfLines={1}
                              >
                                {row.submittedLabel}
                              </Text>
                              <View style={{ width: 54, alignItems: "flex-end" }}>
                                {isPending ? (
                                  <Pressable
                                    onPress={() => void handleSendReminder(row)}
                                    disabled={isBusy}
                                    accessibilityLabel={`Send reminder to ${row.studentName}`}
                                    style={[
                                      styles.rowActionBtn,
                                      webNoOutline,
                                      { backgroundColor: subSurfaceBg, borderColor: subtleBorder },
                                    ]}
                                  >
                                    <Mail size={14} color={tokens.primary} />
                                  </Pressable>
                                ) : (
                                  <Pressable
                                    onPress={() => {
                                      setModalMode("details");
                                      setSelectedStudentRow(row);
                                    }}
                                    accessibilityLabel={`View details for ${row.studentName}`}
                                    style={[
                                      styles.rowActionBtn,
                                      webNoOutline,
                                      { backgroundColor: subSurfaceBg, borderColor: subtleBorder },
                                    ]}
                                  >
                                    <Eye size={14} color={tokens.primary} />
                                  </Pressable>
                                )}
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    </ScrollView>
                  )}
                </View>
              </>
            )}
          </Animated.View>

          {/* Bottom Navigation Actions */}
          <StaggeredSection index={2}>
            <View style={styles.bottomActionsGrid}>
              <AnimatedScaleTile
                onPress={() => router.push("/(driver)/teacher-exams" as Href)}
                containerStyle={{ flex: 1 }}
                style={[
                  styles.bottomBackBtn,
                  {
                    backgroundColor: surfaceCardBg,
                    borderColor: tokens.primary,
                  },
                ]}
              >
                <ArrowLeft size={16} color={tokens.primary} />
                <Text style={[styles.bottomBackText, { color: tokens.primary }]} numberOfLines={1}>
                  Back to Exam
                </Text>
              </AnimatedScaleTile>

              <AnimatedScaleTile
                onPress={goToEvaluate}
                containerStyle={{ flex: 1 }}
                style={{ width: "100%" }}
              >
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.bottomEvalBtn}
                >
                  <BarChart3 size={16} color="#FFFFFF" />
                  <Text style={styles.bottomEvalText} numberOfLines={1}>
                    Evaluate Responses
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
            style={[
              styles.modalCard,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: subtleBorder }]}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Select Exam
              </Text>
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

      {/* Student Answer Sheet / Submission Details Modal */}
      <Modal
        visible={selectedStudentRow !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedStudentRow(null)}
      >
        <Pressable
          style={[styles.modalBackdrop, { justifyContent: "flex-end", paddingHorizontal: 12 }]}
          onPress={() => setSelectedStudentRow(null)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalCard,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                maxWidth: 420,
                width: "100%",
              },
            ]}
          >
            {selectedStudentRow ? (
              <>
                <View style={[styles.modalHeader, { borderBottomColor: subtleBorder }]}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                    <View
                      style={[
                        styles.modalAvatar,
                        { backgroundColor: tokens.lavenderBg, borderColor: subtleBorder },
                      ]}
                    >
                      <Text style={[styles.avatarInitials, { color: tokens.primary, fontSize: 13 }]}>
                        {getInitials(selectedStudentRow.studentName)}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={[styles.cardTitle, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {selectedStudentRow.studentName}
                      </Text>
                      <Text style={[styles.bodySm, { color: tokens.textMuted }]}>
                        Roll No. {selectedStudentRow.rollNumber} · {selectedStudentRow.submittedLabel}
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => setSelectedStudentRow(null)}
                    accessibilityLabel="Close student submission"
                    style={[styles.closeCircle, webNoOutline, { backgroundColor: subSurfaceBg }]}
                  >
                    <X size={16} color={tokens.textMuted} />
                  </Pressable>
                </View>

                <ScrollView style={{ maxHeight: 320, marginVertical: 12 }}>
                  {modalMode === "details" || selectedStudentRow.answers.length === 0 ? (
                    <View style={{ gap: 8 }}>
                      <View
                        style={[
                          styles.detailMetricRow,
                          { backgroundColor: subSurfaceBg, borderColor: subtleBorder },
                        ]}
                      >
                        <Text style={[styles.bodySm, { color: tokens.textMuted }]}>
                          Submission Status
                        </Text>
                        {renderStatusPill(selectedStudentRow.status)}
                      </View>
                      <View
                        style={[
                          styles.detailMetricRow,
                          { backgroundColor: subSurfaceBg, borderColor: subtleBorder },
                        ]}
                      >
                        <Text style={[styles.bodySm, { color: tokens.textMuted }]}>
                          Questions Attempted
                        </Text>
                        <Text style={[styles.tdName, { color: tokens.textPrimary }]}>
                          {selectedStudentRow.questionsAttempted} / {selectedStudentRow.totalQuestions}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.detailMetricRow,
                          { backgroundColor: subSurfaceBg, borderColor: subtleBorder },
                        ]}
                      >
                        <Text style={[styles.bodySm, { color: tokens.textMuted }]}>
                          Time Spent
                        </Text>
                        <Text style={[styles.tdName, { color: tokens.textPrimary }]}>
                          {selectedStudentRow.timeSpentMinutes > 0
                            ? `${selectedStudentRow.timeSpentMinutes} mins`
                            : selectedStudentRow.status === "PENDING"
                              ? "In progress"
                              : "0 mins"}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.detailMetricRow,
                          { backgroundColor: subSurfaceBg, borderColor: subtleBorder },
                        ]}
                      >
                        <Text style={[styles.bodySm, { color: tokens.textMuted }]}>Marks</Text>
                        <Text style={[styles.tdName, { color: tokens.textPrimary }]}>
                          {selectedStudentRow.marksObtained !== null
                            ? `${selectedStudentRow.marksObtained} / ${selectedStudentRow.totalMarks}`
                            : `Pending / ${selectedStudentRow.totalMarks}`}
                        </Text>
                      </View>
                    </View>
                  ) : (
                    <View style={{ gap: 8 }}>
                      {selectedStudentRow.answers.map((ans, i) => (
                        <View
                          key={ans.questionId || String(i)}
                          style={[
                            styles.answerBox,
                            { backgroundColor: subSurfaceBg, borderColor: subtleBorder },
                          ]}
                        >
                          <Text style={[styles.tdName, { color: tokens.textPrimary }]}>
                            Q{i + 1}. {ans.prompt}
                          </Text>
                          <Text style={[styles.bodySm, { color: tokens.textMuted, marginTop: 4 }]}>
                            Response: {ans.responseText || "No response recorded"}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}

                  {/* Quick Status Controls */}
                  <View style={{ marginTop: 12, gap: 6 }}>
                    <Text style={[styles.bodySm, { color: tokens.textMuted }]}>
                      Update Submission Status
                    </Text>
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      {(["SUBMITTED", "PENDING", "NOT_ATTEMPTED"] as const).map((st) => {
                        const active = selectedStudentRow.status === st;
                        return (
                          <Pressable
                            key={st}
                            disabled={updatingStatus}
                            onPress={() => void handleUpdateStudentStatus(selectedStudentRow, st)}
                            style={[
                              styles.statusUpdateChip,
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
                              {st === "NOT_ATTEMPTED"
                                ? "Not Att."
                                : st === "SUBMITTED"
                                  ? "Submitted"
                                  : "Pending"}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </ScrollView>

                <View style={styles.modalFooter}>
                  <Pressable
                    onPress={() => setSelectedStudentRow(null)}
                    style={[
                      styles.modalCloseBtn,
                      webNoOutline,
                      { borderColor: subtleBorder },
                    ]}
                  >
                    <Text style={[styles.filterPillText, { color: tokens.textPrimary }]}>Close</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setSelectedStudentRow(null);
                      goToEvaluate();
                    }}
                    style={webNoOutline}
                  >
                    <LinearGradient
                      colors={ACTIVE_GRADIENT}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.modalEvalBtn}
                    >
                      <Text style={styles.modalEvalText}>Open in Evaluation</Text>
                    </LinearGradient>
                  </Pressable>
                </View>
              </>
            ) : null}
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
    gap: 6,
    padding: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  tabPillActive: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 14,
  },
  tabPillActiveText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  tabPillIdle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 14,
  },
  tabPillIdleText: {
    fontSize: 13,
    fontWeight: "700",
  },
  cardHeaderBetween: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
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
  endPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  endPillText: {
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
    fontSize: 16,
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
  listHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 10,
  },
  bulkRemindBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  bulkRemindText: {
    fontSize: 11,
    fontWeight: "700",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },
  searchInputWrap: {
    flex: 1,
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
  filterBar: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    paddingBottom: 10,
    marginBottom: 8,
    borderBottomWidth: 1,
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
    flex: 1,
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
  rowActionBtn: {
    width: 34,
    height: 28,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyBox: {
    paddingVertical: 24,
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
  emptySub: {
    fontSize: 12,
    textAlign: "center",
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
  downloadCardRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  downloadDropdownBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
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
  dropdownMenu: {
    position: "absolute",
    width: 196,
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
  analyticsBox: {
    marginTop: 12,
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
  trendBox: {
    marginTop: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
  },
  trendTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  trendDate: {
    fontSize: 12,
    fontWeight: "700",
  },
  barsGrid: {
    flexDirection: "row",
    alignItems: "flex-end",
    height: 68,
    gap: 6,
    paddingTop: 8,
    borderBottomWidth: 1,
  },
  barSlot: {
    flex: 1,
    height: "100%",
    justifyContent: "flex-end",
  },
  barFill: {
    width: "100%",
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  barLabelsRow: {
    flexDirection: "row",
    gap: 6,
    paddingTop: 4,
  },
  barLabel: {
    flex: 1,
    textAlign: "center",
    fontSize: 10,
    fontWeight: "600",
  },
  sectionPill: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  sectionPillText: {
    fontSize: 11,
    fontWeight: "700",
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
  rateBadge: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  rateBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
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
  modalAvatar: {
    width: 40,
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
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
  detailMetricRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  answerBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  statusUpdateChip: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 7,
    alignItems: "center",
  },
  modalFooter: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    paddingTop: 6,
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
    paddingVertical: 9,
  },
  modalEvalText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
});
