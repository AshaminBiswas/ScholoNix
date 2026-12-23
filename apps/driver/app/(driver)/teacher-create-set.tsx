import React, { useEffect, useMemo, useState } from "react";
import {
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
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import Svg, { Circle } from "react-native-svg";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Award,
  BookOpen,
  Check,
  ChevronDown,
  Edit3,
  FileText,
  GraduationCap,
  GripVertical,
  Layers,
  Plus,
  PlusSquare,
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
  type TeacherQuestionPaperItem,
  type TeacherQuestionSetType,
  type TeacherQuestionType,
} from "@scholonix/mobile-shared";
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

interface SetQuestionDraft {
  uid: string;
  sourceQuestionBankId?: string | null;
  prompt: string;
  questionType: TeacherQuestionType;
  className: string;
  subjectName: string;
  marks: number;
  options?: string[];
  answerKey?: string | null;
  checked: boolean;
}

interface BankCandidate {
  key: string;
  sourceQuestionBankId?: string | null;
  prompt: string;
  questionType: TeacherQuestionType;
  className: string;
  sectionName: string;
  subjectName: string;
  marks: number;
  options?: string[];
  answerKey?: string | null;
  sourceLabel: string;
}

const ACTIVE_GRADIENT: readonly [string, string, string] = ["#A52BFF", "#6815F5", "#1535D9"];
const SET_TYPES: TeacherQuestionSetType[] = [
  "Practice Set",
  "Mock Test",
  "Assignment",
  "Revision Set",
];
const DONUT_RADIUS = 14;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function formatClassLabel(className: string, sectionName?: string | null): string {
  const sec = sectionName?.trim() || "A";
  return /^class\b/i.test(className) ? `${className} – ${sec}` : `Class ${className} – ${sec}`;
}

function shortClassName(className: string): string {
  return /^class\b/i.test(className) ? className : `Class ${className}`;
}

