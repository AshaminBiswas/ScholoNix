import React, { useEffect, useMemo, useState } from "react";
import { Linking, Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { BarChart3, CheckCircle2 } from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  resolveActiveStaffAppMode,
  SPACING,
  type PerformanceBandFilter,
  type PerformanceExportFormat,
  type PerformanceReportType,
} from "@scholonix/mobile-shared";
import {
  TeacherPerformanceView,
  type PerformanceTab,
} from "@scholonix/mobile-ui";
import {
  ErrorBanner,
  OfflineBanner,
  ScreenScaffold,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherPerformanceScreen() {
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

  const [activeTab, setActiveTab] = useState<PerformanceTab>("overview");
  const [filters, setFilters] = useState<{
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    band: PerformanceBandFilter;
    sort: "rank" | "lowest";
    search: string;
    trendRange: "5" | "4" | "term";
  }>({
    academicYear: "2026-2027",
    className: "ALL",
    sectionName: "ALL",
    subjectName: "ALL",
    band: "all",
    sort: "rank",
    search: "",
    trendRange: "5",
  });

  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(id);
  }, [toast]);

  const showToast = (text: string, ok = true) => setToast({ ok, text });

  const perfQuery = useQuery({
    queryKey: [
      "performance-v1",
      token,
      filters.academicYear,
      filters.className,
      filters.sectionName,
      filters.subjectName,
      filters.band,
      filters.sort,
      filters.search,
      filters.trendRange,
    ],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () =>
      getClient().getPerformance({
        academicYear: filters.academicYear || undefined,
        className: filters.className !== "ALL" ? filters.className : undefined,
        sectionName: filters.sectionName !== "ALL" ? filters.sectionName : undefined,
        subjectName: filters.subjectName !== "ALL" ? filters.subjectName : undefined,
        band: filters.band,
        sort: filters.sort,
        search: filters.search.trim() || undefined,
        trendRange: filters.trendRange,
      }),
    staleTime: 15_000,
  });

  const handleOpenArtifact = (downloadUrl: string) => {
    const absUrl = getClient().resolvePerformanceExportUrl(downloadUrl);
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.open(absUrl, "_blank", "noopener,noreferrer");
      return;
    }
    void Linking.openURL(absUrl);
  };

  const handleExportReport = async (payload: {
    reportType: PerformanceReportType;
    format: PerformanceExportFormat;
  }) => {
    setExporting(true);
    try {
      const res = await getClient().exportPerformanceReport({
        reportType: payload.reportType,
        format: payload.format,
        academicYear: filters.academicYear || undefined,
        className: filters.className !== "ALL" ? filters.className : undefined,
        sectionName: filters.sectionName !== "ALL" ? filters.sectionName : undefined,
        subjectName: filters.subjectName !== "ALL" ? filters.subjectName : undefined,
      });
      await queryClient.invalidateQueries({ queryKey: ["performance-v1"] });
      showToast(
        `${payload.format} saved to ${res.storageProvider === "r2" ? "Cloudflare R2" : "ImageKit/Storage"}.`,
        true,
      );
      if (res.artifact?.downloadUrl) {
        handleOpenArtifact(res.artifact.downloadUrl);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setExporting(false);
    }
  };

  if (staffMode !== "TEACHER") return null;

  const hero = (
    <TeacherPageHeroHeader
      title={t("performance.title", { defaultValue: "Performance" })}
      subtitle={school?.name}
      icon={<BarChart3 size={22} color="#FFFFFF" />}
      onBack={() => router.back()}
    />
  );

  return (
    <ScreenScaffold
      hero={hero}
      overlapOffset={-18}
      refreshing={perfQuery.isRefetching}
      onRefresh={() => void perfQuery.refetch()}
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
        {perfQuery.isError ? (
          <ErrorBanner
            message={
              perfQuery.error instanceof Error ? perfQuery.error.message : t("common.retry")
            }
            onRetry={() => void perfQuery.refetch()}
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

        <TeacherPerformanceView
          mode={mode}
          workspace={perfQuery.data}
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          filters={filters}
          onChangeFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
          exporting={exporting}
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
