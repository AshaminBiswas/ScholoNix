import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Image,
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
  ArrowDown,
  ArrowUp,
  Award,
  BarChart2,
  Bold,
  BookOpen,
  Check,
  ChevronDown,
  GraduationCap,
  HelpCircle,
  Image as ImageIcon,
  ImagePlus,
  Italic,
  Layers,
  Lightbulb,
  Link as LinkIcon,
  List,
  ListChecks,
  ListOrdered,
  Maximize2,
  Minimize2,
  Plus,
  PlusCircle,
  Shuffle,
  Subscript,
  Superscript,
  Tag,
  Trash2,
  Underline,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
  type TeacherQuestionDifficulty,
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
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

interface McqOptionDraft {
  id: string;
  text: string;
  correct: boolean;
}

const ACTIVE_GRADIENT: readonly [string, string, string] = ["#A52BFF", "#6815F5", "#1535D9"];
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const QUESTION_TYPE_OPTIONS: Array<{ value: TeacherQuestionType; label: string }> = [
  { value: "MCQ", label: "Multiple Choice (MCQ)" },
  { value: "SHORT", label: "Short Answer" },
  { value: "LONG", label: "Long Answer" },
  { value: "TRUE_FALSE", label: "True / False" },
  { value: "FILL_BLANK", label: "Fill in the Blanks" },
  { value: "NUMERICAL", label: "Numerical" },
];

const DIFFICULTY_OPTIONS: TeacherQuestionDifficulty[] = ["Easy", "Medium", "Hard"];

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function formatClassLabel(className: string, sectionName?: string | null): string {
  const sec = sectionName?.trim() || "A";
  return /^class\b/i.test(className) ? `${className} – ${sec}` : `Class ${className} – ${sec}`;
}

