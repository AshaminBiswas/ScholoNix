import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import { isMobileRtl, type MobileLocale } from "@scholonix/mobile-shared";
import {
  STITCH_COLORS,
  STITCH_GRADIENTS,
  StitchGradientButton,
} from "../theme/stitch-theme";

interface OnboardingScreenProps {
  locale: MobileLocale;
  onChangeLocale?: (locale: MobileLocale) => void;
  onGetStarted: () => void;
  isDark: boolean;
}

export function OnboardingScreen({
  locale,
  onGetStarted,
}: OnboardingScreenProps) {
  const rtl = isMobileRtl(locale);

  return (
    <LinearGradient
      colors={STITCH_GRADIENTS.hero}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.root, { direction: rtl ? "rtl" : "ltr" }]}
    >
      {/* Brand Lockup */}
      <View style={styles.headerSection}>
        <View style={styles.brandLockup}>
          <Image
            source={require("../../assets/images/scholonix-logo.png")}
            style={styles.emblemImage}
            resizeMode="contain"
            accessibilityLabel="ScholoNix emblem"
          />
          <View style={styles.brandTextGroup}>
            <Text style={styles.brandTitle}>ScholoNix</Text>
            <Text style={styles.brandSub}>Student &amp; Parent App</Text>
          </View>
        </View>
      </View>

      {/* Hero Illustration + Copy + Step Indicator */}
      <View style={styles.heroSection}>
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.illustrationCard}
        >
          <View style={styles.illustrationInner}>
            <View style={styles.heroBadgeRow}>
              <View style={styles.heroIconPill}>
                <MaterialIcons
                  name="school"
                  size={34}
                  color={STITCH_COLORS.gradientStart}
                />
              </View>
              <View style={[styles.heroIconPill, styles.heroIconPillCenter]}>
                <MaterialIcons
                  name="tablet-mac"
                  size={40}
                  color={STITCH_COLORS.gradientMid}
                />
              </View>
              <View style={styles.heroIconPill}>
                <MaterialIcons
                  name="groups"
                  size={34}
                  color={STITCH_COLORS.gradientEnd}
                />
              </View>
            </View>
            <View style={styles.taglinePill}>
              <MaterialIcons
                name="auto-awesome"
                size={14}
                color={STITCH_COLORS.gradientStart}
              />
              <Text style={styles.taglineText}>Learn · Track · Engage</Text>
            </View>
          </View>
        </LinearGradient>

        <View style={styles.copyBlock}>
          <Text style={styles.headline}>Stay Connected with Your School</Text>
          <Text style={styles.body}>All in One App.</Text>
        </View>

        <View
          style={styles.dotsRow}
          accessibilityLabel="Onboarding step 1 of 3"
        >
          <View style={[styles.dot, styles.dotActive]} />
          <View style={styles.dot} />
          <View style={styles.dot} />
        </View>
      </View>

      {/* Primary Gradient CTA */}
      <View style={styles.footerSection}>
        <StitchGradientButton
          label="Get Started"
          onPress={onGetStarted}
          icon={<MaterialIcons name="arrow-forward" size={18} color="#FFFFFF" />}
        />
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: "space-between",
    padding: 16,
    gap: 16,
  },
  headerSection: {
    gap: 12,
    paddingTop: 8,
  },
  brandLockup: {
    alignItems: "center",
    gap: 8,
  },
  emblemImage: {
    width: 68,
    height: 68,
  },
  brandTextGroup: {
    alignItems: "center",
    gap: 4,
  },
  brandTitle: {
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.25,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
    color: "#FFFFFF",
  },
  brandSub: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "500",
    color: "rgba(255, 255, 255, 0.9)",
  },
  heroSection: {
    alignItems: "center",
    gap: 16,
  },
  illustrationCard: {
    width: "100%",
    maxWidth: 320,
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.45)",
    boxShadow: "0px 12px 24px rgba(15, 12, 41, 0.3)",
    elevation: 6,
  },
  illustrationInner: {
    height: 180,
    borderRadius: 16,
    backgroundColor: "rgba(255, 255, 255, 0.65)",
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 16,
  },
  heroBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  heroIconPill: {
    width: 60,
    height: 60,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(109, 40, 217, 0.16)",
  },
  heroIconPillCenter: {
    width: 72,
    height: 72,
    borderRadius: 20,
    borderColor: "rgba(34, 211, 238, 0.55)",
    boxShadow: "0px 6px 14px rgba(37, 99, 235, 0.18)",
  },
  taglinePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: "rgba(109, 40, 217, 0.16)",
  },
  taglineText: {
    fontSize: 12,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
    color: STITCH_COLORS.gradientStart,
  },
  copyBlock: {
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
  },
  headline: {
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.25,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
    color: "#FFFFFF",
    textAlign: "center",
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    color: "rgba(255, 255, 255, 0.9)",
    textAlign: "center",
  },
  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 9999,
    backgroundColor: "rgba(255, 255, 255, 0.4)",
  },
  dotActive: {
    width: 24,
    backgroundColor: STITCH_COLORS.neonCyan,
  },
  footerSection: {
    width: "100%",
    paddingTop: 4,
  },
});
