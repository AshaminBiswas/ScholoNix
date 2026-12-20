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
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Bold,
  BookOpen,
  Calendar as CalendarIcon,
  CalendarCheck2,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Copy,
  Edit3,
  Eye,
  FileText,
  FileUp,
  Globe,
  GraduationCap,
  HelpCircle,
  Hourglass,
  Info,
  Italic,
  Laptop,
  Layers,
  List,
  ListOrdered,
  Lock,
  Monitor,
  Paperclip,
  PenTool,
  Plus,
  PlusCircle,
  Save,
  Search,
  Send,
  Settings,
  Shuffle,
  Sparkles,
  Target,
  Trash2,
  Underline,
  X,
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
  PrimaryButton,
  ScreenScaffold,
  StaggeredSection,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { deleteSecureValue, readSecureValue, writeSecureValue } from "../../src/lib/storage";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

type WizardStep = 1 | 2 | 3 | 4;

interface QuestionDraft {
  id: string;
  prompt: string;
  questionType: TeacherQuestionType;
  marksText: string;
  options: string[];
  correctAnswer: string;
}

interface WizardDraftStorage {
  id: string | null;
  examName: string;
  examType: string;
  classKey: string;
  subjectName: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  examMode: TeacherExamMode;
  totalMarksText: string;
  passingMarksText: string;
  gradingSystem: string;
  shuffleQuestions: boolean;
  showResultsToStudents: boolean;
  addToExamSchedule: boolean;
  showInstructionsBeforeStart: boolean;
  allowAttachments: boolean;
  preventSwitching: boolean;
  instructionDisplayTime: string;
  examLanguage: string;
  additionalGuidelines: string;
  instructions: string;
  questions: QuestionDraft[];
}

const DRAFT_STORAGE_KEY = "scholonix_teacher_create_exam_draft_v1";
const ACTIVE_GRADIENT: readonly [string, string] = ["#7028E4", "#4920B8"];

const EXAM_TYPE_OPTIONS = [
  "Unit Test",
  "Monthly Test",
  "Half-Yearly",
  "Annual",
  "Practical",
  "Other",
] as const;

const GRADING_OPTIONS = ["Percentage", "Grade (A–F)", "GPA"] as const;
const DISPLAY_TIME_OPTIONS = ["1 Minute", "2 Minutes", "3 Minutes", "5 Minutes"] as const;
const EXAM_LANGUAGE_OPTIONS = ["English", "Hindi", "Bengali", "Arabic"] as const;
const DEFAULT_EXAM_INSTRUCTIONS =
  "• Read all questions carefully before answering.\n• Attempt all questions.\n• Write neat and clear answers.\n• Use of a calculator is not allowed.";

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

function formatDisplayDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return iso || "—";
  const year = m[1];
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  const mon = MONTH_SHORT_NAMES[monthIdx] ?? m[2];
  return `${day} ${mon} ${year}`;
}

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
  "Read every question carefully before answering.",
  "Electronic gadgets and programmable calculators are not permitted.",
  "Show step-by-step calculations for full credit.",
  "No negative marking applies for incorrect responses.",
] as const;

const QUESTION_TYPE_OPTIONS: Array<{ value: TeacherQuestionType; label: string; shortLabel: string }> = [
  { value: "MCQ", label: "MCQ", shortLabel: "MCQ" },
  { value: "SHORT", label: "Short Answer", shortLabel: "Short" },
  { value: "LONG", label: "Long Answer", shortLabel: "Long" },
  { value: "TRUE_FALSE", label: "True / False", shortLabel: "True / False" },
  { value: "FILL_BLANK", label: "Fill in the Blanks", shortLabel: "Fill Blank" },
  { value: "NUMERICAL", label: "Numerical", shortLabel: "Numerical" },
];

function parseImportedQuestionsText(raw: string): QuestionDraft[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  // 1. Try JSON array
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
          });
        }
        return list;
      }
    } catch {
      // fall through to line parser
    }
  }

  // 2. Parse line-by-line (numbered lines or CSV-like: prompt | type | marks | answer)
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
      const qType: TeacherQuestionType =
        upper.includes("MCQ")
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
      });
    }
  }
  return results;
}

