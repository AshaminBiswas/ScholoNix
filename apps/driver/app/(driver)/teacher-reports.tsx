import React, { useEffect, useMemo, useState } from "react";
import { Linking, Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { CheckCircle2, FileText } from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  resolveActiveStaffAppMode,
  SPACING,
  type ReportsHubCategory,
  type ReportsHubFormat,
} from "@scholonix/mobile-shared";
import {
  TeacherReportsHubView,
  type ReportsHubTab,
} from "@scholonix/mobile-ui";
import {
  ErrorBanner,
  OfflineBanner,
  ScreenScaffold,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherReportsScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const { width: viewportWidth } = useWindowDimensions();
  const contentMaxWidth = viewportWidth >= 1024 ? 860 : viewportWidth >= 680 ? 640 : 480;

  const router = useRouter();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [activeTab, setActiveTab] = useState<ReportsHubTab>("overview");
  const [filters, setFilters] = useState({
    academicYear: "2026-2027",
    className: "ALL",
    sectionName: "ALL",
    subjectName: "ALL",
    period: "This Term",
    search: "",
  });

  const [generating, setGenerating] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(id);
  }, [toast]);

  const showToast = (text: string, ok = true) => setToast({ ok, text });

  const hubQuery = useQuery({
    queryKey: [
      "reports-hub-v1",
      token,
      filters.academicYear,
      filters.className,
      filters.sectionName,
      filters.subjectName,
      filters.period,
      filters.search,
    ],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () =>
      getClient().getReportsHub({
        academicYear: filters.academicYear || undefined,
        className: filters.className !== "ALL" ? filters.className : undefined,
        sectionName: filters.sectionName !== "ALL" ? filters.sectionName : undefined,
        subjectName: filters.subjectName !== "ALL" ? filters.subjectName : undefined,
        period: filters.period || undefined,
        search: filters.search.trim() || undefined,
      }),
    staleTime: 15_000,
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["reports-hub-v1"] });
  };

  const handleDownloadReport = (downloadUrl: string) => {
    const absUrl = getClient().resolveReportsHubExportUrl(downloadUrl);
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.open(absUrl, "_blank", "noopener,noreferrer");
    } else {
      void Linking.openURL(absUrl);
    }
    setTimeout(() => void invalidate(), 800);
  };

  const handleGenerateReport = async (payload: {
    category: ReportsHubCategory;
    title: string;
    format: ReportsHubFormat;
    dateRangeLabel: string;
  }) => {
    setGenerating(true);
    try {
      const res = await getClient().generateReportsHubReport({
        category: payload.category,
        title: payload.title,
        format: payload.format,
        academicYear: filters.academicYear || undefined,
        className: filters.className !== "ALL" ? filters.className : undefined,
        sectionName: filters.sectionName !== "ALL" ? filters.sectionName : undefined,
        subjectName: filters.subjectName !== "ALL" ? filters.subjectName : undefined,
        dateRangeLabel: payload.dateRangeLabel,
      });
      await invalidate();
      showToast(
        `${payload.format} saved to ${res.storageProvider === "r2" ? "Cloudflare R2" : "ImageKit/Storage"}.`,
        true,
      );
      if (res.artifact?.downloadUrl) {
        handleDownloadReport(res.artifact.downloadUrl);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setGenerating(false);
    }
  };

  const handleDeleteReport = async (artifactId: string) => {
    try {
      await getClient().deleteReportsHubReport(artifactId);
      await invalidate();
      showToast("Report deleted.", true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    }
  };

  if (staffMode !== "TEACHER") return null;

  const hero = (
    <TeacherPageHeroHeader
      title={t("reportsHub.title", { defaultValue: "Reports" })}
      subtitle={t("reportsHub.subtitle", {
        defaultValue: "Generate and manage academic reports",
      })}
      icon={<FileText size={22} color="#FFFFFF" />}
      onBack={() => router.back()}
    />
  );

  return (
    <ScreenScaffold
      hero={hero}
      overlapOffset={-18}
      refreshing={hubQuery.isRefetching}
      onRefresh={() => void hubQuery.refetch()}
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
        {hubQuery.isError ? (
          <ErrorBanner
            message={hubQuery.error instanceof Error ? hubQuery.error.message : t("common.retry")}
            onRetry={() => void hubQuery.refetch()}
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

        <TeacherReportsHubView
          mode={mode}
          workspace={hubQuery.data}
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          filters={filters}
          onChangeFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
          generating={generating}
          onGenerateReport={handleGenerateReport}
          onDownloadReport={handleDownloadReport}
          onDeleteReport={handleDeleteReport}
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
