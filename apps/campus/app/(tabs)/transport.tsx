import React, { useEffect, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import EventSource from "react-native-sse";
import { Bus, MapPin, Phone, Radio } from "lucide-react-native";
import { RADII, SPACING, TYPOGRAPHY, isModuleEnabled } from "@scholonix/mobile-shared";
import {
  AppCard,
  ErrorBanner,
  LoadingSkeleton,
  OfflineBanner,
  ScreenScaffold,
  StatusBadge,
  TopHeaderBar,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

interface LiveTelemetryState {
  lat: number | null;
  lng: number | null;
  speedKmh: number | null;
  status: string;
  updatedAt: string;
}

export default function CampusTransportScreen() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const entitlements = useCampusSessionStore((s) => s.entitlements);
  const token = useCampusSessionStore((s) => s.token);
  const getClient = useCampusSessionStore((s) => s.getClient);

  const transportQuery = useQuery({
    queryKey: ["campus-transport", selectedChildId],
    queryFn: () => getClient().getCampusTransport(selectedChildId ?? undefined),
  });

  const transport = transportQuery.data?.transport;
  const activeTripId = transport?.activeTrip?.id ?? null;

  const [livePosition, setLivePosition] = useState<LiveTelemetryState | null>(null);

  useEffect(() => {
    if (!transport?.activeTrip) {
      setLivePosition(null);
      return;
    }
    setLivePosition({
      lat: transport.activeTrip.currentLat,
      lng: transport.activeTrip.currentLng,
      speedKmh: transport.activeTrip.speedKmh,
      status: transport.activeTrip.status,
      updatedAt: transport.activeTrip.updatedAt,
    });
  }, [transport?.activeTrip]);

  // Passive SSE listener ONLY when live GPS module is entitled — never accesses device GPS on Campus App.
  useEffect(() => {
    if (!activeTripId || !token || !isModuleEnabled(entitlements, "transportLiveGps")) {
      return;
    }

    const client = getClient();
    const es = new EventSource(client.buildLiveStreamUrl(activeTripId), {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    es.addEventListener("message", (event) => {
      if (!event.data) return;
      try {
        const parsed = JSON.parse(event.data) as {
          type?: string;
          timestamp?: string;
          payload?: Record<string, unknown>;
        };
        if (parsed.type === "LOCATION" && parsed.payload) {
          setLivePosition({
            lat: typeof parsed.payload.lat === "number" ? parsed.payload.lat : null,
            lng: typeof parsed.payload.lng === "number" ? parsed.payload.lng : null,
            speedKmh:
              typeof parsed.payload.speedKmh === "number" ? parsed.payload.speedKmh : null,
            status:
              typeof parsed.payload.status === "string"
                ? parsed.payload.status
                : "IN_PROGRESS",
            updatedAt: parsed.timestamp ?? new Date().toISOString(),
          });
        } else if (parsed.type === "SOS") {
          setLivePosition((prev) => (prev ? { ...prev, status: "SOS_ALERT" } : prev));
        } else if (parsed.type === "ENDED") {
          setLivePosition((prev) => (prev ? { ...prev, status: "COMPLETED" } : prev));
        }
      } catch {
        // Ignore malformed SSE heartbeats
      }
    });

    return () => {
      es.close();
    };
  }, [activeTripId, entitlements, getClient, token]);

  return (
    <ScreenScaffold>
      <TopHeaderBar title={t("tabs.transport")} subtitle={transport?.routeName} />
      <OfflineBanner />

      {transportQuery.isLoading ? <LoadingSkeleton /> : null}
      {transportQuery.isError ? (
        <ErrorBanner
          message={
            transportQuery.error instanceof Error
              ? transportQuery.error.message
              : t("common.retry")
          }
          onRetry={() => void transportQuery.refetch()}
        />
      ) : null}

      {transport ? (
        <View style={styles.stack}>
          <AppCard style={{ backgroundColor: colors.brandSoftBg, borderColor: colors.brandSoftBorder }}>
            <View style={styles.rowBetween}>
              <View style={styles.iconRow}>
                <Bus size={18} color={colors.brandAccent} />
                <Text style={[styles.title, { color: colors.textPrimary }]}>
                  {transport.busNumber} · {transport.routeCode}
                </Text>
              </View>
              <StatusBadge
                label={livePosition ? t("campus.liveBusActive") : t("campus.liveBusIdle")}
                tone={
                  livePosition?.status === "SOS_ALERT"
                    ? "danger"
                    : livePosition
                      ? "success"
                      : "neutral"
                }
              />
            </View>

            <Text style={[styles.body, { color: colors.textSecondary }]}>
              {transport.routeName} ({transport.registrationNumber})
            </Text>
            <Text style={[styles.caption, { color: colors.textMuted }]}>
              {t("campus.yourStop")}: {transport.yourStop} · {t("campus.pickup")}{" "}
              {transport.pickupTime} · {t("campus.drop")} {transport.dropTime}
            </Text>

            {livePosition ? (
              <View
                style={[
                  styles.telemetryBox,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Radio size={15} color={colors.successText} />
                <Text style={[styles.telemetryText, { color: colors.textPrimary }]}>
                  {livePosition.lat?.toFixed(4) ?? "--"}, {livePosition.lng?.toFixed(4) ?? "--"} ·{" "}
                  {t("campus.speed")}: {livePosition.speedKmh ?? 0} km/h
                </Text>
              </View>
            ) : null}

            {transport.driverPhone ? (
              <Pressable
                onPress={() => void Linking.openURL(`tel:${transport.driverPhone}`)}
                style={[
                  styles.callPill,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Phone size={14} color={colors.brandAccent} />
                <Text style={[styles.callText, { color: colors.textPrimary }]}>
                  {transport.driverName} · {transport.driverPhone}
                </Text>
              </Pressable>
            ) : null}
          </AppCard>

          <AppCard>
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {t("campus.busRoute")} ({transport.stops.length})
            </Text>
            {transport.stops.length === 0 ? (
              <Text style={[styles.caption, { color: colors.textMuted }]}>
                {t("common.noData")}
              </Text>
            ) : (
              transport.stops.map((stop) => (
                <View
                  key={stop.id}
                  style={[
                    styles.stopRow,
                    { backgroundColor: colors.backgroundSecondary, borderColor: colors.border },
                  ]}
                >
                  <MapPin size={16} color={colors.brandAccent} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.stopName, { color: colors.textPrimary }]}>
                      {stop.sequenceOrder}. {stop.stopName}
                    </Text>
                    <Text style={[styles.caption, { color: colors.textMuted }]}>
                      {t("campus.pickup")} {stop.pickupTime} · {t("campus.drop")} {stop.dropTime}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </AppCard>
        </View>
      ) : null}
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING.md },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    flexWrap: "wrap",
  },
  iconRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  title: { fontSize: TYPOGRAPHY.headingSize, fontWeight: "800" },
  body: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "600" },
  caption: { fontSize: TYPOGRAPHY.captionSize },
  telemetryBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADII.input,
    padding: SPACING.md,
  },
  telemetryText: { fontSize: TYPOGRAPHY.captionSize, fontWeight: "700" },
  callPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    alignSelf: "flex-start",
  },
  callText: { fontSize: TYPOGRAPHY.captionSize, fontWeight: "700" },
  stopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADII.input,
    padding: SPACING.md,
  },
  stopName: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "700" },
});
