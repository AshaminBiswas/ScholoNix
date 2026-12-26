import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
  useWindowDimensions,
} from "react-native";
import { useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import Svg, { Path, Rect } from "react-native-svg";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpDown,
  BookOpen,
  Calculator,
  Calendar,
  CalendarCheck,
  CalendarX,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit3,
  Eye,
  Filter,
  FlaskConical,
  GraduationCap,
  Info,
  Laptop,
  MapPin,
  MoreHorizontal,
  PenLine,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
  type TeacherExamPaperOption,
} from "@scholonix/mobile-shared";
import { useSmoothKeyTransition } from "@scholonix/mobile-ui";
import {
  AnimatedScaleTile,
  ErrorBanner,
  OfflineBanner,
  PrimaryButton,
  ScreenScaffold,
  StaggeredSection,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type ScheduleTab = "upcoming" | "completed" | "all";
type ScheduleStatus = "Published" | "Draft" | "Completed";
type ExamTypeLabel = "Written" | "Unit Test" | "Practical" | "Oral / Viva";

interface ExamScheduleRow {
  id: string;
  examId: string;
  examName: string;
  examType: ExamTypeLabel;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  examDate: string;
  startTime: string;
  endTime: string;
  venue: string;
  maxMarks: number;
  passingMarks: number;
  instructions: string;
  status: ScheduleStatus;
}

interface SubjectRowDraft {
  key: string;
  subjectName: string;
  examDate: string;
  startTime: string;
  endTime: string;
  venue: string;
  maxMarksText: string;
  passingMarksText: string;
}

const ACTIVE_GRADIENT: readonly [string, string] = ["#6815F5", "#1535D9"];
const TAB_GRADIENT: readonly [string, string] = ["#080B63", "#6815F5"];
const EXAM_TYPES: ExamTypeLabel[] = ["Written", "Unit Test", "Practical", "Oral / Viva"];
const ACADEMIC_YEARS = ["2026 – 2027", "2025 – 2026"] as const;
const DEFAULT_VENUES = ["Exam Hall – A", "Exam Hall – B", "Science Lab – 1", "Room 101"] as const;
const PER_PAGE = 5;

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatDateDisplay(isoDate: string): string {
  if (!isoDate) return "—";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatTime12(time24: string): string {
  if (!time24 || !time24.includes(":")) return time24 || "—";
  const [hStr, mStr] = time24.split(":");
  let h = Number(hStr);
  const m = mStr || "00";
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${String(h).padStart(2, "0")}:${m} ${ampm}`;
}

function computeDuration(start: string, end: string): string {
  if (!start || !end) return "—";
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if ([sh, sm, eh, em].some((v) => !Number.isFinite(v))) return "—";
  const diff = (eh! * 60 + em!) - (sh! * 60 + sm!);
  if (diff <= 0) return "Invalid";
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;
  if (hrs && mins) return `${hrs}h ${mins}m`;
  if (hrs) return `${hrs}h`;
  return `${mins}m`;
}

function normalizeExamType(raw?: string | null, label?: string | null): ExamTypeLabel {
  if (label && EXAM_TYPES.includes(label as ExamTypeLabel)) {
    return label as ExamTypeLabel;
  }
  const upper = (raw ?? "").toUpperCase();
  if (upper.includes("UNIT")) return "Unit Test";
  if (upper.includes("PRACTICAL")) return "Practical";
  if (upper.includes("ORAL") || upper.includes("VIVA")) return "Oral / Viva";
  return "Written";
}

function mapPaperToScheduleRow(p: TeacherExamPaperOption): ExamScheduleRow {
  let status: ScheduleStatus = "Published";
  if (p.paperStatus === "DRAFT" || (!p.paperStatus && p.examStatus === "DRAFT")) {
    status = "Draft";
  } else if (p.paperStatus === "COMPLETED" || (!p.paperStatus && p.examStatus === "PUBLISHED")) {
    status = "Completed";
  }
  return {
    id: p.paperId,
    examId: p.examId,
    examName: p.examTitle,
    examType: normalizeExamType(p.examType, p.examTypeLabel),
    academicYear: p.academicYear || "2026 – 2027",
    className: p.className,
    sectionName: p.sectionName || "A",
    subjectName: p.subjectName,
    examDate: p.examDate || getTodayIso(),
    startTime: p.startTime || "10:00",
    endTime: p.endTime || "12:30",
    venue: p.roomName?.trim() || "Exam Hall – A",
    maxMarks: p.maxMarks || 100,
    passingMarks: p.passingMarks || 35,
    instructions:
      p.instructions?.trim() ||
      "Carry your school ID card and required stationery. Report 15 minutes before the exam time.",
    status,
  };
}

function makeSubjectRowKey(): string {
  return `sr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function HeroCalendarArt() {
  return (
    <View style={styles.heroArtBox}>
      <Svg width={70} height={58} viewBox="0 0 70 58" fill="none">
        <Rect x={8} y={10} width={54} height={42} rx={10} fill="rgba(255,255,255,0.18)" />
        <Rect x={8} y={10} width={54} height={13} rx={6} fill="rgba(255,255,255,0.28)" />
        <Path
          d="M21 6V14M49 6V14"
          stroke="#FFFFFF"
          strokeWidth={3}
          strokeLinecap="round"
        />
        <Rect x={16} y={29} width={10} height={8} rx={2.5} fill="#FFFFFF" />
        <Rect x={30} y={29} width={10} height={8} rx={2.5} fill="rgba(255,255,255,0.72)" />
        <Rect x={44} y={29} width={10} height={8} rx={2.5} fill="rgba(255,255,255,0.45)" />
        <Rect x={16} y={40} width={10} height={7} rx={2.5} fill="rgba(255,255,255,0.65)" />
        <Rect x={30} y={40} width={10} height={7} rx={2.5} fill="#34D399" />
      </Svg>
    </View>
  );
}

export default function TeacherExamScheduleScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const isDark = mode === "dark";
  const { width } = useWindowDimensions();
  const contentMaxWidth = width >= 900 ? 780 : width >= 640 ? 600 : 480;

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const sendTeacherAction = useDriverStore((s) => s.sendTeacherAction);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherPortal(),
    staleTime: 25_000,
  });

  const portal = portalQuery.data;
  const surfaceCardBg = isDark ? tokens.surfaceCard : "#FFFFFF";
  const inputBg = isDark ? tokens.surfaceElevated : "#F7F8FF";
  const subtleBorder = isDark ? tokens.surfaceBorder : "#E5E7F5";

  // List & Filter State
  const [activeTab, setActiveTab] = useState<ScheduleTab>("upcoming");
  const [examFilter, setExamFilter] = useState("all");
  const [yearFilter, setYearFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortAsc, setSortAsc] = useState(true);
  const [advClass, setAdvClass] = useState("all");
  const [advSection, setAdvSection] = useState("all");
  const [advStatus, setAdvStatus] = useState<"all" | ScheduleStatus>("all");
  const [advVenue, setAdvVenue] = useState("all");
  const [page, setPage] = useState(1);

  // Micro-interaction & Modal State
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [pickerModal, setPickerModal] = useState<
    | null
    | "filterExam"
    | "filterYear"
    | "advFilter"
    | "formType"
    | "formYear"
    | "formClass"
    | "formSection"
    | "formStatus"
    | "instructionsInfo"
  >(null);
  const [subjectPickerRowKey, setSubjectPickerRowKey] = useState<string | null>(null);
  const [viewingItem, setViewingItem] = useState<ExamScheduleRow | null>(null);
  const [deletingItem, setDeletingItem] = useState<ExamScheduleRow | null>(null);
  const [lastDeletedSnapshot, setLastDeletedSnapshot] = useState<ExamScheduleRow | null>(null);

  // Form Modal State (Create / Edit)
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ExamScheduleRow | null>(null);
  const [fExamName, setFExamName] = useState("");
  const [fExamType, setFExamType] = useState<ExamTypeLabel>("Written");
  const [fAcademicYear, setFAcademicYear] = useState<string>(ACADEMIC_YEARS[0]);
  const [fClassName, setFClassName] = useState("");
  const [fSectionName, setFSectionName] = useState("A");
  const [fStatus, setFStatus] = useState<ScheduleStatus>("Published");
  const [fInstructions, setFInstructions] = useState(
    "Carry your school ID card and required stationery. Report 15 minutes before the exam time.",
  );
  const [fSubjectRows, setFSubjectRows] = useState<SubjectRowDraft[]>([]);
  const [formDirty, setFormDirty] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [unsavedModalOpen, setUnsavedModalOpen] = useState(false);

  const [busyAction, setBusyAction] = useState(false);
  const [toast, setToast] = useState<{
    text: string;
    ok: boolean;
    canUndo?: boolean;
  } | null>(null);

  const tabTransitionStyle = useSmoothKeyTransition(activeTab, 8);
  const spinAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (Platform.OS === "web") return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.05,
          duration: 1100,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1100,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), toast.canUndo ? 4200 : 2500);
    return () => clearTimeout(id);
  }, [toast]);

  const showToast = (text: string, ok = true, canUndo = false) => {
    setToast({ text, ok, canUndo });
  };

  const triggerRefresh = async () => {
    spinAnim.setValue(0);
    Animated.timing(spinAnim, {
      toValue: 1,
      duration: 600,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    await portalQuery.refetch();
    showToast("Schedules synced");
  };

  const spinInterpolate = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  // Derive teacher-scoped Class, Section, Subject, Venue & Schedule lists from SaaS
  const scheduleRows = useMemo<ExamScheduleRow[]>(() => {
    return (portal?.assignedExamPapers ?? []).map(mapPaperToScheduleRow);
  }, [portal?.assignedExamPapers]);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const a of portal?.classAssignments ?? []) {
      if (a.className) set.add(a.className);
    }
    for (const r of portal?.rosterStudents ?? []) {
      if (r.className) set.add(r.className);
    }
    for (const s of scheduleRows) {
      if (s.className) set.add(s.className);
    }
    if (set.size === 0) return ["Class VIII", "Class IX", "Class X"];
    return Array.from(set).sort();
  }, [portal?.classAssignments, portal?.rosterStudents, scheduleRows]);

  const sectionOptions = useMemo(() => {
    const set = new Set<string>(["A"]);
    for (const a of portal?.classAssignments ?? []) {
      if (a.sectionName) set.add(a.sectionName);
    }
    for (const r of portal?.rosterStudents ?? []) {
      if (r.sectionName) set.add(r.sectionName);
    }
    for (const s of scheduleRows) {
      if (s.sectionName && s.sectionName !== "ALL") set.add(s.sectionName);
    }
    return Array.from(set).sort();
  }, [portal?.classAssignments, portal?.rosterStudents, scheduleRows]);

  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    for (const a of portal?.classAssignments ?? []) {
      if (a.subjectName && a.subjectName.toLowerCase() !== "class teacher") {
        set.add(a.subjectName);
      }
    }
    for (const s of portal?.teacher?.subjects ?? []) {
      if (s && s.toLowerCase() !== "class teacher") set.add(s);
    }
    for (const r of scheduleRows) {
      if (r.subjectName) set.add(r.subjectName);
    }
    if (set.size === 0) {
      return ["English", "Mathematics", "Science", "Social Science", "Hindi", "Computer Science"];
    }
    return Array.from(set).sort();
  }, [portal?.classAssignments, portal?.teacher?.subjects, scheduleRows]);

  const examNameOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of scheduleRows) set.add(s.examName);
    return Array.from(set);
  }, [scheduleRows]);

  const venueOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_VENUES);
    for (const s of scheduleRows) {
      if (s.venue) set.add(s.venue);
    }
    return Array.from(set);
  }, [scheduleRows]);

  // Tab Counts
  const tabCounts = useMemo(() => {
    const upcoming = scheduleRows.filter((s) => s.status !== "Completed").length;
    const completed = scheduleRows.filter((s) => s.status === "Completed").length;
    return {
      upcoming,
      completed,
      all: scheduleRows.length,
    };
  }, [scheduleRows]);

  // Earliest Upcoming Published Exam Badge
  const nextExamId = useMemo(() => {
    const published = scheduleRows
      .filter((s) => s.status === "Published")
      .sort((a, b) => a.examDate.localeCompare(b.examDate) || a.startTime.localeCompare(b.startTime));
    return published[0]?.id ?? null;
  }, [scheduleRows]);

  // Filtered & Sorted Rows
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scheduleRows
      .filter((item) => {
        if (activeTab === "upcoming" && item.status === "Completed") return false;
        if (activeTab === "completed" && item.status !== "Completed") return false;
        if (examFilter !== "all" && item.examName !== examFilter) return false;
        if (yearFilter !== "all" && item.academicYear !== yearFilter) return false;
        if (advClass !== "all" && item.className !== advClass) return false;
        if (advSection !== "all" && item.sectionName !== advSection) return false;
        if (advStatus !== "all" && item.status !== advStatus) return false;
        if (advVenue !== "all" && item.venue !== advVenue) return false;
        if (q) {
          const hay =
            `${item.subjectName} ${item.examName} ${item.venue} ${item.className} ${item.sectionName} ${formatDateDisplay(item.examDate)}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const cmp = a.examDate.localeCompare(b.examDate) || a.startTime.localeCompare(b.startTime);
        return sortAsc ? cmp : -cmp;
      });
  }, [
    activeTab,
    advClass,
    advSection,
    advStatus,
    advVenue,
    examFilter,
    scheduleRows,
    searchQuery,
    sortAsc,
    yearFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredRows.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);

  const activeAdvFilters = useMemo(() => {
    const list: string[] = [];
    if (advClass !== "all") list.push(advClass);
    if (advSection !== "all") list.push(`Sec ${advSection}`);
    if (advStatus !== "all") list.push(advStatus);
    if (advVenue !== "all") list.push(advVenue);
    return list;
  }, [advClass, advSection, advStatus, advVenue]);

  const resetAllFilters = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExamFilter("all");
    setYearFilter("all");
    setSearchQuery("");
    setAdvClass("all");
    setAdvSection("all");
    setAdvStatus("all");
    setAdvVenue("all");
    setPage(1);
  };

  // Visual Helpers
  const getSubjectMeta = (subject: string) => {
    const lower = subject.toLowerCase();
    if (lower.includes("math")) {
      return {
        bg: tokens.blueTintBg,
        fg: tokens.blueTintText,
        icon: <Calculator size={19} color={tokens.blueTintText} />,
      };
    }
    if (lower.includes("science") || lower.includes("phys") || lower.includes("chem") || lower.includes("bio")) {
      return {
        bg: tokens.successTintBg,
        fg: tokens.successTintText,
        icon: <FlaskConical size={19} color={tokens.successTintText} />,
      };
    }
    if (lower.includes("social") || lower.includes("hist") || lower.includes("geo")) {
      return {
        bg: tokens.warningTintBg,
        fg: tokens.warningTintText,
        icon: <Users size={19} color={tokens.warningTintText} />,
      };
    }
    if (lower.includes("comp") || lower.includes("it")) {
      return {
        bg: tokens.tealTintBg,
        fg: tokens.tealTintText,
        icon: <Laptop size={19} color={tokens.tealTintText} />,
      };
    }
    if (lower.includes("hindi") || lower.includes("beng") || lower.includes("sans")) {
      return {
        bg: tokens.pinkTintBg,
        fg: tokens.pinkTintText,
        icon: <PenLine size={19} color={tokens.pinkTintText} />,
      };
    }
    return {
      bg: tokens.lavenderBg,
      fg: tokens.primary,
      icon: <BookOpen size={19} color={tokens.primary} />,
    };
  };

  const getStatusBadgeStyle = (status: ScheduleStatus) => {
    if (status === "Published") {
      return { bg: tokens.successTintBg, fg: tokens.successTintText };
    }
    if (status === "Completed") {
      return { bg: tokens.blueTintBg, fg: tokens.blueTintText };
    }
    return { bg: tokens.warningTintBg, fg: tokens.warningTintText };
  };

  // Open Create / Edit Modal
  const openCreateOrEdit = (item: ExamScheduleRow | null) => {
    setFormError(null);
    setFormDirty(false);
    if (item) {
      setEditingItem(item);
      setFExamName(item.examName);
      setFExamType(item.examType);
      setFAcademicYear(item.academicYear || ACADEMIC_YEARS[0]);
      setFClassName(item.className);
      setFSectionName(item.sectionName || "A");
      setFStatus(item.status);
      setFInstructions(item.instructions);
      setFSubjectRows([
        {
          key: makeSubjectRowKey(),
          subjectName: item.subjectName,
          examDate: item.examDate,
          startTime: item.startTime,
          endTime: item.endTime,
          venue: item.venue,
          maxMarksText: String(item.maxMarks),
          passingMarksText: String(item.passingMarks),
        },
      ]);
    } else {
      setEditingItem(null);
      setFExamName(examFilter !== "all" ? examFilter : "Half Yearly Examination");
      setFExamType("Written");
      setFAcademicYear(yearFilter !== "all" ? yearFilter : ACADEMIC_YEARS[0]);
      setFClassName(classOptions[0] || "Class IX");
      setFSectionName(sectionOptions[0] || "A");
      setFStatus("Published");
      setFInstructions(
        "Carry your school ID card and required stationery. Report 15 minutes before the exam time.",
      );
      setFSubjectRows([
        {
          key: makeSubjectRowKey(),
          subjectName: subjectOptions[0] || "Mathematics",
          examDate: addDaysIso(7),
          startTime: "10:00",
          endTime: "12:30",
          venue: DEFAULT_VENUES[0],
          maxMarksText: "100",
          passingMarksText: "35",
        },
      ]);
    }
    setFormOpen(true);
  };

  const attemptCloseForm = () => {
    if (formDirty && !busyAction) {
      setUnsavedModalOpen(true);
      return;
    }
    setFormOpen(false);
  };

  const addSubjectRow = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const nextSubject =
      subjectOptions.find((s) => !fSubjectRows.some((r) => r.subjectName === s)) ??
      subjectOptions[0] ??
      "Mathematics";
    setFSubjectRows((prev) => [
      ...prev,
      {
        key: makeSubjectRowKey(),
        subjectName: nextSubject,
        examDate: addDaysIso(7 + prev.length * 2),
        startTime: "10:00",
        endTime: "12:30",
        venue: DEFAULT_VENUES[0],
        maxMarksText: "100",
        passingMarksText: "35",
      },
    ]);
    setFormDirty(true);
  };

  const removeSubjectRow = (key: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setFSubjectRows((prev) => prev.filter((r) => r.key !== key));
    setFormDirty(true);
  };

  const updateSubjectRow = (key: string, patch: Partial<SubjectRowDraft>) => {
    setFSubjectRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    setFormDirty(true);
    if (formError) setFormError(null);
  };

  const handleSaveSchedule = async (targetStatusOverride?: ScheduleStatus) => {
    setFormError(null);
    const cleanExamName = fExamName.trim();
    if (cleanExamName.length < 2) {
      setFormError("Please enter an Examination Name (min 2 characters).");
      return;
    }
    if (!fClassName.trim()) {
      setFormError("Please select a Class.");
      return;
    }
    if (fSubjectRows.length === 0) {
      setFormError("Please add at least one subject schedule.");
      return;
    }

    const papersPayload: Array<{
      id?: string | null;
      subjectName: string;
      examDate: string;
      startTime: string;
      endTime: string;
      roomName: string;
      maxMarks: number;
      passingMarks: number;
    }> = [];

    for (let i = 0; i < fSubjectRows.length; i++) {
      const row = fSubjectRows[i]!;
      const dateStr = row.examDate.trim();
      const startStr = row.startTime.trim();
      const endStr = row.endTime.trim();
      const venueStr = row.venue.trim();
      const maxM = Number(row.maxMarksText);
      const passM = Number(row.passingMarksText);

      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        setFormError(`Subject #${i + 1} (${row.subjectName}): Use YYYY-MM-DD date format.`);
        return;
      }
      if (!/^\d{2}:\d{2}$/.test(startStr) || !/^\d{2}:\d{2}$/.test(endStr)) {
        setFormError(`Subject #${i + 1} (${row.subjectName}): Use HH:mm 24-hour time format.`);
        return;
      }
      if (endStr <= startStr) {
        setFormError(`Subject #${i + 1} (${row.subjectName}): End time must be after start time.`);
        return;
      }
      if (!venueStr) {
        setFormError(`Subject #${i + 1} (${row.subjectName}): Venue / Room is required.`);
        return;
      }
      if (!Number.isFinite(maxM) || maxM <= 0 || !Number.isFinite(passM) || passM <= 0 || passM > maxM) {
        setFormError(
          `Subject #${i + 1} (${row.subjectName}): Passing marks must be between 1 and Max marks.`,
        );
        return;
      }

      // Check conflict within current multi-row batch
      const batchConflict = papersPayload.find(
        (p) =>
          p.subjectName.toLowerCase() === row.subjectName.toLowerCase() ||
          (p.examDate === dateStr && startStr < p.endTime && endStr > p.startTime),
      );
      if (batchConflict) {
        setFormError(
          `Subject #${i + 1} (${row.subjectName}) overlaps or duplicates ${batchConflict.subjectName} in this form.`,
        );
        return;
      }

      papersPayload.push({
        id: i === 0 && editingItem ? editingItem.id : null,
        subjectName: row.subjectName,
        examDate: dateStr,
        startTime: startStr,
        endTime: endStr,
        roomName: venueStr,
        maxMarks: maxM,
        passingMarks: passM,
      });
    }

    const effectiveStatus = editingItem ? fStatus : (targetStatusOverride ?? "Published");
    const apiTargetStatus: "DRAFT" | "PUBLISHED" | "COMPLETED" =
      effectiveStatus === "Draft"
        ? "DRAFT"
        : effectiveStatus === "Completed"
          ? "COMPLETED"
          : "PUBLISHED";

    setBusyAction(true);
    try {
      await sendTeacherAction(
        {
          action: "SAVE_EXAM_SCHEDULE",
          examId: editingItem?.examId ?? null,
          paperId: editingItem?.id ?? null,
          examName: cleanExamName,
          examType: fExamType,
          academicYear: fAcademicYear,
          className: fClassName,
          sectionName: fSectionName,
          instructions: fInstructions.trim() || null,
          targetStatus: apiTargetStatus,
          papers: papersPayload,
        },
        true,
      );

      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      setFormDirty(false);
      setFormOpen(false);
      if (examFilter !== "all" && examFilter !== cleanExamName) {
        setExamFilter("all");
      }
      showToast(
        editingItem
          ? "Exam schedule updated & synced"
          : effectiveStatus === "Draft"
            ? "Saved as Draft"
            : "Published to Students & SaaS",
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    const target = deletingItem;
    setBusyAction(true);
    try {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      await sendTeacherAction(
        {
          action: "DELETE_EXAM_SCHEDULE",
          examId: target.examId,
          paperId: target.id,
        },
        true,
      );
      setLastDeletedSnapshot(target);
      setDeletingItem(null);
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      showToast("Examination schedule deleted", true, true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setBusyAction(false);
    }
  };

  const handleUndoDelete = async () => {
    if (!lastDeletedSnapshot) return;
    const snap = lastDeletedSnapshot;
    setLastDeletedSnapshot(null);
    setBusyAction(true);
    try {
      await sendTeacherAction(
        {
          action: "SAVE_EXAM_SCHEDULE",
          examName: snap.examName,
          examType: snap.examType,
          academicYear: snap.academicYear,
          className: snap.className,
          sectionName: snap.sectionName,
          instructions: snap.instructions,
          targetStatus:
            snap.status === "Draft"
              ? "DRAFT"
              : snap.status === "Completed"
                ? "COMPLETED"
                : "PUBLISHED",
          papers: [
            {
              subjectName: snap.subjectName,
              examDate: snap.examDate,
              startTime: snap.startTime,
              endTime: snap.endTime,
              roomName: snap.venue,
              maxMarks: snap.maxMarks,
              passingMarks: snap.passingMarks,
            },
          ],
        },
        true,
      );
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      showToast("Examination schedule restored");
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setBusyAction(false);
    }
  };

  const hero = (
    <TeacherPageHeroHeader
      title="Exam Schedule"
      subtitle="Create, manage and publish exam schedules."
      icon={<CalendarCheck size={22} color="#FFFFFF" />}
      onBack={() => router.push("/(driver)/teacher-exams" as Href)}
      rightAction={<HeroCalendarArt />}
    />
  );

  return (
    <View style={{ flex: 1 }}>
      <ScreenScaffold
        hero={hero}
        overlapOffset={-16}
        refreshing={portalQuery.isRefetching}
        onRefresh={() => void portalQuery.refetch()}
      >
        <OfflineBanner />

        <View
          style={{
            width: "100%",
            maxWidth: contentMaxWidth,
            alignSelf: "center",
            gap: SPACING.md,
            paddingBottom: 96,
          }}
        >
          {/* Status Tabs Card */}
          <StaggeredSection index={0}>
            <View
              style={[
                styles.tabsCard,
                { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
              ]}
            >
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.tabsScroll}
              >
                {(
                  [
                    { id: "upcoming", label: `Upcoming (${tabCounts.upcoming})` },
                    { id: "completed", label: `Completed (${tabCounts.completed})` },
                    { id: "all", label: `All Exams (${tabCounts.all})` },
                  ] as const
                ).map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <Pressable
                      key={tab.id}
                      onPress={() => {
                        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                        setActiveTab(tab.id);
                        setPage(1);
                      }}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      style={webNoOutline}
                    >
                      {active ? (
                        <LinearGradient
                          colors={TAB_GRADIENT}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                          style={styles.tabPillActive}
                        >
                          <Text style={styles.tabPillActiveText}>{tab.label}</Text>
                        </LinearGradient>
                      ) : (
                        <View style={[styles.tabPillInactive, { backgroundColor: "transparent" }]}>
                          <Text style={[styles.tabPillInactiveText, { color: tokens.textMuted }]}>
                            {tab.label}
                          </Text>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          </StaggeredSection>

          {/* Selectors + Create Exam CTA Row */}
          <StaggeredSection index={1}>
            <View style={{ gap: 10 }}>
              <View style={styles.twoColRow}>
                <Pressable
                  onPress={() => setPickerModal("filterExam")}
                  accessibilityLabel="Filter by Examination"
                  style={[
                    styles.selectorCard,
                    webNoOutline,
                    { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                  ]}
                >
                  <Text style={[styles.selectorLabel, { color: tokens.textMuted }]}>
                    Examination
                  </Text>
                  <View style={styles.selectorValRow}>
                    <GraduationCap size={15} color={tokens.primary} />
                    <Text
                      style={[styles.selectorValText, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {examFilter === "all" ? "All Examinations" : examFilter}
                    </Text>
                    <ChevronDown size={14} color={tokens.textMuted} />
                  </View>
                </Pressable>

                <Pressable
                  onPress={() => setPickerModal("filterYear")}
                  accessibilityLabel="Filter by Academic Year"
                  style={[
                    styles.selectorCard,
                    webNoOutline,
                    { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                  ]}
                >
                  <Text style={[styles.selectorLabel, { color: tokens.textMuted }]}>
                    Academic Year
                  </Text>
                  <View style={styles.selectorValRow}>
                    <Calendar size={15} color={tokens.primary} />
                    <Text
                      style={[styles.selectorValText, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {yearFilter === "all" ? "All Years" : yearFilter}
                    </Text>
                    <ChevronDown size={14} color={tokens.textMuted} />
                  </View>
                </Pressable>
              </View>

              <View style={styles.ctaRow}>
                <AnimatedScaleTile
                  onPress={() => openCreateOrEdit(null)}
                  accessibilityLabel="Create Exam"
                  style={{ flex: 1 }}
                >
                  <LinearGradient
                    colors={ACTIVE_GRADIENT}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.createExamBtn}
                  >
                    <Plus size={18} color="#FFFFFF" />
                    <Text style={styles.createExamText}>Create Exam</Text>
                  </LinearGradient>
                </AnimatedScaleTile>

                <AnimatedScaleTile
                  onPress={() => void triggerRefresh()}
                  accessibilityLabel="Refresh exam schedules"
                  style={[
                    styles.refreshSquareBtn,
                    { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                  ]}
                >
                  <Animated.View style={{ transform: [{ rotate: spinInterpolate }] }}>
                    <RefreshCw size={18} color={tokens.primary} />
                  </Animated.View>
                </AnimatedScaleTile>
              </View>
            </View>
          </StaggeredSection>

          {/* Search + Advanced Filter + Sort + More */}
          <StaggeredSection index={2}>
            <View style={{ gap: 8 }}>
              <View style={styles.searchRow}>
                <View
                  style={[
                    styles.searchWrap,
                    { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                  ]}
                >
                  <Search size={16} color={tokens.textMuted} />
                  <TextInput
                    value={searchQuery}
                    onChangeText={(txt) => {
                      setSearchQuery(txt);
                      setPage(1);
                    }}
                    placeholder="Search subject, exam or hall..."
                    placeholderTextColor={tokens.textMuted}
                    style={[styles.searchInput, webNoOutline, { color: tokens.textPrimary }]}
                  />
                  {searchQuery ? (
                    <Pressable
                      onPress={() => {
                        setSearchQuery("");
                        setPage(1);
                      }}
                      style={webNoOutline}
                    >
                      <X size={14} color={tokens.textMuted} />
                    </Pressable>
                  ) : null}
                </View>

                <Pressable
                  onPress={() => setPickerModal("advFilter")}
                  accessibilityLabel="Advanced filters"
                  style={[
                    styles.toolSquareBtn,
                    webNoOutline,
                    { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                  ]}
                >
                  <Filter size={17} color={activeAdvFilters.length > 0 ? tokens.primary : tokens.textMuted} />
                  {activeAdvFilters.length > 0 ? (
                    <View style={[styles.activeDot, { backgroundColor: tokens.primary }]} />
                  ) : null}
                </Pressable>

                <Pressable
                  onPress={() => {
                    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                    setSortAsc((v) => !v);
                  }}
                  accessibilityLabel="Toggle sort order"
                  style={[
                    styles.toolSquareBtn,
                    webNoOutline,
                    { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                  ]}
                >
                  <ArrowUpDown size={17} color={tokens.primary} />
                </Pressable>

                <Pressable
                  onPress={() => setMoreMenuOpen(true)}
                  accessibilityLabel="More options"
                  style={[
                    styles.toolSquareBtn,
                    webNoOutline,
                    { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                  ]}
                >
                  <MoreHorizontal size={17} color={tokens.textMuted} />
                </Pressable>
              </View>

              {activeAdvFilters.length > 0 ? (
                <View style={[styles.activeFilterBar, { backgroundColor: tokens.lavenderBg }]}>
                  <Text
                    style={{ flex: 1, fontSize: 11.5, fontWeight: "600", color: tokens.primary }}
                    numberOfLines={1}
                  >
                    Filters: {activeAdvFilters.join(" • ")}
                  </Text>
                  <Pressable onPress={resetAllFilters} style={webNoOutline}>
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: "700",
                        color: tokens.primary,
                        textDecorationLine: "underline",
                      }}
                    >
                      Clear
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          </StaggeredSection>

          {/* Error Banner */}
          {portalQuery.isError ? (
            <ErrorBanner
              message={
                portalQuery.error instanceof Error ? portalQuery.error.message : t("common.retry")
              }
              onRetry={() => void portalQuery.refetch()}
            />
          ) : null}

          {/* Schedule Cards List */}
          <Animated.View style={[tabTransitionStyle, { gap: 10 }]}>
            {pageItems.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View style={[styles.emptyCircle, { backgroundColor: tokens.lavenderBg }]}>
                  <CalendarX size={24} color={tokens.primary} />
                </View>
                <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                  No Exam Schedules Found
                </Text>
                <Text style={[styles.emptySub, { color: tokens.textMuted }]}>
                  Try adjusting your search or filter criteria, or create a new examination schedule.
                </Text>
                <View style={styles.emptyBtnsRow}>
                  <Pressable
                    onPress={resetAllFilters}
                    style={[
                      styles.emptyResetBtn,
                      webNoOutline,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.textPrimary }}>
                      Reset Filters
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => openCreateOrEdit(null)}
                    style={[
                      styles.emptyCreateBtn,
                      webNoOutline,
                      { backgroundColor: tokens.primary },
                    ]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>
                      + Create Exam
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <>
                <View style={styles.listSummaryRow}>
                  <Text style={{ fontSize: 12.5, fontWeight: "600", color: tokens.textMuted }}>
                    Showing{" "}
                    <Text style={{ color: tokens.textPrimary, fontWeight: "700" }}>
                      {filteredRows.length}
                    </Text>{" "}
                    schedules
                  </Text>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                    {sortAsc ? "Date: Earliest first" : "Date: Latest first"}
                  </Text>
                </View>

                {pageItems.map((item) => {
                  const subMeta = getSubjectMeta(item.subjectName);
                  const stStyle = getStatusBadgeStyle(item.status);
                  const isNext = item.id === nextExamId;

                  return (
                    <View
                      key={item.id}
                      style={[
                        styles.scheduleCard,
                        { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                      ]}
                    >
                      <View style={styles.cardTopRow}>
                        <View style={styles.cardSubjectWrap}>
                          <View style={[styles.subjectIconBox, { backgroundColor: subMeta.bg }]}>
                            {subMeta.icon}
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <View style={styles.titleBadgeRow}>
                              <Text
                                style={[styles.subjectTitle, { color: tokens.textPrimary }]}
                                numberOfLines={1}
                              >
                                {item.subjectName}
                              </Text>
                              {isNext ? (
                                <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                                  <LinearGradient
                                    colors={ACTIVE_GRADIENT}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.nextExamPill}
                                  >
                                    <Text style={styles.nextExamText}>Next Exam</Text>
                                  </LinearGradient>
                                </Animated.View>
                              ) : null}
                            </View>
                            <Text
                              style={[styles.examSubtitle, { color: tokens.textMuted }]}
                              numberOfLines={1}
                            >
                              {item.examName}
                            </Text>
                          </View>
                        </View>

                        <View style={[styles.statusBadge, { backgroundColor: stStyle.bg }]}>
                          <Text style={{ fontSize: 11, fontWeight: "700", color: stStyle.fg }}>
                            {item.status}
                          </Text>
                        </View>
                      </View>

                      <View
                        style={[
                          styles.metaGridBox,
                          { backgroundColor: inputBg, borderColor: subtleBorder },
                        ]}
                      >
                        <View style={styles.metaRowPair}>
                          <View style={styles.metaCell}>
                            <Calendar size={13} color={tokens.primary} />
                            <Text
                              style={[styles.metaCellText, { color: tokens.textPrimary }]}
                              numberOfLines={1}
                            >
                              {formatDateDisplay(item.examDate)}
                            </Text>
                          </View>
                          <View style={styles.metaCell}>
                            <Clock size={13} color={tokens.primary} />
                            <Text
                              style={[styles.metaCellText, { color: tokens.textPrimary }]}
                              numberOfLines={1}
                            >
                              {formatTime12(item.startTime)} – {formatTime12(item.endTime)}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.metaRowPair}>
                          <View style={styles.metaCell}>
                            <MapPin size={13} color={tokens.textMuted} />
                            <Text
                              style={[styles.metaCellText, { color: tokens.textMuted }]}
                              numberOfLines={1}
                            >
                              {item.venue}
                            </Text>
                          </View>
                          <View style={styles.metaCell}>
                            <GraduationCap size={13} color={tokens.textMuted} />
                            <Text
                              style={[styles.metaCellText, { color: tokens.textMuted }]}
                              numberOfLines={1}
                            >
                              {item.className} – {item.sectionName}
                            </Text>
                          </View>
                        </View>
                      </View>

                      <View style={styles.cardFooterRow}>
                        <Text style={[styles.marksSummary, { color: tokens.textMuted }]}>
                          Max {item.maxMarks} • Pass {item.passingMarks}
                        </Text>

                        <View style={styles.actionBtnsRow}>
                          <AnimatedScaleTile
                            onPress={() => setViewingItem(item)}
                            accessibilityLabel={`View ${item.subjectName} details`}
                            style={[styles.circleActionBtn, { backgroundColor: tokens.blueTintBg }]}
                          >
                            <Eye size={15} color={tokens.blueTintText} />
                          </AnimatedScaleTile>

                          <AnimatedScaleTile
                            onPress={() => openCreateOrEdit(item)}
                            accessibilityLabel={`Edit ${item.subjectName} schedule`}
                            style={[styles.circleActionBtn, { backgroundColor: tokens.lavenderBg }]}
                          >
                            <Edit3 size={15} color={tokens.primary} />
                          </AnimatedScaleTile>

                          <AnimatedScaleTile
                            onPress={() => setDeletingItem(item)}
                            accessibilityLabel={`Delete ${item.subjectName} schedule`}
                            style={[styles.circleActionBtn, { backgroundColor: tokens.pinkTintBg }]}
                          >
                            <Trash2 size={15} color={tokens.pinkTintText} />
                          </AnimatedScaleTile>
                        </View>
                      </View>
                    </View>
                  );
                })}

                {totalPages > 1 ? (
                  <View
                    style={[
                      styles.paginationBar,
                      { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Text style={{ fontSize: 12, color: tokens.textMuted, fontVariant: ["tabular-nums"] }}>
                      Page {safePage} of {totalPages}
                    </Text>
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      <Pressable
                        onPress={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={safePage <= 1}
                        style={[
                          styles.pageBtn,
                          webNoOutline,
                          {
                            backgroundColor: inputBg,
                            borderColor: subtleBorder,
                            opacity: safePage <= 1 ? 0.4 : 1,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.textPrimary }}>
                          Prev
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                        disabled={safePage >= totalPages}
                        style={[
                          styles.pageBtn,
                          webNoOutline,
                          {
                            backgroundColor: tokens.lavenderBg,
                            borderColor: tokens.lavenderBg,
                            opacity: safePage >= totalPages ? 0.4 : 1,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                          Next
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </>
            )}
          </Animated.View>

          {/* Instructions Summary Card */}
          <StaggeredSection index={3}>
            <AnimatedScaleTile
              onPress={() => setPickerModal("instructionsInfo")}
              accessibilityLabel="General Examination Instructions"
              style={[
                styles.instructionsCard,
                { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
              ]}
            >
              <View style={styles.instructionsLeft}>
                <View style={[styles.infoCircle, { backgroundColor: tokens.blueTintBg }]}>
                  <Info size={16} color={tokens.blueTintText} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.instructionsTitle, { color: tokens.textPrimary }]}>
                    Instructions
                  </Text>
                  <Text style={[styles.instructionsBullet, { color: tokens.textMuted }]}>
                    • Carry your school ID card and required stationery.
                  </Text>
                  <Text style={[styles.instructionsBullet, { color: tokens.textMuted }]}>
                    • Report 15 minutes before the exam time.
                  </Text>
                </View>
              </View>
              <ChevronRight size={18} color={tokens.textMuted} />
            </AnimatedScaleTile>
          </StaggeredSection>
        </View>
      </ScreenScaffold>

      {/* VIEW EXAM DETAILS MODAL */}
      <Modal
        visible={viewingItem !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setViewingItem(null)}
      >
        <View style={styles.bottomSheetOverlay}>
          <View
            style={[
              styles.bottomSheetCard,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            {viewingItem ? (
              <>
                <View style={[styles.sheetHeader, { borderBottomColor: subtleBorder }]}>
                  <View style={styles.cardSubjectWrap}>
                    <View
                      style={[
                        styles.subjectIconBox,
                        { backgroundColor: getSubjectMeta(viewingItem.subjectName).bg },
                      ]}
                    >
                      {getSubjectMeta(viewingItem.subjectName).icon}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.titleBadgeRow}>
                        <Text style={[styles.sheetTitle, { color: tokens.textPrimary }]}>
                          {viewingItem.subjectName}
                        </Text>
                        <View
                          style={[
                            styles.statusBadge,
                            { backgroundColor: getStatusBadgeStyle(viewingItem.status).bg },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: "700",
                              color: getStatusBadgeStyle(viewingItem.status).fg,
                            }}
                          >
                            {viewingItem.status}
                          </Text>
                        </View>
                      </View>
                      <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                        {viewingItem.examName}
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => setViewingItem(null)}
                    style={[styles.closeCircle, webNoOutline, { backgroundColor: inputBg }]}
                  >
                    <X size={16} color={tokens.textMuted} />
                  </Pressable>
                </View>

                <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 10 }}>
                  <View style={styles.detailGrid}>
                    {[
                      { label: "Examination Type", value: viewingItem.examType },
                      { label: "Academic Year", value: viewingItem.academicYear },
                      {
                        label: "Class & Section",
                        value: `${viewingItem.className} – ${viewingItem.sectionName}`,
                      },
                      { label: "Exam Date", value: formatDateDisplay(viewingItem.examDate) },
                      {
                        label: "Time & Duration",
                        value: `${formatTime12(viewingItem.startTime)} – ${formatTime12(viewingItem.endTime)} (${computeDuration(viewingItem.startTime, viewingItem.endTime)})`,
                      },
                      { label: "Venue / Room", value: viewingItem.venue },
                    ].map((cell) => (
                      <View
                        key={cell.label}
                        style={[
                          styles.detailTile,
                          { backgroundColor: inputBg, borderColor: subtleBorder },
                        ]}
                      >
                        <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.textMuted }}>
                          {cell.label}
                        </Text>
                        <Text
                          style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}
                        >
                          {cell.value}
                        </Text>
                      </View>
                    ))}
                  </View>

                  <View
                    style={[
                      styles.marksBanner,
                      { backgroundColor: tokens.lavenderBg, borderColor: subtleBorder },
                    ]}
                  >
                    <View>
                      <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.textMuted }}>
                        Maximum Marks
                      </Text>
                      <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.primary }}>
                        {viewingItem.maxMarks} Marks
                      </Text>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.textMuted }}>
                        Passing Marks
                      </Text>
                      <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.textPrimary }}>
                        {viewingItem.passingMarks} Marks
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.instrBox,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: "700",
                        color: tokens.textMuted,
                        marginBottom: 4,
                      }}
                    >
                      Examination Instructions & Student Sync
                    </Text>
                    <Text style={{ fontSize: 12.5, color: tokens.textPrimary, lineHeight: 18 }}>
                      {viewingItem.instructions}
                    </Text>
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: "700",
                        marginTop: 6,
                        color:
                          viewingItem.status === "Draft"
                            ? tokens.warningTintText
                            : tokens.successTintText,
                      }}
                    >
                      {viewingItem.status === "Draft"
                        ? "Draft mode: Hidden from Students & Parents until published."
                        : `Synced to ${viewingItem.className} (${viewingItem.sectionName}) Student & Parent Portals.`}
                    </Text>
                  </View>
                </ScrollView>

                <View style={styles.bottomBtnGrid}>
                  <Pressable
                    onPress={() => {
                      const target = viewingItem;
                      setViewingItem(null);
                      setDeletingItem(target);
                    }}
                    style={[
                      styles.deleteSheetBtn,
                      webNoOutline,
                      { backgroundColor: tokens.pinkTintBg },
                    ]}
                  >
                    <Trash2 size={16} color={tokens.pinkTintText} />
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.pinkTintText }}>
                      Delete
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      const target = viewingItem;
                      setViewingItem(null);
                      openCreateOrEdit(target);
                    }}
                    style={[webNoOutline, { flex: 1 }]}
                  >
                    <LinearGradient
                      colors={ACTIVE_GRADIENT}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.gradSheetBtn}
                    >
                      <Edit3 size={16} color="#FFFFFF" />
                      <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                        Edit Schedule
                      </Text>
                    </LinearGradient>
                  </Pressable>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* CREATE / EDIT EXAM SCHEDULE MODAL */}
      <Modal
        visible={formOpen}
        transparent
        animationType="slide"
        onRequestClose={attemptCloseForm}
      >
        <View style={styles.bottomSheetOverlay}>
          <View
            style={[
              styles.bottomSheetCard,
              { backgroundColor: inputBg, borderColor: subtleBorder },
            ]}
          >
            <View style={[styles.sheetHeader, { borderBottomColor: subtleBorder }]}>
              <View>
                <Text style={[styles.sheetTitle, { color: tokens.textPrimary }]}>
                  {editingItem ? "Edit Exam Schedule" : "Create Exam Schedule"}
                </Text>
                <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                  {editingItem
                    ? "Update examination details and timing."
                    : "Add one or more subjects to the schedule."}
                </Text>
              </View>
              <Pressable
                onPress={attemptCloseForm}
                style={[styles.closeCircle, webNoOutline, { backgroundColor: surfaceCardBg }]}
              >
                <X size={16} color={tokens.textMuted} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ gap: 12 }}>
              {formError ? (
                <View
                  style={[
                    styles.formErrBanner,
                    { backgroundColor: tokens.pinkTintBg, borderColor: tokens.pinkTintText },
                  ]}
                >
                  <AlertCircle size={16} color={tokens.pinkTintText} />
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 12,
                      fontWeight: "600",
                      color: tokens.pinkTintText,
                    }}
                  >
                    {formError}
                  </Text>
                </View>
              ) : null}

              {/* Exam Info Card */}
              <View
                style={[
                  styles.formSectionCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primary }}>
                  Examination Information
                </Text>

                <View>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Examination Name <Text style={{ color: tokens.pinkTintText }}>*</Text>
                  </Text>
                  <TextInput
                    value={fExamName}
                    onChangeText={(txt) => {
                      setFExamName(txt);
                      setFormDirty(true);
                      if (formError) setFormError(null);
                    }}
                    placeholder="e.g., Half Yearly Examination"
                    placeholderTextColor={tokens.textMuted}
                    style={[
                      styles.textInput,
                      webNoOutline,
                      {
                        backgroundColor: inputBg,
                        borderColor: subtleBorder,
                        color: tokens.textPrimary,
                      },
                    ]}
                  />
                </View>

                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      Exam Type *
                    </Text>
                    <Pressable
                      onPress={() => setPickerModal("formType")}
                      style={[
                        styles.selectBox,
                        webNoOutline,
                        { backgroundColor: inputBg, borderColor: subtleBorder },
                      ]}
                    >
                      <Text
                        style={{ flex: 1, fontSize: 12.5, fontWeight: "600", color: tokens.textPrimary }}
                        numberOfLines={1}
                      >
                        {fExamType}
                      </Text>
                      <ChevronDown size={14} color={tokens.textMuted} />
                    </Pressable>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      Academic Year *
                    </Text>
                    <Pressable
                      onPress={() => setPickerModal("formYear")}
                      style={[
                        styles.selectBox,
                        webNoOutline,
                        { backgroundColor: inputBg, borderColor: subtleBorder },
                      ]}
                    >
                      <Text
                        style={{ flex: 1, fontSize: 12.5, fontWeight: "600", color: tokens.textPrimary }}
                        numberOfLines={1}
                      >
                        {fAcademicYear}
                      </Text>
                      <ChevronDown size={14} color={tokens.textMuted} />
                    </Pressable>
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Class *</Text>
                    <Pressable
                      onPress={() => setPickerModal("formClass")}
                      style={[
                        styles.selectBox,
                        webNoOutline,
                        { backgroundColor: inputBg, borderColor: subtleBorder },
                      ]}
                    >
                      <Text
                        style={{ flex: 1, fontSize: 12.5, fontWeight: "600", color: tokens.textPrimary }}
                        numberOfLines={1}
                      >
                        {fClassName}
                      </Text>
                      <ChevronDown size={14} color={tokens.textMuted} />
                    </Pressable>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Section *</Text>
                    <Pressable
                      onPress={() => setPickerModal("formSection")}
                      style={[
                        styles.selectBox,
                        webNoOutline,
                        { backgroundColor: inputBg, borderColor: subtleBorder },
                      ]}
                    >
                      <Text
                        style={{ flex: 1, fontSize: 12.5, fontWeight: "600", color: tokens.textPrimary }}
                        numberOfLines={1}
                      >
                        Section {fSectionName}
                      </Text>
                      <ChevronDown size={14} color={tokens.textMuted} />
                    </Pressable>
                  </View>
                </View>

                {editingItem ? (
                  <View>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Status</Text>
                    <Pressable
                      onPress={() => setPickerModal("formStatus")}
                      style={[
                        styles.selectBox,
                        webNoOutline,
                        { backgroundColor: inputBg, borderColor: subtleBorder },
                      ]}
                    >
                      <Text
                        style={{ flex: 1, fontSize: 12.5, fontWeight: "600", color: tokens.textPrimary }}
                      >
                        {fStatus}
                      </Text>
                      <ChevronDown size={14} color={tokens.textMuted} />
                    </Pressable>
                  </View>
                ) : null}
              </View>

              {/* Subject Rows */}
              <View style={{ gap: 8 }}>
                <View style={styles.subjectRowsHead}>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primary }}>
                    Subject Schedules
                  </Text>
                  {!editingItem ? (
                    <Pressable
                      onPress={addSubjectRow}
                      style={[
                        styles.addSubRowBtn,
                        webNoOutline,
                        { backgroundColor: tokens.lavenderBg },
                      ]}
                    >
                      <Plus size={13} color={tokens.primary} />
                      <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                        Add Subject
                      </Text>
                    </Pressable>
                  ) : null}
                </View>

                {fSubjectRows.map((row, idx) => (
                  <View
                    key={row.key}
                    style={[
                      styles.formSectionCard,
                      { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                    ]}
                  >
                    <View style={styles.subjectRowsHead}>
                      <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.textMuted }}>
                        Subject #{idx + 1}
                      </Text>
                      {!editingItem && idx > 0 ? (
                        <Pressable onPress={() => removeSubjectRow(row.key)} style={webNoOutline}>
                          <Text
                            style={{
                              fontSize: 11.5,
                              fontWeight: "700",
                              color: tokens.pinkTintText,
                            }}
                          >
                            Remove
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>

                    <View style={styles.twoColRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                          Subject *
                        </Text>
                        <Pressable
                          onPress={() => setSubjectPickerRowKey(row.key)}
                          style={[
                            styles.selectBox,
                            webNoOutline,
                            { backgroundColor: inputBg, borderColor: subtleBorder },
                          ]}
                        >
                          <Text
                            style={{
                              flex: 1,
                              fontSize: 12.5,
                              fontWeight: "600",
                              color: tokens.textPrimary,
                            }}
                            numberOfLines={1}
                          >
                            {row.subjectName}
                          </Text>
                          <ChevronDown size={14} color={tokens.textMuted} />
                        </Pressable>
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                          Exam Date *
                        </Text>
                        <TextInput
                          value={row.examDate}
                          onChangeText={(txt) => updateSubjectRow(row.key, { examDate: txt })}
                          placeholder="YYYY-MM-DD"
                          placeholderTextColor={tokens.textMuted}
                          style={[
                            styles.textInput,
                            webNoOutline,
                            {
                              backgroundColor: inputBg,
                              borderColor: subtleBorder,
                              color: tokens.textPrimary,
                              fontVariant: ["tabular-nums"],
                            },
                          ]}
                        />
                      </View>
                    </View>

                    <View style={styles.twoColRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                          Start Time *
                        </Text>
                        <TextInput
                          value={row.startTime}
                          onChangeText={(txt) => updateSubjectRow(row.key, { startTime: txt })}
                          placeholder="10:00"
                          placeholderTextColor={tokens.textMuted}
                          style={[
                            styles.textInput,
                            webNoOutline,
                            {
                              backgroundColor: inputBg,
                              borderColor: subtleBorder,
                              color: tokens.textPrimary,
                              fontVariant: ["tabular-nums"],
                            },
                          ]}
                        />
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                          End Time *
                        </Text>
                        <TextInput
                          value={row.endTime}
                          onChangeText={(txt) => updateSubjectRow(row.key, { endTime: txt })}
                          placeholder="12:30"
                          placeholderTextColor={tokens.textMuted}
                          style={[
                            styles.textInput,
                            webNoOutline,
                            {
                              backgroundColor: inputBg,
                              borderColor: subtleBorder,
                              color: tokens.textPrimary,
                              fontVariant: ["tabular-nums"],
                            },
                          ]}
                        />
                      </View>
                    </View>

                    <View>
                      <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                        Venue / Room *
                      </Text>
                      <TextInput
                        value={row.venue}
                        onChangeText={(txt) => updateSubjectRow(row.key, { venue: txt })}
                        placeholder="Exam Hall – A"
                        placeholderTextColor={tokens.textMuted}
                        style={[
                          styles.textInput,
                          webNoOutline,
                          {
                            backgroundColor: inputBg,
                            borderColor: subtleBorder,
                            color: tokens.textPrimary,
                          },
                        ]}
                      />
                    </View>

                    <View style={styles.twoColRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                          Max Marks *
                        </Text>
                        <TextInput
                          value={row.maxMarksText}
                          onChangeText={(txt) =>
                            updateSubjectRow(row.key, {
                              maxMarksText: txt.replace(/[^0-9]/g, ""),
                            })
                          }
                          keyboardType="numeric"
                          style={[
                            styles.textInput,
                            webNoOutline,
                            {
                              backgroundColor: inputBg,
                              borderColor: subtleBorder,
                              color: tokens.textPrimary,
                            },
                          ]}
                        />
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                          Passing Marks *
                        </Text>
                        <TextInput
                          value={row.passingMarksText}
                          onChangeText={(txt) =>
                            updateSubjectRow(row.key, {
                              passingMarksText: txt.replace(/[^0-9]/g, ""),
                            })
                          }
                          keyboardType="numeric"
                          style={[
                            styles.textInput,
                            webNoOutline,
                            {
                              backgroundColor: inputBg,
                              borderColor: subtleBorder,
                              color: tokens.textPrimary,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  </View>
                ))}
              </View>

              {/* Instructions */}
              <View
                style={[
                  styles.formSectionCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                  Examination Instructions
                </Text>
                <TextInput
                  value={fInstructions}
                  onChangeText={(txt) => {
                    setFInstructions(txt);
                    setFormDirty(true);
                  }}
                  multiline
                  numberOfLines={2}
                  style={[
                    styles.textArea,
                    webNoOutline,
                    {
                      backgroundColor: inputBg,
                      borderColor: subtleBorder,
                      color: tokens.textPrimary,
                    },
                  ]}
                />
              </View>
            </ScrollView>

            {editingItem ? (
              <View style={styles.bottomBtnGrid}>
                <Pressable
                  onPress={attemptCloseForm}
                  style={[
                    styles.sheetCancelBtn,
                    webNoOutline,
                    { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                  ]}
                >
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                    Cancel
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleSaveSchedule()}
                  disabled={busyAction}
                  style={[webNoOutline, { flex: 1 }]}
                >
                  <LinearGradient
                    colors={ACTIVE_GRADIENT}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[styles.gradSheetBtn, { opacity: busyAction ? 0.65 : 1 }]}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                      {busyAction ? "Saving..." : "Save Changes"}
                    </Text>
                  </LinearGradient>
                </Pressable>
              </View>
            ) : (
              <View style={styles.threeBtnGrid}>
                <Pressable
                  onPress={attemptCloseForm}
                  style={[
                    styles.triBtn,
                    webNoOutline,
                    { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.textPrimary }}>
                    Cancel
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleSaveSchedule("Draft")}
                  disabled={busyAction}
                  style={[
                    styles.triBtn,
                    webNoOutline,
                    {
                      backgroundColor: tokens.warningTintBg,
                      borderColor: tokens.warningTintBg,
                      opacity: busyAction ? 0.65 : 1,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.warningTintText }}>
                    Save Draft
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleSaveSchedule("Published")}
                  disabled={busyAction}
                  style={[webNoOutline, { flex: 1 }]}
                >
                  <LinearGradient
                    colors={ACTIVE_GRADIENT}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[styles.triGradBtn, { opacity: busyAction ? 0.65 : 1 }]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>
                      {busyAction ? "Saving..." : "Publish"}
                    </Text>
                  </LinearGradient>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* PICKER & ADVANCED FILTER MODAL */}
      <Modal
        visible={pickerModal !== null || subjectPickerRowKey !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setPickerModal(null);
          setSubjectPickerRowKey(null);
        }}
      >
        <View style={styles.centerOverlay}>
          <View
            style={[
              styles.centerDialog,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            <View style={styles.modalHead}>
              <Text style={[styles.sheetTitle, { color: tokens.textPrimary }]}>
                {subjectPickerRowKey
                  ? "Select Subject"
                  : pickerModal === "filterExam"
                    ? "Filter by Examination"
                    : pickerModal === "filterYear"
                      ? "Filter by Academic Year"
                      : pickerModal === "advFilter"
                        ? "Advanced Filters"
                        : pickerModal === "formType"
                          ? "Select Exam Type"
                          : pickerModal === "formYear"
                            ? "Select Academic Year"
                            : pickerModal === "formClass"
                              ? "Select Class"
                              : pickerModal === "formSection"
                                ? "Select Section"
                                : pickerModal === "formStatus"
                                  ? "Select Status"
                                  : "Examination Guidelines"}
              </Text>
              <Pressable
                onPress={() => {
                  setPickerModal(null);
                  setSubjectPickerRowKey(null);
                }}
                style={webNoOutline}
              >
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            {pickerModal === "instructionsInfo" ? (
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 13, color: tokens.textPrimary, lineHeight: 20 }}>
                  • Students must carry their school ID card and required stationery.{"\n"}• Arrive
                  at the examination hall at least 15 minutes prior to start time.{"\n"}• Published
                  schedules sync immediately to the Student, Parent, and Marks Entry portals.
                </Text>
                <PrimaryButton label="Got it" onPress={() => setPickerModal(null)} />
              </View>
            ) : pickerModal === "advFilter" ? (
              <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 12 }}>
                <View>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Class</Text>
                  <View style={styles.pillWrap}>
                    {["all", ...classOptions].map((c) => {
                      const active = advClass === c;
                      return (
                        <Pressable
                          key={`ac-${c}`}
                          onPress={() => setAdvClass(c)}
                          style={[
                            styles.choicePill,
                            webNoOutline,
                            {
                              backgroundColor: active ? tokens.primary : inputBg,
                              borderColor: active ? tokens.primary : subtleBorder,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 11.5,
                              fontWeight: "600",
                              color: active ? "#FFFFFF" : tokens.textPrimary,
                            }}
                          >
                            {c === "all" ? "All Classes" : c}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Section</Text>
                  <View style={styles.pillWrap}>
                    {["all", ...sectionOptions].map((s) => {
                      const active = advSection === s;
                      return (
                        <Pressable
                          key={`as-${s}`}
                          onPress={() => setAdvSection(s)}
                          style={[
                            styles.choicePill,
                            webNoOutline,
                            {
                              backgroundColor: active ? tokens.primary : inputBg,
                              borderColor: active ? tokens.primary : subtleBorder,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 11.5,
                              fontWeight: "600",
                              color: active ? "#FFFFFF" : tokens.textPrimary,
                            }}
                          >
                            {s === "all" ? "All Sections" : `Section ${s}`}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Publication Status
                  </Text>
                  <View style={styles.pillWrap}>
                    {(["all", "Published", "Draft", "Completed"] as const).map((st) => {
                      const active = advStatus === st;
                      return (
                        <Pressable
                          key={`ast-${st}`}
                          onPress={() => setAdvStatus(st)}
                          style={[
                            styles.choicePill,
                            webNoOutline,
                            {
                              backgroundColor: active ? tokens.primary : inputBg,
                              borderColor: active ? tokens.primary : subtleBorder,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 11.5,
                              fontWeight: "600",
                              color: active ? "#FFFFFF" : tokens.textPrimary,
                            }}
                          >
                            {st === "all" ? "All Statuses" : st}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Venue</Text>
                  <View style={styles.pillWrap}>
                    {["all", ...venueOptions].map((v) => {
                      const active = advVenue === v;
                      return (
                        <Pressable
                          key={`av-${v}`}
                          onPress={() => setAdvVenue(v)}
                          style={[
                            styles.choicePill,
                            webNoOutline,
                            {
                              backgroundColor: active ? tokens.lavenderBg : inputBg,
                              borderColor: active ? tokens.primary : subtleBorder,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 11.5,
                              fontWeight: "600",
                              color: active ? tokens.primary : tokens.textPrimary,
                            }}
                          >
                            {v === "all" ? "All Venues" : v}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.bottomBtnGrid}>
                  <PrimaryButton
                    label="Clear All"
                    variant="secondary"
                    onPress={() => {
                      resetAllFilters();
                      setPickerModal(null);
                    }}
                  />
                  <PrimaryButton
                    label="Apply Filters"
                    onPress={() => {
                      setPage(1);
                      setPickerModal(null);
                    }}
                  />
                </View>
              </ScrollView>
            ) : (
              <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 8 }}>
                {subjectPickerRowKey
                  ? subjectOptions.map((sub) => {
                      const currentRow = fSubjectRows.find((r) => r.key === subjectPickerRowKey);
                      const active = currentRow?.subjectName === sub;
                      return (
                        <Pressable
                          key={sub}
                          onPress={() => {
                            updateSubjectRow(subjectPickerRowKey, { subjectName: sub });
                            setSubjectPickerRowKey(null);
                          }}
                          style={[
                            styles.pickerOption,
                            webNoOutline,
                            {
                              backgroundColor: active ? tokens.lavenderBg : inputBg,
                              borderColor: active ? tokens.primary : subtleBorder,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontWeight: "600",
                              color: active ? tokens.primary : tokens.textPrimary,
                            }}
                          >
                            {sub}
                          </Text>
                          {active ? <Check size={16} color={tokens.primary} /> : null}
                        </Pressable>
                      );
                    })
                  : null}

                {pickerModal === "filterExam"
                  ? ["all", ...examNameOptions].map((ex) => {
                      const active = examFilter === ex;
                      return (
                        <Pressable
                          key={ex}
                          onPress={() => {
                            setExamFilter(ex);
                            setPage(1);
                            setPickerModal(null);
                          }}
                          style={[
                            styles.pickerOption,
                            webNoOutline,
                            {
                              backgroundColor: active ? tokens.lavenderBg : inputBg,
                              borderColor: active ? tokens.primary : subtleBorder,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontWeight: "600",
                              color: active ? tokens.primary : tokens.textPrimary,
                            }}
                          >
                            {ex === "all" ? "All Examinations" : ex}
                          </Text>
                          {active ? <Check size={16} color={tokens.primary} /> : null}
                        </Pressable>
                      );
                    })
                  : null}

                {pickerModal === "filterYear"
                  ? ["all", ...ACADEMIC_YEARS].map((yr) => {
                      const active = yearFilter === yr;
                      return (
                        <Pressable
                          key={yr}
                          onPress={() => {
                            setYearFilter(yr);
                            setPage(1);
                            setPickerModal(null);
                          }}
                          style={[
                            styles.pickerOption,
                            webNoOutline,
                            {
                              backgroundColor: active ? tokens.lavenderBg : inputBg,
                              borderColor: active ? tokens.primary : subtleBorder,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontWeight: "600",
                              color: active ? tokens.primary : tokens.textPrimary,
                            }}
                          >
                            {yr === "all" ? "All Years" : yr}
                          </Text>
                          {active ? <Check size={16} color={tokens.primary} /> : null}
                        </Pressable>
                      );
                    })
                  : null}

                {pickerModal === "formType"
                  ? EXAM_TYPES.map((et) => {
                      const active = fExamType === et;
                      return (
                        <Pressable
                          key={et}
                          onPress={() => {
                            setFExamType(et);
                            setFormDirty(true);
                            setPickerModal(null);
                          }}
                          style={[
                            styles.pickerOption,
                            webNoOutline,
                            {
                              backgroundColor: active ? tokens.lavenderBg : inputBg,
                              borderColor: active ? tokens.primary : subtleBorder,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontWeight: "600",
                              color: active ? tokens.primary : tokens.textPrimary,
                            }}
                          >
                            {et}
                          </Text>
                          {active ? <Check size={16} color={tokens.primary} /> : null}
                        </Pressable>
                      );
                    })
                  : null}

                {pickerModal === "formYear"
                  ? ACADEMIC_YEARS.map((yr) => {
                      const active = fAcademicYear === yr;
                      return (
                        <Pressable
                          key={yr}
                          onPress={() => {
                            setFAcademicYear(yr);
                            setFormDirty(true);
                            setPickerModal(null);
                          }}
                          style={[
                            styles.pickerOption,
                            webNoOutline,
                            {
                              backgroundColor: active ? tokens.lavenderBg : inputBg,
                              borderColor: active ? tokens.primary : subtleBorder,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontWeight: "600",
                              color: active ? tokens.primary : tokens.textPrimary,
                            }}
                          >
                            {yr}
                          </Text>
                          {active ? <Check size={16} color={tokens.primary} /> : null}
                        </Pressable>
                      );
                    })
                  : null}

                {pickerModal === "formClass"
                  ? classOptions.map((c) => {
                      const active = fClassName === c;
                      return (
                        <Pressable
                          key={c}
                          onPress={() => {
                            setFClassName(c);
                            setFormDirty(true);
                            setPickerModal(null);
                          }}
                          style={[
                            styles.pickerOption,
                            webNoOutline,
                            {
                              backgroundColor: active ? tokens.lavenderBg : inputBg,
                              borderColor: active ? tokens.primary : subtleBorder,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontWeight: "600",
                              color: active ? tokens.primary : tokens.textPrimary,
                            }}
                          >
                            {c}
                          </Text>
                          {active ? <Check size={16} color={tokens.primary} /> : null}
                        </Pressable>
                      );
                    })
                  : null}

                {pickerModal === "formSection"
                  ? sectionOptions.map((s) => {
                      const active = fSectionName === s;
                      return (
                        <Pressable
                          key={s}
                          onPress={() => {
                            setFSectionName(s);
                            setFormDirty(true);
                            setPickerModal(null);
                          }}
                          style={[
                            styles.pickerOption,
                            webNoOutline,
                            {
                              backgroundColor: active ? tokens.lavenderBg : inputBg,
                              borderColor: active ? tokens.primary : subtleBorder,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontWeight: "600",
                              color: active ? tokens.primary : tokens.textPrimary,
                            }}
                          >
                            Section {s}
                          </Text>
                          {active ? <Check size={16} color={tokens.primary} /> : null}
                        </Pressable>
                      );
                    })
                  : null}

                {pickerModal === "formStatus"
                  ? (["Published", "Draft", "Completed"] as const).map((st) => {
                      const active = fStatus === st;
                      return (
                        <Pressable
                          key={st}
                          onPress={() => {
                            setFStatus(st);
                            setFormDirty(true);
                            setPickerModal(null);
                          }}
                          style={[
                            styles.pickerOption,
                            webNoOutline,
                            {
                              backgroundColor: active ? tokens.lavenderBg : inputBg,
                              borderColor: active ? tokens.primary : subtleBorder,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontWeight: "600",
                              color: active ? tokens.primary : tokens.textPrimary,
                            }}
                          >
                            {st}
                          </Text>
                          {active ? <Check size={16} color={tokens.primary} /> : null}
                        </Pressable>
                      );
                    })
                  : null}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* MORE OPTIONS MODAL */}
      <Modal
        visible={moreMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMoreMenuOpen(false)}
      >
        <View style={styles.centerOverlay}>
          <View
            style={[
              styles.centerDialog,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder, maxWidth: 320 },
            ]}
          >
            <View style={styles.modalHead}>
              <Text style={[styles.sheetTitle, { color: tokens.textPrimary }]}>More Options</Text>
              <Pressable onPress={() => setMoreMenuOpen(false)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>
            <Pressable
              onPress={() => {
                setMoreMenuOpen(false);
                void triggerRefresh();
              }}
              style={[styles.pickerOption, webNoOutline, { backgroundColor: inputBg, borderColor: subtleBorder }]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <RefreshCw size={16} color={tokens.primary} />
                <Text style={{ fontWeight: "600", color: tokens.textPrimary }}>Refresh Schedule</Text>
              </View>
            </Pressable>
            <Pressable
              onPress={() => {
                setMoreMenuOpen(false);
                resetAllFilters();
              }}
              style={[styles.pickerOption, webNoOutline, { backgroundColor: tokens.pinkTintBg, borderColor: tokens.pinkTintBg }]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <RotateCcw size={16} color={tokens.pinkTintText} />
                <Text style={{ fontWeight: "700", color: tokens.pinkTintText }}>Reset All Filters</Text>
              </View>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* DELETE CONFIRMATION DIALOG */}
      <Modal
        visible={deletingItem !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDeletingItem(null)}
      >
        <View style={styles.centerOverlay}>
          <View
            style={[
              styles.centerDialog,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder, maxWidth: 340, alignItems: "center" },
            ]}
          >
            <View style={[styles.deleteCircle, { backgroundColor: tokens.pinkTintBg }]}>
              <Trash2 size={24} color={tokens.pinkTintText} />
            </View>
            <Text style={[styles.sheetTitle, { color: tokens.textPrimary, textAlign: "center" }]}>
              Delete Examination?
            </Text>
            <Text style={{ fontSize: 12.5, color: tokens.textMuted, textAlign: "center" }}>
              Are you sure you want to delete this examination schedule? Students will no longer see it.
            </Text>
            {deletingItem ? (
              <View
                style={{
                  width: "100%",
                  borderRadius: RADII.input,
                  backgroundColor: inputBg,
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                }}
              >
                <Text
                  style={{ fontSize: 12, fontWeight: "700", color: tokens.textPrimary, textAlign: "center" }}
                >
                  {deletingItem.subjectName} • {deletingItem.examName} ({formatDateDisplay(deletingItem.examDate)})
                </Text>
              </View>
            ) : null}

            <View style={[styles.bottomBtnGrid, { width: "100%", marginTop: 4 }]}>
              <Pressable
                onPress={() => setDeletingItem(null)}
                style={[
                  styles.sheetCancelBtn,
                  webNoOutline,
                  { backgroundColor: inputBg, borderColor: subtleBorder },
                ]}
              >
                <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void handleConfirmDelete()}
                disabled={busyAction}
                style={[
                  styles.sheetCancelBtn,
                  webNoOutline,
                  {
                    backgroundColor: tokens.pinkTintText,
                    borderColor: tokens.pinkTintText,
                    opacity: busyAction ? 0.65 : 1,
                  },
                ]}
              >
                <Text style={{ fontSize: 12.5, fontWeight: "700", color: "#FFFFFF" }}>
                  {busyAction ? "Deleting..." : "Delete Examination"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* UNSAVED CHANGES DIALOG */}
      <Modal
        visible={unsavedModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setUnsavedModalOpen(false)}
      >
        <View style={styles.centerOverlay}>
          <View
            style={[
              styles.centerDialog,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder, maxWidth: 330, alignItems: "center" },
            ]}
          >
            <View style={[styles.deleteCircle, { backgroundColor: tokens.warningTintBg }]}>
              <AlertTriangle size={22} color={tokens.warningTintText} />
            </View>
            <Text style={[styles.sheetTitle, { color: tokens.textPrimary, textAlign: "center" }]}>
              Discard Unsaved Changes?
            </Text>
            <Text style={{ fontSize: 12.5, color: tokens.textMuted, textAlign: "center" }}>
              You have unsaved schedule changes. Leaving now will discard them.
            </Text>
            <View style={[styles.bottomBtnGrid, { width: "100%", marginTop: 4 }]}>
              <Pressable
                onPress={() => setUnsavedModalOpen(false)}
                style={[
                  styles.sheetCancelBtn,
                  webNoOutline,
                  { backgroundColor: inputBg, borderColor: subtleBorder },
                ]}
              >
                <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                  Keep Editing
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setUnsavedModalOpen(false);
                  setFormOpen(false);
                  setFormDirty(false);
                }}
                style={[
                  styles.sheetCancelBtn,
                  webNoOutline,
                  { backgroundColor: tokens.pinkTintText, borderColor: tokens.pinkTintText },
                ]}
              >
                <Text style={{ fontSize: 12.5, fontWeight: "700", color: "#FFFFFF" }}>Discard</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* TOAST WITH UNDO */}
      {toast ? (
        <View
          style={[
            styles.toastBar,
            { backgroundColor: toast.ok ? tokens.textPrimary : tokens.pinkTintText },
          ]}
        >
          <CheckCircle2 size={15} color={surfaceCardBg} />
          <Text style={[styles.toastText, { color: surfaceCardBg }]}>{toast.text}</Text>
          {toast.canUndo ? (
            <Pressable onPress={() => void handleUndoDelete()} style={webNoOutline}>
              <Text
                style={{
                  fontSize: 12.5,
                  fontWeight: "800",
                  color: tokens.lavenderBg,
                  textDecorationLine: "underline",
                }}
              >
                Undo
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  heroArtBox: {
    borderRadius: 14,
    padding: 4,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
  },
  tabsCard: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 6,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  tabsScroll: {
    gap: 6,
    alignItems: "center",
  },
  tabPillActive: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  tabPillActiveText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  tabPillInactive: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  tabPillInactiveText: {
    fontSize: 12.5,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  twoColRow: {
    flexDirection: "row",
    gap: 10,
  },
  selectorCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 3,
  },
  selectorLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  selectorValRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  selectorValText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "700",
  },
  ctaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  createExamBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 12,
    paddingVertical: 11.5,
  },
  createExamText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
  },
  refreshSquareBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  searchWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    height: 38,
  },
  searchInput: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "500",
  },
  toolSquareBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  activeDot: {
    position: "absolute",
    top: 7,
    right: 7,
    width: 7,
    height: 7,
    borderRadius: 99,
  },
  activeFilterBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  listSummaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  scheduleCard: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 14,
    gap: 10,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  cardSubjectWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  subjectIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  titleBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  subjectTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  nextExamPill: {
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
  },
  nextExamText: {
    color: "#FFFFFF",
    fontSize: 10.5,
    fontWeight: "700",
  },
  examSubtitle: {
    fontSize: 12,
    fontWeight: "500",
    marginTop: 1,
  },
  statusBadge: {
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
  },
  metaGridBox: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  metaRowPair: {
    flexDirection: "row",
    gap: 10,
  },
  metaCell: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minWidth: 0,
  },
  metaCellText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  cardFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 2,
  },
  marksSummary: {
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  actionBtnsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  circleActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  paginationBar: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pageBtn: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  emptyCard: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  emptyCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  emptySub: {
    fontSize: 12.5,
    textAlign: "center",
    maxWidth: 260,
  },
  emptyBtnsRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 6,
  },
  emptyResetBtn: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  emptyCreateBtn: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  instructionsCard: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  instructionsLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    minWidth: 0,
  },
  infoCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  instructionsTitle: {
    fontSize: 14.5,
    fontWeight: "700",
    marginBottom: 3,
  },
  instructionsBullet: {
    fontSize: 12,
    lineHeight: 17,
  },
  bottomSheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  bottomSheetCard: {
    width: "100%",
    maxWidth: 480,
    borderTopLeftRadius: RADII.hero,
    borderTopRightRadius: RADII.hero,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: "800",
  },
  closeCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  detailGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  detailTile: {
    width: "48.5%",
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 3,
  },
  marksBanner: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  instrBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  bottomBtnGrid: {
    flexDirection: "row",
    gap: 10,
  },
  deleteSheetBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  gradSheetBtn: {
    borderRadius: 12,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  sheetCancelBtn: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  threeBtnGrid: {
    flexDirection: "row",
    gap: 8,
  },
  triBtn: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  triGradBtn: {
    borderRadius: 12,
    paddingVertical: 11.5,
    alignItems: "center",
    justifyContent: "center",
  },
  formErrBanner: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  formSectionCard: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: "600",
    marginBottom: 4,
  },
  textInput: {
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12.5,
    fontWeight: "500",
  },
  textArea: {
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 58,
    textAlignVertical: "top",
    fontSize: 12.5,
  },
  selectBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8.5,
  },
  subjectRowsHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  addSubRowBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  centerOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  centerDialog: {
    width: "100%",
    maxWidth: 420,
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  modalHead: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pillWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  choicePill: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  pickerOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  deleteCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  toastBar: {
    position: "absolute",
    bottom: 84,
    alignSelf: "center",
    borderRadius: RADII.pill,
    paddingHorizontal: 16,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 4,
  },
  toastText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
});
