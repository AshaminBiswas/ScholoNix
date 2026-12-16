import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { HomeworkView } from "@scholonix/mobile-ui";
import {
  invalidateCampusPortalQueries,
  useCampusPortalQuery,
} from "../../src/lib/use-campus-portal";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

export default function CampusHomeworkScreen() {
  const router = useRouter();
  const { subject: subjectParam } = useLocalSearchParams<{ subject?: string }>();
  const isFocused = useIsFocused();
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const queryClient = useQueryClient();

  const user = useCampusSessionStore((s) => s.user);
  const locale = useCampusSessionStore((s) => s.locale);
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const setSelectedChildId = useCampusSessionStore((s) => s.setSelectedChildId);
  const getClient = useCampusSessionStore((s) => s.getClient);

  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const portalQuery = useCampusPortalQuery();

  const res = portalQuery.data;
  const payload = res && res.role !== "TEACHER" ? res.payload : undefined;
  const isParent = res?.role === "PARENT";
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
      : user?.name || selectedChild?.studentName || "Guardian";
  const roleLabel =
    activeRole === "STUDENT"
      ? t("common.student")
      : activeRole === "TEACHER"
        ? t("common.teacher")
        : t("dashboard.parentRole");

  const notifications = payload?.notifications ?? [];
  const unreadCount = notifications.filter((n) => !(n.read ?? n.isRead)).length;

  const submitMutation = useMutation({
    mutationFn: (homeworkId: string) => getClient().submitHomework({ homeworkId }),
    onMutate: (homeworkId) => {
      setSubmittingId(homeworkId);
    },
    onSettled: () => {
      setSubmittingId(null);
    },
    onSuccess: async () => {
      await invalidateCampusPortalQueries(queryClient);
      await portalQuery.refetch();
    },
  });

  return (
    <HomeworkView
      mode={mode}
      locale={locale}
      guardianName={guardianName}
      roleLabel={roleLabel}
      unreadCount={unreadCount}
      selectedChild={selectedChild}
      childrenList={childrenList}
      selectedChildId={selectedChildId}
      homeworkItems={payload?.homework ?? []}
      loading={portalQuery.isLoading && !portalQuery.data}
      refreshing={portalQuery.isRefetching}
      submittingId={submittingId}
      initialSubject={typeof subjectParam === "string" ? subjectParam : null}
      errorMessage={
        portalQuery.isError && portalQuery.error instanceof Error
          ? portalQuery.error.message
          : submitMutation.isError && submitMutation.error instanceof Error
            ? submitMutation.error.message
            : portalQuery.isError || submitMutation.isError
              ? t("common.retry")
              : null
      }
      onRefresh={() => void portalQuery.refetch()}
      onSelectChild={isParent ? (id) => setSelectedChildId(id) : undefined}
      onMarkCompleted={async (homeworkId) => {
        await submitMutation.mutateAsync(homeworkId);
      }}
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
