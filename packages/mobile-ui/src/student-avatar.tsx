import React, { useEffect, useState } from "react";
import { Image, StyleSheet, Text, type ImageStyle, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { resolveValidMediaUrl } from "@scholonix/mobile-shared";

export interface StudentAvatarProps {
  photoUrl?: string | null;
  name: string;
  size: number;
  gradientColors?: readonly [string, string, ...string[]];
  imageStyle?: StyleProp<ImageStyle>;
  fallbackStyle?: StyleProp<ViewStyle>;
  initialsStyle?: StyleProp<TextStyle>;
}

function getAvatarInitials(name: string): string {
  const clean = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] ?? "")
    .join("")
    .toUpperCase();
  return clean || "S";
}

/**
 * Renders a student's profile photo when valid/unexpired, falling back to an
 * accessible initials gradient pill if the URL is missing, expired, or errors.
 */
export function StudentAvatar({
  photoUrl,
  name,
  size,
  gradientColors = ["#813BFF", "#1535D9"],
  imageStyle,
  fallbackStyle,
  initialsStyle,
}: StudentAvatarProps) {
  const validUrl = resolveValidMediaUrl(photoUrl);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  useEffect(() => {
    setFailedUrl(null);
  }, [validUrl]);

  const radiusStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
  };

  if (validUrl && failedUrl !== validUrl) {
    return (
      <Image
        source={{ uri: validUrl }}
        alt={name}
        onError={() => setFailedUrl(validUrl)}
        style={[styles.baseImage, radiusStyle, imageStyle]}
      />
    );
  }

  return (
    <LinearGradient
      colors={gradientColors}
      style={[styles.baseFallback, radiusStyle, fallbackStyle]}
    >
      <Text style={[styles.baseInitials, { fontSize: Math.round(size * 0.34) }, initialsStyle]}>
        {getAvatarInitials(name)}
      </Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  baseImage: {
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  baseFallback: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  baseInitials: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
});
