import React, { useEffect, useMemo, useState } from "react";
import { Animated, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Bell,
  Calendar,
  CheckCheck,
  CheckCircle2,
  MapPin,
  Megaphone,
  MessageSquare,
  Phone,
  Users,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
} from "@scholonix/mobile-shared";
import { useSmoothKeyTransition } from "@scholonix/mobile-ui";
import {
  AnimatedScaleTile,
  ErrorBanner,
  OfflineBanner,
  PrimaryButton,
  ScreenScaffold,
  StaggeredSection,
  StatusBadge,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

type MessagesTab = "notices" | "notifications" | "events" | "guardians";

export default function TeacherMessagesScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const sendTeacherAction = useDriverStore((s) => s.sendTeacherAction);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [activeTab, setActiveTab] = useState<MessagesTab>("notices");
  const [markingAll, setMarkingAll] = useState(false);
  const [ackingId, setAckingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const tabMotion = useSmoothKeyTransition(activeTab, 6);

  useEffect(() => {
    if (
      params.tab === "notices" ||
      params.tab === "notifications" ||
      params.tab === "events" ||
      params.tab === "guardians"
    ) {
      setActiveTab(params.tab);
    }
  }, [params.tab]);

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherPortal(),
    staleTime: 30_000,
  });

  const commsQuery = useQuery({
    queryKey: ["teacher-communications", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getCommunicationsWorkspace(),
    staleTime: 30_000,
  });

  const portal = portalQuery.data;
  const notices = portal?.notices ?? [];
  const commsNotices = commsQuery.data?.notices ?? [];
  const notifications = portal?.notifications ?? [];
  const unreadNotifs = notifications.filter((n) => !n.read && !n.isRead);
  const events = portal?.upcomingEvents ?? portal?.events ?? [];
  const guardians = portal?.linkedGuardians ?? [];

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    setBanner(null);
    try {
      await sendTeacherAction(
        { action: "MARK_NOTIFICATION_READ", notificationId: "ALL" },
        true,
      );
      setBanner({ ok: true, text: "All notifications marked as read." });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof Error ? err.message : t("common.retry") });
    } finally {
      setMarkingAll(false);
    }
  };

  const handleAcknowledgeNotice = async (noticeId: string) => {
    setAckingId(noticeId);
    setBanner(null);
    try {
      await getClient().postNoticeAction({ action: "ACKNOWLEDGE_NOTICE", noticeId });
      setBanner({ ok: true, text: t("campus.acknowledged") });
      await queryClient.invalidateQueries({ queryKey: ["teacher-communications"] });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof Error ? err.message : t("common.retry") });
    } finally {
      setAckingId(null);
    }
  };

  if (staffMode !== "TEACHER") return null;

  const hero = (
    <TeacherPageHeroHeader
      title={t("tabs.teacherMessages")}
      subtitle={portal?.schoolInfo?.name || t("teacher.messagesHubTitle")}
      icon={<MessageSquare size={22} color="#FFFFFF" />}
      onBack={() => router.replace("/(driver)/teacher-home" as Href)}
    />
  );

  return (
    <ScreenScaffold
      hero={hero}
      overlapOffset={-16}
      refreshing={portalQuery.isRefetching || commsQuery.isRefetching}
      onRefresh={() => {
        void portalQuery.refetch();
        void commsQuery.refetch();
      }}
    >
      <OfflineBanner />
      {portalQuery.isError ? (
        <ErrorBanner
          message={portalQuery.error instanceof Error ? portalQuery.error.message : t("common.retry")}
          onRetry={() => void portalQuery.refetch()}
        />
      ) : null}

      {banner ? (
        <View
          style={[
            styles.bannerBox,
            { backgroundColor: banner.ok ? tokens.successTintBg : "#FEE2E2" },
          ]}
        >
          <Text
            style={{
              fontSize: 12,
              fontWeight: "700",
              color: banner.ok ? tokens.successTintText : "#991B1B",
            }}
          >
            {banner.text}
          </Text>
        </View>
      ) : null}

      <StaggeredSection index={0}>
        <View
          style={[
            styles.segmentBar,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          {(
            [
              { id: "notices" as const, label: t("teacher.toolNotice") },
              { id: "notifications" as const, label: `${unreadNotifs.length > 0 ? `(${unreadNotifs.length}) ` : ""}Alerts` },
              { id: "events" as const, label: t("teacher.toolEvent") },
              { id: "guardians" as const, label: "Parents" },
            ]
          ).map((item) => {
            const active = activeTab === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setActiveTab(item.id)}
                style={[styles.segmentBtn, active && { backgroundColor: tokens.deepPurple }]}
              >
                <Text
                  style={[
                    styles.segmentLabel,
                    { color: active ? "#FFFFFF" : tokens.textSecondary },
                  ]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </StaggeredSection>

      <Animated.View style={[{ gap: 12 }, tabMotion]}>
        {activeTab === "notices" ? (
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.rowGap}>
              <Megaphone size={17} color={tokens.primary} />
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                {t("teacher.noticesTitle")} &amp; {t("teacher.toolCirculars")}
              </Text>
            </View>

            {commsNotices.length === 0 && notices.length === 0 ? (
              <Text style={[styles.caption, { color: tokens.textMuted }]}>
                No school notices or circulars published right now.
              </Text>
            ) : (
              <>
                {commsNotices.map((n) => (
                  <View
                    key={n.id}
                    style={[styles.itemCard, { backgroundColor: tokens.tileBg, borderColor: tokens.tileBorder }]}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={[styles.itemTitle, { color: tokens.textPrimary, flex: 1 }]}>
                        {n.title}
                      </Text>
                      <StatusBadge label={n.category || "NOTICE"} tone="brand" />
                    </View>
                    <Text style={[styles.caption, { color: tokens.textSecondary }]}>{n.body}</Text>
                    <View style={styles.rowBetween}>
                      <Text style={[styles.micro, { color: tokens.textMuted }]}>
                        {n.publishedAt?.slice(0, 10) || ""}
                      </Text>
                      {n.isAcknowledgedByMe ? (
                        <StatusBadge label={t("campus.acknowledged")} tone="success" />
                      ) : n.requiresAcknowledgement ? (
                        <AnimatedScaleTile
                          onPress={() => void handleAcknowledgeNotice(n.id)}
                          disabled={ackingId === n.id}
                          style={[styles.ackBtn, { backgroundColor: tokens.deepPurple }]}
                        >
                          <CheckCircle2 size={13} color="#FFFFFF" />
                          <Text style={{ fontSize: 11, fontWeight: "700", color: "#FFFFFF" }}>
                            {t("campus.acknowledge")}
                          </Text>
                        </AnimatedScaleTile>
                      ) : null}
                    </View>
                  </View>
                ))}

                {commsNotices.length === 0 &&
                  notices.map((n) => (
                    <View
                      key={n.id}
                      style={[
                        styles.itemCard,
                        { backgroundColor: tokens.tileBg, borderColor: tokens.tileBorder },
                      ]}
                    >
                      <View style={styles.rowBetween}>
                        <Text style={[styles.itemTitle, { color: tokens.textPrimary, flex: 1 }]}>
                          {n.title}
                        </Text>
                        <StatusBadge label={n.type} tone="brand" />
                      </View>
                      <Text style={[styles.caption, { color: tokens.textSecondary }]}>{n.body}</Text>
                    </View>
                  ))}
              </>
            )}
          </View>
        ) : null}

        {activeTab === "notifications" ? (
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={styles.rowGap}>
                <Bell size={17} color={tokens.primary} />
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  {t("notifications.title")}
                </Text>
              </View>
              {unreadNotifs.length > 0 ? (
                <StatusBadge label={`${unreadNotifs.length} Unread`} tone="brand" />
              ) : null}
            </View>

            {unreadNotifs.length > 0 ? (
              <PrimaryButton
                label={t("teacher.markAllRead")}
                onPress={() => void handleMarkAllRead()}
                loading={markingAll}
                variant="secondary"
              />
            ) : null}

            {notifications.length === 0 ? (
              <Text style={[styles.caption, { color: tokens.textMuted }]}>
                {t("notifications.emptyTitle")}
              </Text>
            ) : (
              notifications.map((notif) => {
                const isUnread = !notif.read && !notif.isRead;
                return (
                  <View
                    key={notif.id}
                    style={[styles.rowBorder, { borderTopColor: tokens.surfaceBorder }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: tokens.textPrimary }]}>
                        {notif.title}
                      </Text>
                      <Text style={[styles.caption, { color: tokens.textSecondary }]}>
                        {notif.message}
                      </Text>
                    </View>
                    {isUnread ? (
                      <StatusBadge label={t("notifications.unreadLabel")} tone="brand" />
                    ) : (
                      <CheckCheck size={15} color={tokens.textMuted} />
                    )}
                  </View>
                );
              })
            )}
          </View>
        ) : null}

        {activeTab === "events" ? (
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.rowGap}>
              <Calendar size={17} color={tokens.pink} />
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                {t("teacher.eventsTitle")}
              </Text>
            </View>
            {events.length === 0 ? (
              <Text style={[styles.caption, { color: tokens.textMuted }]}>
                {t("dashboard.noUpcomingEvents")}
              </Text>
            ) : (
              events.map((ev) => (
                <View
                  key={ev.id}
                  style={[
                    styles.itemCard,
                    { backgroundColor: tokens.tileBg, borderColor: tokens.tileBorder },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <Text style={[styles.itemTitle, { color: tokens.textPrimary, flex: 1 }]}>
                      {ev.title}
                    </Text>
                    <StatusBadge label={ev.eventType} tone="info" />
                  </View>
                  <View style={styles.rowGap}>
                    <Calendar size={13} color={tokens.textMuted} />
                    <Text style={[styles.caption, { color: tokens.textMuted }]}>
                      {ev.startDate.slice(0, 10)}
                      {ev.startTime ? ` · ${ev.startTime}` : ""}
                    </Text>
                    {ev.venue ? (
                      <>
                        <MapPin size={13} color={tokens.textMuted} />
                        <Text style={[styles.caption, { color: tokens.textMuted }]}>{ev.venue}</Text>
                      </>
                    ) : null}
                  </View>
                </View>
              ))
            )}
          </View>
        ) : null}

        {activeTab === "guardians" ? (
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.rowGap}>
              <Users size={17} color={tokens.electricBlue} />
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Parent &amp; Guardian Contacts
              </Text>
            </View>
            {guardians.length === 0 ? (
              <Text style={[styles.caption, { color: tokens.textMuted }]}>
                No guardian contact records linked to your classes yet.
              </Text>
            ) : (
              guardians.map((g) => (
                <View
                  key={g.id}
                  style={[styles.rowBorder, { borderTopColor: tokens.surfaceBorder }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemTitle, { color: tokens.textPrimary }]}>
                      {g.guardianName}
                    </Text>
                    <Text style={[styles.caption, { color: tokens.textMuted }]}>
                      {g.relationType} · {g.phone}
                    </Text>
                  </View>
                  {g.canCommunicate && g.phone ? (
                    <AnimatedScaleTile
                      onPress={() => void Linking.openURL(`tel:${g.phone}`).catch(() => undefined)}
                      style={[styles.callPill, { backgroundColor: tokens.successTintBg }]}
                    >
                      <Phone size={13} color={tokens.successTintText} />
                      <Text style={{ fontSize: 11, fontWeight: "800", color: tokens.successTintText }}>
                        Call
                      </Text>
                    </AnimatedScaleTile>
                  ) : null}
                </View>
              ))
            )}
          </View>
        ) : null}
      </Animated.View>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  segmentBar: {
    flexDirection: "row",
    borderRadius: 18,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentLabel: { fontSize: 11.5, fontWeight: "700" },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 4,
  },
  rowGap: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  cardTitle: { fontSize: 15, fontWeight: "800" },
  itemTitle: { fontSize: 13.5, fontWeight: "700" },
  caption: { fontSize: 12, lineHeight: 17 },
  micro: { fontSize: 11, fontWeight: "600" },
  itemCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  rowBorder: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  ackBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  callPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  bannerBox: {
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
});
