import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { isMobileRtl, type MobileLocale } from "@scholonix/mobile-shared";

interface OnboardingScreenProps {
  locale: MobileLocale;
  onChangeLocale: (locale: MobileLocale) => void;
  onGetStarted: () => void;
  isDark: boolean;
}

export function OnboardingScreen({
  locale,
  onChangeLocale,
  onGetStarted,
  isDark,
}: OnboardingScreenProps) {
  const rtl = isMobileRtl(locale);
  const bg = isDark ? "#0A0F1F" : "#F3F0FF";
  const card = isDark ? "#0F172A" : "#FFFFFF";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";
  const chipBg = isDark ? "#1E293B" : "#EDE9FE";

  return (
    <View style={[styles.root, { backgroundColor: bg, direction: rtl ? "rtl" : "ltr" }]}>
      <View style={styles.topRow}>
        {(["en", "hi", "ar"] as const).map((lang) => (
          <Pressable
            key={lang}
            onPress={() => onChangeLocale(lang)}
            style={[
              styles.langChip,
              { backgroundColor: locale === lang ? "#7A38E5" : chipBg },
            ]}
          >
            <Text
              style={[
                styles.langChipText,
                { color: locale === lang ? "#FFFFFF" : textPrimary },
              ]}
            >
              {lang.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={[styles.heroCard, { backgroundColor: card }]}>
        <View style={styles.logoBadge}>
          <Text style={styles.logoEmoji}>📖✨</Text>
        </View>
        <Text style={[styles.brandTitle, { color: "#7A38E5" }]}>ScholoNix</Text>
        <Text style={[styles.brandSub, { color: textPrimary }]}>
          Student &amp; Parent App
        </Text>

        <View
          style={[
            styles.illustrationBox,
            { backgroundColor: isDark ? "#162038" : "#EEF2FF" },
          ]}
        >
          <Text style={styles.illustrationEmoji}>🎒👩‍🎓👨‍💻</Text>
          <Text style={[styles.illustrationTag, { color: "#4F46E5" }]}>
            Learn · Track · Engage
          </Text>
        </View>

        <Text style={[styles.headline, { color: textPrimary }]}>
          Stay Connected{"\n"}with Your School
        </Text>
        <Text style={[styles.body, { color: textMuted }]}>
          Academics, Attendance, Fees, Notices and More — All in One App.
        </Text>

        <View style={styles.dotsRow}>
          <View style={[styles.dot, styles.dotActive]} />
          <View style={[styles.dot, { backgroundColor: isDark ? "#334155" : "#CBD5E1" }]} />
          <View style={[styles.dot, { backgroundColor: isDark ? "#334155" : "#CBD5E1" }]} />
        </View>
      </View>

      <Pressable onPress={onGetStarted} style={styles.ctaButton}>
        <Text style={styles.ctaText}>Get Started  →</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "space-between", padding: 20, paddingBottom: 28 },
  topRow: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 6 },
  langChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  langChipText: { fontSize: 11, fontWeight: "800" },
  heroCard: {
    borderRadius: 28,
    padding: 24,
    alignItems: "center",
    gap: 10,
    shadowColor: "#7A38E5",
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 3,
  },
  logoBadge: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: "#7A38E5",
    alignItems: "center",
    justifyContent: "center",
  },
  logoEmoji: { fontSize: 24 },
  brandTitle: { fontSize: 28, fontWeight: "900", letterSpacing: -0.6 },
  brandSub: { fontSize: 13.5, fontWeight: "700", marginTop: -4 },
  illustrationBox: {
    width: "100%",
    borderRadius: 20,
    paddingVertical: 28,
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 8,
    gap: 8,
  },
  illustrationEmoji: { fontSize: 40 },
  illustrationTag: { fontSize: 12, fontWeight: "800", letterSpacing: 0.5 },
  headline: { fontSize: 20, fontWeight: "900", textAlign: "center", lineHeight: 26 },
  body: { fontSize: 13, lineHeight: 19, textAlign: "center" },
  dotsRow: { flexDirection: "row", gap: 6, marginTop: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  dotActive: { width: 22, backgroundColor: "#7A38E5" },
  ctaButton: {
    backgroundColor: "#6366F1",
    borderRadius: 24,
    paddingVertical: 16,
    alignItems: "center",
    shadowColor: "#6366F1",
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 4,
  },
  ctaText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
});
