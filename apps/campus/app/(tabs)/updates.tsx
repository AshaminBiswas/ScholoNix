import React, { useMemo, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useIsFocused, useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { FileText } from "lucide-react-native";
import { getTeacherAppThemeTokens, type ParentPortalPayload } from "@scholonix/mobile-shared";
import { MobileCommsView, NoticesView, ParentMenuDrawer, type ParentDrawerActionKey } from "@scholonix/mobile-ui";
import { invalidateCampusPortalQueries, useCampusPortalQuery } from "../../src/lib/use-campus-portal";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

export default function CampusUpdatesScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const { t } = useTranslation();
  const { mode, toggleTheme } = useAppTheme();
  const queryClient = useQueryClient();

  const user = useCampusSessionStore((s) => s.user);
  const school = useCampusSessionStore((s) => s.school);
  const baseUrl = useCampusSessionStore((s) => s.baseUrl);
  const token = useCampusSessionStore((s) => s.token);
  const locale = useCampusSessionStore((s) => s.locale);
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const setSelectedChildId = useCampusSessionStore((s) => s.setSelectedChildId);
  const setLocale = useCampusSessionStore((s) => s.setLocale);
  const switchPortalRole = useCampusSessionStore((s) => s.switchPortalRole);
  const signOut = useCampusSessionStore((s) => s.signOut);
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());
  const getClient = useCampusSessionStore((s) => s.getClient);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [section, setSection] = useState<"chats" | "notices">("chats");
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);

  const portalQuery = useCampusPortalQuery();

  const commHubQuery = useQuery({
    queryKey: ["campus-comm-hub-circulars", selectedChildId ?? "all"],
    queryFn: () =>
      getClient().getCommunicationHub({
        studentId: selectedChildId ?? undefined,
      }),
    staleTime: 30_000,
  });

  const officialCirculars = commHubQuery.data?.circulars ?? [];

  const noticesQuery = useQuery({
    queryKey: ["campus-notices-workspace", selectedChildId ?? "all"],
    queryFn: () =>
      getClient().getCommunicationsWorkspace({
        includeArchived: true,
        studentId: selectedChildId ?? undefined,
      }),
  });

  const markNoticeReadMutation = useMutation({
    mutationFn: ({ noticeId, isFallback }: { noticeId: string; isFallback?: boolean }) =>
      isFallback
        ? getClient().postPortalAction(
            activeRole === "TEACHER"
              ? "teacher"
              : activeRole === "STUDENT"
                ? "student"
                : "parent",
            {
              action: "MARK_NOTIFICATION_READ",
              notificationId: noticeId,
            },
          )
        : getClient().postNoticeAction({ action: "MARK_NOTICE_READ", noticeId }),
    onSuccess: async () => {
      await Promise.all([
        invalidateCampusPortalQueries(queryClient),
        queryClient.invalidateQueries({ queryKey: ["campus-notices-workspace"] }),
      ]);
    },
  });

  const acknowledgeMutation = useMutation({
    mutationFn: async (noticeId: string) => {
      const res = await getClient().postNoticeAction({
        action: "ACKNOWLEDGE_NOTICE",
        noticeId,
      });
      await getClient().acknowledgeNotice(noticeId).catch(() => {});
      return res;
    },
    onSuccess: async () => {
      await Promise.all([
        invalidateCampusPortalQueries(queryClient),
        queryClient.invalidateQueries({ queryKey: ["campus-notices-workspace"] }),
      ]);
    },
  });

  const toggleImportantMutation = useMutation({
    mutationFn: ({ noticeId, important }: { noticeId: string; important: boolean }) =>
      getClient().postNoticeAction({
        action: "TOGGLE_NOTICE_IMPORTANT",
        noticeId,
        important,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["campus-notices-workspace"] });
    },
  });

  const toggleArchiveMutation = useMutation({
    mutationFn: ({ noticeId, archived }: { noticeId: string; archived: boolean }) =>
      getClient().postNoticeAction({
        action: "TOGGLE_NOTICE_ARCHIVE",
        noticeId,
        archived,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["campus-notices-workspace"] });
    },
  });

  const payload = portalQuery.data?.payload;
  const parentPayload =
    portalQuery.data?.role === "PARENT" ? (payload as ParentPortalPayload) : null;

  const notifications = payload?.notifications ?? [];
  const unreadBellCount = notifications.filter((n) => !(n.read || n.isRead)).length;

  const roleTag =
    activeRole === "TEACHER"
      ? t("dashboard.teacherRole")
      : activeRole === "STUDENT"
        ? t("dashboard.studentRole")
        : t("dashboard.parentRole");

  const handleDrawerAction = (key: ParentDrawerActionKey) => {
    if (key === "dashboard") router.push("/(tabs)");
    else if (key === "attendance") router.push("/(tabs)/attendance");
    else if (key === "results") router.push("/(tabs)/results");
    else if (key === "fees") router.push("/(tabs)/fees");
    else if (key === "homework") router.push("/(tabs)/homework");
    else if (key === "study") router.push("/(tabs)/resources");
    else if (key === "transport") router.push("/(tabs)/transport");
    else if (key === "events") router.push("/(tabs)/events");
    else if (key === "notices") setDrawerOpen(false);
    else router.push("/(tabs)/more");
  };

  const sectionSwitcher = (
    <View
      style={{
        flexDirection: "row",
        borderRadius: 999,
        backgroundColor: "rgba(255,255,255,0.16)",
        padding: 3,
      }}
    >
      {(["chats", "notices"] as const).map((tab) => {
        const active = section === tab;
        return (
          <Pressable
            key={tab}
            onPress={() => setSection(tab)}
            style={{
              flex: 1,
              borderRadius: 999,
              paddingVertical: 6,
              alignItems: "center",
              backgroundColor: active ? "#FFFFFF" : "transparent",
            }}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: "800",
                color: active ? "#1535D9" : "#FFFFFF",
              }}
            >
              {tab === "chats" ? "Chats" : "Notices & Circulars"}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  if (section === "chats") {
    return (
      <View style={{ flex: 1, backgroundColor: tokens.canvasBg }}>
        <MobileCommsView
          mode={mode}
          baseUrl={baseUrl}
          authToken={token ?? ""}
          currentUserId={user?.id ?? ""}
          currentUserName={user?.name ?? "You"}
          currentUserRole={activeRole === "STUDENT" ? "STUDENT" : "PARENT"}
          topSwitcher={sectionSwitcher}
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: tokens.canvasBg }}>
      <View
        style={{
          backgroundColor: "#1535D9",
          paddingTop: 42,
          paddingBottom: 10,
          paddingHorizontal: 14,
        }}
      >
        {sectionSwitcher}
      </View>
      <NoticesView
        mode={mode}
        locale={locale}
        guardianName={parentPayload?.guardian?.fullName || user?.name || roleTag}
        roleLabel={roleTag}
        unreadBellCount={unreadBellCount}
        selectedChild={
          parentPayload?.selectedChild
            ? {
                id: parentPayload.selectedChild.id,
                studentName: parentPayload.selectedChild.studentName,
                currentGrade: parentPayload.selectedChild.currentGrade,
                currentSection: parentPayload.selectedChild.currentSection,
                photoUrl: parentPayload.selectedChild.photoUrl ?? null,
              }
            : null
        }
        childrenList={(parentPayload?.children ?? []).map((w) => ({
          id: w.studentId,
          studentName: w.studentName,
          currentGrade: w.grade,
          currentSection: w.section,
          photoUrl:
            parentPayload?.selectedChild?.id === w.studentId
              ? parentPayload.selectedChild.photoUrl ?? null
              : null,
        }))}
        notices={noticesQuery.data?.notices ?? []}
        fallbackNotifications={notifications}
        loading={
          (noticesQuery.isLoading && !noticesQuery.data) ||
          (portalQuery.isLoading && !payload)
        }
        refreshing={noticesQuery.isRefetching || portalQuery.isRefetching}
        onRefresh={() => {
          void noticesQuery.refetch();
          void portalQuery.refetch();
          void commHubQuery.refetch();
        }}
        onBack={() => router.push("/(tabs)")}
        onOpenMenu={() => setDrawerOpen(true)}
        onOpenNotifications={() => router.push("/notifications")}
        onSelectChild={(id) => setSelectedChildId(id)}
        onMarkRead={(noticeId, isFallback) =>
          markNoticeReadMutation.mutateAsync({ noticeId, isFallback }).then(() => undefined)
        }
        onAcknowledge={(noticeId) =>
          acknowledgeMutation.mutateAsync(noticeId).then(() => undefined)
        }
        onToggleImportant={(noticeId, important) =>
          toggleImportantMutation.mutateAsync({ noticeId, important }).then(() => undefined)
        }
        onToggleArchive={(noticeId, archived) =>
          toggleArchiveMutation.mutateAsync({ noticeId, archived }).then(() => undefined)
        }
        isFocused={isFocused}
      />

      {officialCirculars.length > 0 ? (
        <View
          style={[
            circStyles.strip,
            { backgroundColor: tokens.surfaceCard, borderTopColor: tokens.surfaceBorder },
          ]}
        >
          <Text style={[circStyles.heading, { color: tokens.textPrimary }]}>
            {t("commHub.officialCircularsHeading", "Official Circulars")} ({officialCirculars.length})
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {officialCirculars.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => {
                  const target = c.downloadUrl || c.fileUrl;
                  if (target) {
                    void Linking.openURL(getClient().resolveCommHubAssetUrl(target)).catch(
                      () => undefined,
                    );
                  }
                }}
                style={[
                  circStyles.card,
                  { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={[circStyles.iconWrap, { backgroundColor: tokens.pinkTintBg }]}>
                  <FileText size={16} color={tokens.pinkTintText} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={[circStyles.ref, { color: tokens.primary }]}>
                    {c.circularNumber}
                  </Text>
                  <Text numberOfLines={1} style={[circStyles.title, { color: tokens.textPrimary }]}>
                    {c.title}
                  </Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {user ? (
        <ParentMenuDrawer
          visible={drawerOpen}
          mode={mode}
          locale={locale}
          user={user}
          school={school}
          baseUrl={baseUrl}
          guardianName={parentPayload?.guardian?.fullName || user.name || roleTag}
          activeKey="notices"
          unreadNoticesCount={unreadBellCount}
          messagesCount={parentPayload?.communications?.length ?? 0}
          onClose={() => setDrawerOpen(false)}
          onOpenProfile={() => router.push("/(tabs)/more")}
          onSelectAction={handleDrawerAction}
          onSwitchRole={(r) => void switchPortalRole(r)}
          onToggleTheme={toggleTheme}
          onChangeLocale={(loc) => void setLocale(loc)}
          onSignOut={() => void signOut()}
        />
      ) : null}
    </View>
  );
}

const circStyles = StyleSheet.create({
  strip: {
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  heading: { fontSize: 12, fontWeight: "700" },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    width: 220,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  ref: { fontSize: 10, fontWeight: "700" },
  title: { fontSize: 12, fontWeight: "600" },
});
