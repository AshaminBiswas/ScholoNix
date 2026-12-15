import React from "react";
import { useIsFocused, useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { NotificationsView } from "@scholonix/mobile-ui";
import { useAppTheme } from "../src/providers/app-providers";
import { useCampusSessionStore } from "../src/stores/session-store";

export default function CampusNotificationsScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const queryClient = useQueryClient();
  const { mode } = useAppTheme();

  const locale = useCampusSessionStore((s) => s.locale);
  const school = useCampusSessionStore((s) => s.school);
  const baseUrl = useCampusSessionStore((s) => s.baseUrl);
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const getClient = useCampusSessionStore((s) => s.getClient);

  const portalQuery = useQuery({
    queryKey: ["campus-notifications", activeRole, selectedChildId],
    enabled: Boolean(activeRole),
    queryFn: async () => {
      const client = getClient();
      if (activeRole === "PARENT") {
        return client.getParentPortal(selectedChildId ?? undefined);
      }
      if (activeRole === "TEACHER") {
        return client.getTeacherPortal();
      }
      return client.getStudentPortal();
    },
  });

  const markReadMutation = useMutation({
    mutationFn: async (notificationId: string) => {
      const portalKind =
        activeRole === "TEACHER"
          ? "teacher"
          : activeRole === "STUDENT"
            ? "student"
            : "parent";
      await getClient().postPortalAction(portalKind, {
        action: "MARK_NOTIFICATION_READ",
        notificationId,
      });
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["campus-notifications"] }),
        queryClient.invalidateQueries({ queryKey: ["campus-home"] }),
        queryClient.invalidateQueries({ queryKey: ["campus-updates-portal"] }),
      ]);
    },
  });

  return (
    <NotificationsView
      mode={mode}
      locale={locale}
      school={school}
      baseUrl={baseUrl}
      notifications={portalQuery.data?.notifications ?? []}
      loading={portalQuery.isLoading}
      refreshing={portalQuery.isRefetching}
      errorMessage={
        portalQuery.isError && portalQuery.error instanceof Error
          ? portalQuery.error.message
          : null
      }
      onRefresh={() => void portalQuery.refetch()}
      onBack={() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace("/(tabs)");
        }
      }}
      onMarkRead={(id) => markReadMutation.mutateAsync(id)}
      isFocused={isFocused}
    />
  );
}
