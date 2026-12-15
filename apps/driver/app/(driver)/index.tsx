import React, { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { AlertTriangle, Bus, Navigation, Radio } from "lucide-react-native";
import {
  isModuleEnabled,
  RADII,
  SPACING,
  TYPOGRAPHY,
  type LiveBusTripMode,
} from "@scholonix/mobile-shared";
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
import {
  getCurrentDriverCoordinates,
  startDriverBackgroundTracking,
  stopDriverBackgroundTracking,
} from "../../src/services/location-task";
import { useDriverStore } from "../../src/stores/driver-store";

export default function DriverTripScreen() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const queryClient = useQueryClient();

  const school = useDriverStore((s) => s.school);
  const user = useDriverStore((s) => s.user);
  const entitlements = useDriverStore((s) => s.entitlements);
  const gpsTrackingActive = useDriverStore((s) => s.gpsTrackingActive);
  const lastTelemetryText = useDriverStore((s) => s.lastTelemetryText);
  const getClient = useDriverStore((s) => s.getClient);
  const setActiveTripId = useDriverStore((s) => s.setActiveTripId);
  const sendLiveMutation = useDriverStore((s) => s.sendLiveMutation);

  const [selectedRouteId, setSelectedRouteId] = useState<string>("");
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>("");
  const [tripMode, setTripMode] = useState<LiveBusTripMode>("PICKUP");
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [sosModalOpen, setSosModalOpen] = useState(false);
  const [sosReason, setSosReason] = useState("");

  const transportQuery = useQuery({
    queryKey: ["driver-transport-workspace"],
    queryFn: () => getClient().getTransportWorkspace(),
  });

  const liveQuery = useQuery({
    queryKey: ["driver-live-snapshot"],
    enabled: isModuleEnabled(entitlements, "transportLiveGps"),
    queryFn: () => getClient().getLiveBusSnapshot(),
    refetchInterval: 15_000,
  });

  const routes = transportQuery.data?.routes ?? [];
  const vehicles = transportQuery.data?.vehicles ?? [];
  const activeTrip =
    liveQuery.data?.activeTrips.find((tr) => tr.driverUserId === user?.id) ??
    liveQuery.data?.activeTrips[0] ??
    null;

  useEffect(() => {
    if (!selectedRouteId && routes[0]) {
      setSelectedRouteId(routes[0].id);
      if (routes[0].vehicleId) setSelectedVehicleId(routes[0].vehicleId);
    }
    if (!selectedVehicleId && vehicles[0]) {
      setSelectedVehicleId(vehicles[0].id);
    }
  }, [routes, selectedRouteId, selectedVehicleId, vehicles]);

  useEffect(() => {
    void setActiveTripId(activeTrip?.id ?? null);
  }, [activeTrip?.id, setActiveTripId]);

  const activeRoute = routes.find((r) => r.id === selectedRouteId) ?? routes[0];
  const activeVehicle = vehicles.find((v) => v.id === selectedVehicleId) ?? vehicles[0];

  const handleStartTrip = async () => {
    if (!activeRoute || !activeVehicle) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const coords = await getCurrentDriverCoordinates();
      const res = await sendLiveMutation(
        {
          action: "START_TRIP",
          routeId: activeRoute.id,
          routeName: activeRoute.routeName,
          vehicleId: activeVehicle.id,
          vehicleCode: activeVehicle.vehicleCode,
          driverName: user?.name,
          tripMode,
          lat: coords.lat,
          lng: coords.lng,
        },
        false,
      );
      const startedTrip = res.response?.trip as { id?: string } | undefined;
      if (startedTrip?.id) {
        await setActiveTripId(startedTrip.id);
      }
      await startDriverBackgroundTracking();
      await queryClient.invalidateQueries({ queryKey: ["driver-live-snapshot"] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setActionBusy(false);
    }
  };

  const handleEndTrip = async () => {
    if (!activeTrip) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await sendLiveMutation({ action: "END_TRIP", tripId: activeTrip.id }, true);
      await stopDriverBackgroundTracking();
      await setActiveTripId(null);
      await queryClient.invalidateQueries({ queryKey: ["driver-live-snapshot"] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmSos = async () => {
    if (!activeTrip || sosReason.trim().length < 3) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await sendLiveMutation(
        {
          action: "TRIGGER_SOS",
          tripId: activeTrip.id,
          reason: sosReason.trim(),
        },
        true,
      );
      setSosReason("");
      setSosModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["driver-live-snapshot"] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <ScreenScaffold>
      <TopHeaderBar
        title={school?.name || t("common.driverAppName")}
        subtitle={user?.name}
      />
      <OfflineBanner />

      {!isModuleEnabled(entitlements, "transportLiveGps") ? (
        <AppCard>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {t("campus.moduleLocked", { plan: entitlements?.planName ?? "ESSENTIAL" })}
          </Text>
        </AppCard>
      ) : null}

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

      <AppCard style={{ backgroundColor: colors.brandSoftBg, borderColor: colors.brandSoftBorder }}>
        <View style={styles.rowBetween}>
          <View style={styles.iconRow}>
            <Radio
              size={18}
              color={gpsTrackingActive || activeTrip ? colors.successText : colors.textMuted}
            />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {t("driver.gpsStatus")}
            </Text>
          </View>
          <StatusBadge
            label={activeTrip ? activeTrip.status : "IDLE"}
            tone={
              activeTrip?.status === "SOS_ALERT"
                ? "danger"
                : activeTrip
                  ? "success"
                  : "neutral"
            }
          />
        </View>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          {activeTrip
            ? t("driver.activeTripBanner", { route: activeTrip.routeName })
            : t("driver.gpsTrackingOff")}
        </Text>
        {lastTelemetryText ? (
          <Text style={[styles.caption, { color: colors.textMuted }]}>{lastTelemetryText}</Text>
        ) : null}
      </AppCard>

      {activeTrip ? (
        <AppCard>
          <View style={styles.iconRow}>
            <Navigation size={18} color={colors.successText} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {activeTrip.routeName} · {activeTrip.vehicleCode || activeTrip.vehicleId}
            </Text>
          </View>
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            {activeTrip.tripMode} · {activeTrip.checkpoints.length} checkpoints
          </Text>

          <PrimaryButton
            label={t("driver.endTrip")}
            onPress={() => void handleEndTrip()}
            loading={actionBusy}
            variant="secondary"
          />
          <PrimaryButton
            label={t("driver.sosCta")}
            onPress={() => setSosModalOpen(true)}
            variant="danger"
          />
        </AppCard>
      ) : (
        <AppCard>
          <View style={styles.iconRow}>
            <Bus size={17} color={colors.brandAccent} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {t("driver.selectVehicle")}
            </Text>
          </View>
          <View style={styles.chipRow}>
            {vehicles.map((v) => {
              const active = v.id === activeVehicle?.id;
              return (
                <Pressable
                  key={v.id}
                  onPress={() => setSelectedVehicleId(v.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.brandPrimary : colors.backgroundSecondary,
                      borderColor: active ? colors.brandPrimary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? colors.brandOnPrimary : colors.textPrimary },
                    ]}
                  >
                    {v.vehicleCode} ({v.registrationNumber})
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.label, { color: colors.textSecondary, marginTop: SPACING.xs }]}>
            {t("driver.selectRoute")}
          </Text>
          <View style={styles.chipRow}>
            {routes.map((r) => {
              const active = r.id === activeRoute?.id;
              return (
                <Pressable
                  key={r.id}
                  onPress={() => {
                    setSelectedRouteId(r.id);
                    if (r.vehicleId) setSelectedVehicleId(r.vehicleId);
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.brandPrimary : colors.backgroundSecondary,
                      borderColor: active ? colors.brandPrimary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? colors.brandOnPrimary : colors.textPrimary },
                    ]}
                  >
                    {r.routeCode} · {r.routeName}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.label, { color: colors.textSecondary, marginTop: SPACING.xs }]}>
            {t("driver.tripMode")}
          </Text>
          <View style={styles.chipRow}>
            {(["PICKUP", "DROP"] as const).map((mode) => {
              const active = tripMode === mode;
              return (
                <Pressable
                  key={mode}
                  onPress={() => setTripMode(mode)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.brandPrimary : colors.backgroundSecondary,
                      borderColor: active ? colors.brandPrimary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? colors.brandOnPrimary : colors.textPrimary },
                    ]}
                  >
                    {mode === "PICKUP" ? t("driver.pickup") : t("driver.drop")}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <PrimaryButton
            label={t("driver.startTrip")}
            onPress={() => void handleStartTrip()}
            loading={actionBusy}
            disabled={!activeRoute || !activeVehicle || !isModuleEnabled(entitlements, "transportLiveGps")}
          />
        </AppCard>
      )}

      {actionError ? <ErrorBanner message={actionError} /> : null}

      <Modal visible={sosModalOpen} transparent animationType="fade" onRequestClose={() => setSosModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <AppCard style={{ width: "100%", maxWidth: 420 }}>
            <View style={styles.iconRow}>
              <AlertTriangle size={20} color={colors.dangerText} />
              <Text style={[styles.sectionTitle, { color: colors.dangerText }]}>
                {t("driver.sosTitle")}
              </Text>
            </View>
            <TextInput
              value={sosReason}
              onChangeText={setSosReason}
              placeholder={t("driver.sosPlaceholder")}
              placeholderTextColor={colors.textMuted}
              multiline
              style={[
                styles.sosInput,
                {
                  backgroundColor: colors.backgroundSecondary,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                },
              ]}
            />
            <PrimaryButton
              label={t("driver.sosConfirm")}
              onPress={() => void handleConfirmSos()}
              loading={actionBusy}
              disabled={sosReason.trim().length < 3}
              variant="danger"
            />
            <PrimaryButton
              label={t("common.cancel")}
              onPress={() => setSosModalOpen(false)}
              variant="secondary"
            />
          </AppCard>
        </View>
      </Modal>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  iconRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  sectionTitle: { fontSize: TYPOGRAPHY.headingSize, fontWeight: "800" },
  label: { fontSize: TYPOGRAPHY.captionSize, fontWeight: "700" },
  body: { fontSize: TYPOGRAPHY.bodySize },
  caption: { fontSize: TYPOGRAPHY.captionSize },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  chip: {
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
  },
  chipText: { fontSize: TYPOGRAPHY.captionSize, fontWeight: "700" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: SPACING.lg,
  },
  sosInput: {
    minHeight: 84,
    borderWidth: 1,
    borderRadius: RADII.input,
    padding: SPACING.md,
    fontSize: TYPOGRAPHY.bodySize,
    textAlignVertical: "top",
  },
});
