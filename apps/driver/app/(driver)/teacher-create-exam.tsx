import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  BookOpen,
  Bookmark,
  Calendar as CalendarIcon,
  CalendarCheck2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  FileUp,
  GraduationCap,
  HelpCircle,
  Laptop,
  Layers,
  List,
  Lock,
  PenTool,
  Plus,
  PlusCircle,
  Save,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Trash2,
  Users,
  X,
  XCircle,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
  type TeacherExamMode,
  type TeacherMockExamItem,
  type TeacherQuestionType,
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
import { deleteSecureValue, readSecureValue, writeSecureValue } from "../../src/lib/storage";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

type WizardStep = 1 | 2 | 3;

interface QuestionDraft {
  id: string;
  prompt: string;
  questionType: TeacherQuestionType;
  marksText: string;
  options: string[];
  correctAnswer: string;
  selected: boolean;
}

interface BankItemEntry {
  id: string;
  sourceLabel: string;
  sourceKind: "bank" | "set" | "exam";
  difficulty: string;
  favorite: boolean;
  prompt: string;
  questionType: TeacherQuestionType;
  marks: number;
  options?: string[];
  correctAnswer?: string | null;
}

interface WizardDraftStorage {
  id: string | null;
  examName: string;
  academicSession: string;
  examType: string;
  classKey: string;
  subjectName: string;
  scheduledDate: string;
  venue: string;
  startTime: string;
  endTime: string;
  examMode: TeacherExamMode;
  totalMarksText: string;
  passingMarksText: string;
  gradingSystem: string;
  shuffleQuestions: boolean;
  showResultsToStudents: boolean;
  addToExamSchedule: boolean;
  preventSwitching: boolean;
  examLanguage: string;
  instructions: string;
  questions: QuestionDraft[];
}

const DRAFT_STORAGE_KEY = "scholonix_conduct_exam_wizard_v2";
const ACTIVE_GRADIENT: readonly [string, string] = ["#7028E4", "#4920B8"];

const SESSION_OPTIONS = ["2026 – 2027", "2025 – 2026", "2027 – 2028"] as const;
const EXAM_TYPE_OPTIONS = [
  "Unit Test",
  "Half Yearly",
  "Annual",
  "Monthly Test",
  "Practical",
  "Other",
] as const;
const GRADING_OPTIONS = ["Percentage", "Grade (A–F)", "GPA"] as const;
const EXAM_LANGUAGE_OPTIONS = ["English", "Hindi", "Bengali", "Arabic"] as const;

const DEFAULT_EXAM_INSTRUCTIONS =
  "Read all questions carefully before answering. Total duration is 60 minutes. Calculators and smartwatches are strictly prohibited.";

const TIME_SLOTS = [
  "08:00",
  "08:30",
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "12:00",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
] as const;

const INSTRUCTION_PRESETS = [
  "Attempt all compulsory questions neatly.",
  "Show step-by-step calculations for full credit.",
  "Electronic gadgets and smartwatches are strictly prohibited.",
  "No negative marking applies for incorrect responses.",
] as const;

const QUESTION_TYPE_OPTIONS: Array<{
  value: TeacherQuestionType;
  label: string;
  bucket: "MCQ" | "SHORT" | "LONG" | "OTHER";
}> = [
  { value: "MCQ", label: "MCQ", bucket: "MCQ" },
  { value: "SHORT", label: "Short", bucket: "SHORT" },
  { value: "LONG", label: "Long", bucket: "LONG" },
  { value: "TRUE_FALSE", label: "True / False", bucket: "OTHER" },
  { value: "FILL_BLANK", label: "Fill Blank", bucket: "OTHER" },
  { value: "NUMERICAL", label: "Numerical", bucket: "OTHER" },
];

const MONTH_SHORT_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function formatDisplayDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return iso || "—";
  const mon = MONTH_SHORT_NAMES[Number(m[2]) - 1] ?? m[2];
  return `${Number(m[3])} ${mon} ${m[1]}`;
}

function formatTimeRange(start: string, end: string): string {
  const fmt = (hhmm: string) => {
    const [hStr, mStr] = hhmm.split(":");
    const h = Number(hStr);
    if (!Number.isFinite(h)) return hhmm;
    const suffix = h >= 12 ? "PM" : "AM";
    const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
    return `${h12}:${mStr ?? "00"} ${suffix}`;
  };
  if (!start || !end) return "—";
  return `${fmt(start)} – ${fmt(end)}`;
}

function parseMinutesFromTime(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
}

