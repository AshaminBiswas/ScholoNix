import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Location from "expo-location";
import * as SecureStore from "expo-secure-store";
import {
  createMobileApiClient,
  MobileApiError,
  tMobile,
  type MobileSessionPayload,
} from "@scholonix/mobile-shared";
import { DriverRouteMap } from "../features/maps/DriverRouteMap";
import {
  sendDriverLocationPing,
  startDriverBackgroundGps,
  stopDriverBackgroundGps,
} from "../services/background-location";

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || "https://www.scholonix.com";
const DRIVER_SESSION_KEY = "scholonix_driver_session_v1";

type DriverScreenTab = "route" | "history" | "sos";

export default function DriverAppEntry() {
  const isDark = useColorScheme() === "dark";
  const [session, setSession] = useState<MobileSessionPayload | null>(null);
  const [hydrating, setHydrating] = useState(true);
  const [activeTab, setActiveTab] = useState<DriverScreenTab>("route");

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [tripMode, setTripMode] = useState<"PICKUP" | "DROP">("PICKUP");
  const [activeTripId, setActiveTripId] = useState<string | null>(null);
  const [tripActive, setTripActive] = useState(false);
  const [bgEnabled, setBgEnabled] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<"IDLE" | "ACTIVE" | "PERMISSION_DENIED" | "ERROR">("IDLE");
  const [lastCoords, setLastCoords] = useState<{
    lat: number | null;
    lng: number | null;
    speedKmh: number | null;
    updatedAt: string | null;
  }>({ lat: null, lng: null, speedKmh: null, updatedAt: null });

  const [recentTrips, setRecentTrips] = useState<
    Array<{
      id: string;
      routeName: string;
      tripMode: string;
      status: string;
      startedAt: string;
      endedAt: string | null;
    }>
  >([]);
  const [sosReason, setSosReason] = useState("");
  const fgWatcherRef = useRef<Location.LocationSubscription | null>(null);

  useEffect(() => {
    let active = true;
    SecureStore.getItemAsync(DRIVER_SESSION_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw) as MobileSessionPayload;
        if (parsed?.token && parsed?.user?.id) {
          setSession(parsed);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setHydrating(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const clearDriverSession = useCallback(async () => {
    fgWatcherRef.current?.remove();
    fgWatcherRef.current = null;
    await stopDriverBackgroundGps();
    setTripActive(false);
    setActiveTripId(null);
    setBgEnabled(false);
    setGpsStatus("IDLE");
    setSession(null);
    await SecureStore.deleteItemAsync(DRIVER_SESSION_KEY).catch(() => {});
  }, []);

  const api = useMemo(
    () =>
      createMobileApiClient({
        baseUrl: API_BASE_URL,
        getToken: () => session?.token ?? null,
        onUnauthorized: () => {
          void clearDriverSession();
        },
      }),
    [clearDriverSession, session?.token],
  );

  const loadWorkspace = useCallback(async () => {
    if (!session) return;
    try {
      const res = await api.getLiveTransportWorkspace();
      const active = res.snapshot.activeTrips[0] ?? null;
      if (active) {
        setActiveTripId(active.id);
        setTripActive(true);
        if (active.lastLat != null && active.lastLng != null) {
          setLastCoords({
            lat: active.lastLat,
            lng: active.lastLng,
            speedKmh: active.lastSpeedKmh,
            updatedAt: active.lastPingAt,
          });
        }
      }
      setRecentTrips([
        ...res.snapshot.activeTrips,
        ...res.snapshot.recentTrips,
      ]);
    } catch {
      // Keep current state
    }
  }, [api, session]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    return () => {
      fgWatcherRef.current?.remove();
      fgWatcherRef.current = null;
    };
  }, []);

  const handleToggleTrip = async () => {
    if (!session) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      if (!tripActive) {
        const started = (await api.mutateLiveBusTrip({
          action: "START_TRIP",
          routeId: "assigned-route",
          routeName: "Assigned School Route",
          vehicleId: "assigned-vehicle",
          tripMode,
        })) as { trip: { id: string } };
        const tripId = started.trip.id;
        setActiveTripId(tripId);
        setTripActive(true);

        const bgRes = await startDriverBackgroundGps({
          apiBaseUrl: API_BASE_URL,
          token: session.token,
          tripId,
        });
        setBgEnabled(bgRes.backgroundGranted);
        setGpsStatus("ACTIVE");

        fgWatcherRef.current?.remove();
        fgWatcherRef.current = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 10_000,
            distanceInterval: 15,
          },
          (loc) => {
            const speedKmh =
              typeof loc.coords.speed === "number" && loc.coords.speed >= 0
                ? Math.round(loc.coords.speed * 3.6 * 10) / 10
                : 0;
            setLastCoords({
              lat: loc.coords.latitude,
              lng: loc.coords.longitude,
              speedKmh,
              updatedAt: new Date().toISOString(),
            });
            void sendDriverLocationPing(
              { apiBaseUrl: API_BASE_URL, token: session.token, tripId },
              loc.coords,
            ).catch(() => {});
          },
        );
        await loadWorkspace();
      } else if (activeTripId) {
        fgWatcherRef.current?.remove();
        fgWatcherRef.current = null;
        await stopDriverBackgroundGps();
        await api.mutateLiveBusTrip({ action: "END_TRIP", tripId: activeTripId });
        setTripActive(false);
        setActiveTripId(null);
        setBgEnabled(false);
        setGpsStatus("IDLE");
        await loadWorkspace();
      }
    } catch (err) {
      const msg =
        err instanceof MobileApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Failed to update trip state.";
      if (msg.toLowerCase().includes("permission")) {
        setGpsStatus("PERMISSION_DENIED");
      } else {
        setGpsStatus("ERROR");
      }
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleReportIssue = async () => {
    if (!activeTripId) {
      Alert.alert("No Active Trip", "Start a trip before reporting an emergency or breakdown.");
      return;
    }
    const clean = sosReason.trim() || "Vehicle breakdown / delay reported by driver";
    setLoading(true);
    try {
      await api.mutateLiveBusTrip({
        action: "TRIGGER_SOS",
        tripId: activeTripId,
        reason: clean,
      });
      setSosReason("");
      Alert.alert("Alert Sent", "School transport admin has been notified immediately.");
      await loadWorkspace();
    } catch (err) {
      Alert.alert("Error", err instanceof Error ? err.message : "Could not send alert.");
    } finally {
      setLoading(false);
    }
  };

  const bg = isDark ? "#0A0F1F" : "#F8FAFF";
  const card = isDark ? "#0F172A" : "#FFFFFF";
  const textPrimary = isDark ? "#F8FAFC" : "#172554";
  const textMuted = isDark ? "#94A3B8" : "#64748B";

  const handleSignIn = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const nextSession = await api.login({
        identifier: identifier.trim(),
        password,
        appSurface: "driver",
      });
      setSession(nextSession);
      await SecureStore.setItemAsync(DRIVER_SESSION_KEY, JSON.stringify(nextSession)).catch(
        () => {},
      );
    } catch (err) {
      setErrorMsg(err instanceof MobileApiError ? err.message : "Driver login failed.");
    } finally {
      setLoading(false);
    }
  };

  if (hydrating) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: bg, alignItems: "center" }]}>
        <ActivityIndicator color="#7A38E5" size="large" />
      </SafeAreaView>
    );
  }

  if (!session) {
    return (
      <SafeAreaView edges={["top", "bottom"]} style={[styles.container, { backgroundColor: bg }]}>
        <View style={[styles.card, { backgroundColor: card }]}>
          <Text style={[styles.title, { color: textPrimary }]}>
            {tMobile("en", "app.driverTitle")}
          </Text>
          <Text style={{ fontSize: 12, color: textMuted }}>
            Sign in with your assigned Driver Login ID, email, or mobile number.
          </Text>
          <TextInput
            value={identifier}
            onChangeText={setIdentifier}
            placeholder="Login ID, Email or Mobile"
            placeholderTextColor={textMuted}
            autoCapitalize="none"
            style={[styles.input, { color: textPrimary }]}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder={tMobile("en", "auth.password")}
            placeholderTextColor={textMuted}
            secureTextEntry
            style={[styles.input, { color: textPrimary }]}
          />
          {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
          <Pressable onPress={() => void handleSignIn()} disabled={loading} style={styles.primaryBtn}>
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>{tMobile("en", "auth.signIn")}</Text>
            )}
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["top", "bottom"]} style={[styles.container, { backgroundColor: bg }]}>
      <View style={[styles.header, { backgroundColor: card }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerSchool, { color: textPrimary }]}>{session.school.name}</Text>
          <Text style={[styles.headerMeta, { color: textMuted }]}>
            {session.user.name} · GPS: {gpsStatus} {bgEnabled ? "(Background Active)" : ""}
          </Text>
        </View>
        <Pressable
          onPress={() => void api.logout().finally(() => void clearDriverSession())}
        >
          <Text style={styles.sosText}>Sign Out</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}>
        {activeTab === "route" && (
          <>
            <DriverRouteMap
              isDark={isDark}
              lat={lastCoords.lat}
              lng={lastCoords.lng}
              speedKmh={lastCoords.speedKmh}
              tripActive={tripActive}
            />

            <View style={[styles.card, { margin: 0, backgroundColor: card }]}>
              <Text style={[styles.title, { color: textPrimary, fontSize: 16 }]}>
                Trip Controls ({tripMode})
              </Text>
              {!tripActive && (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {(["PICKUP", "DROP"] as const).map((mode) => (
                    <Pressable
                      key={mode}
                      onPress={() => setTripMode(mode)}
                      style={[
                        styles.modeChip,
                        {
                          backgroundColor: tripMode === mode ? "#7A38E5" : isDark ? "#1E293B" : "#F1F5F9",
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "700",
                          color: tripMode === mode ? "#FFFFFF" : textPrimary,
                        }}
                      >
                        {mode}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
              {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
              <Pressable
                onPress={() => void handleToggleTrip()}
                disabled={loading}
                style={[styles.primaryBtn, { backgroundColor: tripActive ? "#E11D48" : "#059669" }]}
              >
                <Text style={styles.primaryBtnText}>
                  {tripActive ? "End Bus Trip & Stop GPS" : "Start Bus Trip & Share Live GPS"}
                </Text>
              </Pressable>
            </View>
          </>
        )}

        {activeTab === "history" && (
          <View style={[styles.card, { margin: 0, backgroundColor: card }]}>
            <Text style={[styles.title, { color: textPrimary, fontSize: 16 }]}>
              Trip History ({recentTrips.length})
            </Text>
            {recentTrips.length === 0 ? (
              <Text style={{ fontSize: 12, color: textMuted }}>No recorded trips yet.</Text>
            ) : (
              recentTrips.map((t) => (
                <View key={t.id} style={styles.tripRow}>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: textPrimary }}>
                    {t.routeName} ({t.tripMode})
                  </Text>
                  <Text style={{ fontSize: 11, color: textMuted }}>
                    {t.status} · {new Date(t.startedAt).toLocaleString()}
                  </Text>
                </View>
              ))
            )}
          </View>
        )}

        {activeTab === "sos" && (
          <View style={[styles.card, { margin: 0, backgroundColor: card }]}>
            <Text style={[styles.title, { color: textPrimary, fontSize: 16 }]}>
              Report Breakdown / Emergency
            </Text>
            <TextInput
              value={sosReason}
              onChangeText={setSosReason}
              placeholder="Describe breakdown, flat tire, or traffic delay..."
              placeholderTextColor={textMuted}
              multiline
              style={[styles.input, { color: textPrimary, minHeight: 80 }]}
            />
            <Pressable
              onPress={() => void handleReportIssue()}
              disabled={loading}
              style={[styles.primaryBtn, { backgroundColor: "#E11D48" }]}
            >
              <Text style={styles.primaryBtnText}>Send Emergency / Breakdown Alert</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      <View style={[styles.tabBar, { backgroundColor: card }]}>
        {(
          [
            { id: "route", label: "Route & GPS" },
            { id: "history", label: "Trip History" },
            { id: "sos", label: "Breakdown / SOS" },
          ] as const
        ).map((tab) => (
          <Pressable
            key={tab.id}
            onPress={() => setActiveTab(tab.id)}
            style={styles.tabItem}
          >
            <Text style={[styles.tabLabel, { color: activeTab === tab.id ? "#7A38E5" : textMuted }]}>
              {tab.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center" },
  header: { padding: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  headerSchool: { fontSize: 16, fontWeight: "800" },
  headerMeta: { fontSize: 12, fontWeight: "600", marginTop: 2 },
  sosText: { color: "#E11D48", fontWeight: "700", fontSize: 12 },
  card: { margin: 16, padding: 18, borderRadius: 16, gap: 12 },
  title: { fontSize: 20, fontWeight: "800" },
  input: { borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 10, padding: 12, fontSize: 14 },
  primaryBtn: { backgroundColor: "#7A38E5", borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  primaryBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  errorText: { color: "#E11D48", fontSize: 12, fontWeight: "700" },
  modeChip: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: "center" },
  tripRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: "#E2E8F0", gap: 2 },
  tabBar: { flexDirection: "row", paddingVertical: 12, paddingHorizontal: 8, borderTopWidth: 1, borderTopColor: "#E2E8F0" },
  tabItem: { flex: 1, alignItems: "center", paddingVertical: 4 },
  tabLabel: { fontSize: 12, fontWeight: "700" },
});
