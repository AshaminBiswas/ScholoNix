import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { STITCH_GRADIENTS } from "../../theme/stitch-theme";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { campusApiClient } from "../../services/api-client";
import { useCampusAuthStore, type AuthorizedCampusRole } from "../../store/auth-store";

const ROLE_META: Record<
  AuthorizedCampusRole,
  { title: string; subtitle: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  STUDENT: {
    title: "Student Portal",
    subtitle: "Learning, homework, attendance, exams & notices",
    icon: "school-outline",
  },
  PARENT: {
    title: "Parent Portal",
    subtitle: "Linked children, progress, fees & live transport",
    icon: "people-outline",
  },
  TEACHER: {
    title: "Teacher Portal",
    subtitle: "Assigned classes, attendance, homework & marks",
    icon: "book-outline",
  },
};

export default function SelectRoleScreen() {
  const router = useRouter();
  const isDark = useColorScheme() === "dark";
  const { session, authorizedRoles, activeRole, setActiveRole } = useCampusAuthStore();
  const [switching, setSwitching] = useState<AuthorizedCampusRole | null>(null);
  const [error, setError] = useState<string | null>(null);

  const roles: AuthorizedCampusRole[] =
    authorizedRoles.length > 0 ? authorizedRoles : ["STUDENT"];

  async function handleSelectRole(role: AuthorizedCampusRole) {
    setError(null);
    setSwitching(role);
    try {
      await campusApiClient.switchRole(role);
      setActiveRole(role);
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to switch role.");
    } finally {
      setSwitching(null);
    }
  }

  return (
    <LinearGradient
      colors={STITCH_GRADIENTS.hero}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ flex: 1 }}
    >
      <SafeAreaView edges={["top", "bottom", "left", "right"]} style={styles.root}>
        <View style={styles.hero}>
          <Text style={styles.kicker}>{session?.school.name || "ScholoNix Campus"}</Text>
          <Text style={styles.title}>Choose Your Portal</Text>
          <Text style={styles.subtitle}>
            Your account has access to multiple portals. Select which experience to open.
          </Text>
        </View>

        <ScrollView
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
        >
          {error ? (
            <View
              style={[
                styles.errorBox,
                {
                  backgroundColor: isDark ? "#3B111B" : "#FEF2F2",
                  borderColor: isDark ? "#7F1D1D" : "#FECACA",
                },
              ]}
            >
              <Text style={[styles.errorText, { color: isDark ? "#FCA5A5" : "#B91C1C" }]}>
                {error}
              </Text>
            </View>
          ) : null}

          {roles.map((role) => {
            const meta = ROLE_META[role];
            const isCurrent = activeRole === role;
            const busy = switching === role;
            return (
              <Pressable
                key={role}
                onPress={() => void handleSelectRole(role)}
                disabled={Boolean(switching)}
                style={[
                  styles.card,
                  {
                    backgroundColor: isDark ? "#111A2D" : "#FFFFFF",
                    borderColor: isCurrent ? "#A855F7" : isDark ? "#26324A" : "#E2E8F0",
                  },
                  isCurrent && { backgroundColor: isDark ? "#241241" : "#FAF5FF" },
                ]}
              >
                <View style={styles.iconWrap}>
                  <Ionicons name={meta.icon} size={22} color="#7A38E5" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.cardTitle, { color: isDark ? "#F8FAFC" : "#172554" }]}
                  >
                    {meta.title}
                  </Text>
                  <Text
                    style={[
                      styles.cardSubtitle,
                      { color: isDark ? "#CBD5E1" : "#64748B" },
                    ]}
                  >
                    {meta.subtitle}
                  </Text>
                </View>
                {busy ? (
                  <ActivityIndicator color="#7A38E5" />
                ) : (
                  <Ionicons name="chevron-forward" size={20} color="#64748B" />
                )}
              </Pressable>
            );
          })}
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hero: {
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 24,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  kicker: { fontSize: 12, fontWeight: "700", color: "rgba(255,255,255,0.88)" },
  title: { fontSize: 24, fontWeight: "900", color: "#FFFFFF", marginTop: 4 },
  subtitle: {
    fontSize: 13,
    color: "rgba(255,255,255,0.9)",
    marginTop: 6,
    lineHeight: 18,
  },
  list: { padding: 16, gap: 12 },
  errorBox: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  errorText: { color: "#B91C1C", fontSize: 12, fontWeight: "600" },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 16,
  },
  cardActive: {
    borderColor: "#A855F7",
    backgroundColor: "#FAF5FF",
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#F3E8FF",
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { fontSize: 15, fontWeight: "800", color: "#172554" },
  cardSubtitle: { fontSize: 12, color: "#64748B", marginTop: 2 },
});