function makeQuestionId(): string {
  return `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function formatClassLabel(className: string, sectionName?: string | null): string {
  const sec = sectionName?.trim() || "A";
  return /^class\b/i.test(className) ? `${className} – ${sec}` : `Class ${className} – ${sec}`;
}

function getBucketForType(qType: TeacherQuestionType): "MCQ" | "SHORT" | "LONG" | "OTHER" {
  return QUESTION_TYPE_OPTIONS.find((o) => o.value === qType)?.bucket ?? "OTHER";
}

function parseImportedQuestionsText(raw: string): QuestionDraft[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as Array<Record<string, unknown>>;
      if (Array.isArray(parsed)) {
        const list: QuestionDraft[] = [];
        for (const item of parsed) {
          const prompt = String(item.prompt ?? item.question ?? item.text ?? "").trim();
          if (prompt.length < 2) continue;
          const rawType = String(item.questionType ?? item.type ?? "SHORT").toUpperCase();
          const qType: TeacherQuestionType =
            rawType === "MCQ" ||
            rawType === "SHORT" ||
            rawType === "LONG" ||
            rawType === "NUMERICAL" ||
            rawType === "TRUE_FALSE" ||
            rawType === "FILL_BLANK"
              ? rawType
              : rawType.includes("TRUE")
                ? "TRUE_FALSE"
                : rawType.includes("FILL")
                  ? "FILL_BLANK"
                  : "SHORT";
          const marks = Math.max(1, Math.min(200, Number(item.marks) || 5));
          const opts = Array.isArray(item.options)
            ? item.options.map((o) => String(o).trim()).filter(Boolean)
            : [];
          list.push({
            id: makeQuestionId(),
            prompt,
            questionType: qType,
            marksText: String(marks),
            options: [...opts, "", "", "", ""].slice(0, 4),
            correctAnswer: String(item.correctAnswer ?? item.answer ?? "").trim(),
            selected: true,
          });
        }
        return list;
      }
    } catch {
      // fall through
    }
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const results: QuestionDraft[] = [];
  for (const line of lines) {
    const clean = line.replace(/^\d+[.)]\s*/, "");
    if (clean.includes("|")) {
      const [p, tRaw, mRaw, ans] = clean.split("|").map((s) => s.trim());
      if (!p || p.length < 2) continue;
      const upper = (tRaw || "SHORT").toUpperCase();
      const qType: TeacherQuestionType = upper.includes("MCQ")
        ? "MCQ"
        : upper.includes("LONG")
          ? "LONG"
          : upper.includes("TRUE")
            ? "TRUE_FALSE"
            : upper.includes("FILL")
              ? "FILL_BLANK"
              : upper.includes("NUM")
                ? "NUMERICAL"
                : "SHORT";
      results.push({
        id: makeQuestionId(),
        prompt: p,
        questionType: qType,
        marksText: String(Math.max(1, Math.min(200, Number(mRaw) || 5))),
        options: ["", "", "", ""],
        correctAnswer: ans || "",
        selected: true,
      });
    } else if (clean.length >= 2) {
      const marksMatch = /\((\d+)\s*(?:m|marks?)\)\s*$/i.exec(clean);
      const marks = marksMatch ? Math.max(1, Math.min(200, Number(marksMatch[1]) || 5)) : 5;
      const prompt = marksMatch ? clean.slice(0, marksMatch.index).trim() : clean;
      results.push({
        id: makeQuestionId(),
        prompt,
        questionType: prompt.includes("____") ? "FILL_BLANK" : "SHORT",
        marksText: String(marks),
        options: ["", "", "", ""],
        correctAnswer: "",
        selected: true,
      });
    }
  }
  return results;
}

function generatePreviewQuestion(params: {
  topic: string;
  subject: string;
  classLabel: string;
  type: TeacherQuestionType;
}): QuestionDraft {
  const cleanTopic = params.topic.trim() || `${params.subject || "Core"} Concepts`;
  if (params.type === "MCQ") {
    return {
      id: makeQuestionId(),
      prompt: `Which statement best describes ${cleanTopic} in ${params.subject || "this subject"}?`,
      questionType: "MCQ",
      marksText: "2",
      options: [
        `Standard ${cleanTopic} principle`,
        "Inverse approximation",
        "Constant boundary case",
        "None of the above",
      ],
      correctAnswer: `Standard ${cleanTopic} principle`,
      selected: true,
    };
  }
  if (params.type === "SHORT") {
    return {
      id: makeQuestionId(),
      prompt: `Solve and verify a ${cleanTopic} problem with step-by-step reasoning.`,
      questionType: "SHORT",
      marksText: "4",
      options: ["", "", "", ""],
      correctAnswer: `Step-by-step method for ${cleanTopic}.`,
      selected: true,
    };
  }
  if (params.type === "LONG") {
    return {
      id: makeQuestionId(),
      prompt: `Explain ${cleanTopic} in detail and illustrate its application for ${params.classLabel}.`,
      questionType: "LONG",
      marksText: "8",
      options: ["", "", "", ""],
      correctAnswer: `Complete structured derivation and worked example on ${cleanTopic}.`,
      selected: true,
    };
  }
  return {
    id: makeQuestionId(),
    prompt: `True or False: All core laws of ${cleanTopic} hold under standard conditions.`,
    questionType: params.type,
    marksText: "2",
    options: params.type === "TRUE_FALSE" ? ["True", "False", "", ""] : ["", "", "", ""],
    correctAnswer: params.type === "TRUE_FALSE" ? "True" : cleanTopic,
    selected: true,
  };
}

function AnimatedToggleSwitch({
  value,
  onToggle,
  accessibilityLabel,
  trackOffColor,
}: {
  value: boolean;
  onToggle: () => void;
  accessibilityLabel: string;
  trackOffColor: string;
}) {
  const anim = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(anim, {
      toValue: value ? 1 : 0,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [anim, value]);

  const translateX = anim.interpolate({ inputRange: [0, 1], outputRange: [0, 20] });

  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={accessibilityLabel}
      style={[styles.switchHit, webNoOutline]}
    >
      {value ? (
        <LinearGradient
          colors={ACTIVE_GRADIENT}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.switchTrack}
        >
          <Animated.View style={[styles.switchKnob, { transform: [{ translateX }] }]} />
        </LinearGradient>
      ) : (
        <View style={[styles.switchTrack, { backgroundColor: trackOffColor }]}>
          <Animated.View style={[styles.switchKnob, { transform: [{ translateX }] }]} />
        </View>
      )}
    </Pressable>
  );
}

function StepBannerIllustration({
  variant,
  isDark,
  accent,
}: {
  variant: "details" | "questions" | "publish";
  isDark: boolean;
  accent: string;
}) {
  const cardBg = isDark ? "rgba(255,255,255,0.08)" : "#FFFFFF";
  const softFill = isDark ? "rgba(139,92,246,0.22)" : "#EFE8FF";
  return (
    <View
      style={[
        styles.bannerArtWrap,
        {
          backgroundColor: softFill,
          borderColor: isDark ? "rgba(139,92,246,0.35)" : "rgba(112,40,228,0.16)",
        },
      ]}
    >
      <Svg width={44} height={44} viewBox="0 0 44 44" fill="none">
        <Rect x={6} y={7} width={32} height={30} rx={7} fill={cardBg} />
        {variant === "details" ? (
          <>
            <Rect x={10} y={11} width={24} height={5} rx={2.5} fill={accent} />
            <Rect x={10} y={20} width={16} height={3} rx={1.5} fill={accent} opacity={0.45} />
            <Rect x={10} y={26} width={22} height={3} rx={1.5} fill={accent} opacity={0.35} />
            <Circle cx={31} cy={27} r={4.5} fill="#10B981" />
          </>
        ) : variant === "questions" ? (
          <>
            <Circle cx={14} cy={16} r={3} fill={accent} />
            <Rect x={20} y={14.5} width={13} height={3} rx={1.5} fill={accent} opacity={0.65} />
            <Circle cx={14} cy={24} r={3} fill="#2B72EA" />
            <Rect x={20} y={22.5} width={13} height={3} rx={1.5} fill="#2B72EA" opacity={0.65} />
            <Circle cx={14} cy={32} r={3} fill="#10B981" />
            <Rect x={20} y={30.5} width={10} height={3} rx={1.5} fill="#10B981" opacity={0.65} />
          </>
        ) : (
          <>
            <Circle cx={22} cy={22} r={10} fill="#10B981" opacity={0.2} />
            <Path
              d="M17 22.5L20.5 26L27.5 18.5"
              stroke="#10B981"
              strokeWidth={2.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
      </Svg>
    </View>
  );
}

export default function TeacherCreateExamScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const isDark = mode === "dark";
  const { width: viewportWidth } = useWindowDimensions();
  const isCompact = viewportWidth < 380;
  const contentMaxWidth = viewportWidth >= 1024 ? 860 : viewportWidth >= 680 ? 640 : 480;

  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ mockExamId?: string; examId?: string; step?: string }>();
  const requestedExamId =
    (typeof params.mockExamId === "string" && params.mockExamId.trim()) ||
    (typeof params.examId === "string" && params.examId.trim()) ||
    "";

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

  const [step, setStep] = useState<WizardStep>(() => {
    const raw = typeof params.step === "string" ? Number(params.step) : 1;
    return raw === 2 || raw === 3 ? raw : 1;
  });

  const [editingExamId, setEditingExamId] = useState<string | null>(requestedExamId || null);
  const [hydratedFromSource, setHydratedFromSource] = useState(false);

  // Step 1 fields
  const [examName, setExamName] = useState("Unit Test – Chapter 2");
  const [academicSession, setAcademicSession] = useState<string>("2026 – 2027");
  const [examType, setExamType] = useState<string>("Unit Test");
  const [classKey, setClassKey] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [scheduledDate, setScheduledDate] = useState(getTodayIso());
  const [venue, setVenue] = useState("Exam Hall – A");
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("11:00");
  const [examMode, setExamMode] = useState<TeacherExamMode>("Offline");
  const [totalMarksText, setTotalMarksText] = useState("50");
  const [passingMarksText, setPassingMarksText] = useState("18");
  const [gradingSystem, setGradingSystem] = useState<string>("Percentage");
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [showResultsToStudents, setShowResultsToStudents] = useState(false);
  const [addToExamSchedule, setAddToExamSchedule] = useState(true);
  const [preventSwitching, setPreventSwitching] = useState(true);
  const [examLanguage, setExamLanguage] = useState<string>("English");
  const [instructions, setInstructions] = useState(DEFAULT_EXAM_INSTRUCTIONS);
  const [advancedOptionsOpen, setAdvancedOptionsOpen] = useState(false);
  const [step1ErrorBanner, setStep1ErrorBanner] = useState<string | null>(null);

  // Step 2: Question Setup state & modals
  const [questions, setQuestions] = useState<QuestionDraft[]>([]);
  const [bulkMenuOpen, setBulkMenuOpen] = useState(false);
  const [viewDetailsOpen, setViewDetailsOpen] = useState(false);
  const [qFormOpen, setQFormOpen] = useState(false);
  const [editingQId, setEditingQId] = useState<string | null>(null);
  const [qfPrompt, setQfPrompt] = useState("");
  const [qfType, setQfType] = useState<TeacherQuestionType>("MCQ");
  const [qfMarks, setQfMarks] = useState("5");
  const [qfOptions, setQfOptions] = useState<string[]>(["", "", "", ""]);
  const [qfCorrect, setQfCorrect] = useState("");
  const [qfSaveToBank, setQfSaveToBank] = useState(true);

  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [bankSearch, setBankSearch] = useState("");
  const [bankFilterType, setBankFilterType] = useState<string>("all");
  const [bankFilterDiff, setBankFilterDiff] = useState<string>("all");
  const [bankCheckedIds, setBankCheckedIds] = useState<Record<string, boolean>>({});
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importText, setImportText] = useState("");

  const [autoGenOpen, setAutoGenOpen] = useState(false);
  const [agTopic, setAgTopic] = useState("Linear Equations");
  const [agType, setAgType] = useState<TeacherQuestionType>("MCQ");
  const [agPreview, setAgPreview] = useState<QuestionDraft | null>(null);

  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[]>([]);

  // Step 3: Review & Publish state & quick-edit modals
  const [viewQuestionsOpen, setViewQuestionsOpen] = useState(false);
  const [quickEditOverviewOpen, setQuickEditOverviewOpen] = useState(false);
  const [qeTitle, setQeTitle] = useState("");
  const [qeDate, setQeDate] = useState("");
  const [qePassMarks, setQePassMarks] = useState("");
  const [quickEditInstOpen, setQuickEditInstOpen] = useState(false);
  const [qeInstText, setQeInstText] = useState("");

  // Shared pickers, saving, confirmation & toast
  const [pickerModal, setPickerModal] = useState<
    | null
    | "session"
    | "examType"
    | "class"
    | "subject"
    | "grading"
    | "startTime"
    | "endTime"
    | "language"
  >(null);
  const [savingStatus, setSavingStatus] = useState<"idle" | "draft" | "publish">("idle");
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [publishedResult, setPublishedResult] = useState<TeacherMockExamItem | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const stepMotionStyle = useSmoothKeyTransition(step, 10);

  const showToast = (text: string, ok = true) => {
    setToast({ ok, text });
  };

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(id);
  }, [toast]);

  // Build available class-section & subject options from SaaS portal data
  const classOptions = useMemo(() => {
    const map = new Map<
      string,
      { key: string; className: string; sectionName: string; label: string; subjects: string[] }
    >();
    for (const a of portal?.classAssignments ?? []) {
      const sec = a.sectionName?.trim() || "A";
      const key = `${a.className}::${sec}`;
      const existing = map.get(key);
      if (existing) {
        if (a.subjectName && !existing.subjects.includes(a.subjectName)) {
          existing.subjects.push(a.subjectName);
        }
      } else {
        map.set(key, {
          key,
          className: a.className,
          sectionName: sec,
          label: formatClassLabel(a.className, sec),
          subjects: a.subjectName ? [a.subjectName] : [],
        });
      }
    }
    for (const r of portal?.rosterStudents ?? []) {
      const sec = r.sectionName?.trim() || "A";
      const key = `${r.className}::${sec}`;
      const existing = map.get(key);
      if (existing) {
        if (r.subjectName && !existing.subjects.includes(r.subjectName)) {
          existing.subjects.push(r.subjectName);
        }
      } else {
        map.set(key, {
          key,
          className: r.className,
          sectionName: sec,
          label: formatClassLabel(r.className, sec),
          subjects: r.subjectName ? [r.subjectName] : [],
        });
      }
    }
    return Array.from(map.values());
  }, [portal?.classAssignments, portal?.rosterStudents]);

  const selectedClassOption = useMemo(
    () => classOptions.find((c) => c.key === classKey) ?? classOptions[0] ?? null,
    [classKey, classOptions],
  );

  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    for (const sub of selectedClassOption?.subjects ?? []) {
      if (sub && sub.toLowerCase() !== "class teacher") set.add(sub);
    }
    for (const a of portal?.classAssignments ?? []) {
      if (a.subjectName && a.subjectName.toLowerCase() !== "class teacher") set.add(a.subjectName);
    }
    for (const s of portal?.teacher?.subjects ?? []) {
      if (s && s.toLowerCase() !== "class teacher") set.add(s);
    }
    if (subjectName && !set.has(subjectName)) set.add(subjectName);
    return set.size > 0 ? Array.from(set) : ["Mathematics", "Science", "English"];
  }, [portal?.classAssignments, portal?.teacher?.subjects, selectedClassOption?.subjects, subjectName]);

  // Hydrate either from existing mock exam or local draft
  useEffect(() => {
    if (hydratedFromSource) return;

    if (requestedExamId && portal?.mockExams) {
      const target = portal.mockExams.find((m) => m.id === requestedExamId);
      if (target) {
        setEditingExamId(target.id);
        setExamName(target.title);
        setAcademicSession(target.academicSession || "2026 – 2027");
        setExamType(target.examType || "Unit Test");
        setClassKey(`${target.className}::${target.sectionName || "A"}`);
        setSubjectName(target.subjectName);
        setScheduledDate(target.scheduledDate || getTodayIso());
        setVenue(target.venue || "Exam Hall – A");
        setStartTime(target.startTime || "10:00");
        setEndTime(target.endTime || "11:00");
        setExamMode(target.examMode || "Offline");
        setTotalMarksText(String(target.totalMarks));
        setPassingMarksText(String(target.passingMarks));
        setGradingSystem(target.gradingSystem || "Percentage");
        setShuffleQuestions(target.shuffleQuestions ?? true);
        setShowResultsToStudents(target.showResultsToStudents ?? false);
        setAddToExamSchedule(target.addToExamSchedule ?? true);
        setPreventSwitching(target.preventSwitching ?? true);
        setExamLanguage(target.examLanguage || "English");
        setInstructions(target.instructions ?? DEFAULT_EXAM_INSTRUCTIONS);
        setQuestions(
          (target.questions ?? []).map((q) => ({
            id: q.id,
            prompt: q.prompt,
            questionType: q.questionType,
            marksText: String(q.marks),
            options: q.options?.length ? [...q.options, "", "", "", ""].slice(0, 4) : ["", "", "", ""],
            correctAnswer: q.correctAnswer ?? "",
            selected: true,
          })),
        );
        setHydratedFromSource(true);
        return;
      }
    }

    if (!requestedExamId) {
      let active = true;
      void readSecureValue(DRAFT_STORAGE_KEY)
        .then((raw) => {
          if (!active) return;
          if (raw) {
            const parsed = JSON.parse(raw) as Partial<WizardDraftStorage>;
            if (parsed.id) setEditingExamId(parsed.id);
            if (parsed.examName) setExamName(parsed.examName);
            if (parsed.academicSession) setAcademicSession(parsed.academicSession);
            if (parsed.examType) setExamType(parsed.examType);
            if (parsed.classKey) setClassKey(parsed.classKey);
            if (parsed.subjectName) setSubjectName(parsed.subjectName);
            if (parsed.scheduledDate) setScheduledDate(parsed.scheduledDate);
            if (parsed.venue) setVenue(parsed.venue);
            if (parsed.startTime) setStartTime(parsed.startTime);
            if (parsed.endTime) setEndTime(parsed.endTime);
            if (parsed.examMode) setExamMode(parsed.examMode);
            if (parsed.totalMarksText) setTotalMarksText(parsed.totalMarksText);
            if (parsed.passingMarksText) setPassingMarksText(parsed.passingMarksText);
            if (parsed.gradingSystem) setGradingSystem(parsed.gradingSystem);
            if (typeof parsed.shuffleQuestions === "boolean") setShuffleQuestions(parsed.shuffleQuestions);
            if (typeof parsed.showResultsToStudents === "boolean")
              setShowResultsToStudents(parsed.showResultsToStudents);
            if (typeof parsed.addToExamSchedule === "boolean")
              setAddToExamSchedule(parsed.addToExamSchedule);
            if (typeof parsed.preventSwitching === "boolean") setPreventSwitching(parsed.preventSwitching);
            if (parsed.examLanguage) setExamLanguage(parsed.examLanguage);
            if (typeof parsed.instructions === "string") setInstructions(parsed.instructions);
            if (Array.isArray(parsed.questions)) {
              setQuestions(
                parsed.questions.map((q) => ({
                  ...q,
                  selected: typeof q.selected === "boolean" ? q.selected : true,
                })),
              );
            }
          }
          setHydratedFromSource(true);
        })
        .catch(() => {
          if (active) setHydratedFromSource(true);
        });
      return () => {
        active = false;
      };
    }
  }, [hydratedFromSource, portal?.mockExams, requestedExamId]);

  useEffect(() => {
    if (!classKey && classOptions.length > 0) {
      const first = classOptions[0]!;
      setClassKey(first.key);
      if (!subjectName) setSubjectName(first.subjects[0] || subjectOptions[0] || "Mathematics");
    } else if (!subjectName && subjectOptions.length > 0) {
      setSubjectName(subjectOptions[0]!);
    }
  }, [classKey, classOptions, subjectName, subjectOptions]);

  // Auto-save local draft while editing
  useEffect(() => {
    if (!hydratedFromSource || requestedExamId) return;
    const payload: WizardDraftStorage = {
      id: editingExamId,
      examName,
      academicSession,
      examType,
      classKey,
      subjectName,
      scheduledDate,
      venue,
      startTime,
      endTime,
      examMode,
      totalMarksText,
      passingMarksText,
      gradingSystem,
      shuffleQuestions,
      showResultsToStudents,
      addToExamSchedule,
      preventSwitching,
      examLanguage,
      instructions,
      questions,
    };
    const timer = setTimeout(() => {
      void writeSecureValue(DRAFT_STORAGE_KEY, JSON.stringify(payload)).catch(() => undefined);
    }, 450);
    return () => clearTimeout(timer);
  }, [
    academicSession,
    addToExamSchedule,
    classKey,
    editingExamId,
    endTime,
    examLanguage,
    examMode,
    examName,
    examType,
    gradingSystem,
    hydratedFromSource,
    instructions,
    passingMarksText,
    preventSwitching,
    questions,
    requestedExamId,
    scheduledDate,
    showResultsToStudents,
    shuffleQuestions,
    startTime,
    subjectName,
    totalMarksText,
    venue,
  ]);

  // Live Schedule, Marks, Breakdown, Student Eligibility & Validation Calculations
  const durationMinutes = useMemo(() => {
    const s = parseMinutesFromTime(startTime);
    const e = parseMinutesFromTime(endTime);
    if (s === null || e === null) return null;
    return e - s;
  }, [endTime, startTime]);

  const isTimeValid = durationMinutes !== null && durationMinutes > 0;
  const totalMarks = Number(totalMarksText);
  const passingMarks = Number(passingMarksText);
  const isDateValid = /^\d{4}-\d{2}-\d{2}$/.test(scheduledDate.trim());
  const isMarksValid =
    Number.isFinite(totalMarks) &&
    totalMarks > 0 &&
    Number.isFinite(passingMarks) &&
    passingMarks > 0 &&
    passingMarks <= totalMarks;

  const allocatedMarks = useMemo(
    () =>
      questions.reduce((sum, q) => {
        const m = Number(q.marksText);
        return sum + (Number.isFinite(m) && m > 0 ? m : 0);
      }, 0),
    [questions],
  );

  const isOverMarks =
    Number.isFinite(totalMarks) && totalMarks > 0 && allocatedMarks > totalMarks;

  const questionBuckets = useMemo(() => {
    const counts = {
      MCQ: { count: 0, marks: 0 },
      SHORT: { count: 0, marks: 0 },
      LONG: { count: 0, marks: 0 },
      OTHER: { count: 0, marks: 0 },
    };
    for (const q of questions) {
      const m = Number(q.marksText);
      const validM = Number.isFinite(m) && m > 0 ? m : 0;
      const bucket = getBucketForType(q.questionType);
      counts[bucket].count += 1;
      counts[bucket].marks += validM;
    }
    return counts;
  }, [questions]);

  // Linked Question Bank Pool: Question Bank items + Question Sets + existing Mock Exams
  const questionBankPool = useMemo<BankItemEntry[]>(() => {
    const items: BankItemEntry[] = [];
    for (const qb of portal?.questionBankItems ?? []) {
      if (qb.category === "archived") continue;
      items.push({
        id: `qb-${qb.id}`,
        sourceLabel: `Question Bank · ${qb.subjectName}`,
        sourceKind: "bank",
        difficulty: qb.difficulty || "Medium",
        favorite: Boolean(qb.isFavorite),
        prompt: qb.prompt,
        questionType: qb.questionType,
        marks: qb.marks,
        options: qb.options,
        correctAnswer: qb.answerKey ?? null,
      });
    }
    for (const qp of portal?.questionPapers ?? []) {
      for (const sec of qp.sections ?? []) {
        for (const q of sec.questions ?? []) {
          items.push({
            id: `qp-${qp.id}-${q.id}`,
            sourceLabel: `Saved Set: ${qp.title}`,
            sourceKind: "set",
            difficulty: "Medium",
            favorite: false,
            prompt: q.prompt,
            questionType: q.questionType,
            marks: q.marks,
            options: q.options,
            correctAnswer: q.answerKey ?? null,
          });
        }
      }
    }
    for (const mx of portal?.mockExams ?? []) {
      if (mx.id === editingExamId) continue;
      for (const q of mx.questions ?? []) {
        items.push({
          id: `mx-${mx.id}-${q.id}`,
          sourceLabel: `Exam: ${mx.title}`,
          sourceKind: "exam",
          difficulty: "Medium",
          favorite: false,
          prompt: q.prompt,
          questionType: q.questionType,
          marks: q.marks,
          options: q.options,
          correctAnswer: q.correctAnswer ?? null,
        });
      }
    }
    return items;
  }, [editingExamId, portal?.mockExams, portal?.questionBankItems, portal?.questionPapers]);

  // Live Enrolled / Eligible / Excluded calculation from SaaS rosterStudents + studentLeaveRequests
  const classEligibility = useMemo(() => {
    const targetClass = selectedClassOption?.className?.trim().toLowerCase() ?? "";
    const targetSection = selectedClassOption?.sectionName?.trim().toLowerCase() ?? "";
    const enrolledStudents = (portal?.rosterStudents ?? []).filter((stu) => {
      if (!targetClass) return false;
      const sameClass = stu.className.trim().toLowerCase() === targetClass;
      const sameSec =
        !targetSection ||
        targetSection === "all" ||
        (stu.sectionName?.trim().toLowerCase() || "a") === targetSection;
      return sameClass && sameSec;
    });

    const enrolledIds = new Set(enrolledStudents.map((s) => s.studentId));
    const onLeaveIds = new Set<string>();
    if (isDateValid) {
      for (const lr of portal?.studentLeaveRequests ?? []) {
        if (lr.status !== "APPROVED") continue;
        if (!enrolledIds.has(lr.studentId)) continue;
        if (lr.startDate <= scheduledDate && scheduledDate <= lr.endDate) {
          onLeaveIds.add(lr.studentId);
        }
      }
    }

    const enrolled = enrolledStudents.length;
    const excluded = onLeaveIds.size;
    const eligible = Math.max(0, enrolled - excluded);
    return { enrolled, eligible, excluded };
  }, [isDateValid, portal?.rosterStudents, portal?.studentLeaveRequests, scheduledDate, selectedClassOption]);

  // 5-Point Final Validation Checklist (Step 3)
  const validationChecks = useMemo(
    () => [
      {
        label: "Exam details completed",
        ok: Boolean(examName.trim().length >= 2 && isDateValid && subjectName.trim()),
      },
      {
        label: "Questions added successfully",
        ok: questions.length > 0,
      },
      {
        label: "Total marks verified",
        ok: isMarksValid && !isOverMarks,
      },
      {
        label: "Instructions configured",
        ok: instructions.trim().length >= 4,
      },
      {
        label: "Exam schedule confirmed",
        ok: Boolean(isTimeValid && selectedClassOption),
      },
    ],
    [
      examName,
      instructions,
      isDateValid,
      isMarksValid,
      isOverMarks,
      isTimeValid,
      questions.length,
      selectedClassOption,
      subjectName,
    ],
  );
  const validationPassedCount = validationChecks.filter((c) => c.ok).length;
  const allValidated = validationPassedCount === validationChecks.length;

  const validateStep1 = (): boolean => {
    setStep1ErrorBanner(null);
    if (examName.trim().length < 2) {
      const msg = "Please enter an Exam Title (at least 2 characters).";
      setStep1ErrorBanner(msg);
      showToast(msg, false);
      return false;
    }
    if (!selectedClassOption) {
      const msg = "No assigned class found in your Teacher workspace.";
      setStep1ErrorBanner(msg);
      showToast(msg, false);
      return false;
    }
    if (!subjectName.trim()) {
      const msg = "Please select a Subject.";
      setStep1ErrorBanner(msg);
      showToast(msg, false);
      return false;
    }
    if (!isDateValid || !isTimeValid) {
      const msg = "Please select a valid date and ensure End Time is after Start Time.";
      setStep1ErrorBanner(msg);
      showToast(msg, false);
      return false;
    }
    if (!isMarksValid) {
      const msg = "Passing Marks must be between 1 and Total Marks.";
      setStep1ErrorBanner(msg);
      showToast(msg, false);
      return false;
    }
    return true;
  };

  const goToStep = (target: WizardStep) => {
    if (target > 1 && !validateStep1()) {
      setStep(1);
      return;
    }
    if (target === 3) {
      if (questions.length === 0) {
        showToast("Add at least one question before Review & Publish.", false);
        setStep(2);
        return;
      }
      if (isOverMarks) {
        showToast(`Total marks (${allocatedMarks}) exceed the ${totalMarks}-mark limit.`, false);
        setStep(2);
        return;
      }
    }
    setBulkMenuOpen(false);
    setStep(target);
  };

  // Step 2 Question Handlers
  const openCreateQuestionModal = () => {
    setEditingQId(null);
    setQfPrompt("");
    setQfType("MCQ");
    const rem = Math.max(1, (Number.isFinite(totalMarks) ? totalMarks : 50) - allocatedMarks);
    setQfMarks(String(Math.min(5, rem)));
    setQfOptions(["", "", "", ""]);
    setQfCorrect("");
    setQfSaveToBank(true);
    setQFormOpen(true);
  };

  const openEditQuestionModal = (q: QuestionDraft) => {
    setEditingQId(q.id);
    setQfPrompt(q.prompt);
    setQfType(q.questionType);
    setQfMarks(q.marksText);
    setQfOptions([...q.options, "", "", "", ""].slice(0, 4));
    setQfCorrect(q.correctAnswer);
    setQfSaveToBank(false);
    setQFormOpen(true);
  };

  const handleSaveQuestionForm = async () => {
    const cleanPrompt = qfPrompt.trim();
    if (cleanPrompt.length < 2) {
      showToast("Please enter question text", false);
      return;
    }
    const numMarks = Number(qfMarks);
    if (!Number.isFinite(numMarks) || numMarks <= 0) {
      showToast("Enter valid marks (1 or more)", false);
      return;
    }
    const parsedMarks = Math.max(1, Math.min(200, Math.round(numMarks)));
    const cleanedOptions =
      qfType === "MCQ"
        ? qfOptions.map((o) => o.trim()).filter(Boolean)
        : qfType === "TRUE_FALSE"
          ? ["True", "False"]
          : [];

    if (editingQId) {
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === editingQId
            ? {
                ...q,
                prompt: cleanPrompt,
                questionType: qfType,
                marksText: String(parsedMarks),
                options:
                  cleanedOptions.length > 0
                    ? [...cleanedOptions, "", "", "", ""].slice(0, 4)
                    : ["", "", "", ""],
                correctAnswer: qfCorrect.trim(),
              }
            : q,
        ),
      );
      showToast("Question updated");
    } else {
      setQuestions((prev) => [
        ...prev,
        {
          id: makeQuestionId(),
          prompt: cleanPrompt,
          questionType: qfType,
          marksText: String(parsedMarks),
          options:
            cleanedOptions.length > 0
              ? [...cleanedOptions, "", "", "", ""].slice(0, 4)
              : ["", "", "", ""],
          correctAnswer: qfCorrect.trim(),
          selected: true,
        },
      ]);
      if (qfSaveToBank && selectedClassOption && subjectName.trim()) {
        try {
          await sendTeacherAction(
            {
              action: "SAVE_QUESTION_BANK_ITEM",
              prompt: cleanPrompt,
              questionType: qfType,
              difficulty: "Medium",
              className: selectedClassOption.className,
              sectionName: selectedClassOption.sectionName,
              subjectName: subjectName.trim(),
              marks: parsedMarks,
              options: cleanedOptions.length > 0 ? cleanedOptions : undefined,
              answerKey: qfCorrect.trim() || null,
            },
            true,
          );
          void queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
          showToast("Added to exam & saved to Question Bank");
        } catch {
          showToast("Added to exam");
        }
      } else {
        showToast("New question added");
      }
    }
    setQFormOpen(false);
    setEditingQId(null);
  };

  const handleToggleSelectAll = () => {
    if (questions.length === 0) return;
    const allSel = questions.every((q) => q.selected);
    setQuestions((prev) => prev.map((q) => ({ ...q, selected: !allSel })));
  };

  const handleMoveQuestionUp = (idx: number) => {
    if (questions.length < 2) return;
    const swapIdx = idx > 0 ? idx - 1 : questions.length - 1;
    setQuestions((prev) => {
      const copy = [...prev];
      const item = copy[idx]!;
      copy[idx] = copy[swapIdx]!;
      copy[swapIdx] = item;
      return copy;
    });
    showToast("Question order updated");
  };

  const handleBulkAction = (kind: "type" | "marks" | "delete") => {
    setBulkMenuOpen(false);
    const selected = questions.filter((q) => q.selected);
    if (selected.length === 0) {
      showToast("Select at least one question first", false);
      return;
    }
    if (kind === "delete") {
      setPendingDeleteIds(selected.map((q) => q.id));
      return;
    }
    if (kind === "type") {
      setQuestions((prev) =>
        prev.map((q) =>
          q.selected
            ? { ...q, questionType: q.questionType === "MCQ" ? "SHORT" : "MCQ" }
            : q,
        ),
      );
      showToast("Updated type for selected questions");
      return;
    }
    setQuestions((prev) =>
      prev.map((q) =>
        q.selected ? { ...q, marksText: String((Number(q.marksText) || 0) + 1) } : q,
      ),
    );
    showToast("Added +1 mark to selected questions");
  };

  const handleConfirmDelete = () => {
    if (pendingDeleteIds.length === 0) return;
    const setIds = new Set(pendingDeleteIds);
    setQuestions((prev) => prev.filter((q) => !setIds.has(q.id)));
    setPendingDeleteIds([]);
    showToast("Question(s) removed");
  };

  const handleAddSelectedFromBank = () => {
    const pickedIds = Object.entries(bankCheckedIds)
      .filter(([, checked]) => checked)
      .map(([id]) => id);
    if (pickedIds.length === 0) {
      showToast("Select at least one question", false);
      return;
    }
    const existingPrompts = new Set(questions.map((q) => q.prompt.trim().toLowerCase()));
    const toAdd: QuestionDraft[] = [];
    for (const id of pickedIds) {
      const b = questionBankPool.find((x) => x.id === id);
      if (!b || existingPrompts.has(b.prompt.trim().toLowerCase())) continue;
      existingPrompts.add(b.prompt.trim().toLowerCase());
      toAdd.push({
        id: makeQuestionId(),
        prompt: b.prompt,
        questionType: b.questionType,
        marksText: String(Math.max(1, Math.round(b.marks || 5))),
        options: b.options?.length ? [...b.options, "", "", "", ""].slice(0, 4) : ["", "", "", ""],
        correctAnswer: b.correctAnswer ?? "",
        selected: true,
      });
    }
    if (toAdd.length > 0) {
      setQuestions((prev) => [...prev, ...toAdd]);
      showToast(`Added ${toAdd.length} question(s) from Question Bank`);
    } else {
      showToast("Selected questions are already in this exam");
    }
    setBankCheckedIds({});
    setBankModalOpen(false);
  };

  const handleBatchImportText = () => {
    const parsed = parseImportedQuestionsText(importText);
    if (parsed.length === 0) {
      showToast("Paste numbered lines, JSON array, or pipe-separated lines", false);
      return;
    }
    setQuestions((prev) => [...prev, ...parsed]);
    setImportText("");
    setImportModalOpen(false);
    showToast(`Imported ${parsed.length} question(s)`);
  };

  // Persist exam to ScholoNix SaaS (+ auto-sync to Exam Schedule & Student Portal when addToExamSchedule=true)
  const handlePersistExam = async (targetStatus: "DRAFT" | "PUBLISHED") => {
    if (!validateStep1()) return;
    if (targetStatus === "PUBLISHED" && !allValidated) {
      showToast("Complete all 5 validation items before publishing.", false);
      return;
    }
    const sec = selectedClassOption!;
    const safeDuration = Math.max(5, Math.min(360, durationMinutes ?? 60));

    setSavingStatus(targetStatus === "DRAFT" ? "draft" : "publish");
    try {
      const formattedQuestions = questions
        .filter((q) => q.prompt.trim().length >= 2)
        .map((q) => ({
          id: q.id,
          prompt: q.prompt.trim(),
          questionType: q.questionType,
          marks: Math.max(1, Number(q.marksText) || 1),
          options:
            q.questionType === "MCQ"
              ? q.options.map((o) => o.trim()).filter(Boolean)
              : undefined,
          correctAnswer: q.correctAnswer.trim() || null,
        }));

      const res = await sendTeacherAction(
        {
          action: "SAVE_MOCK_EXAM",
          id: editingExamId,
          title: examName.trim(),
          examType,
          academicSession,
          className: sec.className,
          sectionName: sec.sectionName,
          subjectName: subjectName.trim(),
          scheduledDate: scheduledDate.trim(),
          startTime: startTime.trim(),
          endTime: endTime.trim(),
          venue: venue.trim() || "Exam Hall – A",
          durationMinutes: safeDuration,
          examMode,
          totalMarks,
          passingMarks,
          gradingSystem,
          shuffleQuestions,
          showResultsToStudents,
          addToExamSchedule,
          showInstructionsBeforeStart: true,
          allowAttachments: false,
          preventSwitching,
          instructionDisplayTime: "2 Minutes",
          examLanguage,
          additionalGuidelines: venue.trim() ? `Venue: ${venue.trim()}` : null,
          instructions: instructions.trim() || null,
          status: targetStatus,
          questions: formattedQuestions,
        },
        true,
      );

      const savedMock = (res.response?.mockExam ?? null) as TeacherMockExamItem | null;
      if (savedMock?.id) setEditingExamId(savedMock.id);

      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });

      if (targetStatus === "DRAFT") {
        showToast(
          res.queued
            ? "Draft queued offline — will sync automatically"
            : "Exam saved as draft",
        );
      } else {
        await deleteSecureValue(DRAFT_STORAGE_KEY).catch(() => undefined);
        if (savedMock) {
          setPublishedResult(savedMock);
        } else {
          showToast("Exam published to students");
          router.replace("/(driver)/teacher-exams" as Href);
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSavingStatus("idle");
    }
  };

  const filteredBankItems = useMemo(() => {
    const qLower = bankSearch.trim().toLowerCase();
    return questionBankPool.filter((b) => {
      if (bankFilterType !== "all") {
        const bucket = getBucketForType(b.questionType);
        if (bucket !== bankFilterType) return false;
      }
      if (bankFilterDiff === "Favorites" && !b.favorite) return false;
      if (
        bankFilterDiff !== "all" &&
        bankFilterDiff !== "Favorites" &&
        b.difficulty.toLowerCase() !== bankFilterDiff.toLowerCase()
      ) {
        return false;
      }
      if (
        qLower &&
        !b.prompt.toLowerCase().includes(qLower) &&
        !b.sourceLabel.toLowerCase().includes(qLower)
      ) {
        return false;
      }
      return true;
    });
  }, [bankFilterDiff, bankFilterType, bankSearch, questionBankPool]);

  if (staffMode !== "TEACHER") return null;

  const stepsMeta: Array<{ num: WizardStep; activeLabel: string; shortLabel: string }> = [
    { num: 1, activeLabel: "Exam Details", shortLabel: "Details" },
    { num: 2, activeLabel: "Question Setup", shortLabel: "Questions" },
    { num: 3, activeLabel: "Review & Publish", shortLabel: "Publish" },
  ];

  const badgeStyleForType = (qType: TeacherQuestionType) => {
    const b = getBucketForType(qType);
    if (b === "MCQ") return { bg: tokens.lavenderBg, text: tokens.primary, label: "MCQ" };
    if (b === "SHORT") return { bg: tokens.blueTintBg, text: tokens.blueTintText, label: "Short" };
    if (b === "LONG")
      return { bg: tokens.warningTintBg, text: tokens.warningTintText, label: "Long" };
    return {
      bg: tokens.successTintBg,
      text: tokens.successTintText,
      label: qType === "TRUE_FALSE" ? "T/F" : qType === "FILL_BLANK" ? "Fill" : "Other",
    };
  };

  const hero = (
    <TeacherPageHeroHeader
      title={editingExamId ? "Conduct Exam · Edit" : "Conduct Exam"}
      subtitle="Create and manage an exam for your class."
      icon={<ClipboardList size={22} color="#FFFFFF" />}
      onBack={() => {
        if (step > 1) {
          goToStep((step - 1) as WizardStep);
        } else if (router.canGoBack()) {
          router.back();
        } else {
          router.push("/(driver)/teacher-exams" as Href);
        }
      }}
    />
  );

  return (
    <ScreenScaffold
      hero={hero}
      overlapOffset={-16}
      refreshing={portalQuery.isRefetching}
      onRefresh={() => void portalQuery.refetch()}
      contentBottomPadding={40}
    >
      <OfflineBanner />

      <View
        style={{
          width: "100%",
          maxWidth: contentMaxWidth,
          alignSelf: "center",
          gap: SPACING.md,
          paddingBottom: SPACING.xl,
        }}
      >
        {portalQuery.isError ? (
          <ErrorBanner
            message={
              portalQuery.error instanceof Error ? portalQuery.error.message : t("common.retry")
            }
            onRetry={() => void portalQuery.refetch()}
          />
        ) : null}

        {/* 3-Step Conduct Exam Progress Bar */}
        <StaggeredSection index={0}>
          <View
            style={[
              styles.stepperCard,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            {stepsMeta.map((item, idx) => {
              const active = step === item.num;
              const completed = item.num < step;
              return (
                <React.Fragment key={item.num}>
                  <Pressable
                    onPress={() => goToStep(item.num)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    style={[webNoOutline, { flexShrink: active ? 0 : 1 }]}
                  >
                    {active ? (
                      <LinearGradient
                        colors={ACTIVE_GRADIENT}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.stepPillActive}
                      >
                        <View style={styles.stepCircleActive}>
                          <Text style={[styles.stepNumText, { color: tokens.primary }]}>
                            {item.num}
                          </Text>
                        </View>
                        <Text style={styles.stepLabelActive} numberOfLines={1}>
                          {item.activeLabel}
                        </Text>
                      </LinearGradient>
                    ) : completed ? (
                      <View style={styles.stepPillInactive}>
                        <View
                          style={[
                            styles.stepCircleCompleted,
                            { backgroundColor: tokens.successTintBg },
                          ]}
                        >
                          <Check size={11} color={tokens.success} />
                        </View>
                        <Text
                          style={[styles.stepLabelCompleted, { color: tokens.textPrimary }]}
                          numberOfLines={1}
                        >
                          {item.shortLabel}
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.stepPillInactive}>
                        <View
                          style={[
                            styles.stepCircleInactive,
                            { borderColor: subtleBorder, backgroundColor: inputBg },
                          ]}
                        >
                          <Text style={[styles.stepNumText, { color: tokens.textMuted }]}>
                            {item.num}
                          </Text>
                        </View>
                        <Text
                          style={[styles.stepLabelInactive, { color: tokens.textMuted }]}
                          numberOfLines={1}
                        >
                          {item.shortLabel}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                  {idx < stepsMeta.length - 1 ? (
                    <View
                      style={[
                        styles.stepConnector,
                        { backgroundColor: item.num < step ? tokens.success : subtleBorder },
                      ]}
                    />
                  ) : null}
                </React.Fragment>
              );
            })}
          </View>
        </StaggeredSection>

        <Animated.View style={[{ gap: SPACING.md }, stepMotionStyle]}>
          {/* =========================================================
               STEP 1: EXAM DETAILS
             ========================================================= */}
          {step === 1 ? (
            <>
              {/* Step 1 Banner */}
              <LinearGradient
                colors={
                  isDark
                    ? ["rgba(112,40,228,0.18)", "rgba(73,32,184,0.12)"]
                    : ["#FFFFFF", "#F3EDFF"]
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.stepBannerCard, { borderColor: subtleBorder }]}
              >
                <View style={styles.stepBannerLeft}>
                  <LinearGradient colors={ACTIVE_GRADIENT} style={styles.stepBannerIcon}>
                    <FileText size={20} color="#FFFFFF" />
                  </LinearGradient>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Exam Details
                    </Text>
                    <Text style={[styles.bannerSub, { color: tokens.textMuted }]}>
                      Set the exam title, class, schedule, and marks before adding questions.
                    </Text>
                  </View>
                </View>
                <StepBannerIllustration variant="details" isDark={isDark} accent={tokens.primary} />
              </LinearGradient>

              {step1ErrorBanner ? (
                <View
                  style={[
                    styles.alertBox,
                    {
                      backgroundColor: tokens.pinkTintBg,
                      borderColor: tokens.pink,
                    },
                  ]}
                >
                  <AlertCircle size={18} color={tokens.pinkTintText} />
                  <Text style={{ flex: 1, fontSize: 12.5, fontWeight: "600", color: tokens.pinkTintText }}>
                    {step1ErrorBanner}
                  </Text>
                </View>
              ) : null}

              {/* Basic Information Card */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View style={[styles.cardHeader, { borderBottomColor: subtleBorder }]}>
                  <Bookmark size={18} color={tokens.primary} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Basic Information
                  </Text>
                </View>

                <View>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Exam Title <Text style={{ color: tokens.pink }}>*</Text>
                  </Text>
                  <TextInput
                    value={examName}
                    onChangeText={(txt) => {
                      setExamName(txt);
                      if (step1ErrorBanner) setStep1ErrorBanner(null);
                    }}
                    placeholder="e.g., Unit Test – Chapter 2 (Algebra)"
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
                  <View style={styles.colHalf}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      Academic Session
                    </Text>
                    <Pressable
                      onPress={() => setPickerModal("session")}
                      style={[
                        styles.selectBtn,
                        webNoOutline,
                        { backgroundColor: inputBg, borderColor: subtleBorder },
                      ]}
                    >
                      <Text
                        style={[styles.selectBtnText, { color: tokens.textPrimary, fontVariant: ["tabular-nums"] }]}
                        numberOfLines={1}
                      >
                        {academicSession}
                      </Text>
                      <ChevronDown size={15} color={tokens.textMuted} />
                    </Pressable>
                  </View>

                  <View style={styles.colHalf}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Exam Type</Text>
                    <Pressable
                      onPress={() => setPickerModal("examType")}
                      style={[
                        styles.selectBtn,
                        webNoOutline,
                        { backgroundColor: inputBg, borderColor: subtleBorder },
                      ]}
                    >
                      <Text
                        style={[styles.selectBtnText, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {examType}
                      </Text>
                      <ChevronDown size={15} color={tokens.textMuted} />
                    </Pressable>
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  <View style={styles.colHalf}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      Class &amp; Section
                    </Text>
                    <Pressable
                      onPress={() => setPickerModal("class")}
                      style={[
                        styles.selectBtn,
                        webNoOutline,
                        { backgroundColor: inputBg, borderColor: subtleBorder },
                      ]}
                    >
                      <GraduationCap size={14} color={tokens.primary} />
                      <Text
                        style={[styles.selectBtnText, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {selectedClassOption ? selectedClassOption.label : "No class"}
                      </Text>
                      <ChevronDown size={15} color={tokens.textMuted} />
                    </Pressable>
                  </View>

                  <View style={styles.colHalf}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Subject</Text>
                    <Pressable
                      onPress={() => setPickerModal("subject")}
                      style={[
                        styles.selectBtn,
                        webNoOutline,
                        { backgroundColor: inputBg, borderColor: subtleBorder },
                      ]}
                    >
                      <BookOpen size={14} color={tokens.primary} />
                      <Text
                        style={[styles.selectBtnText, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {subjectName || "Select"}
                      </Text>
                      <ChevronDown size={15} color={tokens.textMuted} />
                    </Pressable>
                  </View>
                </View>
              </View>

              {/* Schedule & Venue Card */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View
                  style={[
                    styles.cardHeaderBetween,
                    { borderBottomColor: subtleBorder },
                  ]}
                >
                  <View style={styles.rowCenter}>
                    <Clock size={18} color={tokens.primary} />
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Schedule &amp; Venue
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.pillBadge,
                      {
                        backgroundColor: isTimeValid ? tokens.lavenderBg : tokens.pinkTintBg,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: "700",
                        fontVariant: ["tabular-nums"],
                        color: isTimeValid ? tokens.primary : tokens.pinkTintText,
                      }}
                    >
                      {isTimeValid ? `${durationMinutes} Minutes` : "Invalid Time"}
                    </Text>
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  <View style={styles.colHalf}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      Exam Date <Text style={{ color: tokens.pink }}>*</Text>
                    </Text>
                    <TextInput
                      value={scheduledDate}
                      onChangeText={setScheduledDate}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={tokens.textMuted}
                      style={[
                        styles.textInput,
                        webNoOutline,
                        {
                          backgroundColor: inputBg,
                          borderColor: !isDateValid ? tokens.pink : subtleBorder,
                          color: tokens.textPrimary,
                          fontVariant: ["tabular-nums"],
                        },
                      ]}
                    />
                    <View style={styles.quickDateRow}>
                      {[
                        { label: "Today", val: getTodayIso() },
                        { label: "+3d", val: addDaysIso(3) },
                        { label: "+7d", val: addDaysIso(7) },
                      ].map((chip) => {
                        const active = scheduledDate === chip.val;
                        return (
                          <Pressable
                            key={chip.label}
                            onPress={() => setScheduledDate(chip.val)}
                            style={[
                              styles.miniDateChip,
                              webNoOutline,
                              {
                                backgroundColor: active ? tokens.lavenderBg : inputBg,
                                borderColor: active ? tokens.primary : subtleBorder,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                fontSize: 10.5,
                                fontWeight: "600",
                                color: active ? tokens.primary : tokens.textMuted,
                              }}
                            >
                              {chip.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={styles.colHalf}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      Venue / Room
                    </Text>
                    <TextInput
                      value={venue}
                      onChangeText={setVenue}
                      placeholder="e.g., Exam Hall – A"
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
                </View>

                <View style={styles.twoColRow}>
                  <View style={styles.colHalf}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      Start Time <Text style={{ color: tokens.pink }}>*</Text>
                    </Text>
                    <View style={styles.timeInputWrap}>
                      <TextInput
                        value={startTime}
                        onChangeText={setStartTime}
                        placeholder="10:00"
                        placeholderTextColor={tokens.textMuted}
                        style={[
                          styles.textInput,
                          webNoOutline,
                          {
                            flex: 1,
                            backgroundColor: inputBg,
                            borderColor: subtleBorder,
                            color: tokens.textPrimary,
                            fontVariant: ["tabular-nums"],
                          },
                        ]}
                      />
                      <Pressable
                        onPress={() => setPickerModal("startTime")}
                        accessibilityLabel="Pick start time"
                        style={[
                          styles.clockChipBtn,
                          webNoOutline,
                          { backgroundColor: tokens.lavenderBg },
                        ]}
                      >
                        <ChevronDown size={14} color={tokens.primary} />
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.colHalf}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      End Time <Text style={{ color: tokens.pink }}>*</Text>
                    </Text>
                    <View style={styles.timeInputWrap}>
                      <TextInput
                        value={endTime}
                        onChangeText={setEndTime}
                        placeholder="11:00"
                        placeholderTextColor={tokens.textMuted}
                        style={[
                          styles.textInput,
                          webNoOutline,
                          {
                            flex: 1,
                            backgroundColor: inputBg,
                            borderColor: !isTimeValid ? tokens.pink : subtleBorder,
                            color: tokens.textPrimary,
                            fontVariant: ["tabular-nums"],
                          },
                        ]}
                      />
                      <Pressable
                        onPress={() => setPickerModal("endTime")}
                        accessibilityLabel="Pick end time"
                        style={[
                          styles.clockChipBtn,
                          webNoOutline,
                          { backgroundColor: tokens.lavenderBg },
                        ]}
                      >
                        <ChevronDown size={14} color={tokens.primary} />
                      </Pressable>
                    </View>
                  </View>
                </View>
              </View>

              {/* Marks & Instructions Card */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View style={[styles.cardHeader, { borderBottomColor: subtleBorder }]}>
                  <Award size={18} color={tokens.primary} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Marks &amp; Instructions
                  </Text>
                </View>

                <View style={styles.twoColRow}>
                  <View style={styles.colHalf}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      Total Marks <Text style={{ color: tokens.pink }}>*</Text>
                    </Text>
                    <TextInput
                      value={totalMarksText}
                      onChangeText={setTotalMarksText}
                      keyboardType="numeric"
                      placeholder="50"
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

                  <View style={styles.colHalf}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      Passing Marks <Text style={{ color: tokens.pink }}>*</Text>
                    </Text>
                    <TextInput
                      value={passingMarksText}
                      onChangeText={setPassingMarksText}
                      keyboardType="numeric"
                      placeholder="18"
                      placeholderTextColor={tokens.textMuted}
                      style={[
                        styles.textInput,
                        webNoOutline,
                        {
                          backgroundColor: inputBg,
                          borderColor:
                            Number.isFinite(passingMarks) &&
                            Number.isFinite(totalMarks) &&
                            passingMarks > totalMarks
                              ? tokens.pink
                              : subtleBorder,
                          color: tokens.textPrimary,
                          fontVariant: ["tabular-nums"],
                        },
                      ]}
                    />
                  </View>
                </View>

                <View>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Student Instructions
                  </Text>
                  <TextInput
                    value={instructions}
                    onChangeText={setInstructions}
                    multiline
                    numberOfLines={3}
                    placeholder="Enter instructions shown to students..."
                    placeholderTextColor={tokens.textMuted}
                    style={[
                      styles.textAreaInput,
                      webNoOutline,
                      {
                        backgroundColor: inputBg,
                        borderColor: subtleBorder,
                        color: tokens.textPrimary,
                      },
                    ]}
                  />
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 6, marginTop: 8 }}
                  >
                    {INSTRUCTION_PRESETS.map((preset) => (
                      <Pressable
                        key={preset}
                        onPress={() =>
                          setInstructions((prev) =>
                            prev.includes(preset)
                              ? prev
                              : prev.trim()
                                ? `${prev.trim()} ${preset}`
                                : preset,
                          )
                        }
                        style={[
                          styles.miniDateChip,
                          webNoOutline,
                          { backgroundColor: tokens.lavenderBg, borderColor: subtleBorder },
                        ]}
                      >
                        <Text style={{ fontSize: 10.5, fontWeight: "600", color: tokens.primary }}>
                          + {preset.slice(0, 26)}…
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              </View>

              {/* Collapsible Conduct & Schedule Sync Options */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <Pressable
                  onPress={() => setAdvancedOptionsOpen((v) => !v)}
                  style={[styles.cardHeaderBetween, webNoOutline, { borderBottomWidth: advancedOptionsOpen ? 1 : 0, borderBottomColor: subtleBorder, paddingBottom: advancedOptionsOpen ? 8 : 0 }]}
                >
                  <View style={styles.rowCenter}>
                    <Settings size={18} color={tokens.primary} />
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Conduct Mode &amp; Schedule Sync
                    </Text>
                  </View>
                  <View style={styles.rowCenter}>
                    <Text style={{ fontSize: 11.5, fontWeight: "600", color: tokens.primary }}>
                      {examMode}
                    </Text>
                    {advancedOptionsOpen ? (
                      <ChevronUp size={16} color={tokens.textMuted} />
                    ) : (
                      <ChevronDown size={16} color={tokens.textMuted} />
                    )}
                  </View>
                </Pressable>

                {advancedOptionsOpen ? (
                  <View style={{ gap: 12 }}>
                    <View style={styles.threeColRow}>
                      {(
                        [
                          {
                            key: "Offline" as TeacherExamMode,
                            label: "Offline",
                            icon: <PenTool size={15} color={tokens.primary} />,
                          },
                          {
                            key: "Online" as TeacherExamMode,
                            label: "Online",
                            icon: <Laptop size={15} color={tokens.primary} />,
                          },
                          {
                            key: "Hybrid" as TeacherExamMode,
                            label: "Hybrid",
                            icon: <Layers size={15} color={tokens.primary} />,
                          },
                        ] as const
                      ).map((m) => {
                        const active = examMode === m.key;
                        return (
                          <Pressable
                            key={m.key}
                            onPress={() => setExamMode(m.key)}
                            style={[
                              styles.modePillCard,
                              webNoOutline,
                              {
                                backgroundColor: active ? tokens.lavenderBg : inputBg,
                                borderColor: active ? tokens.primary : subtleBorder,
                                borderWidth: active ? 2 : 1,
                              },
                            ]}
                          >
                            {m.icon}
                            <Text
                              style={{
                                fontSize: 12,
                                fontWeight: "700",
                                color: active ? tokens.primary : tokens.textPrimary,
                              }}
                            >
                              {m.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <View style={styles.twoColRow}>
                      <View style={styles.colHalf}>
                        <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                          Grading System
                        </Text>
                        <Pressable
                          onPress={() => setPickerModal("grading")}
                          style={[
                            styles.selectBtn,
                            webNoOutline,
                            { backgroundColor: inputBg, borderColor: subtleBorder },
                          ]}
                        >
                          <Text style={[styles.selectBtnText, { color: tokens.textPrimary }]}>
                            {gradingSystem}
                          </Text>
                          <ChevronDown size={14} color={tokens.textMuted} />
                        </Pressable>
                      </View>
                      <View style={styles.colHalf}>
                        <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                          Language
                        </Text>
                        <Pressable
                          onPress={() => setPickerModal("language")}
                          style={[
                            styles.selectBtn,
                            webNoOutline,
                            { backgroundColor: inputBg, borderColor: subtleBorder },
                          ]}
                        >
                          <Text style={[styles.selectBtnText, { color: tokens.textPrimary }]}>
                            {examLanguage}
                          </Text>
                          <ChevronDown size={14} color={tokens.textMuted} />
                        </Pressable>
                      </View>
                    </View>

                    <View style={[styles.settingRow, { borderBottomColor: subtleBorder, borderBottomWidth: 1 }]}>
                      <View style={styles.settingLeft}>
                        <CalendarCheck2 size={16} color={tokens.primary} />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.settingTitle, { color: tokens.textPrimary }]}>
                            Publish to Student Exam Schedule
                          </Text>
                          <Text style={[styles.settingSub, { color: tokens.textMuted }]}>
                            Shows date, room &amp; instructions in Student Portal
                          </Text>
                        </View>
                      </View>
                      <AnimatedToggleSwitch
                        value={addToExamSchedule}
                        onToggle={() => setAddToExamSchedule((v) => !v)}
                        accessibilityLabel="Toggle Publish to Student Exam Schedule"
                        trackOffColor={subtleBorder}
                      />
                    </View>

                    <View style={[styles.settingRow, { borderBottomColor: subtleBorder, borderBottomWidth: 1 }]}>
                      <View style={styles.settingLeft}>
                        <Shuffle size={16} color={tokens.primary} />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.settingTitle, { color: tokens.textPrimary }]}>
                            Shuffle Questions
                          </Text>
                          <Text style={[styles.settingSub, { color: tokens.textMuted }]}>
                            Randomize question order per student
                          </Text>
                        </View>
                      </View>
                      <AnimatedToggleSwitch
                        value={shuffleQuestions}
                        onToggle={() => setShuffleQuestions((v) => !v)}
                        accessibilityLabel="Toggle Shuffle Questions"
                        trackOffColor={subtleBorder}
                      />
                    </View>

                    <View style={[styles.settingRow, { borderBottomColor: subtleBorder, borderBottomWidth: 1 }]}>
                      <View style={styles.settingLeft}>
                        <Eye size={16} color={tokens.primary} />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.settingTitle, { color: tokens.textPrimary }]}>
                            Show Results to Students
                          </Text>
                          <Text style={[styles.settingSub, { color: tokens.textMuted }]}>
                            Display marks after evaluation
                          </Text>
                        </View>
                      </View>
                      <AnimatedToggleSwitch
                        value={showResultsToStudents}
                        onToggle={() => setShowResultsToStudents((v) => !v)}
                        accessibilityLabel="Toggle Show Results to Students"
                        trackOffColor={subtleBorder}
                      />
                    </View>

                    <View style={[styles.settingRow, { paddingBottom: 0 }]}>
                      <View style={styles.settingLeft}>
                        <Lock size={16} color={tokens.primary} />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.settingTitle, { color: tokens.textPrimary }]}>
                            Prevent Tab Switching
                          </Text>
                          <Text style={[styles.settingSub, { color: tokens.textMuted }]}>
                            Monitor focus changes in online mode
                          </Text>
                        </View>
                      </View>
                      <AnimatedToggleSwitch
                        value={preventSwitching}
                        onToggle={() => setPreventSwitching((v) => !v)}
                        accessibilityLabel="Toggle Prevent Tab Switching"
                        trackOffColor={subtleBorder}
                      />
                    </View>
                  </View>
                ) : null}
              </View>
            </>
          ) : null}

          {/* =========================================================
               STEP 2: QUESTION SETUP
             ========================================================= */}
          {step === 2 ? (
            <>
              {/* Step 2 Banner */}
              <LinearGradient
                colors={
                  isDark
                    ? ["rgba(112,40,228,0.18)", "rgba(73,32,184,0.12)"]
                    : ["#FFFFFF", "#F3EDFF"]
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.stepBannerCard, { borderColor: subtleBorder }]}
              >
                <View style={styles.stepBannerLeft}>
                  <LinearGradient colors={ACTIVE_GRADIENT} style={styles.stepBannerIcon}>
                    <Layers size={20} color="#FFFFFF" />
                  </LinearGradient>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Question Setup
                    </Text>
                    <Text style={[styles.bannerSub, { color: tokens.textMuted }]}>
                      Add, reorder, or auto-generate questions for this exam.
                    </Text>
                  </View>
                </View>
                <StepBannerIllustration
                  variant="questions"
                  isDark={isDark}
                  accent={tokens.primary}
                />
              </LinearGradient>

              {/* Selected Examination Summary Card */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder, gap: 10 },
                ]}
              >
                <View style={styles.selectedExamTopRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primary }}>
                      Selected Examination
                    </Text>
                    <Text
                      style={[styles.cardTitle, { color: tokens.textPrimary, marginTop: 2 }]}
                      numberOfLines={1}
                    >
                      {examName.trim() || "Untitled Exam"}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setViewDetailsOpen(true)}
                    style={[
                      styles.pillBadge,
                      webNoOutline,
                      { backgroundColor: tokens.lavenderBg },
                    ]}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                      View Details
                    </Text>
                  </Pressable>
                </View>

                <View
                  style={[
                    styles.metaBox2x2,
                    { backgroundColor: inputBg, borderColor: subtleBorder },
                  ]}
                >
                  <View style={styles.metaCell}>
                    <GraduationCap size={14} color={tokens.primary} />
                    <Text
                      style={[styles.metaCellText, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {selectedClassOption?.label ?? "Class"}
                    </Text>
                  </View>
                  <View style={styles.metaCell}>
                    <BookOpen size={14} color={tokens.primary} />
                    <Text
                      style={[styles.metaCellText, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {subjectName || "Subject"}
                    </Text>
                  </View>
                  <View style={styles.metaCell}>
                    <Layers size={14} color={tokens.textMuted} />
                    <Text
                      style={[styles.metaCellText, { color: tokens.textMuted }]}
                      numberOfLines={1}
                    >
                      {examType}
                    </Text>
                  </View>
                  <View style={styles.metaCell}>
                    <Award size={14} color={tokens.primary} />
                    <Text
                      style={[
                        styles.metaCellText,
                        { color: tokens.primary, fontWeight: "700", fontVariant: ["tabular-nums"] },
                      ]}
                      numberOfLines={1}
                    >
                      Max: {Number.isFinite(totalMarks) ? totalMarks : 50} Marks
                    </Text>
                  </View>
                </View>
              </View>

              {/* Add Questions (3 Interactive Cards matching Stitch UI) */}
              <View style={{ gap: 8 }}>
                <View style={styles.cardHeaderBetween}>
                  <Text
                    style={{ fontSize: 13.5, fontWeight: "700", color: tokens.textPrimary, paddingLeft: 2 }}
                  >
                    Add Questions
                  </Text>
                  <Pressable
                    onPress={() => setImportModalOpen(true)}
                    style={[
                      styles.pillBadge,
                      webNoOutline,
                      { backgroundColor: tokens.lavenderBg, flexDirection: "row", alignItems: "center", gap: 4 },
                    ]}
                  >
                    <FileUp size={12} color={tokens.primary} />
                    <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primary }}>
                      Bulk Paste
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.threeColRow}>
                  <View style={{ flex: 1 }}>
                    <AnimatedScaleTile
                      onPress={() => {
                        setBankSearch("");
                        setBankFilterType("all");
                        setBankFilterDiff("all");
                        setBankCheckedIds({});
                        setBankModalOpen(true);
                      }}
                      accessibilityLabel="Question Bank"
                      style={[
                        styles.addActionCard,
                        {
                          backgroundColor: tokens.lavenderBg,
                          borderColor: tokens.primary,
                          borderWidth: 2,
                        },
                      ]}
                    >
                      <View style={[styles.addActionIconBox, { backgroundColor: tokens.primary }]}>
                        <Layers size={18} color="#FFFFFF" />
                      </View>
                      <Text
                        style={[
                          styles.addActionLabel,
                          { color: isDark ? tokens.textPrimary : "#4920B8", fontSize: isCompact ? 11 : 12 },
                        ]}
                        numberOfLines={1}
                      >
                        Question Bank
                      </Text>
                    </AnimatedScaleTile>
                  </View>

                  <View style={{ flex: 1 }}>
                    <AnimatedScaleTile
                      onPress={openCreateQuestionModal}
                      accessibilityLabel="Create New Question"
                      style={[
                        styles.addActionCard,
                        {
                          backgroundColor: surfaceCardBg,
                          borderColor: subtleBorder,
                          borderWidth: 1,
                        },
                      ]}
                    >
                      <View
                        style={[styles.addActionIconBox, { backgroundColor: tokens.blueTintBg }]}
                      >
                        <PlusCircle size={18} color={tokens.electricBlue} />
                      </View>
                      <Text
                        style={[
                          styles.addActionLabel,
                          { color: tokens.textPrimary, fontSize: isCompact ? 11 : 12 },
                        ]}
                        numberOfLines={1}
                      >
                        Create New
                      </Text>
                    </AnimatedScaleTile>
                  </View>

                  <View style={{ flex: 1 }}>
                    <AnimatedScaleTile
                      onPress={() => {
                        setAgTopic(subjectName ? `${subjectName} Core Concepts` : "Linear Equations");
                        setAgPreview(null);
                        setAutoGenOpen(true);
                      }}
                      accessibilityLabel="Auto Generate Questions"
                      style={[
                        styles.addActionCard,
                        {
                          backgroundColor: surfaceCardBg,
                          borderColor: subtleBorder,
                          borderWidth: 1,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.addActionIconBox,
                          { backgroundColor: tokens.successTintBg },
                        ]}
                      >
                        <Sparkles size={18} color={tokens.success} />
                      </View>
                      <Text
                        style={[
                          styles.addActionLabel,
                          { color: tokens.textPrimary, fontSize: isCompact ? 11 : 12 },
                        ]}
                        numberOfLines={1}
                      >
                        Auto Generate
                      </Text>
                    </AnimatedScaleTile>
                  </View>
                </View>
              </View>

              {/* Question Summary Card */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View style={[styles.cardHeaderBetween, { borderBottomColor: subtleBorder }]}>
                  <View style={styles.rowCenter}>
                    <ClipboardCheck size={18} color={tokens.primary} />
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Question Summary
                    </Text>
                  </View>
                  <View style={[styles.pillBadge, { backgroundColor: tokens.lavenderBg }]}>
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: "700",
                        color: tokens.primary,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {questions.length} Qs • {allocatedMarks} Marks
                    </Text>
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  <View
                    style={[
                      styles.summaryTile,
                      { backgroundColor: tokens.pinkTintBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.pinkTintText }}>
                      MCQ
                    </Text>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "600",
                        color: tokens.textPrimary,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {questionBuckets.MCQ.count} Qs • {questionBuckets.MCQ.marks}m
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.summaryTile,
                      { backgroundColor: tokens.blueTintBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.blueTintText }}>
                      Short
                    </Text>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "600",
                        color: tokens.textPrimary,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {questionBuckets.SHORT.count} Qs • {questionBuckets.SHORT.marks}m
                    </Text>
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  <View
                    style={[
                      styles.summaryTile,
                      { backgroundColor: tokens.warningTintBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Text
                      style={{ fontSize: 12.5, fontWeight: "700", color: tokens.warningTintText }}
                    >
                      Long
                    </Text>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "600",
                        color: tokens.textPrimary,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {questionBuckets.LONG.count} Qs • {questionBuckets.LONG.marks}m
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.summaryTile,
                      { backgroundColor: tokens.successTintBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Text
                      style={{ fontSize: 12.5, fontWeight: "700", color: tokens.successTintText }}
                    >
                      Other
                    </Text>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "600",
                        color: tokens.textPrimary,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {questionBuckets.OTHER.count} Qs • {questionBuckets.OTHER.marks}m
                    </Text>
                  </View>
                </View>

                {isOverMarks ? (
                  <View style={[styles.alertBox, { backgroundColor: tokens.pinkTintBg, borderColor: tokens.pink }]}>
                    <AlertCircle size={17} color={tokens.pinkTintText} />
                    <Text style={{ flex: 1, fontSize: 12, fontWeight: "600", color: tokens.pinkTintText }}>
                      Total ({allocatedMarks} Marks) exceeds the {totalMarks}-mark exam limit.
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* Question List Card */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View style={[styles.cardHeaderBetween, { borderBottomColor: subtleBorder }]}>
                  <View style={styles.rowCenter}>
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Question List
                    </Text>
                    <View style={[styles.countPill, { backgroundColor: tokens.lavenderBg }]}>
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: "700",
                          color: tokens.primary,
                          fontVariant: ["tabular-nums"],
                        }}
                      >
                        {questions.length}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.rowCenter}>
                    <Pressable
                      onPress={handleToggleSelectAll}
                      style={[
                        styles.miniToolBtn,
                        webNoOutline,
                        { backgroundColor: inputBg, borderColor: subtleBorder },
                      ]}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: "600", color: tokens.textPrimary }}>
                        {questions.length > 0 && questions.every((q) => q.selected)
                          ? "Deselect"
                          : "Select"}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => setBulkMenuOpen((v) => !v)}
                      style={[
                        styles.miniToolBtn,
                        webNoOutline,
                        {
                          backgroundColor: tokens.lavenderBg,
                          borderColor: tokens.lavenderBg,
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 3,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                        Bulk
                      </Text>
                      <ChevronDown size={13} color={tokens.primary} />
                    </Pressable>
                  </View>
                </View>

                {bulkMenuOpen ? (
                  <View
                    style={[
                      styles.bulkBar,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Pressable
                      onPress={() => handleBulkAction("type")}
                      style={[styles.bulkChip, webNoOutline, { backgroundColor: surfaceCardBg, borderColor: subtleBorder }]}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: "600", color: tokens.textPrimary }}>
                        Toggle MCQ/Short
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleBulkAction("marks")}
                      style={[styles.bulkChip, webNoOutline, { backgroundColor: surfaceCardBg, borderColor: subtleBorder }]}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: "600", color: tokens.textPrimary }}>
                        +1 Mark
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleBulkAction("delete")}
                      style={[styles.bulkChip, webNoOutline, { backgroundColor: tokens.pinkTintBg, borderColor: tokens.pink }]}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.pinkTintText }}>
                        Remove Selected
                      </Text>
                    </Pressable>
                  </View>
                ) : null}

                {questions.length === 0 ? (
                  <View style={styles.emptyQuestionsWrap}>
                    <HelpCircle size={32} color={tokens.primary} />
                    <Text style={[styles.settingTitle, { color: tokens.textPrimary, marginTop: 6 }]}>
                      No questions added yet
                    </Text>
                    <Text
                      style={[styles.settingSub, { color: tokens.textMuted, textAlign: "center" }]}
                    >
                      Use Question Bank, Create New, or Auto Generate above.
                    </Text>
                  </View>
                ) : (
                  <View style={{ gap: 10 }}>
                    {questions.map((q, idx) => {
                      const badge = badgeStyleForType(q.questionType);
                      return (
                        <View
                          key={q.id}
                          style={[
                            styles.questionItemCard,
                            { backgroundColor: inputBg, borderColor: subtleBorder },
                          ]}
                        >
                          <Pressable
                            onPress={() =>
                              setQuestions((prev) =>
                                prev.map((it) =>
                                  it.id === q.id ? { ...it, selected: !it.selected } : it,
                                ),
                              )
                            }
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: q.selected }}
                            accessibilityLabel={`Select question ${idx + 1}`}
                            style={[
                              styles.checkBoxBox,
                              webNoOutline,
                              {
                                backgroundColor: q.selected ? tokens.primary : surfaceCardBg,
                                borderColor: q.selected ? tokens.primary : subtleBorder,
                              },
                            ]}
                          >
                            {q.selected ? <Check size={12} color="#FFFFFF" /> : null}
                          </Pressable>

                          <Pressable
                            onPress={() => handleMoveQuestionUp(idx)}
                            accessibilityLabel={`Move question ${idx + 1} up`}
                            style={[styles.moveHandleBtn, webNoOutline]}
                          >
                            <ArrowUp size={15} color={tokens.textMuted} />
                          </Pressable>

                          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                            <View style={styles.qItemMetaRow}>
                              <View
                                style={[
                                  styles.qNumBadge,
                                  { backgroundColor: tokens.lavenderBg },
                                ]}
                              >
                                <Text
                                  style={{
                                    fontSize: 11,
                                    fontWeight: "700",
                                    color: tokens.primary,
                                    fontVariant: ["tabular-nums"],
                                  }}
                                >
                                  Q{idx + 1}
                                </Text>
                              </View>
                              <View style={[styles.qTypeBadge, { backgroundColor: badge.bg }]}>
                                <Text style={{ fontSize: 11, fontWeight: "700", color: badge.text }}>
                                  {badge.label}
                                </Text>
                              </View>
                              <Text
                                style={{
                                  fontSize: 11.5,
                                  fontWeight: "700",
                                  color: tokens.textMuted,
                                  marginLeft: "auto",
                                  fontVariant: ["tabular-nums"],
                                }}
                              >
                                {q.marksText} Marks
                              </Text>
                            </View>
                            <Text style={{ fontSize: 13, color: tokens.textPrimary, lineHeight: 18 }}>
                              {q.prompt}
                            </Text>
                            {q.questionType === "MCQ" && q.options.some((o) => o.trim()) ? (
                              <Text
                                style={{ fontSize: 11, color: tokens.textMuted }}
                                numberOfLines={1}
                              >
                                {q.options
                                  .filter((o) => o.trim())
                                  .map((o, oi) => `${String.fromCharCode(65 + oi)}) ${o}`)
                                  .join("  ·  ")}
                              </Text>
                            ) : null}
                          </View>

                          <View style={{ gap: 6 }}>
                            <Pressable
                              onPress={() => openEditQuestionModal(q)}
                              accessibilityLabel={`Edit question ${idx + 1}`}
                              style={[
                                styles.circleIconBtn,
                                webNoOutline,
                                { backgroundColor: tokens.lavenderBg },
                              ]}
                            >
                              <Edit3 size={14} color={tokens.primary} />
                            </Pressable>
                            <Pressable
                              onPress={() => setPendingDeleteIds([q.id])}
                              accessibilityLabel={`Delete question ${idx + 1}`}
                              style={[
                                styles.circleIconBtn,
                                webNoOutline,
                                { backgroundColor: tokens.pinkTintBg },
                              ]}
                            >
                              <Trash2 size={14} color={tokens.pink} />
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            </>
          ) : null}

          {/* =========================================================
               STEP 3: REVIEW & PUBLISH
             ========================================================= */}
          {step === 3 ? (
            <>
              {/* Ready to Conduct Banner */}
              <LinearGradient
                colors={
                  isDark
                    ? ["rgba(16,185,129,0.16)", "rgba(112,40,228,0.12)"]
                    : ["#FFFFFF", "#ECFAF4"]
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.stepBannerCard, { borderColor: subtleBorder }]}
              >
                <View style={styles.stepBannerLeft}>
                  <View
                    style={[styles.stepBannerIcon, { backgroundColor: tokens.successTintBg }]}
                  >
                    <CheckCircle2 size={21} color={tokens.success} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Ready to Conduct
                    </Text>
                    <Text style={[styles.bannerSub, { color: tokens.textMuted }]}>
                      Verify exam overview, question totals, and student instructions before publishing.
                    </Text>
                  </View>
                </View>
                <StepBannerIllustration variant="publish" isDark={isDark} accent={tokens.success} />
              </LinearGradient>

              {/* 1. Exam Overview Card */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View style={[styles.cardHeaderBetween, { borderBottomColor: subtleBorder }]}>
                  <View style={styles.rowCenter}>
                    <ClipboardList size={18} color={tokens.primary} />
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Exam Overview
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setQeTitle(examName);
                      setQeDate(scheduledDate);
                      setQePassMarks(passingMarksText);
                      setQuickEditOverviewOpen(true);
                    }}
                    style={[
                      styles.pillBadge,
                      webNoOutline,
                      {
                        backgroundColor: tokens.lavenderBg,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                      },
                    ]}
                  >
                    <Edit3 size={12} color={tokens.primary} />
                    <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                      Edit
                    </Text>
                  </Pressable>
                </View>

                <View
                  style={[
                    styles.overviewBlock,
                    { backgroundColor: inputBg, borderColor: subtleBorder },
                  ]}
                >
                  <Bookmark size={16} color={tokens.primary} style={{ marginTop: 2 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>
                      Exam Title
                    </Text>
                    <Text style={[styles.reviewMetaVal, { color: tokens.textPrimary }]}>
                      {examName.trim() || "Untitled Exam"}
                    </Text>
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  <View
                    style={[
                      styles.overviewBlock,
                      styles.colHalf,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <BookOpen size={15} color={tokens.primary} style={{ marginTop: 2 }} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>
                        Subject
                      </Text>
                      <Text
                        style={[styles.reviewMetaVal, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {subjectName || "—"}
                      </Text>
                    </View>
                  </View>
                  <View
                    style={[
                      styles.overviewBlock,
                      styles.colHalf,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <CalendarIcon size={15} color={tokens.primary} style={{ marginTop: 2 }} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>
                        Session
                      </Text>
                      <Text
                        style={[
                          styles.reviewMetaVal,
                          { color: tokens.textPrimary, fontVariant: ["tabular-nums"] },
                        ]}
                        numberOfLines={1}
                      >
                        {academicSession}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  <View
                    style={[
                      styles.overviewBlock,
                      styles.colHalf,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <GraduationCap size={15} color={tokens.primary} style={{ marginTop: 2 }} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>
                        Class &amp; Section
                      </Text>
                      <Text
                        style={[styles.reviewMetaVal, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {selectedClassOption?.label ?? "Class"}
                      </Text>
                    </View>
                  </View>
                  <View
                    style={[
                      styles.overviewBlock,
                      styles.colHalf,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Layers size={15} color={tokens.primary} style={{ marginTop: 2 }} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>
                        Exam Type
                      </Text>
                      <View
                        style={[
                          styles.qTypeBadge,
                          { backgroundColor: tokens.lavenderBg, alignSelf: "flex-start", marginTop: 2 },
                        ]}
                      >
                        <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primary }}>
                          {examType}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  <View
                    style={[
                      styles.overviewBlock,
                      styles.colHalf,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <CalendarCheck2 size={15} color={tokens.primary} style={{ marginTop: 2 }} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>
                        Exam Date
                      </Text>
                      <Text
                        style={[
                          styles.reviewMetaVal,
                          { color: tokens.textPrimary, fontVariant: ["tabular-nums"] },
                        ]}
                        numberOfLines={1}
                      >
                        {formatDisplayDate(scheduledDate)}
                      </Text>
                    </View>
                  </View>
                  <View
                    style={[
                      styles.overviewBlock,
                      styles.colHalf,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Clock size={15} color={tokens.primary} style={{ marginTop: 2 }} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>
                        Time &amp; Duration
                      </Text>
                      <Text
                        style={[
                          styles.reviewMetaVal,
                          { color: tokens.textPrimary, fontVariant: ["tabular-nums"] },
                        ]}
                        numberOfLines={1}
                      >
                        {formatTimeRange(startTime, endTime)}
                      </Text>
                      <Text style={{ fontSize: 11, color: tokens.textMuted }}>
                        {durationMinutes ?? 60} Minutes · {venue.trim() || "Exam Hall – A"}
                      </Text>
                    </View>
                  </View>
                </View>

                <View
                  style={[
                    styles.marksStripRow,
                    { backgroundColor: tokens.lavenderBg, borderColor: subtleBorder },
                  ]}
                >
                  <View>
                    <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>
                      Total Marks
                    </Text>
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: "700",
                        color: tokens.primary,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {Number.isFinite(totalMarks) ? totalMarks : 50} Marks
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>
                      Passing Marks
                    </Text>
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: "700",
                        color: tokens.textPrimary,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {Number.isFinite(passingMarks) ? passingMarks : 18} Marks
                    </Text>
                  </View>
                </View>
              </View>

              {/* 2. Question Summary Card */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View style={[styles.cardHeaderBetween, { borderBottomColor: subtleBorder }]}>
                  <View style={styles.rowCenter}>
                    <Layers size={18} color={tokens.primary} />
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Question Summary
                    </Text>
                  </View>
                  <View style={[styles.pillBadge, { backgroundColor: tokens.lavenderBg }]}>
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: "700",
                        color: tokens.primary,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {questions.length} Qs • {allocatedMarks} Marks
                    </Text>
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  <View
                    style={[
                      styles.summaryRichCard,
                      { backgroundColor: tokens.pinkTintBg, borderColor: subtleBorder },
                    ]}
                  >
                    <View style={[styles.summaryCircleIcon, { backgroundColor: surfaceCardBg }]}>
                      <CheckCircle2 size={16} color={tokens.pinkTintText} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.pinkTintText }}>
                        MCQ
                      </Text>
                      <Text
                        style={{
                          fontSize: 11.5,
                          color: tokens.textPrimary,
                          fontVariant: ["tabular-nums"],
                        }}
                      >
                        {questionBuckets.MCQ.count} Qs • {questionBuckets.MCQ.marks} Marks
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.summaryRichCard,
                      { backgroundColor: tokens.blueTintBg, borderColor: subtleBorder },
                    ]}
                  >
                    <View style={[styles.summaryCircleIcon, { backgroundColor: surfaceCardBg }]}>
                      <List size={16} color={tokens.blueTintText} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.blueTintText }}>
                        Short
                      </Text>
                      <Text
                        style={{
                          fontSize: 11.5,
                          color: tokens.textPrimary,
                          fontVariant: ["tabular-nums"],
                        }}
                      >
                        {questionBuckets.SHORT.count} Qs • {questionBuckets.SHORT.marks} Marks
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  <View
                    style={[
                      styles.summaryRichCard,
                      { backgroundColor: tokens.warningTintBg, borderColor: subtleBorder },
                    ]}
                  >
                    <View style={[styles.summaryCircleIcon, { backgroundColor: surfaceCardBg }]}>
                      <FileText size={16} color={tokens.warningTintText} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{ fontSize: 12.5, fontWeight: "700", color: tokens.warningTintText }}
                      >
                        Long
                      </Text>
                      <Text
                        style={{
                          fontSize: 11.5,
                          color: tokens.textPrimary,
                          fontVariant: ["tabular-nums"],
                        }}
                      >
                        {questionBuckets.LONG.count} Qs • {questionBuckets.LONG.marks} Marks
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.summaryRichCard,
                      { backgroundColor: tokens.successTintBg, borderColor: subtleBorder },
                    ]}
                  >
                    <View style={[styles.summaryCircleIcon, { backgroundColor: surfaceCardBg }]}>
                      <HelpCircle size={16} color={tokens.successTintText} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{ fontSize: 12.5, fontWeight: "700", color: tokens.successTintText }}
                      >
                        Other
                      </Text>
                      <Text
                        style={{
                          fontSize: 11.5,
                          color: tokens.textPrimary,
                          fontVariant: ["tabular-nums"],
                        }}
                      >
                        {questionBuckets.OTHER.count} Qs • {questionBuckets.OTHER.marks} Marks
                      </Text>
                    </View>
                  </View>
                </View>

                <Pressable
                  onPress={() => setViewQuestionsOpen(true)}
                  style={[
                    styles.viewQuestionsBtn,
                    webNoOutline,
                    { backgroundColor: inputBg, borderColor: subtleBorder },
                  ]}
                >
                  <Eye size={16} color={tokens.primary} />
                  <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.primary }}>
                    View Selected Questions
                  </Text>
                </Pressable>
              </View>

              {/* 3. Exam Instructions Card */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View style={[styles.cardHeaderBetween, { borderBottomColor: subtleBorder }]}>
                  <View style={styles.rowCenter}>
                    <FileText size={18} color={tokens.primary} />
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Exam Instructions
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setQeInstText(instructions);
                      setQuickEditInstOpen(true);
                    }}
                    style={[
                      styles.pillBadge,
                      webNoOutline,
                      {
                        backgroundColor: tokens.lavenderBg,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                      },
                    ]}
                  >
                    <Edit3 size={12} color={tokens.primary} />
                    <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                      Edit
                    </Text>
                  </Pressable>
                </View>

                <View
                  style={[
                    styles.overviewBlock,
                    { backgroundColor: inputBg, borderColor: subtleBorder },
                  ]}
                >
                  <Text style={{ fontSize: 12.5, color: tokens.textPrimary, lineHeight: 19 }}>
                    {instructions.trim() || "No special instructions added."}
                  </Text>
                </View>

                <View style={styles.qItemMetaRow}>
                  <View style={[styles.qTypeBadge, { backgroundColor: tokens.lavenderBg }]}>
                    <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primary }}>
                      {examMode} Mode
                    </Text>
                  </View>
                  <View style={[styles.qTypeBadge, { backgroundColor: tokens.blueTintBg }]}>
                    <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.blueTintText }}>
                      {examLanguage}
                    </Text>
                  </View>
                  {addToExamSchedule ? (
                    <View style={[styles.qTypeBadge, { backgroundColor: tokens.successTintBg }]}>
                      <Text
                        style={{ fontSize: 11, fontWeight: "700", color: tokens.successTintText }}
                      >
                        Syncs to Student Exam Schedule
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>

              {/* 4. Student & Class Info Card */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View style={[styles.cardHeaderBetween, { borderBottomColor: subtleBorder }]}>
                  <View style={styles.rowCenter}>
                    <Users size={18} color={tokens.primary} />
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Student &amp; Class Info
                    </Text>
                  </View>
                  <View style={[styles.pillBadge, { backgroundColor: tokens.blueTintBg }]}>
                    <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.blueTintText }}>
                      {selectedClassOption?.label ?? "Class"}
                    </Text>
                  </View>
                </View>

                <View style={styles.threeColRow}>
                  <View
                    style={[
                      styles.eligibilityBox,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Text
                      style={[
                        styles.eligibilityVal,
                        { color: tokens.textPrimary, fontVariant: ["tabular-nums"] },
                      ]}
                    >
                      {classEligibility.enrolled}
                    </Text>
                    <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.textMuted }}>
                      Enrolled
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.eligibilityBox,
                      { backgroundColor: tokens.successTintBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Text
                      style={[
                        styles.eligibilityVal,
                        { color: tokens.successTintText, fontVariant: ["tabular-nums"] },
                      ]}
                    >
                      {classEligibility.eligible}
                    </Text>
                    <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.successTintText }}>
                      Eligible
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.eligibilityBox,
                      { backgroundColor: tokens.warningTintBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Text
                      style={[
                        styles.eligibilityVal,
                        { color: tokens.warningTintText, fontVariant: ["tabular-nums"] },
                      ]}
                    >
                      {classEligibility.excluded}
                    </Text>
                    <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.warningTintText }}>
                      Excluded
                    </Text>
                  </View>
                </View>

                <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                  {classEligibility.excluded > 0
                    ? `Excluded: ${classEligibility.excluded} student${classEligibility.excluded === 1 ? "" : "s"} on approved leave on ${formatDisplayDate(scheduledDate)}.`
                    : classEligibility.enrolled > 0
                      ? `All ${classEligibility.enrolled} enrolled students in ${selectedClassOption?.label ?? "this class"} are eligible to appear.`
                      : "Student roster will load from your school workspace once enrolled."}
                </Text>
              </View>

              {/* 5. Final Validation Checklist */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View style={[styles.cardHeaderBetween, { borderBottomColor: subtleBorder }]}>
                  <View style={styles.rowCenter}>
                    <ShieldCheck size={18} color={allValidated ? tokens.success : tokens.pink} />
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Final Validation
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.pillBadge,
                      {
                        backgroundColor: allValidated ? tokens.successTintBg : tokens.pinkTintBg,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: "700",
                        color: allValidated ? tokens.successTintText : tokens.pinkTintText,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {validationPassedCount} / {validationChecks.length} Ready
                    </Text>
                  </View>
                </View>

                <View style={{ gap: 8 }}>
                  {validationChecks.map((chk) => (
                    <View
                      key={chk.label}
                      style={[
                        styles.validationRow,
                        { backgroundColor: inputBg, borderColor: subtleBorder },
                      ]}
                    >
                      <Text style={{ fontSize: 12.5, color: tokens.textPrimary, fontWeight: "500" }}>
                        {chk.label}
                      </Text>
                      {chk.ok ? (
                        <CheckCircle2 size={17} color={tokens.success} />
                      ) : (
                        <XCircle size={17} color={tokens.pink} />
                      )}
                    </View>
                  ))}
                </View>

                {!allValidated ? (
                  <View
                    style={[
                      styles.alertBox,
                      { backgroundColor: tokens.pinkTintBg, borderColor: tokens.pink },
                    ]}
                  >
                    <AlertCircle size={17} color={tokens.pinkTintText} />
                    <Text style={{ flex: 1, fontSize: 12, fontWeight: "600", color: tokens.pinkTintText }}>
                      Complete all required items before publishing.
                    </Text>
                  </View>
                ) : null}
              </View>
            </>
          ) : null}

          {/* Bottom Action Bar */}
          <View style={styles.bottomActionGrid}>
            <View style={{ flex: 1 }}>
              {step === 1 ? (
                <AnimatedScaleTile
                  onPress={() => void handlePersistExam("DRAFT")}
                  disabled={savingStatus !== "idle"}
                  accessibilityLabel="Save Draft"
                  style={[
                    styles.draftOutlineBtn,
                    {
                      backgroundColor: surfaceCardBg,
                      borderColor: tokens.primary,
                      opacity: savingStatus !== "idle" ? 0.65 : 1,
                    },
                  ]}
                >
                  <Save size={17} color={tokens.primary} />
                  <Text style={[styles.draftBtnText, { color: tokens.primary }]} numberOfLines={1}>
                    {savingStatus === "draft" ? "Saving..." : "Save Draft"}
                  </Text>
                </AnimatedScaleTile>
              ) : step === 2 ? (
                <AnimatedScaleTile
                  onPress={() => goToStep(1)}
                  accessibilityLabel="Back to Exam Details"
                  style={[
                    styles.draftOutlineBtn,
                    { backgroundColor: surfaceCardBg, borderColor: tokens.primary },
                  ]}
                >
                  <ArrowLeft size={17} color={tokens.primary} />
                  <Text style={[styles.draftBtnText, { color: tokens.primary }]} numberOfLines={1}>
                    Back
                  </Text>
                </AnimatedScaleTile>
              ) : (
                <AnimatedScaleTile
                  onPress={() => void handlePersistExam("DRAFT")}
                  disabled={savingStatus !== "idle"}
                  accessibilityLabel="Save as Draft"
                  style={[
                    styles.draftOutlineBtn,
                    {
                      backgroundColor: surfaceCardBg,
                      borderColor: tokens.primary,
                      opacity: savingStatus !== "idle" ? 0.65 : 1,
                    },
                  ]}
                >
                  <Save size={17} color={tokens.primary} />
                  <Text style={[styles.draftBtnText, { color: tokens.primary }]} numberOfLines={1}>
                    {savingStatus === "draft" ? "Saving..." : "Save as Draft"}
                  </Text>
                </AnimatedScaleTile>
              )}
            </View>

            <View style={{ flex: 1 }}>
              {step < 3 ? (
                <AnimatedScaleTile
                  onPress={() => goToStep((step + 1) as WizardStep)}
                  accessibilityLabel={step === 1 ? "Question Setup" : "Review & Publish"}
                  style={{ width: "100%" }}
                >
                  <LinearGradient
                    colors={ACTIVE_GRADIENT}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.nextGradBtn}
                  >
                    <Text style={styles.nextBtnText} numberOfLines={1}>
                      {step === 1 ? "Question Setup" : "Review & Publish"}
                    </Text>
                    <ArrowRight size={17} color="#FFFFFF" />
                  </LinearGradient>
                </AnimatedScaleTile>
              ) : (
                <AnimatedScaleTile
                  onPress={() => {
                    if (!allValidated) {
                      showToast("Complete all 5 validation items first", false);
                      return;
                    }
                    setPublishConfirmOpen(true);
                  }}
                  disabled={savingStatus !== "idle"}
                  accessibilityLabel="Publish Exam"
                  style={{ width: "100%" }}
                >
                  <LinearGradient
                    colors={ACTIVE_GRADIENT}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[
                      styles.nextGradBtn,
                      { opacity: !allValidated || savingStatus !== "idle" ? 0.55 : 1 },
                    ]}
                  >
                    <Send size={16} color="#FFFFFF" />
                    <Text style={styles.nextBtnText} numberOfLines={1}>
                      {savingStatus === "publish" ? "Publishing..." : "Publish Exam"}
                    </Text>
                  </LinearGradient>
                </AnimatedScaleTile>
              )}
            </View>
          </View>
        </Animated.View>
      </View>

      {/* =========================================================
           MODALS: PICKERS, DETAILS PREVIEW, QUESTION BANK, CREATE QUESTION, AUTO-GEN
         ========================================================= */}
      <Modal
        visible={pickerModal !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerModal(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            <View style={styles.modalHead}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                {pickerModal === "session"
                  ? "Academic Session"
                  : pickerModal === "examType"
                    ? "Exam Type"
                    : pickerModal === "class"
                      ? "Class & Section"
                      : pickerModal === "subject"
                        ? "Subject"
                        : pickerModal === "grading"
                          ? "Grading System"
                          : pickerModal === "language"
                            ? "Exam Language"
                            : pickerModal === "startTime"
                              ? "Start Time"
                              : "End Time"}
              </Text>
              <Pressable onPress={() => setPickerModal(null)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8 }}>
              {pickerModal === "session"
                ? SESSION_OPTIONS.map((opt) => (
                    <Pressable
                      key={opt}
                      onPress={() => {
                        setAcademicSession(opt);
                        setPickerModal(null);
                      }}
                      style={[
                        styles.pickerItem,
                        webNoOutline,
                        {
                          backgroundColor: opt === academicSession ? tokens.lavenderBg : inputBg,
                          borderColor: opt === academicSession ? tokens.primary : subtleBorder,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontWeight: "600",
                          color: opt === academicSession ? tokens.primary : tokens.textPrimary,
                        }}
                      >
                        {opt}
                      </Text>
                      {opt === academicSession ? <Check size={16} color={tokens.primary} /> : null}
                    </Pressable>
                  ))
                : null}

              {pickerModal === "examType"
                ? EXAM_TYPE_OPTIONS.map((opt) => (
                    <Pressable
                      key={opt}
                      onPress={() => {
                        setExamType(opt);
                        setPickerModal(null);
                      }}
                      style={[
                        styles.pickerItem,
                        webNoOutline,
                        {
                          backgroundColor: opt === examType ? tokens.lavenderBg : inputBg,
                          borderColor: opt === examType ? tokens.primary : subtleBorder,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontWeight: "600",
                          color: opt === examType ? tokens.primary : tokens.textPrimary,
                        }}
                      >
                        {opt}
                      </Text>
                      {opt === examType ? <Check size={16} color={tokens.primary} /> : null}
                    </Pressable>
                  ))
                : null}

              {pickerModal === "class"
                ? classOptions.map((c) => {
                    const active = c.key === selectedClassOption?.key;
                    return (
                      <Pressable
                        key={c.key}
                        onPress={() => {
                          setClassKey(c.key);
                          if (c.subjects[0]) setSubjectName(c.subjects[0]);
                          setPickerModal(null);
                        }}
                        style={[
                          styles.pickerItem,
                          webNoOutline,
                          {
                            backgroundColor: active ? tokens.lavenderBg : inputBg,
                            borderColor: active ? tokens.primary : subtleBorder,
                          },
                        ]}
                      >
                        <View>
                          <Text
                            style={{
                              fontWeight: "700",
                              color: active ? tokens.primary : tokens.textPrimary,
                            }}
                          >
                            {c.label}
                          </Text>
                          {c.subjects.length > 0 ? (
                            <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
                              {c.subjects.join(", ")}
                            </Text>
                          ) : null}
                        </View>
                        {active ? <Check size={16} color={tokens.primary} /> : null}
                      </Pressable>
                    );
                  })
                : null}

              {pickerModal === "subject"
                ? subjectOptions.map((sub) => (
                    <Pressable
                      key={sub}
                      onPress={() => {
                        setSubjectName(sub);
                        setPickerModal(null);
                      }}
                      style={[
                        styles.pickerItem,
                        webNoOutline,
                        {
                          backgroundColor: sub === subjectName ? tokens.lavenderBg : inputBg,
                          borderColor: sub === subjectName ? tokens.primary : subtleBorder,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontWeight: "600",
                          color: sub === subjectName ? tokens.primary : tokens.textPrimary,
                        }}
                      >
                        {sub}
                      </Text>
                      {sub === subjectName ? <Check size={16} color={tokens.primary} /> : null}
                    </Pressable>
                  ))
                : null}

              {pickerModal === "grading"
                ? GRADING_OPTIONS.map((g) => (
                    <Pressable
                      key={g}
                      onPress={() => {
                        setGradingSystem(g);
                        setPickerModal(null);
                      }}
                      style={[
                        styles.pickerItem,
                        webNoOutline,
                        {
                          backgroundColor: g === gradingSystem ? tokens.lavenderBg : inputBg,
                          borderColor: g === gradingSystem ? tokens.primary : subtleBorder,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontWeight: "600",
                          color: g === gradingSystem ? tokens.primary : tokens.textPrimary,
                        }}
                      >
                        {g}
                      </Text>
                      {g === gradingSystem ? <Check size={16} color={tokens.primary} /> : null}
                    </Pressable>
                  ))
                : null}

              {pickerModal === "language"
                ? EXAM_LANGUAGE_OPTIONS.map((l) => (
                    <Pressable
                      key={l}
                      onPress={() => {
                        setExamLanguage(l);
                        setPickerModal(null);
                      }}
                      style={[
                        styles.pickerItem,
                        webNoOutline,
                        {
                          backgroundColor: l === examLanguage ? tokens.lavenderBg : inputBg,
                          borderColor: l === examLanguage ? tokens.primary : subtleBorder,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontWeight: "600",
                          color: l === examLanguage ? tokens.primary : tokens.textPrimary,
                        }}
                      >
                        {l}
                      </Text>
                      {l === examLanguage ? <Check size={16} color={tokens.primary} /> : null}
                    </Pressable>
                  ))
                : null}

              {pickerModal === "startTime" || pickerModal === "endTime"
                ? TIME_SLOTS.map((slot) => {
                    const active = pickerModal === "startTime" ? slot === startTime : slot === endTime;
                    return (
                      <Pressable
                        key={slot}
                        onPress={() => {
                          if (pickerModal === "startTime") setStartTime(slot);
                          else setEndTime(slot);
                          setPickerModal(null);
                        }}
                        style={[
                          styles.pickerItem,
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
                            fontVariant: ["tabular-nums"],
                            color: active ? tokens.primary : tokens.textPrimary,
                          }}
                        >
                          {slot}
                        </Text>
                        {active ? <Check size={16} color={tokens.primary} /> : null}
                      </Pressable>
                    );
                  })
                : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Exam Details Modal (from Step 2 "View Details") */}
      <Modal
        visible={viewDetailsOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setViewDetailsOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            <View style={styles.modalHead}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Exam Details</Text>
              <Pressable onPress={() => setViewDetailsOpen(false)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>
            <View style={[styles.overviewBlock, { backgroundColor: inputBg, borderColor: subtleBorder }]}>
              <View>
                <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>Title</Text>
                <Text style={[styles.reviewMetaVal, { color: tokens.textPrimary }]}>
                  {examName.trim() || "Untitled Exam"}
                </Text>
              </View>
            </View>
            <View style={styles.twoColRow}>
              <View
                style={[
                  styles.overviewBlock,
                  styles.colHalf,
                  { backgroundColor: inputBg, borderColor: subtleBorder },
                ]}
              >
                <View>
                  <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>Class</Text>
                  <Text style={[styles.reviewMetaVal, { color: tokens.textPrimary }]}>
                    {selectedClassOption?.label ?? "—"}
                  </Text>
                </View>
              </View>
              <View
                style={[
                  styles.overviewBlock,
                  styles.colHalf,
                  { backgroundColor: inputBg, borderColor: subtleBorder },
                ]}
              >
                <View>
                  <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>Subject</Text>
                  <Text style={[styles.reviewMetaVal, { color: tokens.textPrimary }]}>
                    {subjectName || "—"}
                  </Text>
                </View>
              </View>
            </View>
            <View style={styles.twoColRow}>
              <View
                style={[
                  styles.overviewBlock,
                  styles.colHalf,
                  { backgroundColor: inputBg, borderColor: subtleBorder },
                ]}
              >
                <View>
                  <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>Date</Text>
                  <Text style={[styles.reviewMetaVal, { color: tokens.textPrimary }]}>
                    {formatDisplayDate(scheduledDate)}
                  </Text>
                </View>
              </View>
              <View
                style={[
                  styles.overviewBlock,
                  styles.colHalf,
                  { backgroundColor: inputBg, borderColor: subtleBorder },
                ]}
              >
                <View>
                  <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>
                    Max Marks
                  </Text>
                  <Text style={[styles.reviewMetaVal, { color: tokens.primary }]}>
                    {Number.isFinite(totalMarks) ? totalMarks : 50} Marks
                  </Text>
                </View>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Question Bank Browser Modal */}
      <Modal
        visible={bankModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setBankModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder, maxHeight: "86%" },
            ]}
          >
            <View style={styles.modalHead}>
              <View>
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  Question Bank
                </Text>
                <Pressable
                  onPress={() => {
                    setBankModalOpen(false);
                    router.push("/(driver)/teacher-question-bank" as Href);
                  }}
                  style={[styles.rowCenter, webNoOutline, { gap: 4, marginTop: 2 }]}
                >
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                    Open Full Question Bank
                  </Text>
                  <ExternalLink size={12} color={tokens.primary} />
                </Pressable>
              </View>
              <Pressable onPress={() => setBankModalOpen(false)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            <View
              style={[
                styles.searchBarWrap,
                { backgroundColor: inputBg, borderColor: subtleBorder },
              ]}
            >
              <Search size={15} color={tokens.textMuted} />
              <TextInput
                value={bankSearch}
                onChangeText={setBankSearch}
                placeholder="Search saved questions & sets..."
                placeholderTextColor={tokens.textMuted}
                style={[styles.searchBarInput, webNoOutline, { color: tokens.textPrimary }]}
              />
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6 }}
            >
              {(["all", "MCQ", "SHORT", "LONG", "OTHER"] as const).map((tp) => {
                const active = bankFilterType === tp;
                return (
                  <Pressable
                    key={tp}
                    onPress={() => setBankFilterType(tp)}
                    style={[
                      styles.filterChip,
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
                        color: active ? tokens.primary : tokens.textMuted,
                      }}
                    >
                      {tp === "all" ? "All Types" : tp}
                    </Text>
                  </Pressable>
                );
              })}
              {(["all", "Favorites", "Easy", "Medium", "Hard"] as const).map((df) => {
                const active = bankFilterDiff === df;
                return (
                  <Pressable
                    key={df}
                    onPress={() => setBankFilterDiff(df)}
                    style={[
                      styles.filterChip,
                      webNoOutline,
                      {
                        backgroundColor: active ? tokens.blueTintBg : inputBg,
                        borderColor: active ? tokens.electricBlue : subtleBorder,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: "600",
                        color: active ? tokens.blueTintText : tokens.textMuted,
                      }}
                    >
                      {df === "all" ? "All Diff" : df}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <ScrollView style={{ maxHeight: 300 }} contentContainerStyle={{ gap: 8 }}>
              {filteredBankItems.length === 0 ? (
                <Text
                  style={{
                    fontSize: 12.5,
                    color: tokens.textMuted,
                    textAlign: "center",
                    paddingVertical: 18,
                  }}
                >
                  {questionBankPool.length === 0
                    ? "No questions in your Question Bank yet. Create a question or open Full Question Bank."
                    : "No matching questions found."}
                </Text>
              ) : (
                filteredBankItems.map((b) => {
                  const checked = Boolean(bankCheckedIds[b.id]);
                  const badge = badgeStyleForType(b.questionType);
                  return (
                    <Pressable
                      key={b.id}
                      onPress={() =>
                        setBankCheckedIds((prev) => ({ ...prev, [b.id]: !prev[b.id] }))
                      }
                      style={[
                        styles.bankRowCard,
                        webNoOutline,
                        {
                          backgroundColor: checked ? tokens.lavenderBg : inputBg,
                          borderColor: checked ? tokens.primary : subtleBorder,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.checkBoxBox,
                          {
                            backgroundColor: checked ? tokens.primary : surfaceCardBg,
                            borderColor: checked ? tokens.primary : subtleBorder,
                          },
                        ]}
                      >
                        {checked ? <Check size={12} color="#FFFFFF" /> : null}
                      </View>
                      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                        <View style={styles.qItemMetaRow}>
                          <View style={[styles.qTypeBadge, { backgroundColor: badge.bg }]}>
                            <Text style={{ fontSize: 10.5, fontWeight: "700", color: badge.text }}>
                              {badge.label}
                            </Text>
                          </View>
                          <View
                            style={[styles.qTypeBadge, { backgroundColor: surfaceCardBg }]}
                          >
                            <Text style={{ fontSize: 10.5, fontWeight: "600", color: tokens.textMuted }}>
                              {b.difficulty}
                            </Text>
                          </View>
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: "700",
                              color: tokens.primary,
                              marginLeft: "auto",
                              fontVariant: ["tabular-nums"],
                            }}
                          >
                            {b.marks} Marks
                          </Text>
                        </View>
                        <Text style={{ fontSize: 12.5, color: tokens.textPrimary }} numberOfLines={2}>
                          {b.prompt}
                        </Text>
                        <Text style={{ fontSize: 10.5, color: tokens.textMuted }} numberOfLines={1}>
                          {b.sourceLabel}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })
              )}
            </ScrollView>

            <Pressable onPress={handleAddSelectedFromBank} style={webNoOutline}>
              <LinearGradient
                colors={ACTIVE_GRADIENT}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.nextGradBtn}
              >
                <Plus size={16} color="#FFFFFF" />
                <Text style={styles.nextBtnText}>Add Selected Questions</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Create / Edit Question Modal */}
      <Modal
        visible={qFormOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setQFormOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder, maxHeight: "88%" },
            ]}
          >
            <View style={styles.modalHead}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                {editingQId ? "Edit Question" : "Create New Question"}
              </Text>
              <Pressable onPress={() => setQFormOpen(false)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ gap: 10 }}>
              <View>
                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                  Question Text <Text style={{ color: tokens.pink }}>*</Text>
                </Text>
                <TextInput
                  value={qfPrompt}
                  onChangeText={setQfPrompt}
                  multiline
                  numberOfLines={3}
                  placeholder="Enter question text..."
                  placeholderTextColor={tokens.textMuted}
                  style={[
                    styles.textAreaInput,
                    webNoOutline,
                    { backgroundColor: inputBg, borderColor: subtleBorder, color: tokens.textPrimary },
                  ]}
                />
              </View>

              <View style={styles.twoColRow}>
                <View style={styles.colHalf}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Question Type
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 6 }}
                  >
                    {QUESTION_TYPE_OPTIONS.map((opt) => {
                      const active = qfType === opt.value;
                      return (
                        <Pressable
                          key={opt.value}
                          onPress={() => setQfType(opt.value)}
                          style={[
                            styles.filterChip,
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
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>

                <View style={{ width: 92 }}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Marks</Text>
                  <TextInput
                    value={qfMarks}
                    onChangeText={setQfMarks}
                    keyboardType="numeric"
                    placeholder="5"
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

              {qfType === "MCQ" ? (
                <View style={{ gap: 6 }}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    MCQ Options
                  </Text>
                  {qfOptions.map((optVal, oi) => (
                    <TextInput
                      key={`opt-${oi}`}
                      value={optVal}
                      onChangeText={(txt) =>
                        setQfOptions((prev) => prev.map((o, j) => (j === oi ? txt : o)))
                      }
                      placeholder={`Option ${String.fromCharCode(65 + oi)}`}
                      placeholderTextColor={tokens.textMuted}
                      style={[
                        styles.textInput,
                        webNoOutline,
                        { backgroundColor: inputBg, borderColor: subtleBorder, color: tokens.textPrimary },
                      ]}
                    />
                  ))}
                </View>
              ) : null}

              <View>
                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                  Answer Key / Rubric (Optional)
                </Text>
                <TextInput
                  value={qfCorrect}
                  onChangeText={setQfCorrect}
                  placeholder="Correct answer or marking hint"
                  placeholderTextColor={tokens.textMuted}
                  style={[
                    styles.textInput,
                    webNoOutline,
                    { backgroundColor: inputBg, borderColor: subtleBorder, color: tokens.textPrimary },
                  ]}
                />
              </View>

              {!editingQId ? (
                <View style={[styles.settingRow, { paddingVertical: 4 }]}>
                  <View style={styles.settingLeft}>
                    <Bookmark size={15} color={tokens.primary} />
                    <Text style={{ fontSize: 12.5, fontWeight: "600", color: tokens.textPrimary }}>
                      Also save to Question Bank
                    </Text>
                  </View>
                  <AnimatedToggleSwitch
                    value={qfSaveToBank}
                    onToggle={() => setQfSaveToBank((v) => !v)}
                    accessibilityLabel="Also save to Question Bank"
                    trackOffColor={subtleBorder}
                  />
                </View>
              ) : null}

              <Pressable onPress={() => void handleSaveQuestionForm()} style={webNoOutline}>
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.nextGradBtn}
                >
                  <Check size={16} color="#FFFFFF" />
                  <Text style={styles.nextBtnText}>Save Question</Text>
                </LinearGradient>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Auto Generate Modal with Preview */}
      <Modal
        visible={autoGenOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAutoGenOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            <View style={styles.modalHead}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Auto Generate Questions
              </Text>
              <Pressable onPress={() => setAutoGenOpen(false)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>
            <View style={styles.twoColRow}>
              <View style={styles.colHalf}>
                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Topic</Text>
                <TextInput
                  value={agTopic}
                  onChangeText={setAgTopic}
                  placeholder="Linear Equations"
                  placeholderTextColor={tokens.textMuted}
                  style={[
                    styles.textInput,
                    webNoOutline,
                    { backgroundColor: inputBg, borderColor: subtleBorder, color: tokens.textPrimary },
                  ]}
                />
              </View>
              <View style={styles.colHalf}>
                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Type</Text>
                <View style={styles.threeColRow}>
                  {(["MCQ", "SHORT", "LONG"] as TeacherQuestionType[]).map((tp) => {
                    const active = agType === tp;
                    return (
                      <Pressable
                        key={tp}
                        onPress={() => setAgType(tp)}
                        style={[
                          styles.filterChip,
                          webNoOutline,
                          {
                            flex: 1,
                            alignItems: "center",
                            backgroundColor: active ? tokens.lavenderBg : inputBg,
                            borderColor: active ? tokens.primary : subtleBorder,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: "700",
                            color: active ? tokens.primary : tokens.textPrimary,
                          }}
                        >
                          {tp}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>

            <Pressable
              onPress={() =>
                setAgPreview(
                  generatePreviewQuestion({
                    topic: agTopic,
                    subject: subjectName || "Mathematics",
                    classLabel: selectedClassOption?.label ?? "Class",
                    type: agType,
                  }),
                )
              }
              style={[
                styles.draftOutlineBtn,
                webNoOutline,
                { backgroundColor: tokens.lavenderBg, borderColor: tokens.primary },
              ]}
            >
              <Sparkles size={16} color={tokens.primary} />
              <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.primary }}>
                Generate Preview
              </Text>
            </Pressable>

            {agPreview ? (
              <View
                style={[
                  styles.overviewBlock,
                  {
                    backgroundColor: inputBg,
                    borderColor: subtleBorder,
                    flexDirection: "column",
                    gap: 8,
                  },
                ]}
              >
                <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                  Preview (Not yet added) · {agPreview.questionType} · {agPreview.marksText} Marks
                </Text>
                <Text style={{ fontSize: 13, color: tokens.textPrimary }}>{agPreview.prompt}</Text>
                <Pressable
                  onPress={() => {
                    setQuestions((prev) => [...prev, agPreview]);
                    setAgPreview(null);
                    setAutoGenOpen(false);
                    showToast("Generated question added");
                  }}
                  style={webNoOutline}
                >
                  <LinearGradient
                    colors={ACTIVE_GRADIENT}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.nextGradBtn}
                  >
                    <Check size={16} color="#FFFFFF" />
                    <Text style={styles.nextBtnText}>Confirm &amp; Add to Exam</Text>
                  </LinearGradient>
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Bulk Paste / Import Modal */}
      <Modal
        visible={importModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setImportModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            <View style={styles.modalHead}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Bulk Import Questions
              </Text>
              <Pressable onPress={() => setImportModalOpen(false)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>
            <Text style={{ fontSize: 12, color: tokens.textMuted }}>
              Paste numbered lines (e.g. `1. Solve 2x=10 (5m)`), pipe lines (`Question | SHORT | 5`), or JSON array.
            </Text>
            <TextInput
              value={importText}
              onChangeText={setImportText}
              multiline
              numberOfLines={5}
              placeholder="1. Factorize x² − 5x + 6 (5m)"
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.textAreaInput,
                webNoOutline,
                { backgroundColor: inputBg, borderColor: subtleBorder, color: tokens.textPrimary },
              ]}
            />
            <Pressable onPress={handleBatchImportText} style={webNoOutline}>
              <LinearGradient
                colors={ACTIVE_GRADIENT}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.nextGradBtn}
              >
                <FileUp size={16} color="#FFFFFF" />
                <Text style={styles.nextBtnText}>Import Questions</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Confirm Delete Question(s) Dialog */}
      <Modal
        visible={pendingDeleteIds.length > 0}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingDeleteIds([])}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                maxWidth: 340,
                alignItems: "center",
              },
            ]}
          >
            <View style={[styles.successCircle, { backgroundColor: tokens.pinkTintBg }]}>
              <Trash2 size={24} color={tokens.pink} />
            </View>
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
              Remove Question(s)?
            </Text>
            <Text style={{ fontSize: 12.5, color: tokens.textMuted, textAlign: "center" }}>
              Remove {pendingDeleteIds.length} selected question
              {pendingDeleteIds.length === 1 ? "" : "s"} from this exam?
            </Text>
            <View style={[styles.twoColRow, { width: "100%", marginTop: 4 }]}>
              <Pressable
                onPress={() => setPendingDeleteIds([])}
                style={[
                  styles.dialogCancelBtn,
                  webNoOutline,
                  { backgroundColor: inputBg, borderColor: subtleBorder },
                ]}
              >
                <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.textPrimary }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={handleConfirmDelete}
                style={[
                  styles.dialogConfirmBtn,
                  webNoOutline,
                  { flex: 1, backgroundColor: tokens.pink },
                ]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>Remove</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Step 3 View Selected Questions Sheet */}
      <Modal
        visible={viewQuestionsOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setViewQuestionsOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder, maxHeight: "82%" },
            ]}
          >
            <View style={styles.modalHead}>
              <View>
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  Selected Questions
                </Text>
                <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                  {questions.length} questions • {allocatedMarks} total marks
                </Text>
              </View>
              <Pressable onPress={() => setViewQuestionsOpen(false)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 8 }}>
              {questions.map((q, idx) => {
                const badge = badgeStyleForType(q.questionType);
                return (
                  <View
                    key={q.id}
                    style={[
                      styles.overviewBlock,
                      {
                        backgroundColor: inputBg,
                        borderColor: subtleBorder,
                        flexDirection: "column",
                        gap: 4,
                      },
                    ]}
                  >
                    <View style={[styles.cardHeaderBetween, { width: "100%", borderBottomWidth: 0, paddingBottom: 0 }]}>
                      <View style={[styles.qTypeBadge, { backgroundColor: badge.bg }]}>
                        <Text style={{ fontSize: 11, fontWeight: "700", color: badge.text }}>
                          Q{idx + 1} • {badge.label}
                        </Text>
                      </View>
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: "700",
                          color: tokens.primary,
                          fontVariant: ["tabular-nums"],
                        }}
                      >
                        {q.marksText} Marks
                      </Text>
                    </View>
                    <Text style={{ fontSize: 12.5, color: tokens.textPrimary }}>{q.prompt}</Text>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Step 3 Quick Edit Overview Modal */}
      <Modal
        visible={quickEditOverviewOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setQuickEditOverviewOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            <View style={styles.modalHead}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Edit Exam Details
              </Text>
              <Pressable onPress={() => setQuickEditOverviewOpen(false)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>
            <View style={{ gap: 10 }}>
              <View>
                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Exam Title</Text>
                <TextInput
                  value={qeTitle}
                  onChangeText={setQeTitle}
                  style={[
                    styles.textInput,
                    webNoOutline,
                    { backgroundColor: inputBg, borderColor: subtleBorder, color: tokens.textPrimary },
                  ]}
                />
              </View>
              <View style={styles.twoColRow}>
                <View style={styles.colHalf}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Exam Date (YYYY-MM-DD)
                  </Text>
                  <TextInput
                    value={qeDate}
                    onChangeText={setQeDate}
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
                <View style={styles.colHalf}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Passing Marks
                  </Text>
                  <TextInput
                    value={qePassMarks}
                    onChangeText={setQePassMarks}
                    keyboardType="numeric"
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
              <Pressable
                onPress={() => {
                  if (qeTitle.trim().length >= 2) setExamName(qeTitle.trim());
                  if (/^\d{4}-\d{2}-\d{2}$/.test(qeDate.trim())) setScheduledDate(qeDate.trim());
                  if (Number(qePassMarks) > 0) setPassingMarksText(String(Number(qePassMarks)));
                  setQuickEditOverviewOpen(false);
                  showToast("Exam overview updated");
                }}
                style={webNoOutline}
              >
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.nextGradBtn}
                >
                  <Text style={styles.nextBtnText}>Update Overview</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Step 3 Quick Edit Instructions Modal */}
      <Modal
        visible={quickEditInstOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setQuickEditInstOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            <View style={styles.modalHead}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Edit Instructions
              </Text>
              <Pressable onPress={() => setQuickEditInstOpen(false)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>
            <View style={{ gap: 10 }}>
              <TextInput
                value={qeInstText}
                onChangeText={setQeInstText}
                multiline
                numberOfLines={4}
                style={[
                  styles.textAreaInput,
                  webNoOutline,
                  { backgroundColor: inputBg, borderColor: subtleBorder, color: tokens.textPrimary },
                ]}
              />
              <Pressable
                onPress={() => {
                  setInstructions(qeInstText.trim());
                  setQuickEditInstOpen(false);
                  showToast("Instructions updated");
                }}
                style={webNoOutline}
              >
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.nextGradBtn}
                >
                  <Text style={styles.nextBtnText}>Update Instructions</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Confirm Publish Dialog */}
      <Modal
        visible={publishConfirmOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPublishConfirmOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                maxWidth: 350,
                alignItems: "center",
              },
            ]}
          >
            <View style={[styles.successCircle, { backgroundColor: tokens.lavenderBg }]}>
              <Send size={24} color={tokens.primary} />
            </View>
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Publish Exam?</Text>
            <Text style={{ fontSize: 12.5, color: tokens.textMuted, textAlign: "center", lineHeight: 18 }}>
              Are you sure you want to publish &quot;{examName.trim()}&quot;? Students will be able
              to view the published exam schedule.
            </Text>
            <View style={[styles.twoColRow, { width: "100%", marginTop: 4 }]}>
              <Pressable
                onPress={() => setPublishConfirmOpen(false)}
                style={[
                  styles.dialogCancelBtn,
                  webNoOutline,
                  { backgroundColor: inputBg, borderColor: subtleBorder },
                ]}
              >
                <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.textPrimary }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setPublishConfirmOpen(false);
                  void handlePersistExam("PUBLISHED");
                }}
                style={{ flex: 1 }}
              >
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.dialogConfirmBtn}
                >
                  <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                    Confirm &amp; Publish
                  </Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Success Published Modal */}
      <Modal
        visible={publishedResult !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setPublishedResult(null);
          router.replace("/(driver)/teacher-exams" as Href);
        }}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                maxWidth: 350,
                alignItems: "center",
              },
            ]}
          >
            <View style={[styles.successCircle, { backgroundColor: tokens.successTintBg }]}>
              <CheckCircle2 size={32} color={tokens.success} />
            </View>
            <Text style={[styles.cardTitle, { color: tokens.textPrimary, textAlign: "center" }]}>
              Exam Published!
            </Text>
            <Text style={{ fontSize: 12.5, color: tokens.textMuted, textAlign: "center", lineHeight: 18 }}>
              Your examination is now live for{" "}
              {formatClassLabel(publishedResult?.className ?? "", publishedResult?.sectionName)}.{" "}
              Students can view the schedule on their dashboard.
            </Text>
            <View style={[styles.twoColRow, { width: "100%", marginTop: 6 }]}>
              <Pressable
                onPress={() => {
                  setPublishedResult(null);
                  router.replace("/(driver)/teacher-marks?tab=mock" as Href);
                }}
                style={[
                  styles.dialogCancelBtn,
                  webNoOutline,
                  { backgroundColor: inputBg, borderColor: subtleBorder },
                ]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primary }}>
                  Enter Marks
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setPublishedResult(null);
                  router.replace("/(driver)/teacher-exams" as Href);
                }}
                style={{ flex: 1 }}
              >
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.dialogConfirmBtn}
                >
                  <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>Done</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {toast ? (
        <View
          pointerEvents="none"
          style={[
            styles.toastPill,
            { backgroundColor: toast.ok ? (isDark ? "#1E1B3A" : "#17172E") : tokens.pink },
          ]}
        >
          <Text style={styles.toastText}>{toast.text}</Text>
        </View>
      ) : null}
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  stepperCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: RADII.hero,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 4,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  stepPillActive: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  stepCircleActive: {
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  stepLabelActive: { fontSize: 11.5, fontWeight: "700", color: "#FFFFFF" },
  stepPillInactive: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  stepCircleInactive: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stepCircleCompleted: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumText: { fontSize: 10.5, fontWeight: "700", fontVariant: ["tabular-nums"] },
  stepLabelCompleted: { fontSize: 11.5, fontWeight: "700" },
  stepLabelInactive: { fontSize: 11.5, fontWeight: "600" },
  stepConnector: { flex: 1, height: 2, borderRadius: 2, maxWidth: 20, minWidth: 6 },
  stepBannerCard: {
    borderRadius: RADII.hero,
    borderWidth: 1,
    padding: SPACING.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  stepBannerLeft: { flex: 1, flexDirection: "row", alignItems: "flex-start", gap: 10 },
  stepBannerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  bannerSub: { fontSize: 12, lineHeight: 17, marginTop: 2 },
  bannerArtWrap: {
    width: 56,
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  alertBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 10,
  },
  elevatedCard: {
    borderRadius: RADII.hero,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  cardHeaderBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  rowCenter: { flexDirection: "row", alignItems: "center", gap: 7 },
  cardTitle: { fontSize: 15, fontWeight: "700" },
  twoColRow: { flexDirection: "row", gap: 10 },
  threeColRow: { flexDirection: "row", gap: 8 },
  colHalf: { flex: 1, minWidth: 0 },
  fieldLabel: { fontSize: 12, fontWeight: "600", marginBottom: 4 },
  textInput: {
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 13,
  },
  textAreaInput: {
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 13,
    minHeight: 74,
    textAlignVertical: "top",
  },
  selectBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  selectBtnText: { flex: 1, fontSize: 12.5, fontWeight: "600" },
  pillBadge: { borderRadius: RADII.pill, paddingHorizontal: 10, paddingVertical: 4 },
  quickDateRow: { flexDirection: "row", gap: 5, marginTop: 6 },
  miniDateChip: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  timeInputWrap: { flexDirection: "row", alignItems: "center", gap: 5 },
  clockChipBtn: {
    width: 32,
    height: 36,
    borderRadius: RADII.card,
    alignItems: "center",
    justifyContent: "center",
  },
  modePillCard: {
    flex: 1,
    borderRadius: RADII.card,
    paddingVertical: 9,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 8,
  },
  settingLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 9 },
  settingTitle: { fontSize: 13, fontWeight: "600" },
  settingSub: { fontSize: 11.5, marginTop: 1 },
  switchHit: { paddingVertical: 2 },
  switchTrack: { width: 44, height: 24, borderRadius: 12, padding: 2, justifyContent: "center" },
  switchKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: "#FFFFFF" },
  selectedExamTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  metaBox2x2: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  metaCell: { width: "47%", flexDirection: "row", alignItems: "center", gap: 6 },
  metaCellText: { fontSize: 12, fontWeight: "500", flex: 1 },
  addActionCard: {
    borderRadius: RADII.hero,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  addActionIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  addActionLabel: { fontWeight: "700", textAlign: "center" },
  summaryTile: {
    flex: 1,
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  countPill: { borderRadius: RADII.pill, paddingHorizontal: 8, paddingVertical: 2 },
  miniToolBtn: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  bulkBar: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    padding: 8,
    borderRadius: RADII.card,
    borderWidth: 1,
  },
  bulkChip: { borderRadius: 8, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 5 },
  emptyQuestionsWrap: { alignItems: "center", paddingVertical: 22, paddingHorizontal: 12 },
  questionItemCard: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 10,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  checkBoxBox: {
    width: 19,
    height: 19,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  moveHandleBtn: { padding: 2, marginTop: 1 },
  qItemMetaRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  qNumBadge: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  qTypeBadge: { borderRadius: RADII.pill, paddingHorizontal: 8, paddingVertical: 2 },
  circleIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  overviewBlock: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 10,
  },
  reviewMetaLabel: { fontSize: 11, fontWeight: "600" },
  reviewMetaVal: { fontSize: 13, fontWeight: "700", marginTop: 1 },
  marksStripRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  summaryRichCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 10,
  },
  summaryCircleIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  viewQuestionsBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingVertical: 10,
  },
  eligibilityBox: {
    flex: 1,
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: "center",
    gap: 2,
  },
  eligibilityVal: { fontSize: 19, fontWeight: "700" },
  validationRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  bottomActionGrid: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4 },
  draftOutlineBtn: {
    width: "100%",
    height: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: RADII.card,
    borderWidth: 1.5,
    paddingHorizontal: 10,
  },
  draftBtnText: { fontSize: 13.5, fontWeight: "700" },
  nextGradBtn: {
    width: "100%",
    height: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: RADII.card,
    paddingHorizontal: 10,
  },
  nextBtnText: { fontSize: 13.5, fontWeight: "700", color: "#FFFFFF" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,12,32,0.55)",
    justifyContent: "center",
    padding: 18,
  },
  modalSheet: {
    borderRadius: RADII.hero,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
    maxWidth: 450,
    width: "100%",
    alignSelf: "center",
  },
  modalHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 6,
  },
  pickerItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  searchBarWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  searchBarInput: { flex: 1, fontSize: 13 },
  filterChip: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  bankRowCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 10,
  },
  dialogCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: RADII.input,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  dialogConfirmBtn: {
    height: 44,
    borderRadius: RADII.input,
    alignItems: "center",
    justifyContent: "center",
  },
  successCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  toastPill: {
    position: "absolute",
    bottom: 24,
    alignSelf: "center",
    borderRadius: RADII.pill,
    paddingHorizontal: 16,
    paddingVertical: 9,
    shadowColor: "#000000",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  toastText: { color: "#FFFFFF", fontSize: 12, fontWeight: "600" },
});
