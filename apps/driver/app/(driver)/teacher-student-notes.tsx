import React, { useEffect, useMemo, useState } from "react";
import { Linking, Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { BookMarked, CheckCircle2 } from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  resolveActiveStaffAppMode,
  SPACING,
  type StudentNoteFormat,
  type StudentNoteShareScope,
  type StudentNoteStatus,
} from "@scholonix/mobile-shared";
import {
  TeacherStudentNotesView,
  type SaveStudentNotePayload,
  type StudentNotesTab,
} from "@scholonix/mobile-ui";
import {
  ErrorBanner,
  OfflineBanner,
  ScreenScaffold,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherStudentNotesScreen() {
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

  const [activeTab, setActiveTab] = useState<StudentNotesTab>("my");
  const [filters, setFilters] = useState<{
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    format: "ALL" | StudentNoteFormat;
    status: "ALL" | Exclude<StudentNoteStatus, "ARCHIVED">;
    search: string;
  }>({
    academicYear: "2026-2027",
    className: "ALL",
    sectionName: "ALL",
    subjectName: "ALL",
    format: "ALL",
    status: "ALL",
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

  const notesQuery = useQuery({
    queryKey: [
      "student-notes-v1",
      token,
      filters.academicYear,
      filters.className,
      filters.sectionName,
      filters.subjectName,
      filters.format,
      filters.status,
      filters.search,
    ],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () =>
      getClient().getStudentNotes({
        academicYear: filters.academicYear || undefined,
        className: filters.className !== "ALL" ? filters.className : undefined,
        sectionName: filters.sectionName !== "ALL" ? filters.sectionName : undefined,
        subjectName: filters.subjectName !== "ALL" ? filters.subjectName : undefined,
        format: filters.format,
        status: filters.status,
        search: filters.search.trim() || undefined,
      }),
    staleTime: 15_000,
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["student-notes-v1"] });
  };

  const handleUploadFile = async (): Promise<SaveStudentNotePayload["asset"]> => {
    if (Platform.OS !== "web" || typeof document === "undefined") {
      showToast("File attachments can be uploaded from the web portal.", false);
      return null;
    }
    return new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".pdf,.doc,.docx,.ppt,.pptx,.txt";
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
          const res = await getClient().uploadStudentNoteFile(formData);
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

  const handleSaveNote = async (payload: SaveStudentNotePayload) => {
    setSaving(true);
    try {
      await getClient().mutateStudentNotes({
        action: "SAVE_NOTE",
        id: payload.id ?? null,
        academicYear: payload.academicYear,
        className: payload.className,
        sectionName: payload.sectionName,
        subjectName: payload.subjectName,
        title: payload.title,
        chapter: payload.chapter,
        format: payload.format,
        status: payload.status,
        pageCount: payload.pageCount,
        dueDate: payload.dueDate ?? null,
        parentsEnabled: payload.parentsEnabled,
        storageProvider: payload.asset?.storageProvider ?? undefined,
        storageKey: payload.asset?.storageKey ?? undefined,
        fileId: payload.asset?.fileId ?? undefined,
        fileUrl: payload.asset?.fileUrl ?? undefined,
        fileName: payload.asset?.fileName ?? undefined,
        mimeType: payload.asset?.mimeType ?? undefined,
        fileSizeBytes: payload.asset?.fileSizeBytes ?? undefined,
      });
      await invalidate();
      showToast(payload.id ? "Note updated." : "Note saved & synced.", true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSaving(false);
    }
  };

  const handleShareNote = async (payload: {
    noteId: string;
    shareScope: StudentNoteShareScope;
    parentsEnabled: boolean;
  }) => {
    setSaving(true);
    try {
      await getClient().mutateStudentNotes({ action: "SHARE_NOTE", ...payload });
      await invalidate();
      showToast("Note shared with classes & parents.", true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveNote = async (noteId: string) => {
    setSaving(true);
    try {
      await getClient().mutateStudentNotes({ action: "ARCHIVE_NOTE", noteId });
      await invalidate();
      showToast("Note archived.", true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreNote = async (noteId: string) => {
    setSaving(true);
    try {
      await getClient().mutateStudentNotes({ action: "RESTORE_NOTE", noteId });
      await invalidate();
      showToast("Note restored to My Notes.", true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    setSaving(true);
    try {
      await getClient().mutateStudentNotes({ action: "DELETE_NOTE", noteId });
      await invalidate();
      showToast("Note deleted.", true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSaving(false);
    }
  };

  const handleOpenAsset = (url: string) => {
    const absUrl = getClient().resolveStudentNoteAssetUrl(url);
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.open(absUrl, "_blank", "noopener,noreferrer");
    } else {
      void Linking.openURL(absUrl);
    }
    setTimeout(() => void invalidate(), 700);
  };

  if (staffMode !== "TEACHER") return null;

  const hero = (
    <TeacherPageHeroHeader
      title={t("studentNotes.title", { defaultValue: "Student Notes" })}
      subtitle={t("studentNotes.subtitle", {
        defaultValue: "Create, manage and share study notes",
      })}
      icon={<BookMarked size={22} color="#FFFFFF" />}
      onBack={() => router.back()}
    />
  );

  return (
    <ScreenScaffold
      hero={hero}
      overlapOffset={-18}
      refreshing={notesQuery.isRefetching}
      onRefresh={() => void notesQuery.refetch()}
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
        {notesQuery.isError ? (
          <ErrorBanner
            message={
              notesQuery.error instanceof Error ? notesQuery.error.message : t("common.retry")
            }
            onRetry={() => void notesQuery.refetch()}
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

        <TeacherStudentNotesView
          mode={mode}
          workspace={notesQuery.data}
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          filters={filters}
          onChangeFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
          saving={saving}
          uploading={uploading}
          onSaveNote={handleSaveNote}
          onShareNote={handleShareNote}
          onArchiveNote={handleArchiveNote}
          onRestoreNote={handleRestoreNote}
          onDeleteNote={handleDeleteNote}
          onUploadFile={handleUploadFile}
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
