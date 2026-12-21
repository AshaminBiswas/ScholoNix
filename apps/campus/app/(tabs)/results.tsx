import React from "react";
import { Platform, Share } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { buildExamResultPdf, type BuildExamResultPdfInput } from "@scholonix/mobile-shared";
import { ResultsView, TeacherExamResultsView } from "@scholonix/mobile-ui";
import { useCampusPortalQuery } from "../../src/lib/use-campus-portal";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

function safePdfFileName(studentName: string, examTitle: string): string {
  const cleanStudent = studentName.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "");
  const cleanExam = examTitle.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "");
  return `${cleanStudent || "Student"}_${cleanExam || "Result"}.pdf`;
}

export default function CampusResultsScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const params = useLocalSearchParams<{ examId?: string }>();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { mode } = useAppTheme();

  const locale = useCampusSessionStore((s) => s.locale);
  const school = useCampusSessionStore((s) => s.school);
  const user = useCampusSessionStore((s) => s.user);
  const getClient = useCampusSessionStore((s) => s.getClient);
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const setSelectedChildId = useCampusSessionStore((s) => s.setSelectedChildId);

  const portalQuery = useCampusPortalQuery();

  const res = portalQuery.data;
  const isTeacher = res?.role === "TEACHER";
  const canPublish = ["SCHOOL_ADMIN", "PRINCIPAL", "PLATFORM_SUPER_ADMIN"].includes(
    (user?.role || "").toUpperCase(),
  );

  const teacherExamsQuery = useQuery({
    queryKey: ["teacher-exams-workspace", user?.id, school?.id],
    enabled: Boolean(isTeacher),
    queryFn: () => getClient().getExamsWorkspace(),
  });

  const payload = res && res.role !== "TEACHER" ? res.payload : undefined;
  const isParent = res?.role === "PARENT";
  const selectedChild =
    res?.role === "PARENT"
      ? res.payload.selectedChild
      : res?.role === "STUDENT"
        ? res.payload.student
        : null;
  const childrenList = res?.role === "PARENT" ? res.payload.children : [];

  const handleDownloadPdf = async (input: BuildExamResultPdfInput) => {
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

    try {
      const file = new File(Paths.cache, filename);
      if (!file.exists) {
        file.create({ intermediates: true, overwrite: true });
      }
      file.writeSync(pdfContent);
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(file.uri, {
          mimeType: "application/pdf",
          dialogTitle: filename,
          UTI: "com.adobe.pdf",
        });
        return;
      }
    } catch {
      // Fall back to Share text summary if native file share fails
    }

    await Share.share({
      title: `${input.studentName} — ${input.examTitle}`,
      message: `${input.schoolName || "ScholoNix"} | ${input.studentName} (${input.examTitle}): ${input.obtainedMarks}/${input.maxMarks} (${input.percentage}%, Grade ${input.grade})`,
    });
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(tabs)");
    }
  };

  if (isTeacher) {
    const refreshExams = async () => {
      await queryClient.invalidateQueries({ queryKey: ["teacher-exams-workspace"] });
      await teacherExamsQuery.refetch();
    };

    return (
      <TeacherExamResultsView
        mode={mode}
        locale={locale}
        school={school}
        workspace={teacherExamsQuery.data ?? null}
        initialExamId={params.examId?.trim() || undefined}
        canPublish={canPublish}
        loading={teacherExamsQuery.isLoading && !teacherExamsQuery.data}
        refreshing={teacherExamsQuery.isRefetching}
        errorMessage={
          teacherExamsQuery.isError && teacherExamsQuery.error instanceof Error
            ? teacherExamsQuery.error.message
            : teacherExamsQuery.isError
              ? t("common.retry")
              : null
        }
        onRefresh={() => void refreshExams()}
        onBack={handleBack}
        onSaveMarks={async (input) => {
          await getClient().saveExamMarks(input);
          await refreshExams();
        }}
        onDeleteMark={async (input) => {
          await getClient().deleteExamMark(input);
          await refreshExams();
        }}
        onImportMarks={async (input) => {
          const resp = await getClient().importExamMarks(input);
          await refreshExams();
          return resp;
        }}
        onPublishExam={async (examId) => {
          await getClient().publishExam(examId);
          await refreshExams();
        }}
        onReopenExam={async (examId, reason) => {
          await getClient().reopenExam(examId, reason);
          await refreshExams();
        }}
        onDownloadPdf={handleDownloadPdf}
      />
    );
  }

  return (
    <ResultsView
      mode={mode}
      locale={locale}
      school={school}
      selectedChild={selectedChild}
      childrenList={childrenList}
      selectedChildId={selectedChildId}
      examResults={payload?.examResults ?? []}
      publishedExamSchedules={
        payload && "publishedExamSchedules" in payload
          ? payload.publishedExamSchedules ?? []
          : []
      }
      loading={portalQuery.isLoading && !portalQuery.data}
      refreshing={portalQuery.isRefetching}
      errorMessage={
        portalQuery.isError && portalQuery.error instanceof Error
          ? portalQuery.error.message
          : portalQuery.isError
            ? t("common.retry")
            : null
      }
      onRefresh={() => void portalQuery.refetch()}
      onSelectChild={isParent ? (id) => setSelectedChildId(id) : undefined}
      onDownloadPdf={handleDownloadPdf}
      onBack={handleBack}
      isFocused={isFocused}
    />
  );
}