function generateDraftQuestionsForSubject(params: {
  subject: string;
  classLabel: string;
  topic: string;
  count: number;
  targetMarks: number;
  preferredType: TeacherQuestionType;
}): QuestionDraft[] {
  const cleanTopic = params.topic.trim() || `${params.subject} Core Concepts`;
  const count = Math.max(1, Math.min(10, params.count));
  const baseMarks = Math.max(1, Math.floor(params.targetMarks / count));
  const remainder = Math.max(0, params.targetMarks - baseMarks * count);

  const templates: Array<{
    type: TeacherQuestionType;
    buildPrompt: (idx: number) => string;
    options?: string[];
    answer?: string;
  }> = [
    {
      type: "MCQ",
      buildPrompt: () => `Which principle best explains the key concept in ${cleanTopic} (${params.subject})?`,
      options: ["Fundamental Property", "Inverse Law", "Standard Theorem", "None of these"],
      answer: "Option A",
    },
    {
      type: "SHORT",
      buildPrompt: () => `Define the core terms of ${cleanTopic} with one suitable example.`,
      answer: `Concise definition and illustrative example from ${cleanTopic}.`,
    },
    {
      type: "TRUE_FALSE",
      buildPrompt: () => `True or False: All fundamental rules in ${cleanTopic} apply uniformly under standard conditions.`,
      options: ["True", "False", "", ""],
      answer: "True",
    },
    {
      type: "FILL_BLANK",
      buildPrompt: () => `The primary relationship studied in ${cleanTopic} is known as __________.`,
      answer: `${cleanTopic} rule`,
    },
    {
      type: "LONG",
      buildPrompt: () => `Explain ${cleanTopic} in detail and derive its practical applications for ${params.classLabel}.`,
      answer: "Structured explanation with steps and diagram/example.",
    },
  ];

  const out: QuestionDraft[] = [];
  for (let i = 0; i < count; i += 1) {
    const marks = baseMarks + (i === count - 1 ? remainder : 0);
    const chosenTemplate =
      params.preferredType === "MCQ" && i === 0
        ? templates[0]!
        : templates.find((t) => t.type === params.preferredType) ?? templates[i % templates.length]!;
    out.push({
      id: makeQuestionId(),
      prompt: chosenTemplate.buildPrompt(i),
      questionType: chosenTemplate.type,
      marksText: String(Math.max(1, marks)),
      options: chosenTemplate.options ? [...chosenTemplate.options, "", "", "", ""].slice(0, 4) : ["", "", "", ""],
      correctAnswer: chosenTemplate.answer ?? "",
    });
  }
  return out;
}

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

  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 20],
  });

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
  const params = useLocalSearchParams<{ mockExamId?: string; step?: string }>();
  const requestedExamId = typeof params.mockExamId === "string" ? params.mockExamId.trim() : "";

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
    return raw === 2 || raw === 3 || raw === 4 ? raw : 1;
  });

  const [editingExamId, setEditingExamId] = useState<string | null>(requestedExamId || null);
  const [hydratedFromSource, setHydratedFromSource] = useState(false);

  // Step 1 fields
  const [examName, setExamName] = useState("Unit Test – 2");
  const [examType, setExamType] = useState<string>("Unit Test");
  const [classKey, setClassKey] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [scheduledDate, setScheduledDate] = useState(getTodayIso());
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [examMode, setExamMode] = useState<TeacherExamMode>("Offline");
  const [totalMarksText, setTotalMarksText] = useState("100");
  const [passingMarksText, setPassingMarksText] = useState("33");
  const [gradingSystem, setGradingSystem] = useState<string>("Percentage");
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [showResultsToStudents, setShowResultsToStudents] = useState(false);
  const [addToExamSchedule, setAddToExamSchedule] = useState(true);

  // Step 2 fields & modals
  const [questions, setQuestions] = useState<QuestionDraft[]>([]);
  const [draftQPrompt, setDraftQPrompt] = useState("");
  const [draftQType, setDraftQType] = useState<TeacherQuestionType>("MCQ");
  const [draftQMarks, setDraftQMarks] = useState("10");
  const [draftQOptions, setDraftQOptions] = useState<string[]>(["", "", "", ""]);
  const [draftQCorrect, setDraftQCorrect] = useState("");
  const [editingQId, setEditingQId] = useState<string | null>(null);
  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);
  const [qBankSearch, setQBankSearch] = useState("");
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiTopic, setAiTopic] = useState("");
  const [aiCountText, setAiCountText] = useState("3");
  const [aiType, setAiType] = useState<TeacherQuestionType>("MCQ");

  // Step 3 fields
  const [instructions, setInstructions] = useState(DEFAULT_EXAM_INSTRUCTIONS);
  const [additionalGuidelines, setAdditionalGuidelines] = useState(
    "Ensure your roll number is written on all answer sheets.",
  );
  const [showInstructionsBeforeStart, setShowInstructionsBeforeStart] = useState(true);
  const [allowAttachments, setAllowAttachments] = useState(false);
  const [preventSwitching, setPreventSwitching] = useState(true);
  const [instructionDisplayTime, setInstructionDisplayTime] = useState("2 Minutes");
  const [examLanguage, setExamLanguage] = useState("English");

  // Modals & UI feedback
  const [pickerModal, setPickerModal] = useState<
    | null
    | "examType"
    | "class"
    | "subject"
    | "grading"
    | "startTime"
    | "endTime"
    | "qbank"
    | "displayTime"
    | "language"
  >(null);
  const [savingStatus, setSavingStatus] = useState<"idle" | "draft" | "publish">("idle");
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [publishedResult, setPublishedResult] = useState<TeacherMockExamItem | null>(null);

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
      if (a.subjectName && a.subjectName.toLowerCase() !== "class teacher") {
        set.add(a.subjectName);
      }
    }
    for (const s of portal?.teacher?.subjects ?? []) {
      if (s && s.toLowerCase() !== "class teacher") set.add(s);
    }
    if (subjectName && !set.has(subjectName)) {
      set.add(subjectName);
    }
    if (set.size === 0) {
      return ["Mathematics", "Science", "English"];
    }
    return Array.from(set);
  }, [portal?.classAssignments, portal?.teacher?.subjects, selectedClassOption?.subjects, subjectName]);

  // Hydrate either from requested mockExamId or local draft
  useEffect(() => {
    if (hydratedFromSource) return;

    if (requestedExamId && portal?.mockExams) {
      const target = portal.mockExams.find((m) => m.id === requestedExamId);
      if (target) {
        setEditingExamId(target.id);
        setExamName(target.title);
        setExamType(target.examType || "Unit Test");
        setClassKey(`${target.className}::${target.sectionName || "A"}`);
        setSubjectName(target.subjectName);
        setScheduledDate(target.scheduledDate || getTodayIso());
        setStartTime(target.startTime || "09:00");
        setEndTime(target.endTime || "10:00");
        setExamMode(target.examMode || "Offline");
        setTotalMarksText(String(target.totalMarks));
        setPassingMarksText(String(target.passingMarks));
        setGradingSystem(target.gradingSystem || "Percentage");
        setShuffleQuestions(target.shuffleQuestions ?? true);
        setShowResultsToStudents(target.showResultsToStudents ?? false);
        setAddToExamSchedule(target.addToExamSchedule ?? true);
        setShowInstructionsBeforeStart(target.showInstructionsBeforeStart ?? true);
        setAllowAttachments(target.allowAttachments ?? false);
        setPreventSwitching(target.preventSwitching ?? true);
        setInstructionDisplayTime(target.instructionDisplayTime || "2 Minutes");
        setExamLanguage(target.examLanguage || "English");
        setAdditionalGuidelines(target.additionalGuidelines ?? "");
        setInstructions(target.instructions ?? DEFAULT_EXAM_INSTRUCTIONS);
        setQuestions(
          (target.questions ?? []).map((q) => ({
            id: q.id,
            prompt: q.prompt,
            questionType: q.questionType,
            marksText: String(q.marks),
            options: q.options?.length ? [...q.options, "", "", "", ""].slice(0, 4) : ["", "", "", ""],
            correctAnswer: q.correctAnswer ?? "",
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
            if (parsed.examType) setExamType(parsed.examType);
            if (parsed.classKey) setClassKey(parsed.classKey);
            if (parsed.subjectName) setSubjectName(parsed.subjectName);
            if (parsed.scheduledDate) setScheduledDate(parsed.scheduledDate);
            if (parsed.startTime) setStartTime(parsed.startTime);
            if (parsed.endTime) setEndTime(parsed.endTime);
            if (parsed.examMode) setExamMode(parsed.examMode);
            if (parsed.totalMarksText) setTotalMarksText(parsed.totalMarksText);
            if (parsed.passingMarksText) setPassingMarksText(parsed.passingMarksText);
            if (parsed.gradingSystem) setGradingSystem(parsed.gradingSystem);
            if (typeof parsed.shuffleQuestions === "boolean") {
              setShuffleQuestions(parsed.shuffleQuestions);
            }
            if (typeof parsed.showResultsToStudents === "boolean") {
              setShowResultsToStudents(parsed.showResultsToStudents);
            }
            if (typeof parsed.addToExamSchedule === "boolean") {
              setAddToExamSchedule(parsed.addToExamSchedule);
            }
            if (typeof parsed.showInstructionsBeforeStart === "boolean") {
              setShowInstructionsBeforeStart(parsed.showInstructionsBeforeStart);
            }
            if (typeof parsed.allowAttachments === "boolean") {
              setAllowAttachments(parsed.allowAttachments);
            }
            if (typeof parsed.preventSwitching === "boolean") {
              setPreventSwitching(parsed.preventSwitching);
            }
            if (parsed.instructionDisplayTime) {
              setInstructionDisplayTime(parsed.instructionDisplayTime);
            }
            if (parsed.examLanguage) {
              setExamLanguage(parsed.examLanguage);
            }
            if (typeof parsed.additionalGuidelines === "string") {
              setAdditionalGuidelines(parsed.additionalGuidelines);
            }
            if (typeof parsed.instructions === "string") setInstructions(parsed.instructions);
            if (Array.isArray(parsed.questions)) setQuestions(parsed.questions);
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

  // Default class & subject once portal data arrives
  useEffect(() => {
    if (!classKey && classOptions.length > 0) {
      const first = classOptions[0]!;
      setClassKey(first.key);
      if (!subjectName) {
        setSubjectName(first.subjects[0] || subjectOptions[0] || "Mathematics");
      }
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
      examType,
      classKey,
      subjectName,
      scheduledDate,
      startTime,
      endTime,
      examMode,
      totalMarksText,
      passingMarksText,
      gradingSystem,
      shuffleQuestions,
      showResultsToStudents,
      addToExamSchedule,
      showInstructionsBeforeStart,
      allowAttachments,
      preventSwitching,
      instructionDisplayTime,
      examLanguage,
      additionalGuidelines,
      instructions,
      questions,
    };
    const timer = setTimeout(() => {
      void writeSecureValue(DRAFT_STORAGE_KEY, JSON.stringify(payload)).catch(() => undefined);
    }, 450);
    return () => clearTimeout(timer);
  }, [
    addToExamSchedule,
    additionalGuidelines,
    allowAttachments,
    classKey,
    editingExamId,
    endTime,
    examLanguage,
    examMode,
    examName,
    examType,
    gradingSystem,
    hydratedFromSource,
    instructionDisplayTime,
    instructions,
    passingMarksText,
    preventSwitching,
    questions,
    requestedExamId,
    scheduledDate,
    showInstructionsBeforeStart,
    showResultsToStudents,
    shuffleQuestions,
    startTime,
    subjectName,
    totalMarksText,
  ]);

  // Derived validations matching HTML UI
  const durationMinutes = useMemo(() => {
    const startMins = parseMinutesFromTime(startTime);
    const endMins = parseMinutesFromTime(endTime);
    if (startMins === null || endMins === null) return null;
    return endMins - startMins;
  }, [endTime, startTime]);

  const isTimeValid = durationMinutes !== null && durationMinutes > 0;
  const totalMarks = Number(totalMarksText);
  const passingMarks = Number(passingMarksText);
  const isDateValid = /^\d{4}-\d{2}-\d{2}$/.test(scheduledDate.trim());
  const isMarksValid =
    Number.isFinite(totalMarks) &&
    totalMarks > 0 &&
    Number.isFinite(passingMarks) &&
    passingMarks >= 0 &&
    passingMarks <= totalMarks;

  const isPassingExceedingTotal =
    Number.isFinite(totalMarks) &&
    totalMarks > 0 &&
    Number.isFinite(passingMarks) &&
    passingMarks > totalMarks;

  const allocatedQuestionMarks = useMemo(
    () =>
      questions.reduce((sum, q) => {
        const m = Number(q.marksText);
        return sum + (Number.isFinite(m) && m > 0 ? m : 0);
      }, 0),
    [questions],
  );

  const questionSummaryGroups = useMemo(() => {
    const groups = new Map<
      TeacherQuestionType,
      { type: TeacherQuestionType; label: string; count: number; marks: number }
    >();
    for (const q of questions) {
      const m = Number(q.marksText);
      const validMarks = Number.isFinite(m) && m > 0 ? m : 0;
      const meta = QUESTION_TYPE_OPTIONS.find((o) => o.value === q.questionType);
      const label = meta?.label ?? q.questionType;
      const existing = groups.get(q.questionType);
      if (existing) {
        existing.count += 1;
        existing.marks += validMarks;
      } else {
        groups.set(q.questionType, {
          type: q.questionType,
          label,
          count: 1,
          marks: validMarks,
        });
      }
    }
    return Array.from(groups.values());
  }, [questions]);

  // Importable Question Bank entries from Question Bank + existing SaaS papers & mock exams
  const questionBankPool = useMemo(() => {
    const items: Array<{
      id: string;
      sourceTitle: string;
      prompt: string;
      questionType: TeacherQuestionType;
      marks: number;
      options?: string[];
      correctAnswer?: string | null;
    }> = [];
    for (const qb of portal?.questionBankItems ?? []) {
      if (qb.category === "archived") continue;
      items.push({
        id: `qb-${qb.id}`,
        sourceTitle: `Question Bank · ${qb.subjectName} (${qb.difficulty})`,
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
            sourceTitle: `${qp.title} (${qp.subjectName})`,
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
          sourceTitle: `${mx.title} (${mx.subjectName})`,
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

  const validateStep1 = (): boolean => {
    if (examName.trim().length < 2) {
      showToast("Please enter an Exam Name (at least 2 characters).", false);
      return false;
    }
    if (!selectedClassOption) {
      showToast("No assigned class found in your Teacher workspace.", false);
      return false;
    }
    if (!subjectName.trim()) {
      showToast("Please select a Subject.", false);
      return false;
    }
    if (!isDateValid) {
      showToast("Use YYYY-MM-DD format for Exam Date.", false);
      return false;
    }
    if (!isTimeValid) {
      showToast("End Time must be later than Start Time.", false);
      return false;
    }
    if (!isMarksValid) {
      showToast("Passing marks cannot exceed Total Marks.", false);
      return false;
    }
    return true;
  };

  const goToStep = (target: WizardStep) => {
    if (target > 1 && !validateStep1()) {
      setStep(1);
      return;
    }
    setStep(target);
  };

  const resetQuestionComposer = () => {
    setDraftQPrompt("");
    setDraftQType("MCQ");
    setDraftQMarks("10");
    setDraftQOptions(["", "", "", ""]);
    setDraftQCorrect("");
    setEditingQId(null);
  };

  const openAddQuestionModal = () => {
    resetQuestionComposer();
    const remaining = Math.max(1, (Number.isFinite(totalMarks) ? totalMarks : 100) - allocatedQuestionMarks);
    setDraftQMarks(String(Math.min(10, remaining)));
    setQuestionModalOpen(true);
  };

  const handleAddOrUpdateQuestion = () => {
    const cleanPrompt = draftQPrompt.trim();
    if (cleanPrompt.length < 2) {
      showToast("Enter question text and valid marks", false);
      return;
    }
    const parsedNum = Number(draftQMarks);
    if (!Number.isFinite(parsedNum) || parsedNum <= 0) {
      showToast("Enter question text and valid marks", false);
      return;
    }
    const parsedMarks = Math.max(1, Math.min(200, Math.round(parsedNum)));
    const cleanedOptions =
      draftQType === "MCQ"
        ? draftQOptions.map((o) => o.trim()).filter(Boolean)
        : draftQType === "TRUE_FALSE"
          ? ["True", "False"]
          : [];

    if (editingQId) {
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === editingQId
            ? {
                ...q,
                prompt: cleanPrompt,
                questionType: draftQType,
                marksText: String(parsedMarks),
                options: cleanedOptions.length > 0 ? [...cleanedOptions, "", "", "", ""].slice(0, 4) : ["", "", "", ""],
                correctAnswer: draftQCorrect.trim(),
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
          questionType: draftQType,
          marksText: String(parsedMarks),
          options: cleanedOptions.length > 0 ? [...cleanedOptions, "", "", "", ""].slice(0, 4) : ["", "", "", ""],
          correctAnswer: draftQCorrect.trim(),
        },
      ]);
      showToast("Question added");
    }
    setQuestionModalOpen(false);
    resetQuestionComposer();
  };

  const handleEditQuestion = (q: QuestionDraft) => {
    setEditingQId(q.id);
    setDraftQPrompt(q.prompt);
    setDraftQType(q.questionType);
    setDraftQMarks(q.marksText);
    setDraftQOptions([...q.options, "", "", "", ""].slice(0, 4));
    setDraftQCorrect(q.correctAnswer);
    setQuestionModalOpen(true);
  };

  const handleBatchImportText = () => {
    const parsed = parseImportedQuestionsText(importText);
    if (parsed.length === 0) {
      showToast("Paste numbered questions, JSON array, or pipe-separated lines", false);
      return;
    }
    setQuestions((prev) => [...prev, ...parsed]);
    setImportText("");
    setImportModalOpen(false);
    showToast(`Imported ${parsed.length} question${parsed.length > 1 ? "s" : ""}`);
  };

  const handleAiGenerateQuestions = () => {
    const count = Math.max(1, Math.min(10, Number(aiCountText) || 3));
    const remaining = (Number.isFinite(totalMarks) ? totalMarks : 100) - allocatedQuestionMarks;
    const targetMarks = remaining > 0 ? remaining : count * 5;
    const generated = generateDraftQuestionsForSubject({
      subject: subjectName || "Mathematics",
      classLabel: selectedClassOption?.label ?? "Class",
      topic: aiTopic,
      count,
      targetMarks,
      preferredType: aiType,
    });
    setQuestions((prev) => [...prev, ...generated]);
    setAiModalOpen(false);
    setAiTopic("");
    showToast(`Generated ${generated.length} draft questions`);
  };

  const getQuestionTypeBadge = (qt: TeacherQuestionType) => {
    const meta = QUESTION_TYPE_OPTIONS.find((o) => o.value === qt);
    const label = meta?.shortLabel ?? qt;
    if (qt === "MCQ") {
      return { label, bg: tokens.lavenderBg, text: tokens.primary };
    }
    if (qt === "SHORT") {
      return { label, bg: tokens.blueTintBg, text: tokens.blueTintText };
    }
    if (qt === "LONG") {
      return { label, bg: tokens.warningTintBg, text: tokens.warningTintText };
    }
    if (qt === "TRUE_FALSE") {
      return { label, bg: tokens.tealTintBg, text: tokens.tealTintText };
    }
    if (qt === "FILL_BLANK") {
      return { label, bg: tokens.pinkTintBg, text: tokens.pinkTintText };
    }
    return { label, bg: tokens.lavenderBg, text: tokens.lavenderText };
  };

  const handleMoveQuestion = (index: number, delta: -1 | 1) => {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= questions.length) return;
    setQuestions((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      if (item) copy.splice(nextIndex, 0, item);
      return copy;
    });
  };

  const handleImportQuestion = (bankItem: (typeof questionBankPool)[number]) => {
    setQuestions((prev) => [
      ...prev,
      {
        id: makeQuestionId(),
        prompt: bankItem.prompt,
        questionType: bankItem.questionType,
        marksText: String(bankItem.marks),
        options: bankItem.options?.length
          ? [...bankItem.options, "", "", "", ""].slice(0, 4)
          : ["", "", "", ""],
        correctAnswer: bankItem.correctAnswer ?? "",
      },
    ]);
    showToast("Imported question from Question Bank");
  };

  const handleAppendInstruction = (line: string) => {
    setInstructions((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return `• ${line}`.slice(0, 500);
      if (trimmed.includes(line)) return prev;
      return `${trimmed}\n• ${line}`.slice(0, 500);
    });
  };

  const handleApplyInstructionFormat = (
    cmd: "bold" | "italic" | "underline" | "bullet" | "numbered",
  ) => {
    setInstructions((prev) => {
      if (cmd === "bold") {
        return `${prev}${prev.endsWith("\n") || !prev ? "" : " "}**Important:** `.slice(0, 500);
      }
      if (cmd === "italic") {
        return `${prev}${prev.endsWith("\n") || !prev ? "" : " "}_Note:_ `.slice(0, 500);
      }
      if (cmd === "underline") {
        return `${prev}${prev.endsWith("\n") || !prev ? "" : " "}__Key rule:__ `.slice(0, 500);
      }
      if (cmd === "bullet") {
        const prefix = prev.trim() ? `${prev.replace(/\s+$/, "")}\n• ` : "• ";
        return prefix.slice(0, 500);
      }
      const existingNums = prev.split("\n").filter((l) => /^\d+\.\s/.test(l.trim())).length;
      const nextNum = existingNums + 1;
      const prefix = prev.trim() ? `${prev.replace(/\s+$/, "")}\n${nextNum}. ` : "1. ";
      return prefix.slice(0, 500);
    });
  };

  const handlePersistExam = async (targetStatus: "DRAFT" | "PUBLISHED") => {
    if (!validateStep1()) return;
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
          className: sec.className,
          sectionName: sec.sectionName,
          subjectName: subjectName.trim(),
          scheduledDate: scheduledDate.trim(),
          startTime: startTime.trim(),
          endTime: endTime.trim(),
          durationMinutes: safeDuration,
          examMode,
          totalMarks,
          passingMarks,
          gradingSystem,
          shuffleQuestions,
          showResultsToStudents,
          addToExamSchedule,
          showInstructionsBeforeStart,
          allowAttachments,
          preventSwitching,
          instructionDisplayTime,
          examLanguage,
          additionalGuidelines: additionalGuidelines.trim() || null,
          instructions: instructions.trim() || null,
          status: targetStatus,
          questions: formattedQuestions,
        },
        true,
      );

      const savedMock = (res.response?.mockExam ?? null) as TeacherMockExamItem | null;
      if (savedMock?.id) {
        setEditingExamId(savedMock.id);
      }

      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });

      if (targetStatus === "DRAFT") {
        showToast(
          res.queued
            ? "Draft queued offline — will sync automatically"
            : "Exam saved as draft in your workspace",
        );
      } else {
        await deleteSecureValue(DRAFT_STORAGE_KEY).catch(() => undefined);
        if (savedMock) {
          setPublishedResult(savedMock);
        } else {
          showToast(
            res.queued
              ? "Exam queued offline — will publish when online"
              : "Exam published successfully",
          );
          router.replace("/(driver)/teacher-exams" as Href);
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSavingStatus("idle");
    }
  };

  if (staffMode !== "TEACHER") return null;

  const stepsMeta: Array<{ num: WizardStep; label: string; shortLabel: string }> = [
    { num: 1, label: "Exam Details", shortLabel: "Details" },
    { num: 2, label: "Question Setup", shortLabel: "Questions" },
    { num: 3, label: "Instructions", shortLabel: "Instructions" },
    { num: 4, label: "Review & Publish", shortLabel: "Review" },
  ];

  const modeCards: Array<{
    key: TeacherExamMode;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
  }> = [
    {
      key: "Offline",
      title: "Offline Exam",
      subtitle: "Paper based",
      icon: <PenTool size={18} color={tokens.primary} />,
    },
    {
      key: "Online",
      title: "Online Exam",
      subtitle: "Attempt online",
      icon: <Laptop size={18} color={tokens.primary} />,
    },
    {
      key: "Hybrid",
      title: "Hybrid Exam",
      subtitle: "Online + offline",
      icon: <Layers size={18} color={tokens.primary} />,
    },
  ];

  const hero = (
    <TeacherPageHeroHeader
      title={editingExamId ? "Edit Exam" : "Create Exam"}
      subtitle={editingExamId ? `${examName} · Draft / Live` : undefined}
      icon={<HelpCircle size={24} color="#FFFFFF" />}
      onBack={() => router.back()}
    />
  );

  return (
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

        {/* 4-Step Progress Indicator Pill Bar */}
        <StaggeredSection index={0}>
          <View
            style={[
              styles.stepperCard,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
              },
            ]}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.stepperScroll}
            >
              {stepsMeta.map((item) => {
                const active = step === item.num;
                const completed = item.num < step;
                return (
                  <Pressable
                    key={item.num}
                    onPress={() => goToStep(item.num)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    style={[webNoOutline]}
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
                        <Text style={styles.stepLabelActive}>{item.label}</Text>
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
                        <Text style={[styles.stepLabelCompleted, { color: tokens.textPrimary }]}>
                          {item.shortLabel}
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.stepPillInactive}>
                        <View
                          style={[
                            styles.stepCircleInactive,
                            { borderColor: isDark ? tokens.primary : "rgba(112,40,228,0.4)" },
                          ]}
                        >
                          <Text style={[styles.stepNumText, { color: tokens.primary }]}>
                            {item.num}
                          </Text>
                        </View>
                        <Text style={[styles.stepLabelInactive, { color: tokens.textMuted }]}>
                          {item.shortLabel}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </StaggeredSection>

        <Animated.View style={[{ gap: SPACING.md }, stepMotionStyle]}>
          {step === 1 ? (
            <>
              {/* Card 1: Basic Information */}
              <View
                style={[
                  styles.elevatedCard,
                  {
                    backgroundColor: surfaceCardBg,
                    borderColor: subtleBorder,
                  },
                ]}
              >
                <View style={[styles.cardHeader, { borderBottomColor: subtleBorder }]}>
                  <FileText size={20} color={tokens.primary} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Basic Information
                  </Text>
                </View>

                <View style={styles.twoColRow}>
                  <View style={styles.colHalf}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      Exam Name <Text style={{ color: tokens.pink }}>*</Text>
                    </Text>
                    <TextInput
                      value={examName}
                      onChangeText={setExamName}
                      placeholder="Unit Test – 2"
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

                  <View style={styles.colHalf}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      Exam Type <Text style={{ color: tokens.pink }}>*</Text>
                    </Text>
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
                      <ChevronDown size={16} color={tokens.textMuted} />
                    </Pressable>
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  <View style={styles.colHalf}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      Class &amp; Section <Text style={{ color: tokens.pink }}>*</Text>
                    </Text>
                    <Pressable
                      onPress={() => setPickerModal("class")}
                      style={[
                        styles.selectBtn,
                        webNoOutline,
                        { backgroundColor: inputBg, borderColor: subtleBorder },
                      ]}
                    >
                      <GraduationCap size={15} color={tokens.primary} />
                      <Text
                        style={[styles.selectBtnText, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {selectedClassOption ? selectedClassOption.label : "No class assigned"}
                      </Text>
                      <ChevronDown size={16} color={tokens.textMuted} />
                    </Pressable>
                  </View>

                  <View style={styles.colHalf}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      Subject <Text style={{ color: tokens.pink }}>*</Text>
                    </Text>
                    <Pressable
                      onPress={() => setPickerModal("subject")}
                      style={[
                        styles.selectBtn,
                        webNoOutline,
                        { backgroundColor: inputBg, borderColor: subtleBorder },
                      ]}
                    >
                      <BookOpen size={15} color={tokens.primary} />
                      <Text
                        style={[styles.selectBtnText, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {subjectName || "Select subject"}
                      </Text>
                      <ChevronDown size={16} color={tokens.textMuted} />
                    </Pressable>
                  </View>
                </View>
              </View>

              {/* Card 2: Exam Schedule */}
              <View
                style={[
                  styles.elevatedCard,
                  {
                    backgroundColor: surfaceCardBg,
                    borderColor: subtleBorder,
                  },
                ]}
              >
                <View style={[styles.cardHeader, { borderBottomColor: subtleBorder }]}>
                  <CalendarIcon size={20} color={tokens.primary} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Exam Schedule
                  </Text>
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
                      ].map((chip) => (
                        <Pressable
                          key={chip.label}
                          onPress={() => setScheduledDate(chip.val)}
                          style={[
                            styles.miniDateChip,
                            webNoOutline,
                            {
                              backgroundColor:
                                scheduledDate === chip.val ? tokens.lavenderBg : inputBg,
                              borderColor:
                                scheduledDate === chip.val ? tokens.primary : subtleBorder,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 10.5,
                              fontWeight: "600",
                              color: scheduledDate === chip.val ? tokens.primary : tokens.textMuted,
                            }}
                          >
                            {chip.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  <View style={styles.colHalf}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      Duration
                    </Text>
                    <View
                      style={[
                        styles.durationPill,
                        {
                          backgroundColor: isTimeValid ? tokens.lavenderBg : tokens.pinkTintBg,
                          borderColor: isTimeValid
                            ? isDark
                              ? "rgba(139,92,246,0.35)"
                              : "rgba(112,40,228,0.25)"
                            : tokens.pink,
                        },
                      ]}
                    >
                      <Hourglass
                        size={16}
                        color={isTimeValid ? tokens.primary : tokens.pinkTintText}
                      />
                      <Text
                        style={[
                          styles.durationText,
                          { color: isTimeValid ? tokens.primary : tokens.pinkTintText },
                        ]}
                      >
                        {isTimeValid ? `${durationMinutes} min` : "Invalid"}
                      </Text>
                    </View>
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
                        placeholder="09:00"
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
                        placeholder="10:00"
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

                {!isTimeValid ? (
                  <Text style={[styles.validationErr, { color: tokens.pinkTintText }]}>
                    End Time must be later than Start Time.
                  </Text>
                ) : null}
              </View>

              {/* Card 3: Exam Mode */}
              <View
                style={[
                  styles.elevatedCard,
                  {
                    backgroundColor: surfaceCardBg,
                    borderColor: subtleBorder,
                  },
                ]}
              >
                <View style={[styles.cardHeader, { borderBottomColor: subtleBorder }]}>
                  <Monitor size={20} color={tokens.primary} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Exam Mode
                  </Text>
                </View>

                <View style={styles.modeGrid}>
                  {modeCards.map((mc) => {
                    const active = examMode === mc.key;
                    return (
                      <View key={mc.key} style={{ flex: 1 }}>
                        <AnimatedScaleTile
                          onPress={() => setExamMode(mc.key)}
                          accessibilityLabel={mc.title}
                          style={[
                            styles.modeCard,
                            {
                              backgroundColor: active ? tokens.lavenderBg : inputBg,
                              borderColor: active ? tokens.primary : subtleBorder,
                              borderWidth: active ? 2 : 1,
                              padding: isCompact ? 8 : 10,
                            },
                          ]}
                        >
                          <View style={styles.modeCardTop}>
                            {mc.icon}
                            <View
                              style={[
                                styles.radioOuter,
                                {
                                  borderColor: active ? tokens.primary : subtleBorder,
                                  borderWidth: active ? 4 : 1.5,
                                  backgroundColor: surfaceCardBg,
                                },
                              ]}
                            />
                          </View>
                          <View>
                            <Text
                              style={[
                                styles.modeTitle,
                                {
                                  color: tokens.textPrimary,
                                  fontSize: isCompact ? 11.5 : 12.5,
                                },
                              ]}
                              numberOfLines={2}
                            >
                              {mc.title}
                            </Text>
                            <Text
                              style={[
                                styles.modeSub,
                                {
                                  color: tokens.textMuted,
                                  fontSize: isCompact ? 10.5 : 11.5,
                                },
                              ]}
                              numberOfLines={1}
                            >
                              {mc.subtitle}
                            </Text>
                          </View>
                        </AnimatedScaleTile>
                      </View>
                    );
                  })}
                </View>
              </View>

              {/* Card 4: Marks & Evaluation */}
              <View
                style={[
                  styles.elevatedCard,
                  {
                    backgroundColor: surfaceCardBg,
                    borderColor: subtleBorder,
                  },
                ]}
              >
                <View style={[styles.cardHeader, { borderBottomColor: subtleBorder }]}>
                  <BarChart3 size={20} color={tokens.primary} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Marks &amp; Evaluation
                  </Text>
                </View>

                <View style={styles.threeColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      Total <Text style={{ color: tokens.pink }}>*</Text>
                    </Text>
                    <TextInput
                      value={totalMarksText}
                      onChangeText={setTotalMarksText}
                      keyboardType="numeric"
                      placeholder="100"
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
                      Passing <Text style={{ color: tokens.pink }}>*</Text>
                    </Text>
                    <TextInput
                      value={passingMarksText}
                      onChangeText={setPassingMarksText}
                      keyboardType="numeric"
                      placeholder="33"
                      placeholderTextColor={tokens.textMuted}
                      style={[
                        styles.textInput,
                        webNoOutline,
                        {
                          backgroundColor: inputBg,
                          borderColor: isPassingExceedingTotal ? tokens.pink : subtleBorder,
                          color: tokens.textPrimary,
                          fontVariant: ["tabular-nums"],
                        },
                      ]}
                    />
                  </View>

                  <View style={{ flex: 1.25 }}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      Grading
                    </Text>
                    <Pressable
                      onPress={() => setPickerModal("grading")}
                      style={[
                        styles.selectBtn,
                        webNoOutline,
                        { backgroundColor: inputBg, borderColor: subtleBorder, paddingHorizontal: 8 },
                      ]}
                    >
                      <Text
                        style={[styles.selectBtnText, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {gradingSystem}
                      </Text>
                      <ChevronDown size={15} color={tokens.textMuted} />
                    </Pressable>
                  </View>
                </View>

                {isPassingExceedingTotal ? (
                  <Text style={[styles.validationErr, { color: tokens.pink }]}>
                    Passing marks cannot exceed Total Marks.
                  </Text>
                ) : null}
              </View>

              {/* Card 5: Additional Settings */}
              <View
                style={[
                  styles.elevatedCard,
                  {
                    backgroundColor: surfaceCardBg,
                    borderColor: subtleBorder,
                  },
                ]}
              >
                <View style={[styles.cardHeader, { borderBottomColor: subtleBorder }]}>
                  <Settings size={20} color={tokens.primary} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Additional Settings
                  </Text>
                </View>

                <View style={{ gap: 0 }}>
                  <View style={[styles.settingRow, { borderBottomWidth: 1, borderBottomColor: subtleBorder }]}>
                    <View style={styles.settingLeft}>
                      <View style={[styles.settingIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <Shuffle size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.settingTitle, { color: tokens.textPrimary }]}>
                          Shuffle Questions
                        </Text>
                        <Text style={[styles.settingSub, { color: tokens.textMuted }]}>
                          Random order for students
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

                  <View style={[styles.settingRow, { borderBottomWidth: 1, borderBottomColor: subtleBorder }]}>
                    <View style={styles.settingLeft}>
                      <View style={[styles.settingIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <Eye size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.settingTitle, { color: tokens.textPrimary }]}>
                          Show Results to Students
                        </Text>
                        <Text style={[styles.settingSub, { color: tokens.textMuted }]}>
                          View marks after evaluation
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

                  <View style={[styles.settingRow, { paddingBottom: 2 }]}>
                    <View style={styles.settingLeft}>
                      <View style={[styles.settingIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <CalendarCheck2 size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.settingTitle, { color: tokens.textPrimary }]}>
                          Add to Exam Schedule
                        </Text>
                        <Text style={[styles.settingSub, { color: tokens.textMuted }]}>
                          Include in exam calendar
                        </Text>
                      </View>
                    </View>
                    <AnimatedToggleSwitch
                      value={addToExamSchedule}
                      onToggle={() => setAddToExamSchedule((v) => !v)}
                      accessibilityLabel="Toggle Add to Exam Schedule"
                      trackOffColor={subtleBorder}
                    />
                  </View>
                </View>
              </View>
            </>
          ) : null}

          {step === 2 ? (
            <>
              {/* Exam Summary Banner */}
              <View
                style={[
                  styles.summaryBannerCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View style={styles.summaryBannerLeft}>
                  <View style={[styles.summaryIconBox, { backgroundColor: tokens.lavenderBg }]}>
                    <ClipboardList size={20} color={tokens.primary} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      style={[styles.settingTitle, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {examName.trim() || "Untitled Exam"}
                    </Text>
                    <Text
                      style={[styles.settingSub, { color: tokens.textMuted }]}
                      numberOfLines={1}
                    >
                      {selectedClassOption?.label ?? "Class"} • {subjectName || "Subject"}
                    </Text>
                  </View>
                </View>

                <View style={styles.summaryBadgesRow}>
                  <View style={[styles.summaryMetricChip, { backgroundColor: tokens.lavenderBg }]}>
                    <Text style={[styles.summaryMetricText, { color: tokens.primary }]}>
                      {durationMinutes ?? 60}m
                    </Text>
                  </View>
                  <View
                    style={[styles.summaryMetricChip, { backgroundColor: tokens.warningTintBg }]}
                  >
                    <Text style={[styles.summaryMetricText, { color: tokens.warning }]}>
                      {Number.isFinite(totalMarks) ? totalMarks : 100}M
                    </Text>
                  </View>
                </View>
              </View>

              {/* Question Setup 4-Action Card */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder, gap: SPACING.sm },
                ]}
              >
                <View>
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Question Setup
                  </Text>
                  <Text style={[styles.settingSub, { color: tokens.textMuted, marginTop: 2 }]}>
                    Add, manage and organize questions for this exam
                  </Text>
                </View>

                <View style={styles.setupTileGrid}>
                  <View style={{ flex: 1 }}>
                    <AnimatedScaleTile
                      onPress={openAddQuestionModal}
                      accessibilityLabel="Add Manually"
                      style={[
                        styles.setupActionTile,
                        {
                          backgroundColor: tokens.lavenderBg,
                          borderColor: tokens.primary,
                          borderWidth: 2,
                        },
                      ]}
                    >
                      <PlusCircle size={20} color={tokens.primary} />
                      <Text
                        style={[
                          styles.setupTileLabel,
                          { color: tokens.textPrimary, fontSize: isCompact ? 10.5 : 11.5 },
                        ]}
                      >
                        Add Manually
                      </Text>
                    </AnimatedScaleTile>
                  </View>

                  <View style={{ flex: 1 }}>
                    <AnimatedScaleTile
                      onPress={() => {
                        setQBankSearch("");
                        setPickerModal("qbank");
                      }}
                      accessibilityLabel="Question Bank"
                      style={[
                        styles.setupActionTile,
                        {
                          backgroundColor: inputBg,
                          borderColor: subtleBorder,
                          borderWidth: 1,
                        },
                      ]}
                    >
                      <Layers size={20} color={tokens.electricBlue} />
                      <Text
                        style={[
                          styles.setupTileLabel,
                          { color: tokens.textPrimary, fontSize: isCompact ? 10.5 : 11.5 },
                        ]}
                      >
                        Question Bank
                      </Text>
                    </AnimatedScaleTile>
                  </View>

                  <View style={{ flex: 1 }}>
                    <AnimatedScaleTile
                      onPress={() => setImportModalOpen(true)}
                      accessibilityLabel="Import Questions"
                      style={[
                        styles.setupActionTile,
                        {
                          backgroundColor: inputBg,
                          borderColor: subtleBorder,
                          borderWidth: 1,
                        },
                      ]}
                    >
                      <FileUp size={20} color={tokens.success} />
                      <Text
                        style={[
                          styles.setupTileLabel,
                          { color: tokens.textPrimary, fontSize: isCompact ? 10.5 : 11.5 },
                        ]}
                      >
                        Import
                      </Text>
                    </AnimatedScaleTile>
                  </View>

                  <View style={{ flex: 1 }}>
                    <AnimatedScaleTile
                      onPress={() => setAiModalOpen(true)}
                      accessibilityLabel="AI Generate Questions"
                      style={[
                        styles.setupActionTile,
                        {
                          backgroundColor: inputBg,
                          borderColor: subtleBorder,
                          borderWidth: 1,
                        },
                      ]}
                    >
                      <Sparkles size={20} color={tokens.primary} />
                      <Text
                        style={[
                          styles.setupTileLabel,
                          { color: tokens.textPrimary, fontSize: isCompact ? 10.5 : 11.5 },
                        ]}
                      >
                        AI Generate
                      </Text>
                    </AnimatedScaleTile>
                  </View>
                </View>
              </View>

              {/* Question List Card */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder, gap: SPACING.xs },
                ]}
              >
                <View style={[styles.listCardHeader, { borderBottomColor: subtleBorder }]}>
                  <View style={styles.rowCenter}>
                    <List size={18} color={tokens.primary} />
                    <Text style={[styles.settingTitle, { color: tokens.textPrimary }]}>
                      Question List ({questions.length})
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      if (questions.length < 2) {
                        showToast("Add at least 2 questions to reorder");
                        return;
                      }
                      setReorderMode((v) => !v);
                    }}
                    style={[
                      styles.reorderPillBtn,
                      webNoOutline,
                      {
                        backgroundColor: reorderMode ? tokens.lavenderBg : inputBg,
                        borderColor: reorderMode ? tokens.primary : subtleBorder,
                      },
                    ]}
                  >
                    <ArrowUpDown size={14} color={tokens.primary} />
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "600",
                        color: reorderMode ? tokens.primary : tokens.textPrimary,
                      }}
                    >
                      {reorderMode ? "Done" : "Reorder"}
                    </Text>
                  </Pressable>
                </View>

                {reorderMode && questions.length > 1 ? (
                  <View style={styles.reorderHintRow}>
                    <Text style={{ fontSize: 11.5, color: tokens.textMuted, flex: 1 }}>
                      Use ↑ / ↓ arrows to reorder questions
                    </Text>
                    <Pressable
                      onPress={() => {
                        setQuestions((prev) => [...prev].reverse());
                        showToast("Question order reversed");
                      }}
                      style={[
                        styles.reorderPillBtn,
                        webNoOutline,
                        { backgroundColor: tokens.lavenderBg, borderColor: tokens.primary },
                      ]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primary }}>
                        Reverse All
                      </Text>
                    </Pressable>
                  </View>
                ) : null}

                {questions.length === 0 ? (
                  <View style={styles.emptyQuestionsWrap}>
                    <HelpCircle size={28} color={tokens.textMuted} />
                    <Text style={[styles.settingTitle, { color: tokens.textPrimary, marginTop: 6 }]}>
                      No questions added yet
                    </Text>
                    <Text style={[styles.settingSub, { color: tokens.textMuted, textAlign: "center" }]}>
                      Tap Add Manually, Question Bank, Import, or AI Generate above to build your exam.
                    </Text>
                  </View>
                ) : (
                  <View>
                    {questions.map((q, idx) => {
                      const badge = getQuestionTypeBadge(q.questionType);
                      const isLast = idx === questions.length - 1;
                      return (
                        <View
                          key={q.id}
                          style={[
                            styles.questionRow,
                            !isLast && { borderBottomWidth: 1, borderBottomColor: subtleBorder },
                          ]}
                        >
                          <View style={styles.questionRowLeft}>
                            <Text style={[styles.qIndexNum, { color: tokens.textMuted }]}>
                              {idx + 1}.
                            </Text>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={[styles.qRowPrompt, { color: tokens.textPrimary }]}>
                                {q.prompt}
                              </Text>
                              <View style={styles.qRowMeta}>
                                <View style={[styles.qTypeBadge, { backgroundColor: badge.bg }]}>
                                  <Text style={[styles.qTypeBadgeText, { color: badge.text }]}>
                                    {badge.label}
                                  </Text>
                                </View>
                                <Text style={[styles.qMarksMeta, { color: tokens.textMuted }]}>
                                  {q.marksText} Marks
                                </Text>
                              </View>
                              {q.questionType === "MCQ" && q.options.some((o) => o.trim()) ? (
                                <Text
                                  style={{ fontSize: 11, color: tokens.textMuted, marginTop: 3 }}
                                  numberOfLines={1}
                                >
                                  {q.options
                                    .filter((o) => o.trim())
                                    .map((o, oi) => `${String.fromCharCode(65 + oi)}) ${o}`)
                                    .join("  ·  ")}
                                </Text>
                              ) : null}
                            </View>
                          </View>

                          <View style={styles.questionRowActions}>
                            {reorderMode ? (
                              <>
                                <Pressable
                                  onPress={() => handleMoveQuestion(idx, -1)}
                                  disabled={idx === 0}
                                  accessibilityLabel={`Move question ${idx + 1} up`}
                                  style={[
                                    styles.circleActionBtn,
                                    webNoOutline,
                                    {
                                      backgroundColor: tokens.lavenderBg,
                                      opacity: idx === 0 ? 0.35 : 1,
                                    },
                                  ]}
                                >
                                  <ArrowUp size={14} color={tokens.primary} />
                                </Pressable>
                                <Pressable
                                  onPress={() => handleMoveQuestion(idx, 1)}
                                  disabled={isLast}
                                  accessibilityLabel={`Move question ${idx + 1} down`}
                                  style={[
                                    styles.circleActionBtn,
                                    webNoOutline,
                                    {
                                      backgroundColor: tokens.lavenderBg,
                                      opacity: isLast ? 0.35 : 1,
                                    },
                                  ]}
                                >
                                  <ArrowDown size={14} color={tokens.primary} />
                                </Pressable>
                              </>
                            ) : (
                              <>
                                <Pressable
                                  onPress={() => handleEditQuestion(q)}
                                  accessibilityLabel={`Edit question ${idx + 1}`}
                                  style={[
                                    styles.circleActionBtn,
                                    webNoOutline,
                                    { backgroundColor: tokens.lavenderBg },
                                  ]}
                                >
                                  <Edit3 size={14} color={tokens.primary} />
                                </Pressable>
                                <Pressable
                                  onPress={() => {
                                    setQuestions((prev) => prev.filter((item) => item.id !== q.id));
                                    showToast("Question removed");
                                  }}
                                  accessibilityLabel={`Delete question ${idx + 1}`}
                                  style={[
                                    styles.circleActionBtn,
                                    webNoOutline,
                                    { backgroundColor: tokens.pinkTintBg },
                                  ]}
                                >
                                  <Trash2 size={14} color={tokens.pink} />
                                </Pressable>
                              </>
                            )}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* Bottom 3-Column Status Strip */}
              {(() => {
                const targetTotal = Number.isFinite(totalMarks) && totalMarks > 0 ? totalMarks : 100;
                const isBalanced = questions.length > 0 && allocatedQuestionMarks === targetTotal;
                const isOver = allocatedQuestionMarks > targetTotal;
                const stripBg = isBalanced
                  ? tokens.successTintBg
                  : isOver
                    ? tokens.pinkTintBg
                    : tokens.warningTintBg;
                const stripBorder = isBalanced
                  ? isDark
                    ? "rgba(52,211,153,0.35)"
                    : tokens.successTintBg
                  : isOver
                    ? tokens.pink
                    : isDark
                      ? "rgba(251,191,36,0.35)"
                      : tokens.warningTintBg;
                const stripColor = isBalanced
                  ? tokens.success
                  : isOver
                    ? tokens.pinkTintText
                    : tokens.warning;
                const statusLabel = isBalanced
                  ? "Ready"
                  : isOver
                    ? "Over Marks"
                    : "Check Marks";
                return (
                  <View style={styles.statusStripGrid}>
                    <View
                      style={[
                        styles.statusStripCard,
                        { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                      ]}
                    >
                      <Target size={18} color={tokens.primary} />
                      <View style={{ minWidth: 0 }}>
                        <Text style={[styles.statusStripLabel, { color: tokens.textMuted }]}>
                          Questions
                        </Text>
                        <Text
                          style={[styles.statusStripVal, { color: tokens.textPrimary }]}
                          numberOfLines={1}
                        >
                          {questions.length}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={[
                        styles.statusStripCard,
                        { backgroundColor: stripBg, borderColor: stripBorder },
                      ]}
                    >
                      <Layers size={18} color={stripColor} />
                      <View style={{ minWidth: 0 }}>
                        <Text style={[styles.statusStripLabel, { color: tokens.textMuted }]}>
                          Marks
                        </Text>
                        <Text
                          style={[styles.statusStripVal, { color: tokens.textPrimary }]}
                          numberOfLines={1}
                        >
                          {allocatedQuestionMarks}/{targetTotal}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={[
                        styles.statusStripCard,
                        { backgroundColor: stripBg, borderColor: stripBorder },
                      ]}
                    >
                      {isBalanced ? (
                        <CheckCircle2 size={18} color={tokens.success} />
                      ) : (
                        <AlertCircle size={18} color={stripColor} />
                      )}
                      <View style={{ minWidth: 0 }}>
                        <Text style={[styles.statusStripLabel, { color: tokens.textMuted }]}>
                          Status
                        </Text>
                        <Text
                          style={[
                            styles.statusStripStatus,
                            { color: isBalanced ? tokens.successTintText : stripColor },
                          ]}
                          numberOfLines={1}
                        >
                          {statusLabel}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })()}
            </>
          ) : null}

          {step === 3 ? (
            <>
              {/* Exam Summary Banner (with 3rd Question Count pill) */}
              <View
                style={[
                  styles.summaryBannerCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View style={styles.summaryBannerLeft}>
                  <View style={[styles.summaryIconBox, { backgroundColor: tokens.lavenderBg }]}>
                    <ClipboardList size={20} color={tokens.primary} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      style={[styles.settingTitle, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {examName.trim() || "Untitled Exam"}
                    </Text>
                    <Text
                      style={[styles.settingSub, { color: tokens.textMuted }]}
                      numberOfLines={1}
                    >
                      {selectedClassOption?.label ?? "Class"} • {subjectName || "Subject"}
                    </Text>
                  </View>
                </View>

                <View style={styles.summaryBadgesRow}>
                  <View style={[styles.summaryMetricChip, { backgroundColor: tokens.lavenderBg }]}>
                    <Text style={[styles.summaryMetricText, { color: tokens.primary }]}>
                      {durationMinutes ?? 60}m
                    </Text>
                  </View>
                  <View
                    style={[styles.summaryMetricChip, { backgroundColor: tokens.warningTintBg }]}
                  >
                    <Text style={[styles.summaryMetricText, { color: tokens.warning }]}>
                      {Number.isFinite(totalMarks) ? totalMarks : 100}M
                    </Text>
                  </View>
                  <View style={[styles.summaryMetricChip, { backgroundColor: tokens.blueTintBg }]}>
                    <Text style={[styles.summaryMetricText, { color: tokens.blueTintText }]}>
                      {questions.length}Q
                    </Text>
                  </View>
                </View>
              </View>

              {/* Card 1: Exam Instructions */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View style={[styles.cardHeader, { borderBottomColor: subtleBorder }]}>
                  <FileText size={20} color={tokens.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Exam Instructions
                    </Text>
                    <Text style={[styles.settingSub, { color: tokens.textMuted }]}>
                      Add clear instructions and guidelines for students
                    </Text>
                  </View>
                </View>

                <View>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary, marginBottom: 6 }]}>
                    Instructions for Students <Text style={{ color: tokens.pink }}>*</Text>
                  </Text>
                  <View
                    style={[
                      styles.rteContainer,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <View
                      style={[
                        styles.rteToolbar,
                        {
                          backgroundColor: isDark
                            ? "rgba(112,40,228,0.18)"
                            : "rgba(241,236,255,0.6)",
                          borderBottomColor: subtleBorder,
                        },
                      ]}
                    >
                      {(
                        [
                          {
                            cmd: "bold",
                            label: "Bold",
                            icon: <Bold size={15} color={tokens.textPrimary} />,
                          },
                          {
                            cmd: "italic",
                            label: "Italic",
                            icon: <Italic size={15} color={tokens.textPrimary} />,
                          },
                          {
                            cmd: "underline",
                            label: "Underline",
                            icon: <Underline size={15} color={tokens.textPrimary} />,
                          },
                          {
                            cmd: "bullet",
                            label: "Bulleted list",
                            icon: <List size={15} color={tokens.textPrimary} />,
                          },
                          {
                            cmd: "numbered",
                            label: "Numbered list",
                            icon: <ListOrdered size={15} color={tokens.textPrimary} />,
                          },
                        ] as const
                      ).map((tool) => (
                        <Pressable
                          key={tool.cmd}
                          onPress={() => handleApplyInstructionFormat(tool.cmd)}
                          accessibilityLabel={tool.label}
                          style={({ pressed }) => [
                            styles.rteToolBtn,
                            webNoOutline,
                            { backgroundColor: pressed ? tokens.lavenderBg : "transparent" },
                          ]}
                        >
                          {tool.icon}
                        </Pressable>
                      ))}
                    </View>

                    <TextInput
                      value={instructions}
                      onChangeText={(txt) => setInstructions(txt.slice(0, 500))}
                      maxLength={500}
                      placeholder="Write instructions for students..."
                      placeholderTextColor={tokens.textMuted}
                      multiline
                      numberOfLines={5}
                      style={[
                        styles.rteTextInput,
                        webNoOutline,
                        { color: tokens.textPrimary },
                      ]}
                    />

                    <View style={styles.rteFooterRow}>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 6, paddingRight: 8 }}
                      >
                        {INSTRUCTION_PRESETS.map((preset) => (
                          <Pressable
                            key={preset}
                            onPress={() => handleAppendInstruction(preset)}
                            style={[
                              styles.miniPresetChip,
                              webNoOutline,
                              { backgroundColor: tokens.lavenderBg, borderColor: subtleBorder },
                            ]}
                          >
                            <Plus size={11} color={tokens.primary} />
                            <Text
                              style={{ fontSize: 10.5, fontWeight: "600", color: tokens.primary }}
                              numberOfLines={1}
                            >
                              {preset}
                            </Text>
                          </Pressable>
                        ))}
                      </ScrollView>
                      <Text style={[styles.charCountText, { color: tokens.textMuted }]}>
                        {instructions.length} / 500
                      </Text>
                    </View>
                  </View>
                </View>

                <View>
                  <View style={styles.labelRowBetween}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      Additional Guidelines{" "}
                      <Text style={{ color: tokens.textMuted, fontWeight: "500" }}>
                        (Optional)
                      </Text>
                    </Text>
                    <Text style={[styles.charCountText, { color: tokens.textMuted }]}>
                      {additionalGuidelines.length} / 250
                    </Text>
                  </View>
                  <TextInput
                    value={additionalGuidelines}
                    onChangeText={(txt) => setAdditionalGuidelines(txt.slice(0, 250))}
                    maxLength={250}
                    placeholder="Ensure your roll number is written on all answer sheets."
                    placeholderTextColor={tokens.textMuted}
                    multiline
                    numberOfLines={2}
                    style={[
                      styles.multilineInput,
                      webNoOutline,
                      {
                        minHeight: 68,
                        backgroundColor: inputBg,
                        borderColor: subtleBorder,
                        color: tokens.textPrimary,
                      },
                    ]}
                  />
                </View>
              </View>

              {/* Card 2: Exam Settings */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder, gap: 4 },
                ]}
              >
                <View style={[styles.cardHeader, { borderBottomColor: subtleBorder }]}>
                  <Settings size={20} color={tokens.primary} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Exam Settings
                  </Text>
                </View>

                <View>
                  <View
                    style={[
                      styles.settingRow,
                      { borderBottomWidth: 1, borderBottomColor: subtleBorder },
                    ]}
                  >
                    <View style={styles.settingLeft}>
                      <View style={[styles.settingIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <Hourglass size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.settingTitle, { color: tokens.textPrimary }]}>
                          Show Instructions Before Start
                        </Text>
                        <Text style={[styles.settingSub, { color: tokens.textMuted }]}>
                          Display before exam begins
                        </Text>
                      </View>
                    </View>
                    <AnimatedToggleSwitch
                      value={showInstructionsBeforeStart}
                      onToggle={() => setShowInstructionsBeforeStart((v) => !v)}
                      accessibilityLabel="Toggle Show Instructions Before Start"
                      trackOffColor={subtleBorder}
                    />
                  </View>

                  <View
                    style={[
                      styles.settingRow,
                      { borderBottomWidth: 1, borderBottomColor: subtleBorder },
                    ]}
                  >
                    <View style={styles.settingLeft}>
                      <View style={[styles.settingIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <Paperclip size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.settingTitle, { color: tokens.textPrimary }]}>
                          Allow Attachments / Diagrams
                        </Text>
                        <Text style={[styles.settingSub, { color: tokens.textMuted }]}>
                          Upload supporting files
                        </Text>
                      </View>
                    </View>
                    <AnimatedToggleSwitch
                      value={allowAttachments}
                      onToggle={() => setAllowAttachments((v) => !v)}
                      accessibilityLabel="Toggle Allow Attachments"
                      trackOffColor={subtleBorder}
                    />
                  </View>

                  <View
                    style={[
                      styles.settingRow,
                      { borderBottomWidth: 1, borderBottomColor: subtleBorder },
                    ]}
                  >
                    <View style={styles.settingLeft}>
                      <View style={[styles.settingIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <Shuffle size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.settingTitle, { color: tokens.textPrimary }]}>
                          Randomize Question Order
                        </Text>
                        <Text style={[styles.settingSub, { color: tokens.textMuted }]}>
                          Different order per student
                        </Text>
                      </View>
                    </View>
                    <AnimatedToggleSwitch
                      value={shuffleQuestions}
                      onToggle={() => setShuffleQuestions((v) => !v)}
                      accessibilityLabel="Toggle Randomize Question Order"
                      trackOffColor={subtleBorder}
                    />
                  </View>

                  <View style={[styles.settingRow, { paddingBottom: 2 }]}>
                    <View style={styles.settingLeft}>
                      <View style={[styles.settingIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <Lock size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.settingTitle, { color: tokens.textPrimary }]}>
                          Prevent Switching (Online)
                        </Text>
                        <Text style={[styles.settingSub, { color: tokens.textMuted }]}>
                          Restrict tab or app switching
                        </Text>
                      </View>
                    </View>
                    <AnimatedToggleSwitch
                      value={preventSwitching}
                      onToggle={() => setPreventSwitching((v) => !v)}
                      accessibilityLabel="Toggle Prevent Switching"
                      trackOffColor={subtleBorder}
                    />
                  </View>
                </View>
              </View>

              {/* Card 3: Display Settings */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View style={[styles.cardHeader, { borderBottomColor: subtleBorder }]}>
                  <Monitor size={20} color={tokens.primary} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Display Settings
                  </Text>
                </View>

                <View style={styles.twoColRow}>
                  <View style={styles.colHalf}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      Display Time
                    </Text>
                    <Pressable
                      onPress={() => setPickerModal("displayTime")}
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
                        {instructionDisplayTime}
                      </Text>
                      <ChevronDown size={16} color={tokens.textMuted} />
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
                      <Globe size={15} color={tokens.primary} />
                      <Text
                        style={[styles.selectBtnText, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {examLanguage}
                      </Text>
                      <ChevronDown size={16} color={tokens.textMuted} />
                    </Pressable>
                  </View>
                </View>
              </View>
            </>
          ) : null}

          {step === 4 ? (
            <>
              {/* Section 1, 2 & 3: Review Exam Details Card */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View style={styles.reviewHeaderRow}>
                  <View style={styles.summaryBannerLeft}>
                    <View style={[styles.reviewIconBox, { backgroundColor: tokens.lavenderBg }]}>
                      <ClipboardList size={22} color={tokens.primary} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={[styles.cardTitle, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {examName.trim() || "Untitled Exam"}
                      </Text>
                      <Text
                        style={[styles.settingSub, { color: tokens.textMuted }]}
                        numberOfLines={1}
                      >
                        {selectedClassOption?.label ?? "Class"} • {subjectName || "Subject"}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.readyBadgePill,
                      {
                        backgroundColor:
                          isTimeValid && isMarksValid && isDateValid
                            ? tokens.successTintBg
                            : tokens.warningTintBg,
                      },
                    ]}
                  >
                    <Eye
                      size={13}
                      color={
                        isTimeValid && isMarksValid && isDateValid
                          ? tokens.success
                          : tokens.warning
                      }
                    />
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: "600",
                        color:
                          isTimeValid && isMarksValid && isDateValid
                            ? tokens.successTintText
                            : tokens.warningTintText,
                      }}
                    >
                      {isTimeValid && isMarksValid && isDateValid
                        ? "Ready to Publish"
                        : "Check Details"}
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.scheduleStripBox,
                    { backgroundColor: inputBg, borderColor: subtleBorder },
                  ]}
                >
                  <View style={styles.scheduleCol}>
                    <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>
                      Exam Date
                    </Text>
                    <Text style={[styles.reviewMetaVal, { color: tokens.textPrimary }]}>
                      {formatDisplayDate(scheduledDate)}
                    </Text>
                  </View>
                  <View style={styles.scheduleCol}>
                    <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>Time</Text>
                    <Text style={[styles.reviewMetaVal, { color: tokens.textPrimary }]}>
                      {startTime} – {endTime}
                    </Text>
                  </View>
                  <View style={styles.scheduleCol}>
                    <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>
                      Duration
                    </Text>
                    <Text style={[styles.reviewMetaVal, { color: tokens.textPrimary }]}>
                      {durationMinutes ?? 60} Minutes
                    </Text>
                  </View>
                </View>

                <View style={styles.fourMetricGrid}>
                  <View
                    style={[
                      styles.fourMetricBox,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>Marks</Text>
                    <Text style={[styles.fourMetricVal, { color: tokens.textPrimary }]}>
                      {Number.isFinite(totalMarks) ? totalMarks : 100}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.fourMetricBox,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>
                      Questions
                    </Text>
                    <Text style={[styles.fourMetricVal, { color: tokens.textPrimary }]}>
                      {questions.length}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.fourMetricBox,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>Type</Text>
                    <Text
                      style={[styles.fourMetricVal, { color: tokens.textPrimary, fontSize: 12 }]}
                      numberOfLines={1}
                    >
                      {examType}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.fourMetricBox,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>Mode</Text>
                    <Text style={[styles.fourMetricVal, { color: tokens.textPrimary, fontSize: 12 }]}>
                      {examMode}
                    </Text>
                  </View>
                </View>

                <View style={styles.editRightRow}>
                  <Pressable
                    onPress={() => setStep(1)}
                    style={[styles.inlineEditLink, webNoOutline]}
                  >
                    <Edit3 size={14} color={tokens.primary} />
                    <Text style={{ fontSize: 12.5, fontWeight: "600", color: tokens.primary }}>
                      Edit Exam Details
                    </Text>
                  </Pressable>
                </View>
              </View>

              {/* Section 4: Question Summary Table Card */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder, gap: SPACING.sm },
                ]}
              >
                <View style={[styles.listCardHeader, { borderBottomColor: subtleBorder }]}>
                  <View style={styles.rowCenter}>
                    <FileText size={20} color={tokens.primary} />
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Question Summary
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setStep(2)}
                    style={[styles.inlineEditLink, webNoOutline]}
                  >
                    <Text style={{ fontSize: 12.5, fontWeight: "600", color: tokens.primary }}>
                      View Questions
                    </Text>
                    <ArrowRight size={14} color={tokens.primary} />
                  </Pressable>
                </View>

                {questionSummaryGroups.length === 0 ? (
                  <View style={[styles.warnBox, { backgroundColor: tokens.warningTintBg }]}>
                    <AlertCircle size={16} color={tokens.warning} />
                    <Text style={{ flex: 1, fontSize: 12, color: tokens.warningTintText }}>
                      No questions added yet. You can still publish the schedule now or tap View Questions to add items.
                    </Text>
                  </View>
                ) : (
                  <View>
                    <View
                      style={[
                        styles.qTableHead,
                        { borderBottomWidth: 1, borderBottomColor: subtleBorder },
                      ]}
                    >
                      <Text style={[styles.qTableHeadText, { color: tokens.textMuted, flex: 1.8 }]}>
                        Type
                      </Text>
                      <Text
                        style={[
                          styles.qTableHeadText,
                          { color: tokens.textMuted, flex: 1, textAlign: "center" },
                        ]}
                      >
                        Questions
                      </Text>
                      <Text
                        style={[
                          styles.qTableHeadText,
                          { color: tokens.textMuted, flex: 1.1, textAlign: "right" },
                        ]}
                      >
                        Total Marks
                      </Text>
                    </View>

                    {questionSummaryGroups.map((grp, idx) => (
                      <View
                        key={grp.type}
                        style={[
                          styles.qTableRow,
                          idx < questionSummaryGroups.length - 1 && {
                            borderBottomWidth: 1,
                            borderBottomColor: subtleBorder,
                          },
                        ]}
                      >
                        <Text
                          style={[styles.qTableCell, { color: tokens.textPrimary, flex: 1.8 }]}
                        >
                          {grp.label}
                        </Text>
                        <Text
                          style={[
                            styles.qTableCell,
                            styles.tabularText,
                            { color: tokens.textPrimary, flex: 1, textAlign: "center" },
                          ]}
                        >
                          {grp.count}
                        </Text>
                        <Text
                          style={[
                            styles.qTableCell,
                            styles.tabularText,
                            { color: tokens.textPrimary, flex: 1.1, textAlign: "right" },
                          ]}
                        >
                          {grp.marks}
                        </Text>
                      </View>
                    ))}

                    <View style={[styles.qTableTotalRow, { backgroundColor: tokens.lavenderBg }]}>
                      <Text
                        style={[styles.qTableTotalText, { color: tokens.textPrimary, flex: 1.8 }]}
                      >
                        Total
                      </Text>
                      <Text
                        style={[
                          styles.qTableTotalText,
                          styles.tabularText,
                          { color: tokens.textPrimary, flex: 1, textAlign: "center" },
                        ]}
                      >
                        {questions.length}
                      </Text>
                      <Text
                        style={[
                          styles.qTableTotalText,
                          styles.tabularText,
                          { color: tokens.textPrimary, flex: 1.1, textAlign: "right" },
                        ]}
                      >
                        {allocatedQuestionMarks}
                      </Text>
                    </View>
                  </View>
                )}
              </View>

              {/* Section 5: Instructions & Guidelines Card */}
              <View
                style={[
                  styles.elevatedCard,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder, gap: SPACING.sm },
                ]}
              >
                <View style={[styles.listCardHeader, { borderBottomColor: subtleBorder }]}>
                  <View style={styles.rowCenter}>
                    <BookOpen size={20} color={tokens.primary} />
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Instructions
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setStep(3)}
                    style={[styles.inlineEditLink, webNoOutline]}
                  >
                    <Edit3 size={14} color={tokens.primary} />
                    <Text style={{ fontSize: 12.5, fontWeight: "600", color: tokens.primary }}>
                      Edit
                    </Text>
                  </Pressable>
                </View>

                {instructions.trim() ? (
                  <View style={{ gap: 4 }}>
                    {instructions
                      .split(/\r?\n/)
                      .map((line) => line.trim())
                      .filter(Boolean)
                      .map((line, li) => (
                        <Text
                          key={`inst-line-${li}`}
                          style={{ fontSize: 12.5, color: tokens.textPrimary, lineHeight: 18 }}
                        >
                          {line.startsWith("•") || /^\d+\./.test(line) ? line : `• ${line}`}
                        </Text>
                      ))}
                  </View>
                ) : (
                  <Text style={{ fontSize: 12.5, color: tokens.textMuted }}>
                    No custom instructions added.
                  </Text>
                )}

                {additionalGuidelines.trim() ? (
                  <View
                    style={[
                      styles.guidelineBox,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>
                      Additional Guidelines ({examLanguage} · {instructionDisplayTime})
                    </Text>
                    <Text style={{ fontSize: 12, color: tokens.textPrimary, marginTop: 2 }}>
                      {additionalGuidelines}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.fourMetricGrid}>
                  {(
                    [
                      { label: "Display", enabled: showInstructionsBeforeStart },
                      { label: "Files", enabled: allowAttachments },
                      { label: "Random", enabled: shuffleQuestions },
                      { label: "Proctor", enabled: preventSwitching },
                    ] as const
                  ).map((item) => (
                    <View
                      key={item.label}
                      style={[
                        styles.fourMetricBox,
                        { backgroundColor: inputBg, borderColor: subtleBorder },
                      ]}
                    >
                      <Text style={[styles.reviewMetaLabel, { color: tokens.textMuted }]}>
                        {item.label}
                      </Text>
                      <View
                        style={[
                          styles.statusChipMini,
                          {
                            backgroundColor: item.enabled
                              ? tokens.successTintBg
                              : isDark
                                ? tokens.surfaceCard
                                : "rgba(229,231,245,0.65)",
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 10.5,
                            fontWeight: "600",
                            color: item.enabled ? tokens.successTintText : tokens.textMuted,
                          }}
                        >
                          {item.enabled ? "Enabled" : "Disabled"}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>

              {/* Section 6: Publishing Info Banner */}
              <View
                style={[
                  styles.infoBannerCard,
                  {
                    backgroundColor: tokens.blueTintBg,
                    borderColor: isDark ? "rgba(96,165,250,0.35)" : tokens.blueTintBg,
                  },
                ]}
              >
                <Info size={20} color={tokens.electricBlue} style={{ marginTop: 1 }} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.settingTitle, { color: tokens.textPrimary }]}>
                    What happens after publishing?
                  </Text>
                  <Text style={[styles.settingSub, { color: tokens.textMuted, marginTop: 2 }]}>
                    The exam will be activated and visible to students as per the scheduled date and time.
                  </Text>
                </View>
              </View>
            </>
          ) : null}

          {/* Bottom Action Bar */}
          <View style={styles.bottomActionGrid}>
            {step === 1 ? (
              <AnimatedScaleTile
                onPress={() => void handlePersistExam("DRAFT")}
                disabled={savingStatus !== "idle"}
                accessibilityLabel="Save as Draft"
                style={[
                  styles.draftOutlineBtn,
                  {
                    backgroundColor: surfaceCardBg,
                    borderColor: isDark ? tokens.primary : "rgba(112,40,228,0.35)",
                    opacity: savingStatus !== "idle" ? 0.65 : 1,
                  },
                ]}
              >
                <Save size={18} color={tokens.primary} />
                <Text style={[styles.draftBtnText, { color: tokens.primary }]} numberOfLines={1}>
                  {savingStatus === "draft" ? "Saving..." : "Save as Draft"}
                </Text>
              </AnimatedScaleTile>
            ) : (
              <AnimatedScaleTile
                onPress={() => setStep((step - 1) as WizardStep)}
                accessibilityLabel={
                  step === 2
                    ? "Previous: Details"
                    : step === 3
                      ? "Previous: Questions"
                      : "Previous: Instructions"
                }
                style={[
                  styles.draftOutlineBtn,
                  {
                    backgroundColor: surfaceCardBg,
                    borderColor: isDark ? tokens.primary : "rgba(112,40,228,0.35)",
                  },
                ]}
              >
                <ArrowLeft size={18} color={tokens.primary} />
                <Text style={[styles.draftBtnText, { color: tokens.primary }]} numberOfLines={1}>
                  {step === 2
                    ? "Previous: Details"
                    : step === 3
                      ? "Previous: Questions"
                      : "Previous: Instructions"}
                </Text>
              </AnimatedScaleTile>
            )}

            {step < 4 ? (
              <AnimatedScaleTile
                onPress={() => goToStep((step + 1) as WizardStep)}
                accessibilityLabel={
                  step === 1
                    ? "Next: Question Setup"
                    : step === 2
                      ? "Next: Instructions"
                      : "Next: Review & Publish"
                }
                style={{ flex: 1 }}
              >
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.nextGradBtn}
                >
                  <Text style={styles.nextBtnText} numberOfLines={1}>
                    {step === 1
                      ? "Next: Question Setup"
                      : step === 2
                        ? "Next: Instructions"
                        : "Next: Review & Publish"}
                  </Text>
                  <ArrowRight size={18} color="#FFFFFF" />
                </LinearGradient>
              </AnimatedScaleTile>
            ) : (
              <AnimatedScaleTile
                onPress={() => setPublishConfirmOpen(true)}
                disabled={savingStatus !== "idle"}
                accessibilityLabel="Publish Exam"
                style={{ flex: 1 }}
              >
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.nextGradBtn, { opacity: savingStatus !== "idle" ? 0.65 : 1 }]}
                >
                  <Send size={17} color="#FFFFFF" />
                  <Text style={styles.nextBtnText} numberOfLines={1}>
                    {savingStatus === "publish" ? "Publishing..." : "Publish Exam"}
                  </Text>
                </LinearGradient>
              </AnimatedScaleTile>
            )}
          </View>

          {step >= 2 ? (
            <Pressable
              onPress={() => void handlePersistExam("DRAFT")}
              disabled={savingStatus !== "idle"}
              style={[styles.inlineDraftLink, webNoOutline]}
            >
              <Save size={14} color={tokens.primary} />
              <Text style={{ fontSize: 12.5, fontWeight: "600", color: tokens.primary }}>
                {savingStatus === "draft" ? "Saving draft..." : "Save current progress as Draft"}
              </Text>
            </Pressable>
          ) : null}
        </Animated.View>
      </View>

      {/* Dropdown / Picker Modal */}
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
                {pickerModal === "examType"
                  ? "Select Exam Type"
                  : pickerModal === "class"
                    ? "Select Class & Section"
                    : pickerModal === "subject"
                      ? "Select Subject"
                      : pickerModal === "grading"
                        ? "Grading System"
                        : pickerModal === "startTime"
                          ? "Select Start Time"
                          : pickerModal === "endTime"
                            ? "Select End Time"
                            : pickerModal === "displayTime"
                              ? "Select Display Time"
                              : pickerModal === "language"
                                ? "Select Language"
                                : "Import from Question Bank"}
              </Text>
              <Pressable onPress={() => setPickerModal(null)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 8 }}>
              {pickerModal === "examType"
                ? EXAM_TYPE_OPTIONS.map((opt) => {
                    const active = opt === examType;
                    return (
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
                          {opt}
                        </Text>
                        {active ? <Check size={16} color={tokens.primary} /> : null}
                      </Pressable>
                    );
                  })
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
                ? subjectOptions.map((sub) => {
                    const active = sub === subjectName;
                    return (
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

              {pickerModal === "grading"
                ? GRADING_OPTIONS.map((g) => {
                    const active = g === gradingSystem;
                    return (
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
                          {g}
                        </Text>
                        {active ? <Check size={16} color={tokens.primary} /> : null}
                      </Pressable>
                    );
                  })
                : null}

              {pickerModal === "startTime" || pickerModal === "endTime"
                ? TIME_SLOTS.map((slot) => {
                    const active =
                      pickerModal === "startTime" ? slot === startTime : slot === endTime;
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

              {pickerModal === "displayTime"
                ? DISPLAY_TIME_OPTIONS.map((dt) => {
                    const active = dt === instructionDisplayTime;
                    return (
                      <Pressable
                        key={dt}
                        onPress={() => {
                          setInstructionDisplayTime(dt);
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
                            color: active ? tokens.primary : tokens.textPrimary,
                          }}
                        >
                          {dt}
                        </Text>
                        {active ? <Check size={16} color={tokens.primary} /> : null}
                      </Pressable>
                    );
                  })
                : null}

              {pickerModal === "language"
                ? EXAM_LANGUAGE_OPTIONS.map((lang) => {
                    const active = lang === examLanguage;
                    return (
                      <Pressable
                        key={lang}
                        onPress={() => {
                          setExamLanguage(lang);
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
                            color: active ? tokens.primary : tokens.textPrimary,
                          }}
                        >
                          {lang}
                        </Text>
                        {active ? <Check size={16} color={tokens.primary} /> : null}
                      </Pressable>
                    );
                  })
                : null}

              {pickerModal === "qbank" ? (
                <View style={{ gap: 8 }}>
                  <View
                    style={[
                      styles.searchBarWrap,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Search size={15} color={tokens.textMuted} />
                    <TextInput
                      value={qBankSearch}
                      onChangeText={setQBankSearch}
                      placeholder="Search saved question papers & mock exams..."
                      placeholderTextColor={tokens.textMuted}
                      style={[styles.searchBarInput, webNoOutline, { color: tokens.textPrimary }]}
                    />
                  </View>
                  {(() => {
                    const qFilter = qBankSearch.trim().toLowerCase();
                    const filteredBank = qFilter
                      ? questionBankPool.filter(
                          (item) =>
                            item.prompt.toLowerCase().includes(qFilter) ||
                            item.sourceTitle.toLowerCase().includes(qFilter),
                        )
                      : questionBankPool;
                    if (filteredBank.length === 0) {
                      return (
                        <Text style={{ fontSize: 13, color: tokens.textMuted, paddingVertical: 12 }}>
                          {questionBankPool.length === 0
                            ? "No saved questions in your Question Bank yet. Build a Question Paper or Mock Exam first."
                            : "No matching questions found in your Question Bank."}
                        </Text>
                      );
                    }
                    return filteredBank.map((item) => (
                      <Pressable
                        key={item.id}
                        onPress={() => {
                          handleImportQuestion(item);
                          setPickerModal(null);
                        }}
                        style={[
                          styles.pickerItem,
                          webNoOutline,
                          { backgroundColor: inputBg, borderColor: subtleBorder },
                        ]}
                      >
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primary }}>
                            {item.sourceTitle} · {item.questionType} · {item.marks}M
                          </Text>
                          <Text style={{ fontSize: 13, color: tokens.textPrimary }} numberOfLines={2}>
                            {item.prompt}
                          </Text>
                        </View>
                        <Plus size={16} color={tokens.primary} />
                      </Pressable>
                    ));
                  })()}
                </View>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Add / Edit Question Bottom Sheet Modal */}
      <Modal
        visible={questionModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setQuestionModalOpen(false)}
      >
        <View style={styles.bottomSheetOverlay}>
          <View
            style={[
              styles.bottomSheetCard,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            <View style={[styles.modalHead, { borderBottomWidth: 1, borderBottomColor: subtleBorder }]}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                {editingQId ? "Edit Question" : "Add Question"}
              </Text>
              <Pressable
                onPress={() => {
                  setQuestionModalOpen(false);
                  resetQuestionComposer();
                }}
                accessibilityLabel="Close"
                style={[styles.circleActionBtn, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
              >
                <X size={16} color={tokens.primary} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 10 }}>
              <View>
                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                  Question Text <Text style={{ color: tokens.pink }}>*</Text>
                </Text>
                <TextInput
                  value={draftQPrompt}
                  onChangeText={setDraftQPrompt}
                  placeholder="Enter question..."
                  placeholderTextColor={tokens.textMuted}
                  multiline
                  numberOfLines={3}
                  style={[
                    styles.multilineInput,
                    webNoOutline,
                    { backgroundColor: inputBg, borderColor: subtleBorder, color: tokens.textPrimary },
                  ]}
                />
              </View>

              <View>
                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Type</Text>
                <View style={styles.typePillRow}>
                  {QUESTION_TYPE_OPTIONS.map((opt) => {
                    const active = draftQType === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        onPress={() => setDraftQType(opt.value)}
                        style={[
                          styles.typePill,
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
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={styles.colHalf}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Marks <Text style={{ color: tokens.pink }}>*</Text>
                  </Text>
                  <TextInput
                    value={draftQMarks}
                    onChangeText={setDraftQMarks}
                    keyboardType="numeric"
                    placeholder="10"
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
                    Answer Key (optional)
                  </Text>
                  <TextInput
                    value={draftQCorrect}
                    onChangeText={setDraftQCorrect}
                    placeholder={
                      draftQType === "MCQ"
                        ? "Option A"
                        : draftQType === "TRUE_FALSE"
                          ? "True / False"
                          : "Expected answer"
                    }
                    placeholderTextColor={tokens.textMuted}
                    style={[
                      styles.textInput,
                      webNoOutline,
                      { backgroundColor: inputBg, borderColor: subtleBorder, color: tokens.textPrimary },
                    ]}
                  />
                </View>
              </View>

              {draftQType === "MCQ" ? (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    MCQ Options (optional)
                  </Text>
                  <View style={styles.twoColRow}>
                    {[0, 1].map((idx) => (
                      <TextInput
                        key={`modal-opt-${idx}`}
                        value={draftQOptions[idx] ?? ""}
                        onChangeText={(txt) =>
                          setDraftQOptions((prev) => {
                            const next = [...prev];
                            next[idx] = txt;
                            return next;
                          })
                        }
                        placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                        placeholderTextColor={tokens.textMuted}
                        style={[
                          styles.textInput,
                          styles.colHalf,
                          webNoOutline,
                          { backgroundColor: inputBg, borderColor: subtleBorder, color: tokens.textPrimary },
                        ]}
                      />
                    ))}
                  </View>
                  <View style={styles.twoColRow}>
                    {[2, 3].map((idx) => (
                      <TextInput
                        key={`modal-opt-${idx}`}
                        value={draftQOptions[idx] ?? ""}
                        onChangeText={(txt) =>
                          setDraftQOptions((prev) => {
                            const next = [...prev];
                            next[idx] = txt;
                            return next;
                          })
                        }
                        placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                        placeholderTextColor={tokens.textMuted}
                        style={[
                          styles.textInput,
                          styles.colHalf,
                          webNoOutline,
                          { backgroundColor: inputBg, borderColor: subtleBorder, color: tokens.textPrimary },
                        ]}
                      />
                    ))}
                  </View>
                </View>
              ) : null}

              <View style={{ marginTop: 4 }}>
                <PrimaryButton
                  label={editingQId ? "Save Changes" : "Add to Exam"}
                  onPress={handleAddOrUpdateQuestion}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Batch Import Questions Modal */}
      <Modal
        visible={importModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setImportModalOpen(false)}
      >
        <View style={styles.bottomSheetOverlay}>
          <View
            style={[
              styles.bottomSheetCard,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            <View style={[styles.modalHead, { borderBottomWidth: 1, borderBottomColor: subtleBorder }]}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Import Questions
              </Text>
              <Pressable
                onPress={() => setImportModalOpen(false)}
                accessibilityLabel="Close"
                style={[styles.circleActionBtn, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
              >
                <X size={16} color={tokens.primary} />
              </Pressable>
            </View>

            <Text style={[styles.settingSub, { color: tokens.textMuted }]}>
              Paste numbered questions (e.g. &quot;1. Solve 2x+5=15 (10 marks)&quot;), pipe format (prompt | MCQ | 5 | ans), or JSON array.
            </Text>

            <TextInput
              value={importText}
              onChangeText={setImportText}
              placeholder={"1. What is the value of x in 2x + 5 = 15? (10 marks)\n2. Factorize x² – 5x + 6 | SHORT | 15 | (x-2)(x-3)"}
              placeholderTextColor={tokens.textMuted}
              multiline
              numberOfLines={6}
              style={[
                styles.multilineInput,
                webNoOutline,
                {
                  minHeight: 130,
                  backgroundColor: inputBg,
                  borderColor: subtleBorder,
                  color: tokens.textPrimary,
                },
              ]}
            />

            <PrimaryButton
              label="Parse & Add Questions"
              onPress={handleBatchImportText}
              icon={<FileUp size={16} color="#FFFFFF" />}
            />
          </View>
        </View>
      </Modal>

      {/* Smart AI Question Generator Modal */}
      <Modal
        visible={aiModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAiModalOpen(false)}
      >
        <View style={styles.bottomSheetOverlay}>
          <View
            style={[
              styles.bottomSheetCard,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            <View style={[styles.modalHead, { borderBottomWidth: 1, borderBottomColor: subtleBorder }]}>
              <View style={styles.rowCenter}>
                <Sparkles size={18} color={tokens.primary} />
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  AI Question Generator
                </Text>
              </View>
              <Pressable
                onPress={() => setAiModalOpen(false)}
                accessibilityLabel="Close"
                style={[styles.circleActionBtn, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
              >
                <X size={16} color={tokens.primary} />
              </Pressable>
            </View>

            <Text style={[styles.settingSub, { color: tokens.textMuted }]}>
              Auto-generate editable draft questions for {subjectName || "your subject"} ({selectedClassOption?.label ?? "assigned class"}).
            </Text>

            <View>
              <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Chapter / Topic</Text>
              <TextInput
                value={aiTopic}
                onChangeText={setAiTopic}
                placeholder={`e.g. Linear Equations in ${subjectName || "Mathematics"}`}
                placeholderTextColor={tokens.textMuted}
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
                  Question Count (1–10)
                </Text>
                <TextInput
                  value={aiCountText}
                  onChangeText={setAiCountText}
                  keyboardType="numeric"
                  placeholder="3"
                  placeholderTextColor={tokens.textMuted}
                  style={[
                    styles.textInput,
                    webNoOutline,
                    { backgroundColor: inputBg, borderColor: subtleBorder, color: tokens.textPrimary },
                  ]}
                />
              </View>
              <View style={styles.colHalf}>
                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Primary Format</Text>
                <View style={styles.typePillRow}>
                  {(["MCQ", "SHORT", "LONG"] as TeacherQuestionType[]).map((qt) => {
                    const active = aiType === qt;
                    return (
                      <Pressable
                        key={`ai-${qt}`}
                        onPress={() => setAiType(qt)}
                        style={[
                          styles.typePill,
                          webNoOutline,
                          {
                            paddingHorizontal: 9,
                            paddingVertical: 5,
                            backgroundColor: active ? tokens.primary : inputBg,
                            borderColor: active ? tokens.primary : subtleBorder,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: "600",
                            color: active ? "#FFFFFF" : tokens.textPrimary,
                          }}
                        >
                          {qt}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>

            <PrimaryButton
              label="Generate Draft Questions"
              onPress={handleAiGenerateQuestions}
              icon={<Sparkles size={16} color="#FFFFFF" />}
            />
          </View>
        </View>
      </Modal>

      {/* Publish Confirmation Dialog Modal */}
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
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder, maxWidth: 350 },
            ]}
          >
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Publish Exam?</Text>
            <Text style={{ fontSize: 13, color: tokens.textMuted, lineHeight: 19 }}>
              Publish &quot;{examName.trim() || "Untitled Exam"}&quot; (
              {selectedClassOption?.label ?? "Class"} • {subjectName || "Subject"}) for{" "}
              {formatDisplayDate(scheduledDate)}?
            </Text>
            <View style={[styles.rowGap, { marginTop: 6 }]}>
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
                    Publish
                  </Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Published Confirmation Modal */}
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
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder, alignItems: "center" },
            ]}
          >
            <View style={[styles.successCircle, { backgroundColor: tokens.successTintBg }]}>
              <CheckCircle2 size={32} color={tokens.success} />
            </View>
            <Text style={[styles.cardTitle, { color: tokens.textPrimary, textAlign: "center" }]}>
              Exam Published!
            </Text>
            <Text style={{ fontSize: 13, color: tokens.textMuted, textAlign: "center" }}>
              {publishedResult?.title} ({publishedResult?.className} – {publishedResult?.sectionName}) is now live in your Exams workspace.
            </Text>

            <View style={[styles.rowGap, { width: "100%", marginTop: 8 }]}>
              <Pressable
                onPress={() => {
                  setPublishedResult(null);
                  router.replace("/(driver)/teacher-exams" as Href);
                }}
                style={[
                  styles.draftOutlineBtn,
                  webNoOutline,
                  { flex: 1, backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <ArrowLeft size={16} color={tokens.textPrimary} />
                <Text style={{ fontWeight: "700", color: tokens.textPrimary }}>Exams Home</Text>
              </Pressable>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label="Enter Marks"
                  onPress={() => {
                    setPublishedResult(null);
                    router.replace("/(driver)/teacher-marks?tab=mock" as Href);
                  }}
                  icon={<Copy size={15} color="#FFFFFF" />}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Lightweight Feedback Toast */}
      {toast ? (
        <View
          pointerEvents="none"
          style={[
            styles.toastPill,
            { backgroundColor: toast.ok ? (isDark ? "#1E1B3A" : "#17172E") : tokens.pinkTintText },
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
    borderRadius: RADII.hero,
    borderWidth: 1,
    padding: 6,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  stepperScroll: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  stepPillActive: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  stepCircleActive: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  stepLabelActive: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  stepPillInactive: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  stepCircleInactive: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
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
  stepLabelCompleted: {
    fontSize: 12,
    fontWeight: "600",
  },
  stepNumText: {
    fontSize: 11,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  stepLabelInactive: {
    fontSize: 12,
    fontWeight: "600",
  },
  elevatedCard: {
    borderRadius: RADII.hero,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.md,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  twoColRow: {
    flexDirection: "row",
    gap: 10,
  },
  threeColRow: {
    flexDirection: "row",
    gap: 8,
  },
  colHalf: {
    flex: 1,
    minWidth: 0,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 4,
  },
  textInput: {
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 13,
    fontWeight: "500",
  },
  multilineInput: {
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: "500",
    textAlignVertical: "top",
    minHeight: 82,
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
  selectBtnText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
  },
  quickDateRow: {
    flexDirection: "row",
    gap: 6,
    marginTop: 6,
  },
  miniDateChip: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  durationPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  durationText: {
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  timeInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  clockChipBtn: {
    width: 32,
    height: 36,
    borderRadius: RADII.input,
    alignItems: "center",
    justifyContent: "center",
  },
  validationErr: {
    fontSize: 12,
    fontWeight: "600",
    marginTop: -4,
  },
  modeGrid: {
    flexDirection: "row",
    gap: 8,
    alignItems: "stretch",
  },
  modeCard: {
    borderRadius: RADII.card,
    justifyContent: "space-between",
    minHeight: 84,
    gap: 6,
  },
  modeCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  radioOuter: {
    width: 15,
    height: 15,
    borderRadius: 8,
  },
  modeTitle: {
    fontWeight: "700",
    lineHeight: 16,
  },
  modeSub: {
    fontWeight: "500",
    marginTop: 2,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 10,
  },
  settingLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  settingIconBox: {
    width: 36,
    height: 36,
    borderRadius: RADII.input,
    alignItems: "center",
    justifyContent: "center",
  },
  settingTitle: {
    fontSize: 13,
    fontWeight: "600",
  },
  settingSub: {
    fontSize: 12,
    fontWeight: "500",
  },
  switchHit: {
    padding: 2,
  },
  switchTrack: {
    width: 48,
    height: 28,
    borderRadius: 14,
    padding: 2,
    justifyContent: "center",
  },
  switchKnob: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    shadowColor: "#000000",
    shadowOpacity: 0.16,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  bottomActionGrid: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 4,
  },
  draftOutlineBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: RADII.hero,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 13,
  },
  draftBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
  nextGradBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: RADII.hero,
    paddingHorizontal: 12,
    paddingVertical: 14,
    shadowColor: "#7028E4",
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  nextBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  budgetTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  rowCenter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  rowGap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  budgetBadge: {
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  importBankBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  importBankText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  typePillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  typePill: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  qCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  qBadge: {
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  iconMiniBtn: {
    padding: 4,
  },
  qPromptText: {
    fontSize: 13.5,
    fontWeight: "600",
    lineHeight: 19,
  },
  summaryBannerCard: {
    borderRadius: RADII.hero,
    borderWidth: 1,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.sm + 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    shadowColor: "#4920B8",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  summaryBannerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  summaryIconBox: {
    width: 40,
    height: 40,
    borderRadius: RADII.input,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryBadgesRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  summaryMetricChip: {
    borderRadius: RADII.input,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  summaryMetricText: {
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  setupTileGrid: {
    flexDirection: "row",
    gap: 6,
    alignItems: "stretch",
  },
  setupActionTile: {
    borderRadius: RADII.card,
    paddingHorizontal: 4,
    paddingVertical: 10,
    minHeight: 74,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  setupTileLabel: {
    fontWeight: "600",
    textAlign: "center",
    lineHeight: 14,
  },
  listCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  reorderPillBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  reorderHintRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
  },
  emptyQuestionsWrap: {
    alignItems: "center",
    paddingVertical: 20,
    paddingHorizontal: 12,
    gap: 4,
  },
  questionRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 11,
  },
  questionRowLeft: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  qIndexNum: {
    fontSize: 12.5,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    paddingTop: 1,
  },
  qRowPrompt: {
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 18,
  },
  qRowMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 5,
  },
  qTypeBadge: {
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  qTypeBadgeText: {
    fontSize: 11,
    fontWeight: "600",
  },
  qMarksMeta: {
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  questionRowActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  circleActionBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  statusStripGrid: {
    flexDirection: "row",
    gap: 6,
    alignItems: "stretch",
  },
  statusStripCard: {
    flex: 1,
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statusStripLabel: {
    fontSize: 11,
    fontWeight: "500",
    lineHeight: 14,
  },
  statusStripVal: {
    fontSize: 14,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    lineHeight: 18,
  },
  statusStripStatus: {
    fontSize: 12.5,
    fontWeight: "700",
    lineHeight: 17,
  },
  inlineDraftLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 6,
  },
  searchBarWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  searchBarInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
  },
  bottomSheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,12,32,0.5)",
    justifyContent: "flex-end",
  },
  bottomSheetCard: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    borderTopLeftRadius: RADII.hero,
    borderTopRightRadius: RADII.hero,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  presetWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  presetChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  rteContainer: {
    borderRadius: RADII.card,
    borderWidth: 1,
    overflow: "hidden",
  },
  rteToolbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  rteToolBtn: {
    width: 30,
    height: 30,
    borderRadius: RADII.input,
    alignItems: "center",
    justifyContent: "center",
  },
  rteTextInput: {
    minHeight: 112,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 19,
    textAlignVertical: "top",
  },
  rteFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingBottom: 8,
    gap: 8,
  },
  miniPresetChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  charCountText: {
    fontSize: 11.5,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  labelRowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  reviewGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  reviewBox: {
    width: "48%",
    flexGrow: 1,
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 10,
    gap: 3,
  },
  reviewLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  reviewVal: {
    fontSize: 13,
    fontWeight: "700",
  },
  reviewSub: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  summaryStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: RADII.card,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  reviewHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  reviewIconBox: {
    width: 44,
    height: 44,
    borderRadius: RADII.input,
    alignItems: "center",
    justifyContent: "center",
  },
  readyBadgePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  scheduleStripBox: {
    flexDirection: "row",
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 10,
    gap: 6,
  },
  scheduleCol: {
    flex: 1,
    minWidth: 0,
  },
  reviewMetaLabel: {
    fontSize: 11,
    fontWeight: "500",
    lineHeight: 14,
  },
  reviewMetaVal: {
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    marginTop: 2,
  },
  fourMetricGrid: {
    flexDirection: "row",
    gap: 6,
    alignItems: "stretch",
  },
  fourMetricBox: {
    flex: 1,
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  fourMetricVal: {
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    marginTop: 2,
  },
  editRightRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  inlineEditLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  qTableHead: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
  },
  qTableHeadText: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  qTableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
  },
  qTableCell: {
    fontSize: 12.5,
    fontWeight: "500",
  },
  tabularText: {
    fontVariant: ["tabular-nums"],
  },
  qTableTotalRow: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADII.input,
    paddingHorizontal: 8,
    paddingVertical: 8,
    marginTop: 2,
  },
  qTableTotalText: {
    fontSize: 13,
    fontWeight: "700",
  },
  guidelineBox: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 9,
  },
  statusChipMini: {
    borderRadius: RADII.pill,
    paddingHorizontal: 7,
    paddingVertical: 3,
    marginTop: 5,
  },
  infoBannerCard: {
    borderRadius: RADII.hero,
    borderWidth: 1,
    padding: SPACING.md,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  dialogCancelBtn: {
    flex: 1,
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  dialogConfirmBtn: {
    borderRadius: RADII.input,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  warnBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADII.card,
    padding: 10,
  },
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
    maxWidth: 460,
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
    paddingVertical: 11,
    gap: 8,
  },
  successCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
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
  toastText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
});
