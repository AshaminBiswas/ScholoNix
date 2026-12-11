import React from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";

/**
 * Stitch Gradient Mobile Design System tokens extracted from stitch_gradient_mobile_app_design.
 * Supports full Light & Dark mode parity with 4px -> 8px -> 16px spacing rules.
 */
export const STITCH_COLORS = {
  bgDeep: "#0F0C29",
  gradientStart: "#6D28D9",
  gradientMid: "#2563EB",
  gradientEnd: "#0E7490",
  cardGradStart: "#E9D5FF",
  cardGradMid: "#C7D2FE",
  cardGradEnd: "#BAE6FD",
  neonPurple: "#9D4DFF",
  neonCyan: "#22D3EE",
  neonPink: "#F472B6",
  skyAccent: "#0284C7",
  skyContainer: "#E0F2FE",
  emeraldAccent: "#047857",
  emeraldContainer: "#D1FAE5",
  amberAccent: "#C2410C",
  amberContainer: "#FFEDD5",
  roseAccent: "#BE123C",
  roseContainer: "#FFE4E6",
} as const;

export const STITCH_GRADIENTS = {
  hero: [
    STITCH_COLORS.bgDeep,
    STITCH_COLORS.gradientStart,
    STITCH_COLORS.gradientMid,
  ] as const,
  cta: [
    STITCH_COLORS.gradientStart,
    STITCH_COLORS.gradientMid,
    STITCH_COLORS.gradientEnd,
  ] as const,
  pastelCard: [
    STITCH_COLORS.cardGradStart,
    STITCH_COLORS.cardGradMid,
    STITCH_COLORS.cardGradEnd,
  ] as const,
  darkCard: ["#1D1A24", "#221E28", "#2C2833"] as const,
} as const;

export interface StitchPalette {
  isDark: boolean;
  background: string;
  surface: string;
  surfaceBright: string;
  surfaceContainerLowest: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceContainerHighest: string;
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
  textPrimary: string;
  textMuted: string;
  outline: string;
  border: string;
  cyanBorder: string;
  error: string;
  errorContainer: string;
  emeraldText: string;
  emeraldBg: string;
  amberText: string;
  amberBg: string;
  roseText: string;
  roseBg: string;
  skyText: string;
  skyBg: string;
}

export function getStitchPalette(isDark: boolean): StitchPalette {
  if (isDark) {
    return {
      isDark: true,
      background: "#15121B",
      surface: "#15121B",
      surfaceBright: "#3C3742",
      surfaceContainerLowest: "#100D16",
      surfaceContainerLow: "#1D1A24",
      surfaceContainer: "#221E28",
      surfaceContainerHigh: "#2C2833",
      surfaceContainerHighest: "#37333E",
      primary: "#D3BBFF",
      onPrimary: "#3F008D",
      primaryContainer: "#6D28D9",
      onPrimaryContainer: "#DAC5FF",
      secondary: "#D3BBFF",
      secondaryContainer: "#543A86",
      onSecondaryContainer: "#C7AAFF",
      tertiary: "#7DD3FC",
      tertiaryContainer: "#075985",
      onTertiaryContainer: "#E0F2FE",
      textPrimary: "#E8E0EE",
      textMuted: "#CCC3D7",
      outline: "#958DA1",
      border: "#4A4455",
      cyanBorder: "rgba(34, 211, 238, 0.38)",
      error: "#FFB4AB",
      errorContainer: "#93000A",
      emeraldText: "#6EE7B7",
      emeraldBg: "rgba(4, 120, 87, 0.28)",
      amberText: "#FDBA74",
      amberBg: "rgba(194, 65, 12, 0.28)",
      roseText: "#FDA4AF",
      roseBg: "rgba(190, 18, 60, 0.28)",
      skyText: "#7DD3FC",
      skyBg: "rgba(2, 132, 199, 0.28)",
    };
  }

  return {
    isDark: false,
    background: "#F8FAFC",
    surface: "#F8FAFC",
    surfaceBright: "#FFFFFF",
    surfaceContainerLowest: "#FFFFFF",
    surfaceContainerLow: "#E9D5FF",
    surfaceContainer: "#C7D2FE",
    surfaceContainerHigh: "#E2E8F0",
    surfaceContainerHighest: "#BAE6FD",
    primary: "#6D28D9",
    onPrimary: "#FFFFFF",
    primaryContainer: "#7C3AED",
    onPrimaryContainer: "#FFFFFF",
    secondary: "#2563EB",
    secondaryContainer: "#E9D5FF",
    onSecondaryContainer: "#3B0764",
    tertiary: "#0E7490",
    tertiaryContainer: "#BAE6FD",
    onTertiaryContainer: "#0C4A6E",
    textPrimary: "#0F172A",
    textMuted: "#334155",
    outline: "#64748B",
    border: "#CBD5E1",
    cyanBorder: "rgba(34, 211, 238, 0.45)",
    error: "#DC2626",
    errorContainer: "#FEE2E2",
    emeraldText: "#047857",
    emeraldBg: "#D1FAE5",
    amberText: "#C2410C",
    amberBg: "#FFEDD5",
    roseText: "#BE123C",
    roseBg: "#FFE4E6",
    skyText: "#0284C7",
    skyBg: "#E0F2FE",
  };
}

interface StitchGradientButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function StitchGradientButton({
  label,
  onPress,
  disabled,
  icon,
  style,
}: StitchGradientButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        stitchStyles.ctaWrapper,
        disabled && { opacity: 0.6 },
        pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
        style,
      ]}
    >
      <LinearGradient
        colors={STITCH_GRADIENTS.cta}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={stitchStyles.ctaGradient}
      >
        <Text style={stitchStyles.ctaLabel}>{label}</Text>
        {icon ? <View style={stitchStyles.ctaIcon}>{icon}</View> : null}
      </LinearGradient>
    </Pressable>
  );
}

const stitchStyles = StyleSheet.create({
  ctaWrapper: {
    borderRadius: 9999,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.5)",
    boxShadow: "0px 8px 20px rgba(37, 99, 235, 0.32)",
    elevation: 6,
  },
  ctaGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  ctaLabel: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
  },
  ctaIcon: {
    alignItems: "center",
    justifyContent: "center",
  },
});