function makeUid(): string {
  return `sq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function getBucket(qt: TeacherQuestionType): "mcq" | "short" | "long" | "other" {
  if (qt === "MCQ") return "mcq";
  if (qt === "SHORT") return "short";
  if (qt === "LONG") return "long";
  return "other";
}

function formatTypeLabel(qt: TeacherQuestionType): string {
  switch (qt) {
    case "MCQ":
      return "MCQ";
    case "SHORT":
      return "Short";
    case "LONG":
      return "Long";
    case "TRUE_FALSE":
      return "True / False";
    case "FILL_BLANK":
      return "Fill Blank";
    case "NUMERICAL":
      return "Numerical";
    default:
      return qt;
  }
}

export default function TeacherCreateSetScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const isDark = mode === "dark";
  const { width } = useWindowDimensions();
  const contentMaxWidth = width >= 900 ? 760 : width >= 640 ? 600 : 480;

  const params = useLocalSearchParams<{
    paperId?: string;
    preselectIds?: string;
  }>();
  const editingPaperId = typeof params.paperId === "string" ? params.paperId.trim() : "";
  const preselectIdsParam =
    typeof params.preselectIds === "string" ? params.preselectIds.trim() : "";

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

  // Set Details State
  const [hydratedSourceKey, setHydratedSourceKey] = useState<string>("");
  const [setName, setSetName] = useState("");
  const [setType, setSetType] = useState<TeacherQuestionSetType>("Practice Set");
  const [totalMarksText, setTotalMarksText] = useState("50");
  const [marksManuallyEdited, setMarksManuallyEdited] = useState(false);
  const [classKey, setClassKey] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [description, setDescription] = useState("");

  // Selected Questions State
  const [selectedQuestions, setSelectedQuestions] = useState<SetQuestionDraft[]>([]);
  const [reorderMode, setReorderMode] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  // Modals & Validation
  const [pickerModal, setPickerModal] = useState<null | "setType" | "class" | "subject">(null);
  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const [bankSearch, setBankSearch] = useState("");
  const [bankTypeFilter, setBankTypeFilter] = useState<"all" | "mcq" | "short" | "long" | "other">(
    "all",
  );
  const [bankCheckedKeys, setBankCheckedKeys] = useState<Set<string>>(new Set());

  const [quickEditDraft, setQuickEditDraft] = useState<{
    uid: string;
    prompt: string;
    marksText: string;
  } | null>(null);

  const [unsavedModalOpen, setUnsavedModalOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [selectedError, setSelectedError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const showToast = (text: string, ok = true) => {
    setToast({ ok, text });
  };

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(id);
  }, [toast]);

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
        if (
          a.subjectName &&
          a.subjectName.toLowerCase() !== "class teacher" &&
          !existing.subjects.includes(a.subjectName)
        ) {
          existing.subjects.push(a.subjectName);
        }
      } else {
        map.set(key, {
          key,
          className: a.className,
          sectionName: sec,
          label: formatClassLabel(a.className, sec),
          subjects:
            a.subjectName && a.subjectName.toLowerCase() !== "class teacher"
              ? [a.subjectName]
              : [],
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
    for (const qb of portal?.questionBankItems ?? []) {
      const sec = qb.sectionName?.trim() || "A";
      const key = `${qb.className}::${sec}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          className: qb.className,
          sectionName: sec,
          label: formatClassLabel(qb.className, sec),
          subjects: qb.subjectName ? [qb.subjectName] : [],
        });
      }
    }
    if (map.size === 0) {
      map.set("Class IX::A", {
        key: "Class IX::A",
        className: "Class IX",
        sectionName: "A",
        label: "Class IX – A",
        subjects: ["Mathematics", "Science", "Physics"],
      });
    }
    return Array.from(map.values());
  }, [portal?.classAssignments, portal?.questionBankItems, portal?.rosterStudents]);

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
    for (const qb of portal?.questionBankItems ?? []) {
      if (qb.subjectName) set.add(qb.subjectName);
    }
    if (subjectName && !set.has(subjectName)) set.add(subjectName);
    if (set.size === 0) return ["Mathematics", "Science", "Physics"];
    return Array.from(set);
  }, [portal?.classAssignments, portal?.questionBankItems, portal?.teacher?.subjects, subjectName]);

  // Unified pool of Question Bank + existing Paper/Mock questions for picker
  const bankPool = useMemo<BankCandidate[]>(() => {
    const list: BankCandidate[] = [];
    const seenPrompts = new Set<string>();

    for (const qb of portal?.questionBankItems ?? []) {
      if (qb.category === "archived") continue;
      list.push({
        key: `qb:${qb.id}`,
        sourceQuestionBankId: qb.id,
        prompt: qb.prompt,
        questionType: qb.questionType,
        className: qb.className,
        sectionName: qb.sectionName || "A",
        subjectName: qb.subjectName,
        marks: qb.marks,
        options: qb.options,
        answerKey: qb.answerKey ?? null,
        sourceLabel: `${qb.difficulty} · Question Bank`,
      });
      seenPrompts.add(qb.prompt.trim().toLowerCase());
    }

    for (const qp of portal?.questionPapers ?? []) {
      for (const sec of qp.sections ?? []) {
        for (const q of sec.questions ?? []) {
          const norm = q.prompt.trim().toLowerCase();
          if (seenPrompts.has(norm)) continue;
          seenPrompts.add(norm);
          list.push({
            key: `qp:${qp.id}:${q.id}`,
            sourceQuestionBankId: q.sourceQuestionBankId ?? null,
            prompt: q.prompt,
            questionType: q.questionType,
            className: qp.className,
            sectionName: qp.sectionName || "A",
            subjectName: qp.subjectName,
            marks: q.marks,
            options: q.options,
            answerKey: q.answerKey ?? null,
            sourceLabel: qp.title,
          });
        }
      }
    }

    for (const mx of portal?.mockExams ?? []) {
      for (const q of mx.questions ?? []) {
        const norm = q.prompt.trim().toLowerCase();
        if (seenPrompts.has(norm)) continue;
        seenPrompts.add(norm);
        list.push({
          key: `mx:${mx.id}:${q.id}`,
          sourceQuestionBankId: null,
          prompt: q.prompt,
          questionType: q.questionType,
          className: mx.className,
          sectionName: mx.sectionName || "A",
          subjectName: mx.subjectName,
          marks: q.marks,
          options: q.options,
          answerKey: q.correctAnswer ?? null,
          sourceLabel: mx.title,
        });
      }
    }

    return list;
  }, [portal?.mockExams, portal?.questionBankItems, portal?.questionPapers]);

  // Default Class / Subject initialization
  useEffect(() => {
    if (classOptions.length > 0 && !classKey) {
      const first = classOptions[0]!;
      setClassKey(first.key);
      if (!subjectName) {
        setSubjectName(first.subjects[0] || subjectOptions[0] || "Mathematics");
      }
    }
  }, [classKey, classOptions, subjectName, subjectOptions]);

  // Hydrate when editing existing paperId or receiving preselectIds from Question Bank
  useEffect(() => {
    const sourceKey = `${editingPaperId}::${preselectIdsParam}::${portal?.questionPapers?.length ?? 0}::${portal?.questionBankItems?.length ?? 0}`;
    if (hydratedSourceKey === sourceKey) return;

    if (editingPaperId && portal?.questionPapers) {
      const targetPaper: TeacherQuestionPaperItem | undefined = portal.questionPapers.find(
        (p) => p.id === editingPaperId,
      );
      if (targetPaper) {
        setSetName(targetPaper.title);
        const mappedSetType = SET_TYPES.includes(targetPaper.setType as TeacherQuestionSetType)
          ? (targetPaper.setType as TeacherQuestionSetType)
          : SET_TYPES.includes(targetPaper.term as TeacherQuestionSetType)
            ? (targetPaper.term as TeacherQuestionSetType)
            : "Practice Set";
        setSetType(mappedSetType);
        setTotalMarksText(String(targetPaper.maxMarks || 50));
        setMarksManuallyEdited(true);
        const matchCls = classOptions.find(
          (c) =>
            c.className.toLowerCase() === targetPaper.className.toLowerCase() &&
            c.sectionName.toLowerCase() === (targetPaper.sectionName || "A").toLowerCase(),
        );
        if (matchCls) setClassKey(matchCls.key);
        setSubjectName(targetPaper.subjectName);
        setDescription(targetPaper.instructions ?? "");

        const hydratedRows: SetQuestionDraft[] = [];
        for (const sec of targetPaper.sections ?? []) {
          for (const q of sec.questions ?? []) {
            hydratedRows.push({
              uid: q.id || makeUid(),
              sourceQuestionBankId: q.sourceQuestionBankId ?? null,
              prompt: q.prompt,
              questionType: q.questionType,
              className: targetPaper.className,
              subjectName: targetPaper.subjectName,
              marks: q.marks,
              options: q.options,
              answerKey: q.answerKey ?? null,
              checked: true,
            });
          }
        }
        setSelectedQuestions(hydratedRows);
        setDirty(false);
        setHydratedSourceKey(sourceKey);
        return;
      }
    }

    if (preselectIdsParam && bankPool.length > 0 && selectedQuestions.length === 0) {
      const ids = preselectIdsParam
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const matched: SetQuestionDraft[] = [];
      for (const rawId of ids) {
        const candidate = bankPool.find(
          (b) =>
            b.sourceQuestionBankId === rawId ||
            b.key === rawId ||
            b.key === `qb:${rawId}`,
        );
        if (candidate) {
          matched.push({
            uid: makeUid(),
            sourceQuestionBankId: candidate.sourceQuestionBankId ?? null,
            prompt: candidate.prompt,
            questionType: candidate.questionType,
            className: candidate.className,
            subjectName: candidate.subjectName,
            marks: candidate.marks,
            options: candidate.options,
            answerKey: candidate.answerKey ?? null,
            checked: true,
          });
        }
      }
      if (matched.length > 0) {
        setSelectedQuestions(matched);
        const sum = matched.reduce((acc, q) => acc + Number(q.marks || 0), 0);
        if (!marksManuallyEdited && sum > 0) {
          setTotalMarksText(String(sum));
        }
        if (matched[0]?.subjectName) setSubjectName(matched[0].subjectName);
        setDirty(true);
      }
      setHydratedSourceKey(sourceKey);
      return;
    }

    if (portal && !editingPaperId && !preselectIdsParam) {
      setHydratedSourceKey(sourceKey);
    }
  }, [
    bankPool,
    classOptions,
    editingPaperId,
    hydratedSourceKey,
    marksManuallyEdited,
    portal,
    preselectIdsParam,
    selectedQuestions.length,
  ]);

  const selectedClassOption =
    classOptions.find((c) => c.key === classKey) ?? classOptions[0] ?? null;

  // Live Distribution Stats & Donut Calculations
  const distribution = useMemo(() => {
    const counts = { mcq: 0, short: 0, long: 0, other: 0 };
    const marks = { mcq: 0, short: 0, long: 0, other: 0 };
    let totalMarksSum = 0;

    for (const q of selectedQuestions) {
      const m = Number(q.marks) || 0;
      totalMarksSum += m;
      const bucket = getBucket(q.questionType);
      counts[bucket] += 1;
      marks[bucket] += m;
    }

    const totalCount = selectedQuestions.length;
    const len = (n: number) =>
      totalCount > 0 ? (n / totalCount) * DONUT_CIRCUMFERENCE : 0;

    const mcqLen = len(counts.mcq);
    const shortLen = len(counts.short);
    const longLen = len(counts.long);
    const otherLen = len(counts.other);

    return {
      counts,
      marks,
      totalCount,
      totalMarksSum,
      segments: [
        { key: "mcq", len: mcqLen, offset: 0, color: tokens.primary },
        { key: "short", len: shortLen, offset: -mcqLen, color: tokens.electricBlue },
        { key: "long", len: longLen, offset: -(mcqLen + shortLen), color: tokens.warning },
        {
          key: "other",
          len: otherLen,
          offset: -(mcqLen + shortLen + longLen),
          color: tokens.success,
        },
      ],
    };
  }, [selectedQuestions, tokens.electricBlue, tokens.primary, tokens.success, tokens.warning]);

  // Filtered Bank Picker candidates
  const filteredBankPool = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    return bankPool.filter((item) => {
      if (bankTypeFilter !== "all" && getBucket(item.questionType) !== bankTypeFilter) {
        return false;
      }
      if (q) {
        const hay =
          `${item.prompt} ${item.subjectName} ${item.className} ${item.sourceLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bankPool, bankSearch, bankTypeFilter]);

  const allSelectedChecked =
    selectedQuestions.length > 0 && selectedQuestions.every((q) => q.checked);

  const toggleSelectAll = () => {
    const nextVal = !allSelectedChecked;
    setSelectedQuestions((prev) => prev.map((q) => ({ ...q, checked: nextVal })));
  };

  const toggleQuestionChecked = (uid: string) => {
    setSelectedQuestions((prev) =>
      prev.map((q) => (q.uid === uid ? { ...q, checked: !q.checked } : q)),
    );
  };

  const handleRemoveChecked = () => {
    const checkedCount = selectedQuestions.filter((q) => q.checked).length;
    if (checkedCount === 0) {
      showToast("Select at least one question to remove", false);
      return;
    }
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setSelectedQuestions((prev) => {
      const next = prev.filter((q) => !q.checked);
      if (!marksManuallyEdited) {
        const nextSum = next.reduce((acc, q) => acc + Number(q.marks || 0), 0);
        if (nextSum > 0) setTotalMarksText(String(nextSum));
      }
      return next;
    });
    setDirty(true);
    setSelectedError(null);
    showToast(`Removed ${checkedCount} question(s)`);
  };

  const moveQuestion = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= selectedQuestions.length || fromIndex === toIndex) return;
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setSelectedQuestions((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      if (moved) next.splice(toIndex, 0, moved);
      return next;
    });
    setDirty(true);
    showToast("Questions reordered");
  };

  const openBankPicker = () => {
    setBankCheckedKeys(new Set());
    setBankSearch("");
    setBankTypeFilter("all");
    setBankPickerOpen(true);
  };

  const handleConfirmAddFromBank = () => {
    if (bankCheckedKeys.size === 0) {
      showToast("Select at least one question", false);
      return;
    }
    const existingBankIds = new Set(
      selectedQuestions
        .map((q) => q.sourceQuestionBankId)
        .filter((id): id is string => Boolean(id)),
    );
    const additions: SetQuestionDraft[] = [];
    for (const key of bankCheckedKeys) {
      const cand = bankPool.find((b) => b.key === key);
      if (!cand) continue;
      if (cand.sourceQuestionBankId && existingBankIds.has(cand.sourceQuestionBankId)) {
        continue;
      }
      additions.push({
        uid: makeUid(),
        sourceQuestionBankId: cand.sourceQuestionBankId ?? null,
        prompt: cand.prompt,
        questionType: cand.questionType,
        className: cand.className,
        subjectName: cand.subjectName,
        marks: cand.marks,
        options: cand.options,
        answerKey: cand.answerKey ?? null,
        checked: true,
      });
    }
    if (additions.length === 0) {
      showToast("Selected questions are already in this set", false);
      setBankPickerOpen(false);
      return;
    }
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setSelectedQuestions((prev) => {
      const next = [...prev, ...additions];
      const nextSum = next.reduce((acc, q) => acc + Number(q.marks || 0), 0);
      if (!marksManuallyEdited || nextSum > (Number(totalMarksText) || 0)) {
        setTotalMarksText(String(nextSum));
      }
      return next;
    });
    setDirty(true);
    setSelectedError(null);
    setBankPickerOpen(false);
    showToast(`Added ${additions.length} question(s) to set`);
  };

  const handleEditQuestionRow = (row: SetQuestionDraft) => {
    if (row.sourceQuestionBankId) {
      router.push(
        `/(driver)/teacher-add-question?questionId=${encodeURIComponent(row.sourceQuestionBankId)}` as Href,
      );
      return;
    }
    setQuickEditDraft({
      uid: row.uid,
      prompt: row.prompt,
      marksText: String(row.marks),
    });
  };

  const handleSaveQuickEdit = () => {
    if (!quickEditDraft) return;
    const cleanPrompt = quickEditDraft.prompt.trim();
    if (cleanPrompt.length < 2) {
      showToast("Question statement must be at least 2 characters.", false);
      return;
    }
    const parsedMarks = Math.max(1, Math.min(200, Number(quickEditDraft.marksText) || 5));
    setSelectedQuestions((prev) => {
      const next = prev.map((q) =>
        q.uid === quickEditDraft.uid ? { ...q, prompt: cleanPrompt, marks: parsedMarks } : q,
      );
      const nextSum = next.reduce((acc, q) => acc + Number(q.marks || 0), 0);
      if (!marksManuallyEdited || nextSum > (Number(totalMarksText) || 0)) {
        setTotalMarksText(String(nextSum));
      }
      return next;
    });
    setQuickEditDraft(null);
    setDirty(true);
    showToast("Question updated in set");
  };

  const handleBackOrCancel = () => {
    if (dirty && !saving) {
      setUnsavedModalOpen(true);
      return;
    }
    router.push("/(driver)/teacher-question-bank" as Href);
  };

  const handleSubmitSet = async () => {
    setDetailsError(null);
    setSelectedError(null);

    const cleanName = setName.trim();
    const parsedTotalMarks = Math.round(Number(totalMarksText) || 0);
    if (cleanName.length < 2 || parsedTotalMarks <= 0) {
      setDetailsError("Set Name (min 2 chars) and positive Total Marks are required.");
      return;
    }
    if (!selectedClassOption) {
      setDetailsError("Select a Class and Subject before creating the set.");
      return;
    }
    if (selectedQuestions.length === 0) {
      setSelectedError("Please add at least one question to the set.");
      return;
    }
    if (distribution.totalMarksSum > parsedTotalMarks) {
      setDetailsError(
        `Question marks sum (${distribution.totalMarksSum}) exceeds Total Marks (${parsedTotalMarks}). Update Total Marks or tap Sync.`,
      );
      return;
    }

    setSaving(true);
    try {
      await sendTeacherAction(
        {
          action: "SAVE_QUESTION_PAPER",
          id: editingPaperId || null,
          title: cleanName,
          term: setType,
          setType,
          academicYear: "2026 – 2027",
          className: selectedClassOption.className,
          sectionName: selectedClassOption.sectionName,
          subjectName: subjectName.trim() || selectedClassOption.subjects[0] || "Mathematics",
          durationMinutes: 120,
          maxMarks: parsedTotalMarks,
          instructions: description.trim() || null,
          status: "FINALIZED",
          sections: [
            {
              title: "Section A",
              instructions: description.trim() || "All questions are compulsory.",
              questions: selectedQuestions.map((q) => ({
                sourceQuestionBankId: q.sourceQuestionBankId ?? null,
                prompt: q.prompt,
                questionType: q.questionType,
                marks: Math.max(1, Number(q.marks) || 5),
                options: q.options && q.options.length > 0 ? q.options : undefined,
                answerKey: q.answerKey ?? null,
              })),
            },
          ],
        },
        true,
      );

      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      setDirty(false);
      showToast(
        editingPaperId
          ? `Updated "${cleanName}"`
          : "Question Set created successfully",
      );
      setTimeout(() => {
        router.push("/(driver)/teacher-question-bank" as Href);
      }, 450);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSaving(false);
    }
  };

  const badgeColorsForType = (qt: TeacherQuestionType) => {
    const b = getBucket(qt);
    if (b === "mcq") return { bg: tokens.lavenderBg, fg: tokens.primary };
    if (b === "short") return { bg: tokens.blueTintBg, fg: tokens.blueTintText };
    if (b === "long") return { bg: tokens.warningTintBg, fg: tokens.warningTintText };
    return { bg: tokens.successTintBg, fg: tokens.successTintText };
  };

  const hero = (
    <TeacherPageHeroHeader
      title={editingPaperId ? "Edit Set" : "Create Set"}
      icon={<Layers size={22} color="#FFFFFF" />}
      onBack={handleBackOrCancel}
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
          {portalQuery.isError ? (
            <ErrorBanner
              message={
                portalQuery.error instanceof Error ? portalQuery.error.message : t("common.retry")
              }
              onRetry={() => void portalQuery.refetch()}
            />
          ) : null}

          {/* Card 1: Set Details */}
          <StaggeredSection index={0}>
            <View
              style={[
                styles.elevatedCard,
                { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
              ]}
            >
              <View style={[styles.cardHeader, { borderBottomColor: subtleBorder }]}>
                <FileText size={19} color={tokens.primary} />
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Set Details</Text>
              </View>

              <View>
                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                  Set Name <Text style={{ color: tokens.pinkTintText }}>*</Text>
                </Text>
                <TextInput
                  value={setName}
                  onChangeText={(txt) => {
                    setSetName(txt);
                    setDirty(true);
                    if (detailsError) setDetailsError(null);
                  }}
                  placeholder="Unit Test – Chapter 2 (Algebra)"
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
                    Set Type <Text style={{ color: tokens.pinkTintText }}>*</Text>
                  </Text>
                  <Pressable
                    onPress={() => setPickerModal("setType")}
                    accessibilityLabel="Select Set Type"
                    style={[
                      styles.selectBtn,
                      webNoOutline,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <GraduationCap size={15} color={tokens.primary} />
                    <Text style={[styles.selectText, { color: tokens.textPrimary }]} numberOfLines={1}>
                      {setType}
                    </Text>
                    <ChevronDown size={15} color={tokens.textMuted} />
                  </Pressable>
                </View>

                <View style={styles.colHalf}>
                  <View style={styles.labelWithAction}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary, marginBottom: 0 }]}>
                      Total Marks <Text style={{ color: tokens.pinkTintText }}>*</Text>
                    </Text>
                    {distribution.totalMarksSum > 0 &&
                    distribution.totalMarksSum !== (Number(totalMarksText) || 0) ? (
                      <Pressable
                        onPress={() => {
                          setTotalMarksText(String(distribution.totalMarksSum));
                          setMarksManuallyEdited(false);
                          setDirty(true);
                          setDetailsError(null);
                        }}
                        accessibilityLabel="Sync total marks with questions"
                        style={[
                          styles.syncChip,
                          webNoOutline,
                          { backgroundColor: tokens.lavenderBg },
                        ]}
                      >
                        <Text style={{ fontSize: 10.5, fontWeight: "700", color: tokens.primary }}>
                          Sync {distribution.totalMarksSum}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <View
                    style={[
                      styles.iconInputWrap,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Award size={15} color={tokens.primary} />
                    <TextInput
                      value={totalMarksText}
                      onChangeText={(txt) => {
                        setTotalMarksText(txt.replace(/[^0-9]/g, ""));
                        setMarksManuallyEdited(true);
                        setDirty(true);
                        if (detailsError) setDetailsError(null);
                      }}
                      keyboardType="numeric"
                      placeholder="50"
                      placeholderTextColor={tokens.textMuted}
                      style={[
                        styles.inlineNumInput,
                        webNoOutline,
                        { color: tokens.textPrimary },
                      ]}
                    />
                  </View>
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={styles.colHalf}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Class <Text style={{ color: tokens.pinkTintText }}>*</Text>
                  </Text>
                  <Pressable
                    onPress={() => setPickerModal("class")}
                    accessibilityLabel="Select Class"
                    style={[
                      styles.selectBtn,
                      webNoOutline,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Users size={15} color={tokens.primary} />
                    <Text style={[styles.selectText, { color: tokens.textPrimary }]} numberOfLines={1}>
                      {selectedClassOption?.label ?? "Select Class"}
                    </Text>
                    <ChevronDown size={15} color={tokens.textMuted} />
                  </Pressable>
                </View>

                <View style={styles.colHalf}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Subject <Text style={{ color: tokens.pinkTintText }}>*</Text>
                  </Text>
                  <Pressable
                    onPress={() => setPickerModal("subject")}
                    accessibilityLabel="Select Subject"
                    style={[
                      styles.selectBtn,
                      webNoOutline,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <BookOpen size={15} color={tokens.primary} />
                    <Text style={[styles.selectText, { color: tokens.textPrimary }]} numberOfLines={1}>
                      {subjectName || "Select Subject"}
                    </Text>
                    <ChevronDown size={15} color={tokens.textMuted} />
                  </Pressable>
                </View>
              </View>

              <View>
                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                  Description{" "}
                  <Text style={{ fontWeight: "500", color: tokens.textMuted }}>(Optional)</Text>
                </Text>
                <TextInput
                  value={description}
                  onChangeText={(txt) => {
                    setDescription(txt.slice(0, 250));
                    setDirty(true);
                  }}
                  multiline
                  numberOfLines={2}
                  maxLength={250}
                  placeholder="Practice questions from Chapter 2 – Algebra, including MCQ, short and long answer questions."
                  placeholderTextColor={tokens.textMuted}
                  style={[
                    styles.descTextarea,
                    webNoOutline,
                    { backgroundColor: inputBg, borderColor: subtleBorder, color: tokens.textPrimary },
                  ]}
                />
                <View style={styles.descFooter}>
                  {detailsError ? (
                    <Text style={{ flex: 1, fontSize: 11.5, fontWeight: "600", color: tokens.pinkTintText }}>
                      {detailsError}
                    </Text>
                  ) : (
                    <View style={{ flex: 1 }} />
                  )}
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: "600",
                      color: tokens.textMuted,
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {description.length} / 250
                  </Text>
                </View>
              </View>
            </View>
          </StaggeredSection>

          {/* Card 2: Add Questions to Set + Live Summary Donut */}
          <StaggeredSection index={1}>
            <View
              style={[
                styles.elevatedCard,
                { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
              ]}
            >
              <View style={styles.addCardHeader}>
                <View style={styles.rowCenter}>
                  <PlusSquare size={18} color={tokens.primary} />
                  <Text style={[styles.cardTitleSm, { color: tokens.textPrimary }]}>
                    Add Questions to Set
                  </Text>
                </View>

                <AnimatedScaleTile
                  onPress={openBankPicker}
                  accessibilityLabel="Add from Question Bank"
                  style={[
                    styles.addBankBtn,
                    { backgroundColor: surfaceCardBg, borderColor: tokens.primary },
                  ]}
                >
                  <Plus size={14} color={tokens.primary} />
                  <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                    Add from Question Bank
                  </Text>
                </AnimatedScaleTile>
              </View>

              <View style={styles.summaryRow}>
                {/* 2 Stat Mini Tiles */}
                <View style={styles.statTilesPair}>
                  <View style={[styles.miniStatTile, { backgroundColor: inputBg }]}>
                    <View style={[styles.miniStatIconBox, { backgroundColor: tokens.lavenderBg }]}>
                      <FileText size={17} color={tokens.primary} />
                    </View>
                    <Text style={[styles.miniStatVal, { color: tokens.textPrimary }]}>
                      {distribution.totalCount}
                    </Text>
                    <Text style={[styles.miniStatLbl, { color: tokens.textMuted }]}>Questions</Text>
                  </View>

                  <View style={[styles.miniStatTile, { backgroundColor: inputBg }]}>
                    <View style={[styles.miniStatIconBox, { backgroundColor: tokens.warningTintBg }]}>
                      <Award size={17} color={tokens.warningTintText} />
                    </View>
                    <Text style={[styles.miniStatVal, { color: tokens.textPrimary }]}>
                      {distribution.totalMarksSum}
                    </Text>
                    <Text style={[styles.miniStatLbl, { color: tokens.textMuted }]}>Total Marks</Text>
                  </View>
                </View>

                {/* SVG Donut Chart + Breakdown Legend */}
                <View style={styles.donutSection}>
                  <View style={styles.donutWrap}>
                    <Svg width={58} height={58} viewBox="0 0 36 36">
                      <Circle
                        cx={18}
                        cy={18}
                        r={DONUT_RADIUS}
                        fill="none"
                        stroke={subtleBorder}
                        strokeWidth={5}
                      />
                      {distribution.totalCount > 0
                        ? distribution.segments.map((seg) =>
                            seg.len > 0 ? (
                              <Circle
                                key={seg.key}
                                cx={18}
                                cy={18}
                                r={DONUT_RADIUS}
                                fill="none"
                                stroke={seg.color}
                                strokeWidth={5}
                                strokeDasharray={`${seg.len.toFixed(2)} ${DONUT_CIRCUMFERENCE.toFixed(2)}`}
                                strokeDashoffset={seg.offset}
                                rotation={-90}
                                origin="18, 18"
                              />
                            ) : null,
                          )
                        : null}
                    </Svg>
                    <Text style={[styles.donutCenterText, { color: tokens.textPrimary }]}>
                      {distribution.totalCount}
                    </Text>
                  </View>

                  <View style={styles.legendCol}>
                    {[
                      {
                        label: "MCQ",
                        dot: tokens.primary,
                        count: distribution.counts.mcq,
                        marks: distribution.marks.mcq,
                      },
                      {
                        label: "Short",
                        dot: tokens.electricBlue,
                        count: distribution.counts.short,
                        marks: distribution.marks.short,
                      },
                      {
                        label: "Long",
                        dot: tokens.warning,
                        count: distribution.counts.long,
                        marks: distribution.marks.long,
                      },
                      {
                        label: "Others",
                        dot: tokens.success,
                        count: distribution.counts.other,
                        marks: distribution.marks.other,
                      },
                    ].map((row) => (
                      <View key={row.label} style={styles.legendItem}>
                        <View style={styles.legendLeft}>
                          <View style={[styles.legendDot, { backgroundColor: row.dot }]} />
                          <Text style={[styles.legendLabel, { color: tokens.textPrimary }]}>
                            {row.label}
                          </Text>
                        </View>
                        <Text style={[styles.legendVal, { color: tokens.textMuted }]}>
                          {row.count} ({row.marks})
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            </View>
          </StaggeredSection>

          {/* Card 3: Selected Questions */}
          <StaggeredSection index={2}>
            <View
              style={[
                styles.elevatedCard,
                { backgroundColor: surfaceCardBg, borderColor: subtleBorder, gap: 6 },
              ]}
            >
              <View style={[styles.selectedHeader, { borderBottomColor: subtleBorder }]}>
                <Pressable
                  onPress={toggleSelectAll}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: allSelectedChecked }}
                  accessibilityLabel="Select all questions"
                  style={[styles.selectAllBtn, webNoOutline]}
                >
                  <View
                    style={[
                      styles.checkboxBox,
                      {
                        backgroundColor: allSelectedChecked ? tokens.primary : inputBg,
                        borderColor: allSelectedChecked ? tokens.primary : subtleBorder,
                      },
                    ]}
                  >
                    {allSelectedChecked ? <Check size={12} color="#FFFFFF" /> : null}
                  </View>
                  <Text style={[styles.cardTitleSm, { color: tokens.textPrimary }]}>
                    Selected Questions ({selectedQuestions.length})
                  </Text>
                </Pressable>

                <View style={styles.selectedActionsRow}>
                  <Pressable
                    onPress={handleRemoveChecked}
                    accessibilityLabel="Remove selected questions"
                    style={[
                      styles.headerPillBtn,
                      webNoOutline,
                      { backgroundColor: tokens.pinkTintBg },
                    ]}
                  >
                    <Trash2 size={12.5} color={tokens.pinkTintText} />
                    <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.pinkTintText }}>
                      Remove
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                      setReorderMode((v) => !v);
                    }}
                    accessibilityLabel="Toggle reorder mode"
                    style={[
                      styles.headerPillBtn,
                      webNoOutline,
                      {
                        backgroundColor: reorderMode ? tokens.primary : tokens.lavenderBg,
                      },
                    ]}
                  >
                    <ArrowUpDown size={12.5} color={reorderMode ? "#FFFFFF" : tokens.primary} />
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: "700",
                        color: reorderMode ? "#FFFFFF" : tokens.primary,
                      }}
                    >
                      {reorderMode ? "Done" : "Reorder"}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {selectedQuestions.length === 0 ? (
                <View style={styles.emptyQuestionsBox}>
                  <Text style={{ fontSize: 13, color: tokens.textMuted, textAlign: "center" }}>
                    No questions in this set yet. Add questions from your Question Bank.
                  </Text>
                  <PrimaryButton
                    label="Add from Question Bank"
                    variant="secondary"
                    onPress={openBankPicker}
                  />
                </View>
              ) : (
                <View>
                  {selectedQuestions.map((q, idx) => {
                    const badge = badgeColorsForType(q.questionType);
                    const rowContent = (
                      <View
                        style={[
                          styles.qRow,
                          idx > 0 && { borderTopWidth: 1, borderTopColor: subtleBorder },
                        ]}
                      >
                        <Pressable
                          onPress={() => toggleQuestionChecked(q.uid)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: q.checked }}
                          accessibilityLabel={`Select Q${idx + 1}`}
                          style={webNoOutline}
                        >
                          <View
                            style={[
                              styles.checkboxBox,
                              {
                                backgroundColor: q.checked ? tokens.primary : inputBg,
                                borderColor: q.checked ? tokens.primary : subtleBorder,
                              },
                            ]}
                          >
                            {q.checked ? <Check size={12} color="#FFFFFF" /> : null}
                          </View>
                        </Pressable>

                        <GripVertical size={15} color={tokens.textMuted} />

                        <View style={[styles.qNumBadge, { backgroundColor: tokens.lavenderBg }]}>
                          <Text style={[styles.qNumText, { color: tokens.primary }]}>
                            Q{idx + 1}
                          </Text>
                        </View>

                        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                          <Text
                            style={[styles.qPromptText, { color: tokens.textPrimary }]}
                            numberOfLines={3}
                          >
                            {q.prompt}
                          </Text>
                          <View style={styles.qMetaRow}>
                            <View style={styles.qMetaChip}>
                              <GraduationCap size={12} color={tokens.primary} />
                              <Text style={[styles.qMetaText, { color: tokens.textMuted }]}>
                                {shortClassName(q.className)}
                              </Text>
                            </View>
                            <View style={styles.qMetaChip}>
                              <BookOpen size={12} color={tokens.primary} />
                              <Text style={[styles.qMetaText, { color: tokens.textMuted }]}>
                                {q.subjectName}
                              </Text>
                            </View>
                            <View style={[styles.typeBadge, { backgroundColor: badge.bg }]}>
                              <Text style={{ fontSize: 10.5, fontWeight: "700", color: badge.fg }}>
                                {formatTypeLabel(q.questionType)}
                              </Text>
                            </View>
                          </View>
                        </View>

                        <View style={styles.qRightCol}>
                          {reorderMode ? (
                            <View style={styles.reorderArrows}>
                              <Pressable
                                onPress={() => moveQuestion(idx, idx - 1)}
                                disabled={idx === 0}
                                accessibilityLabel={`Move Q${idx + 1} up`}
                                style={[
                                  styles.reorderIconBtn,
                                  webNoOutline,
                                  {
                                    backgroundColor: inputBg,
                                    borderColor: subtleBorder,
                                    opacity: idx === 0 ? 0.35 : 1,
                                  },
                                ]}
                              >
                                <ArrowUp size={13} color={tokens.primary} />
                              </Pressable>
                              <Pressable
                                onPress={() => moveQuestion(idx, idx + 1)}
                                disabled={idx === selectedQuestions.length - 1}
                                accessibilityLabel={`Move Q${idx + 1} down`}
                                style={[
                                  styles.reorderIconBtn,
                                  webNoOutline,
                                  {
                                    backgroundColor: inputBg,
                                    borderColor: subtleBorder,
                                    opacity: idx === selectedQuestions.length - 1 ? 0.35 : 1,
                                  },
                                ]}
                              >
                                <ArrowDown size={13} color={tokens.primary} />
                              </Pressable>
                            </View>
                          ) : (
                            <>
                              <Text style={[styles.qMarksLabel, { color: tokens.textPrimary }]}>
                                {q.marks} Marks
                              </Text>
                              <Pressable
                                onPress={() => handleEditQuestionRow(q)}
                                accessibilityLabel={`Edit Q${idx + 1}`}
                                style={[
                                  styles.qEditCircle,
                                  webNoOutline,
                                  { backgroundColor: inputBg, borderColor: subtleBorder },
                                ]}
                              >
                                <Edit3 size={14} color={tokens.primary} />
                              </Pressable>
                            </>
                          )}
                        </View>
                      </View>
                    );

                    if (Platform.OS === "web") {
                      return (
                        <div
                          key={q.uid}
                          draggable
                          onDragStart={() => setDragIdx(idx)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => {
                            if (dragIdx !== null && dragIdx !== idx) {
                              moveQuestion(dragIdx, idx);
                            }
                            setDragIdx(null);
                          }}
                        >
                          {rowContent}
                        </div>
                      );
                    }

                    return <View key={q.uid}>{rowContent}</View>;
                  })}
                </View>
              )}

              {selectedError ? (
                <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.pinkTintText, paddingTop: 4 }}>
                  {selectedError}
                </Text>
              ) : null}
            </View>
          </StaggeredSection>

          {/* Bottom Action Buttons (2 columns matching HTML design) */}
          <StaggeredSection index={3}>
            <View style={styles.bottomBtnGrid}>
              <AnimatedScaleTile
                onPress={handleBackOrCancel}
                accessibilityLabel="Cancel"
                style={[
                  styles.cancelBtn,
                  { backgroundColor: surfaceCardBg, borderColor: tokens.primary },
                ]}
              >
                <Text style={{ fontSize: 13.5, fontWeight: "700", color: tokens.primary }}>
                  Cancel
                </Text>
              </AnimatedScaleTile>

              <AnimatedScaleTile
                onPress={() => void handleSubmitSet()}
                disabled={saving}
                accessibilityLabel={editingPaperId ? "Save Changes" : "Create Set"}
                style={{ flex: 1 }}
              >
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.submitGradBtn, { opacity: saving ? 0.65 : 1 }]}
                >
                  <Check size={18} color="#FFFFFF" />
                  <Text style={styles.submitBtnText}>
                    {saving ? "Creating..." : editingPaperId ? "Save Changes" : "Create Set"}
                  </Text>
                </LinearGradient>
              </AnimatedScaleTile>
            </View>
          </StaggeredSection>
        </View>
      </ScreenScaffold>

      {/* Picker Modal (Set Type / Class / Subject) */}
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
                {pickerModal === "setType"
                  ? "Select Set Type"
                  : pickerModal === "class"
                    ? "Select Class"
                    : "Select Subject"}
              </Text>
              <Pressable onPress={() => setPickerModal(null)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8 }}>
              {pickerModal === "setType"
                ? SET_TYPES.map((st) => {
                    const active = st === setType;
                    return (
                      <Pressable
                        key={st}
                        onPress={() => {
                          setSetType(st);
                          setDirty(true);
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
                          {st}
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
                          setDirty(true);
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
                          {c.label}
                        </Text>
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
                          setDirty(true);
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
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Add from Question Bank Bottom Sheet Modal */}
      <Modal
        visible={bankPickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setBankPickerOpen(false)}
      >
        <View style={styles.bottomSheetOverlay}>
          <View
            style={[
              styles.bottomSheetCard,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            <View style={[styles.modalHead, { borderBottomWidth: 1, borderBottomColor: subtleBorder, paddingBottom: 10 }]}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Add from Question Bank
              </Text>
              <Pressable
                onPress={() => setBankPickerOpen(false)}
                accessibilityLabel="Close picker"
                style={[styles.circleBtn, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
              >
                <X size={16} color={tokens.primary} />
              </Pressable>
            </View>

            <View
              style={[
                styles.bankSearchWrap,
                { backgroundColor: inputBg, borderColor: subtleBorder },
              ]}
            >
              <Search size={15} color={tokens.textMuted} />
              <TextInput
                value={bankSearch}
                onChangeText={setBankSearch}
                placeholder="Search questions by topic or subject..."
                placeholderTextColor={tokens.textMuted}
                style={[styles.bankSearchInput, webNoOutline, { color: tokens.textPrimary }]}
              />
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6 }}
            >
              {(
                [
                  { id: "all", label: "All" },
                  { id: "mcq", label: "MCQ" },
                  { id: "short", label: "Short" },
                  { id: "long", label: "Long" },
                  { id: "other", label: "Others" },
                ] as const
              ).map((tab) => {
                const active = bankTypeFilter === tab.id;
                return (
                  <Pressable
                    key={tab.id}
                    onPress={() => setBankTypeFilter(tab.id)}
                    style={[
                      styles.filterPill,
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
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 8 }}>
              {filteredBankPool.length === 0 ? (
                <Text style={{ fontSize: 13, color: tokens.textMuted, paddingVertical: 14 }}>
                  No matching questions found in your Question Bank.
                </Text>
              ) : (
                filteredBankPool.map((item) => {
                  const checked = bankCheckedKeys.has(item.key);
                  const alreadyInSet = Boolean(
                    item.sourceQuestionBankId &&
                      selectedQuestions.some(
                        (s) => s.sourceQuestionBankId === item.sourceQuestionBankId,
                      ),
                  );
                  return (
                    <Pressable
                      key={item.key}
                      disabled={alreadyInSet}
                      onPress={() => {
                        setBankCheckedKeys((prev) => {
                          const next = new Set(prev);
                          if (next.has(item.key)) next.delete(item.key);
                          else next.add(item.key);
                          return next;
                        });
                      }}
                      style={[
                        styles.bankCandidateRow,
                        webNoOutline,
                        {
                          backgroundColor: checked ? tokens.lavenderBg : inputBg,
                          borderColor: checked ? tokens.primary : subtleBorder,
                          opacity: alreadyInSet ? 0.55 : 1,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.checkboxBox,
                          {
                            marginTop: 2,
                            backgroundColor:
                              checked || alreadyInSet ? tokens.primary : surfaceCardBg,
                            borderColor:
                              checked || alreadyInSet ? tokens.primary : subtleBorder,
                          },
                        ]}
                      >
                        {checked || alreadyInSet ? <Check size={12} color="#FFFFFF" /> : null}
                      </View>
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <Text
                          style={{ fontSize: 13, fontWeight: "600", color: tokens.textPrimary }}
                          numberOfLines={2}
                        >
                          {item.prompt}
                        </Text>
                        <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
                          {formatTypeLabel(item.questionType)} · {item.marks} Marks ·{" "}
                          {item.subjectName}
                          {alreadyInSet ? " · Already in Set" : ""}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })
              )}
            </ScrollView>

            <View style={styles.bottomBtnGrid}>
              <Pressable
                onPress={() => {
                  setBankPickerOpen(false);
                  router.push("/(driver)/teacher-question-bank" as Href);
                }}
                style={[
                  styles.sheetSecondaryBtn,
                  webNoOutline,
                  { borderColor: tokens.primary, backgroundColor: surfaceCardBg },
                ]}
              >
                <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.primary }}>
                  Open Full Bank
                </Text>
              </Pressable>

              <Pressable onPress={handleConfirmAddFromBank} style={[webNoOutline, { flex: 1 }]}>
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.sheetPrimaryGradBtn}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: "700", color: "#FFFFFF" }}>
                    Add Selected ({bankCheckedKeys.size})
                  </Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Quick Inline Question Edit Modal (for local paper questions) */}
      <Modal
        visible={quickEditDraft !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setQuickEditDraft(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            <View style={styles.modalHead}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Edit Question</Text>
              <Pressable onPress={() => setQuickEditDraft(null)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            {quickEditDraft ? (
              <View style={{ gap: 10 }}>
                <View>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Question Statement
                  </Text>
                  <TextInput
                    value={quickEditDraft.prompt}
                    onChangeText={(txt) =>
                      setQuickEditDraft((prev) => (prev ? { ...prev, prompt: txt } : null))
                    }
                    multiline
                    numberOfLines={3}
                    style={[
                      styles.descTextarea,
                      webNoOutline,
                      {
                        backgroundColor: inputBg,
                        borderColor: subtleBorder,
                        color: tokens.textPrimary,
                      },
                    ]}
                  />
                </View>

                <View>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Marks</Text>
                  <TextInput
                    value={quickEditDraft.marksText}
                    onChangeText={(txt) =>
                      setQuickEditDraft((prev) =>
                        prev ? { ...prev, marksText: txt.replace(/[^0-9]/g, "") } : null,
                      )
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

                <PrimaryButton label="Update Question" onPress={handleSaveQuickEdit} />
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Unsaved Changes Modal */}
      <Modal
        visible={unsavedModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setUnsavedModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder, maxWidth: 360 },
            ]}
          >
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
              Discard Unsaved Set?
            </Text>
            <Text style={{ fontSize: 13, color: tokens.textMuted, lineHeight: 19 }}>
              You have unsaved changes in this Question Set. Discard them and return to Question
              Bank?
            </Text>
            <View style={styles.bottomBtnGrid}>
              <Pressable
                onPress={() => setUnsavedModalOpen(false)}
                style={[
                  styles.sheetSecondaryBtn,
                  webNoOutline,
                  { backgroundColor: inputBg, borderColor: subtleBorder },
                ]}
              >
                <Text style={{ fontWeight: "700", color: tokens.textPrimary }}>Keep Editing</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setUnsavedModalOpen(false);
                  router.push("/(driver)/teacher-question-bank" as Href);
                }}
                style={[
                  styles.sheetSecondaryBtn,
                  webNoOutline,
                  { backgroundColor: tokens.pinkTintBg, borderColor: tokens.pinkTintBg },
                ]}
              >
                <Text style={{ fontWeight: "700", color: tokens.pinkTintText }}>Discard</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Lightweight Feedback Toast */}
      {toast ? (
        <View
          style={[
            styles.toastBar,
            { backgroundColor: toast.ok ? tokens.textPrimary : tokens.pinkTintText },
          ]}
        >
          <Text style={[styles.toastText, { color: surfaceCardBg }]}>{toast.text}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  elevatedCard: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 14,
    gap: 12,
    shadowColor: "#080B63",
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
  cardTitleSm: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 5,
  },
  labelWithAction: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 5,
    gap: 6,
  },
  syncChip: {
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  textInput: {
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    fontWeight: "500",
  },
  twoColRow: {
    flexDirection: "row",
    gap: 10,
  },
  colHalf: {
    flex: 1,
    minWidth: 0,
  },
  selectBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  selectText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
  },
  iconInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: Platform.OS === "ios" ? 9 : 4,
  },
  inlineNumInput: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    paddingVertical: Platform.OS === "web" ? 4 : 2,
  },
  descTextarea: {
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 62,
    textAlignVertical: "top",
    fontSize: 12.5,
    fontWeight: "500",
  },
  descFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  addCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
  rowCenter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  addBankBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  statTilesPair: {
    flex: 5,
    flexDirection: "row",
    gap: 6,
  },
  miniStatTile: {
    flex: 1,
    alignItems: "center",
    borderRadius: RADII.input,
    paddingVertical: 9,
    paddingHorizontal: 4,
  },
  miniStatIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  miniStatVal: {
    fontSize: 18,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    lineHeight: 22,
  },
  miniStatLbl: {
    fontSize: 11,
    fontWeight: "500",
    marginTop: 2,
  },
  donutSection: {
    flex: 7,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  donutWrap: {
    width: 58,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
  },
  donutCenterText: {
    position: "absolute",
    fontSize: 13,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  legendCol: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
  },
  legendLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 99,
  },
  legendLabel: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  legendVal: {
    fontSize: 11,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  selectedHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  selectAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  checkboxBox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  headerPillBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  emptyQuestionsBox: {
    paddingVertical: 18,
    gap: 10,
    alignItems: "center",
  },
  qRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingVertical: 10,
  },
  qNumBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  qNumText: {
    fontSize: 11.5,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  qPromptText: {
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
  },
  qMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  qMetaChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  qMetaText: {
    fontSize: 11,
    fontWeight: "500",
  },
  typeBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  qRightCol: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  qMarksLabel: {
    fontSize: 11.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  qEditCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  reorderArrows: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  reorderIconBtn: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  bottomBtnGrid: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 2,
  },
  cancelBtn: {
    flex: 1,
    borderRadius: RADII.input,
    borderWidth: 1.5,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  submitGradBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: RADII.input,
    paddingVertical: 12.5,
  },
  submitBtnText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  modalSheet: {
    width: "100%",
    maxWidth: 420,
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  modalHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pickerItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  bottomSheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.5)",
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
  circleBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  bankSearchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: Platform.OS === "ios" ? 9 : 4,
  },
  bankSearchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 4,
  },
  filterPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  bankCandidateRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: RADII.input,
    borderWidth: 1,
    padding: 10,
  },
  sheetSecondaryBtn: {
    flex: 1,
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetPrimaryGradBtn: {
    borderRadius: RADII.input,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  toastBar: {
    position: "absolute",
    bottom: 84,
    alignSelf: "center",
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  toastText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
});
