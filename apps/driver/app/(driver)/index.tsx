import React, { useEffect, useMemo, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Redirect, type Href } from "expo-router";
import { AlertTriangle, Bus, CheckCircle2, MessageSquare, Navigation, Pause, Radio } from "lucide-react-native";
import {
  isModuleEnabled,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
  TYPOGRAPHY,
  type LiveBusTripMode,
} from "@scholonix/mobile-shared";
import {
  AppPermissionsModal,
  MobileCommsView,
  SimpleProgressBar,
  type AppPermissionItem,
} from "@scholonix/mobile-ui";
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
  ensureDriverLocationPermissions,
  getCurrentDriverCoordinates,
  getDriverPermissionState,
  openDriverPermissionSettings,
  startDriverBackgroundTracking,
  stopDriverBackgroundTracking,
  type DriverPermissionSnapshot,
} from "../../src/services/location-task";
import { useDriverStore } from "../../src/stores/driver-store";

export default function DriverTripScreen() {
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  if (staffMode === "TEACHER") {
    return <Redirect href={"/(driver)/teacher-home" as Href} />;
  }

  return <DriverTripContent />;
}

function DriverTripContent() {
  const { t } = useTranslation();
  const { mode, colors } = useAppTheme();
  const queryClient = useQueryClient();

  const school = useDriverStore((s) => s.school);
  const baseUrl = useDriverStore((s) => s.baseUrl);
  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);
  const locale = useDriverStore((s) => s.locale);
  const entitlements = useDriverStore((s) => s.entitlements);
  const needsPermissionPrompt = useDriverStore((s) => s.needsPermissionPrompt);
  const dismissPermissionPrompt = useDriverStore((s) => s.dismissPermissionPrompt);
  const gpsTrackingActive = useDriverStore((s) => s.gpsTrackingActive);
  const lastTelemetryText = useDriverStore((s) => s.lastTelemetryText);
  const isOnline = useDriverStore((s) => s.isOnline);
  const pendingSyncCount = useDriverStore((s) => s.pendingSyncCount);
  const getClient = useDriverStore((s) => s.getClient);
  const setActiveTripId = useDriverStore((s) => s.setActiveTripId);
  const sendLiveMutation = useDriverStore((s) => s.sendLiveMutation);
  const flushOfflineQueue = useDriverStore((s) => s.flushOfflineQueue);

  const [selectedRouteId, setSelectedRouteId] = useState<string>("");
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>("");
  const [tripMode, setTripMode] = useState<LiveBusTripMode>("PICKUP");
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [sosModalOpen, setSosModalOpen] = useState(false);
  const [sosReason, setSosReason] = useState("");
  const [pauseModalOpen, setPauseModalOpen] = useState(false);
  const [driverCommsOpen, setDriverCommsOpen] = useState(false);
  const [pauseReason, setPauseReason] = useState("Traffic congestion / route hold");
  const [confirmStartOpen, setConfirmStartOpen] = useState(false);
  const [permState, setPermState] = useState<DriverPermissionSnapshot | null>(null);
  const [postLoginPermOpen, setPostLoginPermOpen] = useState(false);
  const [postLoginPermBusy, setPostLoginPermBusy] = useState(false);

  useEffect(() => {
    if (isOnline && pendingSyncCount > 0) {
      void flushOfflineQueue();
    }
  }, [isOnline, pendingSyncCount, flushOfflineQueue]);

  useEffect(() => {
    if (!token || !user || staffMode === "TEACHER") return;
    let mounted = true;
    getDriverPermissionState()
      .then((snap) => {
        if (!mounted) return;
        setPermState(snap);
        if (needsPermissionPrompt) {
          const allReady =
            Platform.OS === "web"
              ? snap.foreground
              : snap.foreground && snap.background && snap.notifications;
          if (allReady) {
            dismissPermissionPrompt();
            setPostLoginPermOpen(false);
          } else {
            setPostLoginPermOpen(true);
          }
        }
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [dismissPermissionPrompt, gpsTrackingActive, needsPermissionPrompt, staffMode, token, user]);

  const handleGrantPermissions = async () => {
    setPostLoginPermBusy(true);
    try {
      const res = await ensureDriverLocationPermissions();
      const updated = await getDriverPermissionState();
      setPermState(updated);
      const allReady =
        Platform.OS === "web"
          ? updated.foreground
          : updated.foreground && updated.background && updated.notifications;
      if (allReady) {
        dismissPermissionPrompt();
        setPostLoginPermOpen(false);
      } else if (!res.foreground && !updated.canAskAgain) {
        await openDriverPermissionSettings();
      }
    } finally {
      setPostLoginPermBusy(false);
    }
  };

  const driverPermissionItems: AppPermissionItem[] = [
    {
      id: "foregroundLocation",
      icon: "location",
      title: t("permissions.locationTitle"),
      description: t("permissions.locationDescDriver"),
      status: permState?.foreground ? "granted" : permState?.canAskAgain === false ? "denied" : "undetermined",
    },
    ...(Platform.OS !== "web"
      ? [
          {
            id: "backgroundLocation",
            icon: "backgroundLocation" as const,
            title: t("permissions.backgroundLocationTitle"),
            description: t("permissions.backgroundLocationDescDriver"),
            status: (permState?.background
              ? "granted"
              : permState?.canAskAgain === false
                ? "denied"
                : "undetermined") as AppPermissionItem["status"],
          },
          {
            id: "notifications",
            icon: "notifications" as const,
            title: t("permissions.notificationsTitle"),
            description: t("permissions.notificationsDescDriver"),
            status: (permState?.notifications ? "granted" : "undetermined") as AppPermissionItem["status"],
          },
        ]
      : []),
  ];

  const transportQuery = useQuery({
    queryKey: ["driver-transport-workspace", token],
    enabled: Boolean(token && user && staffMode === "DRIVER"),
    queryFn: () => getClient().getTransportWorkspace(),
  });

  const liveQuery = useQuery({
    queryKey: ["driver-live-snapshot", token],
    enabled: Boolean(token && user && staffMode === "DRIVER" && isModuleEnabled(entitlements, "transportLiveGps")),
    queryFn: () => getClient().getLiveBusSnapshot(),
    refetchInterval: 15_000,
  });

  const routes = useMemo(() => transportQuery.data?.routes ?? [], [transportQuery.data?.routes]);
  const vehicles = useMemo(() => transportQuery.data?.vehicles ?? [], [transportQuery.data?.vehicles]);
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
    void setActiveTripId(activeTrip?.id ?? null, activeTrip?.vehicleId ?? null);
  }, [activeTrip?.id, activeTrip?.vehicleId, setActiveTripId]);

  const activeRoute = routes.find((r) => r.id === selectedRouteId) ?? routes[0];
  const activeVehicle = vehicles.find((v) => v.id === selectedVehicleId) ?? vehicles[0];

  const handleOpenStartChecklist = async () => {
    const snap = await getDriverPermissionState();
    setPermState(snap);
    setConfirmStartOpen(true);
  };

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
          accuracyM: coords.accuracyM,
        },
        false,
      );
      const startedTrip = res.response?.trip as { id?: string } | undefined;
      if (startedTrip?.id) {
        await setActiveTripId(startedTrip.id, activeVehicle.id);
      }
      setConfirmStartOpen(false);
      await startDriverBackgroundTracking();
      await queryClient.invalidateQueries({ queryKey: ["driver-live-snapshot"] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setActionBusy(false);
    }
  };

  const handlePauseTrip = async () => {
    if (!activeTrip || pauseReason.trim().length < 3) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await sendLiveMutation(
        { action: "PAUSE_TRIP", tripId: activeTrip.id, reason: pauseReason.trim() },
        false,
      );
      setPauseModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["driver-live-snapshot"] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setActionBusy(false);
    }
  };

  const handleResumeTrip = async () => {
    if (!activeTrip) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await sendLiveMutation({ action: "RESUME_TRIP", tripId: activeTrip.id }, false);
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
      await setActiveTripId(null, null);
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

  if (staffMode === "TEACHER") {
    return null;
  }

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

      {permState && (!permState.foreground || !permState.background || !permState.notifications) ? (
        <AppCard style={{ backgroundColor: colors.warningBg, borderColor: colors.border }}>
          <View style={styles.rowBetween}>
            <View style={styles.iconRow}>
              <AlertTriangle size={18} color={colors.warningText} />
              <Text style={[styles.sectionTitle, { color: colors.warningText }]}>
                Location & Alert Permissions
              </Text>
            </View>
            <StatusBadge
              label={!permState.foreground ? "GPS Required" : !permState.background ? "Background Off" : "Alerts Off"}
              tone="warning"
            />
          </View>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {!permState.foreground
              ? "Foreground & background location permissions are required to broadcast live bus GPS during active school trips."
              : !permState.background
                ? "Allow 'Always' background location so live GPS continues while the screen is locked or minimized."
                : "Enable notification permission to keep the active trip foreground indicator visible."}
          </Text>
          <PrimaryButton
            label={
              permState.canAskAgain
                ? "Grant Required Permissions"
                : "Open App Settings"
            }
            onPress={() =>
              void (permState.canAskAgain ? handleGrantPermissions() : openDriverPermissionSettings())
            }
            variant="secondary"
          />
        </AppCard>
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
            {activeTrip.tripMode} · {activeTrip.status} · {activeTrip.checkpoints.length} checkpoints
          </Text>
          <SimpleProgressBar
            ratio={
              Math.max(
                0,
                Math.min(
                  1,
                  activeTrip.checkpoints.length /
                    Math.max(1, (activeRoute?.stops?.length ?? 0) || activeTrip.checkpoints.length || 1),
                ),
              )
            }
            height={8}
            fillColor={activeTrip.status === "SOS_ALERT" ? colors.dangerSolidBg : colors.successText}
            trackColor={mode === "dark" ? "rgba(148,163,184,0.22)" : "rgba(15,23,42,0.10)"}
          />
          {activeTrip.status === "PAUSED" && activeTrip.pauseReason ? (
            <Text style={[styles.caption, { color: colors.warningText }]}>
              Paused: {activeTrip.pauseReason}
            </Text>
          ) : null}

          {activeTrip.status === "PAUSED" ? (
            <PrimaryButton
              label="Resume Trip"
              onPress={() => void handleResumeTrip()}
              loading={actionBusy}
            />
          ) : (
            <PrimaryButton
              label="Pause Trip"
              onPress={() => setPauseModalOpen(true)}
              loading={actionBusy}
              variant="secondary"
            />
          )}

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

          {activeRoute ? (
            <View style={{ paddingVertical: 6, gap: 4 }}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Today&apos;s Trip Schedule ({activeRoute.stops.length} stops)
              </Text>
              {activeRoute.stops.slice(0, 4).map((s) => (
                <Text key={s.id} style={[styles.caption, { color: colors.textMuted }]}>
                  {s.stopOrder}. {s.stopName} · Pickup {s.pickupTime} / Drop {s.dropTime}
                </Text>
              ))}
            </View>
          ) : null}

          <PrimaryButton
            label={t("driver.startTrip")}
            onPress={() => void handleOpenStartChecklist()}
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

      {/* Pre-Start Trip Verification Checklist Modal */}
      <Modal
        visible={confirmStartOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmStartOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <AppCard style={{ width: "100%", maxWidth: 420 }}>
            <View style={styles.iconRow}>
              <CheckCircle2 size={20} color={colors.successText} />
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                Pre-Trip Verification
              </Text>
            </View>
            <View style={{ gap: 6 }}>
              <Text style={[styles.body, { color: colors.textSecondary }]}>
                • School: {school?.name || "Verified School"}
              </Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>
                • Vehicle: {activeVehicle ? `${activeVehicle.vehicleCode} (${activeVehicle.registrationNumber})` : "Missing"}
              </Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>
                • Route: {activeRoute ? `${activeRoute.routeCode} · ${activeRoute.routeName}` : "Missing"}
              </Text>
              <Text style={[styles.body, { color: permState?.foreground ? colors.successText : colors.dangerText }]}>
                • GPS Permission: {permState?.foreground ? "Granted" : "Required"}
              </Text>
              <Text style={[styles.body, { color: permState?.servicesEnabled ? colors.successText : colors.dangerText }]}>
                • Location Services: {permState?.servicesEnabled ? "Enabled" : "Disabled"}
              </Text>
            </View>
            <PrimaryButton
              label="Confirm & Start Live Tracking"
              onPress={() => void handleStartTrip()}
              loading={actionBusy}
              disabled={!activeVehicle || !activeRoute}
            />
            <PrimaryButton
              label={t("common.cancel")}
              onPress={() => setConfirmStartOpen(false)}
              variant="secondary"
            />
          </AppCard>
        </View>
      </Modal>

      {/* Pause Trip Reason Modal */}
      <Modal
        visible={pauseModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPauseModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <AppCard style={{ width: "100%", maxWidth: 420 }}>
            <View style={styles.iconRow}>
              <Pause size={18} color={colors.warningText} />
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                Pause Active Trip
              </Text>
            </View>
            <TextInput
              value={pauseReason}
              onChangeText={setPauseReason}
              placeholder="Enter authorized pause reason..."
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
              label="Confirm Pause Trip"
              onPress={() => void handlePauseTrip()}
              loading={actionBusy}
              disabled={pauseReason.trim().length < 3}
            />
            <PrimaryButton
              label={t("common.cancel")}
              onPress={() => setPauseModalOpen(false)}
              variant="secondary"
            />
          </AppCard>
        </View>
      </Modal>

      <AppPermissionsModal
        visible={postLoginPermOpen}
        mode={mode}
        locale={locale}
        appSurface="driver"
        items={driverPermissionItems}
        busy={postLoginPermBusy}
        canAskAgain={permState?.canAskAgain ?? true}
        onAllowAll={handleGrantPermissions}
        onOpenSettings={() => void openDriverPermissionSettings()}
        onDismiss={() => {
          dismissPermissionPrompt();
          setPostLoginPermOpen(false);
        }}
      />

      <AppCard style={{ marginTop: SPACING.sm, backgroundColor: colors.brandSoftBg, borderColor: colors.brandSoftBorder }}>
        <View style={styles.rowBetween}>
          <View style={styles.iconRow}>
            <MessageSquare size={18} color={colors.brandAccent} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Quick Comms &amp; Audio Call
            </Text>
          </View>
          <StatusBadge label={activeTrip ? "Trip Active" : "Admin Desk"} tone={activeTrip ? "success" : "info"} />
        </View>
        <Text style={[styles.caption, { color: colors.textSecondary }]}>
          Audio-first chat with school transport admin and assigned route parents during active trips.
        </Text>
        <PrimaryButton
          label={activeTrip ? "Open Trip Chat & Call" : "Message / Call Admin Desk"}
          onPress={() => setDriverCommsOpen(true)}
          variant="secondary"
        />
      </AppCard>

      <Modal visible={driverCommsOpen} animationType="slide">
        <MobileCommsView
          mode={mode}
          baseUrl={baseUrl}
          authToken={token ?? ""}
          currentUserId={user?.id ?? ""}
          currentUserName={user?.name ?? "Driver"}
          currentUserRole="DRIVER"
          activeTripId={activeTrip?.id ?? null}
          onClose={() => setDriverCommsOpen(false)}
        />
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
