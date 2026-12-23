import React, { useEffect, useMemo, useState } from "react";
import { Linking, Platform, Pressable, Share, Text, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useIsFocused, useRouter, type Href } from "expo-router";
import { useTranslation } from "react-i18next";
import EventSource from "react-native-sse";
import {
  isModuleEnabled,
  type MobileTransportResponse,
  type MobileTransportUpdateItem,
} from "@scholonix/mobile-shared";
import { TransportView, type LiveStreamPosition } from "@scholonix/mobile-ui";
import { readCacheJsonSync, writeCacheJson } from "../../src/lib/storage";
import { useCampusPortalQuery } from "../../src/lib/use-campus-portal";
import { useAppTheme } from "../../src/providers/app-providers";
import { campusOfflineQueue, useCampusSessionStore } from "../../src/stores/session-store";

type NotifPermState = "granted" | "denied" | "undetermined" | "unavailable";

export default function CampusTransportScreen() {
  const isFocused = useIsFocused();
  const router = useRouter();
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const queryClient = useQueryClient();

  const user = useCampusSessionStore((s) => s.user);
  const school = useCampusSessionStore((s) => s.school);
  const locale = useCampusSessionStore((s) => s.locale);
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const setSelectedChildId = useCampusSessionStore((s) => s.setSelectedChildId);
  const entitlements = useCampusSessionStore((s) => s.entitlements);
  const token = useCampusSessionStore((s) => s.token);
  const isOnline = useCampusSessionStore((s) => s.isOnline);
  const getClient = useCampusSessionStore((s) => s.getClient);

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

  const activeStudentId = selectedChild?.id ?? selectedChildId ?? undefined;
  const transportCacheKey = useMemo(
    () => `scholonix_campus_transport_${user?.id || "anon"}_${activeStudentId || "default"}`,
    [activeStudentId, user?.id],
  );
  const cachedTransport = useMemo(
    () => (user?.id ? readCacheJsonSync<MobileTransportResponse>(transportCacheKey) : null),
    [transportCacheKey, user?.id],
  );

  const transportQuery = useQuery({
    queryKey: ["campus-transport", user?.id ?? "anon", activeStudentId ?? "default"],
    enabled: Boolean(user?.id) && (activeRole !== "PARENT" || Boolean(activeStudentId) || Boolean(portalQuery.data)),
    initialData: cachedTransport ?? undefined,
    initialDataUpdatedAt: cachedTransport ? 0 : undefined,
    queryFn: async () => {
      const data = await getClient().getCampusTransport(activeStudentId);
      await writeCacheJson(transportCacheKey, data);
      return data;
    },
  });

  const transport = transportQuery.data?.transport ?? null;
  const activeTripId = transport?.activeTrip?.id ?? null;

  const [livePosition, setLivePosition] = useState<LiveStreamPosition | null>(null);
  const [liveEvents, setLiveEvents] = useState<MobileTransportUpdateItem[]>([]);
  const [streamStatus, setStreamStatus] = useState<"live" | "reconnecting" | "offline">(
    isOnline ? "offline" : "offline",
  );
  const [notifPerm, setNotifPerm] = useState<NotifPermState>(
    Platform.OS === "web" ? "granted" : "undetermined",
  );

  useEffect(() => {
    if (Platform.OS === "web") {
      setNotifPerm("granted");
      return;
    }
    let mounted = true;
    import("expo-notifications")
      .then((Notifications) => Notifications.getPermissionsAsync())
      .then((resPerm) => {
        if (!mounted) return;
        setNotifPerm(
          resPerm.status === "granted"
            ? "granted"
            : resPerm.status === "denied"
              ? "denied"
              : "undetermined",
        );
      })
      .catch(() => {
        if (mounted) setNotifPerm("unavailable");
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!transport?.activeTrip) {
      setLivePosition(null);
      return;
    }
    setLivePosition({
      lat: transport.activeTrip.currentLat,
      lng: transport.activeTrip.currentLng,
      speedKmh: transport.activeTrip.speedKmh,
      heading: transport.activeTrip.heading ?? null,
      accuracyM: transport.activeTrip.accuracyM ?? null,
      liveStage: transport.activeTrip.liveStage ?? null,
      etaMinutes: transport.activeTrip.eta?.etaMinutes ?? null,
      distanceRemainingMeters: transport.activeTrip.eta?.distanceRemainingMeters ?? null,
      nextStopName: transport.activeTrip.eta?.nextStopName ?? null,
      deviatedFromRoute: transport.activeTrip.deviatedFromRoute ?? false,
      status: transport.activeTrip.status,
      updatedAt: transport.activeTrip.updatedAt,
    });
  }, [transport?.activeTrip]);

  // Passive SSE listener ONLY when live GPS module is entitled — never accesses device GPS on Campus App.
  useEffect(() => {
    const gpsAllowed =
      Boolean(transport?.liveGpsEnabled) || isModuleEnabled(entitlements, "transportLiveGps");
    if (!isFocused || !activeTripId || !token || !gpsAllowed) {
      setStreamStatus("offline");
      return;
    }

    setStreamStatus("reconnecting");
    const client = getClient();
    const es = new EventSource(client.buildLiveStreamUrl(activeTripId), {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    es.addEventListener("open", () => {
      setStreamStatus("live");
    });

    es.addEventListener("error", () => {
      setStreamStatus(isOnline ? "reconnecting" : "offline");
    });

    es.addEventListener("message", (event) => {
      if (!event.data) return;
      setStreamStatus("live");
      try {
        const parsed = JSON.parse(event.data) as {
          type?: string;
          timestamp?: string;
          position?: {
            lat?: number | null;
            lng?: number | null;
            speedKmh?: number | null;
            heading?: number | null;
            accuracyM?: number | null;
            liveStage?: string | null;
            etaMinutes?: number | null;
            distanceRemainingMeters?: number | null;
            nextStopName?: string | null;
            deviatedFromRoute?: boolean;
            status?: string;
            recordedAt?: string;
          };
          payload?: Record<string, unknown>;
        };

        if (parsed.type === "SNAPSHOT" && parsed.position) {
          setLivePosition({
            lat: typeof parsed.position.lat === "number" ? parsed.position.lat : null,
            lng: typeof parsed.position.lng === "number" ? parsed.position.lng : null,
            speedKmh: typeof parsed.position.speedKmh === "number" ? parsed.position.speedKmh : null,
            heading: typeof parsed.position.heading === "number" ? parsed.position.heading : null,
            accuracyM: typeof parsed.position.accuracyM === "number" ? parsed.position.accuracyM : null,
            liveStage: typeof parsed.position.liveStage === "string" ? parsed.position.liveStage : null,
            etaMinutes: typeof parsed.position.etaMinutes === "number" ? parsed.position.etaMinutes : null,
            distanceRemainingMeters:
              typeof parsed.position.distanceRemainingMeters === "number"
                ? parsed.position.distanceRemainingMeters
                : null,
            nextStopName: typeof parsed.position.nextStopName === "string" ? parsed.position.nextStopName : null,
            deviatedFromRoute: Boolean(parsed.position.deviatedFromRoute),
            status: parsed.position.status || "IN_PROGRESS",
            updatedAt: parsed.position.recordedAt || new Date().toISOString(),
          });
        } else if (parsed.type === "LOCATION") {
          const pos = parsed.position ?? parsed.payload ?? {};
          setLivePosition({
            lat: typeof pos.lat === "number" ? pos.lat : null,
            lng: typeof pos.lng === "number" ? pos.lng : null,
            speedKmh: typeof pos.speedKmh === "number" ? pos.speedKmh : null,
            heading: typeof pos.heading === "number" ? pos.heading : null,
            accuracyM: typeof pos.accuracyM === "number" ? pos.accuracyM : null,
            liveStage: typeof pos.liveStage === "string" ? pos.liveStage : null,
            etaMinutes: typeof pos.etaMinutes === "number" ? pos.etaMinutes : null,
            distanceRemainingMeters:
              typeof pos.distanceRemainingMeters === "number" ? pos.distanceRemainingMeters : null,
            nextStopName: typeof pos.nextStopName === "string" ? pos.nextStopName : null,
            deviatedFromRoute: Boolean(pos.deviatedFromRoute),
            status: typeof pos.status === "string" ? pos.status : "IN_PROGRESS",
            updatedAt:
              (typeof parsed.position?.recordedAt === "string"
                ? parsed.position.recordedAt
                : parsed.timestamp) ?? new Date().toISOString(),
          });
        } else if (parsed.type === "GEOFENCE" && parsed.payload?.event) {
          const ge = parsed.payload.event as {
            id?: string;
            eventType?: string;
            stopName?: string | null;
            message?: string;
            recordedAt?: string;
          };
          const msgText = ge.message;
          if (msgText) {
            setLiveEvents((prev) => [
              {
                id: `sse-geo-${ge.id ?? Date.now()}`,
                category:
                  ge.eventType === "ROUTE_DEVIATION" || ge.eventType === "SPEED_VIOLATION"
                    ? "ALERT"
                    : "LIVE",
                badge:
                  ge.eventType === "ROUTE_DEVIATION" || ge.eventType === "SPEED_VIOLATION"
                    ? "Alert"
                    : "Live",
                title: ge.stopName ? `${ge.stopName}` : (ge.eventType || "Bus Update").replace(/_/g, " "),
                message: msgText,
                timestamp: ge.recordedAt || parsed.timestamp || new Date().toISOString(),
                unread: true,
                stopName: ge.stopName ?? null,
              },
              ...prev.slice(0, 20),
            ]);
          }
        } else if (parsed.type === "TRIP_STATUS" && parsed.payload) {
          const nextStatus = typeof parsed.payload.status === "string" ? parsed.payload.status : undefined;
          const nextStage = typeof parsed.payload.liveStage === "string" ? parsed.payload.liveStage : undefined;
          setLivePosition((prev) =>
            prev
              ? {
                  ...prev,
                  status: nextStatus ?? prev.status,
                  liveStage: nextStage ?? prev.liveStage,
                }
              : prev,
          );
        } else if (parsed.type === "CHECKPOINT" && parsed.payload?.checkpoint) {
          const cp = parsed.payload.checkpoint as {
            id?: string;
            stopName?: string;
            action?: string;
            recordedAt?: string;
          };
          if (cp.stopName) {
            setLiveEvents((prev) => [
              {
                id: `sse-cp-${cp.id ?? Date.now()}`,
                category: "LIVE",
                badge: "In Progress",
                title: `${cp.stopName} · ${cp.action ?? "CHECKPOINT"}`,
                message: `Bus checkpoint recorded at ${cp.stopName}.`,
                timestamp: cp.recordedAt || parsed.timestamp || new Date().toISOString(),
                unread: true,
                stopName: cp.stopName,
              },
              ...prev.slice(0, 20),
            ]);
          }
        } else if (parsed.type === "SOS") {
          setLivePosition((prev) => (prev ? { ...prev, status: "SOS_ALERT" } : prev));
          const reason =
            typeof parsed.payload?.reason === "string"
              ? parsed.payload.reason
              : "Emergency SOS alert triggered for bus route.";
          setLiveEvents((prev) => [
            {
              id: `sse-sos-${Date.now()}`,
              category: "ALERT",
              badge: "Alert",
              title: "Route SOS Alert",
              message: reason,
              timestamp: parsed.timestamp ?? new Date().toISOString(),
              unread: true,
            },
            ...prev.slice(0, 20),
          ]);
        } else if (parsed.type === "ENDED") {
          setLivePosition((prev) => (prev ? { ...prev, status: "COMPLETED" } : prev));
          setLiveEvents((prev) => [
            {
              id: `sse-end-${Date.now()}`,
              category: "LIVE",
              badge: "Live",
              title: "Trip Completed",
              message: "Your assigned school bus has completed its scheduled trip.",
              timestamp: parsed.timestamp ?? new Date().toISOString(),
              unread: true,
            },
            ...prev.slice(0, 20),
          ]);
        }
      } catch {
        // Ignore malformed SSE heartbeats
      }
    });

    const pollTimer = setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: ["campus-transport"] });
    }, 20_000);

    return () => {
      clearInterval(pollTimer);
      es.close();
    };
  }, [activeTripId, entitlements, getClient, isFocused, isOnline, queryClient, token, transport?.liveGpsEnabled]);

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

  const handleRequestNotificationPermission = async () => {
    if (Platform.OS === "web") return true;
    try {
      const Notifications = await import("expo-notifications");
      const current = await Notifications.getPermissionsAsync();
      if (current.status === "granted") {
        setNotifPerm("granted");
        return true;
      }
      if (!current.canAskAgain) {
        await Linking.openSettings().catch(() => undefined);
        return false;
      }
      const next = await Notifications.requestPermissionsAsync();
      const granted = next.status === "granted";
      setNotifPerm(granted ? "granted" : "denied");
      if (granted && token) {
        const pushTokenData = await Notifications.getExpoPushTokenAsync().catch(() => null);
        if (pushTokenData?.data) {
          await getClient().registerTransportPushToken(pushTokenData.data).catch(() => undefined);
        }
      }
      return granted;
    } catch {
      return false;
    }
  };

  const handleCopyText = async (value: string) => {
    try {
      if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(value);
        return true;
      }
      await Share.share({ message: value });
      return true;
    } catch {
      return false;
    }
  };

  const handleSubmitIssue = async ({
    subject,
    description,
  }: {
    subject: string;
    description: string;
  }) => {
    const ticketPayload = {
      action: "CREATE_TICKET" as const,
      category: "TRANSPORT",
      subject: selectedChild ? `[${selectedChild.studentName}] ${subject}` : subject,
      description: `${description}${transport?.routeName ? `\nRoute: ${transport.routeName}` : ""}`,
      priority: "MEDIUM" as const,
    };

    try {
      await getClient().postSupportAction(ticketPayload);
      await queryClient.invalidateQueries({ queryKey: ["campus-support"] });
    } catch {
      if (!isOnline) {
        const portal =
          activeRole === "STUDENT" ? "student" : activeRole === "TEACHER" ? "teacher" : "parent";
        await campusOfflineQueue.enqueue("CREATE_HELPDESK_REQUEST", {
          portal,
          body: {
            action: "CREATE_HELPDESK_REQUEST",
            studentId: selectedChild?.id ?? null,
            category: "TRANSPORT",
            subject: ticketPayload.subject.slice(0, 120),
            message: ticketPayload.description.slice(0, 1000),
          },
        });
        await useCampusSessionStore.getState().refreshPendingCount();
        return;
      }
      throw new Error(t("transport.reportFailedToast"));
    }
  };

  const handleRefresh = () => {
    void portalQuery.refetch();
    void transportQuery.refetch();
  };

  const errorMessage =
    transportQuery.isError && transportQuery.error instanceof Error
      ? transportQuery.error.message
      : transportQuery.isError
        ? t("common.retry")
        : null;

  return (
    <View style={{ flex: 1 }}>
      <TransportView
        mode={mode}
        locale={locale}
        guardianName={guardianName}
        roleLabel={roleLabel}
        selectedChild={selectedChild}
        childrenList={childrenList}
        onSelectChild={isParent ? (id) => setSelectedChildId(id) : undefined}
        transport={transport}
        livePosition={livePosition}
        liveEvents={liveEvents}
        streamStatus={isOnline ? streamStatus : "offline"}
        isLoading={transportQuery.isLoading && !transportQuery.data}
        isRefreshing={portalQuery.isRefetching || transportQuery.isRefetching}
        errorMessage={errorMessage}
        isOffline={!isOnline}
        schoolPhone={null}
        notificationPermissionStatus={notifPerm}
        onRequestNotificationPermission={handleRequestNotificationPermission}
        isFocused={isFocused}
        onRefresh={handleRefresh}
        onCallPhone={(phone) => void Linking.openURL(`tel:${phone}`)}
        onCopyText={handleCopyText}
        onSubmitSupportIssue={handleSubmitIssue}
      />
      {isParent && activeTripId ? (
        <Pressable
          onPress={() =>
            router.push({
              pathname: "/(tabs)/messages",
              params: { tripId: activeTripId },
            } as unknown as Href)
          }
          style={{
            position: "absolute",
            right: 16,
            bottom: 92,
            borderRadius: 999,
            backgroundColor: "#6815F5",
            paddingHorizontal: 14,
            paddingVertical: 10,
            elevation: 6,
          }}
        >
          <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "800" }}>
            Chat / Call Bus Driver
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
