import React from "react";
import { Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import { Search, X } from "lucide-react-native";
import type { MessagingPalette } from "./theme";

export function ConversationSearch({
  value,
  onChangeText,
  placeholder = "Search",
  palette,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  palette: MessagingPalette;
}) {
  return (
    <View style={[styles.outer, { backgroundColor: palette.bg }]}>
      <View style={[styles.pill, { backgroundColor: palette.inputBg }]}>
        <Search size={17} color={palette.textMuted} strokeWidth={2} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={palette.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel={placeholder}
          style={[styles.input, { color: palette.text }]}
        />
        {value.length > 0 ? (
          <Pressable
            onPress={() => onChangeText("")}
            hitSlop={8}
            accessibilityLabel="Clear search"
          >
            <X size={16} color={palette.textMuted} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 10,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    height: 38,
    paddingHorizontal: 12,
  },
  input: {
    flex: 1,
    fontSize: 15,
    padding: 0,
    margin: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    ...(Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as object) : {}),
  },
});
