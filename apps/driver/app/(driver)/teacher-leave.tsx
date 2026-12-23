import React, { useCallback, useState } from "react";
import { Linking, Platform, View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  resolveActiveStaffAppMode,
  type TeacherLeaveAttachmentItem,
  type TeacherLeaveSessionFilter,
} from "@scholonix/mobile-shared";
import {
  TeacherLeavePortalView,
  type TeacherLeavePortalSubmitInput,
} from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

function pickWebLeaveFile(): Promise<File | null> {
  return new Promise((resolve) => {
    if (Platform.OS !== "web" || typeof document === "undefined") {
      resolve(null);
      return;
    }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".pdf,.jpg,.jpeg,.png";
    input.onchange = () => {
      resolve(input.files?.[0] ?? null);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export default function TeacherLeaveScreen() {
  const { mode } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [filters, setFilters] = useState<{
    leaveType: string;
    status: string;
    session: TeacherLeaveSessionFilter;
    page: number;
    pageSize: number;
  }>({
    leaveType: "ALL",
    status: "ALL",
    session: "current",
    page: 1,
    pageSize: 5,
  });

  const leaveQuery = useQuery({
    queryKey: ["teacher-leave-workspace", token, filters],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherLeaveWorkspace(filters),
    staleTime: 15_000,
  });

  const refreshAll = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["teacher-leave-workspace"] });
    await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
  }, [queryClient]);

  const handleUploadAttachment = useCallback(async (): Promise<TeacherLeaveAttachmentItem | null> => {
    const file = await pickWebLeaveFile();
    if (!file) return null;
    const allowed = ["application/pdf", "image/jpeg", "image/png"];
    if (file.type && !allowed.includes(file.type)) {
      throw new Error("Invalid file format. Please upload a PDF, JPG, or PNG file.");
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new Error("Attachment exceeds the 5 MB size limit.");
    }
    const formData = new FormData();
    formData.append("file", file, file.name);
    const res = await getClient().uploadTeacherLeaveAttachment(formData);
    return {
      id: res.asset.id,
      fileName: res.asset.fileName,
      fileSizeBytes: res.asset.fileSizeBytes,
      mimeType: res.asset.mimeType,
      storageKey: res.asset.storageKey,
      storageProvider: res.asset.storageProvider,
    };
  }, [getClient]);

  const handleSubmitLeave = useCallback(
    async (payload: TeacherLeavePortalSubmitInput) => {
      await getClient().submitTeacherLeaveRequest({
        leaveType: payload.leaveType,
        durationOption: payload.durationOption,
        fromDate: payload.fromDate,
        toDate: payload.toDate,
        reason: payload.reason,
        attachments: payload.attachments,
      });
      await refreshAll();
    },
    [getClient, refreshAll],
  );

  const handleWithdrawLeave = useCallback(
    async (requestId: string) => {
      await getClient().mutateTeacherLeaveRequest({ action: "WITHDRAW", requestId });
      await refreshAll();
    },
    [getClient, refreshAll],
  );

  const handleRequestCancellation = useCallback(
    async (requestId: string, reason: string) => {
      await getClient().mutateTeacherLeaveRequest({
        action: "REQUEST_CANCELLATION",
        requestId,
        reason,
      });
      await refreshAll();
    },
    [getClient, refreshAll],
  );

  const handleOpenAssetUrl = useCallback(
    (url: string) => {
      const resolved = getClient().resolveTeacherLeaveAssetUrl(url);
      void Linking.openURL(resolved).catch(() => undefined);
    },
    [getClient],
  );

  if (staffMode !== "TEACHER") return null;

  return (
    <View style={{ flex: 1 }}>
      <TeacherLeavePortalView
        mode={mode}
        workspace={leaveQuery.data ?? null}
        loading={leaveQuery.isLoading}
        refreshing={leaveQuery.isRefetching}
        errorText={leaveQuery.error instanceof Error ? leaveQuery.error.message : null}
        filters={filters}
        onChangeFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
        onBack={() => router.back()}
        onRefresh={() => void refreshAll()}
        onUploadAttachment={handleUploadAttachment}
        onSubmitLeave={handleSubmitLeave}
        onWithdrawLeave={handleWithdrawLeave}
        onRequestCancellation={handleRequestCancellation}
        onOpenAssetUrl={handleOpenAssetUrl}
      />
    </View>
  );
}
