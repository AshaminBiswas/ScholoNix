import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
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
  AlertTriangle,
  ArrowLeft,
  ArrowUp,
  BadgeCheck,
  BarChart3,
  BookOpen,
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Edit3,
  Eye,
  FileText,
  GraduationCap,
  Layers,
  Lock,
  Percent,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from "lucide-react-native";
import {
  getThemeColors,
  isRtlLocale,
  type BuildExamResultPdfInput,
  type MobileExamCustomResultRule,
  type MobileExamGradingBand,
  type MobileExamGradingScale,
  type MobileExamReportCardTemplate,
  type MobileExamResultRules,
  type MobileExamSettings,
  type MobileExamsWorkspace,
  type MobileExamTypeCategory,
  type MobileExamTypeDefinition,
  type MobileLocale,
  type MobileSchoolSummary,
  type MobileUpdateExamSettingsInput,
  type MobileUpdateGradingScaleInput,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";
import { ResultsSkeleton } from "./skeleton";
import { useHardwareBack } from "./use-hardware-back";

type SettingsTabKey = "general" | "exam-types" | "grading" | "result-rules" | "report-cards";
type ResultCalcMode = "TOTAL_MARKS" | "SUBJECT_WISE_PCT" | "WEIGHTED_AVG";
type ScalePresetKey = "STANDARD_7" | "SENIOR_9" | "CUSTOM";

const ACADEMIC_YEAR_OPTIONS = ["2026 – 2027", "2025 – 2026", "2024 – 2025"] as const;
const CATEGORY_OPTIONS: readonly MobileExamTypeCategory[] = [
  "Formative",
  "Summative",
  "Practical",
  "Annual",
];

const STANDARD_7_BANDS: MobileExamGradingBand[] = [
  { id: "std-ap", grade: "A+", minPercentage: 90, maxPercentage: 100, gradePoint: 10, remark: "Outstanding", isPassing: true },
  { id: "std-a", grade: "A", minPercentage: 80, maxPercentage: 89.99, gradePoint: 9, remark: "Excellent", isPassing: true },
  { id: "std-bp", grade: "B+", minPercentage: 70, maxPercentage: 79.99, gradePoint: 8, remark: "Very Good", isPassing: true },
  { id: "std-b", grade: "B", minPercentage: 60, maxPercentage: 69.99, gradePoint: 7, remark: "Good", isPassing: true },
  { id: "std-c", grade: "C", minPercentage: 50, maxPercentage: 59.99, gradePoint: 6, remark: "Above Average", isPassing: true },
  { id: "std-d", grade: "D", minPercentage: 33, maxPercentage: 49.99, gradePoint: 4, remark: "Pass", isPassing: true },
  { id: "std-f", grade: "F", minPercentage: 0, maxPercentage: 32.99, gradePoint: 0, remark: "Needs Improvement", isPassing: false },
];

const SENIOR_9_BANDS: MobileExamGradingBand[] = [
  { id: "sr-a1", grade: "A1", minPercentage: 91, maxPercentage: 100, gradePoint: 10, remark: "Outstanding", isPassing: true },
  { id: "sr-a2", grade: "A2", minPercentage: 81, maxPercentage: 90.99, gradePoint: 9, remark: "Excellent", isPassing: true },
  { id: "sr-b1", grade: "B1", minPercentage: 71, maxPercentage: 80.99, gradePoint: 8, remark: "Very Good", isPassing: true },
  { id: "sr-b2", grade: "B2", minPercentage: 61, maxPercentage: 70.99, gradePoint: 7, remark: "Good", isPassing: true },
  { id: "sr-c1", grade: "C1", minPercentage: 51, maxPercentage: 60.99, gradePoint: 6, remark: "Above Average", isPassing: true },
  { id: "sr-c2", grade: "C2", minPercentage: 41, maxPercentage: 50.99, gradePoint: 5, remark: "Satisfactory", isPassing: true },
  { id: "sr-d", grade: "D", minPercentage: 33, maxPercentage: 40.99, gradePoint: 4, remark: "Pass", isPassing: true },
  { id: "sr-e1", grade: "E1", minPercentage: 21, maxPercentage: 32.99, gradePoint: 0, remark: "Needs Improvement", isPassing: false },
  { id: "sr-e2", grade: "E2", minPercentage: 0, maxPercentage: 20.99, gradePoint: 0, remark: "Remedial Support", isPassing: false },
];

const DEFAULT_RESULT_RULES: MobileExamResultRules = {
  overallMinPct: 33,
  subjectMinPct: 33,
  subjectWisePassing: true,
  graceMarksEnabled: false,
  maxGraceMarks: 5,
  graceEligibility: "MAX_2_SUBJECTS",
  attendanceEligibilityEnabled: true,
  minAttendancePct: 75,
  absentHandling: "MARK_AB_ZERO",
  optionalSubjectExclusion: true,
  teacherVerificationRequired: true,
  adminApprovalRequired: true,
  customRules: [],
};

function defaultTemplates(schoolName: string): MobileExamReportCardTemplate[] {
  const today = new Date().toISOString().slice(0, 10);
  return [
    {
      id: "tpl-classic",
      name: "ScholoNix Classic Academic",
      schoolName: schoolName || "ScholoNix Academy",
      schoolAddress: "Main Campus",
      description: "Standard term-wise report with rank, attendance & dual signatures.",
      includeRankAndAttendance: true,
      includeRemarks: true,
      includeSignatures: true,
      isDefault: true,
      status: "Active",
      updatedAt: today,
    },
    {
      id: "tpl-compact",
      name: "Compact Progress Sheet",
      schoolName: schoolName || "ScholoNix Academy",
      schoolAddress: "Main Campus",
      description: "Single-page subject marks & grade summary for unit tests.",
      includeRankAndAttendance: false,
      includeRemarks: true,
      includeSignatures: true,
      isDefault: false,
      status: "Active",
      updatedAt: today,
    },
  ];
}

export interface TeacherExamSettingsViewProps {
  mode: ResolvedThemeMode;
  locale: MobileLocale;
  school?: MobileSchoolSummary | null;
  settings: MobileExamSettings | null;
  examTypes: MobileExamTypeDefinition[];
  gradingScale: MobileExamGradingScale | null;
  workspace?: MobileExamsWorkspace | null;
  canManageSettings?: boolean;
  loading?: boolean;
  refreshing?: boolean;
  errorMessage?: string | null;
  onRefresh: () => void;
  onBack: () => void;
  onSaveSettings: (input: MobileUpdateExamSettingsInput) => Promise<void>;
  onSaveGradingScale: (input: MobileUpdateGradingScaleInput) => Promise<void>;
  onGenerateSamplePdf?: (input: BuildExamResultPdfInput) => Promise<void> | void;
}

interface Palette {
  bg: string;
  card: string;
  subtle: string;
  border: string;
  text: string;
  muted: string;
  primary: string;
  deepPurple: string;
  electric: string;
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
      subtle: "#1A1E3D",
      border: base.border,
      text: base.textPrimary,
      muted: base.textMuted,
      primary: "#8B5CF6",
      deepPurple: "#311682",
      electric: "#3B82F6",
      lavender: "#231E4F",
      successBg: "#064E3B",
      successFg: "#6EE7B7",
      warningBg: "#451A03",
      warningFg: "#FDE68A",
      dangerBg: "#4C0519",
      dangerFg: "#F9A8D4",
      blueBg: "#172554",
      blueFg: "#93C5FD",
      overlay: "rgba(3, 7, 18, 0.75)",
      inputBg: "#10142D",
    };
  }
  return {
    bg: "#F4F1FF",
    card: "#FFFFFF",
    subtle: "#F7F8FF",
    border: "#E5E7F5",
    text: "#17172E",
    muted: "#686B85",
    primary: "#7028E4",
    deepPurple: "#4920B8",
    electric: "#2878F0",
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

function makeCorePayload(settings: MobileExamSettings | null) {
  return {
    allowTeacherMarksEntry: settings?.allowTeacherMarksEntry ?? true,
    requireApprovalBeforePublish: settings?.requireApprovalBeforePublish ?? true,
    lockMarksAfterPublish: settings?.lockMarksAfterPublish ?? true,
    showRankOnReportCard: settings?.showRankOnReportCard ?? true,
    showClassAverage: settings?.showClassAverage ?? true,
    notifyParentsOnPublish: settings?.notifyParentsOnPublish ?? true,
  };
}

function formatDateShort(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function TeacherExamSettingsView({
  mode,
  locale,
  school,
  settings,
  examTypes: serverExamTypes,
  gradingScale,
  workspace,
  canManageSettings = false,
  loading = false,
  refreshing = false,
  errorMessage = null,
  onRefresh,
  onBack,
  onSaveSettings,
  onSaveGradingScale,
  onGenerateSamplePdf,
}: TeacherExamSettingsViewProps) {
  const { t } = useTranslation();
  const palette = useMemo(() => getPalette(mode), [mode]);
  const rtl = isRtlLocale(locale);

  useHardwareBack(() => {
    onBack();
    return true;
  });

  const [activeTab, setActiveTab] = useState<SettingsTabKey>("general");
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Tab 1: General state
  const [academicYear, setAcademicYear] = useState<string>(ACADEMIC_YEAR_OPTIONS[0]);
  const [calcMode, setCalcMode] = useState<ResultCalcMode>("TOTAL_MARKS");
  const [passPercent, setPassPercent] = useState<string>("33");
  const [decimalPlaces, setDecimalPlaces] = useState<number>(2);
  const [autoGrade, setAutoGrade] = useState<boolean>(true);
  const [showRank, setShowRank] = useState<boolean>(true);
  const [publishVerify, setPublishVerify] = useState<boolean>(true);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [confirmOpen, setConfirmOpen] = useState<boolean>(false);
  const [confirmMsg, setConfirmMsg] = useState<string>("");

  // Tab 2: Exam Types state
  const [examTypes, setExamTypes] = useState<MobileExamTypeDefinition[]>([]);
  const [typeSearch, setTypeSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "Active" | "Inactive">("all");
  const [typeSheetOpen, setTypeSheetOpen] = useState(false);
  const [editingType, setEditingType] = useState<MobileExamTypeDefinition | null>(null);
  const [tfName, setTfName] = useState("");
  const [tfCode, setTfCode] = useState("");
  const [tfCategory, setTfCategory] = useState<MobileExamTypeCategory>("Formative");
  const [tfDuration, setTfDuration] = useState("60");
  const [tfDesc, setTfDesc] = useState("");
  const [tfActive, setTfActive] = useState(true);
  const [tfError, setTfError] = useState<string | null>(null);
  const [deleteTypeTarget, setDeleteTypeTarget] = useState<MobileExamTypeDefinition | null>(null);

  // Tab 3: Grading Scale state
  const [scalePreset, setScalePreset] = useState<ScalePresetKey>("STANDARD_7");
  const [scaleEnabled, setScaleEnabled] = useState(true);
  const [bands, setBands] = useState<MobileExamGradingBand[]>(STANDARD_7_BANDS);
  const [gradeSearch, setGradeSearch] = useState("");
  const [gradeSheetOpen, setGradeSheetOpen] = useState(false);
  const [editingBand, setEditingBand] = useState<MobileExamGradingBand | null>(null);
  const [gfName, setGfName] = useState("");
  const [gfGp, setGfGp] = useState("");
  const [gfMin, setGfMin] = useState("");
  const [gfMax, setGfMax] = useState("");
  const [gfRemark, setGfRemark] = useState("");
  const [gfPassing, setGfPassing] = useState(true);
  const [gfError, setGfError] = useState<string | null>(null);

  // Tab 4: Result Rules state
  const [rules, setRules] = useState<MobileExamResultRules>(DEFAULT_RESULT_RULES);
  const [ruleSheetOpen, setRuleSheetOpen] = useState(false);
  const [rfName, setRfName] = useState("");
  const [rfDesc, setRfDesc] = useState("");
  const [rfError, setRfError] = useState<string | null>(null);

  // Tab 5: Report Card Templates state
  const [templates, setTemplates] = useState<MobileExamReportCardTemplate[]>(() =>
    defaultTemplates(school?.name ?? "ScholoNix Academy"),
  );
  const [tplSheetOpen, setTplSheetOpen] = useState(false);
  const [editingTpl, setEditingTpl] = useState<MobileExamReportCardTemplate | null>(null);
  const [tplName, setTplName] = useState("");
  const [tplSchoolName, setTplSchoolName] = useState("");
  const [tplSchoolAddr, setTplSchoolAddr] = useState("");
  const [tplDesc, setTplDesc] = useState("");
  const [tplRankAtt, setTplRankAtt] = useState(true);
  const [tplRemarks, setTplRemarks] = useState(true);
  const [tplSigs, setTplSigs] = useState(true);
  const [tplError, setTplError] = useState<string | null>(null);
  const [previewTpl, setPreviewTpl] = useState<MobileExamReportCardTemplate | null>(null);

  const showToast = (msg: string) => setToast(msg);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  // Hydrate state from backend whenever server payload refreshes
  useEffect(() => {
    if (settings) {
      const ext = settings.extended;
      setAcademicYear(
        ext?.defaultAcademicYear || workspace?.currentAcademicYear || ACADEMIC_YEAR_OPTIONS[0],
      );
      setCalcMode(ext?.resultCalculationMode || "TOTAL_MARKS");
      setPassPercent(String(gradingScale?.overallPassPercentage ?? ext?.defaultPassingMarks ?? 33));
      setDecimalPlaces(typeof ext?.decimalPlaces === "number" ? ext.decimalPlaces : 2);
      setAutoGrade(ext?.useGradingScale ?? true);
      setShowRank(settings.showRankOnReportCard);
      setPublishVerify(settings.requireApprovalBeforePublish);
      setScalePreset(ext?.gradingScalePreset || "STANDARD_7");
      setScaleEnabled(ext?.gradingScaleEnabled ?? true);
      setRules(ext?.resultRules ? { ...DEFAULT_RESULT_RULES, ...ext.resultRules } : DEFAULT_RESULT_RULES);
      setTemplates(
        Array.isArray(ext?.reportCardTemplates) && ext.reportCardTemplates.length > 0
          ? ext.reportCardTemplates
          : defaultTemplates(school?.name || workspace?.schoolName || "ScholoNix Academy"),
      );
      setIsDirty(false);
    }
  }, [gradingScale?.overallPassPercentage, school?.name, settings, workspace?.currentAcademicYear, workspace?.schoolName]);

  useEffect(() => {
    setExamTypes(serverExamTypes);
  }, [serverExamTypes]);

  useEffect(() => {
    if (gradingScale?.bands?.length) {
      setBands(gradingScale.bands);
    }
  }, [gradingScale]);

  const filteredExamTypes = useMemo(() => {
    const q = typeSearch.trim().toLowerCase();
    return examTypes.filter((et) => {
      const statusOk =
        typeFilter === "all" ||
        (typeFilter === "Active" && et.isActive) ||
        (typeFilter === "Inactive" && !et.isActive);
      const qOk =
        !q ||
        et.name.toLowerCase().includes(q) ||
        (et.code ?? "").toLowerCase().includes(q) ||
        (et.category ?? "").toLowerCase().includes(q);
      return statusOk && qOk;
    });
  }, [examTypes, typeFilter, typeSearch]);

  const filteredBands = useMemo(() => {
    const q = gradeSearch.trim().toLowerCase();
    return bands.filter(
      (b) => !q || b.grade.toLowerCase().includes(q) || b.remark.toLowerCase().includes(q),
    );
  }, [bands, gradeSearch]);

  const sampleSubjects = useMemo(() => {
    const unique = new Map<string, { subjectName: string; maxMarks: number; passingMarks: number }>();
    for (const p of workspace?.papers ?? []) {
      const key = p.subjectName.toLowerCase();
      if (!unique.has(key)) {
        unique.set(key, {
          subjectName: p.subjectName,
          maxMarks: p.maxMarks,
          passingMarks: p.passingMarks,
        });
      }
      if (unique.size >= 3) break;
    }
    if (unique.size === 0) {
      return [
        { subjectName: "Mathematics", maxMarks: 100, passingMarks: 33 },
        { subjectName: "Science", maxMarks: 80, passingMarks: 28 },
        { subjectName: "English", maxMarks: 100, passingMarks: 33 },
      ];
    }
    return Array.from(unique.values());
  }, [workspace?.papers]);

  const activeRulesCount = useMemo(() => {
    let count = 0;
    if (rules.subjectWisePassing) count += 1;
    if (rules.graceMarksEnabled) count += 1;
    if (rules.attendanceEligibilityEnabled) count += 1;
    count += rules.customRules.filter((r) => r.enabled).length;
    return count;
  }, [rules]);

  const persistGeneral = async () => {
    const passVal = Number(passPercent);
    setBusy(true);
    try {
      await onSaveSettings({
        ...makeCorePayload(settings),
        requireApprovalBeforePublish: publishVerify,
        showRankOnReportCard: showRank,
        extended: {
          ...(settings?.extended ?? {}),
          defaultAcademicYear: academicYear,
          resultCalculationMode: calcMode,
          defaultPassingMarks: passVal,
          decimalPlaces,
          useGradingScale: autoGrade,
          gradingScalePreset: scalePreset,
          gradingScaleEnabled: scaleEnabled,
        },
        examTypes,
        resultRules: rules,
        reportCardTemplates: templates,
      });
      if (gradingScale && passVal >= 1 && passVal <= 100 && passVal !== gradingScale.overallPassPercentage) {
        await onSaveGradingScale({
          roundingMode: gradingScale.roundingMode,
          overallPassPercentage: passVal,
          bands,
          settings: gradingScale.settings,
        });
      }
      setIsDirty(false);
      showToast(t("examSettings.toasts.generalSaved"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveGeneralClick = () => {
    if (!canManageSettings) {
      showToast(t("examSettings.readOnlyBanner"));
      return;
    }
    const passVal = Number(passPercent);
    if (!Number.isFinite(passVal) || passVal < 1 || passVal > 100) {
      showToast("Pass percentage must be between 1 and 100");
      return;
    }
    const prevPass = gradingScale?.overallPassPercentage ?? 33;
    if (passVal !== prevPass || !publishVerify) {
      setConfirmMsg(
        !publishVerify
          ? "Disabling Publish After Verification allows results to go live without approval. Continue?"
          : `Changing Pass Percentage to ${passVal}% will apply to all upcoming examination results. Published results remain unchanged.`,
      );
      setConfirmOpen(true);
    } else {
      void persistGeneral();
    }
  };

  const persistExamTypes = async (nextTypes: MobileExamTypeDefinition[]) => {
    setBusy(true);
    try {
      await onSaveSettings({
        ...makeCorePayload(settings),
        examTypes: nextTypes,
      });
      setExamTypes(nextTypes);
      showToast(t("examSettings.toasts.typesSaved"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setBusy(false);
    }
  };

  const openTypeSheet = (item: MobileExamTypeDefinition | null) => {
    setEditingType(item);
    setTfName(item?.name ?? "");
    setTfCode(item?.code ?? "");
    setTfCategory(item?.category ?? "Formative");
    setTfDuration(item?.durationMinutes ? String(item.durationMinutes) : "60");
    setTfDesc(item?.description ?? "");
    setTfActive(item ? item.isActive : true);
    setTfError(null);
    setTypeSheetOpen(true);
  };

  const handleSubmitType = async () => {
    const cleanName = tfName.trim();
    const cleanCode = tfCode.trim().toUpperCase();
    if (cleanName.length < 2) {
      setTfError("Enter an examination name (min 2 chars).");
      return;
    }
    const duplicate = examTypes.some(
      (et) =>
        et.id !== editingType?.id &&
        (et.name.toLowerCase() === cleanName.toLowerCase() ||
          (cleanCode && (et.code ?? "").toUpperCase() === cleanCode)),
    );
    if (duplicate) {
      setTfError("Exam type name or code already exists.");
      return;
    }
    const durNum = Math.min(600, Math.max(10, Number(tfDuration) || 60));
    const entry: MobileExamTypeDefinition = {
      id: editingType?.id ?? `type-${Date.now()}`,
      name: cleanName,
      code: cleanCode || cleanName.slice(0, 2).toUpperCase(),
      category: tfCategory,
      durationMinutes: durNum,
      description: tfDesc.trim() || "Configured examination type.",
      weightage: editingType?.weightage ?? null,
      isActive: tfActive,
      sortOrder: editingType?.sortOrder ?? examTypes.length + 1,
      linkedSchedulesCount: editingType?.linkedSchedulesCount ?? 0,
    };
    const nextList = editingType
      ? examTypes.map((x) => (x.id === editingType.id ? entry : x))
      : [entry, ...examTypes];
    setTypeSheetOpen(false);
    await persistExamTypes(nextList);
  };

  const persistBands = async (nextBands: MobileExamGradingBand[], nextPreset?: ScalePresetKey) => {
    if (nextBands.length < 2) {
      showToast("Provide at least 2 grade bands.");
      return;
    }
    setBusy(true);
    try {
      await onSaveGradingScale({
        roundingMode: gradingScale?.roundingMode ?? "NEAREST",
        overallPassPercentage: Math.max(1, Math.min(100, Number(passPercent) || 33)),
        bands: nextBands,
        settings: gradingScale?.settings,
      });
      setBands(nextBands);
      if (nextPreset) {
        setScalePreset(nextPreset);
        await onSaveSettings({
          ...makeCorePayload(settings),
          extended: { ...(settings?.extended ?? {}), gradingScalePreset: nextPreset },
        });
      }
      showToast(t("examSettings.toasts.gradingSaved"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setBusy(false);
    }
  };

  const openGradeSheet = (item: MobileExamGradingBand | null) => {
    setEditingBand(item);
    setGfName(item?.grade ?? "");
    setGfGp(item ? String(item.gradePoint) : "");
    setGfMin(item ? String(item.minPercentage) : "");
    setGfMax(item ? String(item.maxPercentage) : "");
    setGfRemark(item?.remark ?? "");
    setGfPassing(item ? item.isPassing : true);
    setGfError(null);
    setGradeSheetOpen(true);
  };

  const handleSubmitGrade = async () => {
    const cleanGrade = gfName.trim();
    const min = Number(gfMin);
    const max = Number(gfMax);
    const gp = Number(gfGp);
    if (!cleanGrade || !Number.isFinite(min) || !Number.isFinite(max) || !Number.isFinite(gp)) {
      setGfError("Complete grade label, GP, and percentage bounds.");
      return;
    }
    if (min < 0 || max > 100 || min > max) {
      setGfError("Minimum % must be between 0 and Maximum % (≤ 100).");
      return;
    }
    if (bands.some((b) => b.id !== editingBand?.id && b.grade.toLowerCase() === cleanGrade.toLowerCase())) {
      setGfError(`Grade "${cleanGrade}" already exists in this scale.`);
      return;
    }
    const overlaps = bands.some(
      (b) => b.id !== editingBand?.id && !(max < b.minPercentage || min > b.maxPercentage),
    );
    if (overlaps) {
      setGfError("Percentage range overlaps with an existing grade band.");
      return;
    }
    const nextBand: MobileExamGradingBand = {
      id: editingBand?.id ?? `band-${Date.now()}`,
      grade: cleanGrade,
      minPercentage: min,
      maxPercentage: max,
      gradePoint: Math.min(10, Math.max(0, gp)),
      remark: gfRemark.trim() || "Evaluated",
      isPassing: gfPassing,
    };
    const nextBands = editingBand
      ? bands.map((b) => (b.id === editingBand.id ? nextBand : b))
      : [nextBand, ...bands];
    setGradeSheetOpen(false);
    await persistBands(nextBands, "CUSTOM");
  };

  const persistRules = async (nextRules: MobileExamResultRules) => {
    setBusy(true);
    try {
      await onSaveSettings({
        ...makeCorePayload(settings),
        resultRules: nextRules,
      });
      setRules(nextRules);
      showToast(t("examSettings.toasts.rulesSaved"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setBusy(false);
    }
  };

  const persistTemplates = async (nextTemplates: MobileExamReportCardTemplate[]) => {
    setBusy(true);
    try {
      await onSaveSettings({
        ...makeCorePayload(settings),
        reportCardTemplates: nextTemplates,
      });
      setTemplates(nextTemplates);
      showToast(t("examSettings.toasts.templatesSaved"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setBusy(false);
    }
  };

  const openTplSheet = (item: MobileExamReportCardTemplate | null) => {
    setEditingTpl(item);
    setTplName(item?.name ?? "");
    setTplSchoolName(item?.schoolName ?? (school?.name || workspace?.schoolName || "ScholoNix Academy"));
    setTplSchoolAddr(item?.schoolAddress ?? "Main Campus");
    setTplDesc(item?.description ?? "");
    setTplRankAtt(item ? item.includeRankAndAttendance : true);
    setTplRemarks(item ? item.includeRemarks : true);
    setTplSigs(item ? item.includeSignatures : true);
    setTplError(null);
    setTplSheetOpen(true);
  };

  const handleSubmitTpl = async () => {
    const cleanName = tplName.trim();
    if (cleanName.length < 2) {
      setTplError("Enter a template name.");
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    const entry: MobileExamReportCardTemplate = {
      id: editingTpl?.id ?? `tpl-${Date.now()}`,
      name: cleanName,
      schoolName: tplSchoolName.trim() || school?.name || "ScholoNix",
      schoolAddress: tplSchoolAddr.trim(),
      description: tplDesc.trim() || "Custom school report card template.",
      includeRankAndAttendance: tplRankAtt,
      includeRemarks: tplRemarks,
      includeSignatures: tplSigs,
      isDefault: editingTpl ? editingTpl.isDefault : templates.length === 0,
      status: editingTpl?.status ?? "Active",
      updatedAt: today,
    };
    const nextList = editingTpl
      ? templates.map((tItem) => (tItem.id === editingTpl.id ? entry : tItem))
      : [...templates, entry];
    setTplSheetOpen(false);
    await persistTemplates(nextList);
  };

  if (loading && !settings) {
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
        {/* Gradient Header */}
        <LinearGradient
          colors={[palette.deepPurple, palette.primary, palette.electric]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.header}
        >
          <View style={styles.orbTop} pointerEvents="none" />
          <View style={styles.orbLeft} pointerEvents="none" />
          <Svg
            viewBox="0 0 393 56"
            style={styles.headerWave}
            preserveAspectRatio="none"
            pointerEvents="none"
          >
            <Path d="M0 40C96 10 218 58 393 16V56H0V40Z" fill="rgba(255,255,255,0.14)" />
          </Svg>

          <View style={[styles.headerRow, rtl && styles.rowReverse]}>
            <View style={[styles.headerLeft, rtl && styles.rowReverse]}>
              <Pressable
                onPress={onBack}
                accessibilityRole="button"
                accessibilityLabel={t("common.back")}
                style={styles.backBtn}
              >
                <ArrowLeft size={19} color="#FFFFFF" />
              </Pressable>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {t("examSettings.title")}
              </Text>
            </View>
            {settings?.extended?.settingsVersion ? (
              <View style={styles.versionPill}>
                <Text style={styles.versionText}>v{settings.extended.settingsVersion}</Text>
              </View>
            ) : null}
          </View>
        </LinearGradient>

        <View style={styles.main}>
          {/* Error or Read-Only Banners */}
          {errorMessage ? (
            <View style={[styles.banner, { backgroundColor: palette.dangerBg, borderColor: palette.dangerFg + "40" }]}>
              <Text style={[styles.bannerText, { color: palette.dangerFg }]}>{errorMessage}</Text>
            </View>
          ) : null}
          {!canManageSettings ? (
            <View style={[styles.banner, { backgroundColor: palette.blueBg, borderColor: palette.blueFg + "40" }]}>
              <Lock size={14} color={palette.blueFg} />
              <Text style={[styles.bannerText, { color: palette.blueFg }]}>
                {t("examSettings.readOnlyBanner")}
              </Text>
            </View>
          ) : null}

          {/* 4 Interactive Summary Cards */}
          <View style={[styles.summaryGrid, rtl && styles.rowReverse]}>
            {(
              [
                {
                  tab: "exam-types" as const,
                  count: examTypes.length,
                  label: t("examSettings.summary.examTypes"),
                  icon: <Calendar size={15} color={palette.primary} />,
                },
                {
                  tab: "grading" as const,
                  count: bands.length,
                  label: t("examSettings.summary.gradingScales"),
                  icon: <Layers size={15} color={palette.primary} />,
                },
                {
                  tab: "result-rules" as const,
                  count: activeRulesCount,
                  label: t("examSettings.summary.resultRules"),
                  icon: <FileText size={15} color={palette.primary} />,
                },
                {
                  tab: "report-cards" as const,
                  count: templates.length,
                  label: t("examSettings.summary.reportCards"),
                  icon: <BadgeCheck size={15} color={palette.primary} />,
                },
              ]
            ).map((card) => {
              const active = activeTab === card.tab;
              return (
                <Pressable
                  key={card.tab}
                  onPress={() => setActiveTab(card.tab)}
                  style={[
                    styles.summaryCard,
                    {
                      backgroundColor: palette.card,
                      borderColor: active ? palette.primary : palette.border,
                      borderWidth: active ? 2 : 1,
                    },
                  ]}
                >
                  <View style={styles.summaryTopRow}>
                    <View style={[styles.summaryIconBox, { backgroundColor: palette.lavender }]}>
                      {card.icon}
                    </View>
                    <Text
                      style={[
                        styles.summaryMetric,
                        { color: active ? palette.primary : palette.text },
                      ]}
                    >
                      {card.count}
                    </Text>
                  </View>
                  <Text
                    style={[styles.summaryLabel, { color: palette.muted }]}
                    numberOfLines={2}
                  >
                    {card.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* 5 Horizontally Scrollable Pill Tabs */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={[styles.tabsWrap, { backgroundColor: palette.card, borderColor: palette.border }]}
            contentContainerStyle={styles.tabsContent}
          >
            {(
              [
                { key: "general" as const, label: t("examSettings.tabs.general"), Icon: Settings },
                { key: "exam-types" as const, label: t("examSettings.tabs.examTypes"), Icon: GraduationCap },
                { key: "grading" as const, label: t("examSettings.tabs.grading"), Icon: BarChart3 },
                { key: "result-rules" as const, label: t("examSettings.tabs.resultRules"), Icon: ClipboardList },
                { key: "report-cards" as const, label: t("examSettings.tabs.reportCards"), Icon: FileText },
              ]
            ).map((tab) => {
              const active = activeTab === tab.key;
              const Icon = tab.Icon;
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
                      colors={[palette.primary, palette.deepPurple]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.tabActivePill}
                    >
                      <Icon size={14} color="#FFFFFF" />
                      <Text style={styles.tabActiveText}>{tab.label}</Text>
                    </LinearGradient>
                  ) : (
                    <View style={styles.tabInactivePill}>
                      <Icon size={14} color={palette.primary} />
                      <Text style={[styles.tabInactiveText, { color: palette.text }]}>
                        {tab.label}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>

          {/* TAB 1: GENERAL */}
          {activeTab === "general" ? (
            <View style={styles.stackMd}>
              <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
                {/* Academic Year */}
                <View style={[styles.settingRow, { borderBottomColor: palette.border }]}>
                  <View style={styles.settingLeft}>
                    <View style={[styles.settingIconBox, { backgroundColor: palette.lavender }]}>
                      <Calendar size={17} color={palette.primary} />
                    </View>
                    <View style={styles.settingTextWrap}>
                      <Text style={[styles.settingTitle, { color: palette.text }]}>
                        {t("examSettings.general.academicYear")}
                      </Text>
                      <Text style={[styles.settingDesc, { color: palette.muted }]}>
                        {t("examSettings.general.academicYearDesc")}
                      </Text>
                    </View>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.miniChipRow}>
                    {ACADEMIC_YEAR_OPTIONS.slice(0, 2).map((yr) => {
                      const active = academicYear === yr;
                      return (
                        <Pressable
                          key={yr}
                          disabled={!canManageSettings}
                          onPress={() => {
                            setAcademicYear(yr);
                            setIsDirty(true);
                          }}
                          style={[
                            styles.miniChip,
                            {
                              backgroundColor: active ? palette.primary : palette.subtle,
                              borderColor: active ? palette.primary : palette.border,
                            },
                          ]}
                        >
                          <Text style={[styles.miniChipText, { color: active ? "#FFFFFF" : palette.text }]}>
                            {yr}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>

                {/* Result Calculation */}
                <View style={[styles.settingRow, { borderBottomColor: palette.border }]}>
                  <View style={styles.settingLeft}>
                    <View style={[styles.settingIconBox, { backgroundColor: palette.lavender }]}>
                      <Calculator size={17} color={palette.primary} />
                    </View>
                    <View style={styles.settingTextWrap}>
                      <Text style={[styles.settingTitle, { color: palette.text }]}>
                        {t("examSettings.general.resultCalc")}
                      </Text>
                      <Text style={[styles.settingDesc, { color: palette.muted }]}>
                        {t("examSettings.general.resultCalcDesc")}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.miniChipRow}>
                    {(
                      [
                        { id: "TOTAL_MARKS" as const, lbl: "Total" },
                        { id: "SUBJECT_WISE_PCT" as const, lbl: "Sub %" },
                        { id: "WEIGHTED_AVG" as const, lbl: "Wt Avg" },
                      ]
                    ).map((opt) => {
                      const active = calcMode === opt.id;
                      return (
                        <Pressable
                          key={opt.id}
                          disabled={!canManageSettings}
                          onPress={() => {
                            setCalcMode(opt.id);
                            setIsDirty(true);
                          }}
                          style={[
                            styles.miniChip,
                            {
                              backgroundColor: active ? palette.primary : palette.subtle,
                              borderColor: active ? palette.primary : palette.border,
                            },
                          ]}
                        >
                          <Text style={[styles.miniChipText, { color: active ? "#FFFFFF" : palette.text }]}>
                            {opt.lbl}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* Pass Percentage */}
                <View style={[styles.settingRow, { borderBottomColor: palette.border }]}>
                  <View style={styles.settingLeft}>
                    <View style={[styles.settingIconBox, { backgroundColor: palette.lavender }]}>
                      <Percent size={17} color={palette.primary} />
                    </View>
                    <View style={styles.settingTextWrap}>
                      <Text style={[styles.settingTitle, { color: palette.text }]}>
                        {t("examSettings.general.passPercent")}
                      </Text>
                      <Text style={[styles.settingDesc, { color: palette.muted }]}>
                        {t("examSettings.general.passPercentDesc")}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.pctInputWrap, { borderColor: palette.border, backgroundColor: palette.inputBg }]}>
                    <TextInput
                      value={passPercent}
                      editable={canManageSettings}
                      onChangeText={(v) => {
                        setPassPercent(v.replace(/[^0-9.]/g, ""));
                        setIsDirty(true);
                      }}
                      keyboardType="decimal-pad"
                      style={[styles.pctInput, { color: palette.text }]}
                    />
                    <View style={[styles.pctSuffix, { backgroundColor: palette.lavender, borderLeftColor: palette.border }]}>
                      <Text style={[styles.pctSuffixText, { color: palette.muted }]}>%</Text>
                    </View>
                  </View>
                </View>

                {/* Decimal Precision */}
                <View style={[styles.settingRow, { borderBottomColor: palette.border }]}>
                  <View style={styles.settingLeft}>
                    <View style={[styles.settingIconBox, { backgroundColor: palette.lavender }]}>
                      <Sparkles size={17} color={palette.primary} />
                    </View>
                    <View style={styles.settingTextWrap}>
                      <Text style={[styles.settingTitle, { color: palette.text }]}>
                        {t("examSettings.general.decimalPrecision")}
                      </Text>
                      <Text style={[styles.settingDesc, { color: palette.muted }]}>
                        {t("examSettings.general.decimalPrecisionDesc")}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.miniChipRow}>
                    {[0, 1, 2].map((d) => {
                      const active = decimalPlaces === d;
                      return (
                        <Pressable
                          key={d}
                          disabled={!canManageSettings}
                          onPress={() => {
                            setDecimalPlaces(d);
                            setIsDirty(true);
                          }}
                          style={[
                            styles.miniChip,
                            {
                              backgroundColor: active ? palette.primary : palette.subtle,
                              borderColor: active ? palette.primary : palette.border,
                            },
                          ]}
                        >
                          <Text style={[styles.miniChipText, { color: active ? "#FFFFFF" : palette.text }]}>
                            {d} dp
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* Auto Grade Calculation */}
                <View style={[styles.settingRow, { borderBottomColor: palette.border }]}>
                  <View style={styles.settingLeft}>
                    <View style={[styles.settingIconBox, { backgroundColor: palette.lavender }]}>
                      <GraduationCap size={17} color={palette.primary} />
                    </View>
                    <View style={styles.settingTextWrap}>
                      <Text style={[styles.settingTitle, { color: palette.text }]}>
                        {t("examSettings.general.autoGrade")}
                      </Text>
                      <Text style={[styles.settingDesc, { color: palette.muted }]}>
                        {t("examSettings.general.autoGradeDesc")}
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={autoGrade}
                    disabled={!canManageSettings}
                    onValueChange={(v) => {
                      setAutoGrade(v);
                      setIsDirty(true);
                    }}
                    trackColor={{ false: palette.border, true: palette.primary }}
                  />
                </View>

                {/* Show Rank */}
                <View style={[styles.settingRow, { borderBottomColor: palette.border }]}>
                  <View style={styles.settingLeft}>
                    <View style={[styles.settingIconBox, { backgroundColor: palette.lavender }]}>
                      <Trophy size={17} color={palette.primary} />
                    </View>
                    <View style={styles.settingTextWrap}>
                      <Text style={[styles.settingTitle, { color: palette.text }]}>
                        {t("examSettings.general.showRank")}
                      </Text>
                      <Text style={[styles.settingDesc, { color: palette.muted }]}>
                        {t("examSettings.general.showRankDesc")}
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={showRank}
                    disabled={!canManageSettings}
                    onValueChange={(v) => {
                      setShowRank(v);
                      setIsDirty(true);
                    }}
                    trackColor={{ false: palette.border, true: palette.primary }}
                  />
                </View>

                {/* Publish After Verification */}
                <View style={styles.settingRowLast}>
                  <View style={styles.settingLeft}>
                    <View style={[styles.settingIconBox, { backgroundColor: palette.lavender }]}>
                      <ShieldCheck size={17} color={palette.primary} />
                    </View>
                    <View style={styles.settingTextWrap}>
                      <Text style={[styles.settingTitle, { color: palette.text }]}>
                        {t("examSettings.general.publishVerify")}
                      </Text>
                      <Text style={[styles.settingDesc, { color: palette.muted }]}>
                        {t("examSettings.general.publishVerifyDesc")}
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={publishVerify}
                    disabled={!canManageSettings}
                    onValueChange={(v) => {
                      setPublishVerify(v);
                      setIsDirty(true);
                    }}
                    trackColor={{ false: palette.border, true: palette.primary }}
                  />
                </View>
              </View>

              {/* Save Footer Card */}
              <View style={[styles.saveCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                {isDirty ? (
                  <View style={[styles.unsavedBar, { backgroundColor: palette.warningBg }]}>
                    <Text style={[styles.unsavedText, { color: palette.warningFg }]}>
                      {t("examSettings.general.unsavedBanner")}
                    </Text>
                    <Pressable
                      onPress={() => {
                        onRefresh();
                        setIsDirty(false);
                        showToast(t("examSettings.toasts.discarded"));
                      }}
                    >
                      <Text style={[styles.discardText, { color: palette.warningFg }]}>
                        {t("examSettings.general.discard")}
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
                <Pressable
                  disabled={busy || !canManageSettings}
                  onPress={handleSaveGeneralClick}
                  style={[styles.primaryPillWrap, (!canManageSettings || busy) && { opacity: 0.55 }]}
                >
                  <LinearGradient
                    colors={[palette.primary, palette.electric]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.primaryPill}
                  >
                    {busy ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Check size={16} color="#FFFFFF" />
                        <Text style={styles.primaryPillText}>
                          {t("examSettings.general.saveChanges")}
                        </Text>
                      </>
                    )}
                  </LinearGradient>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* TAB 2: EXAM TYPES */}
          {activeTab === "exam-types" ? (
            <View style={styles.stackSm}>
              <View style={styles.actionHeaderRow}>
                <View style={[styles.searchBox, { backgroundColor: palette.card, borderColor: palette.border }]}>
                  <Search size={15} color={palette.muted} />
                  <TextInput
                    value={typeSearch}
                    onChangeText={setTypeSearch}
                    placeholder="Search exam types or code..."
                    placeholderTextColor={palette.muted}
                    style={[styles.searchInput, { color: palette.text }]}
                  />
                </View>
                <Pressable
                  disabled={!canManageSettings}
                  onPress={() => openTypeSheet(null)}
                  style={[styles.addPillWrap, !canManageSettings && { opacity: 0.5 }]}
                >
                  <LinearGradient
                    colors={[palette.primary, palette.electric]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.addPill}
                  >
                    <Plus size={15} color="#FFFFFF" />
                    <Text style={styles.addPillText}>Add Type</Text>
                  </LinearGradient>
                </Pressable>
              </View>

              <View style={styles.chipRow}>
                {(["all", "Active", "Inactive"] as const).map((f) => {
                  const active = typeFilter === f;
                  return (
                    <Pressable
                      key={f}
                      onPress={() => setTypeFilter(f)}
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: active ? palette.primary : palette.card,
                          borderColor: active ? palette.primary : palette.border,
                        },
                      ]}
                    >
                      <Text style={[styles.filterChipText, { color: active ? "#FFFFFF" : palette.text }]}>
                        {f === "all" ? "All" : f}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {filteredExamTypes.length === 0 ? (
                <View style={[styles.emptyCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                  <GraduationCap size={26} color={palette.primary} />
                  <Text style={[styles.emptyTitle, { color: palette.text }]}>No matching exam types</Text>
                  <Text style={[styles.emptyDesc, { color: palette.muted }]}>
                    Try another search term or add a new examination type.
                  </Text>
                </View>
              ) : (
                filteredExamTypes.map((et) => (
                  <View
                    key={et.id}
                    style={[styles.itemCard, { backgroundColor: palette.card, borderColor: palette.border }]}
                  >
                    <View style={styles.itemTopRow}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.titleBadgeRow}>
                          <Text style={[styles.itemTitle, { color: palette.text }]} numberOfLines={1}>
                            {et.name}
                          </Text>
                          {et.code ? (
                            <View style={[styles.codeBadge, { backgroundColor: palette.lavender }]}>
                              <Text style={[styles.codeBadgeText, { color: palette.primary }]}>
                                {et.code}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={[styles.itemCat, { color: palette.primary }]}>
                          {et.category || "Summative"}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.statusPill,
                          { backgroundColor: et.isActive ? palette.successBg : palette.warningBg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            { color: et.isActive ? palette.successFg : palette.warningFg },
                          ]}
                        >
                          {et.isActive ? "Active" : "Inactive"}
                        </Text>
                      </View>
                    </View>

                    {et.description ? (
                      <Text style={[styles.itemDesc, { color: palette.muted }]}>{et.description}</Text>
                    ) : null}

                    <View style={[styles.itemFooter, { borderTopColor: palette.border }]}>
                      <Text style={[styles.itemMeta, { color: palette.muted }]}>
                        {et.durationMinutes ? `${et.durationMinutes} mins` : "Duration flexible"}
                        {et.linkedSchedulesCount ? ` • ${et.linkedSchedulesCount} linked` : ""}
                      </Text>
                      <View style={styles.iconActionsRow}>
                        <Pressable
                          disabled={!canManageSettings}
                          onPress={() => openTypeSheet(et)}
                          style={[
                            styles.circleBtn,
                            { backgroundColor: palette.lavender, opacity: canManageSettings ? 1 : 0.45 },
                          ]}
                        >
                          <Edit3 size={14} color={palette.primary} />
                        </Pressable>
                        <Pressable
                          disabled={!canManageSettings}
                          onPress={() => setDeleteTypeTarget(et)}
                          style={[
                            styles.circleBtn,
                            { backgroundColor: palette.dangerBg, opacity: canManageSettings ? 1 : 0.45 },
                          ]}
                        >
                          <Trash2 size={14} color={palette.dangerFg} />
                        </Pressable>
                      </View>
                    </View>
                  </View>
                ))
              )}
            </View>
          ) : null}

          {/* TAB 3: GRADING */}
          {activeTab === "grading" ? (
            <View style={styles.stackSm}>
              <View style={[styles.presetCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={[styles.settingTitle, { color: palette.text }]}>
                    Active Grading Scale
                  </Text>
                  <View style={styles.miniChipRow}>
                    {(
                      [
                        { key: "STANDARD_7" as const, lbl: "7-Point" },
                        { key: "SENIOR_9" as const, lbl: "9-Point" },
                      ]
                    ).map((p) => {
                      const active = scalePreset === p.key;
                      return (
                        <Pressable
                          key={p.key}
                          disabled={!canManageSettings}
                          onPress={() =>
                            void persistBands(
                              p.key === "STANDARD_7" ? STANDARD_7_BANDS : SENIOR_9_BANDS,
                              p.key,
                            )
                          }
                          style={[
                            styles.miniChip,
                            {
                              backgroundColor: active ? palette.primary : palette.subtle,
                              borderColor: active ? palette.primary : palette.border,
                            },
                          ]}
                        >
                          <Text style={[styles.miniChipText, { color: active ? "#FFFFFF" : palette.text }]}>
                            {p.lbl}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
                <Switch
                  value={scaleEnabled}
                  disabled={!canManageSettings}
                  onValueChange={(v) => {
                    setScaleEnabled(v);
                    void onSaveSettings({
                      ...makeCorePayload(settings),
                      extended: { ...(settings?.extended ?? {}), gradingScaleEnabled: v },
                    }).then(() => showToast(v ? "Grading scale enabled" : "Grading scale disabled"));
                  }}
                  trackColor={{ false: palette.border, true: palette.primary }}
                />
              </View>

              <View style={styles.actionHeaderRow}>
                <View style={[styles.searchBox, { backgroundColor: palette.card, borderColor: palette.border }]}>
                  <Search size={15} color={palette.muted} />
                  <TextInput
                    value={gradeSearch}
                    onChangeText={setGradeSearch}
                    placeholder="Search grade or remark..."
                    placeholderTextColor={palette.muted}
                    style={[styles.searchInput, { color: palette.text }]}
                  />
                </View>
                <Pressable
                  disabled={!canManageSettings}
                  onPress={() => openGradeSheet(null)}
                  style={[styles.addPillWrap, !canManageSettings && { opacity: 0.5 }]}
                >
                  <LinearGradient
                    colors={[palette.primary, palette.electric]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.addPill}
                  >
                    <Plus size={15} color="#FFFFFF" />
                    <Text style={styles.addPillText}>Add Grade</Text>
                  </LinearGradient>
                </Pressable>
              </View>

              {filteredBands.map((b, idx) => (
                <View
                  key={b.id}
                  style={[styles.gradeRowCard, { backgroundColor: palette.card, borderColor: palette.border }]}
                >
                  <View style={styles.gradeLeft}>
                    <View style={[styles.gradeBadgeBox, { backgroundColor: palette.lavender }]}>
                      <Text style={[styles.gradeBadgeText, { color: palette.primary }]}>{b.grade}</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.titleBadgeRow}>
                        <Text style={[styles.itemTitle, { color: palette.text }]}>
                          {b.minPercentage}% – {b.maxPercentage}%
                        </Text>
                        <View style={[styles.codeBadge, { backgroundColor: palette.blueBg }]}>
                          <Text style={[styles.codeBadgeText, { color: palette.blueFg }]}>
                            GP {b.gradePoint.toFixed(1)}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.itemMeta, { color: palette.muted }]} numberOfLines={1}>
                        {b.remark}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.iconActionsRow}>
                    {idx > 0 && canManageSettings ? (
                      <Pressable
                        onPress={() => {
                          const next = [...bands];
                          const realIdx = next.findIndex((x) => x.id === b.id);
                          if (realIdx > 0) {
                            [next[realIdx - 1], next[realIdx]] = [next[realIdx]!, next[realIdx - 1]!];
                            void persistBands(next);
                          }
                        }}
                        style={[styles.circleBtn, { backgroundColor: palette.subtle }]}
                      >
                        <ArrowUp size={13} color={palette.muted} />
                      </Pressable>
                    ) : null}
                    <Pressable
                      disabled={!canManageSettings}
                      onPress={() => openGradeSheet(b)}
                      style={[
                        styles.circleBtn,
                        { backgroundColor: palette.lavender, opacity: canManageSettings ? 1 : 0.45 },
                      ]}
                    >
                      <Edit3 size={13} color={palette.primary} />
                    </Pressable>
                    <Pressable
                      disabled={!canManageSettings || bands.length <= 2}
                      onPress={() => void persistBands(bands.filter((x) => x.id !== b.id))}
                      style={[
                        styles.circleBtn,
                        {
                          backgroundColor: palette.dangerBg,
                          opacity: canManageSettings && bands.length > 2 ? 1 : 0.4,
                        },
                      ]}
                    >
                      <Trash2 size={13} color={palette.dangerFg} />
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          {/* TAB 4: RESULT RULES */}
          {activeTab === "result-rules" ? (
            <View style={styles.stackSm}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>Core &amp; Custom Rules</Text>
                <Pressable
                  disabled={!canManageSettings}
                  onPress={() => {
                    setRfName("");
                    setRfDesc("");
                    setRfError(null);
                    setRuleSheetOpen(true);
                  }}
                  style={[styles.addPillWrap, !canManageSettings && { opacity: 0.5 }]}
                >
                  <LinearGradient
                    colors={[palette.primary, palette.electric]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.addPill}
                  >
                    <Plus size={14} color="#FFFFFF" />
                    <Text style={styles.addPillText}>Add Rule</Text>
                  </LinearGradient>
                </Pressable>
              </View>

              {/* Overall Passing Criteria */}
              <View style={[styles.itemCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <View style={styles.itemTopRow}>
                  <View style={styles.settingLeft}>
                    <View style={[styles.settingIconBox, { backgroundColor: palette.lavender }]}>
                      <ShieldCheck size={16} color={palette.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: palette.text }]}>Overall Passing Criteria</Text>
                      <Text style={[styles.itemMeta, { color: palette.muted }]}>Minimum aggregate &amp; subject thresholds</Text>
                    </View>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: palette.successBg }]}>
                    <Text style={[styles.statusPillText, { color: palette.successFg }]}>ON</Text>
                  </View>
                </View>
                <View style={[styles.twoCol, { borderTopColor: palette.border, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 }]}>
                  <View style={styles.col}>
                    <Text style={[styles.fieldLabel, { color: palette.muted }]}>Overall Min %</Text>
                    <TextInput
                      editable={canManageSettings}
                      value={String(rules.overallMinPct)}
                      onChangeText={(v) =>
                        setRules((r) => ({ ...r, overallMinPct: Math.min(100, Math.max(0, Number(v) || 0)) }))
                      }
                      keyboardType="number-pad"
                      style={[styles.textInput, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={[styles.fieldLabel, { color: palette.muted }]}>Subject Min %</Text>
                    <TextInput
                      editable={canManageSettings}
                      value={String(rules.subjectMinPct)}
                      onChangeText={(v) =>
                        setRules((r) => ({ ...r, subjectMinPct: Math.min(100, Math.max(0, Number(v) || 0)) }))
                      }
                      keyboardType="number-pad"
                      style={[styles.textInput, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
                    />
                  </View>
                </View>
              </View>

              {/* Subject-wise Passing */}
              <View style={[styles.itemCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <View style={styles.itemTopRow}>
                  <View style={styles.settingLeft}>
                    <View style={[styles.settingIconBox, { backgroundColor: palette.lavender }]}>
                      <BookOpen size={16} color={palette.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: palette.text }]}>Subject-wise Passing</Text>
                      <Text style={[styles.itemMeta, { color: palette.muted }]}>Different max &amp; pass marks per subject</Text>
                    </View>
                  </View>
                  <Switch
                    disabled={!canManageSettings}
                    value={rules.subjectWisePassing}
                    onValueChange={(v) => setRules((r) => ({ ...r, subjectWisePassing: v }))}
                    trackColor={{ false: palette.border, true: palette.primary }}
                  />
                </View>
                <View style={[styles.threeColPreview, { backgroundColor: palette.subtle }]}>
                  {sampleSubjects.map((sub) => (
                    <View key={sub.subjectName} style={styles.previewSubCol}>
                      <Text style={[styles.previewSubName, { color: palette.muted }]} numberOfLines={1}>
                        {sub.subjectName}
                      </Text>
                      <Text style={[styles.previewSubVal, { color: palette.text }]}>
                        {sub.passingMarks} / {sub.maxMarks}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>

              {/* Grace Marks Policy */}
              <View style={[styles.itemCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <View style={styles.itemTopRow}>
                  <View style={styles.settingLeft}>
                    <View style={[styles.settingIconBox, { backgroundColor: palette.warningBg }]}>
                      <Sparkles size={16} color={palette.warningFg} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: palette.text }]}>Grace Marks Policy</Text>
                      <Text style={[styles.itemMeta, { color: palette.muted }]}>Audit-logged borderline pass support</Text>
                    </View>
                  </View>
                  <Switch
                    disabled={!canManageSettings}
                    value={rules.graceMarksEnabled}
                    onValueChange={(v) => setRules((r) => ({ ...r, graceMarksEnabled: v }))}
                    trackColor={{ false: palette.border, true: palette.primary }}
                  />
                </View>
                <View style={[styles.twoCol, { borderTopColor: palette.border, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 }]}>
                  <View style={styles.col}>
                    <Text style={[styles.fieldLabel, { color: palette.muted }]}>Max Grace Marks</Text>
                    <TextInput
                      editable={canManageSettings}
                      value={String(rules.maxGraceMarks)}
                      onChangeText={(v) =>
                        setRules((r) => ({ ...r, maxGraceMarks: Math.min(20, Math.max(0, Number(v) || 0)) }))
                      }
                      keyboardType="number-pad"
                      style={[styles.textInput, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={[styles.fieldLabel, { color: palette.muted }]}>Eligibility</Text>
                    <View style={styles.miniChipRow}>
                      {(["MAX_1_SUBJECT", "MAX_2_SUBJECTS"] as const).map((el) => {
                        const active = rules.graceEligibility === el;
                        return (
                          <Pressable
                            key={el}
                            disabled={!canManageSettings}
                            onPress={() => setRules((r) => ({ ...r, graceEligibility: el }))}
                            style={[
                              styles.miniChip,
                              {
                                backgroundColor: active ? palette.primary : palette.subtle,
                                borderColor: active ? palette.primary : palette.border,
                              },
                            ]}
                          >
                            <Text style={[styles.miniChipText, { color: active ? "#FFFFFF" : palette.text }]}>
                              {el === "MAX_1_SUBJECT" ? "1 subj" : "2 subj"}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </View>
              </View>

              {/* Attendance Eligibility */}
              <View style={[styles.itemCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <View style={styles.itemTopRow}>
                  <View style={styles.settingLeft}>
                    <View style={[styles.settingIconBox, { backgroundColor: palette.blueBg }]}>
                      <CheckCircle2 size={16} color={palette.blueFg} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: palette.text }]}>
                        Attendance Eligibility ({rules.minAttendancePct}%)
                      </Text>
                      <Text style={[styles.itemMeta, { color: palette.muted }]}>
                        Enforced during result verification
                      </Text>
                    </View>
                  </View>
                  <Switch
                    disabled={!canManageSettings}
                    value={rules.attendanceEligibilityEnabled}
                    onValueChange={(v) => setRules((r) => ({ ...r, attendanceEligibilityEnabled: v }))}
                    trackColor={{ false: palette.border, true: palette.primary }}
                  />
                </View>
              </View>

              {/* Custom Rules */}
              {rules.customRules.map((cr) => (
                <View
                  key={cr.id}
                  style={[styles.itemCard, { backgroundColor: palette.card, borderColor: palette.border }]}
                >
                  <View style={styles.itemTopRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.itemTitle, { color: palette.text }]}>{cr.name}</Text>
                      <Text style={[styles.itemMeta, { color: palette.muted }]}>{cr.description}</Text>
                    </View>
                    <Pressable
                      disabled={!canManageSettings}
                      onPress={() =>
                        setRules((r) => ({
                          ...r,
                          customRules: r.customRules.filter((x) => x.id !== cr.id),
                        }))
                      }
                      style={[
                        styles.circleBtn,
                        { backgroundColor: palette.dangerBg, opacity: canManageSettings ? 1 : 0.45 },
                      ]}
                    >
                      <Trash2 size={13} color={palette.dangerFg} />
                    </Pressable>
                  </View>
                </View>
              ))}

              <Pressable
                disabled={busy || !canManageSettings}
                onPress={() => void persistRules(rules)}
                style={[styles.primaryPillWrap, (!canManageSettings || busy) && { opacity: 0.55 }]}
              >
                <LinearGradient
                  colors={[palette.primary, palette.electric]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.primaryPill}
                >
                  <Check size={16} color="#FFFFFF" />
                  <Text style={styles.primaryPillText}>Save Result Rules</Text>
                </LinearGradient>
              </Pressable>
            </View>
          ) : null}

          {/* TAB 5: REPORT CARDS */}
          {activeTab === "report-cards" ? (
            <View style={styles.stackSm}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>Available Templates</Text>
                <Pressable
                  disabled={!canManageSettings}
                  onPress={() => openTplSheet(null)}
                  style={[styles.addPillWrap, !canManageSettings && { opacity: 0.5 }]}
                >
                  <LinearGradient
                    colors={[palette.primary, palette.electric]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.addPill}
                  >
                    <Plus size={14} color="#FFFFFF" />
                    <Text style={styles.addPillText}>Create</Text>
                  </LinearGradient>
                </Pressable>
              </View>

              {templates.map((tpl) => (
                <View
                  key={tpl.id}
                  style={[
                    styles.itemCard,
                    {
                      backgroundColor: palette.card,
                      borderColor: tpl.isDefault ? palette.primary : palette.border,
                      borderWidth: tpl.isDefault ? 1.5 : 1,
                    },
                  ]}
                >
                  <View style={styles.tplTopRow}>
                    <View style={[styles.tplThumb, { backgroundColor: palette.subtle, borderColor: palette.border }]}>
                      <View style={[styles.thumbBarLg, { backgroundColor: palette.primary }]} />
                      <View style={styles.thumbLines}>
                        <View style={[styles.thumbLine, { backgroundColor: palette.border }]} />
                        <View style={[styles.thumbLineShort, { backgroundColor: palette.border }]} />
                        <View style={[styles.thumbLineShort, { backgroundColor: palette.border }]} />
                      </View>
                      <View style={[styles.thumbSig, { backgroundColor: palette.electric }]} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.titleBadgeRow}>
                        <Text style={[styles.itemTitle, { color: palette.text }]} numberOfLines={1}>
                          {tpl.name}
                        </Text>
                        {tpl.isDefault ? (
                          <View style={[styles.codeBadge, { backgroundColor: palette.lavender }]}>
                            <Text style={[styles.codeBadgeText, { color: palette.primary }]}>Default</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={[styles.itemDesc, { color: palette.muted }]} numberOfLines={2}>
                        {tpl.description}
                      </Text>
                      <View style={styles.metaPillRow}>
                        <View style={[styles.statusPill, { backgroundColor: palette.successBg }]}>
                          <Text style={[styles.statusPillText, { color: palette.successFg }]}>{tpl.status}</Text>
                        </View>
                        <Text style={[styles.itemMeta, { color: palette.muted }]}>
                          Updated {formatDateShort(tpl.updatedAt)}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={[styles.itemFooter, { borderTopColor: palette.border }]}>
                    <View style={styles.iconActionsRow}>
                      <Pressable
                        onPress={() => setPreviewTpl(tpl)}
                        style={[styles.miniPillBtn, { backgroundColor: palette.lavender }]}
                      >
                        <Eye size={13} color={palette.primary} />
                        <Text style={[styles.miniPillText, { color: palette.primary }]}>Preview</Text>
                      </Pressable>
                      {!tpl.isDefault && canManageSettings ? (
                        <Pressable
                          onPress={() =>
                            void persistTemplates(
                              templates.map((x) => ({ ...x, isDefault: x.id === tpl.id })),
                            )
                          }
                          style={[styles.miniPillBtn, { backgroundColor: palette.blueBg }]}
                        >
                          <Text style={[styles.miniPillText, { color: palette.blueFg }]}>Set Default</Text>
                        </Pressable>
                      ) : null}
                    </View>

                    <View style={styles.iconActionsRow}>
                      <Pressable
                        disabled={!canManageSettings}
                        onPress={() => {
                          const copy: MobileExamReportCardTemplate = {
                            ...tpl,
                            id: `tpl-${Date.now()}`,
                            name: `${tpl.name} (Copy)`,
                            isDefault: false,
                            updatedAt: new Date().toISOString().slice(0, 10),
                          };
                          void persistTemplates([...templates, copy]);
                        }}
                        style={[
                          styles.circleBtn,
                          { backgroundColor: palette.subtle, opacity: canManageSettings ? 1 : 0.45 },
                        ]}
                      >
                        <Copy size={13} color={palette.muted} />
                      </Pressable>
                      <Pressable
                        disabled={!canManageSettings}
                        onPress={() => openTplSheet(tpl)}
                        style={[
                          styles.circleBtn,
                          { backgroundColor: palette.lavender, opacity: canManageSettings ? 1 : 0.45 },
                        ]}
                      >
                        <Edit3 size={13} color={palette.primary} />
                      </Pressable>
                      <Pressable
                        disabled={!canManageSettings}
                        onPress={() => {
                          if (tpl.isDefault) {
                            showToast("Select another default template before deleting this one");
                            return;
                          }
                          void persistTemplates(templates.filter((x) => x.id !== tpl.id));
                        }}
                        style={[
                          styles.circleBtn,
                          { backgroundColor: palette.dangerBg, opacity: canManageSettings ? 1 : 0.45 },
                        ]}
                      >
                        <Trash2 size={13} color={palette.dangerFg} />
                      </Pressable>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Sensitive Change Confirmation Modal */}
      {confirmOpen ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setConfirmOpen(false)}>
          <View style={[styles.modalOverlay, { backgroundColor: palette.overlay }]}>
            <View style={[styles.modalCard, { backgroundColor: palette.card }]}>
              <View style={styles.modalHeader}>
                <View style={[styles.settingIconBox, { backgroundColor: palette.warningBg }]}>
                  <AlertTriangle size={18} color={palette.warningFg} />
                </View>
                <Text style={[styles.modalTitle, { color: palette.text, flex: 1 }]}>
                  {t("examSettings.general.confirmTitle")}
                </Text>
              </View>
              <Text style={[styles.itemDesc, { color: palette.muted }]}>{confirmMsg}</Text>
              <View style={styles.twoColBtns}>
                <Pressable
                  onPress={() => setConfirmOpen(false)}
                  style={[styles.secondaryBtn, { borderColor: palette.border }]}
                >
                  <Text style={[styles.secondaryBtnText, { color: palette.text }]}>{t("common.cancel")}</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setConfirmOpen(false);
                    void persistGeneral();
                  }}
                  style={styles.primaryPillWrap}
                >
                  <LinearGradient
                    colors={[palette.primary, palette.electric]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.primaryPill}
                  >
                    <Text style={styles.primaryPillText}>{t("examSettings.general.confirmBtn")}</Text>
                  </LinearGradient>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}

      {/* Exam Type Add/Edit Modal */}
      {typeSheetOpen ? (
        <Modal visible transparent animationType="slide" onRequestClose={() => setTypeSheetOpen(false)}>
          <View style={[styles.modalOverlay, { backgroundColor: palette.overlay }]}>
            <View style={[styles.modalCard, { backgroundColor: palette.card }]}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: palette.text }]}>
                  {editingType ? "Edit Exam Type" : "Add Exam Type"}
                </Text>
                <Pressable onPress={() => setTypeSheetOpen(false)} style={styles.closeBtn}>
                  <X size={18} color={palette.muted} />
                </Pressable>
              </View>
              {tfError ? (
                <View style={[styles.errBox, { backgroundColor: palette.dangerBg }]}>
                  <Text style={[styles.errText, { color: palette.dangerFg }]}>{tfError}</Text>
                </View>
              ) : null}
              <View style={styles.twoCol}>
                <View style={{ flex: 2 }}>
                  <Text style={[styles.fieldLabel, { color: palette.muted }]}>Examination Name</Text>
                  <TextInput
                    value={tfName}
                    onChangeText={setTfName}
                    placeholder="e.g. Unit Test – 3"
                    placeholderTextColor={palette.muted}
                    style={[styles.textInput, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: palette.muted }]}>Code</Text>
                  <TextInput
                    value={tfCode}
                    onChangeText={setTfCode}
                    maxLength={6}
                    autoCapitalize="characters"
                    placeholder="UT3"
                    placeholderTextColor={palette.muted}
                    style={[styles.textInput, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
                  />
                </View>
              </View>
              <Text style={[styles.fieldLabel, { color: palette.muted }]}>Category</Text>
              <View style={styles.chipRow}>
                {CATEGORY_OPTIONS.map((c) => {
                  const active = tfCategory === c;
                  return (
                    <Pressable
                      key={c}
                      onPress={() => setTfCategory(c)}
                      style={[
                        styles.miniChip,
                        { backgroundColor: active ? palette.primary : palette.subtle, borderColor: active ? palette.primary : palette.border },
                      ]}
                    >
                      <Text style={[styles.miniChipText, { color: active ? "#FFFFFF" : palette.text }]}>{c}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={[styles.fieldLabel, { color: palette.muted }]}>Default Duration (mins)</Text>
              <TextInput
                value={tfDuration}
                onChangeText={setTfDuration}
                keyboardType="number-pad"
                style={[styles.textInput, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
              />
              <Text style={[styles.fieldLabel, { color: palette.muted }]}>Description</Text>
              <TextInput
                value={tfDesc}
                onChangeText={setTfDesc}
                placeholder="Short purpose and schedule notes..."
                placeholderTextColor={palette.muted}
                style={[styles.textInput, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
              />
              <View style={styles.switchRow}>
                <Text style={[styles.fieldLabel, { color: palette.text, marginTop: 0 }]}>Active Status</Text>
                <Switch
                  value={tfActive}
                  onValueChange={setTfActive}
                  trackColor={{ false: palette.border, true: palette.primary }}
                />
              </View>
              <Pressable onPress={() => void handleSubmitType()} style={styles.primaryPillWrap}>
                <LinearGradient colors={[palette.primary, palette.electric]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.primaryPill}>
                  <Text style={styles.primaryPillText}>Save Exam Type</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </Modal>
      ) : null}

      {/* Delete Exam Type Confirmation Modal */}
      {deleteTypeTarget ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setDeleteTypeTarget(null)}>
          <View style={[styles.modalOverlay, { backgroundColor: palette.overlay }]}>
            <View style={[styles.modalCard, { backgroundColor: palette.card }]}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>Delete Exam Type?</Text>
              <Text style={[styles.itemDesc, { color: palette.muted }]}>
                {(deleteTypeTarget.linkedSchedulesCount ?? 0) > 0
                  ? `${deleteTypeTarget.name} is linked to ${deleteTypeTarget.linkedSchedulesCount} active exam schedule(s). Reassign or remove those schedules before deleting.`
                  : `Are you sure you want to delete "${deleteTypeTarget.name}"?`}
              </Text>
              <View style={styles.twoColBtns}>
                <Pressable
                  onPress={() => setDeleteTypeTarget(null)}
                  style={[styles.secondaryBtn, { borderColor: palette.border }]}
                >
                  <Text style={[styles.secondaryBtnText, { color: palette.text }]}>Cancel</Text>
                </Pressable>
                <Pressable
                  disabled={(deleteTypeTarget.linkedSchedulesCount ?? 0) > 0}
                  onPress={() => {
                    const id = deleteTypeTarget.id;
                    setDeleteTypeTarget(null);
                    void persistExamTypes(examTypes.filter((x) => x.id !== id));
                  }}
                  style={[
                    styles.dangerBtn,
                    {
                      backgroundColor: "#EC4899",
                      opacity: (deleteTypeTarget.linkedSchedulesCount ?? 0) > 0 ? 0.45 : 1,
                    },
                  ]}
                >
                  <Text style={styles.primaryPillText}>Delete</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}

      {/* Grade Add/Edit Modal */}
      {gradeSheetOpen ? (
        <Modal visible transparent animationType="slide" onRequestClose={() => setGradeSheetOpen(false)}>
          <View style={[styles.modalOverlay, { backgroundColor: palette.overlay }]}>
            <View style={[styles.modalCard, { backgroundColor: palette.card }]}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: palette.text }]}>
                  {editingBand ? `Edit Grade ${editingBand.grade}` : "Add Grade"}
                </Text>
                <Pressable onPress={() => setGradeSheetOpen(false)} style={styles.closeBtn}>
                  <X size={18} color={palette.muted} />
                </Pressable>
              </View>
              {gfError ? (
                <View style={[styles.errBox, { backgroundColor: palette.dangerBg }]}>
                  <Text style={[styles.errText, { color: palette.dangerFg }]}>{gfError}</Text>
                </View>
              ) : null}
              <View style={styles.twoCol}>
                <View style={styles.col}>
                  <Text style={[styles.fieldLabel, { color: palette.muted }]}>Grade Name</Text>
                  <TextInput value={gfName} onChangeText={setGfName} placeholder="e.g. A+" placeholderTextColor={palette.muted} style={[styles.textInput, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]} />
                </View>
                <View style={styles.col}>
                  <Text style={[styles.fieldLabel, { color: palette.muted }]}>Grade Point</Text>
                  <TextInput value={gfGp} onChangeText={setGfGp} keyboardType="decimal-pad" placeholder="10.0" placeholderTextColor={palette.muted} style={[styles.textInput, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]} />
                </View>
              </View>
              <View style={styles.twoCol}>
                <View style={styles.col}>
                  <Text style={[styles.fieldLabel, { color: palette.muted }]}>Minimum %</Text>
                  <TextInput value={gfMin} onChangeText={setGfMin} keyboardType="decimal-pad" placeholder="90" placeholderTextColor={palette.muted} style={[styles.textInput, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]} />
                </View>
                <View style={styles.col}>
                  <Text style={[styles.fieldLabel, { color: palette.muted }]}>Maximum %</Text>
                  <TextInput value={gfMax} onChangeText={setGfMax} keyboardType="decimal-pad" placeholder="100" placeholderTextColor={palette.muted} style={[styles.textInput, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]} />
                </View>
              </View>
              <Text style={[styles.fieldLabel, { color: palette.muted }]}>Description</Text>
              <TextInput value={gfRemark} onChangeText={setGfRemark} placeholder="e.g. Outstanding performance" placeholderTextColor={palette.muted} style={[styles.textInput, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]} />
              <View style={styles.switchRow}>
                <Text style={[styles.fieldLabel, { color: palette.text, marginTop: 0 }]}>Passing Grade</Text>
                <Switch value={gfPassing} onValueChange={setGfPassing} trackColor={{ false: palette.border, true: palette.primary }} />
              </View>
              <Pressable onPress={() => void handleSubmitGrade()} style={styles.primaryPillWrap}>
                <LinearGradient colors={[palette.primary, palette.electric]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.primaryPill}>
                  <Text style={styles.primaryPillText}>Save Grade</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </Modal>
      ) : null}

      {/* Custom Rule Modal */}
      {ruleSheetOpen ? (
        <Modal visible transparent animationType="slide" onRequestClose={() => setRuleSheetOpen(false)}>
          <View style={[styles.modalOverlay, { backgroundColor: palette.overlay }]}>
            <View style={[styles.modalCard, { backgroundColor: palette.card }]}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: palette.text }]}>Add Custom Result Rule</Text>
                <Pressable onPress={() => setRuleSheetOpen(false)} style={styles.closeBtn}>
                  <X size={18} color={palette.muted} />
                </Pressable>
              </View>
              {rfError ? (
                <View style={[styles.errBox, { backgroundColor: palette.dangerBg }]}>
                  <Text style={[styles.errText, { color: palette.dangerFg }]}>{rfError}</Text>
                </View>
              ) : null}
              <Text style={[styles.fieldLabel, { color: palette.muted }]}>Rule Name</Text>
              <TextInput value={rfName} onChangeText={setRfName} placeholder="e.g. Best of 5 Subjects" placeholderTextColor={palette.muted} style={[styles.textInput, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]} />
              <Text style={[styles.fieldLabel, { color: palette.muted }]}>Condition &amp; Behavior</Text>
              <TextInput value={rfDesc} onChangeText={setRfDesc} multiline numberOfLines={2} placeholder="Describe how this rule affects total marks or pass status..." placeholderTextColor={palette.muted} style={[styles.textArea, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]} />
              <Pressable
                onPress={() => {
                  if (rfName.trim().length < 2 || rfDesc.trim().length < 2) {
                    setRfError("Enter both rule name and description.");
                    return;
                  }
                  const newRule: MobileExamCustomResultRule = {
                    id: `rule-${Date.now()}`,
                    name: rfName.trim(),
                    description: rfDesc.trim(),
                    enabled: true,
                    createdAt: new Date().toISOString(),
                  };
                  setRuleSheetOpen(false);
                  void persistRules({ ...rules, customRules: [...rules.customRules, newRule] });
                }}
                style={styles.primaryPillWrap}
              >
                <LinearGradient colors={[palette.primary, palette.electric]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.primaryPill}>
                  <Text style={styles.primaryPillText}>Save Custom Rule</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </Modal>
      ) : null}

      {/* Report Card Template Modal */}
      {tplSheetOpen ? (
        <Modal visible transparent animationType="slide" onRequestClose={() => setTplSheetOpen(false)}>
          <View style={[styles.modalOverlay, { backgroundColor: palette.overlay }]}>
            <View style={[styles.modalCard, { backgroundColor: palette.card }]}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: palette.text }]}>
                  {editingTpl ? "Edit Report Card Template" : "Create Report Card Template"}
                </Text>
                <Pressable onPress={() => setTplSheetOpen(false)} style={styles.closeBtn}>
                  <X size={18} color={palette.muted} />
                </Pressable>
              </View>
              {tplError ? (
                <View style={[styles.errBox, { backgroundColor: palette.dangerBg }]}>
                  <Text style={[styles.errText, { color: palette.dangerFg }]}>{tplError}</Text>
                </View>
              ) : null}
              <Text style={[styles.fieldLabel, { color: palette.muted }]}>Template Name</Text>
              <TextInput value={tplName} onChangeText={setTplName} placeholder="e.g. Annual Term Report Card" placeholderTextColor={palette.muted} style={[styles.textInput, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]} />
              <Text style={[styles.fieldLabel, { color: palette.muted }]}>School Name</Text>
              <TextInput value={tplSchoolName} onChangeText={setTplSchoolName} style={[styles.textInput, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]} />
              <Text style={[styles.fieldLabel, { color: palette.muted }]}>School Address</Text>
              <TextInput value={tplSchoolAddr} onChangeText={setTplSchoolAddr} style={[styles.textInput, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]} />
              <Text style={[styles.fieldLabel, { color: palette.muted }]}>Description</Text>
              <TextInput value={tplDesc} onChangeText={setTplDesc} placeholder="Full term report with attendance & signatures" placeholderTextColor={palette.muted} style={[styles.textInput, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]} />
              <View style={[styles.checkBoxCard, { backgroundColor: palette.subtle }]}>
                <View style={styles.switchRow}>
                  <Text style={[styles.itemMeta, { color: palette.text }]}>Rank &amp; Attendance Summary</Text>
                  <Switch value={tplRankAtt} onValueChange={setTplRankAtt} trackColor={{ false: palette.border, true: palette.primary }} />
                </View>
                <View style={styles.switchRow}>
                  <Text style={[styles.itemMeta, { color: palette.text }]}>Teacher &amp; Principal Remarks</Text>
                  <Switch value={tplRemarks} onValueChange={setTplRemarks} trackColor={{ false: palette.border, true: palette.primary }} />
                </View>
                <View style={styles.switchRow}>
                  <Text style={[styles.itemMeta, { color: palette.text }]}>Signature Fields</Text>
                  <Switch value={tplSigs} onValueChange={setTplSigs} trackColor={{ false: palette.border, true: palette.primary }} />
                </View>
              </View>
              <Pressable onPress={() => void handleSubmitTpl()} style={styles.primaryPillWrap}>
                <LinearGradient colors={[palette.primary, palette.electric]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.primaryPill}>
                  <Text style={styles.primaryPillText}>Save Template</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </Modal>
      ) : null}

      {/* Report Card Preview Modal */}
      {previewTpl ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setPreviewTpl(null)}>
          <View style={[styles.modalOverlay, { backgroundColor: palette.overlay }]}>
            <View style={[styles.modalCard, { backgroundColor: palette.card }]}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: palette.text }]}>Report Card Preview</Text>
                <Pressable onPress={() => setPreviewTpl(null)} style={styles.closeBtn}>
                  <X size={18} color={palette.muted} />
                </Pressable>
              </View>
              <View style={[styles.previewSheet, { backgroundColor: palette.subtle, borderColor: palette.border }]}>
                <View style={[styles.previewHeader, { borderBottomColor: palette.border }]}>
                  <Text style={[styles.previewSchool, { color: palette.primary }]}>{previewTpl.schoolName}</Text>
                  <Text style={[styles.itemMeta, { color: palette.muted }]}>
                    {previewTpl.schoolAddress} • {academicYear}
                  </Text>
                  <Text style={[styles.settingTitle, { color: palette.text, marginTop: 4 }]}>{previewTpl.name}</Text>
                </View>
                {sampleSubjects.map((s) => (
                  <View key={s.subjectName} style={styles.previewRow}>
                    <Text style={[styles.itemMeta, { color: palette.text }]}>{s.subjectName}</Text>
                    <Text style={[styles.itemMeta, { color: palette.primary, fontWeight: "700" }]}>
                      {Math.round(s.maxMarks * 0.86)} / {s.maxMarks} (A)
                    </Text>
                  </View>
                ))}
                {previewTpl.includeRemarks ? (
                  <Text style={[styles.itemMeta, { color: palette.muted, marginTop: 6 }]}>
                    Remarks: Consistent analytical performance.
                  </Text>
                ) : null}
                {previewTpl.includeSignatures ? (
                  <View style={[styles.previewRow, { marginTop: 10 }]}>
                    <Text style={[styles.itemMeta, { color: palette.muted }]}>Class Teacher</Text>
                    <Text style={[styles.itemMeta, { color: palette.muted }]}>Principal</Text>
                  </View>
                ) : null}
              </View>
              {onGenerateSamplePdf ? (
                <Pressable
                  onPress={() => {
                    const tpl = previewTpl;
                    setPreviewTpl(null);
                    void onGenerateSamplePdf({
                      schoolName: tpl.schoolName,
                      studentName: "Sample Student",
                      studentMeta: "Class IX – A | SAMPLE-001",
                      examTitle: tpl.name,
                      examDate: new Date().toISOString().slice(0, 10),
                      academicYear,
                      obtainedMarks: 241,
                      maxMarks: 280,
                      percentage: 86.07,
                      grade: "A",
                      subjects: sampleSubjects.map((s) => ({
                        subject: s.subjectName,
                        marksObtained: Math.round(s.maxMarks * 0.86),
                        maxMarks: s.maxMarks,
                        percentage: 86,
                        grade: "A",
                      })),
                    });
                    showToast("Sample PDF generated");
                  }}
                  style={styles.primaryPillWrap}
                >
                  <LinearGradient colors={[palette.primary, palette.electric]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.primaryPill}>
                    <Text style={styles.primaryPillText}>Generate Sample PDF</Text>
                  </LinearGradient>
                </Pressable>
              ) : null}
            </View>
          </View>
        </Modal>
      ) : null}

      {/* Toast */}
      {toast ? (
        <View
          accessibilityLiveRegion="polite"
          style={[styles.toast, { backgroundColor: mode === "dark" ? "#F8FAFC" : "#17172E" }]}
        >
          <CheckCircle2 size={15} color="#10B981" />
          <Text style={[styles.toastText, { color: mode === "dark" ? "#0F172A" : "#FFFFFF" }]}>
            {toast}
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
  orbTop: {
    position: "absolute",
    top: -40,
    right: -30,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  orbLeft: {
    position: "absolute",
    top: 24,
    left: -28,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "rgba(40,120,240,0.28)",
  },
  headerWave: { position: "absolute", left: 0, right: 0, bottom: 0, height: 48, width: "100%" },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  headerTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "700" },
  versionPill: {
    backgroundColor: "rgba(255,255,255,0.2)",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  versionText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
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
  summaryGrid: { flexDirection: "row", gap: 6 },
  summaryCard: {
    flex: 1,
    borderRadius: 16,
    padding: 8,
    justifyContent: "space-between",
    gap: 6,
  },
  summaryTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 2 },
  summaryIconBox: { width: 26, height: 26, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  summaryMetric: { fontSize: 16, fontWeight: "800" },
  summaryLabel: { fontSize: 10, fontWeight: "600", lineHeight: 12 },
  tabsWrap: { borderRadius: 999, borderWidth: 1, padding: 4 },
  tabsContent: { flexDirection: "row", alignItems: "center", gap: 4 },
  tabTouch: { borderRadius: 999, overflow: "hidden" },
  tabActivePill: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  tabActiveText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  tabInactivePill: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 999 },
  tabInactiveText: { fontSize: 12, fontWeight: "600" },
  stackMd: { gap: 12 },
  stackSm: { gap: 8 },
  card: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 12 },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  settingRowLast: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 12,
  },
  settingLeft: { flexDirection: "row", alignItems: "center", gap: 9, flex: 1, minWidth: 0 },
  settingIconBox: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  settingTextWrap: { flex: 1, minWidth: 0 },
  settingTitle: { fontSize: 13, fontWeight: "700" },
  settingDesc: { fontSize: 11, marginTop: 1 },
  miniChipRow: { flexDirection: "row", gap: 4, flexWrap: "wrap" },
  miniChip: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, borderWidth: 1 },
  miniChipText: { fontSize: 10, fontWeight: "700" },
  pctInputWrap: { flexDirection: "row", alignItems: "center", borderRadius: 10, borderWidth: 1, overflow: "hidden" },
  pctInput: { width: 46, paddingHorizontal: 8, paddingVertical: 6, fontSize: 12, fontWeight: "700", textAlign: "center" },
  pctSuffix: { paddingHorizontal: 8, paddingVertical: 6, borderLeftWidth: 1 },
  pctSuffixText: { fontSize: 12, fontWeight: "700" },
  saveCard: { borderRadius: 20, borderWidth: 1, padding: 12, gap: 10 },
  unsavedBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  unsavedText: { fontSize: 12, fontWeight: "700" },
  discardText: { fontSize: 12, fontWeight: "700", textDecorationLine: "underline" },
  primaryPillWrap: { borderRadius: 999, overflow: "hidden", flex: 1 },
  primaryPill: {
    height: 44,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 18,
  },
  primaryPillText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  actionHeaderRow: { flexDirection: "row", alignItems: "center", gap: 8 },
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
  addPillWrap: { borderRadius: 999, overflow: "hidden" },
  addPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 999,
  },
  addPillText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  chipRow: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  filterChipText: { fontSize: 11, fontWeight: "700" },
  itemCard: { borderRadius: 18, borderWidth: 1, padding: 12, gap: 8 },
  itemTopRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 },
  titleBadgeRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  itemTitle: { fontSize: 14, fontWeight: "700" },
  itemCat: { fontSize: 11, fontWeight: "600", marginTop: 1 },
  itemDesc: { fontSize: 12, lineHeight: 16 },
  itemMeta: { fontSize: 11, fontWeight: "500" },
  codeBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  codeBadgeText: { fontSize: 10, fontWeight: "800" },
  statusPill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  statusPillText: { fontSize: 10, fontWeight: "700" },
  itemFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  iconActionsRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  circleBtn: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  presetCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  gradeRowCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  gradeLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 },
  gradeBadgeBox: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  gradeBadgeText: { fontSize: 15, fontWeight: "800" },
  sectionHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionTitle: { fontSize: 15, fontWeight: "700" },
  twoCol: { flexDirection: "row", gap: 8 },
  col: { flex: 1, gap: 4 },
  threeColPreview: { flexDirection: "row", borderRadius: 10, padding: 8, gap: 6 },
  previewSubCol: { flex: 1, alignItems: "center" },
  previewSubName: { fontSize: 10, fontWeight: "600" },
  previewSubVal: { fontSize: 12, fontWeight: "800", marginTop: 2 },
  tplTopRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  tplThumb: {
    width: 46,
    height: 62,
    borderRadius: 8,
    borderWidth: 1,
    padding: 5,
    justifyContent: "space-between",
  },
  thumbBarLg: { height: 6, width: "100%", borderRadius: 3, opacity: 0.7 },
  thumbLines: { gap: 4 },
  thumbLine: { height: 3, width: "100%", borderRadius: 2 },
  thumbLineShort: { height: 3, width: "75%", borderRadius: 2 },
  thumbSig: { height: 4, width: "50%", alignSelf: "flex-end", borderRadius: 2, opacity: 0.6 },
  metaPillRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 5 },
  miniPillBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  miniPillText: { fontSize: 11, fontWeight: "700" },
  emptyCard: { borderRadius: 18, borderWidth: 1, paddingVertical: 28, paddingHorizontal: 16, alignItems: "center", gap: 6 },
  emptyTitle: { fontSize: 14, fontWeight: "700" },
  emptyDesc: { fontSize: 12, textAlign: "center" },
  modalOverlay: { flex: 1, justifyContent: "center", padding: 16 },
  modalCard: { borderRadius: 22, padding: 16, gap: 10, maxHeight: "88%" },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  modalTitle: { fontSize: 16, fontWeight: "700" },
  closeBtn: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  fieldLabel: { fontSize: 11, fontWeight: "700", marginTop: 2 },
  textInput: { height: 40, borderRadius: 10, borderWidth: 1, paddingHorizontal: 10, fontSize: 13 },
  textArea: { minHeight: 68, borderRadius: 10, borderWidth: 1, padding: 10, fontSize: 13, textAlignVertical: "top" },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 3 },
  checkBoxCard: { borderRadius: 12, padding: 10, gap: 4 },
  errBox: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 },
  errText: { fontSize: 12, fontWeight: "600" },
  twoColBtns: { flexDirection: "row", gap: 8, marginTop: 6 },
  secondaryBtn: { flex: 1, height: 42, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  secondaryBtnText: { fontSize: 13, fontWeight: "700" },
  dangerBtn: { flex: 1, height: 42, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  previewSheet: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 6 },
  previewHeader: { alignItems: "center", paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  previewSchool: { fontSize: 14, fontWeight: "800" },
  previewRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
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
    elevation: 6,
  },
  toastText: { fontSize: 12, fontWeight: "700" },
});
