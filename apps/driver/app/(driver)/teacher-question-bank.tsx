import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { CheckCircle2, Layers } from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  resolveActiveStaffAppMode,
  SPACING,
  type QuestionBankColorTone,
  type QuestionBankItemDTO,
  type QuestionBankSetDTO,
  type TeacherQuestionDifficulty,
  type TeacherQuestionType,
} from "@scholonix/mobile-shared";
import {
  TeacherQuestionBankView,
  type QuestionBankTab,
} from "@scholonix/mobile-ui";
import {
  ErrorBanner,
  OfflineBanner,
  ScreenScaffold,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherQuestionBankScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const { width: viewportWidth } = useWindowDimensions();
  const contentMaxWidth = viewportWidth >= 1024 ? 860 : viewportWidth >= 680 ? 640 : 480;

  const router = useRouter();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const school = useDriverStore((s) => s.school);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [activeTab, setActiveTab] = useState<QuestionBankTab>("questions");
  const [filters, setFilters] = useState<{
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
  }>({
    academicYear: "2026-2027",
    className: "ALL",
    sectionName: "ALL",
    subjectName: "ALL",
    topic: "",
    questionType: "ALL",
    difficulty: "ALL",
    sourceScope: "ALL",
    search: "",
    page: 1,
  });

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  const showToast = (text: string, ok = true) => setToast({ ok, text });

  const qbQuery = useQuery({
    queryKey: [
      "question-bank-v2",
      token,
      activeTab,
      filters.academicYear,
      filters.className,
      filters.sectionName,
      filters.subjectName,
      filters.topic,
      filters.questionType,
      filters.difficulty,
      filters.sourceScope,
      filters.search,
      filters.page,
    ],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () =>
      getClient().getQuestionBank({
        view: activeTab,
        academicYear: filters.academicYear || undefined,
        className: filters.className !== "ALL" ? filters.className : undefined,
        sectionName: filters.sectionName !== "ALL" ? filters.sectionName : undefined,
        subjectName: filters.subjectName !== "ALL" ? filters.subjectName : undefined,
        topic: filters.topic || undefined,
        questionType: filters.questionType !== "ALL" ? filters.questionType : undefined,
        difficulty: filters.difficulty !== "ALL" ? filters.difficulty : undefined,
        sourceScope: filters.sourceScope,
        search: filters.search.trim() || undefined,
        page: filters.page,
        pageSize: 4,
      }),
    staleTime: 15_000,
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["question-bank-v2"] });
    await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
  };

  const runMutation = async (body: { action: string } & Record<string, unknown>, okMsg: string) => {
    setSaving(true);
    try {
      await getClient().mutateQuestionBank(body);
      await invalidate();
      showToast(okMsg, true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveQuickEdit = async (payload: {
    id: string;
    prompt: string;
    topic: string;
    marks: number;
    category: QuestionBankItemDTO;
  }) => {
    const it = payload.category;
    await runMutation(
      {
        action: "SAVE_QUESTION",
        id: it.sourceKind === "legacy_bank" ? null : it.id,
        categoryId: it.categoryId,
        academicYear: it.academicYear || filters.academicYear || "2026-2027",
        className: it.className,
        sectionName: it.sectionName || "A",
        subjectName: it.subjectName,
        topic: payload.topic,
        prompt: payload.prompt,
        questionType: it.questionType,
        difficulty: it.difficulty,
        marks: payload.marks,
        options: it.options ?? [],
        singleCorrect: it.singleCorrect ?? true,
        correctOptionIndices: it.correctOptionIndices ?? [],
        answerKey: it.answerKey ?? null,
        explanation: it.explanation ?? null,
        tags: it.tags ?? [],
        categoryScope: it.categoryScope,
        isFavorite: it.isFavorite,
        imageProvider: it.imageProvider,
        imageStorageKey: it.imageStorageKey,
        imageUrl: it.imageUrl,
        imageFileId: it.imageFileId,
      },
      "Question updated.",
    );
  };

  const handleToggleFavorite = async (item: QuestionBankItemDTO) => {
    if (item.sourceKind === "legacy_bank") {
      await runMutation(
        {
          action: "SAVE_QUESTION",
          id: null,
          academicYear: item.academicYear || "2026-2027",
          className: item.className,
          sectionName: item.sectionName || "A",
          subjectName: item.subjectName,
          topic: item.topic || "General",
          prompt: item.prompt,
          questionType: item.questionType,
          difficulty: item.difficulty,
          marks: item.marks,
          options: item.options ?? [],
          singleCorrect: item.singleCorrect ?? true,
          correctOptionIndices: item.correctOptionIndices ?? [],
          answerKey: item.answerKey ?? null,
          explanation: item.explanation ?? null,
          tags: item.tags ?? [],
          categoryScope: item.categoryScope,
          isFavorite: !item.isFavorite,
        },
        !item.isFavorite ? "Added to favorites." : "Removed from favorites.",
      );
      return;
    }
    await runMutation(
      {
        action: "BULK_QUESTIONS",
        questionIds: [item.id],
        operation: item.isFavorite ? "UNFAVORITE" : "FAVORITE",
      },
      !item.isFavorite ? "Added to favorites." : "Removed from favorites.",
    );
  };

  const handleDeleteQuestion = async (id: string) => {
    await runMutation({ action: "DELETE_QUESTION", questionId: id }, "Question deleted.");
  };

  const handleBulkDelete = async (ids: string[]) => {
    await runMutation(
      { action: "BULK_QUESTIONS", questionIds: ids, operation: "DELETE" },
      `Deleted ${ids.length} question(s).`,
    );
  };

  const handleDeleteSet = async (setId: string) => {
    await runMutation({ action: "DELETE_SET", setId }, "Question set deleted.");
  };

  const handleTogglePublishSet = async (set: QuestionBankSetDTO) => {
    const nextPublish = !set.isPublishedToStudents;
    await runMutation(
      {
        action: "UPDATE_SET_STATUS",
        setId: set.id,
        status: nextPublish ? "PUBLISHED" : set.status,
        isPublishedToStudents: nextPublish,
      },
      nextPublish
        ? "Published to Student & Parent apps."
        : "Unpublished from Student & Parent apps.",
    );
  };

  const handleCloneSharedSet = async (setId: string) => {
    await runMutation(
      { action: "CLONE_SHARED_SET", setId },
      "Cloned into My Sets.",
    );
  };

  const handleCreateCategory = async (payload: {
    name: string;
    description?: string;
    colorTone: QuestionBankColorTone;
  }) => {
    const fallbackClass = qbQuery.data?.filterOptions?.classes?.[0];
    const className =
      filters.className !== "ALL"
        ? filters.className
        : fallbackClass?.className || "Class X";
    const sectionName =
      filters.sectionName !== "ALL"
        ? filters.sectionName
        : fallbackClass?.sectionName || "A";
    const subjectName =
      filters.subjectName !== "ALL"
        ? filters.subjectName
        : qbQuery.data?.filterOptions?.subjects?.[0] || "Mathematics";

    await runMutation(
      {
        action: "CREATE_CATEGORY",
        academicYear: filters.academicYear || "2026-2027",
        className,
        sectionName,
        subjectName,
        name: payload.name,
        description: payload.description ?? null,
        colorTone: payload.colorTone,
      },
      "Category created.",
    );
  };

  if (staffMode !== "TEACHER") return null;

  const hero = (
    <TeacherPageHeroHeader
      title={t("questionBank.title", { defaultValue: "Question Bank" })}
      subtitle={school?.name}
      icon={<Layers size={22} color="#FFFFFF" />}
      onBack={() => router.back()}
    />
  );

  return (
    <ScreenScaffold
      hero={hero}
      overlapOffset={-18}
      refreshing={qbQuery.isRefetching}
      onRefresh={() => void qbQuery.refetch()}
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
        {qbQuery.isError ? (
          <ErrorBanner
            message={qbQuery.error instanceof Error ? qbQuery.error.message : t("common.retry")}
            onRetry={() => void qbQuery.refetch()}
          />
        ) : null}

        {toast ? (
          <View
            style={[
              styles.toast,
              {
                backgroundColor: toast.ok ? tokens.successTintBg : tokens.pinkTintBg,
              },
            ]}
          >
            <CheckCircle2
              size={15}
              color={toast.ok ? tokens.successTintText : tokens.pinkTintText}
            />
            <Text
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: toast.ok ? tokens.successTintText : tokens.pinkTintText,
                flex: 1,
              }}
            >
              {toast.text}
            </Text>
          </View>
        ) : null}

        <TeacherQuestionBankView
          mode={mode}
          workspace={qbQuery.data}
          activeTab={activeTab}
          onChangeTab={(next) => {
            setActiveTab(next);
            setFilters((prev) => ({ ...prev, page: 1 }));
          }}
          filters={filters}
          onChangeFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
          saving={saving}
          onPressAddQuestion={() => router.push("/(driver)/teacher-add-question" as Href)}
          onPressCreateSet={(preselectIds) => {
            if (preselectIds && preselectIds.length > 0) {
              const qs = new URLSearchParams({ preselectIds: preselectIds.join(",") });
              router.push(`/(driver)/teacher-create-set?${qs.toString()}` as Href);
            } else {
              router.push("/(driver)/teacher-create-set" as Href);
            }
          }}
          onPressFavorites={() => router.push("/(driver)/teacher-favorite-questions" as Href)}
          onSaveQuestionQuickEdit={handleSaveQuickEdit}
          onDeleteQuestion={handleDeleteQuestion}
          onBulkDeleteQuestions={handleBulkDelete}
          onToggleFavoriteQuestion={handleToggleFavorite}
          onDeleteSet={handleDeleteSet}
          onTogglePublishSet={handleTogglePublishSet}
          onCloneSharedSet={handleCloneSharedSet}
          onCreateCategory={handleCreateCategory}
        />
      </View>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
});
