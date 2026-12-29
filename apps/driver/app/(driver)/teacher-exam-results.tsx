import React, { useCallback } from "react";
import { Linking, Platform, Share } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  buildExamResultPdf,
  resolveActiveStaffAppMode,
  type BuildExamResultPdfInput,
} from "@scholonix/mobile-shared";
import { TeacherExamResultsView } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

function safePdfFileName(studentName: string, examTitle: string): string {
  const cleanStudent = studentName.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "");
  const cleanExam = examTitle.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "");
  return `${cleanStudent || "Student"}_${cleanExam || "Result"}.pdf`;
}

export default function TeacherExamResultsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const params = useLocalSearchParams<{ examId?: string }>();

  const baseUrl = useDriverStore((s) => s.baseUrl);
  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const school = useDriverStore((s) => s.school);
  const locale = useDriverStore((s) => s.locale);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);
  const canPublish = ["SCHOOL_ADMIN", "PRINCIPAL", "PLATFORM_SUPER_ADMIN"].includes(
    (user?.role || "").toUpperCase(),
  );

  const examsQuery = useQuery({
    queryKey: ["teacher-exams-workspace", token, user?.id, school?.id],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getExamsWorkspace(),
    staleTime: 15_000,
  });

  const refreshAll = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["teacher-exams-workspace"] }),
      queryClient.invalidateQueries({ queryKey: ["teacher-portal"] }),
    ]);
    await examsQuery.refetch();
  }, [examsQuery, queryClient]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(driver)/teacher-exams" as Href);
    }
  }, [router]);

  const handleDownloadPdf = useCallback(
    async (input: BuildExamResultPdfInput) => {
      const workspace = examsQuery.data;
      const matchingExam = workspace?.exams.find((e) => e.title === input.examTitle);
      const matchingStudent = workspace?.students.find(
        (s) => s.studentName === input.studentName,
      );

      // Prefer official themed R2/CDN PDF from backend
      if (matchingExam && matchingStudent && token && baseUrl) {
        try {
          const cleanBase = baseUrl.replace(/\/+$/, "");
          const meta = await getClient().getReportCardPdfMeta({
            examId: matchingExam.id,
            studentId: matchingStudent.id,
            disposition: "attachment",
            preview: matchingExam.status !== "PUBLISHED" ? "draft" : undefined,
          });
          const targetUrl =
            meta.signedUrl ||
            (meta.downloadUrl
              ? `${cleanBase}${meta.downloadUrl.startsWith("/") ? "" : "/"}${meta.downloadUrl}`
              : "");
          if (targetUrl) {
            if (Platform.OS === "web" && typeof document !== "undefined") {
              if (meta.signedUrl) {
                const a = document.createElement("a");
                a.href = meta.signedUrl;
                a.download = meta.filename || safePdfFileName(input.studentName, input.examTitle);
                a.rel = "noopener noreferrer";
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                return;
              }
              const resPdf = await fetch(targetUrl, {
                headers: { Authorization: `Bearer ${token}` },
              });
              if (resPdf.ok) {
                const blob = await resPdf.blob();
                const objUrl = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = objUrl;
                a.download = meta.filename || safePdfFileName(input.studentName, input.examTitle);
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
                return;
              }
            }
            if (meta.signedUrl && (await Linking.canOpenURL(meta.signedUrl).catch(() => false))) {
              await Linking.openURL(meta.signedUrl);
              return;
            }
          }
        } catch {
          // Offline fallback below
        }
      }

      const pdfContent = buildExamResultPdf(input);
      const filename = safePdfFileName(input.studentName, input.examTitle);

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
        title: `${input.studentName} — ${input.examTitle}`,
        message: `${input.schoolName || "ScholoNix"} | ${input.studentName} (${input.examTitle}): ${input.obtainedMarks}/${input.maxMarks} (${input.percentage}%, Grade ${input.grade})`,
      }).catch(() => {});
    },
    [baseUrl, examsQuery.data, getClient, token],
  );

  const handleDownloadBulkClassPdf = useCallback(
    async (input: {
      examId: string;
      className: string;
      sectionName: string;
      isPublished: boolean;
    }) => {
      if (!token || !baseUrl) return;
      const cleanBase = baseUrl.replace(/\/+$/, "");
      const meta = await getClient().getBulkClassReportCardsMeta({
        examId: input.examId,
        className: input.className,
        sectionName: input.sectionName,
        preview: input.isPublished ? undefined : "draft",
        disposition: "attachment",
      });
      const targetUrl =
        meta.signedUrl ||
        (meta.downloadUrl
          ? `${cleanBase}${meta.downloadUrl.startsWith("/") ? "" : "/"}${meta.downloadUrl}`
          : "");
      if (!targetUrl) return;
      if (Platform.OS === "web" && typeof document !== "undefined") {
        if (meta.signedUrl) {
          const a = document.createElement("a");
          a.href = meta.signedUrl;
          a.download = meta.filename || `bulk-${input.className}.pdf`;
          a.rel = "noopener noreferrer";
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          return;
        }
        const resPdf = await fetch(targetUrl, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (resPdf.ok) {
          const blob = await resPdf.blob();
          const objUrl = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = objUrl;
          a.download = meta.filename || `bulk-${input.className}.pdf`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
        }
        return;
      }
      if (meta.signedUrl) {
        await Linking.openURL(meta.signedUrl).catch(() => {});
      }
    },
    [baseUrl, getClient, token],
  );

  if (staffMode !== "TEACHER") return null;

  return (
    <TeacherExamResultsView
      mode={mode}
      locale={locale}
      school={school}
      workspace={examsQuery.data ?? null}
      initialExamId={params.examId?.trim() || undefined}
      canPublish={canPublish}
      loading={examsQuery.isLoading && !examsQuery.data}
      refreshing={examsQuery.isRefetching}
      errorMessage={
        examsQuery.isError && examsQuery.error instanceof Error
          ? examsQuery.error.message
          : examsQuery.isError
            ? t("common.retry")
            : null
      }
      onRefresh={() => void refreshAll()}
      onBack={handleBack}
      onSaveMarks={async (input) => {
        await getClient().saveExamMarks(input);
        await refreshAll();
      }}
      onDeleteMark={async (input) => {
        await getClient().deleteExamMark(input);
        await refreshAll();
      }}
      onImportMarks={async (input) => {
        const resp = await getClient().importExamMarks(input);
        await refreshAll();
        return resp;
      }}
      onPublishExam={async (examId) => {
        await getClient().publishExam(examId);
        await refreshAll();
      }}
      onReopenExam={async (examId, reason) => {
        await getClient().reopenExam(examId, reason);
        await refreshAll();
      }}
      onDownloadPdf={handleDownloadPdf}
      onDownloadBulkClassPdf={handleDownloadBulkClassPdf}
    />
  );
}
