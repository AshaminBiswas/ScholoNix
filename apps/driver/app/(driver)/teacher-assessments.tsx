import React, { useEffect, useMemo, useState } from "react";
import { Linking, Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { CheckCircle2, ClipboardCheck } from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  resolveActiveStaffAppMode,
  SPACING,
  type AssessmentSubmissionStatus,
  type AssessmentType,
} from "@scholonix/mobile-shared";
import {
  TeacherAssessmentsView,
  type AssessmentsTab,
  type CreateAssessmentFormPayload,
} from "@scholonix/mobile-ui";
import {
  ErrorBanner,
  OfflineBanner,
  ScreenScaffold,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherAssessmentsScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const { width: viewportWidth } = useWindowDimensions();
  const contentMaxWidth = viewportWidth >= 1024 ? 860 : viewportWidth >= 680 ? 640 : 480;

  const router = useRouter();
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const school = useDriverStore((s) => s.school);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const initialTab: AssessmentsTab =
    tabParam === "list" || tabParam === "submissions" || tabParam === "analytics"
      ? tabParam
      : "overview";

  const [activeTab, setActiveTab] = useState<AssessmentsTab>(initialTab);
  const [filters, setFilters] = useState<{
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    type: "ALL" | AssessmentType;
    submissionStatus: "ALL" | AssessmentSubmissionStatus;
    assessmentId: string;
    search: string;
  }>({
    academicYear: "2026-2027",
    className: "ALL",
    sectionName: "ALL",
    subjectName: "ALL",
    type: "ALL",
    submissionStatus: "ALL",
    assessmentId: "",
    search: "",
  });

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(id);
  }, [toast]);

  const showToast = (text: string, ok = true) => setToast({ ok, text });

  const assessmentsQuery = useQuery({
    queryKey: [
      "assessments-v1",
      token,
      filters.academicYear,
      filters.className,
      filters.sectionName,
      filters.subjectName,
      filters.type,
      filters.submissionStatus,
      filters.assessmentId,
      filters.search,
    ],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () =>
      getClient().getAssessments({
        academicYear: filters.academicYear || undefined,
        className: filters.className !== "ALL" ? filters.className : undefined,
        sectionName: filters.sectionName !== "ALL" ? filters.sectionName : undefined,
        subjectName: filters.subjectName !== "ALL" ? filters.subjectName : undefined,
        type: filters.type,
        submissionStatus: filters.submissionStatus,
        assessmentId: filters.assessmentId || undefined,
        search: filters.search.trim() || undefined,
      }),
    staleTime: 15_000,
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["assessments-v1"] });
  };

  const handleUploadAttachment = async () => {
    if (Platform.OS !== "web" || typeof document === "undefined") {
      showToast("File attachments can be uploaded from the web portal.", false);
      return null;
    }
    return new Promise<{
      storageProvider: "imagekit" | "r2" | "local" | "memory";
      storageKey: string;
      assetUrl: string;
      fileId: string | null;
      fileName: string;
    } | null>((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept =
        "application/pdf,image/png,image/jpeg,image/webp,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) {
          resolve(null);
          return;
        }
        setUploading(true);
        try {
          const formData = new FormData();
          formData.append("file", file, file.name);
          const res = await getClient().uploadAssessmentAsset(formData);
          showToast(
            `Uploaded to ${res.asset.storageProvider === "r2" ? "Cloudflare R2" : "ImageKit/Storage"}.`,
            true,
          );
          resolve(res.asset);
        } catch (err) {
          showToast(err instanceof Error ? err.message : t("common.retry"), false);
          resolve(null);
        } finally {
          setUploading(false);
        }
      };
      input.click();
    });
  };

  const handleCreateAssessment = async (payload: CreateAssessmentFormPayload) => {
    setSaving(true);
    try {
      await getClient().mutateAssessments({
        action: "CREATE_ASSESSMENT",
        academicYear: payload.academicYear,
        className: payload.className,
        sectionName: payload.sectionName,
        subjectName: payload.subjectName,
        title: payload.title,
        type: payload.type,
        totalMarks: payload.totalMarks,
        dueDate: payload.dueDate,
        instructions: payload.instructions ?? null,
        assignNow: payload.assignNow,
        attachmentProvider: payload.attachment?.provider ?? null,
        attachmentStorageKey: payload.attachment?.storageKey ?? null,
        attachmentUrl: payload.attachment?.url ?? null,
        attachmentFileId: payload.attachment?.fileId ?? null,
        attachmentFileName: payload.attachment?.fileName ?? null,
      });
      await invalidate();
      showToast(
        payload.assignNow
          ? "Assessment created and assigned to Student & Parent Apps."
          : "Assessment saved as draft.",
        true,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSaving(false);
    }
  };

  const handleAssignAssessment = async (assessmentId: string) => {
    setSaving(true);
    try {
      await getClient().mutateAssessments({
        action: "ASSIGN_ASSESSMENT",
        assessmentId,
      });
      await invalidate();
      showToast("Assessment assigned and synced to Student & Parent Apps.", true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAssessment = async (assessmentId: string) => {
    setSaving(true);
    try {
      await getClient().mutateAssessments({
        action: "DELETE_ASSESSMENT",
        assessmentId,
      });
      if (filters.assessmentId === assessmentId) {
        setFilters((prev) => ({ ...prev, assessmentId: "" }));
      }
      await invalidate();
      showToast("Assessment deleted.", true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSubmissions = async (payload: {
    assessmentId: string;
    entries: Array<{
      studentId: string;
      marksObtained: number | null;
      status?: AssessmentSubmissionStatus;
    }>;
  }) => {
    setSaving(true);
    try {
      await getClient().mutateAssessments({
        action: "SAVE_SUBMISSIONS",
        ...payload,
      });
      await invalidate();
      showToast("Evaluations saved and synced.", true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSaving(false);
    }
  };

  const handleOpenAsset = (url: string) => {
    const absUrl = getClient().resolveAssessmentAssetUrl(url);
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.open(absUrl, "_blank", "noopener,noreferrer");
      return;
    }
    void Linking.openURL(absUrl);
  };

  if (staffMode !== "TEACHER") return null;

  const hero = (
    <TeacherPageHeroHeader
      title={t("assessments.title", { defaultValue: "Assessments" })}
      subtitle={school?.name}
      icon={<ClipboardCheck size={22} color="#FFFFFF" />}
      onBack={() => router.back()}
    />
  );

  return (
    <ScreenScaffold
      hero={hero}
      overlapOffset={-18}
      refreshing={assessmentsQuery.isRefetching}
      onRefresh={() => void assessmentsQuery.refetch()}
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
        {assessmentsQuery.isError ? (
          <ErrorBanner
            message={
              assessmentsQuery.error instanceof Error
                ? assessmentsQuery.error.message
                : t("common.retry")
            }
            onRetry={() => void assessmentsQuery.refetch()}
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

        <TeacherAssessmentsView
          mode={mode}
          workspace={assessmentsQuery.data}
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          filters={filters}
          onChangeFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
          saving={saving}
          uploading={uploading}
          onCreateAssessment={handleCreateAssessment}
          onAssignAssessment={handleAssignAssessment}
          onDeleteAssessment={handleDeleteAssessment}
          onSaveSubmissions={handleSaveSubmissions}
          onUploadAttachment={handleUploadAttachment}
          onOpenAsset={handleOpenAsset}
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
