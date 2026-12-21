import React, { useCallback } from "react";
import { Platform, Share } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  buildExamResultPdf,
  resolveActiveStaffAppMode,
  type BuildExamResultPdfInput,
} from "@scholonix/mobile-shared";
import { TeacherExamSettingsView } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherExamSettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { mode } = useAppTheme();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const school = useDriverStore((s) => s.school);
  const locale = useDriverStore((s) => s.locale);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);
  const canManageSettings = ["SCHOOL_ADMIN", "PRINCIPAL", "PLATFORM_SUPER_ADMIN"].includes(
    (user?.role || "").toUpperCase(),
  );

  const settingsQuery = useQuery({
    queryKey: ["teacher-exam-settings", token, user?.id, school?.id],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getExamSettings(),
    staleTime: 15_000,
  });

  const scaleQuery = useQuery({
    queryKey: ["teacher-exam-grading-scale", token, user?.id, school?.id],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getGradingScale(),
    staleTime: 15_000,
  });

  const workspaceQuery = useQuery({
    queryKey: ["teacher-exams-workspace", token, user?.id, school?.id],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getExamsWorkspace(),
    staleTime: 25_000,
  });

  const refreshAll = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["teacher-exam-settings"] }),
      queryClient.invalidateQueries({ queryKey: ["teacher-exam-grading-scale"] }),
      queryClient.invalidateQueries({ queryKey: ["teacher-exams-workspace"] }),
      queryClient.invalidateQueries({ queryKey: ["teacher-portal"] }),
    ]);
  }, [queryClient]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(driver)/teacher-exams" as Href);
    }
  }, [router]);

  const handleSamplePdf = useCallback(async (input: BuildExamResultPdfInput) => {
    const pdfContent = buildExamResultPdf(input);
    const filename = `${input.examTitle.replace(/[^a-zA-Z0-9]+/g, "_") || "Report_Card"}_Sample.pdf`;
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const blob = new Blob([pdfContent], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      return;
    }
    await Share.share({
      title: input.examTitle,
      message: `${input.schoolName || "ScholoNix"} — Sample Report Card: ${input.examTitle} (${input.academicYear})`,
    }).catch(() => {});
  }, []);

  if (staffMode !== "TEACHER") return null;

  const firstError = settingsQuery.error ?? scaleQuery.error;

  return (
    <TeacherExamSettingsView
      mode={mode}
      locale={locale}
      school={school}
      settings={settingsQuery.data?.settings ?? workspaceQuery.data?.examSettings ?? null}
      examTypes={settingsQuery.data?.examTypes ?? workspaceQuery.data?.examTypes ?? []}
      gradingScale={scaleQuery.data ?? workspaceQuery.data?.gradingScale ?? null}
      workspace={workspaceQuery.data ?? null}
      canManageSettings={canManageSettings}
      loading={settingsQuery.isLoading && !settingsQuery.data}
      refreshing={settingsQuery.isRefetching || scaleQuery.isRefetching}
      errorMessage={
        firstError instanceof Error ? firstError.message : firstError ? t("common.retry") : null
      }
      onRefresh={() => void refreshAll()}
      onBack={handleBack}
      onSaveSettings={async (input) => {
        await getClient().updateExamSettings(input);
        await refreshAll();
      }}
      onSaveGradingScale={async (input) => {
        await getClient().updateGradingScale(input);
        await refreshAll();
      }}
      onGenerateSamplePdf={handleSamplePdf}
    />
  );
}
