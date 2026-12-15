import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { CheckCircle2, MapPin } from "lucide-react-native";
import {
  RADII,
  SPACING,
  TYPOGRAPHY,
  type LiveBusCheckpointAction,
} from "@scholonix/mobile-shared";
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
import { useDriverStore } from "../../src/stores/driver-store";

const CHECKPOINT_ACTIONS: readonly LiveBusCheckpointAction[] = [
  "BOARDED",
  "DROPPED",
  "ABSENT",
];

export default function DriverManifestScreen() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const queryClient = useQueryClient();

  const user = useDriverStore((s) => s.user);
  const getClient = useDriverStore((s) => s.getClient);
  const sendLiveMutation = useDriverStore((s) => s.sendLiveMutation);

  const [busyStudentId, setBusyStudentId] = useState<string | null>(null);
  const [localMarks, setLocalMarks] = useState<Record<string, LiveBusCheckpointAction>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const transportQuery = useQuery({
    queryKey: ["driver-transport-workspace"],
    queryFn: () => getClient().getTransportWorkspace(),
  });

  const liveQuery = useQuery({
    queryKey: ["driver-live-snapshot"],
    queryFn: () => getClient().getLiveBusSnapshot(),
  });

  const activeTrip =
    liveQuery.data?.activeTrips.find((tr) => tr.driverUserId === user?.id) ??
    liveQuery.data?.activeTrips[0] ??
    null;

  const route = transportQuery.data?.routes.find((r) => r.id === activeTrip?.routeId);
  const allocations = (transportQuery.data?.allocations ?? []).filter(
    (a) => a.status === "ACTIVE" && (!activeTrip || a.routeId === activeTrip.routeId),
  );

  const recordCheckpoint = async (params: {
    studentId: string;
    studentName: string;
    stopName: string;
    checkpointAction: LiveBusCheckpointAction;
  }) => {
    if (!activeTrip) return;
    setBusyStudentId(params.studentId);
    setErrorMsg(null);
    setLocalMarks((prev) => ({ ...prev, [params.studentId]: params.checkpointAction }));

    try {
      await sendLiveMutation(
        {
          action: "RECORD_CHECKPOINT",
          tripId: activeTrip.id,
          studentId: params.studentId,
          studentName: params.studentName,
          stopName: params.stopName,
          checkpointAction: params.checkpointAction,
        },
        true,
      );
      await queryClient.invalidateQueries({ queryKey: ["driver-live-snapshot"] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setBusyStudentId(null);
    }
  };

  const getRecordedStatus = (studentId: string): LiveBusCheckpointAction | null => {
    if (localMarks[studentId]) return localMarks[studentId]!;
    const cp = [...(activeTrip?.checkpoints ?? [])]
      .reverse()
      .find((c) => c.studentId === studentId);
    return cp?.action ?? null;
  };

  return (
    <ScreenScaffold>
      <TopHeaderBar title={t("driver.manifestTitle")} subtitle={route?.routeName} />
      <OfflineBanner />

      {transportQuery.isLoading ? <LoadingSkeleton /> : null}
      {errorMsg ? <ErrorBanner message={errorMsg} /> : null}

      {!activeTrip ? (
        <AppCard>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {t("driver.noActiveTripForManifest")}
          </Text>
        </AppCard>
      ) : null}

      {allocations.length === 0 ? (
        <AppCard>
          <Text style={[styles.caption, { color: colors.textMuted }]}>{t("common.noData")}</Text>
        </AppCard>
      ) : (
        allocations.map((alloc) => {
          const recorded = getRecordedStatus(alloc.studentId);
          return (
            <AppCard key={alloc.id}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.studentName, { color: colors.textPrimary }]}>
                    {alloc.studentName}
                  </Text>
                  <Text style={[styles.caption, { color: colors.textMuted }]}>
                    {alloc.className}-{alloc.sectionName} · {alloc.admissionNumber}
                  </Text>
                </View>
                {recorded ? (
                  <StatusBadge
                    label={recorded}
                    tone={
                      recorded === "BOARDED" || recorded === "DROPPED"
                        ? "success"
                        : "warning"
                    }
                  />
                ) : null}
              </View>

              <View style={styles.stopRow}>
                <MapPin size={14} color={colors.brandAccent} />
                <Text style={[styles.caption, { color: colors.textSecondary }]}>
                  {alloc.stopName} ·{" "}
                  {t("driver.stopPickupDrop", {
                    pickup: alloc.pickupTime,
                    drop: alloc.dropTime,
                  })}
                </Text>
              </View>

              <View style={styles.actionRow}>
                {CHECKPOINT_ACTIONS.map((act) => {
                  const active = recorded === act;
                  const label =
                    act === "BOARDED"
                      ? t("driver.boarded")
                      : act === "DROPPED"
                        ? t("driver.dropped")
                        : t("driver.absentStop");
                  return (
                    <Pressable
                      key={act}
                      disabled={!activeTrip || busyStudentId === alloc.studentId}
                      onPress={() =>
                        void recordCheckpoint({
                          studentId: alloc.studentId,
                          studentName: alloc.studentName,
                          stopName: alloc.stopName,
                          checkpointAction: act,
                        })
                      }
                      style={[
                        styles.actionBtn,
                        {
                          backgroundColor: active
                            ? colors.brandPrimary
                            : colors.backgroundSecondary,
                          borderColor: active ? colors.brandPrimary : colors.border,
                          opacity: !activeTrip ? 0.45 : 1,
                        },
                      ]}
                    >
                      {active ? <CheckCircle2 size={13} color={colors.brandOnPrimary} /> : null}
                      <Text
                        style={[
                          styles.actionBtnText,
                          { color: active ? colors.brandOnPrimary : colors.textPrimary },
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </AppCard>
          );
        })
      )}
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  studentName: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "800" },
  body: { fontSize: TYPOGRAPHY.bodySize },
  caption: { fontSize: TYPOGRAPHY.captionSize },
  stopRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  actionRow: { flexDirection: "row", gap: SPACING.sm },
  actionBtn: {
    flex: 1,
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: RADII.button,
  },
  actionBtnText: { fontSize: TYPOGRAPHY.captionSize, fontWeight: "700" },
});
