import React, { useMemo, useState } from "react";
import {
  Image,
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
import {
  BarChart2,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  Folder,
  Globe,
  HelpCircle,
  Layers,
  Library,
  MoreHorizontal,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  type QuestionBankCategoryDTO,
  type QuestionBankColorTone,
  type QuestionBankItemDTO,
  type QuestionBankSetDTO,
  type QuestionBankSetStatusV2,
  type QuestionBankWorkspaceResponse,
  type TeacherQuestionDifficulty,
  type TeacherQuestionType,
} from "@scholonix/mobile-shared";

export type QuestionBankTab = "questions" | "sets" | "shared" | "categories";

const ACTIVE_GRADIENT: readonly [string, string, string] = ["#A52BFF", "#6815F5", "#1535D9"];
const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

const TYPE_OPTIONS: Array<{ value: "ALL" | TeacherQuestionType; label: string }> = [
  { value: "ALL", label: "All Types" },
  { value: "MCQ", label: "MCQ" },
  { value: "SHORT", label: "Short Answer" },
  { value: "LONG", label: "Long Answer" },
  { value: "TRUE_FALSE", label: "True / False" },
  { value: "FILL_BLANK", label: "Fill in the Blanks" },
  { value: "NUMERICAL", label: "Numerical" },
];

const DIFF_OPTIONS: Array<"ALL" | TeacherQuestionDifficulty> = ["ALL", "Easy", "Medium", "Hard"];
const COLOR_TONES: QuestionBankColorTone[] = ["purple", "blue", "green", "amber", "pink", "teal"];

function typeLabel(t: TeacherQuestionType): string {
  switch (t) {
    case "SHORT":
      return "Short Answer";
    case "LONG":
      return "Long Answer";
    case "TRUE_FALSE":
      return "True / False";
    case "FILL_BLANK":
      return "Fill in the Blanks";
    case "NUMERICAL":
      return "Numerical";
    default:
      return "MCQ";
  }
}

export interface TeacherQuestionBankViewProps {
  mode: "light" | "dark";
  workspace: QuestionBankWorkspaceResponse | undefined;
  activeTab: QuestionBankTab;
  onChangeTab: (tab: QuestionBankTab) => void;
  filters: {
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    topic: string;
    questionType: "ALL" | TeacherQuestionType;
    difficulty: "ALL" | TeacherQuestionDifficulty;
    sourceScope: "ALL" | "DEPARTMENT" | "SCHOOL_BANK";
    search: string;
    page: number;
  };
  onChangeFilters: (next: Partial<TeacherQuestionBankViewProps["filters"]>) => void;
  saving?: boolean;
  onPressAddQuestion: () => void;
  onPressCreateSet: (preselectIds?: string[]) => void;
  onPressFavorites: () => void;
  onSaveQuestionQuickEdit: (payload: {
    id: string;
    prompt: string;
    topic: string;
    marks: number;
    category: QuestionBankItemDTO;
  }) => Promise<void>;
  onDeleteQuestion: (id: string) => Promise<void>;
  onBulkDeleteQuestions: (ids: string[]) => Promise<void>;
  onToggleFavoriteQuestion: (item: QuestionBankItemDTO) => Promise<void>;
  onDeleteSet: (setId: string) => Promise<void>;
  onTogglePublishSet: (set: QuestionBankSetDTO) => Promise<void>;
  onCloneSharedSet: (setId: string) => Promise<void>;
  onCreateCategory: (payload: {
    name: string;
    description?: string;
    colorTone: QuestionBankColorTone;
  }) => Promise<void>;
}

export function TeacherQuestionBankView({
  mode,
  workspace,
  activeTab,
  onChangeTab,
  filters,
  onChangeFilters,
  saving = false,
  onPressAddQuestion,
  onPressCreateSet,
  onPressFavorites,
  onSaveQuestionQuickEdit,
  onDeleteQuestion,
  onBulkDeleteQuestions,
  onToggleFavoriteQuestion,
  onDeleteSet,
  onTogglePublishSet,
  onCloneSharedSet,
  onCreateCategory,
}: TeacherQuestionBankViewProps) {
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const isDark = mode === "dark";
  const cardBg = isDark ? tokens.surfaceCard : "#FFFFFF";
  const inputBg = isDark ? tokens.surfaceElevated : "#F7F8FF";
  const border = isDark ? tokens.surfaceBorder : "#E5E7F5";

  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [pickerOpen, setPickerOpen] = useState<null | "year" | "class" | "subject">(null);
  const [editTarget, setEditTarget] = useState<QuestionBankItemDTO | null>(null);
  const [editPrompt, setEditPrompt] = useState("");
  const [editTopic, setEditTopic] = useState("");
  const [editMarks, setEditMarks] = useState("1");

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const [catTone, setCatTone] = useState<QuestionBankColorTone>("purple");

  const [previewSet, setPreviewSet] = useState<QuestionBankSetDTO | null>(null);

  const stats = workspace?.stats ?? {
    totalQuestions: 0,
    usedInExams: 0,
    questionSets: 0,
    categories: 0,
  };
  const questionPage = workspace?.questions ?? {
    items: [],
    total: 0,
    page: 1,
    pageSize: 4,
    totalPages: 1,
  };
  const sets = workspace?.sets ?? [];
  const sharedSets = workspace?.sharedSets ?? [];
  const categories = workspace?.categories ?? [];
  const filterOptions = workspace?.filterOptions ?? {
    academicYears: ["2026-2027", "2025-2026"],
    classes: [],
    subjects: [],
  };

  const selectedClassLabel = useMemo(() => {
    if (!filters.className || filters.className === "ALL") return "All Classes";
    const found = filterOptions.classes.find(
      (c) => c.className === filters.className && c.sectionName === filters.sectionName,
    );
    if (found) return found.label;
    return `${filters.className} – ${filters.sectionName || "A"}`;
  }, [filterOptions.classes, filters.className, filters.sectionName]);

  const typeBadge = (qt: TeacherQuestionType) => {
    if (qt === "SHORT") return { bg: tokens.blueTintBg, fg: tokens.blueTintText };
    if (qt === "LONG") return { bg: tokens.successTintBg, fg: tokens.successTintText };
    if (qt === "TRUE_FALSE") return { bg: tokens.pinkTintBg, fg: tokens.pinkTintText };
    if (qt === "FILL_BLANK" || qt === "NUMERICAL") {
      return { bg: tokens.warningTintBg, fg: tokens.warningTintText };
    }
    return { bg: tokens.lavenderBg, fg: tokens.primary };
  };

  const diffColor = (diff: TeacherQuestionDifficulty) => {
    if (diff === "Easy") return tokens.successTintText;
    if (diff === "Hard") return tokens.pinkTintText;
    return tokens.warningTintText;
  };

  const toneStyle = (tone: QuestionBankColorTone) => {
    switch (tone) {
      case "blue":
        return { bg: tokens.blueTintBg, fg: tokens.blueTintText };
      case "green":
        return { bg: tokens.successTintBg, fg: tokens.successTintText };
      case "amber":
        return { bg: tokens.warningTintBg, fg: tokens.warningTintText };
      case "pink":
        return { bg: tokens.pinkTintBg, fg: tokens.pinkTintText };
      case "teal":
        return { bg: tokens.tealTintBg, fg: tokens.tealTintText };
      default:
        return { bg: tokens.lavenderBg, fg: tokens.primary };
    }
  };

  const setStatusBadge = (status: QuestionBankSetStatusV2) => {
    if (status === "PUBLISHED") return { bg: tokens.successTintBg, fg: tokens.successTintText, label: "Published" };
    if (status === "READY") return { bg: tokens.blueTintBg, fg: tokens.blueTintText, label: "Ready" };
    return { bg: tokens.warningTintBg, fg: tokens.warningTintText, label: "Draft" };
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openEditModal = (item: QuestionBankItemDTO) => {
    setEditTarget(item);
    setEditPrompt(item.prompt);
    setEditTopic(item.topic || "General");
    setEditMarks(String(item.marks || 1));
  };

  const handleSaveEdit = async () => {
    if (!editTarget || !editPrompt.trim()) return;
    await onSaveQuestionQuickEdit({
      id: editTarget.id,
      prompt: editPrompt.trim(),
      topic: editTopic.trim() || "General",
      marks: Math.max(1, Math.min(200, Math.round(Number(editMarks) || 1))),
      category: editTarget,
    });
    setEditTarget(null);
  };

  const handleSubmitCategory = async () => {
    if (!catName.trim()) return;
    await onCreateCategory({
      name: catName.trim(),
      description: catDesc.trim() || undefined,
      colorTone: catTone,
    });
    setCatName("");
    setCatDesc("");
    setCatTone("purple");
    setCatModalOpen(false);
  };

  const storageLabel =
    workspace?.storage?.activeProvider === "r2"
      ? "Cloudflare R2 Storage"
      : workspace?.storage?.activeProvider === "imagekit"
        ? "ImageKit CDN • R2 Ready"
        : "Pluggable Storage (ImageKit / R2 Ready)";

  return (
    <View style={{ gap: 12 }}>
      {/* 3 Compact Filter Dropdowns */}
      <View style={[styles.filterCard, { backgroundColor: cardBg, borderColor: border }]}>
        <Pressable
          onPress={() => setPickerOpen("year")}
          style={[styles.selectPill, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
        >
          <Text style={[styles.selectPillText, { color: tokens.textPrimary }]} numberOfLines={1}>
            {filters.academicYear ? filters.academicYear.replace("-", " – ") : "All Years"}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setPickerOpen("class")}
          style={[styles.selectPill, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
        >
          <Text style={[styles.selectPillText, { color: tokens.textPrimary }]} numberOfLines={1}>
            {selectedClassLabel}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setPickerOpen("subject")}
          style={[styles.selectPill, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
        >
          <Text style={[styles.selectPillText, { color: tokens.textPrimary }]} numberOfLines={1}>
            {filters.subjectName && filters.subjectName !== "ALL" ? filters.subjectName : "All Subjects"}
          </Text>
        </Pressable>
      </View>

      {/* 4 Navigation Tabs */}
      <View style={[styles.tabBar, { backgroundColor: cardBg, borderColor: border }]}>
        {(
          [
            { key: "questions", label: "Questions" },
            { key: "sets", label: "My Sets" },
            { key: "shared", label: "Shared" },
            { key: "categories", label: "Categories" },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => onChangeTab(tab.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.tabPress, webNoOutline]}
            >
              {active ? (
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.tabActiveGrad}
                >
                  <Text style={styles.tabActiveText} numberOfLines={1}>
                    {tab.label}
                  </Text>
                </LinearGradient>
              ) : (
                <Text
                  style={[styles.tabInactiveText, { color: tokens.textPrimary }]}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>

      {/* Storage indicator pill */}
      <View style={styles.storageNoteRow}>
        <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.textMuted }}>
          {storageLabel}
        </Text>
        {filters.topic ? (
          <Pressable
            onPress={() => onChangeFilters({ topic: "", page: 1 })}
            style={[styles.clearTopicChip, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
          >
            <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primary }}>
              Topic: {filters.topic} ×
            </Text>
          </Pressable>
        ) : null}
      </View>

      {/* QUESTIONS TAB */}
      {activeTab === "questions" ? (
        <View style={{ gap: 10 }}>
          {/* 4 Stat Cards */}
          <View style={styles.statsRow}>
            {[
              { label: "Total Questions", val: stats.totalQuestions, icon: <HelpCircle size={17} color={tokens.primary} />, bg: tokens.lavenderBg },
              { label: "Used in Exams", val: stats.usedInExams, icon: <CheckCircle2 size={17} color={tokens.successTintText} />, bg: tokens.successTintBg },
              { label: "Question Sets", val: stats.questionSets, icon: <Layers size={17} color={tokens.warningTintText} />, bg: tokens.warningTintBg },
              { label: "Categories", val: stats.categories, icon: <Folder size={17} color={tokens.blueTintText} />, bg: tokens.blueTintBg },
            ].map((st) => (
              <View
                key={st.label}
                style={[styles.statCard, { backgroundColor: cardBg, borderColor: border }]}
              >
                <View style={[styles.statIcon, { backgroundColor: st.bg }]}>{st.icon}</View>
                <Text style={[styles.statValue, { color: tokens.textPrimary }]}>
                  {st.val.toLocaleString()}
                </Text>
                <Text style={[styles.statLabel, { color: tokens.textMuted }]} numberOfLines={2}>
                  {st.label}
                </Text>
              </View>
            ))}
          </View>

          {/* Search + Filter + Add Question */}
          <View style={styles.actionRow}>
            <View style={[styles.searchBox, { backgroundColor: cardBg, borderColor: border }]}>
              <Search size={16} color={tokens.textMuted} />
              <TextInput
                value={filters.search}
                onChangeText={(txt) => onChangeFilters({ search: txt, page: 1 })}
                placeholder="Search questions, topics..."
                placeholderTextColor={tokens.textMuted}
                style={[styles.searchInput, webNoOutline, { color: tokens.textPrimary }]}
              />
            </View>
            <Pressable
              onPress={() => setFilterDrawerOpen((v) => !v)}
              accessibilityLabel="Toggle filters"
              style={[
                styles.iconBtn,
                webNoOutline,
                {
                  backgroundColor: filterDrawerOpen ? tokens.lavenderBg : cardBg,
                  borderColor: filterDrawerOpen ? tokens.primary : border,
                },
              ]}
            >
              <SlidersHorizontal size={17} color={tokens.primary} />
            </Pressable>
            <Pressable onPress={onPressAddQuestion} style={webNoOutline}>
              <LinearGradient colors={ACTIVE_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.ctaPill}>
                <Plus size={15} color="#FFFFFF" />
                <Text style={styles.ctaPillText}>Add Question</Text>
              </LinearGradient>
            </Pressable>
          </View>

          {/* Expandable Filter Drawer */}
          {filterDrawerOpen ? (
            <View style={[styles.drawerCard, { backgroundColor: cardBg, borderColor: border }]}>
              <View style={styles.drawerHeader}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                  Filter Questions
                </Text>
                <Pressable
                  onPress={() =>
                    onChangeFilters({
                      questionType: "ALL",
                      difficulty: "ALL",
                      topic: "",
                      search: "",
                      page: 1,
                    })
                  }
                  style={webNoOutline}
                >
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                    Reset
                  </Text>
                </Pressable>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {TYPE_OPTIONS.map((opt) => {
                  const active = filters.questionType === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => onChangeFilters({ questionType: opt.value, page: 1 })}
                      style={[
                        styles.chip,
                        webNoOutline,
                        {
                          backgroundColor: active ? tokens.primary : inputBg,
                          borderColor: active ? tokens.primary : border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: "700", color: active ? "#FFFFFF" : tokens.textPrimary }}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                {DIFF_OPTIONS.map((diff) => {
                  const active = filters.difficulty === diff;
                  return (
                    <Pressable
                      key={diff}
                      onPress={() => onChangeFilters({ difficulty: diff, page: 1 })}
                      style={[
                        styles.chip,
                        webNoOutline,
                        {
                          backgroundColor: active ? tokens.primary : inputBg,
                          borderColor: active ? tokens.primary : border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: "700", color: active ? "#FFFFFF" : tokens.textPrimary }}>
                        {diff === "ALL" ? "All Levels" : diff}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {/* Bulk Selection Bar */}
          {selectedIds.size > 0 ? (
            <View style={[styles.bulkBar, { backgroundColor: tokens.lavenderBg, borderColor: tokens.primary }]}>
              <Text style={{ fontSize: 12.5, fontWeight: "800", color: tokens.primary }}>
                {selectedIds.size} selected
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable onPress={() => onPressCreateSet(Array.from(selectedIds))} style={webNoOutline}>
                  <LinearGradient colors={ACTIVE_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.bulkPrimary}>
                    <Text style={styles.bulkPrimaryText}>Create Set</Text>
                  </LinearGradient>
                </Pressable>
                <Pressable
                  onPress={async () => {
                    await onBulkDeleteQuestions(Array.from(selectedIds));
                    setSelectedIds(new Set());
                  }}
                  style={[styles.bulkDanger, webNoOutline, { backgroundColor: tokens.pinkTintBg }]}
                >
                  <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.pinkTintText }}>
                    Delete
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* Question Cards */}
          {questionPage.items.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: border }]}>
              <HelpCircle size={26} color={tokens.primary} />
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.textPrimary }}>
                No matching questions
              </Text>
              <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
                Add a new question or adjust your class, subject, or topic filters.
              </Text>
            </View>
          ) : (
            questionPage.items.map((item) => {
              const checked = selectedIds.has(item.id);
              const tb = typeBadge(item.questionType);
              return (
                <View
                  key={item.id}
                  style={[styles.qCard, { backgroundColor: cardBg, borderColor: border }]}
                >
                  <Pressable
                    onPress={() => toggleSelect(item.id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    style={[
                      styles.checkbox,
                      webNoOutline,
                      {
                        backgroundColor: checked ? tokens.primary : inputBg,
                        borderColor: checked ? tokens.primary : border,
                      },
                    ]}
                  >
                    {checked ? <Check size={12} color="#FFFFFF" /> : null}
                  </Pressable>
                  <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                    <View style={styles.qCardTop}>
                      <View style={[styles.badge, { backgroundColor: tb.bg }]}>
                        <Text style={[styles.badgeText, { color: tb.fg }]}>
                          {typeLabel(item.questionType)}
                        </Text>
                      </View>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                        <Pressable
                          onPress={() => void onToggleFavoriteQuestion(item)}
                          accessibilityLabel="Toggle favorite"
                          style={[styles.smallIconBtn, webNoOutline]}
                        >
                          <Star
                            size={15}
                            color={item.isFavorite ? tokens.pink : tokens.textMuted}
                            fill={item.isFavorite ? tokens.pink : "none"}
                          />
                        </Pressable>
                        <Pressable
                          onPress={() => openEditModal(item)}
                          accessibilityLabel="Edit question"
                          style={[styles.smallIconBtn, webNoOutline]}
                        >
                          <Edit3 size={15} color={tokens.textMuted} />
                        </Pressable>
                        <Pressable
                          onPress={() => openEditModal(item)}
                          accessibilityLabel="More options"
                          style={[styles.smallIconBtn, webNoOutline]}
                        >
                          <MoreHorizontal size={16} color={tokens.textMuted} />
                        </Pressable>
                      </View>
                    </View>
                    <Text style={[styles.qPrompt, { color: tokens.textPrimary }]}>{item.prompt}</Text>
                    {item.imageUrl ? (
                      <Image
                        source={{ uri: item.imageUrl }}
                        style={[styles.qThumb, { borderColor: border }]}
                        resizeMode="cover"
                        alt="Question diagram"
                        accessibilityLabel="Question diagram"
                      />
                    ) : null}
                    <View style={styles.qMetaRow}>
                      <View style={styles.qMetaItem}>
                        <BookOpen size={13} color={tokens.textMuted} />
                        <Text style={[styles.qMetaText, { color: tokens.textMuted }]}>
                          {item.topic || "General"}
                        </Text>
                      </View>
                      <View style={styles.qMetaItem}>
                        <BarChart2 size={13} color={diffColor(item.difficulty)} />
                        <Text style={[styles.qMetaText, { color: diffColor(item.difficulty), fontWeight: "700" }]}>
                          {item.difficulty}
                        </Text>
                      </View>
                      <View style={styles.qMetaItem}>
                        <Layers size={13} color={tokens.textMuted} />
                        <Text style={[styles.qMetaText, { color: tokens.textMuted }]}>
                          {item.marks} Marks
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>
              );
            })
          )}

          {/* Pagination */}
          {questionPage.total > 0 ? (
            <View style={styles.paginationRow}>
              <Pressable
                disabled={questionPage.page <= 1}
                onPress={() => onChangeFilters({ page: Math.max(1, questionPage.page - 1) })}
                style={[
                  styles.pageBtn,
                  webNoOutline,
                  { backgroundColor: cardBg, borderColor: border, opacity: questionPage.page <= 1 ? 0.45 : 1 },
                ]}
              >
                <ChevronLeft size={16} color={tokens.textMuted} />
              </Pressable>
              {Array.from({ length: Math.min(questionPage.totalPages, 5) }, (_, idx) => idx + 1).map(
                (pg) => {
                  const active = pg === questionPage.page;
                  return (
                    <Pressable key={pg} onPress={() => onChangeFilters({ page: pg })} style={webNoOutline}>
                      {active ? (
                        <LinearGradient colors={ACTIVE_GRADIENT} style={styles.pageNumActive}>
                          <Text style={styles.pageNumActiveText}>{pg}</Text>
                        </LinearGradient>
                      ) : (
                        <View style={[styles.pageBtn, { backgroundColor: cardBg, borderColor: border }]}>
                          <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.textPrimary }}>
                            {pg}
                          </Text>
                        </View>
                      )}
                    </Pressable>
                  );
                },
              )}
              <Pressable
                disabled={questionPage.page >= questionPage.totalPages}
                onPress={() =>
                  onChangeFilters({ page: Math.min(questionPage.totalPages, questionPage.page + 1) })
                }
                style={[
                  styles.pageBtn,
                  webNoOutline,
                  {
                    backgroundColor: cardBg,
                    borderColor: border,
                    opacity: questionPage.page >= questionPage.totalPages ? 0.45 : 1,
                  },
                ]}
              >
                <ChevronRight size={16} color={tokens.textMuted} />
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* MY SETS TAB */}
      {activeTab === "sets" ? (
        <View style={{ gap: 10 }}>
          <View style={styles.actionRow}>
            <View style={[styles.searchBox, { backgroundColor: cardBg, borderColor: border }]}>
              <Search size={16} color={tokens.textMuted} />
              <TextInput
                value={filters.search}
                onChangeText={(txt) => onChangeFilters({ search: txt, page: 1 })}
                placeholder="Search question sets..."
                placeholderTextColor={tokens.textMuted}
                style={[styles.searchInput, webNoOutline, { color: tokens.textPrimary }]}
              />
            </View>
            <Pressable onPress={() => onPressCreateSet()} style={webNoOutline}>
              <LinearGradient colors={ACTIVE_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.ctaPill}>
                <Plus size={15} color="#FFFFFF" />
                <Text style={styles.ctaPillText}>Create Set</Text>
              </LinearGradient>
            </Pressable>
          </View>

          {sets.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: border }]}>
              <Library size={26} color={tokens.primary} />
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.textPrimary }}>
                No question sets found
              </Text>
              <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
                Create a practice set, revision set, or exam paper to publish to students.
              </Text>
            </View>
          ) : (
            sets.map((s) => {
              const sb = setStatusBadge(s.status);
              return (
                <View key={s.id} style={[styles.setCard, { backgroundColor: cardBg, borderColor: border }]}>
                  <View style={styles.setCardTop}>
                    <View style={[styles.setIconBox, { backgroundColor: tokens.lavenderBg }]}>
                      <Library size={20} color={tokens.primary} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.setTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                        {s.title}
                      </Text>
                      <Text style={{ fontSize: 12, color: tokens.textMuted, marginTop: 2 }}>
                        {s.questionsCount} Questions • {s.totalMarks} Marks
                      </Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: sb.bg }]}>
                      <Text style={[styles.badgeText, { color: sb.fg }]}>{sb.label}</Text>
                    </View>
                  </View>
                  <View style={[styles.setFooter, { borderTopColor: border }]}>
                    <Pressable
                      disabled={saving}
                      onPress={() => void onTogglePublishSet(s)}
                      style={[
                        styles.pubToggle,
                        webNoOutline,
                        {
                          backgroundColor: s.isPublishedToStudents ? tokens.successTintBg : inputBg,
                        },
                      ]}
                    >
                      <Globe
                        size={12}
                        color={s.isPublishedToStudents ? tokens.successTintText : tokens.textMuted}
                      />
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: "700",
                          color: s.isPublishedToStudents ? tokens.successTintText : tokens.textMuted,
                        }}
                      >
                        {s.isPublishedToStudents ? "Live for Students" : "Publish to Students"}
                      </Text>
                    </Pressable>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Pressable
                        onPress={() => setPreviewSet(s)}
                        style={[styles.openPill, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                          Open
                        </Text>
                      </Pressable>
                      <Pressable
                        disabled={saving}
                        onPress={() => void onDeleteSet(s.id)}
                        accessibilityLabel="Delete set"
                        style={[styles.delCircle, webNoOutline, { backgroundColor: tokens.pinkTintBg }]}
                      >
                        <Trash2 size={14} color={tokens.pinkTintText} />
                      </Pressable>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </View>
      ) : null}

      {/* SHARED TAB */}
      {activeTab === "shared" ? (
        <View style={{ gap: 10 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {(
              [
                { key: "ALL", label: "All" },
                { key: "DEPARTMENT", label: "Department" },
                { key: "SCHOOL_BANK", label: "School Bank" },
              ] as const
            ).map((sc) => {
              const active = filters.sourceScope === sc.key;
              return (
                <Pressable
                  key={sc.key}
                  onPress={() => onChangeFilters({ sourceScope: sc.key, page: 1 })}
                  style={webNoOutline}
                >
                  {active ? (
                    <LinearGradient colors={ACTIVE_GRADIENT} style={styles.filterChipActive}>
                      <Text style={styles.filterChipActiveText}>{sc.label}</Text>
                    </LinearGradient>
                  ) : (
                    <View style={[styles.filterChipIdle, { backgroundColor: cardBg, borderColor: border }]}>
                      <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.textPrimary }}>
                        {sc.label}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
            <Pressable
              onPress={onPressFavorites}
              style={[styles.filterChipIdle, webNoOutline, { backgroundColor: cardBg, borderColor: border }]}
            >
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                Favorites
              </Text>
            </Pressable>
          </ScrollView>

          {sharedSets.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: border }]}>
              <Layers size={26} color={tokens.primary} />
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.textPrimary }}>
                No shared packs yet
              </Text>
              <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
                Department or School Bank question packs published by faculty or admins appear here.
              </Text>
            </View>
          ) : (
            sharedSets.map((item) => (
              <View key={item.id} style={[styles.sharedCard, { backgroundColor: cardBg, borderColor: border }]}>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <View style={[styles.badge, { backgroundColor: tokens.blueTintBg, alignSelf: "flex-start" }]}>
                    <Text style={[styles.badgeText, { color: tokens.blueTintText }]}>
                      {item.sourceScope === "SCHOOL_BANK" ? "School Bank" : "Department"}
                    </Text>
                  </View>
                  <Text style={[styles.setTitle, { color: tokens.textPrimary }]}>{item.title}</Text>
                  <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                    {item.departmentLabel ? `${item.departmentLabel} • ` : ""}
                    {item.teacherName} • {item.questionsCount} Questions
                  </Text>
                </View>
                <Pressable
                  disabled={saving || item.isClonedByActor}
                  onPress={() => void onCloneSharedSet(item.id)}
                  style={webNoOutline}
                >
                  {item.isClonedByActor ? (
                    <View style={[styles.cloneDonePill, { backgroundColor: tokens.successTintBg }]}>
                      <Check size={14} color={tokens.successTintText} />
                      <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.successTintText }}>
                        Added
                      </Text>
                    </View>
                  ) : (
                    <LinearGradient colors={ACTIVE_GRADIENT} style={styles.cloneBtn}>
                      <Copy size={13} color="#FFFFFF" />
                      <Text style={styles.ctaPillText}>Clone</Text>
                    </LinearGradient>
                  )}
                </Pressable>
              </View>
            ))
          )}
        </View>
      ) : null}

      {/* CATEGORIES TAB */}
      {activeTab === "categories" ? (
        <View style={{ gap: 10 }}>
          <View style={styles.catHeader}>
            <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.textPrimary }}>
              Topic Categories
            </Text>
            <Pressable onPress={() => setCatModalOpen(true)} style={webNoOutline}>
              <LinearGradient colors={ACTIVE_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.ctaPill}>
                <Plus size={15} color="#FFFFFF" />
                <Text style={styles.ctaPillText}>Add Category</Text>
              </LinearGradient>
            </Pressable>
          </View>

          {categories.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: border }]}>
              <Folder size={26} color={tokens.primary} />
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.textPrimary }}>
                No categories yet
              </Text>
              <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
                Add topic categories like Trigonometry or Algebra to organize your Question Bank.
              </Text>
            </View>
          ) : (
            categories.map((cat: QuestionBankCategoryDTO) => {
              const ct = toneStyle(cat.colorTone);
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => {
                    onChangeFilters({ topic: cat.name, page: 1 });
                    onChangeTab("questions");
                  }}
                  style={[styles.catCard, webNoOutline, { backgroundColor: cardBg, borderColor: border }]}
                >
                  <View style={[styles.setIconBox, { backgroundColor: ct.bg }]}>
                    <Folder size={19} color={ct.fg} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                    <View style={styles.catTopRow}>
                      <Text style={[styles.setTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                        {cat.name}
                      </Text>
                      <Text style={{ fontSize: 13, fontWeight: "800", color: tokens.textPrimary }}>
                        {cat.questionCount}
                      </Text>
                    </View>
                    <View style={[styles.progressTrack, { backgroundColor: tokens.lavenderBg }]}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${cat.coveragePercent}%`, backgroundColor: tokens.primary },
                        ]}
                      />
                    </View>
                  </View>
                  <ChevronRight size={17} color={tokens.textMuted} />
                </Pressable>
              );
            })
          )}
        </View>
      ) : null}

      {/* Filter Picker Modal */}
      <Modal visible={Boolean(pickerOpen)} transparent animationType="fade" onRequestClose={() => setPickerOpen(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor: border }]}>
            <View style={styles.modalHead}>
              <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.textPrimary }}>
                {pickerOpen === "year" ? "Academic Year" : pickerOpen === "class" ? "Class & Section" : "Subject"}
              </Text>
              <Pressable onPress={() => setPickerOpen(null)} style={webNoOutline}>
                <X size={18} color={tokens.textMuted} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 6 }}>
              {pickerOpen === "year"
                ? filterOptions.academicYears.map((yr) => (
                    <Pressable
                      key={yr}
                      onPress={() => {
                        onChangeFilters({ academicYear: yr, page: 1 });
                        setPickerOpen(null);
                      }}
                      style={[styles.pickerOption, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
                    >
                      <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.textPrimary }}>
                        {yr.replace("-", " – ")}
                      </Text>
                    </Pressable>
                  ))
                : null}
              {pickerOpen === "class" ? (
                <>
                  <Pressable
                    onPress={() => {
                      onChangeFilters({ className: "ALL", sectionName: "ALL", page: 1 });
                      setPickerOpen(null);
                    }}
                    style={[styles.pickerOption, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.textPrimary }}>
                      All Classes
                    </Text>
                  </Pressable>
                  {filterOptions.classes.map((cls) => (
                    <Pressable
                      key={`${cls.className}-${cls.sectionName}`}
                      onPress={() => {
                        onChangeFilters({ className: cls.className, sectionName: cls.sectionName, page: 1 });
                        setPickerOpen(null);
                      }}
                      style={[styles.pickerOption, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
                    >
                      <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.textPrimary }}>
                        {cls.label}
                      </Text>
                    </Pressable>
                  ))}
                </>
              ) : null}
              {pickerOpen === "subject" ? (
                <>
                  <Pressable
                    onPress={() => {
                      onChangeFilters({ subjectName: "ALL", page: 1 });
                      setPickerOpen(null);
                    }}
                    style={[styles.pickerOption, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.textPrimary }}>
                      All Subjects
                    </Text>
                  </Pressable>
                  {filterOptions.subjects.map((sub) => (
                    <Pressable
                      key={sub}
                      onPress={() => {
                        onChangeFilters({ subjectName: sub, page: 1 });
                        setPickerOpen(null);
                      }}
                      style={[styles.pickerOption, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
                    >
                      <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.textPrimary }}>
                        {sub}
                      </Text>
                    </Pressable>
                  ))}
                </>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Quick Edit Question Modal */}
      <Modal visible={Boolean(editTarget)} transparent animationType="slide" onRequestClose={() => setEditTarget(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor: border }]}>
            <View style={styles.modalHead}>
              <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.textPrimary }}>
                Edit Question
              </Text>
              <Pressable onPress={() => setEditTarget(null)} style={webNoOutline}>
                <X size={18} color={tokens.textMuted} />
              </Pressable>
            </View>
            <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>Question Text</Text>
            <TextInput
              value={editPrompt}
              onChangeText={setEditPrompt}
              multiline
              numberOfLines={3}
              style={[styles.textArea, webNoOutline, { backgroundColor: inputBg, borderColor: border, color: tokens.textPrimary }]}
            />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>Topic</Text>
                <TextInput
                  value={editTopic}
                  onChangeText={setEditTopic}
                  style={[styles.input, webNoOutline, { backgroundColor: inputBg, borderColor: border, color: tokens.textPrimary }]}
                />
              </View>
              <View style={{ width: 92 }}>
                <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>Marks</Text>
                <TextInput
                  value={editMarks}
                  onChangeText={setEditMarks}
                  keyboardType="numeric"
                  style={[styles.input, webNoOutline, { backgroundColor: inputBg, borderColor: border, color: tokens.textPrimary }]}
                />
              </View>
            </View>
            <View style={styles.modalActions}>
              <Pressable
                disabled={saving}
                onPress={async () => {
                  if (!editTarget) return;
                  await onDeleteQuestion(editTarget.id);
                  setEditTarget(null);
                }}
                style={[styles.bulkDanger, webNoOutline, { backgroundColor: tokens.pinkTintBg, paddingHorizontal: 16, paddingVertical: 10 }]}
              >
                <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.pinkTintText }}>
                  Delete
                </Text>
              </Pressable>
              <Pressable disabled={saving} onPress={() => void handleSaveEdit()} style={webNoOutline}>
                <LinearGradient colors={ACTIVE_GRADIENT} style={[styles.ctaPill, { paddingHorizontal: 18, paddingVertical: 10 }]}>
                  <Text style={styles.ctaPillText}>{saving ? "Saving..." : "Save Changes"}</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Category Modal */}
      <Modal visible={catModalOpen} transparent animationType="slide" onRequestClose={() => setCatModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor: border }]}>
            <View style={styles.modalHead}>
              <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.textPrimary }}>
                Add Topic Category
              </Text>
              <Pressable onPress={() => setCatModalOpen(false)} style={webNoOutline}>
                <X size={18} color={tokens.textMuted} />
              </Pressable>
            </View>
            <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>Category Name</Text>
            <TextInput
              value={catName}
              onChangeText={setCatName}
              placeholder="e.g. Arithmetic Progressions"
              placeholderTextColor={tokens.textMuted}
              style={[styles.input, webNoOutline, { backgroundColor: inputBg, borderColor: border, color: tokens.textPrimary }]}
            />
            <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>Description (Optional)</Text>
            <TextInput
              value={catDesc}
              onChangeText={setCatDesc}
              placeholder="Short syllabus note..."
              placeholderTextColor={tokens.textMuted}
              style={[styles.input, webNoOutline, { backgroundColor: inputBg, borderColor: border, color: tokens.textPrimary }]}
            />
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              {COLOR_TONES.map((tone) => {
                const st = toneStyle(tone);
                const active = catTone === tone;
                return (
                  <Pressable
                    key={tone}
                    onPress={() => setCatTone(tone)}
                    style={[
                      styles.chip,
                      webNoOutline,
                      {
                        backgroundColor: st.bg,
                        borderColor: active ? tokens.primary : "transparent",
                        borderWidth: 2,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: st.fg, textTransform: "capitalize" }}>
                      {tone}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.modalActions}>
              <Pressable disabled={saving || !catName.trim()} onPress={() => void handleSubmitCategory()} style={webNoOutline}>
                <LinearGradient colors={ACTIVE_GRADIENT} style={[styles.ctaPill, { paddingHorizontal: 18, paddingVertical: 10 }]}>
                  <Text style={styles.ctaPillText}>{saving ? "Saving..." : "Create Category"}</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Set Preview Modal */}
      <Modal visible={Boolean(previewSet)} transparent animationType="slide" onRequestClose={() => setPreviewSet(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor: border, maxHeight: "82%" }]}>
            <View style={styles.modalHead}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.textPrimary }} numberOfLines={1}>
                  {previewSet?.title}
                </Text>
                <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                  {previewSet?.questionsCount ?? 0} Questions • {previewSet?.totalMarks ?? 0} Marks
                </Text>
              </View>
              <Pressable onPress={() => setPreviewSet(null)} style={webNoOutline}>
                <X size={18} color={tokens.textMuted} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ gap: 8 }}>
              {(previewSet?.items ?? []).map((q, idx) => (
                <View key={q.id} style={[styles.previewRow, { backgroundColor: inputBg, borderColor: border }]}>
                  <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                    Q{idx + 1}. {q.prompt}
                  </Text>
                  <Text style={{ fontSize: 11, color: tokens.textMuted }}>
                    {typeLabel(q.questionType)} • {q.difficulty} • {q.marks} Marks
                  </Text>
                </View>
              ))}
            </ScrollView>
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
    borderRadius: 18,
    borderWidth: 1,
    padding: 6,
  },
  selectPill: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 8,
    alignItems: "center",
  },
  selectPillText: { fontSize: 11.5, fontWeight: "700" },
  tabBar: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  tabPress: { flex: 1, alignItems: "center", justifyContent: "center" },
  tabActiveGrad: {
    width: "100%",
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 6,
    alignItems: "center",
  },
  tabActiveText: { fontSize: 11.5, fontWeight: "700", color: "#FFFFFF" },
  tabInactiveText: { fontSize: 11.5, fontWeight: "600", paddingVertical: 7 },
  storageNoteRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  clearTopicChip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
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
  statIcon: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  statValue: { fontSize: 15, fontWeight: "800" },
  statLabel: { fontSize: 10, fontWeight: "600", textAlign: "center", lineHeight: 13 },
  actionRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
    height: 38,
  },
  searchInput: { flex: 1, fontSize: 12.5, paddingVertical: 0 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 12,
    height: 36,
    justifyContent: "center",
  },
  ctaPillText: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
  drawerCard: { borderRadius: 16, borderWidth: 1, padding: 12, gap: 8 },
  drawerHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  chip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5 },
  bulkBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bulkPrimary: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  bulkPrimaryText: { fontSize: 11.5, fontWeight: "700", color: "#FFFFFF" },
  bulkDanger: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
    gap: 6,
  },
  qCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  qCardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
  badge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  badgeText: { fontSize: 11, fontWeight: "700" },
  smallIconBtn: { width: 26, height: 26, alignItems: "center", justifyContent: "center" },
  qPrompt: { fontSize: 13.5, fontWeight: "700", lineHeight: 19 },
  qThumb: { width: "100%", height: 110, borderRadius: 10, borderWidth: 1 },
  qMetaRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  qMetaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  qMetaText: { fontSize: 11.5, fontWeight: "600" },
  paginationRow: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, marginTop: 4 },
  pageBtn: { width: 32, height: 32, borderRadius: 9, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  pageNumActive: { width: 32, height: 32, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  pageNumActiveText: { fontSize: 12, fontWeight: "800", color: "#FFFFFF" },
  setCard: { borderRadius: 16, borderWidth: 1, padding: 12, gap: 10 },
  setCardTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  setIconBox: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  setTitle: { fontSize: 13.5, fontWeight: "700" },
  setFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, paddingTop: 8 },
  pubToggle: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  openPill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  delCircle: { width: 28, height: 28, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  filterChipActive: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  filterChipActiveText: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
  filterChipIdle: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 7 },
  sharedCard: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, borderRadius: 16, borderWidth: 1, padding: 12 },
  cloneBtn: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  cloneDonePill: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  catHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  catCard: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, borderWidth: 1, padding: 12 },
  catTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  progressTrack: { height: 6, borderRadius: 999, overflow: "hidden", width: "100%" },
  progressFill: { height: "100%", borderRadius: 999 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.5)", justifyContent: "flex-end", padding: 14 },
  modalCard: { borderRadius: 22, borderWidth: 1, padding: 16, gap: 10 },
  modalHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  pickerOption: { borderRadius: 12, borderWidth: 1, padding: 12 },
  fieldLabel: { fontSize: 11.5, fontWeight: "700" },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13 },
  textArea: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13, minHeight: 74, textAlignVertical: "top" },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 4 },
  previewRow: { borderRadius: 12, borderWidth: 1, padding: 10, gap: 4 },
});
