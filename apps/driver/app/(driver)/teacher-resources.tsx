import React, { useMemo } from "react";
import { Linking, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  resolveActiveStaffAppMode,
  type PortalStudyResourceItem,
  type StudyResourceAttachmentItem,
} from "@scholonix/mobile-shared";
import {
  TeacherStudyMaterialView,
  type StudyMaterialDraftPayload,
} from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherResourcesScreen() {
  const { mode } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const school = useDriverStore((s) => s.school);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherPortal(),
  });

  const resourcesQuery = useQuery({
    queryKey: ["teacher-resources", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getStudyResourcesWorkspace(),
  });

  const workspace = resourcesQuery.data?.workspace;

  const availableClasses = useMemo(() => {
    if (workspace?.availableClasses && workspace.availableClasses.length > 0) {
      return workspace.availableClasses;
    }
    const assignments = portalQuery.data?.classAssignments ?? [];
    const map = new Map<string, Set<string>>();
    for (const a of assignments) {
      if (!a.className) continue;
      if (!map.has(a.className)) map.set(a.className, new Set());
      map.get(a.className)!.add(a.sectionName || "A");
    }
    if (map.size > 0) {
      return Array.from(map.entries()).map(([name, secs]) => ({
        name,
        sections: Array.from(secs),
      }));
    }
    return [
      { name: "Class IX", sections: ["A", "B"] },
      { name: "Class X", sections: ["A", "B"] },
    ];
  }, [portalQuery.data?.classAssignments, workspace?.availableClasses]);

  const availableSubjects = useMemo(() => {
    if (workspace?.availableSubjects && workspace.availableSubjects.length > 0) {
      return workspace.availableSubjects;
    }
    const set = new Set<string>();
    for (const a of portalQuery.data?.classAssignments ?? []) {
      if (a.subjectName) set.add(a.subjectName);
    }
    if (set.size > 0) return Array.from(set);
    return ["Mathematics", "Physics", "Science", "English", "Computer Science"];
  }, [portalQuery.data?.classAssignments, workspace?.availableSubjects]);

  if (staffMode !== "TEACHER") return null;

  const schoolName =
    portalQuery.data?.schoolInfo?.name || school?.name || "ScholoNix Teacher";

  const handleUploadFiles = async (
    files: Array<{ name: string; type: string; size: number; webFile?: File; uri?: string }>,
    onProgress: (pct: number) => void,
  ): Promise<StudyResourceAttachmentItem[]> => {
    const client = getClient();
    const formData = new FormData();
    for (const f of files) {
      if (Platform.OS === "web" && f.webFile) {
        formData.append("files", f.webFile, f.name);
      } else if (f.uri) {
        formData.append(
          "files",
          {
            uri: f.uri,
            name: f.name,
            type: f.type || "application/octet-stream",
          } as unknown as Blob,
        );
      }
    }
    onProgress(45);
    const res = await client.uploadStudyMaterialFiles(formData);
    onProgress(95);
    const list = res.uploadedFiles ?? (res.uploaded ? [res.uploaded] : []);
    return list.map((u, idx) => ({
      id: u.fileId || `${Date.now()}-${idx}`,
      storageKey: u.storageKey,
      storageProvider: u.storageProvider,
      fileId: u.fileId ?? null,
      fileName: u.fileName,
      fileExtension: u.fileExtension,
      mimeType: u.mimeType,
      fileSizeBytes: u.fileSizeBytes,
      externalUrl: null,
    }));
  };

  const handleSaveMaterial = async (payload: StudyMaterialDraftPayload) => {
    const client = getClient();
    const primary = payload.attachments[0];
    const common = {
      title: payload.title,
      topic: payload.topic || null,
      description: payload.description || null,
      resourceType: payload.resourceType,
      academicYear: payload.academicYear || null,
      className: payload.className,
      sectionName: payload.sectionName || "ALL",
      subjectName: payload.subjectName,
      folderName: payload.topic || `${payload.className} · ${payload.subjectName}`,
      noteContent: payload.noteContent || null,
      externalUrl: payload.externalUrl || null,
      storageKey: primary?.storageKey ?? null,
      storageProvider: primary?.storageProvider ?? null,
      fileId: primary?.fileId ?? null,
      fileName: primary?.fileName ?? null,
      fileExtension: primary?.fileExtension ?? null,
      mimeType: primary?.mimeType ?? null,
      fileSizeBytes: primary?.fileSizeBytes ?? null,
      attachments: payload.attachments,
      visibility: payload.visibility,
      shareMode: payload.shareMode,
      availableFrom: payload.availableFrom || null,
      expiresAt: payload.expiresAt || null,
      allowDownload: payload.allowDownload,
      allowView: payload.allowView,
    };

    if (payload.resourceId) {
      await client.postStudyResourceAction({
        action: "UPDATE_RESOURCE",
        resourceId: payload.resourceId,
        ...common,
      });
    } else {
      await client.postStudyResourceAction({
        action: "CREATE_RESOURCE",
        ...common,
      });
    }

    await queryClient.invalidateQueries({ queryKey: ["teacher-resources"] });
    await queryClient.invalidateQueries({ queryKey: ["campus", "resourcesWorkspace"] });
  };

  const handleDeleteMaterial = async (resourceId: string) => {
    await getClient().postStudyResourceAction({
      action: "DELETE_RESOURCE",
      resourceId,
    });
    await queryClient.invalidateQueries({ queryKey: ["teacher-resources"] });
    await queryClient.invalidateQueries({ queryKey: ["campus", "resourcesWorkspace"] });
  };

  const handleOpenSignedResource = async (
    resource: PortalStudyResourceItem,
    opts?: { attachmentId?: string; disposition?: "inline" | "attachment" },
  ) => {
    const client = getClient();
    if (resource.externalUrl && !resource.storageKey && !resource.fileName) {
      await Linking.openURL(resource.externalUrl).catch(() => undefined);
      return;
    }

    try {
      const signed = await client.getResourceSignedUrl(resource.id, opts);
      const targetUrl = signed.url.startsWith("/")
        ? client.resolveResourceDownloadUrl(signed.url)
        : signed.url;

      if (Platform.OS === "web" && typeof document !== "undefined") {
        if (signed.signed) {
          window.open(targetUrl, "_blank", "noopener,noreferrer");
          return;
        }
        const headers = await client.getAuthHeaders();
        const resp = await fetch(targetUrl, { headers });
        if (resp.ok) {
          const blob = await resp.blob();
          const objUrl = URL.createObjectURL(blob);
          if (opts?.disposition === "inline") {
            window.open(objUrl, "_blank", "noopener,noreferrer");
          } else {
            const anchor = document.createElement("a");
            anchor.href = objUrl;
            anchor.download = signed.fileName || resource.fileName || `${resource.title}.pdf`;
            document.body.appendChild(anchor);
            anchor.click();
            document.body.removeChild(anchor);
          }
          setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
          return;
        }
      }

      await Linking.openURL(targetUrl).catch(() => undefined);
    } catch {
      const fallback = resource.externalUrl
        ? resource.externalUrl
        : client.resolveResourceDownloadUrl(resource.id);
      await Linking.openURL(fallback).catch(() => undefined);
    }
  };

  return (
    <TeacherStudyMaterialView
      mode={mode}
      schoolName={schoolName}
      viewerUserId={workspace?.viewerUserId || user?.id}
      canUpload={workspace?.canUpload ?? true}
      canManageAll={workspace?.canManageAll ?? false}
      resources={workspace?.resources ?? []}
      availableClasses={availableClasses}
      availableSubjects={availableSubjects}
      storageInfo={workspace?.storageInfo}
      loading={resourcesQuery.isLoading && !resourcesQuery.data}
      refreshing={resourcesQuery.isRefetching}
      errorMessage={
        resourcesQuery.isError
          ? resourcesQuery.error instanceof Error
            ? resourcesQuery.error.message
            : "Failed to load study materials"
          : null
      }
      onBack={() => router.back()}
      onRefresh={() => void resourcesQuery.refetch()}
      onUploadFiles={handleUploadFiles}
      onSaveMaterial={handleSaveMaterial}
      onDeleteMaterial={handleDeleteMaterial}
      onOpenSignedResource={handleOpenSignedResource}
    />
  );
}
