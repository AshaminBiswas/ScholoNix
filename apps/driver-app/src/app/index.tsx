import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from "react-native";
import {
  createMobileApiClient,
  getDriverTabs,
  MobileApiError,
  tMobile,
  type DriverTabId,
  type MobileSessionPayload,
} from "@scholonix/mobile-shared";

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || "https://scholonix.com";

export default function DriverAppEntry() {
  const isDark = useColorScheme() === "dark";
  const [session, setSession] = useState<MobileSessionPayload | null>(null);
  const [activeTab, setActiveTab] = useState<DriverTabId>("route");
  const [activeTripId, setActiveTripId] = useState<string | null>(null);
  const [tripActive, setTripActive] = useState(false);

  const [schoolSlug, setSchoolSlug] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const api = useMemo(
    () =>
      createMobileApiClient({
        baseUrl: API_BASE_URL,
        getToken: () => session?.token ?? null,
        onUnauthorized: () => {
          setTripActive(false);
          setActiveTripId(null);
          setSession(null);
        },
      }),
    [session?.token],
  );

  const handleToggleTrip = async () => {
    if (!session) return;
    try {
      if (!tripActive) {
        const started = await api.request<{ trip: { id: string } }>("/api/school/transport/live", {
          method: "POST",
          body: JSON.stringify({
            action: "START_TRIP",
            routeId: "default-route",
            routeName: "Assigned Morning Route",
            vehicleId: "bus-1",
            tripMode: "PICKUP",
          }),
        });
        setActiveTripId(started.trip.id);
        setTripActive(true);
      } else if (activeTripId) {
        await api.request("/api/school/transport/live", {
          method: "POST",
          body: JSON.stringify({ action: "END_TRIP", tripId: activeTripId }),
        });
        setTripActive(false);
        setActiveTripId(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof MobileApiError ? err.message : "Failed to update trip state.");
    }
  };

  const tabs = useMemo(() => getDriverTabs(), []);
  const bg = isDark ? "#0A0F1F" : "#F8FAFC";
  const card = isDark ? "#0F172A" : "#FFFFFF";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const handleSignIn = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const nextSession = await api.login({
        identifier: identifier.trim(),
        password,
        schoolSlug: schoolSlug.trim() || undefined,
        appSurface: "driver",
      });
      setSession(nextSession);
    } catch (err) {
      setErrorMsg(err instanceof MobileApiError ? err.message : "Driver login failed.");
    } finally {
      setLoading(false);
    }
  };

  if (!session) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
        <View style={[styles.card, { backgroundColor: card }]}>
          <Text style={[styles.title, { color: textPrimary }]}>
            {tMobile("en", "app.driverTitle")}
          </Text>
          <TextInput
            value={schoolSlug}
            onChangeText={setSchoolSlug}
            placeholder={tMobile("en", "auth.schoolSlug")}
            placeholderTextColor={textMuted}
            autoCapitalize="none"
            style={[styles.input, { color: textPrimary }]}
          />
          <TextInput
            value={identifier}
            onChangeText={setIdentifier}
            placeholder={tMobile("en", "auth.identifier")}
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
          <Pressable onPress={handleSignIn} disabled={loading} style={styles.primaryBtn}>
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
    <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
      <View style={[styles.header, { backgroundColor: card }]}>
        <View>
          <Text style={[styles.headerSchool, { color: textPrimary }]}>{session.school.name}</Text>
          <Text style={[styles.headerMeta, { color: textMuted }]}>
            Driver: {session.user.name} · GPS {tripActive ? "ACTIVE (10-15s)" : "IDLE"}
          </Text>
        </View>
        <Pressable
          onPress={() =>
            void api.logout().finally(() => {
              setTripActive(false);
              setSession(null);
            })
          }
        >
          <Text style={styles.sosText}>Sign Out</Text>
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: card, flex: 1 }]}>
        <Text style={[styles.title, { color: textPrimary }]}>
          {tMobile("en", tabs.find((t) => t.id === activeTab)?.labelKey ?? "driver.route")}
        </Text>
        <Pressable
          onPress={() => void handleToggleTrip()}
          style={[styles.primaryBtn, { backgroundColor: tripActive ? "#E11D48" : "#059669" }]}
        >
          <Text style={styles.primaryBtnText}>
            {tripActive ? "End Bus Trip & Stop GPS" : "Start Bus Trip & Share Live GPS"}
          </Text>
        </Pressable>
      </View>

      <View style={[styles.tabBar, { backgroundColor: card }]}>
        {tabs.map((tab) => (
          <Pressable
            key={tab.id}
            onPress={() => setActiveTab(tab.id)}
            style={styles.tabItem}
          >
            <Text style={[styles.tabLabel, { color: activeTab === tab.id ? "#5B35F5" : textMuted }]}>
              {tMobile("en", tab.labelKey)}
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
  card: { margin: 16, padding: 20, borderRadius: 16, gap: 12 },
  title: { fontSize: 20, fontWeight: "800" },
  input: { borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 10, padding: 12, fontSize: 14 },
  primaryBtn: { backgroundColor: "#5B35F5", borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  primaryBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  errorText: { color: "#E11D48", fontSize: 12, fontWeight: "700" },
  tabBar: { flexDirection: "row", paddingVertical: 10, paddingHorizontal: 8, borderTopWidth: 1, borderTopColor: "#E2E8F0" },
  tabItem: { flex: 1, alignItems: "center", paddingVertical: 4 },
  tabLabel: { fontSize: 11, fontWeight: "700" },
});
