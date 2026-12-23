import React, { useMemo, useState } from "react";
import { Linking, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Layers, X } from "lucide-react-native";
import type { PortalStudyResourceItem, QuestionBankSetDTO } from "@scholonix/mobile-shared";
import { ResourcesView } from "@scholonix/mobile-ui";
import {
  readCacheJsonSync,
  writeCacheJson,
} from "../../src/lib/storage";
import { useCampusPortalQuery } from "../../src/lib/use-campus-portal";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

function sanitizeFilename(raw: string, fallback = "study_resource.txt"): string {
  const clean = raw.trim().replace(/[^a-zA-Z0-9._-]+/g, "_");
  return clean || fallback;
}

export default function CampusResourcesScreen() {
  const router = useRouter();
  const { subject: subjectParam } = useLocalSearchParams<{ subject?: string }>();
  const isFocused = useIsFocused();
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const queryClient = useQueryClient();

  const user = useCampusSessionStore((s) => s.user);
  const token = useCampusSessionStore((s) => s.token);
  const locale = useCampusSessionStore((s) => s.locale);
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const setSelectedChildId = useCampusSessionStore((s) => s.setSelectedChildId);
  const getClient = useCampusSessionStore((s) => s.getClient);

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [selectedPracticeSet, setSelectedPracticeSet] = useState<QuestionBankSetDTO | null>(null);

  const portalQuery = useCampusPortalQuery();

  const practiceSetsQuery = useQuery({
    queryKey: ["campus", "practiceSets", activeRole, selectedChildId, user?.id],
    enabled: Boolean(user && token),
    queryFn: async () => {
      try {
        const resQb = await getClient().getQuestionBank({
          view: "practice",
          studentId: selectedChildId || undefined,
        });
        return resQb.practiceSets ?? [];
      } catch {
        return [] as QuestionBankSetDTO[];
      }
    },
    staleTime: 60_000,
    retry: 1,
  });

  const teacherNotesQuery = useQuery({
    queryKey: ["campus", "teacherNotes", activeRole, selectedChildId, user?.id],
    enabled: Boolean(user && token && (activeRole === "STUDENT" || activeRole === "PARENT")),
    queryFn: async () => {
      try {
        const resNotes = await getClient().getStudentNotes({
          studentId: selectedChildId || undefined,
        });
        return resNotes.studentFeed ?? [];
      } catch {
        return [];
      }
    },
    staleTime: 60_000,
    retry: 1,
  });

  const resourcesWorkspaceQuery = useQuery({
    queryKey: ["campus", "resourcesWorkspace", activeRole, user?.id],
    enabled: Boolean(user && token),
    queryFn: async () => {
      try {
        return await getClient().getStudyResourcesWorkspace();
      } catch {
        return null;
      }
    },
    staleTime: 60_000,
    retry: 1,
  });

  const res = portalQuery.data;
  const payload = res && res.role !== "TEACHER" ? res.payload : undefined;
  const selectedChild =
    res?.role === "PARENT"
      ? res.payload.selectedChild
      : res?.role === "STUDENT"
        ? res.payload.student
        : null;
  const childrenList =
    res?.role === "PARENT"
      ? res.payload.children.map((w) => ({
          studentId: w.studentId,
          studentName: w.studentName,
          grade: w.grade,
          section: w.section,
        }))
      : [];

  const guardianName =
    res?.role === "PARENT" && res.payload.guardian?.fullName
      ? res.payload.guardian.fullName
      : res?.role === "TEACHER" && res.payload.teacher?.fullName
        ? res.payload.teacher.fullName
        : user?.name || selectedChild?.studentName || "Campus User";

  const roleLabel =
    activeRole === "STUDENT"
      ? t("common.student")
      : activeRole === "TEACHER"
        ? t("common.teacher")
        : t("dashboard.parentRole");

  const notifications =
    (payload?.notifications ??
      (res?.role === "TEACHER" ? res.payload.notifications : undefined)) ??
    [];
  const unreadCount = notifications.filter((n) => !(n.read || n.isRead)).length;

  const bookmarkCacheKey = useMemo(() => {
    const scope = selectedChild?.id ?? selectedChildId ?? user?.id ?? "default";
    return `scholonix_campus_saved_resources_${scope}`;
  }, [selectedChild?.id, selectedChildId, user?.id]);

  const [savedIdsByScope, setSavedIdsByScope] = useState<
    Record<string, Record<string, boolean>>
  >(() => ({}));

  const savedIds = useMemo(() => {
    const inMem = savedIdsByScope[bookmarkCacheKey];
    if (inMem) return inMem;
    return readCacheJsonSync<Record<string, boolean>>(bookmarkCacheKey) ?? {};
  }, [bookmarkCacheKey, savedIdsByScope]);

  const handleToggleBookmark = (resourceId: string, nextSaved: boolean) => {
    const nextMap = { ...savedIds, [resourceId]: nextSaved };
    setSavedIdsByScope((prev) => ({
      ...prev,
      [bookmarkCacheKey]: nextMap,
    }));
    void writeCacheJson(bookmarkCacheKey, nextMap);
  };

  const mergedResources = useMemo<PortalStudyResourceItem[]>(() => {
    const map = new Map<string, PortalStudyResourceItem>();

    const portalList: PortalStudyResourceItem[] =
      payload?.studyResources ?? [];
    for (const item of portalList) {
      map.set(item.id, item);
    }

    const wsList = resourcesWorkspaceQuery.data?.workspace?.resources ?? [];
    for (const item of wsList) {
      if (item.status && item.status !== "ACTIVE") continue;
      if (item.visibility === "DRAFT" || item.allowView === false) continue;
      const existing = map.get(item.id);
      map.set(item.id, {
        ...existing,
        id: item.id,
        title: item.title,
        topic: item.topic ?? existing?.topic ?? null,
        description: item.description ?? existing?.description ?? null,
        resourceType: item.resourceType,
        className: item.className,
        sectionName: item.sectionName,
        subjectName: item.subjectName,
        folderName: item.topic ?? item.folderName ?? existing?.folderName ?? null,
        storageProvider: item.storageProvider ?? existing?.storageProvider ?? null,
        fileName: item.fileName ?? existing?.fileName ?? null,
        fileExtension: item.fileExtension ?? existing?.fileExtension ?? null,
        mimeType: item.mimeType ?? existing?.mimeType ?? null,
        fileSizeBytes: item.fileSizeBytes ?? existing?.fileSizeBytes ?? null,
        attachments: item.attachments ?? existing?.attachments,
        allowDownload: item.allowDownload ?? existing?.allowDownload ?? true,
        allowView: item.allowView ?? existing?.allowView ?? true,
        noteContent: item.noteContent ?? existing?.noteContent ?? null,
        externalUrl: item.externalUrl ?? existing?.externalUrl ?? null,
        uploadedByName: item.uploadedByName,
        uploadedAt: item.uploadedAt,
        downloadCount: item.downloadCount ?? existing?.downloadCount,
        downloadUrl:
          existing?.downloadUrl ??
          `/api/school/resources/${encodeURIComponent(item.id)}/download`,
      });
    }

    return Array.from(map.values()).sort((a, b) =>
      (b.uploadedAt ?? "").localeCompare(a.uploadedAt ?? ""),
    );
  }, [payload?.studyResources, resourcesWorkspaceQuery.data]);

  const handleDownloadResource = async (resource: PortalStudyResourceItem) => {
    setDownloadingId(resource.id);
    try {
      const client = getClient();
      if (resource.allowDownload === false) {
        return;
      }
      // Prefer short-lived signed URL (ImageKit today, Cloudflare R2 when migrated)
      if (!resource.externalUrl || resource.storageKey || resource.fileName) {
        try {
          const signed = await client.getResourceSignedUrl(resource.id, {
            disposition: "attachment",
          });
          if (signed.signed && signed.url) {
            await Linking.openURL(signed.url);
            return;
          }
        } catch {
          // Fallback to authenticated proxy download stream below
        }
      }
      const targetPath =
        resource.downloadUrl ||
        resource.url ||
        `/api/school/resources/${encodeURIComponent(resource.id)}/download`;
      const downloadUrl = client.resolveResourceDownloadUrl(targetPath);

      const ext =
        resource.fileExtension ||
        (resource.noteContent ? "txt" : "pdf");
      const filename = sanitizeFilename(
        resource.fileName || `${resource.title}.${ext}`,
        `resource_${resource.id}.${ext}`,
      );

      // If this resource is purely an external URL without stored file bytes
      if (resource.externalUrl && !resource.fileName) {
        const canOpen = await Linking.canOpenURL(resource.externalUrl).catch(
          () => false,
        );
        if (canOpen) {
          await Linking.openURL(resource.externalUrl);
          return;
        }
      }

      if (Platform.OS === "web" && typeof document !== "undefined") {
        try {
          const authHeaders = await client.getAuthHeaders();
          const resp = await fetch(downloadUrl, { headers: authHeaders });
          if (resp.ok) {
            const blob = await resp.blob();
            const objUrl = URL.createObjectURL(blob);
            const anchor = document.createElement("a");
            anchor.href = objUrl;
            anchor.download = filename;
            document.body.appendChild(anchor);
            anchor.click();
            document.body.removeChild(anchor);
            setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
            return;
          }
        } catch {
          // Fallback to generating local text/note download below
        }

        const fallbackText =
          resource.noteContent ||
          `${resource.title}\nSubject: ${resource.subjectName ?? resource.subject ?? ""}\nChapter: ${
            resource.folderName ?? ""
          }\nTeacher: ${resource.uploadedByName ?? ""}\n\n${resource.description ?? ""}`;
        const blob = new Blob([fallbackText], {
          type: "text/plain;charset=utf-8",
        });
        const objUrl = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = objUrl;
        anchor.download = sanitizeFilename(`${resource.title}.txt`);
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
        return;
      }

      // Native (iOS / Android) authenticated download & share sheet
      try {
        const authHeaders = await client.getAuthHeaders();
        const downloaded = await File.downloadFileAsync(
          downloadUrl,
          new File(Paths.cache, filename),
          { headers: authHeaders },
        );
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) {
          await Sharing.shareAsync(downloaded.uri, {
            mimeType: resource.mimeType || "application/octet-stream",
            dialogTitle: resource.title,
          });
          return;
        }
      } catch {
        const fallbackText =
          resource.noteContent ||
          `${resource.title}\n${resource.subjectName ?? ""}\n${resource.description ?? ""}`;
        const file = new File(
          Paths.cache,
          sanitizeFilename(`${resource.title}.txt`),
        );
        if (!file.exists) {
          file.create({ intermediates: true, overwrite: true });
        }
        file.writeSync(fallbackText);
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) {
          await Sharing.shareAsync(file.uri, {
            mimeType: "text/plain",
            dialogTitle: resource.title,
          });
          return;
        }
      }

      await Share.share({
        title: resource.title,
        message: `${resource.title}${resource.description ? `\n${resource.description}` : ""}`,
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleOpenExternalVideo = async (url: string) => {
    const supported = await Linking.canOpenURL(url).catch(() => false);
    if (supported) {
      await Linking.openURL(url);
    }
  };

  const practiceSets = practiceSetsQuery.data ?? [];
  const isDark = mode === "dark";
  const cardBg = isDark ? "#1E1B4B" : "#FFFFFF";
  const subBg = isDark ? "#0F172A" : "#F7F8FF";
  const borderCol = isDark ? "#2E2A69" : "#E5E7F5";
  const textMain = isDark ? "#F8FAFC" : "#17172E";
  const textMuted = isDark ? "#CBD5E1" : "#686B85";

  return (
    <View style={{ flex: 1 }}>
      <ResourcesView
        mode={mode}
        locale={locale}
        guardianName={guardianName}
        roleLabel={roleLabel}
        unreadCount={unreadCount}
        selectedChild={selectedChild}
        childrenList={childrenList}
        selectedChildId={selectedChildId}
        resources={mergedResources}
        savedIds={savedIds}
        loading={
          portalQuery.isLoading &&
          !portalQuery.data &&
          resourcesWorkspaceQuery.isLoading &&
          !resourcesWorkspaceQuery.data
        }
        refreshing={
          portalQuery.isRefetching || resourcesWorkspaceQuery.isRefetching || practiceSetsQuery.isRefetching
        }
        downloadingId={downloadingId}
        initialSubject={typeof subjectParam === "string" ? subjectParam : null}
        errorMessage={
          portalQuery.isError && !portalQuery.data
            ? portalQuery.error instanceof Error
              ? portalQuery.error.message
              : t("common.retry")
            : null
        }
        onRefresh={() => {
          void queryClient.invalidateQueries({
            queryKey: ["campus", "resourcesWorkspace"],
          });
          void queryClient.invalidateQueries({
            queryKey: ["campus", "practiceSets"],
          });
          void portalQuery.refetch();
          void resourcesWorkspaceQuery.refetch();
          void practiceSetsQuery.refetch();
        }}
        onSelectChild={res?.role === "PARENT" ? (id) => setSelectedChildId(id) : undefined}
        onToggleBookmark={handleToggleBookmark}
        onDownloadResource={handleDownloadResource}
        onOpenExternalVideo={handleOpenExternalVideo}
        onOpenNotifications={() => router.push("/notifications")}
        onOpenMenu={() => router.push("/(tabs)")}
        onBack={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace("/(tabs)");
          }
        }}
        isFocused={isFocused}
      />

      {practiceSets.length > 0 || (teacherNotesQuery.data ?? []).length > 0 ? (
        <View style={[qbStyles.strip, { backgroundColor: cardBg, borderTopColor: borderCol }]}>
          {practiceSets.length > 0 ? (
            <>
              <View style={qbStyles.stripHeader}>
                <Layers size={15} color="#7028E4" />
                <Text style={[qbStyles.stripTitle, { color: textMain }]}>
                  {t("questionBank.practiceSetsHeading", { defaultValue: "Published Practice Sets" })} ({practiceSets.length})
                </Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {practiceSets.map((ps) => (
                  <Pressable
                    key={ps.id}
                    onPress={() => setSelectedPracticeSet(ps)}
                    style={[qbStyles.setPill, { backgroundColor: subBg, borderColor: borderCol }]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: textMain }} numberOfLines={1}>
                      {ps.title}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: textMuted }}>
                      {ps.subjectName} • {ps.questionsCount} Qs • {ps.totalMarks} Marks
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          ) : null}

          {(teacherNotesQuery.data ?? []).length > 0 ? (
            <>
              <View style={[qbStyles.stripHeader, { marginTop: practiceSets.length > 0 ? 4 : 0 }]}>
                <Text style={[qbStyles.stripTitle, { color: textMain }]}>
                  {t("studentNotes.teacherNotesHeading", { defaultValue: "Teacher Notes" })} ({(teacherNotesQuery.data ?? []).length})
                </Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {(teacherNotesQuery.data ?? []).map((note) => (
                  <Pressable
                    key={note.id}
                    onPress={async () => {
                      if (!note.isReadByMe) {
                        await getClient()
                          .mutateStudentNotes({ action: "MARK_NOTE_READ", noteId: note.id })
                          .catch(() => undefined);
                        void teacherNotesQuery.refetch();
                      }
                      if (note.downloadUrl) {
                        const abs = getClient().resolveStudentNoteAssetUrl(note.downloadUrl);
                        void Linking.openURL(abs);
                      }
                    }}
                    style={[qbStyles.setPill, { backgroundColor: subBg, borderColor: borderCol }]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: textMain }} numberOfLines={1}>
                      {note.title}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: textMuted }}>
                      {note.format} • {note.sizeLabel} {note.isReadByMe ? "• Read" : "• Tap to read"}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          ) : null}
        </View>
      ) : null}

      <Modal
        visible={Boolean(selectedPracticeSet)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedPracticeSet(null)}
      >
        <View style={qbStyles.modalOverlay}>
          <View style={[qbStyles.modalCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
            <View style={qbStyles.modalHead}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 15, fontWeight: "800", color: textMain }} numberOfLines={1}>
                  {selectedPracticeSet?.title}
                </Text>
                <Text style={{ fontSize: 11.5, color: textMuted }}>
                  {selectedPracticeSet?.subjectName} • {selectedPracticeSet?.setType} • {selectedPracticeSet?.totalMarks} Marks
                </Text>
              </View>
              <Pressable onPress={() => setSelectedPracticeSet(null)}>
                <X size={18} color={textMuted} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: 8 }}>
              {(selectedPracticeSet?.items ?? []).map((q, idx) => (
                <View key={q.id} style={[qbStyles.qItem, { backgroundColor: subBg, borderColor: borderCol }]}>
                  <Text style={{ fontSize: 12.5, fontWeight: "700", color: textMain }}>
                    Q{idx + 1}. {q.prompt}
                  </Text>
                  <Text style={{ fontSize: 11, color: textMuted }}>
                    {q.questionType} • {q.difficulty} • {q.marks} Marks
                  </Text>
                  {q.options && q.options.length > 0 ? (
                    <View style={{ gap: 3, marginTop: 4 }}>
                      {q.options.map((opt, oi) => (
                        <Text key={`${q.id}-${oi}`} style={{ fontSize: 11.5, color: textMuted }}>
                          {String.fromCharCode(65 + oi)}. {opt}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const qbStyles = StyleSheet.create({
  strip: {
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  stripHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  stripTitle: { fontSize: 12.5, fontWeight: "800" },
  setPill: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minWidth: 170,
    maxWidth: 230,
    gap: 2,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.52)",
    justifyContent: "flex-end",
    padding: 14,
  },
  modalCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  modalHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  qItem: { borderRadius: 12, borderWidth: 1, padding: 10, gap: 3 },
});
