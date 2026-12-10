import React, { useEffect, useState } from "react";
import {
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { MobileSessionPayload, MobileTransportData } from "@scholonix/mobile-shared";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import { STITCH_COLORS, STITCH_GRADIENTS } from "../theme/stitch-theme";
import { MobileListSkeleton } from "./mobile-skeleton";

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
    if (session.entitlements?.modules?.transportLiveGps === false) {
      setLoading(false);
      return;
    }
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
  }, [loadTransport, session.entitlements?.modules?.transportLiveGps]);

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
    return <MobileListSkeleton isDark={isDark} rows={3} />;
  }

  const busNo = transport?.busNumber || "BUS-01";
  const routeName = transport?.routeName || "School Route";
  const yourStop = transport?.yourStop || "Assigned Stop";
  const pickupTime = transport?.pickupTime || "07:40 AM";
  const dropTime = transport?.dropTime || "02:50 PM";
  const isLive = Boolean(transport?.activeTrip);

  // SCREEN 1: Transport Hub (Stitch Gradient Design)
  if (subScreen === "hub") {
    const tiles: Array<{
      label: string;
      icon: keyof typeof MaterialIcons.glyphMap;
      color: string;
      target: TransportSubScreen;
    }> = [
      { label: "Live Tracking", icon: "location-on", color: STITCH_COLORS.gradientStart, target: "live" },
      { label: "My Bus", icon: "directions-bus", color: STITCH_COLORS.skyAccent, target: "my_bus" },
      { label: "Route & Stops", icon: "route", color: STITCH_COLORS.gradientStart, target: "stops" },
      { label: "Schedule", icon: "calendar-month", color: STITCH_COLORS.gradientStart, target: "stops" },
      { label: "Transport ID", icon: "badge", color: STITCH_COLORS.skyAccent, target: "my_bus" },
      { label: "Transport Help", icon: "support-agent", color: STITCH_COLORS.gradientStart, target: "info" },
    ];

    const statusBadgeText = isLive
      ? "On the Way"
      : transport?.assigned
        ? "Assigned & Ready"
        : "Not Assigned";
    const statusBg = isLive
      ? STITCH_COLORS.emeraldContainer
      : transport?.assigned
        ? STITCH_COLORS.skyContainer
        : STITCH_COLORS.amberContainer;
    const statusFg = isLive
      ? STITCH_COLORS.emeraldAccent
      : transport?.assigned
        ? STITCH_COLORS.skyAccent
        : STITCH_COLORS.amberAccent;

    return (
      <View style={{ gap: 16 }}>
        {/* Glowing Gradient Transport Hero Banner */}
        <LinearGradient
          colors={STITCH_GRADIENTS.cta}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            borderRadius: 18,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.5)",
            padding: 16,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.heroTitle}>Transport</Text>
            <Text style={styles.heroSub}>
              Track your school bus, view route, schedule and get live updates.
            </Text>
          </View>
          <MaterialIcons name="directions-bus" size={36} color={STITCH_COLORS.neonCyan} />
        </LinearGradient>

        {/* 3x2 Bento Transport Modules */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {tiles.map((t) => (
            <Pressable
              key={t.label}
              onPress={() => setSubScreen(t.target)}
              style={{ width: "31%", flexGrow: 1 }}
            >
              <LinearGradient
                colors={STITCH_GRADIENTS.pastelCard}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: "rgba(34, 211, 238, 0.4)",
                  paddingVertical: 12,
                  paddingHorizontal: 8,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <MaterialIcons name={t.icon} size={26} color={t.color} />
                <Text
                  style={{ fontSize: 11, fontWeight: "600", color: "#0F172A", textAlign: "center" }}
                  numberOfLines={1}
                >
                  {t.label}
                </Text>
              </LinearGradient>
            </Pressable>
          ))}
        </View>

        {/* Today's Transport Status */}
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF", paddingHorizontal: 4 }}>
            Today&apos;s Transport Status
          </Text>

          <Pressable onPress={() => setSubScreen("live")}>
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                borderRadius: 16,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                padding: 14,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    backgroundColor: statusBg,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <MaterialIcons name="directions-bus" size={26} color={statusFg} />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <View
                    style={{
                      alignSelf: "flex-start",
                      borderRadius: 999,
                      backgroundColor: statusBg,
                      paddingHorizontal: 10,
                      paddingVertical: 2,
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: statusFg }}>
                      {statusBadgeText}
                    </Text>
                  </View>
                  <Text
                    style={{
                      fontSize: 12,
                      color: "#334155",
                      fontVariant: ["tabular-nums"],
                    }}
                    numberOfLines={1}
                  >
                    {isLive
                      ? `Speed ${Math.round(transport?.activeTrip?.speedKmh ?? 25)} km/h · Tap for live map`
                      : `Pickup scheduled at ${pickupTime}`}
                  </Text>
                </View>
              </View>
              <MaterialIcons name="chevron-right" size={24} color="#334155" />
            </LinearGradient>
          </Pressable>
        </View>

        {/* 3-Column Quick Info */}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              flex: 1,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              padding: 12,
              alignItems: "center",
              gap: 4,
            }}
          >
            <MaterialIcons name="directions-bus" size={22} color={STITCH_COLORS.gradientStart} />
            <Text style={{ fontSize: 12, color: "#334155" }}>Bus No.</Text>
            <Text
              style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}
              numberOfLines={1}
            >
              {busNo}
            </Text>
          </LinearGradient>

          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              flex: 1,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              padding: 12,
              alignItems: "center",
              gap: 4,
            }}
          >
            <MaterialIcons name="location-on" size={22} color={STITCH_COLORS.skyAccent} />
            <Text style={{ fontSize: 12, color: "#334155" }}>Your Stop</Text>
            <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
              {yourStop}
            </Text>
          </LinearGradient>

          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              flex: 1,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              padding: 12,
              alignItems: "center",
              gap: 4,
            }}
          >
            <MaterialIcons name="schedule" size={22} color={STITCH_COLORS.amberAccent} />
            <Text style={{ fontSize: 12, color: "#334155" }}>Pickup Time</Text>
            <Text
              style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}
              numberOfLines={1}
            >
              {pickupTime}
            </Text>
          </LinearGradient>
        </View>
      </View>
    );
  }

  // SCREEN 2: My Bus (Stitch Gradient Design)
  if (subScreen === "my_bus") {
    const busDetails: Array<{
      label: string;
      value: string;
      icon: keyof typeof MaterialIcons.glyphMap;
      color: string;
      tabular?: boolean;
    }> = [
      { label: "Route", value: routeName, icon: "route", color: STITCH_COLORS.gradientStart },
      { label: "Pickup Time", value: pickupTime, icon: "schedule", color: STITCH_COLORS.gradientStart, tabular: true },
      { label: "Drop Time", value: dropTime, icon: "schedule", color: STITCH_COLORS.gradientStart, tabular: true },
      { label: "Nearby Stop", value: `${yourStop} (Your Stop)`, icon: "location-on", color: STITCH_COLORS.skyAccent },
      { label: "Seats", value: String(transport?.capacity ?? 40), icon: "airline-seat-recline-normal", color: STITCH_COLORS.gradientStart, tabular: true },
      { label: "Registration No.", value: transport?.registrationNumber || "—", icon: "assignment", color: STITCH_COLORS.skyAccent, tabular: true },
    ];

    const isAssigned = Boolean(transport?.assigned);

    return (
      <View style={{ gap: 12 }}>
        {/* Contextual Header */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable
            onPress={() => setSubScreen("hub")}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityLabel="Go back"
          >
            <MaterialIcons name="chevron-left" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>My Bus</Text>
          <View style={{ width: 38 }} />
        </View>

        {/* Bus Hero Card */}
        <LinearGradient
          colors={STITCH_GRADIENTS.cta}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            borderRadius: 18,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.5)",
            padding: 16,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 12,
                backgroundColor: "rgba(15, 12, 41, 0.3)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MaterialIcons name="directions-bus" size={30} color={STITCH_COLORS.neonCyan} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text
                style={{
                  fontSize: 18,
                  fontWeight: "700",
                  color: "#FFFFFF",
                  fontVariant: ["tabular-nums"],
                }}
                numberOfLines={1}
              >
                Bus No. {busNo}
              </Text>
              <Text style={{ fontSize: 12, color: "rgba(255,255,255,0.9)" }} numberOfLines={1}>
                {routeName}
              </Text>
            </View>
          </View>

          <View
            style={{
              borderRadius: 999,
              backgroundColor: isAssigned ? STITCH_COLORS.emeraldContainer : STITCH_COLORS.amberContainer,
              paddingHorizontal: 10,
              paddingVertical: 3,
            }}
          >
            <Text
              style={{
                fontSize: 11,
                fontWeight: "700",
                color: isAssigned ? STITCH_COLORS.emeraldAccent : STITCH_COLORS.amberAccent,
              }}
            >
              {isAssigned ? "Assigned" : "Standby"}
            </Text>
          </View>
        </LinearGradient>

        {/* Bus Details Card */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 16,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            overflow: "hidden",
          }}
        >
          {busDetails.map((row, idx) => (
            <View
              key={row.label}
              style={{
                padding: 14,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                borderTopWidth: idx > 0 ? 1 : 0,
                borderTopColor: "rgba(148, 163, 184, 0.4)",
              }}
            >
              <View style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}>
                <MaterialIcons name={row.icon} size={24} color={row.color} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={{ fontSize: 12, color: "#334155" }}>{row.label}</Text>
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: "700",
                    color: "#0F172A",
                    fontVariant: row.tabular ? ["tabular-nums"] : undefined,
                  }}
                >
                  {row.value}
                </Text>
              </View>
            </View>
          ))}
        </LinearGradient>
      </View>
    );
  }

  // SCREEN 3: Live Tracking (Stitch Gradient Design)
  if (subScreen === "live") {
    const hasCoords = Boolean(
      transport?.activeTrip?.currentLat && transport?.activeTrip?.currentLng,
    );
    const speedLabel = isLive
      ? `${Math.round(transport?.activeTrip?.speedKmh ?? 25)} km/h`
      : pickupTime;

    return (
      <View style={{ gap: 12 }}>
        {/* Contextual Header */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable
            onPress={() => setSubScreen("hub")}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityLabel="Go back"
          >
            <MaterialIcons name="chevron-left" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>Live Tracking</Text>
          <View style={{ width: 38 }} />
        </View>

        {/* Route Map Canvas */}
        <View
          style={{
            height: 270,
            borderRadius: 20,
            overflow: "hidden",
            backgroundColor: "#E2E8F0",
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            position: "relative",
          }}
        >
          {/* Stylized Map Grid & River/Route Accents */}
          <View
            style={{
              position: "absolute",
              top: 86,
              left: -20,
              right: -20,
              height: 36,
              backgroundColor: "#BAE6FD",
              transform: [{ rotate: "6deg" }],
            }}
          />
          <View
            style={{
              position: "absolute",
              top: 52,
              left: 0,
              right: 0,
              height: 5,
              backgroundColor: "#F8FAFC",
            }}
          />
          <View
            style={{
              position: "absolute",
              top: 180,
              left: 0,
              right: 0,
              height: 5,
              backgroundColor: "#F8FAFC",
            }}
          />
          <View
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 84,
              width: 5,
              backgroundColor: "#F8FAFC",
            }}
          />
          <View
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              right: 84,
              width: 5,
              backgroundColor: "#F8FAFC",
            }}
          />
          {/* Route Path Line */}
          <View
            style={{
              position: "absolute",
              top: 52,
              left: 84,
              width: 5,
              height: 185,
              backgroundColor: STITCH_COLORS.gradientStart,
              borderRadius: 3,
            }}
          />
          <View
            style={{
              position: "absolute",
              top: 140,
              left: 84,
              width: 110,
              height: 5,
              backgroundColor: STITCH_COLORS.gradientStart,
              borderRadius: 3,
            }}
          />

          {/* Map Controls */}
          <View style={{ position: "absolute", top: 12, right: 12, gap: 8 }}>
            <Pressable
              onPress={() => {
                if (session.entitlements?.modules?.transportLiveGps !== false) {
                  void loadTransport()
                    .then((res) => {
                      if (res?.transport) setTransport(res.transport);
                    })
                    .catch(() => {});
                }
              }}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: "#FFFFFF",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0px 2px 6px rgba(15, 23, 42, 0.18)",
              }}
              accessibilityLabel="Refresh bus location"
            >
              <MaterialIcons name="my-location" size={18} color={STITCH_COLORS.gradientStart} />
            </Pressable>
            <Pressable
              onPress={() => setSubScreen("stops")}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: "#FFFFFF",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0px 2px 6px rgba(15, 23, 42, 0.18)",
              }}
              accessibilityLabel="View stops"
            >
              <MaterialIcons name="layers" size={18} color="#0F172A" />
            </Pressable>
          </View>

          {/* School Marker */}
          <View
            style={{
              position: "absolute",
              top: 24,
              left: 24,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              borderRadius: 999,
              backgroundColor: STITCH_COLORS.gradientStart,
              paddingHorizontal: 12,
              paddingVertical: 5,
              boxShadow: "0px 2px 6px rgba(15, 23, 42, 0.2)",
            }}
          >
            <MaterialIcons name="school" size={16} color="#FFFFFF" />
            <Text style={{ fontSize: 11, fontWeight: "700", color: "#FFFFFF" }}>School</Text>
          </View>

          {/* Live Bus Marker */}
          <View
            style={{
              position: "absolute",
              top: 116,
              left: 96,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
            }}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: STITCH_COLORS.amberContainer,
                borderWidth: 2,
                borderColor: "#FFFFFF",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0px 2px 6px rgba(15, 23, 42, 0.2)",
              }}
            >
              <MaterialIcons name="directions-bus" size={22} color={STITCH_COLORS.amberAccent} />
            </View>
            <View
              style={{
                borderRadius: 12,
                backgroundColor: "#FFFFFF",
                paddingHorizontal: 10,
                paddingVertical: 4,
                boxShadow: "0px 2px 6px rgba(15, 23, 42, 0.18)",
              }}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: "#0F172A",
                  fontVariant: ["tabular-nums"],
                }}
              >
                {busNo}
              </Text>
              <Text
                style={{
                  fontSize: 10,
                  fontWeight: "700",
                  color: isLive ? STITCH_COLORS.emeraldAccent : STITCH_COLORS.amberAccent,
                }}
              >
                {isLive ? "Live" : "Standby"}
              </Text>
              {hasCoords ? (
                <Text style={{ fontSize: 9, color: "#475569", fontVariant: ["tabular-nums"] }}>
                  {transport?.activeTrip?.currentLat?.toFixed(4)}, {transport?.activeTrip?.currentLng?.toFixed(4)}
                </Text>
              ) : null}
            </View>
          </View>

          {/* Your Stop Marker */}
          <View
            style={{
              position: "absolute",
              bottom: 18,
              left: 56,
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
              borderRadius: 999,
              backgroundColor: "#FFFFFF",
              borderWidth: 1,
              borderColor: "rgba(109, 40, 217, 0.4)",
              paddingHorizontal: 12,
              paddingVertical: 5,
              boxShadow: "0px 2px 6px rgba(15, 23, 42, 0.18)",
            }}
          >
            <MaterialIcons name="location-on" size={16} color={STITCH_COLORS.gradientStart} />
            <Text style={{ fontSize: 11, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
              {yourStop} ({pickupTime})
            </Text>
          </View>
        </View>

        {/* Live ETA & Route Progress Card */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 20,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            padding: 16,
            gap: 12,
          }}
        >
          <View style={styles.rowBetween}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                borderRadius: 999,
                backgroundColor: isLive ? STITCH_COLORS.emeraldContainer : STITCH_COLORS.amberContainer,
                paddingHorizontal: 12,
                paddingVertical: 4,
              }}
            >
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: isLive ? STITCH_COLORS.emeraldAccent : STITCH_COLORS.amberAccent,
                }}
              />
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: isLive ? STITCH_COLORS.emeraldAccent : STITCH_COLORS.amberAccent,
                }}
              >
                {isLive ? "On the Way" : "Scheduled"}
              </Text>
            </View>

            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
              <Text style={{ fontSize: 12, color: "#334155" }}>{isLive ? "Speed" : "Pickup"}</Text>
              <Text style={{ fontSize: 15, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                {speedLabel}
              </Text>
            </View>
          </View>

          {/* Horizontal Progress */}
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4 }}>
              <MaterialIcons name="directions-bus" size={20} color={STITCH_COLORS.gradientStart} />
              <View
                style={{
                  flex: 1,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: "rgba(109, 40, 217, 0.25)",
                  overflow: "hidden",
                }}
              >
                <View
                  style={{
                    width: isLive ? "55%" : "20%",
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: STITCH_COLORS.gradientStart,
                  }}
                />
              </View>
              <MaterialIcons name="school" size={20} color={STITCH_COLORS.gradientStart} />
            </View>

            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <View>
                <Text style={{ fontSize: 11, fontWeight: "700", color: "#0F172A" }}>Depot</Text>
                <Text style={{ fontSize: 11, color: "#334155", fontVariant: ["tabular-nums"] }}>07:00 AM</Text>
              </View>
              <View style={{ alignItems: "center" }}>
                <Text style={{ fontSize: 11, fontWeight: "700", color: STITCH_COLORS.gradientStart }}>
                  {yourStop}
                </Text>
                <Text style={{ fontSize: 11, color: "#334155", fontVariant: ["tabular-nums"] }}>
                  {pickupTime}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={{ fontSize: 11, fontWeight: "700", color: "#0F172A" }}>School</Text>
                <Text style={{ fontSize: 11, color: "#334155", fontVariant: ["tabular-nums"] }}>08:05 AM</Text>
              </View>
            </View>
          </View>

          <Pressable
            onPress={() => setSubScreen("stops")}
            style={{
              borderRadius: 999,
              backgroundColor: "#FFFFFF",
              borderWidth: 1,
              borderColor: "rgba(109, 40, 217, 0.35)",
              paddingVertical: 10,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
            }}
          >
            <MaterialIcons name="route" size={20} color={STITCH_COLORS.gradientStart} />
            <Text style={{ fontSize: 14, fontWeight: "700", color: STITCH_COLORS.gradientStart }}>
              View Route &amp; Stops
            </Text>
          </Pressable>
        </LinearGradient>
      </View>
    );
  }

  // SCREEN 4: Route & Stops (Stitch Gradient Design)
  if (subScreen === "stops") {
    const stops = transport?.stops ?? [];
    const estDistanceLabel = stops.length > 0 ? `${(stops.length * 2.1).toFixed(1)} km` : "—";
    const estTimeLabel = stops.length > 0 ? `${stops.length * 10} min` : "—";

    return (
      <View style={{ gap: 12 }}>
        {/* Contextual Header */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable
            onPress={() => setSubScreen("hub")}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityLabel="Go back"
          >
            <MaterialIcons name="chevron-left" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>Route &amp; Stops</Text>
          <View style={{ width: 38 }} />
        </View>

        {/* Route Selector Banner */}
        <LinearGradient
          colors={STITCH_GRADIENTS.cta}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            borderRadius: 18,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.5)",
            padding: 14,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                backgroundColor: "rgba(15, 12, 41, 0.3)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MaterialIcons name="route" size={24} color={STITCH_COLORS.neonCyan} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }} numberOfLines={1}>
                {routeName}
              </Text>
              <Text style={{ fontSize: 12, color: "rgba(255,255,255,0.9)" }} numberOfLines={1}>
                {transport?.routeCode || "R-01"} · {stops.length} stops
              </Text>
            </View>
          </View>
          <MaterialIcons name="keyboard-arrow-down" size={22} color="#FFFFFF" />
        </LinearGradient>

        {/* Stops Timeline Card */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 16,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            overflow: "hidden",
          }}
        >
          {stops.length > 0 ? (
            stops.map((stop, idx) => {
              const isMine = stop.stopName.toLowerCase() === yourStop.toLowerCase();
              const isLast = idx === stops.length - 1;
              return (
                <View
                  key={stop.id}
                  style={{
                    padding: 14,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    backgroundColor: isMine ? "rgba(255, 255, 255, 0.55)" : "transparent",
                    borderTopWidth: idx > 0 ? 1 : 0,
                    borderTopColor: "rgba(148, 163, 184, 0.4)",
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
                    {isLast ? (
                      <View
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 12,
                          backgroundColor: STITCH_COLORS.gradientStart,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <MaterialIcons name="school" size={14} color="#FFFFFF" />
                      </View>
                    ) : isMine ? (
                      <View
                        style={{
                          width: 14,
                          height: 14,
                          borderRadius: 7,
                          backgroundColor: STITCH_COLORS.gradientStart,
                          borderWidth: 3,
                          borderColor: "rgba(109, 40, 217, 0.25)",
                        }}
                      />
                    ) : (
                      <View
                        style={{
                          width: 12,
                          height: 12,
                          borderRadius: 6,
                          borderWidth: 2,
                          borderColor: STITCH_COLORS.gradientStart,
                          backgroundColor: "#FFFFFF",
                        }}
                      />
                    )}
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: "700",
                        color: isMine ? STITCH_COLORS.gradientStart : "#0F172A",
                        flex: 1,
                      }}
                      numberOfLines={1}
                    >
                      {stop.stopName} {isMine ? "(Your Stop)" : ""}
                    </Text>
                  </View>

                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: isMine ? "700" : "500",
                      color: isMine ? STITCH_COLORS.gradientStart : "#334155",
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {stop.pickupTime}
                  </Text>
                </View>
              );
            })
          ) : (
            <View style={{ padding: 16 }}>
              <Text style={{ fontSize: 13, color: "#334155" }}>
                Stop schedule will appear once stops are configured for this route.
              </Text>
            </View>
          )}
        </LinearGradient>

        {/* 2-Column Distance & Time Summary */}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              flex: 1,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              padding: 12,
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
            }}
          >
            <MaterialIcons name="straighten" size={22} color={STITCH_COLORS.gradientStart} />
            <View style={{ gap: 2 }}>
              <Text style={{ fontSize: 12, color: "#334155" }}>Total Distance</Text>
              <Text style={{ fontSize: 16, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                {estDistanceLabel}
              </Text>
            </View>
          </LinearGradient>

          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              flex: 1,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              padding: 12,
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
            }}
          >
            <MaterialIcons name="schedule" size={22} color={STITCH_COLORS.gradientStart} />
            <View style={{ gap: 2 }}>
              <Text style={{ fontSize: 12, color: "#334155" }}>Estimated Time</Text>
              <Text style={{ fontSize: 16, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                {estTimeLabel}
              </Text>
            </View>
          </LinearGradient>
        </View>

        {/* View on Map CTA */}
        <Pressable
          onPress={() => setSubScreen("live")}
          style={{
            borderRadius: 999,
            backgroundColor: "#FFFFFF",
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            paddingVertical: 12,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
          }}
        >
          <MaterialIcons name="map" size={20} color={STITCH_COLORS.gradientStart} />
          <Text style={{ fontSize: 14, fontWeight: "700", color: STITCH_COLORS.gradientStart }}>
            View on Map
          </Text>
        </Pressable>
      </View>
    );
  }

  // SCREEN 5: Transport Info (Stitch Gradient Design)
  const emergencyPhone = transport?.driverPhone || "+91 98765 43210";
  const isAssigned = Boolean(transport?.assigned);

  return (
    <View style={{ gap: 12 }}>
      {/* Contextual Header */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Pressable
          onPress={() => setSubScreen("hub")}
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            borderWidth: 1,
            borderColor: "rgba(157, 77, 255, 0.45)",
            alignItems: "center",
            justifyContent: "center",
          }}
          accessibilityLabel="Go back"
        >
          <MaterialIcons name="chevron-left" size={24} color="#FFFFFF" />
        </Pressable>
        <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>Transport Info</Text>
        <View style={{ width: 38 }} />
      </View>

      {/* 3-Tab Segmented Control */}
      <LinearGradient
        colors={STITCH_GRADIENTS.pastelCard}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={{ flexDirection: "row", borderRadius: 9999, padding: 4, gap: 4 }}
      >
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
              style={{
                flex: 1,
                borderRadius: 9999,
                paddingVertical: 7,
                alignItems: "center",
                backgroundColor: active ? "#FFFFFF" : "transparent",
              }}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: active ? STITCH_COLORS.gradientStart : "#334155",
                }}
                numberOfLines={1}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </LinearGradient>

      {infoTab === "staff" && (
        <>
          {/* Staff Cards */}
          <View style={{ gap: 8 }}>
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                borderRadius: 16,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                padding: 12,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: "#E9D5FF",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <MaterialIcons name="person" size={24} color={STITCH_COLORS.gradientStart} />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                    {transport?.driverName || "Bus Driver"}
                  </Text>
                  <Text style={{ fontSize: 12, color: "#334155" }}>Bus Driver</Text>
                </View>
              </View>
              {transport?.driverPhone ? (
                <Pressable
                  onPress={() => callPhone(transport.driverPhone)}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor: "#FFFFFF",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                  accessibilityLabel="Call bus driver"
                >
                  <MaterialIcons name="call" size={18} color={STITCH_COLORS.gradientStart} />
                </Pressable>
              ) : null}
            </LinearGradient>

            {transport?.attendantName ? (
              <LinearGradient
                colors={STITCH_GRADIENTS.pastelCard}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: "rgba(34, 211, 238, 0.4)",
                  padding: 12,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 22,
                      backgroundColor: STITCH_COLORS.skyContainer,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <MaterialIcons name="person" size={24} color={STITCH_COLORS.skyAccent} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                      {transport.attendantName}
                    </Text>
                    <Text style={{ fontSize: 12, color: "#334155" }}>Bus Attendant</Text>
                  </View>
                </View>
                {transport.attendantPhone ? (
                  <Pressable
                    onPress={() => callPhone(transport.attendantPhone)}
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      backgroundColor: "#FFFFFF",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                    accessibilityLabel="Call bus attendant"
                  >
                    <MaterialIcons name="call" size={18} color={STITCH_COLORS.gradientStart} />
                  </Pressable>
                ) : null}
              </LinearGradient>
            ) : null}
          </View>

          {/* Transport Details */}
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF", paddingHorizontal: 4 }}>
              Transport Details
            </Text>

            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                borderRadius: 16,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                padding: 14,
                gap: 10,
              }}
            >
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <MaterialIcons name="directions-bus" size={18} color={STITCH_COLORS.gradientStart} />
                  <Text style={{ fontSize: 12, color: "#334155" }}>Bus No.</Text>
                </View>
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                  {busNo}
                </Text>
              </View>

              <View style={styles.rowBetween}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <MaterialIcons name="assignment" size={18} color={STITCH_COLORS.gradientStart} />
                  <Text style={{ fontSize: 12, color: "#334155" }}>Registration No.</Text>
                </View>
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                  {transport?.registrationNumber || "—"}
                </Text>
              </View>

              <View style={styles.rowBetween}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <MaterialIcons name="groups" size={18} color={STITCH_COLORS.gradientStart} />
                  <Text style={{ fontSize: 12, color: "#334155" }}>Capacity</Text>
                </View>
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                  {transport?.capacity ?? 40} Seats
                </Text>
              </View>

              <View style={styles.rowBetween}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <MaterialIcons name="route" size={18} color={STITCH_COLORS.gradientStart} />
                  <Text style={{ fontSize: 12, color: "#334155" }}>Route</Text>
                </View>
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A" }}>{routeName}</Text>
              </View>

              <View style={styles.rowBetween}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <MaterialIcons name="verified" size={18} color={STITCH_COLORS.gradientStart} />
                  <Text style={{ fontSize: 12, color: "#334155" }}>Status</Text>
                </View>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 5,
                    borderRadius: 999,
                    backgroundColor: isAssigned ? STITCH_COLORS.emeraldContainer : STITCH_COLORS.amberContainer,
                    paddingHorizontal: 10,
                    paddingVertical: 2,
                  }}
                >
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: isAssigned ? STITCH_COLORS.emeraldAccent : STITCH_COLORS.amberAccent,
                    }}
                  />
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "700",
                      color: isAssigned ? STITCH_COLORS.emeraldAccent : STITCH_COLORS.amberAccent,
                    }}
                  >
                    {isAssigned ? "Active" : "Standby"}
                  </Text>
                </View>
              </View>
            </LinearGradient>
          </View>

          {/* Emergency Contact */}
          <Pressable onPress={() => callPhone(emergencyPhone)}>
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                borderRadius: 16,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                padding: 14,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              }}
            >
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: STITCH_COLORS.roseContainer,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <MaterialIcons name="call" size={22} color={STITCH_COLORS.roseAccent} />
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: STITCH_COLORS.gradientStart }}>
                  Emergency Contact
                </Text>
                <Text style={{ fontSize: 12, color: "#334155" }}>Transport In-charge</Text>
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                  {emergencyPhone}
                </Text>
              </View>
            </LinearGradient>
          </Pressable>
        </>
      )}

      {infoTab === "vehicle" && (
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 16,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            padding: 16,
            gap: 10,
          }}
        >
          <Text style={{ fontSize: 15, fontWeight: "700", color: "#0F172A" }}>
            Vehicle Specifications
          </Text>
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 12, color: "#334155" }}>Bus Code</Text>
            <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
              {busNo}
            </Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 12, color: "#334155" }}>Registration</Text>
            <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
              {transport?.registrationNumber || "—"}
            </Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 12, color: "#334155" }}>Seating Capacity</Text>
            <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
              {transport?.capacity ?? 40} Seats
            </Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 12, color: "#334155" }}>Permit &amp; Fitness</Text>
            <Text style={{ fontSize: 12, fontWeight: "700", color: STITCH_COLORS.emeraldAccent }}>
              Verified ({session.school.name})
            </Text>
          </View>
        </LinearGradient>
      )}

      {infoTab === "rules" && (
        <View style={{ gap: 12 }}>
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              padding: 16,
              gap: 8,
            }}
          >
            <Text style={{ fontSize: 15, fontWeight: "700", color: "#0F172A" }}>
              School Transport Safety Rules
            </Text>
            <Text style={{ fontSize: 12, lineHeight: 18, color: "#334155" }}>
              1. Arrive at the designated bus stop at least 5 minutes before pickup time.
            </Text>
            <Text style={{ fontSize: 12, lineHeight: 18, color: "#334155" }}>
              2. Carry your Student ID / Transport ID card daily.
            </Text>
            <Text style={{ fontSize: 12, lineHeight: 18, color: "#334155" }}>
              3. Remain seated while the bus is in motion and follow attendant instructions.
            </Text>
          </LinearGradient>

          <Pressable onPress={() => callPhone(emergencyPhone)}>
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                borderRadius: 16,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                padding: 14,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              }}
            >
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: STITCH_COLORS.roseContainer,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <MaterialIcons name="call" size={22} color={STITCH_COLORS.roseAccent} />
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: STITCH_COLORS.gradientStart }}>
                  Call Transport Emergency
                </Text>
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                  {emergencyPhone}
                </Text>
              </View>
            </LinearGradient>
          </Pressable>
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
    padding: 16,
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
    paddingVertical: 16,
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
    padding: 16,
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
