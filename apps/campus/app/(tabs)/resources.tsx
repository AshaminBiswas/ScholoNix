import React, { useMemo, useState } from "react";
import { Linking, Platform, Share } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import type { PortalStudyResourceItem } from "@scholonix/mobile-shared";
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

  const portalQuery = useCampusPortalQuery();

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
  const unreadCount = notifications.filter((n) => !(n.read ?? n.isRead)).length;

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
      const existing = map.get(item.id);
      map.set(item.id, {
        ...existing,
        id: item.id,
        title: item.title,
        description: item.description ?? existing?.description ?? null,
        resourceType: item.resourceType,
        className: item.className,
        sectionName: item.sectionName,
        subjectName: item.subjectName,
        folderName: item.folderName ?? existing?.folderName ?? null,
        fileName: item.fileName ?? existing?.fileName ?? null,
        fileExtension: item.fileExtension ?? existing?.fileExtension ?? null,
        mimeType: item.mimeType ?? existing?.mimeType ?? null,
        fileSizeBytes: item.fileSizeBytes ?? existing?.fileSizeBytes ?? null,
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

  return (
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
        portalQuery.isRefetching || resourcesWorkspaceQuery.isRefetching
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
        void portalQuery.refetch();
        void resourcesWorkspaceQuery.refetch();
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
  );
}
