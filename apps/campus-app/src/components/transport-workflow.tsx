import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { MobileSessionPayload, MobileTransportData } from "@scholonix/mobile-shared";

type TransportSubScreen = "hub" | "my_bus" | "live" | "stops" | "info";

interface TransportWorkflowProps {
  isDark: boolean;
  session: MobileSessionPayload;
  studentName?: string;
  loadTransport: () => Promise<{ success: boolean; transport: MobileTransportData }>;
}

export function TransportWorkflowView({
  isDark,
  session,
  studentName,
  loadTransport,
}: TransportWorkflowProps) {
  const [subScreen, setSubScreen] = useState<TransportSubScreen>("hub");
  const [infoTab, setInfoTab] = useState<"staff" | "vehicle" | "rules">("staff");
  const [transport, setTransport] = useState<MobileTransportData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    loadTransport()
      .then((res) => {
        if (mounted && res?.transport) {
          setTransport(res.transport);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [loadTransport]);

  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const callPhone = (phone: string | null) => {
    if (!phone) return;
    void Linking.openURL(`tel:${phone.replace(/\s+/g, "")}`).catch(() => {});
  };

  if (loading) {
    return (
      <View style={[styles.card, { backgroundColor: card, borderColor: border, alignItems: "center", paddingVertical: 32 }]}>
        <ActivityIndicator color="#6366F1" />
      </View>
    );
  }

  const busNo = transport?.busNumber || "BUS-01";
  const routeName = transport?.routeName || "School Route";
  const yourStop = transport?.yourStop || "Assigned Stop";
  const pickupTime = transport?.pickupTime || "07:40 AM";
  const dropTime = transport?.dropTime || "02:50 PM";
  const isLive = Boolean(transport?.activeTrip);

  // SCREEN 1: Transport Hub
  if (subScreen === "hub") {
    const tiles: Array<{ label: string; icon: string; target: TransportSubScreen }> = [
      { label: "Live Tracking", icon: "📍", target: "live" },
      { label: "My Bus", icon: "🚌", target: "my_bus" },
      { label: "Route & Stops", icon: "🗺️", target: "stops" },
      { label: "Schedule", icon: "📅", target: "stops" },
      { label: "Transport ID", icon: "🪪", target: "my_bus" },
      { label: "Transport Help", icon: "🎧", target: "info" },
    ];

    return (
      <View style={{ gap: 14 }}>
        <View style={styles.heroCard}>
          <View style={styles.heroIconWrap}>
            <Text style={{ fontSize: 24 }}>🚌</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Transport</Text>
            <Text style={styles.heroSub}>
              Track your school bus, view route, schedule and get live updates.
            </Text>
          </View>
        </View>

        <View style={styles.catGrid}>
          {tiles.map((t) => (
            <Pressable
              key={t.label}
              onPress={() => setSubScreen(t.target)}
              style={[styles.catTile, { backgroundColor: card, borderColor: border }]}
            >
              <View style={[styles.smallIconBox, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
                <Text style={{ fontSize: 20 }}>{t.icon}</Text>
              </View>
              <Text style={[styles.itemTitle, { color: textPrimary }]} numberOfLines={1}>
                {t.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>
            Today&apos;s Transport Status
          </Text>
          <Pressable
            onPress={() => setSubScreen("live")}
            style={[
              styles.statusBanner,
              { backgroundColor: isDark ? "#064E3B" : "#DCFCE7" },
            ]}
          >
            <Text style={{ fontSize: 22 }}>🚌</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: "900", color: isDark ? "#6EE7B7" : "#15803D" }}>
                {isLive ? "On the Way (Live)" : transport?.assigned ? "Assigned & Ready" : "Not Assigned"}
              </Text>
              <Text style={{ fontSize: 12, color: isDark ? "#A7F3D0" : "#166534" }}>
                {isLive
                  ? `Speed ${Math.round(transport?.activeTrip?.speedKmh ?? 25)} km/h · Tap for live map`
                  : `Pickup scheduled at ${pickupTime}`}
              </Text>
            </View>
            <Text style={{ fontSize: 18, color: isDark ? "#6EE7B7" : "#15803D" }}>›</Text>
          </Pressable>

          <View style={styles.kpiRow}>
            <View style={[styles.kpiBox, { backgroundColor: subCard, borderColor: border }]}>
              <Text style={[styles.itemSub, { color: textMuted }]}>Bus No.</Text>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>{busNo}</Text>
            </View>
            <View style={[styles.kpiBox, { backgroundColor: subCard, borderColor: border }]}>
              <Text style={[styles.itemSub, { color: textMuted }]}>Your Stop</Text>
              <Text style={[styles.itemTitle, { color: textPrimary }]} numberOfLines={1}>
                {yourStop}
              </Text>
            </View>
            <View style={[styles.kpiBox, { backgroundColor: subCard, borderColor: border }]}>
              <Text style={[styles.itemSub, { color: textMuted }]}>Pickup</Text>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>{pickupTime}</Text>
            </View>
          </View>
        </View>
      </View>
    );
  }

  // SCREEN 2: My Bus
  if (subScreen === "my_bus") {
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← My Bus</Text>
        </Pressable>

        <View style={[styles.busBannerBox, { backgroundColor: isDark ? "#1E293B" : "#FEF3C7" }]}>
          <Text style={{ fontSize: 54 }}>🚌</Text>
          <Text style={[styles.itemSub, { color: isDark ? "#E2E8F0" : "#92400E", fontWeight: "700" }]}>
            {studentName || session.user.name} · {session.school.name}
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <View style={styles.rowBetween}>
            <Text style={[styles.sectionTitle, { color: textPrimary }]}>Bus No. {busNo}</Text>
            <View style={[styles.statusPill, { backgroundColor: isDark ? "#064E3B" : "#DCFCE7" }]}>
              <Text style={{ fontSize: 11, fontWeight: "800", color: "#10B981" }}>
                {transport?.assigned ? "Assigned" : "Standby"}
              </Text>
            </View>
          </View>
          <View style={[styles.detailRow, { borderTopColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>🗺️ Route</Text>
            <Text style={[styles.itemTitle, { color: textPrimary }]}>{routeName}</Text>
          </View>
          <View style={[styles.detailRow, { borderTopColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>⏰ Pickup Time</Text>
            <Text style={[styles.itemTitle, { color: textPrimary }]}>{pickupTime}</Text>
          </View>
          <View style={[styles.detailRow, { borderTopColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>🏠 Drop Time</Text>
            <Text style={[styles.itemTitle, { color: textPrimary }]}>{dropTime}</Text>
          </View>
          <View style={[styles.detailRow, { borderTopColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>📍 Stop</Text>
            <Text style={[styles.itemTitle, { color: textPrimary }]}>{yourStop}</Text>
          </View>
          <View style={[styles.detailRow, { borderTopColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>💺 Seats</Text>
            <Text style={[styles.itemTitle, { color: textPrimary }]}>{transport?.capacity ?? 40}</Text>
          </View>
          <View style={[styles.detailRow, { borderTopColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>📋 Registration</Text>
            <Text style={[styles.itemTitle, { color: textPrimary }]}>
              {transport?.registrationNumber || "—"}
            </Text>
          </View>
        </View>
      </View>
    );
  }

  // SCREEN 3: Live Tracking
  if (subScreen === "live") {
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Live Tracking</Text>
        </Pressable>

        <View
          style={[
            styles.mapCard,
            { backgroundColor: isDark ? "#162038" : "#EEF2FF", borderColor: border },
          ]}
        >
          <View style={styles.mapBadge}>
            <Text style={{ color: "#FFFFFF", fontSize: 11, fontWeight: "800" }}>
              🏫 {session.school.name}
            </Text>
          </View>
          <Text style={{ fontSize: 34, marginVertical: 10 }}>📍 ━━ 🚌 ━━ 🏫</Text>
          <View style={styles.mapLiveTag}>
            <Text style={{ color: textPrimary, fontSize: 12, fontWeight: "800" }}>
              {busNo} · {isLive ? "Live GPS Active" : "Waiting for Trip Start"}
            </Text>
            {transport?.activeTrip?.currentLat && transport?.activeTrip?.currentLng ? (
              <Text style={[styles.itemSub, { color: textMuted }]}>
                {transport.activeTrip.currentLat.toFixed(4)}, {transport.activeTrip.currentLng.toFixed(4)}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <View style={styles.rowBetween}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View style={[styles.dot, { backgroundColor: isLive ? "#10B981" : "#F59E0B" }]} />
              <Text style={[styles.itemTitle, { color: textPrimary }]}>
                {isLive ? "On the Way" : "Scheduled"}
              </Text>
            </View>
            <Text style={styles.linkText}>
              {isLive ? "Live Telemetry" : `Pickup ${pickupTime}`}
            </Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={[styles.itemSub, { color: textMuted }]}>Depot</Text>
            <Text style={[styles.itemSub, { color: "#6366F1", fontWeight: "800" }]}>{yourStop}</Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>School</Text>
          </View>
        </View>

        <Pressable
          onPress={() => setSubScreen("stops")}
          style={[styles.secondaryBtn, { borderColor: "#6366F1", backgroundColor: card }]}
        >
          <Text style={[styles.itemTitle, { color: "#6366F1" }]}>🗺️  View Route &amp; Stops</Text>
        </Pressable>
      </View>
    );
  }

  // SCREEN 4: Route & Stops
  if (subScreen === "stops") {
    const stops = transport?.stops ?? [];
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Route &amp; Stops</Text>
        </Pressable>

        <View style={styles.heroCard}>
          <Text style={{ fontSize: 24 }}>🗺️</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>{routeName}</Text>
            <Text style={styles.heroSub}>
              {transport?.routeCode || "R-01"} · {stops.length} stops
            </Text>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          {stops.length > 0 ? (
            stops.map((stop, idx) => {
              const isMine = stop.stopName.toLowerCase() === yourStop.toLowerCase();
              const yourIdx = stops.findIndex(
                (s) => s.stopName.toLowerCase() === yourStop.toLowerCase(),
              );
              const isPicked = isLive && yourIdx >= 0 ? idx < yourIdx : false;
              return (
                <View key={stop.id} style={[styles.listRow, { borderTopColor: border }]}>
                  <View
                    style={[
                      styles.stopDot,
                      { backgroundColor: isPicked ? "#10B981" : isMine ? "#6366F1" : border },
                    ]}
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.itemTitle,
                        { color: isMine ? "#6366F1" : textPrimary },
                      ]}
                    >
                      {stop.stopName} {isMine ? "(Your Stop)" : ""}
                    </Text>
                    <Text style={[styles.itemSub, { color: textMuted }]}>
                      Pickup: {stop.pickupTime}
                    </Text>
                  </View>
                  <View
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      borderRadius: 999,
                      backgroundColor: isPicked
                        ? isDark
                          ? "#064E3B"
                          : "#DCFCE7"
                        : isDark
                          ? "#1E1B4B"
                          : "#EDE9FE",
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 10.5,
                        fontWeight: "800",
                        color: isPicked
                          ? isDark
                            ? "#6EE7B7"
                            : "#15803D"
                          : isDark
                            ? "#C4B5FD"
                            : "#6D28D9",
                      }}
                    >
                      {isPicked ? "✓ Picked" : "Upcoming"}
                    </Text>
                  </View>
                </View>
              );
            })
          ) : (
            <Text style={[styles.itemSub, { color: textMuted }]}>
              Stop schedule will appear once stops are configured for this route.
            </Text>
          )}
        </View>

        <Pressable
          onPress={() => setSubScreen("live")}
          style={[styles.secondaryBtn, { borderColor: "#6366F1", backgroundColor: card }]}
        >
          <Text style={[styles.itemTitle, { color: "#6366F1" }]}>📍  View on Map</Text>
        </Pressable>
      </View>
    );
  }

  // SCREEN 5: Transport Info
  return (
    <View style={{ gap: 12 }}>
      <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
        <Text style={[styles.backText, { color: textPrimary }]}>← Transport Info</Text>
      </Pressable>

      <View style={styles.segmentRow}>
        {(
          [
            { id: "staff", label: "Driver & Staff" },
            { id: "vehicle", label: "Vehicle" },
            { id: "rules", label: "Rules" },
          ] as const
        ).map((t) => {
          const active = infoTab === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => setInfoTab(t.id)}
              style={[
                styles.segmentBtn,
                {
                  backgroundColor: active ? "#6366F1" : subCard,
                  borderColor: active ? "#6366F1" : border,
                },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: "800", color: active ? "#FFFFFF" : textPrimary }}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {infoTab === "staff" && (
        <>
          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <View style={styles.rowBetween}>
              <View>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>
                  👨‍✈️ {transport?.driverName || "Bus Driver"}
                </Text>
                <Text style={[styles.itemSub, { color: textMuted }]}>Bus Driver</Text>
              </View>
              {transport?.driverPhone ? (
                <Pressable
                  onPress={() => callPhone(transport.driverPhone)}
                  style={styles.callBtn}
                >
                  <Text style={{ fontSize: 16 }}>📞</Text>
                </Pressable>
              ) : null}
            </View>
            {transport?.attendantName ? (
              <View style={[styles.rowBetween, { borderTopWidth: 1, borderTopColor: border, paddingTop: 10 }]}>
                <View>
                  <Text style={[styles.itemTitle, { color: textPrimary }]}>
                    🧑‍💼 {transport.attendantName}
                  </Text>
                  <Text style={[styles.itemSub, { color: textMuted }]}>Bus Attendant</Text>
                </View>
                {transport.attendantPhone ? (
                  <Pressable
                    onPress={() => callPhone(transport.attendantPhone)}
                    style={styles.callBtn}
                  >
                    <Text style={{ fontSize: 16 }}>📞</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>

          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.sectionTitle, { color: textPrimary }]}>Transport Details</Text>
            <View style={styles.rowBetween}>
              <Text style={[styles.itemSub, { color: textMuted }]}>Bus No.</Text>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>{busNo}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={[styles.itemSub, { color: textMuted }]}>Registration</Text>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>
                {transport?.registrationNumber || "—"}
              </Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={[styles.itemSub, { color: textMuted }]}>Route</Text>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>{routeName}</Text>
            </View>
          </View>
        </>
      )}

      {infoTab === "vehicle" && (
        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>Vehicle Specifications</Text>
          <Text style={[styles.itemSub, { color: textMuted }]}>Bus Code: {busNo}</Text>
          <Text style={[styles.itemSub, { color: textMuted }]}>
            Registration: {transport?.registrationNumber || "—"}
          </Text>
          <Text style={[styles.itemSub, { color: textMuted }]}>
            Seating Capacity: {transport?.capacity ?? 40} Seats
          </Text>
        </View>
      )}

      {infoTab === "rules" && (
        <View style={{ gap: 12 }}>
          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.sectionTitle, { color: textPrimary }]}>
              School Transport Safety Rules
            </Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>
              1. Arrive at the designated bus stop at least 5 minutes before pickup time.
            </Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>
              2. Carry your Student ID / Transport ID card daily.
            </Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>
              3. Remain seated while the bus is in motion and follow attendant instructions.
            </Text>
          </View>

          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.sectionTitle, { color: textPrimary }]}>
              📞 Emergency Contact &amp; Documents
            </Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>
              Transport Desk: {transport?.driverPhone || "+91 98765 43210"}
            </Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>
              Vehicle Permit &amp; Fitness: Verified by {session.school.name}
            </Text>
            {transport?.driverPhone ? (
              <Pressable
                onPress={() => callPhone(transport.driverPhone)}
                style={[styles.secondaryBtn, { borderColor: "#6366F1", backgroundColor: subCard }]}
              >
                <Text style={[styles.itemTitle, { color: "#6366F1" }]}>
                  📞 Call Transport Emergency
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 20,
    padding: 18,
    backgroundColor: "#6366F1",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "900" },
  heroSub: { color: "#E0E7FF", fontSize: 12, fontWeight: "600", marginTop: 2 },
  heroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  catGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  catTile: {
    width: "31%",
    flexGrow: 1,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: "center",
    gap: 8,
  },
  card: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 10 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 15, fontWeight: "800" },
  linkText: { fontSize: 12, fontWeight: "800", color: "#6366F1" },
  smallIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  itemTitle: { fontSize: 13.5, fontWeight: "700" },
  itemSub: { fontSize: 12, lineHeight: 17 },
  statusBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    padding: 12,
  },
  kpiRow: { flexDirection: "row", gap: 8 },
  kpiBox: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    gap: 2,
  },
  backRow: { paddingVertical: 4 },
  backText: { fontSize: 16, fontWeight: "800" },
  busBannerBox: {
    borderRadius: 20,
    paddingVertical: 22,
    alignItems: "center",
    gap: 6,
  },
  statusPill: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 10,
    borderTopWidth: 1,
  },
  mapCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  mapBadge: {
    backgroundColor: "#6366F1",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  mapLiveTag: { alignItems: "center", gap: 2 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  secondaryBtn: {
    borderWidth: 1.5,
    borderRadius: 20,
    paddingVertical: 13,
    alignItems: "center",
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  stopDot: { width: 10, height: 10, borderRadius: 5 },
  segmentRow: { flexDirection: "row", gap: 8 },
  segmentBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 9,
    alignItems: "center",
  },
  callBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#EEF2FF",
    alignItems: "center",
    justifyContent: "center",
  },
});
