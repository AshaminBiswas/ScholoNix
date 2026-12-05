import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from "react-native";
import {
  createMobileApiClient,
  getCampusTabsForRole,
  isMobileRtl,
  MobileApiError,
  tMobile,
  type CampusTabId,
  type MobileLocale,
  type MobileSessionPayload,
} from "@scholonix/mobile-shared";

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || "https://scholonix.com";

export default function CampusAppEntry() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const [locale, setLocale] = useState<MobileLocale>("en");
  const [session, setSession] = useState<MobileSessionPayload | null>(null);
  const [activeTab, setActiveTab] = useState<CampusTabId>("home");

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
        onUnauthorized: () => setSession(null),
      }),
    [session?.token],
  );

  const tabs = useMemo(
    () => (session ? getCampusTabsForRole(session.user.role, session.entitlements) : []),
    [session],
  );

  const rtl = isMobileRtl(locale);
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
        appSurface: "campus",
      });
      setSession(nextSession);
      setActiveTab("home");
    } catch (err) {
      setErrorMsg(
        err instanceof MobileApiError ? err.message : "Unable to connect to school workspace.",
      );
    } finally {
      setLoading(false);
    }
  };

  if (!session) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
        <View style={[styles.card, { backgroundColor: card, direction: rtl ? "rtl" : "ltr" }]}>
          <Text style={[styles.title, { color: textPrimary }]}>
            {tMobile(locale, "app.campusTitle")}
          </Text>
          <View style={styles.langRow}>
            {(["en", "hi", "ar"] as const).map((lang) => (
              <Pressable
                key={lang}
                onPress={() => setLocale(lang)}
                style={[styles.langBtn, locale === lang && styles.langBtnActive]}
              >
                <Text style={styles.langBtnText}>{lang.toUpperCase()}</Text>
              </Pressable>
            ))}
          </View>

          <TextInput
            value={schoolSlug}
            onChangeText={setSchoolSlug}
            placeholder={tMobile(locale, "auth.schoolSlug")}
            placeholderTextColor={textMuted}
            autoCapitalize="none"
            style={[styles.input, { color: textPrimary }]}
          />
          <TextInput
            value={identifier}
            onChangeText={setIdentifier}
            placeholder={tMobile(locale, "auth.identifier")}
            placeholderTextColor={textMuted}
            autoCapitalize="none"
            style={[styles.input, { color: textPrimary }]}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder={tMobile(locale, "auth.password")}
            placeholderTextColor={textMuted}
            secureTextEntry
            style={[styles.input, { color: textPrimary }]}
          />

          {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

          <Pressable onPress={handleSignIn} disabled={loading} style={styles.primaryBtn}>
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>{tMobile(locale, "auth.signIn")}</Text>
            )}
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const currentTab = tabs.find((t) => t.id === activeTab) ?? tabs[0];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
      <View style={[styles.header, { backgroundColor: card }]}>
        <View>
          <Text style={[styles.headerSchool, { color: textPrimary }]}>{session.school.name}</Text>
          <Text style={[styles.headerMeta, { color: textMuted }]}>
            {session.user.name} · {session.user.role} · {session.entitlements.planName}
          </Text>
        </View>
        <Pressable onPress={() => void api.logout().finally(() => setSession(null))}>
          <Text style={styles.signOutText}>Sign Out</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <View style={[styles.card, { backgroundColor: card }]}>
          {currentTab && !currentTab.enabled ? (
            <Text style={[styles.errorText, { textAlign: "center" }]}>
              {tMobile(locale, "entitlement.locked")}
            </Text>
          ) : (
            <Text style={[styles.title, { color: textPrimary }]}>
              {tMobile(locale, currentTab?.labelKey ?? "tabs.home")}
            </Text>
          )}
        </View>
      </ScrollView>

      <View style={[styles.tabBar, { backgroundColor: card }]}>
        {tabs.map((tab) => (
          <Pressable
            key={tab.id}
            onPress={() => setActiveTab(tab.id)}
            style={styles.tabItem}
          >
            <Text
              style={[
                styles.tabLabel,
                { color: activeTab === tab.id ? "#5B35F5" : textMuted, opacity: tab.enabled ? 1 : 0.45 },
              ]}
            >
              {tMobile(locale, tab.labelKey)}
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
  signOutText: { color: "#E11D48", fontWeight: "700", fontSize: 12 },
  body: { padding: 16, flexGrow: 1 },
  card: { margin: 16, padding: 20, borderRadius: 16, gap: 12 },
  title: { fontSize: 20, fontWeight: "800" },
  langRow: { flexDirection: "row", gap: 8 },
  langBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: "#E2E8F0" },
  langBtnActive: { backgroundColor: "#5B35F5" },
  langBtnText: { fontSize: 11, fontWeight: "700", color: "#0F172A" },
  input: { borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 10, padding: 12, fontSize: 14 },
  primaryBtn: { backgroundColor: "#5B35F5", borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  primaryBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  errorText: { color: "#E11D48", fontSize: 12, fontWeight: "700" },
  tabBar: { flexDirection: "row", paddingVertical: 10, paddingHorizontal: 8, borderTopWidth: 1, borderTopColor: "#E2E8F0" },
  tabItem: { flex: 1, alignItems: "center", paddingVertical: 4 },
  tabLabel: { fontSize: 11, fontWeight: "700" },
});
