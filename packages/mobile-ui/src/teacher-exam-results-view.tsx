import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path } from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  ArrowUpDown,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  GraduationCap,
  Lock,
  Plus,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  Unlock,
  Upload,
  UserSearch,
  X,
} from "lucide-react-native";
import {
  getThemeColors,
  type BuildExamResultPdfInput,
  type MobileCalculatedStudentResult,
  type MobileDeleteExamMarkInput,
  type MobileExamGradingBand,
  type MobileExamRecord,
  type MobileExamsWorkspace,
  type MobileImportExamMarksInput,
  type MobileImportExamMarksResponse,
  type MobileLocale,
  type MobileSaveExamMarksInput,
  type MobileSchoolSummary,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";
import { isRtlLocale } from "@scholonix/mobile-shared";
import { ResultsSkeleton } from "./skeleton";
import { useHardwareBack } from "./use-hardware-back";

type MgmtTabKey = "results" | "subject-wise" | "class-wise" | "report-cards";
type SortKey = "roll" | "marks-desc" | "marks-asc";

export interface TeacherExamResultsViewProps {
  mode: ResolvedThemeMode;
  locale: MobileLocale;
  school?: MobileSchoolSummary | null;
  workspace: MobileExamsWorkspace | null;
  initialExamId?: string;
  canPublish?: boolean;
  loading?: boolean;
  refreshing?: boolean;
  errorMessage?: string | null;
  onRefresh: () => void;
  onBack: () => void;
  onSaveMarks: (input: MobileSaveExamMarksInput) => Promise<void>;
  onDeleteMark: (input: MobileDeleteExamMarkInput) => Promise<void>;
  onImportMarks: (input: MobileImportExamMarksInput) => Promise<MobileImportExamMarksResponse>;
  onPublishExam?: (examId: string) => Promise<void>;
  onReopenExam?: (examId: string, reason: string) => Promise<void>;
  onDownloadPdf?: (input: BuildExamResultPdfInput) => Promise<void> | void;
  onDownloadBulkClassPdf?: (params: {
    examId: string;
    className: string;
    sectionName: string;
    isPublished: boolean;
  }) => Promise<void> | void;
}

const PAGE_SIZE = 5;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function resolveGradeFromBands(
  pct: number,
  bands: MobileExamGradingBand[] | undefined,
): string {
  if (!Number.isFinite(pct)) return "—";
  if (bands && bands.length > 0) {
    const matched = bands.find((b) => pct >= b.minPercentage && pct <= b.maxPercentage);
    if (matched) return matched.grade;
  }
  if (pct >= 85) return "A+";
  if (pct >= 75) return "A";
  if (pct >= 65) return "B+";
  if (pct >= 55) return "B";
  if (pct >= 40) return "C";
  return "D";
}

function formatClassLabel(className: string, sectionName: string): string {
  return sectionName && sectionName !== "ALL" ? `${className} – ${sectionName}` : className;
}

interface Palette {
  bg: string;
  card: string;
  subtleCard: string;
  border: string;
  text: string;
  muted: string;
  primary: string;
  electric: string;
  deepPurple: string;
  lavender: string;
  successBg: string;
  successFg: string;
  warningBg: string;
  warningFg: string;
  dangerBg: string;
  dangerFg: string;
  blueBg: string;
  blueFg: string;
  overlay: string;
  inputBg: string;
}

function getPalette(mode: ResolvedThemeMode): Palette {
  const base = getThemeColors(mode);
  if (mode === "dark") {
    return {
      bg: base.background,
      card: base.surface,
      subtleCard: "#1A1E3D",
      border: base.border,
      text: base.textPrimary,
      muted: base.textMuted,
      primary: "#8B5CF6",
      electric: "#3B82F6",
      deepPurple: "#311682",
      lavender: "#231E4F",
      successBg: "#064E3B",
      successFg: "#6EE7B7",
      warningBg: "#451A03",
      warningFg: "#FDE68A",
      dangerBg: "#4C0519",
      dangerFg: "#F9A8D4",
      blueBg: "#172554",
      blueFg: "#93C5FD",
      overlay: "rgba(3, 7, 18, 0.72)",
      inputBg: "#10142D",
    };
  }
  return {
    bg: "#ECEBFF",
    card: "#FFFFFF",
    subtleCard: "#F7F8FF",
    border: "#E5E7F5",
    text: "#17172E",
    muted: "#686B85",
    primary: "#6815F5",
    electric: "#1535D9",
    deepPurple: "#080B63",
    lavender: "#F1ECFF",
    successBg: "#E6F9F2",
    successFg: "#065F46",
    warningBg: "#FFF4E5",
    warningFg: "#92400E",
    dangerBg: "#FCE7F3",
    dangerFg: "#9D174D",
    blueBg: "#EBF3FF",
    blueFg: "#1E40AF",
    overlay: "rgba(23, 23, 46, 0.55)",
    inputBg: "#F7F8FF",
  };
}

export function TeacherExamResultsView({
  mode,
  locale,
  school,
  workspace,
  initialExamId,
  canPublish = false,
  loading = false,
  refreshing = false,
  errorMessage = null,
  onRefresh,
  onBack,
  onSaveMarks,
  onDeleteMark,
  onImportMarks,
  onPublishExam,
  onReopenExam,
  onDownloadPdf,
  onDownloadBulkClassPdf,
}: TeacherExamResultsViewProps) {
  const { t } = useTranslation();
  const palette = useMemo(() => getPalette(mode), [mode]);
  const rtl = isRtlLocale(locale);

  useHardwareBack(() => {
    onBack();
    return true;
  });

  const academicYears = useMemo(() => {
    const years = new Set<string>();
    if (workspace?.currentAcademicYear) years.add(workspace.currentAcademicYear);
    for (const ex of workspace?.exams ?? []) {
      if (ex.academicYear) years.add(ex.academicYear);
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [workspace]);

  const [selectedYear, setSelectedYear] = useState<string>("");
  const [selectedExamId, setSelectedExamId] = useState<string>("");
  const [activeTab, setActiveTab] = useState<MgmtTabKey>("results");
  const [searchQuery, setSearchQuery] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [filterClass, setFilterClass] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [sortBy, setSortBy] = useState<SortKey>("roll");
  const [page, setPage] = useState(1);

  const [pickerType, setPickerType] = useState<"exam" | "year" | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Modal states
  const [formOpen, setFormOpen] = useState(false);
  const [editingResult, setEditingResult] = useState<MobileCalculatedStudentResult | null>(null);
  const [formPaperId, setFormPaperId] = useState("");
  const [formStudentId, setFormStudentId] = useState("");
  const [formObtained, setFormObtained] = useState("");
  const [formAbsent, setFormAbsent] = useState(false);
  const [formRemarks, setFormRemarks] = useState("");
  const [formReason, setFormReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [formBusy, setFormBusy] = useState(false);

  const [viewResult, setViewResult] = useState<MobileCalculatedStudentResult | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    studentId: string;
    studentName: string;
    paperId: string;
    subjectName: string;
  } | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkPaperId, setBulkPaperId] = useState("");
  const [bulkCsv, setBulkCsv] = useState("");
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const [publishBusy, setPublishBusy] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
  };

  useEffect(() => {
    if (!toastMsg) return;
    const timer = setTimeout(() => setToastMsg(null), 2600);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  useEffect(() => {
    if (!initialExamId || !workspace?.exams?.length) return;
    const match = workspace.exams.find((e) => e.id === initialExamId);
    if (!match) return;
    if (match.academicYear && match.academicYear !== selectedYear) {
      setSelectedYear(match.academicYear);
    }
    setSelectedExamId(match.id);
    setFilterClass("all");
    setPage(1);
    // Only apply when initialExamId or exams list first resolves
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialExamId, workspace?.exams?.length]);

  useEffect(() => {
    if (!selectedYear && academicYears.length > 0) {
      setSelectedYear(academicYears[0]!);
    }
  }, [academicYears, selectedYear]);

  const examsForYear = useMemo<MobileExamRecord[]>(() => {
    const all = workspace?.exams ?? [];
    if (!selectedYear) return all;
    const matching = all.filter((e) => e.academicYear === selectedYear);
    return matching.length > 0 ? matching : all;
  }, [selectedYear, workspace?.exams]);

  useEffect(() => {
    if (examsForYear.length === 0) {
      setSelectedExamId("");
      return;
    }
    if (!examsForYear.some((e) => e.id === selectedExamId)) {
      setSelectedExamId(examsForYear[0]!.id);
    }
  }, [examsForYear, selectedExamId]);

  const selectedExam = useMemo(
    () => examsForYear.find((e) => e.id === selectedExamId) ?? null,
    [examsForYear, selectedExamId],
  );

  const examPapers = useMemo(
    () => (workspace?.papers ?? []).filter((p) => p.examId === selectedExam?.id),
    [selectedExam?.id, workspace?.papers],
  );

  const examResults = useMemo<MobileCalculatedStudentResult[]>(() => {
    if (!selectedExam || !workspace) return [];
    return workspace.calculatedResultsByExam[selectedExam.id] ?? [];
  }, [selectedExam, workspace]);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of examResults) {
      set.add(formatClassLabel(r.className, r.sectionName));
    }
    return Array.from(set).sort();
  }, [examResults]);

  const isLocked = selectedExam?.status === "PUBLISHED";
  const teacherEntryPaused =
    !canPublish && workspace?.examSettings?.allowTeacherMarksEntry === false;
  const writesDisabled = isLocked || teacherEntryPaused || !selectedExam;

  const filteredResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = examResults.filter((r) => {
      const clsLabel = formatClassLabel(r.className, r.sectionName);
      const okQ =
        !q ||
        r.studentName.toLowerCase().includes(q) ||
        r.admissionNumber.toLowerCase().includes(q) ||
        clsLabel.toLowerCase().includes(q);
      const okC = filterClass === "all" || clsLabel === filterClass;
      const okS =
        filterStatus === "all" ||
        (filterStatus === "Pass" && r.overallStatus === "PASS") ||
        (filterStatus === "Fail" && r.overallStatus === "FAIL") ||
        (filterStatus === "Pending" && r.overallStatus === "INCOMPLETE");
      return okQ && okC && okS;
    });

    list.sort((a, b) => {
      if (sortBy === "marks-desc") return b.totalObtainedMarks - a.totalObtainedMarks;
      if (sortBy === "marks-asc") return a.totalObtainedMarks - b.totalObtainedMarks;
      return a.admissionNumber.localeCompare(b.admissionNumber);
    });
    return list;
  }, [examResults, filterClass, filterStatus, searchQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredResults.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedResults = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredResults.slice(start, start + PAGE_SIZE);
  }, [filteredResults, safePage]);

  // Subject-wise aggregation (only computed when Subject Wise tab is active)
  const subjectSummary = useMemo(() => {
    if (activeTab !== "subject-wise" || !selectedExam || !workspace) return [];
    const marksForExam = workspace.marks.filter((m) => m.examId === selectedExam.id);
    return examPapers.map((paper) => {
      const paperMarks = marksForExam.filter((m) => m.paperId === paper.id);
      const scored = paperMarks.filter((m) => !m.isAbsent && m.marksObtained !== null);
      const avgRaw =
        scored.length > 0
          ? scored.reduce((sum, m) => sum + Number(m.marksObtained ?? 0), 0) / scored.length
          : 0;
      const avgPct = paper.maxMarks > 0 ? Math.round((avgRaw / paper.maxMarks) * 100) : 0;
      const absentCount = paperMarks.filter((m) => m.isAbsent).length;
      const grade =
        scored.length > 0
          ? resolveGradeFromBands(avgPct, workspace.gradingScale.bands)
          : "—";
      return {
        paperId: paper.id,
        subjectName: paper.subjectName,
        classLabel: formatClassLabel(paper.className, paper.sectionName),
        maxMarks: paper.maxMarks,
        passingMarks: paper.passingMarks,
        evaluatedCount: paperMarks.length,
        absentCount,
        avgPct,
        grade,
      };
    });
  }, [activeTab, examPapers, selectedExam, workspace]);

  // Class-wise aggregation (only computed when Class Wise tab is active)
  const classSummary = useMemo(() => {
    if (activeTab !== "class-wise") return [];
    const map = new Map<
      string,
      { label: string; total: number; passed: number; failed: number; high: number; max: number; sumPct: number }
    >();
    for (const r of examResults) {
      const label = formatClassLabel(r.className, r.sectionName);
      const entry = map.get(label) ?? {
        label,
        total: 0,
        passed: 0,
        failed: 0,
        high: 0,
        max: r.totalMaxMarks,
        sumPct: 0,
      };
      entry.total += 1;
      if (r.overallStatus === "PASS") entry.passed += 1;
      if (r.overallStatus === "FAIL") entry.failed += 1;
      if (r.totalObtainedMarks > entry.high) entry.high = r.totalObtainedMarks;
      if (r.totalMaxMarks > entry.max) entry.max = r.totalMaxMarks;
      entry.sumPct += r.percentage;
      map.set(label, entry);
    }
    return Array.from(map.values()).map((c) => ({
      ...c,
      avgPct: c.total > 0 ? (c.sumPct / c.total).toFixed(1) : "0.0",
    }));
  }, [activeTab, examResults]);

  // Analysis metrics (only computed when Analysis or Publish modal is open)
  const analysisStats = useMemo(() => {
    if (!analysisOpen && !publishOpen) {
      return {
        total: examResults.length,
        evaluatedCount: 0,
        passed: 0,
        failed: 0,
        passRate: 0,
        failRate: 0,
        avgPct: "0.0",
        highest: 0,
        lowest: 0,
        gradeDist: [] as Array<[string, number]>,
      };
    }
    const total = examResults.length;
    const evaluated = examResults.filter((r) => r.evaluatedCount > 0);
    const passed = examResults.filter((r) => r.overallStatus === "PASS").length;
    const failed = examResults.filter((r) => r.overallStatus === "FAIL").length;
    const passRate = total > 0 ? Math.round((passed / total) * 100) : 0;
    const failRate = total > 0 ? Math.round((failed / total) * 100) : 0;
    const avgPct =
      evaluated.length > 0
        ? (evaluated.reduce((sum, r) => sum + r.percentage, 0) / evaluated.length).toFixed(1)
        : "0.0";
    const highest =
      evaluated.length > 0
        ? Math.max(...evaluated.map((r) => r.totalObtainedMarks))
        : 0;
    const lowest =
      evaluated.length > 0
        ? Math.min(...evaluated.map((r) => r.totalObtainedMarks))
        : 0;

    const gradeMap = new Map<string, number>();
    for (const r of evaluated) {
      gradeMap.set(r.grade, (gradeMap.get(r.grade) ?? 0) + 1);
    }
    const gradeDist = Array.from(gradeMap.entries()).sort((a, b) => b[1] - a[1]);

    return {
      total,
      evaluatedCount: evaluated.length,
      passed,
      failed,
      passRate,
      failRate,
      avgPct,
      highest,
      lowest,
      gradeDist,
    };
  }, [analysisOpen, examResults, publishOpen]);

  const recentChangesForExam = useMemo(() => {
    if (!analysisOpen || !selectedExam || !workspace) return [];
    return workspace.recentChanges.filter((c) => c.examId === selectedExam.id).slice(0, 6);
  }, [analysisOpen, selectedExam, workspace]);

  const selectedFormPaper = useMemo(
    () => examPapers.find((p) => p.id === formPaperId) ?? null,
    [examPapers, formPaperId],
  );

  const eligibleFormStudents = useMemo(() => {
    const all = workspace?.students ?? [];
    if (!selectedFormPaper) return all;
    return all.filter(
      (s) => s.className.trim().toLowerCase() === selectedFormPaper.className.trim().toLowerCase(),
    );
  }, [selectedFormPaper, workspace?.students]);

  const autoGradePreview = useMemo(() => {
    if (formAbsent) return "AB";
    const max = selectedFormPaper?.maxMarks ?? 0;
    const val = Number(formObtained);
    if (!max || formObtained.trim() === "" || !Number.isFinite(val) || val < 0 || val > max) {
      return "—";
    }
    return resolveGradeFromBands((val / max) * 100, workspace?.gradingScale.bands);
  }, [formAbsent, formObtained, selectedFormPaper?.maxMarks, workspace?.gradingScale.bands]);

  const openAddModal = () => {
    setEditingResult(null);
    const firstPaper = examPapers[0] ?? null;
    setFormPaperId(firstPaper?.id ?? "");
    const firstStudent = firstPaper
      ? (workspace?.students ?? []).find(
          (s) => s.className.trim().toLowerCase() === firstPaper.className.trim().toLowerCase(),
        )
      : workspace?.students[0];
    setFormStudentId(firstStudent?.id ?? "");
    setFormObtained("");
    setFormAbsent(false);
    setFormRemarks("");
    setFormReason("");
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (result: MobileCalculatedStudentResult, preferredPaperId?: string) => {
    setEditingResult(result);
    const matchingPapers = examPapers.filter(
      (p) => p.className.trim().toLowerCase() === result.className.trim().toLowerCase(),
    );
    const targetPaper =
      matchingPapers.find((p) => p.id === preferredPaperId) ?? matchingPapers[0] ?? examPapers[0];
    setFormPaperId(targetPaper?.id ?? "");
    setFormStudentId(result.studentId);

    const existingLine = result.subjects.find((s) => s.paperId === targetPaper?.id);
    setFormAbsent(Boolean(existingLine?.isAbsent));
    setFormObtained(
      existingLine && existingLine.marksObtained !== null ? String(existingLine.marksObtained) : "",
    );
    setFormRemarks(existingLine?.remarks ?? "");
    setFormReason("");
    setFormError(null);
    setFormOpen(true);
  };

  const handleSelectFormPaper = (nextPaperId: string) => {
    setFormPaperId(nextPaperId);
    setFormError(null);
    if (editingResult) {
      const line = editingResult.subjects.find((s) => s.paperId === nextPaperId);
      setFormAbsent(Boolean(line?.isAbsent));
      setFormObtained(line && line.marksObtained !== null ? String(line.marksObtained) : "");
      setFormRemarks(line?.remarks ?? "");
    } else {
      const paper = examPapers.find((p) => p.id === nextPaperId);
      const firstStudent = paper
        ? (workspace?.students ?? []).find(
            (s) => s.className.trim().toLowerCase() === paper.className.trim().toLowerCase(),
          )
        : workspace?.students[0];
      setFormStudentId(firstStudent?.id ?? "");
    }
  };

  const handleSubmitMarks = async (isDraft = false) => {
    if (!selectedExam || !selectedFormPaper || !formStudentId) {
      setFormError(t("teacherExams.form.selectPaperAndStudent"));
      return;
    }
    const maxMarks = selectedFormPaper.maxMarks;
    const numericVal = Number(formObtained);
    if (
      !formAbsent &&
      (formObtained.trim() === "" ||
        !Number.isFinite(numericVal) ||
        numericVal < 0 ||
        numericVal > maxMarks)
    ) {
      setFormError(t("teacherExams.form.invalidMarks", { max: maxMarks }));
      return;
    }

    setFormBusy(true);
    setFormError(null);
    try {
      await onSaveMarks({
        examId: selectedExam.id,
        paperId: selectedFormPaper.id,
        reason:
          formReason.trim() || (isDraft ? "Saved as draft via Teacher App" : null),
        entries: [
          {
            studentId: formStudentId,
            marksObtained: formAbsent ? null : numericVal,
            isAbsent: formAbsent,
            remarks: formRemarks.trim() || null,
          },
        ],
      });
      setFormOpen(false);
      showToast(isDraft ? t("teacherExams.toasts.draftSaved") : t("teacherExams.toasts.saved"));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setFormBusy(false);
    }
  };

  const openDeleteModal = (result: MobileCalculatedStudentResult) => {
    const markedSubject = result.subjects.find((s) => s.marksObtained !== null || s.isAbsent);
    if (!markedSubject) {
      showToast(t("teacherExams.viewModal.noSubjects"));
      return;
    }
    setDeleteReason("");
    setDeleteTarget({
      studentId: result.studentId,
      studentName: result.studentName,
      paperId: markedSubject.paperId,
      subjectName: markedSubject.subjectName,
    });
  };

  const handleConfirmDelete = async () => {
    if (!selectedExam || !deleteTarget) return;
    setDeleteBusy(true);
    try {
      await onDeleteMark({
        examId: selectedExam.id,
        paperId: deleteTarget.paperId,
        studentId: deleteTarget.studentId,
        reason: deleteReason.trim() || "Deleted via Teacher Campus App",
      });
      setDeleteTarget(null);
      showToast(t("teacherExams.toasts.deleted"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setDeleteBusy(false);
    }
  };

  const bulkRowCount = useMemo(() => {
    const lines = bulkCsv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    return Math.max(0, lines.length - 1);
  }, [bulkCsv]);

  const handleShareCsvTemplate = async () => {
    const sample =
      "admissionNumber,marksObtained,isAbsent,remarks\nADM-2026-001,88,false,Strong work\nADM-2026-002,,true,Medical leave";
    await Share.share({
      title: "ScholoNix Marks Import Template",
      message: sample,
    }).catch(() => {});
  };

  const handleConfirmBulkImport = async () => {
    if (!selectedExam || !bulkPaperId) {
      setBulkError(t("teacherExams.form.selectPaperAndStudent"));
      return;
    }
    if (bulkRowCount === 0) {
      setBulkError(t("teacherExams.bulkModal.emptyCsv"));
      return;
    }
    setBulkBusy(true);
    setBulkError(null);
    try {
      const resp = await onImportMarks({
        examId: selectedExam.id,
        paperId: bulkPaperId,
        csvText: bulkCsv,
        reason: "Bulk CSV import from Campus App",
      });
      setBulkOpen(false);
      setBulkCsv("");
      showToast(t("teacherExams.toasts.imported", { count: resp.importedCount }));
    } catch (err) {
      setBulkError(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setBulkBusy(false);
    }
  };

  const handlePublishOrReopen = async () => {
    if (!selectedExam) return;
    setPublishBusy(true);
    setPublishError(null);
    try {
      if (isLocked) {
        if (!onReopenExam) return;
        if (reopenReason.trim().length < 3) {
          setPublishError(t("teacherExams.publishModal.reopenReasonLabel"));
          setPublishBusy(false);
          return;
        }
        await onReopenExam(selectedExam.id, reopenReason.trim());
        showToast(t("teacherExams.toasts.reopened"));
      } else {
        if (!onPublishExam) return;
        await onPublishExam(selectedExam.id);
        showToast(t("teacherExams.toasts.published"));
      }
      setPublishOpen(false);
      setReopenReason("");
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setPublishBusy(false);
    }
  };

  const handleDownloadStudentPdf = async (result: MobileCalculatedStudentResult) => {
    if (!onDownloadPdf || !selectedExam) return;
    await onDownloadPdf({
      schoolName: school?.name || workspace?.schoolName || "ScholoNix",
      studentName: result.studentName,
      studentMeta: `${formatClassLabel(result.className, result.sectionName)} | ${result.admissionNumber}`,
      examTitle: selectedExam.title,
      examDate: selectedExam.startDate,
      academicYear: selectedExam.academicYear,
      obtainedMarks: result.totalObtainedMarks,
      maxMarks: result.totalMaxMarks,
      percentage: Number(result.percentage.toFixed(2)),
      grade: result.grade,
      subjects: result.subjects.map((sub) => {
        const obtained = sub.marksObtained ?? 0;
        const pct =
          sub.percentage !== null && Number.isFinite(sub.percentage)
            ? Number(sub.percentage.toFixed(2))
            : sub.maxMarks > 0
              ? Number(((obtained / sub.maxMarks) * 100).toFixed(2))
              : 0;
        return {
          subject: sub.subjectName,
          marksObtained: obtained,
          maxMarks: sub.maxMarks,
          percentage: pct,
          grade: sub.grade,
        };
      }),
    });
    showToast(t("teacherExams.toasts.pdfReady"));
  };

  const gradeBadgeTone = (grade: string) => {
    if (grade === "A+" || grade === "A") {
      return { bg: palette.successBg, fg: palette.successFg };
    }
    if (grade === "B+" || grade === "B") {
      return { bg: palette.blueBg, fg: palette.blueFg };
    }
    if (grade === "C") {
      return { bg: palette.warningBg, fg: palette.warningFg };
    }
    return { bg: palette.dangerBg, fg: palette.dangerFg };
  };

  const statusBadgeTone = (status: MobileCalculatedStudentResult["overallStatus"]) => {
    if (status === "PASS") {
      return { bg: palette.successBg, fg: palette.successFg, label: t("teacherExams.statusPass") };
    }
    if (status === "FAIL") {
      return { bg: palette.dangerBg, fg: palette.dangerFg, label: t("teacherExams.statusFail") };
    }
    return {
      bg: palette.warningBg,
      fg: palette.warningFg,
      label: t("teacherExams.statusIncomplete"),
    };
  };

  const examStatusBadge = (() => {
    if (selectedExam?.status === "PUBLISHED") {
      return { bg: "rgba(16, 185, 129, 0.22)", fg: "#ECFDF5", label: t("teacherExams.publishedBadge") };
    }
    if (selectedExam?.status === "SCHEDULED") {
      return { bg: "rgba(56, 189, 248, 0.22)", fg: "#F0F9FF", label: t("teacherExams.scheduledBadge") };
    }
    return { bg: "rgba(251, 191, 36, 0.24)", fg: "#FFFBEB", label: t("teacherExams.draftBadge") };
  })();

  if (loading && !workspace) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={["top"]}>
        <ResultsSkeleton mode={mode} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={palette.primary}
            colors={[palette.primary]}
          />
        }
      >
        {/* Gradient Hero Header */}
        <LinearGradient
          colors={[palette.deepPurple, palette.primary, palette.deepPurple]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.header}
        >
          <View style={styles.headerOrbTop} pointerEvents="none" />
          <View style={styles.headerOrbLeft} pointerEvents="none" />
          <Svg
            viewBox="0 0 393 48"
            style={styles.headerWave}
            preserveAspectRatio="none"
            pointerEvents="none"
          >
            <Path d="M0 36C96 8 220 50 393 14V48H0V36Z" fill="rgba(255,255,255,0.14)" />
          </Svg>

          <View style={[styles.headerRow, rtl && styles.rowReverse]}>
            <View style={[styles.headerLeft, rtl && styles.rowReverse]}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {t("teacherExams.title")}
              </Text>
            </View>
            {selectedExam ? (
              <View style={[styles.headerStatusPill, { backgroundColor: examStatusBadge.bg }]}>
                {isLocked ? (
                  <Lock size={12} color={examStatusBadge.fg} />
                ) : (
                  <CheckCircle2 size={12} color={examStatusBadge.fg} />
                )}
                <Text style={[styles.headerStatusText, { color: examStatusBadge.fg }]}>
                  {examStatusBadge.label}
                </Text>
              </View>
            ) : null}
          </View>
        </LinearGradient>

        <View style={styles.main}>
          {/* Error Banner */}
          {errorMessage ? (
            <View style={[styles.banner, { backgroundColor: palette.dangerBg, borderColor: palette.dangerFg + "40" }]}>
              <Text style={[styles.bannerText, { color: palette.dangerFg }]}>{errorMessage}</Text>
              <Pressable onPress={onRefresh} style={styles.retryChip}>
                <Text style={[styles.retryText, { color: palette.dangerFg }]}>{t("common.retry")}</Text>
              </Pressable>
            </View>
          ) : null}

          {/* Lock / Entry Paused Banners */}
          {isLocked ? (
            <View style={[styles.banner, { backgroundColor: palette.warningBg, borderColor: palette.warningFg + "40" }]}>
              <Lock size={15} color={palette.warningFg} />
              <Text style={[styles.bannerText, { color: palette.warningFg }]}>
                {t("teacherExams.lockedBanner")}
              </Text>
            </View>
          ) : null}
          {teacherEntryPaused ? (
            <View style={[styles.banner, { backgroundColor: palette.warningBg, borderColor: palette.warningFg + "40" }]}>
              <Lock size={15} color={palette.warningFg} />
              <Text style={[styles.bannerText, { color: palette.warningFg }]}>
                {t("teacherExams.entryDisabledBanner")}
              </Text>
            </View>
          ) : null}

          {/* Exam & Academic Year Selector Cards */}
          <View style={[styles.selectorGrid, rtl && styles.rowReverse]}>
            <Pressable
              onPress={() => examsForYear.length > 0 && setPickerType("exam")}
              accessibilityRole="button"
              accessibilityLabel={t("teacherExams.examinationLabel")}
              style={[
                styles.selectorCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <View style={[styles.selectorIconBox, { backgroundColor: palette.lavender }]}>
                <GraduationCap size={17} color={palette.primary} />
              </View>
              <View style={styles.selectorMeta}>
                <Text style={[styles.selectorLabel, { color: palette.muted }]}>
                  {t("teacherExams.examinationLabel")}
                </Text>
                <Text style={[styles.selectorValue, { color: palette.text }]} numberOfLines={1}>
                  {selectedExam?.title || t("teacherExams.noExamsTitle")}
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => academicYears.length > 0 && setPickerType("year")}
              accessibilityRole="button"
              accessibilityLabel={t("teacherExams.academicYearLabel")}
              style={[
                styles.selectorCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <View style={[styles.selectorIconBox, { backgroundColor: palette.lavender }]}>
                <Calendar size={17} color={palette.primary} />
              </View>
              <View style={styles.selectorMeta}>
                <Text style={[styles.selectorLabel, { color: palette.muted }]}>
                  {t("teacherExams.academicYearLabel")}
                </Text>
                <Text style={[styles.selectorValue, { color: palette.text }]} numberOfLines={1}>
                  {selectedYear || "—"}
                </Text>
              </View>
            </Pressable>
          </View>

          {/* 4 Navigation Tabs */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={[styles.tabsWrap, { backgroundColor: palette.card, borderColor: palette.border }]}
            contentContainerStyle={styles.tabsContent}
          >
            {(
              [
                { key: "results", label: t("teacherExams.tabs.results") },
                { key: "subject-wise", label: t("teacherExams.tabs.subjectWise") },
                { key: "class-wise", label: t("teacherExams.tabs.classWise") },
                { key: "report-cards", label: t("teacherExams.tabs.reportCards") },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setActiveTab(tab.key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={styles.tabTouch}
                >
                  {active ? (
                    <LinearGradient
                      colors={[palette.primary, palette.electric]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.tabActivePill}
                    >
                      <Text style={styles.tabActiveText}>{tab.label}</Text>
                    </LinearGradient>
                  ) : (
                    <View style={styles.tabInactivePill}>
                      <Text style={[styles.tabInactiveText, { color: palette.text }]}>
                        {tab.label}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Empty state when no exams exist */}
          {!selectedExam ? (
            <View style={[styles.emptyCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <View style={[styles.emptyIconCircle, { backgroundColor: palette.lavender }]}>
                <GraduationCap size={24} color={palette.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: palette.text }]}>
                {t("teacherExams.noExamsTitle")}
              </Text>
              <Text style={[styles.emptyDesc, { color: palette.muted }]}>
                {t("teacherExams.noExamsDesc")}
              </Text>
            </View>
          ) : (
            <>
              {/* TAB 1: RESULTS */}
              {activeTab === "results" ? (
                <View style={styles.stackSm}>
                  {/* Search + Filter + Sort Row */}
                  <View style={[styles.searchRow, rtl && styles.rowReverse]}>
                    <View
                      style={[
                        styles.searchBox,
                        { backgroundColor: palette.card, borderColor: palette.border },
                      ]}
                    >
                      <Search size={15} color={palette.muted} />
                      <TextInput
                        value={searchQuery}
                        onChangeText={(v) => {
                          setSearchQuery(v);
                          setPage(1);
                        }}
                        placeholder={t("teacherExams.searchPlaceholder")}
                        placeholderTextColor={palette.muted}
                        style={[styles.searchInput, { color: palette.text }]}
                        returnKeyType="search"
                      />
                    </View>
                    <Pressable
                      onPress={() => setShowFilters((p) => !p)}
                      accessibilityRole="button"
                      accessibilityLabel="Toggle filters"
                      style={[
                        styles.iconBtnSq,
                        {
                          backgroundColor: showFilters ? palette.lavender : palette.card,
                          borderColor: showFilters ? palette.primary : palette.border,
                        },
                      ]}
                    >
                      <SlidersHorizontal size={16} color={showFilters ? palette.primary : palette.text} />
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        const next: SortKey =
                          sortBy === "roll"
                            ? "marks-desc"
                            : sortBy === "marks-desc"
                              ? "marks-asc"
                              : "roll";
                        setSortBy(next);
                        showToast(
                          next === "roll"
                            ? t("teacherExams.sortRoll")
                            : next === "marks-desc"
                              ? t("teacherExams.sortMarksDesc")
                              : t("teacherExams.sortMarksAsc"),
                        );
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Sort results"
                      style={[
                        styles.iconBtnSq,
                        { backgroundColor: palette.card, borderColor: palette.border },
                      ]}
                    >
                      <ArrowUpDown size={16} color={palette.text} />
                    </Pressable>
                  </View>

                  {/* Collapsible Filter Chips */}
                  {showFilters ? (
                    <View
                      style={[
                        styles.filterBar,
                        { backgroundColor: palette.card, borderColor: palette.border },
                      ]}
                    >
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                        {["all", ...classOptions].map((cls) => {
                          const active = filterClass === cls;
                          return (
                            <Pressable
                              key={cls}
                              onPress={() => {
                                setFilterClass(cls);
                                setPage(1);
                              }}
                              style={[
                                styles.chip,
                                {
                                  backgroundColor: active ? palette.primary : palette.subtleCard,
                                  borderColor: active ? palette.primary : palette.border,
                                },
                              ]}
                            >
                              <Text style={[styles.chipText, { color: active ? "#FFFFFF" : palette.text }]}>
                                {cls === "all" ? t("teacherExams.allClasses") : cls}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                        {(
                          [
                            { key: "all", label: t("teacherExams.allStatus") },
                            { key: "Pass", label: t("teacherExams.statusPass") },
                            { key: "Fail", label: t("teacherExams.statusFail") },
                            { key: "Pending", label: t("teacherExams.statusIncomplete") },
                          ] as const
                        ).map((st) => {
                          const active = filterStatus === st.key;
                          return (
                            <Pressable
                              key={st.key}
                              onPress={() => {
                                setFilterStatus(st.key);
                                setPage(1);
                              }}
                              style={[
                                styles.chip,
                                {
                                  backgroundColor: active ? palette.electric : palette.subtleCard,
                                  borderColor: active ? palette.electric : palette.border,
                                },
                              ]}
                            >
                              <Text style={[styles.chipText, { color: active ? "#FFFFFF" : palette.text }]}>
                                {st.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                        {(
                          [
                            { key: "roll", label: t("teacherExams.sortRoll") },
                            { key: "marks-desc", label: t("teacherExams.sortMarksDesc") },
                            { key: "marks-asc", label: t("teacherExams.sortMarksAsc") },
                          ] as const
                        ).map((opt) => {
                          const active = sortBy === opt.key;
                          return (
                            <Pressable
                              key={opt.key}
                              onPress={() => setSortBy(opt.key)}
                              style={[
                                styles.chip,
                                {
                                  backgroundColor: active ? palette.deepPurple : palette.subtleCard,
                                  borderColor: active ? palette.deepPurple : palette.border,
                                },
                              ]}
                            >
                              <Text style={[styles.chipText, { color: active ? "#FFFFFF" : palette.text }]}>
                                {opt.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </View>
                  ) : null}

                  {/* Student Result Cards */}
                  {paginatedResults.length === 0 ? (
                    <View
                      style={[
                        styles.emptyCard,
                        { backgroundColor: palette.card, borderColor: palette.border },
                      ]}
                    >
                      <View style={[styles.emptyIconCircle, { backgroundColor: palette.lavender }]}>
                        <UserSearch size={22} color={palette.primary} />
                      </View>
                      <Text style={[styles.emptyTitle, { color: palette.text }]}>
                        {t("teacherExams.emptyTitle")}
                      </Text>
                      <Text style={[styles.emptyDesc, { color: palette.muted }]}>
                        {t("teacherExams.emptyDesc")}
                      </Text>
                    </View>
                  ) : (
                    <>
                      {paginatedResults.map((item, idx) => {
                        const gradeTone = gradeBadgeTone(item.grade);
                        const statusTone = statusBadgeTone(item.overallStatus);
                        const rollIndex = String(
                          item.classRank ?? (safePage - 1) * PAGE_SIZE + idx + 1,
                        ).padStart(3, "0");
                        return (
                          <View
                            key={item.studentId}
                            style={[
                              styles.resultCard,
                              { backgroundColor: palette.card, borderColor: palette.border },
                            ]}
                          >
                            <View style={[styles.resultTop, rtl && styles.rowReverse]}>
                              <View style={[styles.studentInfo, rtl && styles.rowReverse]}>
                                <Text style={[styles.rollIndexText, { color: palette.muted }]}>
                                  #{rollIndex}
                                </Text>
                                <View style={[styles.avatarCircle, { backgroundColor: palette.lavender, borderColor: palette.border }]}>
                                  <Text style={[styles.avatarText, { color: palette.primary }]}>
                                    {getInitials(item.studentName)}
                                  </Text>
                                </View>
                                <View style={styles.studentTextWrap}>
                                  <Text style={[styles.studentName, { color: palette.text }]} numberOfLines={1}>
                                    {item.studentName}
                                  </Text>
                                  <Text style={[styles.studentMeta, { color: palette.muted }]} numberOfLines={1}>
                                    {formatClassLabel(item.className, item.sectionName)} • {item.admissionNumber}
                                  </Text>
                                </View>
                              </View>
                              <View style={styles.pillsRow}>
                                <View style={[styles.pill, { backgroundColor: gradeTone.bg }]}>
                                  <Text style={[styles.pillText, { color: gradeTone.fg }]}>
                                    {item.grade || "—"}
                                  </Text>
                                </View>
                                <View style={[styles.pill, { backgroundColor: statusTone.bg }]}>
                                  <Text style={[styles.pillText, { color: statusTone.fg }]}>
                                    {statusTone.label}
                                  </Text>
                                </View>
                              </View>
                            </View>

                            <View
                              style={[
                                styles.resultBottom,
                                { borderTopColor: palette.border },
                                rtl && styles.rowReverse,
                              ]}
                            >
                              <View style={styles.marksRow}>
                                <Text style={[styles.marksText, { color: palette.muted }]}>
                                  {t("teacherExams.marksLabel")}:{" "}
                                  <Text style={[styles.marksStrong, { color: palette.text }]}>
                                    {item.totalObtainedMarks}/{item.totalMaxMarks}
                                  </Text>
                                </Text>
                                <Text style={[styles.pctText, { color: palette.primary }]}>
                                  {item.percentage.toFixed(2)}%
                                </Text>
                              </View>
                              <View style={styles.actionIcons}>
                                <Pressable
                                  onPress={() => setViewResult(item)}
                                  accessibilityRole="button"
                                  accessibilityLabel={t("teacherExams.actions.view")}
                                  style={[styles.circleAction, { backgroundColor: palette.blueBg }]}
                                >
                                  <Eye size={14} color={palette.electric} />
                                </Pressable>
                                <Pressable
                                  onPress={() => openEditModal(item)}
                                  disabled={writesDisabled}
                                  accessibilityRole="button"
                                  accessibilityLabel={t("teacherExams.actions.edit")}
                                  style={[
                                    styles.circleAction,
                                    { backgroundColor: palette.lavender, opacity: writesDisabled ? 0.45 : 1 },
                                  ]}
                                >
                                  <Edit3 size={14} color={palette.primary} />
                                </Pressable>
                                <Pressable
                                  onPress={() => openDeleteModal(item)}
                                  disabled={writesDisabled}
                                  accessibilityRole="button"
                                  accessibilityLabel={t("teacherExams.actions.delete")}
                                  style={[
                                    styles.circleAction,
                                    { backgroundColor: palette.dangerBg, opacity: writesDisabled ? 0.45 : 1 },
                                  ]}
                                >
                                  <Trash2 size={14} color={palette.dangerFg} />
                                </Pressable>
                              </View>
                            </View>
                          </View>
                        );
                      })}

                      {/* Pagination */}
                      <View style={[styles.paginationRow, rtl && styles.rowReverse]}>
                        <Text style={[styles.pageSummary, { color: palette.muted }]}>
                          {t("teacherExams.showingSummary", {
                            start: (safePage - 1) * PAGE_SIZE + 1,
                            end: Math.min(safePage * PAGE_SIZE, filteredResults.length),
                            total: filteredResults.length,
                          })}
                        </Text>
                        <View style={styles.pageBtns}>
                          <Pressable
                            onPress={() => setPage((p) => Math.max(1, p - 1))}
                            disabled={safePage <= 1}
                            accessibilityLabel="Previous page"
                            style={[
                              styles.pageBtn,
                              {
                                backgroundColor: palette.card,
                                borderColor: palette.border,
                                opacity: safePage <= 1 ? 0.4 : 1,
                              },
                            ]}
                          >
                            <ChevronLeft size={14} color={palette.text} />
                          </Pressable>
                          <View style={[styles.pageNumPill, { backgroundColor: palette.primary }]}>
                            <Text style={styles.pageNumText}>{safePage}</Text>
                          </View>
                          <Text style={[styles.pageTotalText, { color: palette.muted }]}>
                            / {totalPages}
                          </Text>
                          <Pressable
                            onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                            disabled={safePage >= totalPages}
                            accessibilityLabel="Next page"
                            style={[
                              styles.pageBtn,
                              {
                                backgroundColor: palette.card,
                                borderColor: palette.border,
                                opacity: safePage >= totalPages ? 0.4 : 1,
                              },
                            ]}
                          >
                            <ChevronRight size={14} color={palette.text} />
                          </Pressable>
                        </View>
                      </View>
                    </>
                  )}
                </View>
              ) : null}

              {/* TAB 2: SUBJECT WISE */}
              {activeTab === "subject-wise" ? (
                <View style={[styles.panelCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                  <Text style={[styles.panelTitle, { color: palette.text }]}>
                    {t("teacherExams.subjectWiseTitle")}
                  </Text>
                  {subjectSummary.length === 0 ? (
                    <Text style={[styles.emptyDesc, { color: palette.muted }]}>
                      {t("teacherExams.viewModal.noSubjects")}
                    </Text>
                  ) : (
                    subjectSummary.map((sub) => {
                      const tone = gradeBadgeTone(sub.grade);
                      return (
                        <View
                          key={sub.paperId}
                          style={[
                            styles.listSubCard,
                            { backgroundColor: palette.subtleCard, borderColor: palette.border },
                          ]}
                        >
                          <View style={styles.studentTextWrap}>
                            <Text style={[styles.studentName, { color: palette.text }]}>
                              {sub.subjectName}
                            </Text>
                            <Text style={[styles.studentMeta, { color: palette.muted }]}>
                              {sub.classLabel} • Max {sub.maxMarks} (Pass {sub.passingMarks}) • {sub.evaluatedCount} graded
                            </Text>
                          </View>
                          <View style={[styles.pill, { backgroundColor: tone.bg }]}>
                            <Text style={[styles.pillText, { color: tone.fg }]}>
                              {sub.avgPct}% ({sub.grade})
                            </Text>
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>
              ) : null}

              {/* TAB 3: CLASS WISE */}
              {activeTab === "class-wise" ? (
                <View style={[styles.panelCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                  <Text style={[styles.panelTitle, { color: palette.text }]}>
                    {t("teacherExams.classWiseTitle")}
                  </Text>
                  {classSummary.length === 0 ? (
                    <Text style={[styles.emptyDesc, { color: palette.muted }]}>
                      {t("teacherExams.emptyTitle")}
                    </Text>
                  ) : (
                    classSummary.map((cls) => (
                      <View
                        key={cls.label}
                        style={[
                          styles.classCard,
                          { backgroundColor: palette.subtleCard, borderColor: palette.border },
                        ]}
                      >
                        <View style={styles.classTop}>
                          <Text style={[styles.studentName, { color: palette.text }]}>{cls.label}</Text>
                          <View style={[styles.pill, { backgroundColor: palette.lavender }]}>
                            <Text style={[styles.pillText, { color: palette.primary }]}>
                              Avg {cls.avgPct}%
                            </Text>
                          </View>
                        </View>
                        <Text style={[styles.studentMeta, { color: palette.muted }]}>
                          Total: {cls.total} • Passed: {cls.passed} • Failed: {cls.failed} • High: {cls.high}/{cls.max}
                        </Text>
                      </View>
                    ))
                  )}
                </View>
              ) : null}

              {/* TAB 4: REPORT CARDS */}
              {activeTab === "report-cards" ? (
                <View style={[styles.panelCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                  <View style={styles.classTop}>
                    <Text style={[styles.panelTitle, { color: palette.text }]}>
                      {t("teacherExams.reportCardsTitle")}
                    </Text>
                    <Text style={[styles.templateLabel, { color: palette.primary }]}>
                      {t("teacherExams.templateLabel")}
                    </Text>
                  </View>
                  {onDownloadBulkClassPdf && selectedExam && classOptions.length > 0 ? (
                    <Pressable
                      onPress={() => {
                        const targetClass =
                          filterClass !== "all"
                            ? filterClass.split(/\s+[–-]\s+/)[0] || filterClass
                            : examResults[0]?.className || "";
                        const targetSection =
                          filterClass !== "all"
                            ? filterClass.split(/\s+[–-]\s+/)[1] || "ALL"
                            : "ALL";
                        if (!targetClass) return;
                        void onDownloadBulkClassPdf({
                          examId: selectedExam.id,
                          className: targetClass,
                          sectionName: targetSection,
                          isPublished: selectedExam.status === "PUBLISHED",
                        });
                      }}
                      style={[
                        styles.viewCardBtn,
                        {
                          backgroundColor: palette.primary,
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 6,
                          paddingVertical: 10,
                          marginBottom: 8,
                        },
                      ]}
                    >
                      <Download size={14} color="#FFFFFF" />
                      <Text style={[styles.viewCardText, { color: "#FFFFFF" }]}>
                        {filterClass !== "all"
                          ? `Download Bulk PDF (${filterClass})`
                          : "Download Whole Class Bulk PDF"}
                      </Text>
                    </Pressable>
                  ) : null}
                  {examResults.slice(0, 20).map((r) => (
                    <View
                      key={r.studentId}
                      style={[
                        styles.listSubCard,
                        { backgroundColor: palette.subtleCard, borderColor: palette.border },
                      ]}
                    >
                      <View style={styles.studentTextWrap}>
                        <Text style={[styles.studentName, { color: palette.text }]} numberOfLines={1}>
                          {r.studentName}
                        </Text>
                        <Text style={[styles.studentMeta, { color: palette.muted }]}>
                          {r.totalObtainedMarks}/{r.totalMaxMarks} • {r.percentage.toFixed(2)}% • {r.grade}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => setViewResult(r)}
                        style={[styles.viewCardBtn, { backgroundColor: palette.lavender }]}
                      >
                        <Text style={[styles.viewCardText, { color: palette.primary }]}>
                          {t("teacherExams.actions.viewCard")}
                        </Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
              ) : null}

              {/* 2x2 Quick Action Grid */}
              <View style={styles.actionsGrid}>
                <Pressable
                  onPress={openAddModal}
                  disabled={writesDisabled || examPapers.length === 0}
                  style={[
                    styles.quickAction,
                    {
                      backgroundColor: palette.primary,
                      opacity: writesDisabled || examPapers.length === 0 ? 0.5 : 1,
                    },
                  ]}
                >
                  <Plus size={16} color="#FFFFFF" />
                  <Text style={styles.quickActionTextWhite}>{t("teacherExams.actions.addResult")}</Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setBulkPaperId(examPapers[0]?.id ?? "");
                    setBulkError(null);
                    setBulkOpen(true);
                  }}
                  disabled={writesDisabled || examPapers.length === 0}
                  style={[
                    styles.quickAction,
                    {
                      backgroundColor: palette.card,
                      borderColor: palette.border,
                      borderWidth: 1,
                      opacity: writesDisabled || examPapers.length === 0 ? 0.5 : 1,
                    },
                  ]}
                >
                  <Upload size={16} color={palette.primary} />
                  <Text style={[styles.quickActionText, { color: palette.text }]}>
                    {t("teacherExams.actions.bulkUpload")}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setAnalysisOpen(true)}
                  style={[
                    styles.quickAction,
                    { backgroundColor: palette.card, borderColor: palette.border, borderWidth: 1 },
                  ]}
                >
                  <BarChart3 size={16} color={palette.electric} />
                  <Text style={[styles.quickActionText, { color: palette.text }]}>
                    {t("teacherExams.actions.analysis")}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setPublishError(null);
                    setPublishOpen(true);
                  }}
                  style={[
                    styles.quickAction,
                    {
                      backgroundColor: isLocked ? palette.warningBg : palette.electric,
                    },
                  ]}
                >
                  {isLocked ? (
                    <Unlock size={16} color={palette.warningFg} />
                  ) : (
                    <Send size={16} color="#FFFFFF" />
                  )}
                  <Text
                    style={[
                      styles.quickActionTextWhite,
                      isLocked && { color: palette.warningFg },
                    ]}
                  >
                    {isLocked
                      ? t("teacherExams.actions.reopen")
                      : t("teacherExams.actions.publish")}
                  </Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      </ScrollView>

      {/* Exam / Year Picker Modal */}
      {pickerType !== null ? (
      <Modal
        visible
        transparent
        animationType="fade"
        onRequestClose={() => setPickerType(null)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: palette.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: palette.card }]}>
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                {pickerType === "exam"
                  ? t("teacherExams.examinationLabel")
                  : t("teacherExams.academicYearLabel")}
              </Text>
              <Pressable onPress={() => setPickerType(null)} style={styles.modalCloseBtn}>
                <X size={18} color={palette.muted} />
              </Pressable>
            </View>
            <ScrollView style={styles.modalScroll}>
              {pickerType === "exam"
                ? examsForYear.map((ex) => {
                    const active = ex.id === selectedExamId;
                    return (
                      <Pressable
                        key={ex.id}
                        onPress={() => {
                          setSelectedExamId(ex.id);
                          setFilterClass("all");
                          setPage(1);
                          setPickerType(null);
                        }}
                        style={[
                          styles.pickerItem,
                          {
                            backgroundColor: active ? palette.lavender : palette.subtleCard,
                            borderColor: active ? palette.primary : palette.border,
                          },
                        ]}
                      >
                        <Text style={[styles.studentName, { color: active ? palette.primary : palette.text }]}>
                          {ex.title}
                        </Text>
                        <Text style={[styles.studentMeta, { color: palette.muted }]}>
                          {ex.term} • {ex.status}
                        </Text>
                      </Pressable>
                    );
                  })
                : academicYears.map((yr) => {
                    const active = yr === selectedYear;
                    return (
                      <Pressable
                        key={yr}
                        onPress={() => {
                          setSelectedYear(yr);
                          setPage(1);
                          setPickerType(null);
                        }}
                        style={[
                          styles.pickerItem,
                          {
                            backgroundColor: active ? palette.lavender : palette.subtleCard,
                            borderColor: active ? palette.primary : palette.border,
                          },
                        ]}
                      >
                        <Text style={[styles.studentName, { color: active ? palette.primary : palette.text }]}>
                          {yr}
                        </Text>
                      </Pressable>
                    );
                  })}
            </ScrollView>
          </View>
        </View>
      </Modal>
      ) : null}

      {/* MODAL 1: ADD / EDIT RESULT */}
      {formOpen ? (
      <Modal
        visible
        transparent
        animationType="slide"
        onRequestClose={() => setFormOpen(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: palette.overlay }]}>
          <View style={[styles.modalSheet, { backgroundColor: palette.card }]}>
            <LinearGradient
              colors={[palette.deepPurple, palette.primary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.sheetHeader}
            >
              <Text style={styles.sheetHeaderTitle}>
                {editingResult ? t("teacherExams.form.editTitle") : t("teacherExams.form.addTitle")}
              </Text>
              <Pressable onPress={() => setFormOpen(false)} style={styles.sheetCloseBtn}>
                <X size={18} color="#FFFFFF" />
              </Pressable>
            </LinearGradient>

            <ScrollView style={styles.modalScroll} contentContainerStyle={styles.sheetBody}>
              {formError ? (
                <View style={[styles.inlineError, { backgroundColor: palette.dangerBg }]}>
                  <Text style={[styles.inlineErrorText, { color: palette.dangerFg }]}>{formError}</Text>
                </View>
              ) : null}

              <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                {t("teacherExams.form.paperLabel")}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {examPapers.map((p) => {
                  const active = p.id === formPaperId;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => handleSelectFormPaper(p.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? palette.primary : palette.subtleCard,
                          borderColor: active ? palette.primary : palette.border,
                        },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: active ? "#FFFFFF" : palette.text }]}>
                        {p.subjectName} ({p.className})
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                {t("teacherExams.form.studentLabel")}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {eligibleFormStudents.slice(0, 40).map((s) => {
                  const active = s.id === formStudentId;
                  return (
                    <Pressable
                      key={s.id}
                      disabled={Boolean(editingResult)}
                      onPress={() => setFormStudentId(s.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? palette.electric : palette.subtleCard,
                          borderColor: active ? palette.electric : palette.border,
                        },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: active ? "#FFFFFF" : palette.text }]}>
                        {s.studentName}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.switchRow}>
                <Text style={[styles.fieldLabel, { color: palette.text, marginBottom: 0 }]}>
                  {t("teacherExams.form.markAbsent")}
                </Text>
                <Switch
                  value={formAbsent}
                  onValueChange={setFormAbsent}
                  trackColor={{ false: palette.border, true: palette.primary }}
                />
              </View>

              <View style={styles.threeColRow}>
                <View style={styles.col}>
                  <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                    {t("teacherExams.form.maxMarks")}
                  </Text>
                  <View
                    style={[
                      styles.readonlyBox,
                      { backgroundColor: palette.subtleCard, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.readonlyText, { color: palette.text }]}>
                      {selectedFormPaper?.maxMarks ?? "—"}
                    </Text>
                  </View>
                </View>
                <View style={styles.col}>
                  <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                    {t("teacherExams.form.marksObtained")}
                  </Text>
                  <TextInput
                    value={formAbsent ? "" : formObtained}
                    onChangeText={setFormObtained}
                    editable={!formAbsent}
                    keyboardType="decimal-pad"
                    placeholder={`0–${selectedFormPaper?.maxMarks ?? 100}`}
                    placeholderTextColor={palette.muted}
                    style={[
                      styles.textInput,
                      {
                        backgroundColor: palette.inputBg,
                        borderColor: palette.border,
                        color: palette.text,
                        opacity: formAbsent ? 0.5 : 1,
                      },
                    ]}
                  />
                </View>
                <View style={styles.col}>
                  <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                    {t("teacherExams.form.autoGrade")}
                  </Text>
                  <View
                    style={[
                      styles.readonlyBox,
                      { backgroundColor: palette.lavender, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.readonlyText, { color: palette.primary }]}>
                      {autoGradePreview}
                    </Text>
                  </View>
                </View>
              </View>

              <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                {t("teacherExams.form.remarksLabel")}
              </Text>
              <TextInput
                value={formRemarks}
                onChangeText={setFormRemarks}
                placeholder={t("teacherExams.form.remarksPlaceholder")}
                placeholderTextColor={palette.muted}
                style={[
                  styles.textInput,
                  { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text },
                ]}
              />

              <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                {t("teacherExams.form.reasonLabel")}
              </Text>
              <TextInput
                value={formReason}
                onChangeText={setFormReason}
                placeholder={t("teacherExams.form.reasonPlaceholder")}
                placeholderTextColor={palette.muted}
                style={[
                  styles.textInput,
                  { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text },
                ]}
              />

              <View style={styles.threeColBtns}>
                <Pressable
                  onPress={() => setFormOpen(false)}
                  style={[styles.secondaryBtn, { borderColor: palette.border }]}
                >
                  <Text style={[styles.secondaryBtnText, { color: palette.text }]}>
                    {t("teacherExams.actions.cancel")}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleSubmitMarks(true)}
                  disabled={formBusy}
                  style={[
                    styles.draftBtn,
                    {
                      backgroundColor: palette.lavender,
                      borderColor: palette.primary + "55",
                      opacity: formBusy ? 0.6 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.draftBtnText, { color: palette.primary }]} numberOfLines={1}>
                    {t("teacherExams.actions.saveDraft")}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleSubmitMarks(false)}
                  disabled={formBusy}
                  style={styles.primaryBtnWrap}
                >
                  <LinearGradient
                    colors={[palette.primary, palette.electric]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.primaryBtn}
                  >
                    {formBusy ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.primaryBtnText} numberOfLines={1}>
                        {t("teacherExams.actions.saveResult")}
                      </Text>
                    )}
                  </LinearGradient>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
      ) : null}

      {/* MODAL 2: VIEW RESULT DETAILS */}
      {viewResult !== null ? (
      <Modal
        visible
        transparent
        animationType="fade"
        onRequestClose={() => setViewResult(null)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: palette.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: palette.card }]}>
            {viewResult ? (
              <>
                <View style={[styles.viewHeader, { borderBottomColor: palette.border }]}>
                  <View style={styles.studentInfo}>
                    <View style={[styles.avatarCircleLg, { backgroundColor: palette.lavender }]}>
                      <Text style={[styles.avatarTextLg, { color: palette.primary }]}>
                        {getInitials(viewResult.studentName)}
                      </Text>
                    </View>
                    <View style={styles.studentTextWrap}>
                      <Text style={[styles.modalTitle, { color: palette.text }]} numberOfLines={1}>
                        {viewResult.studentName}
                      </Text>
                      <Text style={[styles.studentMeta, { color: palette.muted }]}>
                        {formatClassLabel(viewResult.className, viewResult.sectionName)} • {viewResult.admissionNumber}
                      </Text>
                    </View>
                  </View>
                  <Pressable onPress={() => setViewResult(null)} style={styles.modalCloseBtn}>
                    <X size={18} color={palette.muted} />
                  </Pressable>
                </View>

                <View style={styles.summaryRow}>
                  <View style={[styles.summaryBox, { backgroundColor: palette.subtleCard }]}>
                    <Text style={[styles.summaryVal, { color: palette.text }]}>
                      {viewResult.totalObtainedMarks}/{viewResult.totalMaxMarks}
                    </Text>
                    <Text style={[styles.summaryLbl, { color: palette.muted }]}>
                      {viewResult.percentage.toFixed(2)}%
                    </Text>
                  </View>
                  <View style={[styles.summaryBox, { backgroundColor: palette.lavender }]}>
                    <Text style={[styles.summaryVal, { color: palette.primary }]}>
                      {viewResult.grade}
                    </Text>
                    <Text style={[styles.summaryLbl, { color: palette.primary }]}>
                      {t("teacherExams.viewModal.gpaLabel")} {viewResult.gradePoint.toFixed(1)}
                    </Text>
                  </View>
                  <View style={[styles.summaryBox, { backgroundColor: palette.blueBg }]}>
                    <Text style={[styles.summaryVal, { color: palette.blueFg }]}>
                      #{viewResult.classRank ?? "—"}
                    </Text>
                    <Text style={[styles.summaryLbl, { color: palette.blueFg }]}>
                      {t("teacherExams.viewModal.rankLabel")}
                    </Text>
                  </View>
                </View>

                <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                  {t("teacherExams.viewModal.subjectBreakdown")}
                </Text>
                <ScrollView style={styles.breakdownScroll}>
                  {viewResult.subjects.length === 0 ? (
                    <Text style={[styles.emptyDesc, { color: palette.muted }]}>
                      {t("teacherExams.viewModal.noSubjects")}
                    </Text>
                  ) : (
                    viewResult.subjects.map((sub) => (
                      <View
                        key={sub.paperId}
                        style={[
                          styles.subLine,
                          { backgroundColor: palette.subtleCard, borderColor: palette.border },
                        ]}
                      >
                        <View style={styles.studentTextWrap}>
                          <Text style={[styles.studentName, { color: palette.text }]}>
                            {sub.subjectName}
                          </Text>
                          {sub.remarks ? (
                            <Text style={[styles.studentMeta, { color: palette.muted }]}>
                              {sub.remarks}
                            </Text>
                          ) : null}
                        </View>
                        <View style={styles.subRightRow}>
                          <Text style={[styles.marksStrong, { color: palette.text }]}>
                            {sub.isAbsent ? "AB" : `${sub.marksObtained ?? "—"}/${sub.maxMarks}`} ({sub.grade})
                          </Text>
                          {!writesDisabled && (sub.marksObtained !== null || sub.isAbsent) ? (
                            <Pressable
                              onPress={() => {
                                const target = viewResult;
                                setViewResult(null);
                                setDeleteReason("");
                                setDeleteTarget({
                                  studentId: target.studentId,
                                  studentName: target.studentName,
                                  paperId: sub.paperId,
                                  subjectName: sub.subjectName,
                                });
                              }}
                              accessibilityRole="button"
                              accessibilityLabel={t("teacherExams.actions.delete")}
                              style={[styles.subDeleteIcon, { backgroundColor: palette.dangerBg }]}
                            >
                              <Trash2 size={12} color={palette.dangerFg} />
                            </Pressable>
                          ) : null}
                        </View>
                      </View>
                    ))
                  )}
                </ScrollView>

                <View style={styles.twoColBtns}>
                  <Pressable
                    onPress={() => {
                      const target = viewResult;
                      setViewResult(null);
                      openEditModal(target);
                    }}
                    disabled={writesDisabled}
                    style={[
                      styles.secondaryBtn,
                      { borderColor: palette.primary, opacity: writesDisabled ? 0.45 : 1 },
                    ]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: palette.primary }]}>
                      {t("teacherExams.viewModal.editMarks")}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void handleDownloadStudentPdf(viewResult)}
                    style={styles.primaryBtnWrap}
                  >
                    <LinearGradient
                      colors={[palette.primary, palette.electric]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.primaryBtn}
                    >
                      <Download size={14} color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>
                        {t("teacherExams.actions.downloadPdf")}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
      ) : null}

      {/* MODAL 3: DELETE CONFIRMATION */}
      {deleteTarget !== null ? (
      <Modal
        visible
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteTarget(null)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: palette.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: palette.card }]}>
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                {t("teacherExams.deleteModal.title")}
              </Text>
            </View>
            {deleteTarget ? (
              <Text style={[styles.modalDesc, { color: palette.muted }]}>
                {t("teacherExams.deleteModal.desc", {
                  student: deleteTarget.studentName,
                  subject: deleteTarget.subjectName,
                })}
              </Text>
            ) : null}
            <TextInput
              value={deleteReason}
              onChangeText={setDeleteReason}
              placeholder={t("teacherExams.deleteModal.reasonPlaceholder")}
              placeholderTextColor={palette.muted}
              style={[
                styles.textInput,
                { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text },
              ]}
            />
            <View style={styles.twoColBtns}>
              <Pressable
                onPress={() => setDeleteTarget(null)}
                style={[styles.secondaryBtn, { borderColor: palette.border }]}
              >
                <Text style={[styles.secondaryBtnText, { color: palette.text }]}>
                  {t("teacherExams.actions.cancel")}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void handleConfirmDelete()}
                disabled={deleteBusy}
                style={[styles.dangerBtn, { backgroundColor: "#EC4899" }]}
              >
                {deleteBusy ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>
                    {t("teacherExams.actions.confirmDelete")}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      ) : null}

      {/* MODAL 4: BULK CSV UPLOAD */}
      {bulkOpen ? (
      <Modal
        visible
        transparent
        animationType="slide"
        onRequestClose={() => setBulkOpen(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: palette.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: palette.card }]}>
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                {t("teacherExams.bulkModal.title")}
              </Text>
              <Pressable onPress={() => setBulkOpen(false)} style={styles.modalCloseBtn}>
                <X size={18} color={palette.muted} />
              </Pressable>
            </View>
            <Text style={[styles.modalDesc, { color: palette.muted }]}>
              {t("teacherExams.bulkModal.desc")}
            </Text>

            {bulkError ? (
              <View style={[styles.inlineError, { backgroundColor: palette.dangerBg }]}>
                <Text style={[styles.inlineErrorText, { color: palette.dangerFg }]}>{bulkError}</Text>
              </View>
            ) : null}

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {examPapers.map((p) => {
                const active = p.id === bulkPaperId;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => setBulkPaperId(p.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? palette.primary : palette.subtleCard,
                        borderColor: active ? palette.primary : palette.border,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: active ? "#FFFFFF" : palette.text }]}>
                      {p.subjectName} ({p.className})
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Pressable
              onPress={() => void handleShareCsvTemplate()}
              style={[styles.templateBtn, { backgroundColor: palette.lavender, borderColor: palette.primary + "50" }]}
            >
              <FileSpreadsheet size={15} color={palette.primary} />
              <Text style={[styles.templateBtnText, { color: palette.primary }]}>
                {t("teacherExams.actions.shareTemplate")}
              </Text>
            </Pressable>

            <TextInput
              value={bulkCsv}
              onChangeText={setBulkCsv}
              multiline
              numberOfLines={5}
              placeholder={t("teacherExams.bulkModal.csvPlaceholder")}
              placeholderTextColor={palette.muted}
              style={[
                styles.csvInput,
                { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text },
              ]}
            />
            <Text style={[styles.studentMeta, { color: palette.muted }]}>
              {t("teacherExams.bulkModal.previewCount", { count: bulkRowCount })}
            </Text>

            <Pressable
              onPress={() => void handleConfirmBulkImport()}
              disabled={bulkBusy}
              style={styles.primaryBtnWrap}
            >
              <LinearGradient
                colors={[palette.primary, palette.electric]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.primaryBtn}
              >
                {bulkBusy ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>
                    {t("teacherExams.actions.importCsv")}
                  </Text>
                )}
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>
      ) : null}

      {/* MODAL 5: RESULT ANALYSIS + AUDIT TRAIL */}
      {analysisOpen ? (
      <Modal
        visible
        transparent
        animationType="slide"
        onRequestClose={() => setAnalysisOpen(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: palette.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: palette.card }]}>
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                {t("teacherExams.analysisModal.title")}
              </Text>
              <Pressable onPress={() => setAnalysisOpen(false)} style={styles.modalCloseBtn}>
                <X size={18} color={palette.muted} />
              </Pressable>
            </View>
            <ScrollView style={styles.modalScroll} contentContainerStyle={styles.stackSm}>
              <View style={styles.kpiGrid}>
                <View style={[styles.kpiBox, { backgroundColor: palette.successBg }]}>
                  <Text style={[styles.kpiVal, { color: palette.successFg }]}>
                    {analysisStats.passRate}%
                  </Text>
                  <Text style={[styles.kpiLbl, { color: palette.successFg }]}>
                    {t("teacherExams.analysisModal.passRate")}
                  </Text>
                </View>
                <View style={[styles.kpiBox, { backgroundColor: palette.dangerBg }]}>
                  <Text style={[styles.kpiVal, { color: palette.dangerFg }]}>
                    {analysisStats.failRate}%
                  </Text>
                  <Text style={[styles.kpiLbl, { color: palette.dangerFg }]}>
                    {t("teacherExams.analysisModal.failRate")}
                  </Text>
                </View>
                <View style={[styles.kpiBox, { backgroundColor: palette.lavender }]}>
                  <Text style={[styles.kpiVal, { color: palette.primary }]}>
                    {analysisStats.highest}
                  </Text>
                  <Text style={[styles.kpiLbl, { color: palette.primary }]}>
                    {t("teacherExams.analysisModal.highestMarks")}
                  </Text>
                </View>
                <View style={[styles.kpiBox, { backgroundColor: palette.warningBg }]}>
                  <Text style={[styles.kpiVal, { color: palette.warningFg }]}>
                    {analysisStats.lowest}
                  </Text>
                  <Text style={[styles.kpiLbl, { color: palette.warningFg }]}>
                    {t("teacherExams.analysisModal.lowestMarks")}
                  </Text>
                </View>
              </View>

              <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                {t("teacherExams.analysisModal.gradeDistribution")} ({analysisStats.avgPct}% avg)
              </Text>
              {analysisStats.gradeDist.map(([grade, count]) => {
                const widthPct =
                  analysisStats.evaluatedCount > 0
                    ? Math.max(8, Math.round((count / analysisStats.evaluatedCount) * 100))
                    : 8;
                return (
                  <View key={grade} style={styles.barRow}>
                    <Text style={[styles.barLabel, { color: palette.text }]}>{grade}</Text>
                    <View style={[styles.barTrack, { backgroundColor: palette.subtleCard }]}>
                      <View
                        style={[
                          styles.barFill,
                          { width: `${widthPct}%`, backgroundColor: palette.primary },
                        ]}
                      />
                    </View>
                    <Text style={[styles.barCount, { color: palette.muted }]}>{count}</Text>
                  </View>
                );
              })}

              <Text style={[styles.fieldLabel, { color: palette.muted, marginTop: 8 }]}>
                {t("teacherExams.analysisModal.recentChanges")}
              </Text>
              {recentChangesForExam.length === 0 ? (
                <Text style={[styles.studentMeta, { color: palette.muted }]}>
                  {t("teacherExams.analysisModal.noChanges")}
                </Text>
              ) : (
                recentChangesForExam.map((ch) => (
                  <View
                    key={ch.id}
                    style={[
                      styles.auditRow,
                      { backgroundColor: palette.subtleCard, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.auditTitle, { color: palette.text }]}>
                      {ch.studentName} • {ch.subjectName}
                    </Text>
                    <Text style={[styles.studentMeta, { color: palette.muted }]}>
                      {ch.previousAbsent ? "AB" : ch.previousMarks ?? "—"} →{" "}
                      {ch.nextAbsent ? "AB" : ch.nextMarks ?? "—"} by {ch.changedByName}
                    </Text>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
      ) : null}

      {/* MODAL 6: PUBLISH / REOPEN EXAM */}
      {publishOpen ? (
      <Modal
        visible
        transparent
        animationType="fade"
        onRequestClose={() => setPublishOpen(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: palette.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: palette.card }]}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>
              {isLocked
                ? t("teacherExams.publishModal.reopenTitle")
                : t("teacherExams.publishModal.title")}
            </Text>
            {selectedExam ? (
              <View style={[styles.pubBox, { backgroundColor: palette.subtleCard }]}>
                <Text style={[styles.studentMeta, { color: palette.muted }]}>
                  {t("teacherExams.publishModal.examRow")}:{" "}
                  <Text style={{ color: palette.text, fontWeight: "700" }}>{selectedExam.title}</Text>
                </Text>
                <Text style={[styles.studentMeta, { color: palette.muted }]}>
                  {t("teacherExams.publishModal.yearRow")}:{" "}
                  <Text style={{ color: palette.text, fontWeight: "700" }}>
                    {selectedExam.academicYear}
                  </Text>
                </Text>
                <Text style={[styles.studentMeta, { color: palette.muted }]}>
                  {t("teacherExams.publishModal.evaluatedRow")}:{" "}
                  <Text style={{ color: palette.text, fontWeight: "700" }}>
                    {analysisStats.evaluatedCount} / {analysisStats.total}
                  </Text>
                </Text>
              </View>
            ) : null}

            {!canPublish ? (
              <View style={[styles.inlineError, { backgroundColor: palette.blueBg }]}>
                <Text style={[styles.inlineErrorText, { color: palette.blueFg }]}>
                  {t("teacherExams.publishModal.teacherHint")}
                </Text>
              </View>
            ) : (
              <>
                {isLocked ? (
                  <>
                    <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                      {t("teacherExams.publishModal.reopenReasonLabel")}
                    </Text>
                    <TextInput
                      value={reopenReason}
                      onChangeText={setReopenReason}
                      placeholder={t("teacherExams.publishModal.reopenReasonPlaceholder")}
                      placeholderTextColor={palette.muted}
                      style={[
                        styles.textInput,
                        { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text },
                      ]}
                    />
                  </>
                ) : null}
                {publishError ? (
                  <View style={[styles.inlineError, { backgroundColor: palette.dangerBg }]}>
                    <Text style={[styles.inlineErrorText, { color: palette.dangerFg }]}>
                      {publishError}
                    </Text>
                  </View>
                ) : null}
              </>
            )}

            <View style={styles.twoColBtns}>
              <Pressable
                onPress={() => setPublishOpen(false)}
                style={[styles.secondaryBtn, { borderColor: palette.border }]}
              >
                <Text style={[styles.secondaryBtnText, { color: palette.text }]}>
                  {canPublish ? t("teacherExams.actions.cancel") : t("teacherExams.actions.close")}
                </Text>
              </Pressable>
              {canPublish ? (
                <Pressable
                  onPress={() => void handlePublishOrReopen()}
                  disabled={publishBusy}
                  style={styles.primaryBtnWrap}
                >
                  <LinearGradient
                    colors={[palette.primary, palette.electric]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.primaryBtn}
                  >
                    {publishBusy ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.primaryBtnText}>
                        {isLocked
                          ? t("teacherExams.actions.confirmReopen")
                          : t("teacherExams.actions.confirmPublish")}
                      </Text>
                    )}
                  </LinearGradient>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      </Modal>
      ) : null}

      {/* Toast Feedback */}
      {toastMsg ? (
        <View
          accessibilityLiveRegion="polite"
          style={[styles.toast, { backgroundColor: mode === "dark" ? "#F8FAFC" : "#17172E" }]}
        >
          <CheckCircle2 size={16} color="#10B981" />
          <Text style={[styles.toastText, { color: mode === "dark" ? "#0F172A" : "#FFFFFF" }]}>
            {toastMsg}
          </Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: { paddingBottom: 112 },
  rowReverse: { flexDirection: "row-reverse" },
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "hidden",
    position: "relative",
    zIndex: 1,
  },
  headerOrbTop: {
    position: "absolute",
    top: -40,
    right: -30,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  headerOrbLeft: {
    position: "absolute",
    top: 24,
    left: -28,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "rgba(40,120,240,0.28)",
  },
  headerWave: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 44,
    width: "100%",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  headerTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "700" },
  headerStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  headerStatusText: { fontSize: 11, fontWeight: "700" },
  main: { paddingHorizontal: 16, paddingTop: 14, gap: 12, position: "relative", zIndex: 2 },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  bannerText: { fontSize: 12, fontWeight: "600", flex: 1 },
  retryChip: { paddingHorizontal: 8, paddingVertical: 3 },
  retryText: { fontSize: 12, fontWeight: "700", textDecorationLine: "underline" },
  selectorGrid: { flexDirection: "row", gap: 8 },
  selectorCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  selectorIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  selectorMeta: { flex: 1, minWidth: 0 },
  selectorLabel: { fontSize: 11, fontWeight: "600" },
  selectorValue: { fontSize: 13, fontWeight: "700", marginTop: 1 },
  tabsWrap: { borderRadius: 18, borderWidth: 1, padding: 4 },
  tabsContent: { flexDirection: "row", alignItems: "center", gap: 4 },
  tabTouch: { borderRadius: 14, overflow: "hidden" },
  tabActivePill: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 14 },
  tabActiveText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  tabInactivePill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14 },
  tabInactiveText: { fontSize: 12, fontWeight: "600" },
  stackSm: { gap: 8 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 38,
  },
  searchInput: { flex: 1, fontSize: 12, paddingVertical: 0 },
  iconBtnSq: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBar: { borderRadius: 16, borderWidth: 1, padding: 8, gap: 8 },
  chipRow: { flexDirection: "row", gap: 6 },
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  chipText: { fontSize: 11, fontWeight: "600" },
  resultCard: { borderRadius: 18, borderWidth: 1, padding: 11, gap: 8 },
  resultTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  studentInfo: { flexDirection: "row", alignItems: "center", gap: 9, flex: 1, minWidth: 0 },
  rollIndexText: { fontSize: 11, fontWeight: "700", fontVariant: ["tabular-nums"] },
  avatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 12, fontWeight: "800" },
  avatarCircleLg: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  avatarTextLg: { fontSize: 14, fontWeight: "800" },
  studentTextWrap: { flex: 1, minWidth: 0 },
  studentName: { fontSize: 13, fontWeight: "700" },
  studentMeta: { fontSize: 11, fontWeight: "500", marginTop: 1 },
  pillsRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pillText: { fontSize: 11, fontWeight: "700" },
  resultBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
  },
  marksRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  marksText: { fontSize: 12, fontWeight: "500" },
  marksStrong: { fontWeight: "700" },
  pctText: { fontSize: 12, fontWeight: "800" },
  actionIcons: { flexDirection: "row", alignItems: "center", gap: 6 },
  circleAction: { width: 29, height: 29, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  paginationRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 4 },
  pageSummary: { fontSize: 11, fontWeight: "500" },
  pageBtns: { flexDirection: "row", alignItems: "center", gap: 4 },
  pageBtn: { width: 28, height: 28, borderRadius: 8, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  pageNumPill: { minWidth: 26, height: 26, borderRadius: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  pageNumText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  pageTotalText: { fontSize: 11, fontWeight: "600", paddingHorizontal: 2 },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 28,
    paddingHorizontal: 16,
    alignItems: "center",
    gap: 6,
  },
  emptyIconCircle: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  emptyTitle: { fontSize: 14, fontWeight: "700" },
  emptyDesc: { fontSize: 12, textAlign: "center" },
  panelCard: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 8 },
  panelTitle: { fontSize: 15, fontWeight: "700" },
  templateLabel: { fontSize: 11, fontWeight: "700" },
  listSubCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  classCard: { borderRadius: 12, borderWidth: 1, padding: 10, gap: 4 },
  classTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  viewCardBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  viewCardText: { fontSize: 11, fontWeight: "700" },
  actionsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  quickAction: {
    width: "48.6%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 10,
  },
  quickActionTextWhite: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  quickActionText: { fontSize: 12, fontWeight: "700" },
  modalOverlay: { flex: 1, justifyContent: "center", padding: 16 },
  modalCard: { borderRadius: 20, padding: 16, gap: 10, maxHeight: "86%" },
  modalSheet: { borderRadius: 22, overflow: "hidden", maxHeight: "90%" },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  sheetHeaderTitle: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  sheetCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  sheetBody: { padding: 16, gap: 8 },
  modalScroll: { maxHeight: 420 },
  modalHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  modalTitle: { fontSize: 16, fontWeight: "700" },
  modalDesc: { fontSize: 12, lineHeight: 17 },
  modalCloseBtn: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  pickerItem: { borderRadius: 12, borderWidth: 1, padding: 11, marginBottom: 8 },
  fieldLabel: { fontSize: 11, fontWeight: "700", marginTop: 2 },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 4 },
  threeColRow: { flexDirection: "row", gap: 8 },
  col: { flex: 1 },
  readonlyBox: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  readonlyText: { fontSize: 13, fontWeight: "700" },
  textInput: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  csvInput: {
    minHeight: 104,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    fontSize: 12,
    textAlignVertical: "top",
  },
  inlineError: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 },
  inlineErrorText: { fontSize: 12, fontWeight: "600" },
  twoColBtns: { flexDirection: "row", gap: 8, marginTop: 6 },
  threeColBtns: { flexDirection: "row", gap: 6, marginTop: 6 },
  draftBtn: {
    flex: 1,
    height: 42,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  draftBtnText: { fontSize: 12, fontWeight: "700" },
  subRightRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  subDeleteIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtn: {
    flex: 1,
    height: 42,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: { fontSize: 13, fontWeight: "700" },
  primaryBtnWrap: { flex: 1, borderRadius: 999, overflow: "hidden" },
  primaryBtn: {
    height: 42,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  dangerBtn: { flex: 1, height: 42, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  templateBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 9,
  },
  templateBtnText: { fontSize: 12, fontWeight: "700" },
  viewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  summaryRow: { flexDirection: "row", gap: 8 },
  summaryBox: { flex: 1, borderRadius: 12, paddingVertical: 9, alignItems: "center" },
  summaryVal: { fontSize: 14, fontWeight: "800" },
  summaryLbl: { fontSize: 10, fontWeight: "600", marginTop: 2 },
  breakdownScroll: { maxHeight: 200 },
  subLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 6,
  },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  kpiBox: { width: "48.5%", borderRadius: 12, paddingVertical: 12, alignItems: "center" },
  kpiVal: { fontSize: 18, fontWeight: "800" },
  kpiLbl: { fontSize: 11, fontWeight: "600", marginTop: 2 },
  barRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  barLabel: { width: 28, fontSize: 12, fontWeight: "700" },
  barTrack: { flex: 1, height: 10, borderRadius: 5, overflow: "hidden" },
  barFill: { height: 10, borderRadius: 5 },
  barCount: { width: 28, fontSize: 11, textAlign: "right", fontWeight: "600" },
  auditRow: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 7 },
  auditTitle: { fontSize: 12, fontWeight: "700" },
  pubBox: { borderRadius: 12, padding: 12, gap: 4 },
  toast: {
    position: "absolute",
    bottom: 20,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    shadowColor: "#000000",
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  toastText: { fontSize: 12, fontWeight: "700" },
});
