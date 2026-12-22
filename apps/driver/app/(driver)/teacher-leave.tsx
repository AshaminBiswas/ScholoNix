import React from "react";
import { Linking, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  resolveActiveStaffAppMode,
  type TeacherLeaveAttachmentItem,
} from "@scholonix/mobile-shared";
import {
  TeacherLeaveView,
  type TeacherLeaveSubmitPayload,
} from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherLeaveScreen() {
  const { mode } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const school = useDriverStore((s) => s.school);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const sendTeacherAction = useDriverStore((s) => s.sendTeacherAction);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherPortal(),
  });

  if (staffMode !== "TEACHER") return null;

  const portal = portalQuery.data;
  const schoolName = portal?.schoolInfo?.name || school?.name || "ScholoNix Teacher";

  const handleUploadAttachment = async (file: {
    name: string;
    type: string;
    size: number;
    webFile?: File;
  }): Promise<TeacherLeaveAttachmentItem> => {
    const client = getClient();
    const formData = new FormData();
    if (Platform.OS === "web" && file.webFile) {
      formData.append("file", file.webFile, file.name);
    }
    const res = await client.uploadStudyMaterialFiles(formData);
    const up = res.uploaded;
    return {
      id: up.fileId || `${Date.now()}`,
      fileName: up.fileName,
      fileSizeBytes: up.fileSizeBytes,
      mimeType: up.mimeType,
      storageKey: up.storageKey,
      storageProvider: up.storageProvider,
    };
  };

  const handleSubmitLeave = async (payload: TeacherLeaveSubmitPayload) => {
    if (payload.requestId) {
      await sendTeacherAction(
        {
          action: "UPDATE_LEAVE_REQUEST",
          requestId: payload.requestId,
          leaveType: payload.leaveType,
          durationMode: payload.durationMode,
          halfDaySession: payload.halfDaySession ?? null,
          fromDate: payload.fromDate,
          toDate: payload.toDate,
          reason: payload.reason,
          contactNumber: payload.contactNumber || null,
          alternateContact: payload.alternateContact || null,
          saveAsDraft: payload.saveAsDraft,
          attachments: payload.attachments,
        },
        false,
      );
    } else {
      await sendTeacherAction(
        {
          action: "SUBMIT_LEAVE_REQUEST",
          teacherId: portal?.teacher?.id ?? null,
          academicYear: payload.academicYear,
          leaveType: payload.leaveType,
          durationMode: payload.durationMode,
          halfDaySession: payload.halfDaySession ?? null,
          fromDate: payload.fromDate,
          toDate: payload.toDate,
          reason: payload.reason,
          contactNumber: payload.contactNumber || null,
          alternateContact: payload.alternateContact || null,
          saveAsDraft: payload.saveAsDraft,
          attachments: payload.attachments,
        },
        false,
      );
    }
    await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
  };

  const handleWithdrawLeave = async (requestId: string) => {
    await sendTeacherAction(
      {
        action: "WITHDRAW_LEAVE_REQUEST",
        requestId,
      },
      false,
    );
    await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
  };

  const handleRequestCancellation = async (requestId: string, reason: string) => {
    await sendTeacherAction(
      {
        action: "REQUEST_LEAVE_CANCELLATION",
        requestId,
        reason,
      },
      false,
    );
    await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
  };

  const handleOpenAttachment = async (att: TeacherLeaveAttachmentItem) => {
    if (!att.storageKey) return;
    const url = getClient().resolveHomeworkAttachmentDownloadUrl(att.storageKey);
    await Linking.openURL(url).catch(() => undefined);
  };

  return (
    <TeacherLeaveView
      mode={mode}
      schoolName={schoolName}
      teacherPhone={portal?.teacher?.phone ?? user?.phone ?? null}
      requests={portal?.leaveRequests ?? []}
      policy={portal?.leavePolicy ?? null}
      balance={portal?.leaveBalance ?? null}
      loading={portalQuery.isLoading && !portalQuery.data}
      refreshing={portalQuery.isRefetching}
      errorMessage={
        portalQuery.isError
          ? portalQuery.error instanceof Error
            ? portalQuery.error.message
            : "Failed to load leave applications"
          : null
      }
      onBack={() => router.back()}
      onRefresh={() => void portalQuery.refetch()}
      onUploadAttachment={handleUploadAttachment}
      onSubmitLeave={handleSubmitLeave}
      onWithdrawLeave={handleWithdrawLeave}
      onRequestCancellation={handleRequestCancellation}
      onOpenAttachment={handleOpenAttachment}
    />
  );
}
