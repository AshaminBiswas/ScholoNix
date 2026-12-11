import React, { useEffect, useState } from "react";
import { Image, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";

interface StudentAvatarProps {
  photoUrl?: string | null;
  name?: string | null;
  size?: number;
  apiBaseUrl: string;
  token?: string | null;
  containerStyle?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export function StudentAvatar({
  photoUrl,
  name,
  size = 44,
  apiBaseUrl,
  token,
  containerStyle,
  textStyle,
}: StudentAvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [photoUrl]);

  const initial = (name?.trim() || "S").slice(0, 1).toUpperCase();
  const clean = photoUrl?.trim();

  if (clean && !failed) {
    const isAbsolute = clean.startsWith("http://") || clean.startsWith("https://");
    const uri = isAbsolute ? clean : `${apiBaseUrl.replace(/\/+$/, "")}${clean}`;
    const source =
      !isAbsolute && token
        ? { uri, headers: { Authorization: `Bearer ${token}` } }
        : { uri };

    return (
      <View
        style={[
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            overflow: "hidden",
          },
          containerStyle,
        ]}
      >
        <Image
          source={source}
          style={{ width: "100%", height: "100%" }}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      </View>
    );
  }

  return (
    <View style={containerStyle}>
      <Text style={textStyle}>{initial}</Text>
    </View>
  );
}