function makeOptionId(): string {
  return `opt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function AnimatedSwitch({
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
      duration: 160,
      useNativeDriver: true,
    }).start();
  }, [anim, value]);

  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 16],
  });

  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={accessibilityLabel}
      style={webNoOutline}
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

export default function TeacherAddQuestionScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const isDark = mode === "dark";
  const { width: viewportWidth } = useWindowDimensions();
  const contentMaxWidth = viewportWidth >= 1024 ? 860 : viewportWidth >= 680 ? 640 : 480;

  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{
    questionId?: string;
    prefillPrompt?: string;
    prefillType?: string;
    prefillClass?: string;
    prefillSection?: string;
    prefillSubject?: string;
    prefillMarks?: string;
    prefillDifficulty?: string;
    prefillAnswer?: string;
  }>();
  const editingQuestionId =
    typeof params.questionId === "string" ? params.questionId.trim() : "";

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

  // Section 1: Question Details state
  const [hydratedEdit, setHydratedEdit] = useState(false);
  const [classKey, setClassKey] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [questionType, setQuestionType] = useState<TeacherQuestionType>("MCQ");
  const [difficulty, setDifficulty] = useState<TeacherQuestionDifficulty>("Medium");
  const [marksText, setMarksText] = useState("10");
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState("");

  // Section 2: Statement & Image
  const [statement, setStatement] = useState("");
  const [editorExpanded, setEditorExpanded] = useState(false);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);

  // Section 3: Dynamic Options / Answer
  const [singleCorrect, setSingleCorrect] = useState(true);
  const [options, setOptions] = useState<McqOptionDraft[]>([
    { id: "opt-1", text: "", correct: false },
    { id: "opt-2", text: "", correct: true },
    { id: "opt-3", text: "", correct: false },
    { id: "opt-4", text: "", correct: false },
  ]);
  const [tfAnswer, setTfAnswer] = useState<"True" | "False">("True");
  const [expectedAnswer, setExpectedAnswer] = useState("");

  // Section 4: Collapsible Explanation
  const [explanationOpen, setExplanationOpen] = useState(false);
  const [explanation, setExplanation] = useState("");
  const [explanationImageDataUrl, setExplanationImageDataUrl] = useState<string | null>(null);

  // Validation, Modals & Dirty tracking
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [statementError, setStatementError] = useState<string | null>(null);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [pickerModal, setPickerModal] = useState<
    null | "class" | "subject" | "type" | "difficulty" | "linkUrl" | "imageUrl" | "expImageUrl"
  >(null);
  const [urlInput, setUrlInput] = useState("https://");
  const [unsavedModalOpen, setUnsavedModalOpen] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const typeTransitionStyle = useSmoothKeyTransition(questionType, 8);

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
    if (subjectName && !set.has(subjectName)) set.add(subjectName);
    if (set.size === 0) return ["Mathematics", "Physics", "Science"];
    return Array.from(set);
  }, [
    portal?.classAssignments,
    portal?.teacher?.subjects,
    selectedClassOption?.subjects,
    subjectName,
  ]);

  // Hydrate when editing an existing question or cloning/prefilling from URL params
  useEffect(() => {
    if (hydratedEdit) return;

    if (editingQuestionId && portal?.questionBankItems) {
      const target = portal.questionBankItems.find((q) => q.id === editingQuestionId);
      if (target) {
        setClassKey(`${target.className}::${target.sectionName || "A"}`);
        setSubjectName(target.subjectName);
        setQuestionType(target.questionType);
        setDifficulty(target.difficulty);
        setMarksText(String(target.marks || 5));
        setTags(target.tags ?? []);
        setStatement(target.prompt);
        setImageDataUrl(target.imageDataUrl ?? null);
        setSingleCorrect(target.singleCorrect ?? true);
        if (target.questionType === "MCQ") {
          const opts = target.options ?? [];
          const indices = target.correctOptionIndices ?? [];
          const padded = opts.length >= 2 ? opts : ["", "", "", ""];
          setOptions(
            padded.map((txt, idx) => ({
              id: makeOptionId(),
              text: txt,
              correct:
                indices.length > 0
                  ? indices.includes(idx)
                  : Boolean(target.answerKey && target.answerKey.includes(txt)),
            })),
          );
        } else if (target.questionType === "TRUE_FALSE") {
          setTfAnswer(target.answerKey === "False" ? "False" : "True");
        } else {
          setExpectedAnswer(target.answerKey ?? "");
        }
        if (target.explanation || target.explanationImageDataUrl) {
          setExplanation(target.explanation ?? "");
          setExplanationImageDataUrl(target.explanationImageDataUrl ?? null);
          setExplanationOpen(true);
        }
        setDirty(false);
        setHydratedEdit(true);
        return;
      }
    }

    if (!editingQuestionId && typeof params.prefillPrompt === "string" && params.prefillPrompt) {
      setStatement(params.prefillPrompt);
      if (
        params.prefillType === "MCQ" ||
        params.prefillType === "SHORT" ||
        params.prefillType === "LONG" ||
        params.prefillType === "TRUE_FALSE" ||
        params.prefillType === "FILL_BLANK" ||
        params.prefillType === "NUMERICAL"
      ) {
        setQuestionType(params.prefillType);
      }
      if (params.prefillClass) {
        setClassKey(`${params.prefillClass}::${params.prefillSection || "A"}`);
      }
      if (params.prefillSubject) setSubjectName(params.prefillSubject);
      if (params.prefillMarks) setMarksText(params.prefillMarks);
      if (
        params.prefillDifficulty === "Easy" ||
        params.prefillDifficulty === "Medium" ||
        params.prefillDifficulty === "Hard"
      ) {
        setDifficulty(params.prefillDifficulty);
      }
      if (params.prefillAnswer) setExpectedAnswer(params.prefillAnswer);
      setDirty(false);
      setHydratedEdit(true);
    }
  }, [
    editingQuestionId,
    hydratedEdit,
    params.prefillAnswer,
    params.prefillClass,
    params.prefillDifficulty,
    params.prefillMarks,
    params.prefillPrompt,
    params.prefillSection,
    params.prefillSubject,
    params.prefillType,
    portal?.questionBankItems,
  ]);

  useEffect(() => {
    if (!classKey && classOptions.length > 0) {
      const first = classOptions[0]!;
      setClassKey(first.key);
      if (!subjectName) setSubjectName(first.subjects[0] || subjectOptions[0] || "Mathematics");
    } else if (!subjectName && subjectOptions.length > 0) {
      setSubjectName(subjectOptions[0]!);
    }
  }, [classKey, classOptions, subjectName, subjectOptions]);

  const handleAddTag = (raw: string) => {
    const clean = raw.replace(/,/g, "").trim();
    if (!clean) return;
    if (!tags.includes(clean)) {
      setTags((prev) => [...prev, clean]);
      setDirty(true);
    }
    setTagDraft("");
  };

  const applyFormat = (cmd: "bold" | "italic" | "underline" | "bullet" | "numbered" | "sup" | "sub") => {
    setDirty(true);
    setStatement((prev) => {
      if (cmd === "bold") return `${prev}${prev && !prev.endsWith(" ") ? " " : ""}**text**`.slice(0, 500);
      if (cmd === "italic") return `${prev}${prev && !prev.endsWith(" ") ? " " : ""}_text_`.slice(0, 500);
      if (cmd === "underline") return `${prev}${prev && !prev.endsWith(" ") ? " " : ""}__text__`.slice(0, 500);
      if (cmd === "sup") return `${prev}^2`.slice(0, 500);
      if (cmd === "sub") return `${prev}_i`.slice(0, 500);
      if (cmd === "bullet") {
        return `${prev.trim() ? `${prev.replace(/\s+$/, "")}\n• ` : "• "}`.slice(0, 500);
      }
      const nextIdx = prev.split("\n").filter((l) => /^\d+\.\s/.test(l.trim())).length + 1;
      return `${prev.trim() ? `${prev.replace(/\s+$/, "")}\n${nextIdx}. ` : "1. "}`.slice(0, 500);
    });
  };

  const pickImageFile = (target: "statement" | "explanation") => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/jpeg,image/png";
      input.onchange = () => {
        const file = input.files?.[0];
        input.remove();
        if (!file) return;
        if (!["image/jpeg", "image/png"].includes(file.type)) {
          showToast("Only JPG and PNG images are allowed", false);
          return;
        }
        if (file.size > 5 * 1024 * 1024) {
          showToast("Image must be 5 MB or smaller", false);
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = typeof reader.result === "string" ? reader.result : null;
          if (!dataUrl) return;
          if (target === "statement") setImageDataUrl(dataUrl);
          else setExplanationImageDataUrl(dataUrl);
          setDirty(true);
          showToast("Image attached");
        };
        reader.readAsDataURL(file);
      };
      input.click();
      return;
    }
    setUrlInput("https://");
    setPickerModal(target === "statement" ? "imageUrl" : "expImageUrl");
  };

  const toggleSingleCorrectMode = () => {
    const nextSingle = !singleCorrect;
    setSingleCorrect(nextSingle);
    setDirty(true);
    if (nextSingle) {
      let keptFirst = false;
      setOptions((prev) =>
        prev.map((o) => {
          if (o.correct && !keptFirst) {
            keptFirst = true;
            return o;
          }
          return { ...o, correct: false };
        }),
      );
    }
  };

  const handleToggleOptionCorrect = (idx: number) => {
    setDirty(true);
    setOptionsError(null);
    setOptions((prev) =>
      prev.map((o, i) => {
        if (singleCorrect) return { ...o, correct: i === idx };
        return i === idx ? { ...o, correct: !o.correct } : o;
      }),
    );
  };

  const handleMoveOption = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= options.length) return;
    setDirty(true);
    setOptions((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      if (item) next.splice(target, 0, item);
      return next;
    });
  };

  const handleAddOption = () => {
    if (options.length >= 6) {
      showToast("Maximum 6 options supported", false);
      return;
    }
    setDirty(true);
    setOptions((prev) => [...prev, { id: makeOptionId(), text: "", correct: false }]);
  };

  const handleShuffleOptions = () => {
    setDirty(true);
    setOptions((prev) => {
      const copy = [...prev];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j]!, copy[i]!];
      }
      return copy;
    });
    showToast("Options shuffled");
  };

  const handleBackOrCancel = () => {
    if (dirty) {
      setUnsavedModalOpen(true);
    } else {
      router.back();
    }
  };

  const handleSave = async () => {
    if (saving) return;
    setDetailsError(null);
    setStatementError(null);
    setOptionsError(null);

    const sec = selectedClassOption;
    if (!sec || !subjectName.trim()) {
      setDetailsError("Class and Subject are required.");
      return;
    }
    const parsedMarks = Number(marksText);
    if (!Number.isFinite(parsedMarks) || parsedMarks <= 0 || parsedMarks > 200) {
      setDetailsError("Please enter a valid positive number (1–200) for Marks.");
      return;
    }

    const cleanStmt = statement.trim();
    if (cleanStmt.length < 2 || cleanStmt.length > 500) {
      setStatementError("Question statement is required (2–500 characters).");
      return;
    }

    let formattedOptions: string[] | undefined;
    let correctIndices: number[] | undefined;
    let computedAnswerKey: string | null = null;

    if (questionType === "MCQ") {
      if (options.some((o) => !o.text.trim())) {
        setOptionsError("All option fields must be filled in.");
        return;
      }
      const correctRows = options
        .map((o, idx) => ({ text: o.text.trim(), correct: o.correct, idx }))
        .filter((o) => o.correct);
      if (correctRows.length === 0) {
        setOptionsError("Please select at least one correct answer.");
        return;
      }
      formattedOptions = options.map((o) => o.text.trim());
      correctIndices = correctRows.map((c) => c.idx);
      computedAnswerKey = correctRows.map((c) => c.text).join(", ");
    } else if (questionType === "TRUE_FALSE") {
      formattedOptions = ["True", "False"];
      computedAnswerKey = tfAnswer;
    } else {
      if (!expectedAnswer.trim()) {
        setOptionsError("Please enter the expected answer.");
        return;
      }
      computedAnswerKey = expectedAnswer.trim();
    }

    setSaving(true);
    try {
      const existingItem = editingQuestionId
        ? portal?.questionBankItems?.find((q) => q.id === editingQuestionId)
        : undefined;
      await sendTeacherAction(
        {
          action: "SAVE_QUESTION_BANK_ITEM",
          id: editingQuestionId || null,
          prompt: cleanStmt,
          questionType,
          difficulty,
          className: sec.className,
          sectionName: sec.sectionName,
          subjectName: subjectName.trim(),
          marks: Math.round(parsedMarks),
          options: formattedOptions,
          singleCorrect,
          correctOptionIndices: correctIndices,
          answerKey: computedAnswerKey,
          explanation: explanation.trim() || null,
          imageDataUrl,
          explanationImageDataUrl,
          tags,
          category: existingItem?.category ?? "mine",
          isFavorite: existingItem?.isFavorite ?? false,
        },
        true,
      );
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      setDirty(false);
      showToast(editingQuestionId ? "Question updated in Question Bank" : "Question saved to Question Bank");
      setTimeout(() => {
        router.replace("/(driver)/teacher-question-bank" as Href);
      }, 450);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSaving(false);
    }
  };

  if (staffMode !== "TEACHER") return null;

  const difficultyColor =
    difficulty === "Easy"
      ? tokens.successTintText
      : difficulty === "Medium"
        ? tokens.warningTintText
        : tokens.pinkTintText;

  const difficultyIconColor =
    difficulty === "Easy"
      ? tokens.success
      : difficulty === "Medium"
        ? tokens.warning
        : tokens.pink;

  const hero = (
    <TeacherPageHeroHeader
      title={editingQuestionId ? "Edit Question" : "Add Question"}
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

          {/* Section 1: Question Details */}
          <StaggeredSection index={0}>
            <View
              style={[
                styles.elevatedCard,
                { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
              ]}
            >
              <View style={[styles.cardHeader, { borderBottomColor: subtleBorder }]}>
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  Question Details
                </Text>
              </View>

              <View style={styles.twoColRow}>
                <View style={styles.colHalf}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Class <Text style={{ color: tokens.pink }}>*</Text>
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
                      style={[styles.selectText, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {selectedClassOption?.label ?? "Select Class"}
                    </Text>
                    <ChevronDown size={15} color={tokens.textMuted} />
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
                      style={[styles.selectText, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {subjectName || "Select Subject"}
                    </Text>
                    <ChevronDown size={15} color={tokens.textMuted} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={styles.colHalf}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Question Type <Text style={{ color: tokens.pink }}>*</Text>
                  </Text>
                  <Pressable
                    onPress={() => setPickerModal("type")}
                    style={[
                      styles.selectBtn,
                      webNoOutline,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <ListChecks size={15} color={tokens.primary} />
                    <Text
                      style={[styles.selectText, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {QUESTION_TYPE_OPTIONS.find((q) => q.value === questionType)?.label ??
                        questionType}
                    </Text>
                    <ChevronDown size={15} color={tokens.textMuted} />
                  </Pressable>
                </View>

                <View style={styles.colHalf}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Difficulty Level <Text style={{ color: tokens.pink }}>*</Text>
                  </Text>
                  <Pressable
                    onPress={() => setPickerModal("difficulty")}
                    style={[
                      styles.selectBtn,
                      webNoOutline,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <BarChart2 size={15} color={difficultyIconColor} />
                    <Text
                      style={[styles.selectText, { color: difficultyColor }]}
                      numberOfLines={1}
                    >
                      {difficulty}
                    </Text>
                    <ChevronDown size={15} color={tokens.textMuted} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={styles.colHalf}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Marks <Text style={{ color: tokens.pink }}>*</Text>
                  </Text>
                  <View
                    style={[
                      styles.iconInputWrap,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Award size={15} color={tokens.primary} />
                    <TextInput
                      value={marksText}
                      onChangeText={(v) => {
                        setMarksText(v);
                        setDirty(true);
                        setDetailsError(null);
                      }}
                      keyboardType="numeric"
                      placeholder="10"
                      placeholderTextColor={tokens.textMuted}
                      style={[
                        styles.innerInput,
                        webNoOutline,
                        { color: tokens.textPrimary, fontVariant: ["tabular-nums"] },
                      ]}
                    />
                  </View>
                </View>

                <View style={styles.colHalf}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Topic / Tags{" "}
                    <Text style={{ fontWeight: "500", color: tokens.textMuted }}>(Optional)</Text>
                  </Text>
                  <View
                    style={[
                      styles.tagsBox,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <Tag size={14} color={tokens.primary} />
                    <TextInput
                      value={tagDraft}
                      onChangeText={(txt) => {
                        if (txt.includes(",")) {
                          handleAddTag(txt);
                        } else {
                          setTagDraft(txt);
                        }
                      }}
                      onSubmitEditing={() => handleAddTag(tagDraft)}
                      placeholder="Add tag..."
                      placeholderTextColor={tokens.textMuted}
                      style={[styles.innerInput, webNoOutline, { color: tokens.textPrimary }]}
                    />
                    {tagDraft.trim() ? (
                      <Pressable
                        onPress={() => handleAddTag(tagDraft)}
                        accessibilityLabel="Add tag"
                        style={webNoOutline}
                      >
                        <Plus size={15} color={tokens.primary} />
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              </View>

              {tags.length > 0 ? (
                <View style={styles.tagsChipWrap}>
                  {tags.map((tag, idx) => (
                    <View
                      key={`${tag}-${idx}`}
                      style={[styles.tagChip, { backgroundColor: tokens.lavenderBg }]}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: "600", color: tokens.primary }}>
                        {tag}
                      </Text>
                      <Pressable
                        onPress={() => {
                          setTags((prev) => prev.filter((_, i) => i !== idx));
                          setDirty(true);
                        }}
                        accessibilityLabel={`Remove ${tag}`}
                        style={webNoOutline}
                      >
                        <X size={12} color={tokens.primary} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              ) : null}

              {detailsError ? (
                <Text style={[styles.errText, { color: tokens.pinkTintText }]}>
                  {detailsError}
                </Text>
              ) : null}
            </View>
          </StaggeredSection>

          {/* Section 2: Question Statement */}
          <StaggeredSection index={1}>
            <View
              style={[
                styles.elevatedCard,
                { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
              ]}
            >
              <View style={styles.rowCenter}>
                <HelpCircle size={20} color={tokens.primary} />
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  Question Statement <Text style={{ color: tokens.pink }}>*</Text>
                </Text>
              </View>

              {/* Rich Formatting Editor Box */}
              <View
                style={[
                  styles.rteBox,
                  {
                    backgroundColor: inputBg,
                    borderColor: editorExpanded ? tokens.primary : subtleBorder,
                    borderWidth: editorExpanded ? 2 : 1,
                  },
                ]}
              >
                <View
                  style={[
                    styles.rteToolbar,
                    { backgroundColor: surfaceCardBg, borderBottomColor: subtleBorder },
                  ]}
                >
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.rteToolsRow}
                  >
                    {(
                      [
                        { cmd: "bold", label: "Bold", icon: <Bold size={15} color={tokens.textPrimary} /> },
                        { cmd: "italic", label: "Italic", icon: <Italic size={15} color={tokens.textPrimary} /> },
                        { cmd: "underline", label: "Underline", icon: <Underline size={15} color={tokens.textPrimary} /> },
                        { cmd: "bullet", label: "Bulleted list", icon: <List size={15} color={tokens.textPrimary} /> },
                        { cmd: "numbered", label: "Numbered list", icon: <ListOrdered size={15} color={tokens.textPrimary} /> },
                        { cmd: "sup", label: "Superscript", icon: <Superscript size={15} color={tokens.textPrimary} /> },
                        { cmd: "sub", label: "Subscript", icon: <Subscript size={15} color={tokens.textPrimary} /> },
                      ] as const
                    ).map((tool) => (
                      <Pressable
                        key={tool.cmd}
                        onPress={() => applyFormat(tool.cmd)}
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
                    <Pressable
                      onPress={() => {
                        setUrlInput("https://");
                        setPickerModal("linkUrl");
                      }}
                      accessibilityLabel="Insert link"
                      style={[styles.rteToolBtn, webNoOutline]}
                    >
                      <LinkIcon size={15} color={tokens.textPrimary} />
                    </Pressable>
                  </ScrollView>

                  <Pressable
                    onPress={() => setEditorExpanded((v) => !v)}
                    accessibilityLabel="Toggle expanded editor"
                    style={[styles.rteToolBtn, webNoOutline]}
                  >
                    {editorExpanded ? (
                      <Minimize2 size={15} color={tokens.primary} />
                    ) : (
                      <Maximize2 size={15} color={tokens.textMuted} />
                    )}
                  </Pressable>
                </View>

                <TextInput
                  value={statement}
                  onChangeText={(txt) => {
                    setStatement(txt.slice(0, 500));
                    setDirty(true);
                    setStatementError(null);
                  }}
                  maxLength={500}
                  placeholder="Write the question statement..."
                  placeholderTextColor={tokens.textMuted}
                  multiline
                  style={[
                    styles.rteInput,
                    webNoOutline,
                    {
                      color: tokens.textPrimary,
                      minHeight: editorExpanded ? 180 : 92,
                    },
                  ]}
                />

                <View style={styles.rteBottomRow}>
                  {statementError ? (
                    <Text style={[styles.errText, { color: tokens.pinkTintText, flex: 1 }]}>
                      {statementError}
                    </Text>
                  ) : (
                    <View style={{ flex: 1 }} />
                  )}
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: "500",
                      fontVariant: ["tabular-nums"],
                      color: statement.length >= 500 ? tokens.pinkTintText : tokens.textMuted,
                    }}
                  >
                    {statement.length} / 500
                  </Text>
                </View>
              </View>

              {/* Image Attachment */}
              <View
                style={[
                  styles.imageRowCard,
                  { backgroundColor: inputBg, borderColor: subtleBorder },
                ]}
              >
                <View style={styles.rowCenterFlex}>
                  <View style={[styles.imageIconBox, { backgroundColor: tokens.lavenderBg }]}>
                    <ImageIcon size={18} color={tokens.primary} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.settingTitle, { color: tokens.textPrimary }]}>
                      Add Image{" "}
                      <Text style={{ fontWeight: "500", color: tokens.textMuted }}>
                        (Optional)
                      </Text>
                    </Text>
                    <Text style={[styles.settingSub, { color: tokens.textMuted }]}>
                      JPG, PNG up to 5 MB
                    </Text>
                  </View>
                </View>

                <Pressable onPress={() => pickImageFile("statement")} style={webNoOutline}>
                  <LinearGradient
                    colors={ACTIVE_GRADIENT}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.chooseFileBtn}
                  >
                    <Text style={styles.chooseFileText}>Choose File</Text>
                  </LinearGradient>
                </Pressable>
              </View>

              {imageDataUrl ? (
                <View
                  style={[
                    styles.previewBox,
                    { backgroundColor: inputBg, borderColor: subtleBorder },
                  ]}
                >
                  <Image
                    source={{ uri: imageDataUrl }}
                    alt="Question attachment preview"
                    accessibilityLabel="Question attachment preview"
                    resizeMode="contain"
                    style={styles.previewImage}
                  />
                  <Pressable
                    onPress={() => {
                      setImageDataUrl(null);
                      setDirty(true);
                    }}
                    accessibilityLabel="Remove attached image"
                    style={[
                      styles.removeImgBtn,
                      webNoOutline,
                      { backgroundColor: tokens.pinkTintBg },
                    ]}
                  >
                    <X size={15} color={tokens.pinkTintText} />
                  </Pressable>
                </View>
              ) : null}
            </View>
          </StaggeredSection>

          {/* Section 3: Dynamic Options / Answer Card */}
          <StaggeredSection index={2}>
            <Animated.View
              style={[
                styles.elevatedCard,
                { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                typeTransitionStyle,
              ]}
            >
              {questionType === "MCQ" ? (
                <>
                  <View style={styles.mcqHeaderRow}>
                    <View style={styles.rowCenter}>
                      <List size={20} color={tokens.primary} />
                      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        Options (MCQ) <Text style={{ color: tokens.pink }}>*</Text>
                      </Text>
                    </View>

                    <View style={styles.rowCenter}>
                      <Text style={{ fontSize: 11.5, color: tokens.textMuted, fontWeight: "500" }}>
                        Single Correct
                      </Text>
                      <AnimatedSwitch
                        value={singleCorrect}
                        onToggle={toggleSingleCorrectMode}
                        accessibilityLabel="Toggle Single Correct Answer"
                        trackOffColor={subtleBorder}
                      />
                    </View>
                  </View>

                  <View style={{ gap: 8 }}>
                    {options.map((opt, idx) => (
                      <View
                        key={opt.id}
                        style={[
                          styles.optRow,
                          {
                            backgroundColor: opt.correct ? tokens.lavenderBg : "transparent",
                          },
                        ]}
                      >
                        <Pressable
                          onPress={() => handleToggleOptionCorrect(idx)}
                          accessibilityRole={singleCorrect ? "radio" : "checkbox"}
                          accessibilityState={{ checked: opt.correct }}
                          accessibilityLabel={`Mark option ${LETTERS[idx]} correct`}
                          style={webNoOutline}
                        >
                          <View
                            style={[
                              singleCorrect ? styles.radioCircle : styles.checkSquare,
                              {
                                borderColor: opt.correct ? tokens.primary : subtleBorder,
                                backgroundColor:
                                  opt.correct && !singleCorrect
                                    ? tokens.primary
                                    : surfaceCardBg,
                                borderWidth: opt.correct && singleCorrect ? 5 : 1.5,
                              },
                            ]}
                          >
                            {opt.correct && !singleCorrect ? (
                              <Check size={11} color="#FFFFFF" />
                            ) : null}
                          </View>
                        </Pressable>

                        <View
                          style={[
                            styles.letterBadge,
                            {
                              backgroundColor: opt.correct ? tokens.primary : tokens.lavenderBg,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: "700",
                              color: opt.correct ? "#FFFFFF" : tokens.primary,
                            }}
                          >
                            {LETTERS[idx] ?? String(idx + 1)}
                          </Text>
                        </View>

                        <TextInput
                          value={opt.text}
                          onChangeText={(txt) => {
                            setDirty(true);
                            setOptionsError(null);
                            setOptions((prev) =>
                              prev.map((o, i) => (i === idx ? { ...o, text: txt } : o)),
                            );
                          }}
                          placeholder={`Option ${LETTERS[idx] ?? String(idx + 1)}`}
                          placeholderTextColor={tokens.textMuted}
                          style={[
                            styles.optTextInput,
                            webNoOutline,
                            {
                              backgroundColor: inputBg,
                              borderColor: subtleBorder,
                              color: tokens.textPrimary,
                            },
                          ]}
                        />

                        <View style={styles.optActionBtns}>
                          <Pressable
                            onPress={() => handleMoveOption(idx, -1)}
                            disabled={idx === 0}
                            accessibilityLabel="Move option up"
                            style={[webNoOutline, { opacity: idx === 0 ? 0.3 : 1, padding: 2 }]}
                          >
                            <ArrowUp size={13} color={tokens.textMuted} />
                          </Pressable>
                          <Pressable
                            onPress={() => handleMoveOption(idx, 1)}
                            disabled={idx === options.length - 1}
                            accessibilityLabel="Move option down"
                            style={[
                              webNoOutline,
                              { opacity: idx === options.length - 1 ? 0.3 : 1, padding: 2 },
                            ]}
                          >
                            <ArrowDown size={13} color={tokens.textMuted} />
                          </Pressable>
                        </View>

                        <Pressable
                          onPress={() => {
                            if (options.length <= 2) {
                              showToast("Minimum of 2 options required", false);
                              return;
                            }
                            setDirty(true);
                            setOptions((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          accessibilityLabel={`Delete option ${LETTERS[idx]}`}
                          style={[
                            styles.delOptBtn,
                            webNoOutline,
                            { backgroundColor: tokens.pinkTintBg },
                          ]}
                        >
                          <Trash2 size={14} color={tokens.pinkTintText} />
                        </Pressable>
                      </View>
                    ))}
                  </View>

                  <View style={styles.mcqFooterRow}>
                    <Pressable
                      onPress={handleAddOption}
                      style={[
                        styles.addOptBtn,
                        webNoOutline,
                        { backgroundColor: surfaceCardBg, borderColor: tokens.primary },
                      ]}
                    >
                      <PlusCircle size={15} color={tokens.primary} />
                      <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.primary }}>
                        Add Option
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={handleShuffleOptions}
                      style={[
                        styles.shuffleOptBtn,
                        webNoOutline,
                        { backgroundColor: tokens.lavenderBg },
                      ]}
                    >
                      <Shuffle size={15} color={tokens.primary} />
                      <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.primary }}>
                        Shuffle Options
                      </Text>
                    </Pressable>
                  </View>
                </>
              ) : questionType === "TRUE_FALSE" ? (
                <>
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Correct Answer <Text style={{ color: tokens.pink }}>*</Text>
                  </Text>
                  <View style={styles.twoColRow}>
                    {(["True", "False"] as const).map((val) => {
                      const active = tfAnswer === val;
                      return (
                        <Pressable
                          key={val}
                          onPress={() => {
                            setTfAnswer(val);
                            setDirty(true);
                          }}
                          style={[
                            styles.tfCard,
                            webNoOutline,
                            {
                              backgroundColor: active ? tokens.lavenderBg : inputBg,
                              borderColor: active ? tokens.primary : subtleBorder,
                              borderWidth: active ? 2 : 1,
                            },
                          ]}
                        >
                          <View
                            style={[
                              styles.radioCircle,
                              {
                                borderColor: active ? tokens.primary : subtleBorder,
                                borderWidth: active ? 5 : 1.5,
                                backgroundColor: surfaceCardBg,
                              },
                            ]}
                          />
                          <Text
                            style={{
                              fontSize: 13,
                              fontWeight: "600",
                              color: active ? tokens.primary : tokens.textPrimary,
                            }}
                          >
                            {val}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : (
                <>
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Expected Answer <Text style={{ color: tokens.pink }}>*</Text>
                  </Text>
                  <TextInput
                    value={expectedAnswer}
                    onChangeText={(txt) => {
                      setExpectedAnswer(txt);
                      setDirty(true);
                      setOptionsError(null);
                    }}
                    placeholder="Enter the model answer or key points..."
                    placeholderTextColor={tokens.textMuted}
                    multiline
                    numberOfLines={3}
                    style={[
                      styles.multilineInput,
                      webNoOutline,
                      { backgroundColor: inputBg, borderColor: subtleBorder, color: tokens.textPrimary },
                    ]}
                  />
                </>
              )}

              {optionsError ? (
                <Text style={[styles.errText, { color: tokens.pinkTintText }]}>
                  {optionsError}
                </Text>
              ) : null}
            </Animated.View>
          </StaggeredSection>

          {/* Section 4: Collapsible Explanation */}
          <StaggeredSection index={3}>
            <View
              style={[
                styles.elevatedCard,
                { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
              ]}
            >
              <Pressable
                onPress={() => setExplanationOpen((v) => !v)}
                accessibilityState={{ expanded: explanationOpen }}
                style={[styles.expToggleRow, webNoOutline]}
              >
                <View style={styles.rowCenter}>
                  <Lightbulb size={20} color={tokens.primary} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Explanation{" "}
                    <Text style={{ fontWeight: "500", color: tokens.textMuted, fontSize: 12 }}>
                      (Optional)
                    </Text>
                  </Text>
                </View>
                <View
                  style={{
                    transform: [{ rotate: explanationOpen ? "180deg" : "0deg" }],
                  }}
                >
                  <ChevronDown size={20} color={tokens.textMuted} />
                </View>
              </Pressable>

              {explanationOpen ? (
                <View style={[styles.expBody, { borderTopColor: subtleBorder }]}>
                  <TextInput
                    value={explanation}
                    onChangeText={(txt) => {
                      setExplanation(txt.slice(0, 500));
                      setDirty(true);
                    }}
                    maxLength={500}
                    placeholder="Explain the solution steps or why the answer is correct..."
                    placeholderTextColor={tokens.textMuted}
                    multiline
                    numberOfLines={3}
                    style={[
                      styles.multilineInput,
                      webNoOutline,
                      { backgroundColor: inputBg, borderColor: subtleBorder, color: tokens.textPrimary },
                    ]}
                  />
                  <View style={styles.expFooterRow}>
                    <Pressable
                      onPress={() => pickImageFile("explanation")}
                      style={[
                        styles.expImgBtn,
                        webNoOutline,
                        { backgroundColor: tokens.lavenderBg },
                      ]}
                    >
                      <ImagePlus size={15} color={tokens.primary} />
                      <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.primary }}>
                        Attach Solution Image
                      </Text>
                    </Pressable>
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: "500",
                        fontVariant: ["tabular-nums"],
                        color: tokens.textMuted,
                      }}
                    >
                      {explanation.length} / 500
                    </Text>
                  </View>

                  {explanationImageDataUrl ? (
                    <View
                      style={[
                        styles.previewBox,
                        { backgroundColor: inputBg, borderColor: subtleBorder },
                      ]}
                    >
                      <Image
                        source={{ uri: explanationImageDataUrl }}
                        alt="Solution explanation image"
                        accessibilityLabel="Solution explanation image"
                        resizeMode="contain"
                        style={styles.previewImage}
                      />
                      <Pressable
                        onPress={() => {
                          setExplanationImageDataUrl(null);
                          setDirty(true);
                        }}
                        accessibilityLabel="Remove solution image"
                        style={[
                          styles.removeImgBtn,
                          webNoOutline,
                          { backgroundColor: tokens.pinkTintBg },
                        ]}
                      >
                        <X size={15} color={tokens.pinkTintText} />
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              ) : null}
            </View>
          </StaggeredSection>
        </View>
      </ScreenScaffold>

      {/* Fixed Bottom Action Bar */}
      <View
        style={[
          styles.fixedBar,
          { backgroundColor: surfaceCardBg, borderTopColor: subtleBorder },
        ]}
      >
        <View style={[styles.fixedBarInner, { maxWidth: contentMaxWidth }]}>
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
            onPress={() => void handleSave()}
            disabled={saving}
            accessibilityLabel="Save Question"
            style={{ flex: 1 }}
          >
            <LinearGradient
              colors={ACTIVE_GRADIENT}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.saveGradBtn, { opacity: saving ? 0.65 : 1 }]}
            >
              <Check size={18} color="#FFFFFF" />
              <Text style={styles.saveBtnText}>
                {saving ? "Saving..." : "Save Question"}
              </Text>
            </LinearGradient>
          </AnimatedScaleTile>
        </View>
      </View>

      {/* Picker / URL Modal */}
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
                {pickerModal === "class"
                  ? "Select Class"
                  : pickerModal === "subject"
                    ? "Select Subject"
                    : pickerModal === "type"
                      ? "Select Question Type"
                      : pickerModal === "difficulty"
                        ? "Select Difficulty Level"
                        : pickerModal === "linkUrl"
                          ? "Insert Reference URL"
                          : "Attach Image URL"}
              </Text>
              <Pressable onPress={() => setPickerModal(null)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            {pickerModal === "linkUrl" || pickerModal === "imageUrl" || pickerModal === "expImageUrl" ? (
              <View style={{ gap: 10 }}>
                <TextInput
                  value={urlInput}
                  onChangeText={setUrlInput}
                  placeholder="https://..."
                  placeholderTextColor={tokens.textMuted}
                  autoCapitalize="none"
                  style={[
                    styles.optTextInput,
                    webNoOutline,
                    { backgroundColor: inputBg, borderColor: subtleBorder, color: tokens.textPrimary },
                  ]}
                />
                <PrimaryButton
                  label="Apply"
                  onPress={() => {
                    const clean = urlInput.trim();
                    if (!clean) return;
                    if (pickerModal === "linkUrl") {
                      setStatement((prev) => `${prev}${prev ? " " : ""}${clean}`.slice(0, 500));
                    } else if (pickerModal === "imageUrl") {
                      setImageDataUrl(clean);
                    } else {
                      setExplanationImageDataUrl(clean);
                    }
                    setDirty(true);
                    setPickerModal(null);
                  }}
                />
              </View>
            ) : (
              <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8 }}>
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

                {pickerModal === "type"
                  ? QUESTION_TYPE_OPTIONS.map((opt) => {
                      const active = opt.value === questionType;
                      return (
                        <Pressable
                          key={opt.value}
                          onPress={() => {
                            setQuestionType(opt.value);
                            setOptionsError(null);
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
                            {opt.label}
                          </Text>
                          {active ? <Check size={16} color={tokens.primary} /> : null}
                        </Pressable>
                      );
                    })
                  : null}

                {pickerModal === "difficulty"
                  ? DIFFICULTY_OPTIONS.map((d) => {
                      const active = d === difficulty;
                      return (
                        <Pressable
                          key={d}
                          onPress={() => {
                            setDifficulty(d);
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
                            {d}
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
              Discard Unsaved Changes?
            </Text>
            <Text style={{ fontSize: 12.5, color: tokens.textMuted, lineHeight: 18 }}>
              You have entered question details. Going back will discard your changes.
            </Text>
            <View style={[styles.twoColRow, { marginTop: 8 }]}>
              <Pressable
                onPress={() => setUnsavedModalOpen(false)}
                style={[
                  styles.dialogBtn,
                  webNoOutline,
                  { backgroundColor: inputBg, borderColor: subtleBorder, borderWidth: 1 },
                ]}
              >
                <Text style={{ fontWeight: "600", color: tokens.textPrimary }}>Keep Editing</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setUnsavedModalOpen(false);
                  router.back();
                }}
                style={[
                  styles.dialogBtn,
                  webNoOutline,
                  { backgroundColor: tokens.pinkTintBg },
                ]}
              >
                <Text style={{ fontWeight: "700", color: tokens.pinkTintText }}>Discard</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Toast */}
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
    </View>
  );
}

const styles = StyleSheet.create({
  elevatedCard: {
    borderRadius: RADII.hero,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm + 2,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  cardHeader: {
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  twoColRow: {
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
  selectBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 9,
  },
  selectText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
  },
  iconInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 8,
  },
  innerInput: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
    paddingVertical: 0,
    minWidth: 0,
  },
  tagsBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 8,
  },
  tagsChipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  tagChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  errText: {
    fontSize: 12,
    fontWeight: "600",
  },
  rowCenter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  rowCenterFlex: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  rteBox: {
    borderRadius: RADII.card,
    overflow: "hidden",
  },
  rteToolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderBottomWidth: 1,
  },
  rteToolsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  rteToolBtn: {
    width: 28,
    height: 28,
    borderRadius: RADII.input,
    alignItems: "center",
    justifyContent: "center",
  },
  rteInput: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 19,
    textAlignVertical: "top",
  },
  rteBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingBottom: 8,
  },
  imageRowCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 10,
  },
  imageIconBox: {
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
    fontSize: 11.5,
    fontWeight: "500",
  },
  chooseFileBtn: {
    borderRadius: RADII.input,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chooseFileText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  previewBox: {
    position: "relative",
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 8,
  },
  previewImage: {
    width: "100%",
    height: 150,
    borderRadius: RADII.input,
  },
  removeImgBtn: {
    position: "absolute",
    top: 12,
    right: 12,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  mcqHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  switchTrack: {
    width: 38,
    height: 22,
    borderRadius: 11,
    padding: 2,
    justifyContent: "center",
  },
  switchKnob: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#FFFFFF",
  },
  optRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.card,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  radioCircle: {
    width: 17,
    height: 17,
    borderRadius: 9,
  },
  checkSquare: {
    width: 17,
    height: 17,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  letterBadge: {
    width: 28,
    height: 28,
    borderRadius: RADII.input,
    alignItems: "center",
    justifyContent: "center",
  },
  optTextInput: {
    flex: 1,
    minWidth: 0,
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 12.5,
    fontWeight: "500",
  },
  optActionBtns: {
    flexDirection: "column",
    alignItems: "center",
  },
  delOptBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  mcqFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 4,
  },
  addOptBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  shuffleOptBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  tfCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADII.card,
    padding: 12,
  },
  multilineInput: {
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: "500",
    textAlignVertical: "top",
    minHeight: 84,
  },
  expToggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  expBody: {
    borderTopWidth: 1,
    paddingTop: 10,
    gap: 8,
  },
  expFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  expImgBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: RADII.input,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  fixedBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    borderTopWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    shadowColor: "#080B63",
    shadowOpacity: 0.1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
    elevation: 6,
  },
  fixedBarInner: {
    width: "100%",
    alignSelf: "center",
    flexDirection: "row",
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    borderRadius: RADII.hero,
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  saveGradBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: RADII.hero,
    paddingVertical: 13,
    shadowColor: "#6815F5",
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  saveBtnText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#FFFFFF",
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
  },
  dialogBtn: {
    flex: 1,
    borderRadius: RADII.input,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  toastPill: {
    position: "absolute",
    bottom: 80,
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
