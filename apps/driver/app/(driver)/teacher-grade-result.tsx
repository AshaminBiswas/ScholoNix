import React, { useEffect, useMemo, useState } from "react";
import { Linking, Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Award, CheckCircle2 } from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  resolveActiveStaffAppMode,
  SPACING,
  type GradeResultBandDTO,
  type GradeResultRoundingMode,
} from "@scholonix/mobile-shared";
import {
  TeacherGradeResultsView,
  type GradeResultTab,
} from "@scholonix/mobile-ui";
import {
  ErrorBanner,
  OfflineBanner,
  ScreenScaffold,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherGradeResultScreen() {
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

  const [activeTab, setActiveTab] = useState<GradeResultTab>("overview");
  const [filters, setFilters] = useState({
    academicYear: "2026-2027",
    className: "ALL",
    sectionName: "ALL",
    examId: "",
    paperId: "",
    search: "",
  });

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(id);
  }, [toast]);

  const showToast = (text: string, ok = true) => setToast({ ok, text });

  const grQuery = useQuery({
    queryKey: [
      "grade-results-v2",
      token,
      filters.academicYear,
      filters.className,
      filters.sectionName,
      filters.examId,
      filters.paperId,
      filters.search,
    ],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () =>
      getClient().getGradeResults({
        academicYear: filters.academicYear || undefined,
        className: filters.className !== "ALL" ? filters.className : undefined,
        sectionName: filters.sectionName !== "ALL" ? filters.sectionName : undefined,
        examId: filters.examId || undefined,
        paperId: filters.paperId || undefined,
        search: filters.search.trim() || undefined,
      }),
    staleTime: 15_000,
  });

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["grade-results-v2"] }),
      queryClient.invalidateQueries({ queryKey: ["teacher-exams-workspace"] }),
      queryClient.invalidateQueries({ queryKey: ["teacher-portal"] }),
    ]);
  };

  const handleSaveGradingScale = async (payload: {
    roundingMode: GradeResultRoundingMode;
    overallPassPercentage: number;
    bands: GradeResultBandDTO[];
  }) => {
    setSaving(true);
    try {
      await getClient().mutateGradeResults({
        action: "UPDATE_GRADING_SCALE",
        ...payload,
      });
      await invalidate();
      showToast("Passing criteria & grading scale updated.", true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMarks = async (payload: {
    examId: string;
    paperId: string;
    entries: Array<{ studentId: string; marksObtained: number | null; isAbsent: boolean }>;
  }) => {
    setSaving(true);
    try {
      await getClient().mutateGradeResults({
        action: "SAVE_MARKS",
        ...payload,
      });
      await invalidate();
      showToast("Marks saved and class averages recalculated.", true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSaving(false);
    }
  };

  const handlePublishResults = async (examId: string) => {
    setSaving(true);
    try {
      await getClient().mutateGradeResults({
        action: "PUBLISH_RESULTS",
        examId,
      });
      await invalidate();
      showToast(
        t("gradeResult.publishedBanner", {
          defaultValue: "Results published and synced to Student, Parent & Admin portals.",
        }),
        true,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSaving(false);
    }
  };

  const handleOpenArtifact = (downloadUrl: string) => {
    const absUrl = getClient().resolveGradeResultsExportUrl(downloadUrl);
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.open(absUrl, "_blank", "noopener,noreferrer");
      return;
    }
    void Linking.openURL(absUrl);
  };

  const handleExportReport = async (format: "PDF" | "CSV") => {
    const examId = grQuery.data?.selectedExam?.id;
    if (!examId) {
      showToast("Select an examination first.", false);
      return;
    }
    setSaving(true);
    try {
      const res = (await getClient().mutateGradeResults({
        action: "EXPORT_REPORT",
        examId,
        className: filters.className !== "ALL" ? filters.className : undefined,
        sectionName: filters.sectionName !== "ALL" ? filters.sectionName : undefined,
        format,
      })) as { artifact?: { downloadUrl?: string; storageProvider?: string } };
      await invalidate();
      showToast(
        `${format} report saved to ${res.artifact?.storageProvider === "r2" ? "Cloudflare R2" : "ImageKit/Storage"}.`,
        true,
      );
      if (res.artifact?.downloadUrl) {
        handleOpenArtifact(res.artifact.downloadUrl);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSaving(false);
    }
  };

  if (staffMode !== "TEACHER") return null;

  const hero = (
    <TeacherPageHeroHeader
      title={t("gradeResult.title", { defaultValue: "Grade & Result" })}
      subtitle={school?.name}
      icon={<Award size={22} color="#FFFFFF" />}
      onBack={() => router.back()}
    />
  );

  return (
    <ScreenScaffold
      hero={hero}
      overlapOffset={-18}
      refreshing={grQuery.isRefetching}
      onRefresh={() => void grQuery.refetch()}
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
        {grQuery.isError ? (
          <ErrorBanner
            message={grQuery.error instanceof Error ? grQuery.error.message : t("common.retry")}
            onRetry={() => void grQuery.refetch()}
          />
        ) : null}

        {toast ? (
          <View
            style={[
              styles.toast,
              { backgroundColor: toast.ok ? tokens.successTintBg : tokens.pinkTintBg },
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

        <TeacherGradeResultsView
          mode={mode}
          workspace={grQuery.data}
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          filters={filters}
          onChangeFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
          saving={saving}
          onSaveGradingScale={handleSaveGradingScale}
          onSaveMarks={handleSaveMarks}
          onPublishResults={handlePublishResults}
          onExportReport={handleExportReport}
          onOpenArtifact={handleOpenArtifact}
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
