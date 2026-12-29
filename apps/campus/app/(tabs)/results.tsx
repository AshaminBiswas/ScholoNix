import React, { useMemo } from "react";
import { Platform, Share, StyleSheet, Text, View } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { TrendingUp } from "lucide-react-native";
import {
  buildExamResultPdf,
  getTeacherAppThemeTokens,
  type BuildExamResultPdfInput,
} from "@scholonix/mobile-shared";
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
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);

  const baseUrl = useCampusSessionStore((s) => s.baseUrl);
  const token = useCampusSessionStore((s) => s.token);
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

  const studentPerfQuery = useQuery({
    queryKey: ["campus-performance", token, selectedChildId],
    enabled: Boolean(token && !isTeacher),
    queryFn: () =>
      getClient().getPerformance({
        studentId: selectedChildId || undefined,
      }),
    staleTime: 30_000,
  });

  const reportsHubQuery = useQuery({
    queryKey: ["campus-reports-hub", token, selectedChildId],
    enabled: Boolean(token && !isTeacher),
    queryFn: () =>
      getClient().getReportsHub({
        studentId: selectedChildId || undefined,
      }),
    staleTime: 30_000,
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
    const filename = safePdfFileName(input.studentName, input.examTitle);
    const activeStudentId = selectedChild?.id || selectedChildId || undefined;

    // Prefer the authoritative themed R2/CDN PDF from backend before falling back offline
    if (token && baseUrl && activeStudentId) {
      try {
        const cleanBase = baseUrl.replace(/\/+$/, "");
        const meta = await getClient().getReportCardPdfMeta({
          studentId: activeStudentId,
          term: input.examTitle,
          disposition: "attachment",
        });
        const targetUrl =
          meta.signedUrl ||
          (meta.downloadUrl
            ? `${cleanBase}${meta.downloadUrl.startsWith("/") ? "" : "/"}${meta.downloadUrl}`
            : "");
        const safeName = (meta.filename || filename).replace(/[^a-zA-Z0-9._-]+/g, "_");
        if (targetUrl) {
          if (Platform.OS === "web" && typeof document !== "undefined") {
            if (meta.signedUrl) {
              const a = document.createElement("a");
              a.href = meta.signedUrl;
              a.download = safeName;
              a.rel = "noopener noreferrer";
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              return;
            }
            const resPdf = await fetch(targetUrl, { headers: { Authorization: `Bearer ${token}` } });
            if (resPdf.ok) {
              const blob = await resPdf.blob();
              const objUrl = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = objUrl;
              a.download = safeName;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
              return;
            }
          } else {
            const resPdf = await fetch(
              targetUrl,
              meta.signedUrl ? undefined : { headers: { Authorization: `Bearer ${token}` } },
            );
            if (resPdf.ok) {
              const bytes = new Uint8Array(await resPdf.arrayBuffer());
              const file = new File(Paths.cache, safeName);
              if (!file.exists) file.create({ intermediates: true, overwrite: true });
              file.writeSync(bytes);
              if (await Sharing.isAvailableAsync()) {
                await Sharing.shareAsync(file.uri, {
                  mimeType: "application/pdf",
                  dialogTitle: safeName,
                  UTI: "com.adobe.pdf",
                });
                return;
              }
            }
          }
        }
      } catch {
        // Offline or transient error — fall back cleanly to local PDF builder below
      }
    }

    const pdfContent = buildExamResultPdf(input);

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

  const myPerf = studentPerfQuery.data?.myPerformance ?? null;
  const sharedReports = reportsHubQuery.data?.studentReports ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: tokens.canvasBg }}>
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
        onRefresh={() => {
          void portalQuery.refetch();
          void studentPerfQuery.refetch();
          void reportsHubQuery.refetch();
        }}
        onSelectChild={isParent ? (id) => setSelectedChildId(id) : undefined}
        onDownloadPdf={handleDownloadPdf}
        onBack={handleBack}
        isFocused={isFocused}
      />

      {myPerf || sharedReports.length > 0 ? (
        <View
          style={[
            perfStyles.card,
            {
              backgroundColor: tokens.surfaceElevated,
              borderTopColor: tokens.surfaceBorder,
            },
          ]}
        >
          {myPerf ? (
            <>
              <View style={perfStyles.header}>
                <TrendingUp size={15} color={tokens.primary} />
                <Text style={[perfStyles.title, { color: tokens.textPrimary }]}>
                  {t("performance.myPerformance", { defaultValue: "My Performance" })}
                </Text>
              </View>
              <View style={perfStyles.row}>
                <View style={[perfStyles.pill, { backgroundColor: tokens.lavenderBg }]}>
                  <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.primary }}>
                    {myPerf.averagePct}% Avg
                  </Text>
                </View>
                <View style={[perfStyles.pill, { backgroundColor: tokens.successTintBg }]}>
                  <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.successTintText }}>
                    Grade {myPerf.grade}
                  </Text>
                </View>
                <View style={[perfStyles.pill, { backgroundColor: tokens.blueTintBg }]}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.blueTintText }}>
                    {myPerf.trendLabel} Trend
                  </Text>
                </View>
              </View>
            </>
          ) : null}
          {sharedReports.length > 0 ? (
            <View style={{ gap: 4, marginTop: myPerf ? 4 : 0 }}>
              <Text style={[perfStyles.title, { color: tokens.textPrimary }]}>
                {t("reportsHub.sharedHeading", { defaultValue: "Academic Reports" })}
              </Text>
              <Text style={{ fontSize: 11.5, color: tokens.textSecondary }}>
                {sharedReports.length} school report(s) published for this term.
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const perfStyles = StyleSheet.create({
  card: {
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 14,
    gap: 8,
  },
  header: { flexDirection: "row", alignItems: "center", gap: 6 },
  title: { fontSize: 13, fontWeight: "800" },
  row: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  pill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
});
