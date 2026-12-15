import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Bell, Calendar, CheckCircle2 } from "lucide-react-native";
import { RADII, SPACING, TYPOGRAPHY } from "@scholonix/mobile-shared";
import {
  AppCard,
  ErrorBanner,
  LoadingSkeleton,
  OfflineBanner,
  PrimaryButton,
  ScreenScaffold,
  StatusBadge,
  TopHeaderBar,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

export default function CampusUpdatesScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const queryClient = useQueryClient();

  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const getClient = useCampusSessionStore((s) => s.getClient);

  const portalQuery = useQuery({
    queryKey: ["campus-updates-portal", activeRole, selectedChildId],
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

  const eventsQuery = useQuery({
    queryKey: ["campus-updates-events"],
    enabled: activeRole !== "STUDENT",
    queryFn: () => getClient().getEvents(),
  });

  const ackMutation = useMutation({
    mutationFn: (noticeId: string) => getClient().acknowledgeNotice(noticeId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["campus-updates-portal"] });
    },
  });

  const markReadMutation = useMutation({
    mutationFn: (notificationId: string) =>
      getClient().postPortalAction(
        activeRole === "TEACHER"
          ? "teacher"
          : activeRole === "STUDENT"
            ? "student"
            : "parent",
        {
          action: "MARK_NOTIFICATION_READ",
          notificationId,
        },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["campus-updates-portal"] });
      await queryClient.invalidateQueries({ queryKey: ["campus-home"] });
    },
  });

  const payload = portalQuery.data;
  const notifications = payload?.notifications ?? [];
  const upcomingEvents =
    (payload && "upcomingEvents" in payload ? payload.upcomingEvents : undefined) ??
    (payload && "events" in payload ? payload.events : undefined) ??
    [];

  const snapshotEvents =
    ((eventsQuery.data?.snapshot as { events?: Array<{ id: string; title: string; startDate: string; eventType?: string; venueName?: string | null }> } | undefined)?.events) ??
    [];

  const combinedEvents = upcomingEvents.length > 0 ? upcomingEvents : snapshotEvents;

  return (
    <ScreenScaffold>
      <TopHeaderBar title={t("tabs.updates")} subtitle={activeRole ?? undefined} />
      <OfflineBanner />

      <PrimaryButton
        label={`${t("notifications.title")} (${notifications.filter((n) => !(n.read ?? n.isRead)).length})`}
        onPress={() => router.push("/notifications")}
        variant="secondary"
      />

      {portalQuery.isLoading ? <LoadingSkeleton /> : null}
      {portalQuery.isError ? (
        <ErrorBanner
          message={
            portalQuery.error instanceof Error
              ? portalQuery.error.message
              : t("common.retry")
          }
          onRetry={() => void portalQuery.refetch()}
        />
      ) : null}

      <AppCard>
        <View style={styles.titleRow}>
          <Bell size={17} color={colors.brandAccent} />
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("campus.noticesTitle")} ({notifications.length})
          </Text>
        </View>

        {notifications.length === 0 ? (
          <Text style={[styles.muted, { color: colors.textMuted }]}>{t("common.noData")}</Text>
        ) : (
          notifications.map((item) => (
            <View
              key={item.id}
              style={[
                styles.itemCard,
                { backgroundColor: colors.backgroundSecondary, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                  {item.title}
                </Text>
                <StatusBadge
                  label={(item.read ?? item.isRead) ? t("campus.acknowledged") : "NEW"}
                  tone={(item.read ?? item.isRead) ? "success" : "brand"}
                />
              </View>
              <Text style={[styles.muted, { color: colors.textSecondary }]}>
                {item.message}
              </Text>
              {!(item.read ?? item.isRead) ? (
                <PrimaryButton
                  label={t("campus.acknowledge")}
                  onPress={() => {
                    markReadMutation.mutate(item.id);
                    ackMutation.mutate(item.id);
                  }}
                  loading={markReadMutation.isPending && markReadMutation.variables === item.id}
                  variant="secondary"
                />
              ) : (
                <View style={styles.ackDoneRow}>
                  <CheckCircle2 size={14} color={colors.successText} />
                  <Text style={[styles.muted, { color: colors.successText }]}>
                    {t("campus.acknowledged")}
                  </Text>
                </View>
              )}
            </View>
          ))
        )}
      </AppCard>

      <AppCard>
        <View style={styles.titleRow}>
          <Calendar size={17} color={colors.infoText} />
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("dashboard.eventsTile")} ({combinedEvents.length})
          </Text>
        </View>

        {combinedEvents.length === 0 ? (
          <Text style={[styles.muted, { color: colors.textMuted }]}>
            {t("dashboard.noUpcomingEvents")}
          </Text>
        ) : (
          combinedEvents.map((ev) => (
            <View
              key={ev.id}
              style={[
                styles.itemCard,
                { backgroundColor: colors.backgroundSecondary, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                  {ev.title}
                </Text>
                {ev.eventType ? <StatusBadge label={ev.eventType} tone="info" /> : null}
              </View>
              <Text style={[styles.muted, { color: colors.textMuted }]}>
                {String(ev.startDate).slice(0, 10)}
              </Text>
            </View>
          ))
        )}
      </AppCard>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  sectionTitle: { fontSize: TYPOGRAPHY.headingSize, fontWeight: "800" },
  itemCard: {
    borderRadius: RADII.input,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 6,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  itemTitle: { flex: 1, fontSize: TYPOGRAPHY.bodySize, fontWeight: "700" },
  muted: { fontSize: TYPOGRAPHY.captionSize },
  ackDoneRow: { flexDirection: "row", alignItems: "center", gap: 5 },
});
