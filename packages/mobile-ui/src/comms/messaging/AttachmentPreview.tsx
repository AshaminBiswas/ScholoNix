import React from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { AlertCircle, FileText, Mic, X } from "lucide-react-native";
import type { MessagingPalette } from "./theme";
import type { PendingAttachment } from "./types";

export function AttachmentPreview({
  items,
  palette,
  onRemove,
}: {
  items: PendingAttachment[];
  palette: MessagingPalette;
  onRemove: (id: string) => void;
}) {
  if (items.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      style={[styles.wrap, { borderTopColor: palette.divider, backgroundColor: palette.surface }]}
    >
      {items.map((item) => (
        <View
          key={item.id}
          style={[
            styles.chip,
            {
              backgroundColor: palette.inputBg,
              borderColor: item.error ? palette.danger : palette.border,
            },
          ]}
        >
          {item.localPreviewUri && item.messageType === "IMAGE" ? (
            <Image source={{ uri: item.localPreviewUri }} style={styles.thumb} />
          ) : (
            <View style={[styles.iconBox, { backgroundColor: palette.avatarBg }]}>
              {item.error ? (
                <AlertCircle size={16} color={palette.danger} />
              ) : item.messageType === "AUDIO" ? (
                <Mic size={16} color={palette.accent} />
              ) : (
                <FileText size={16} color={palette.accent} />
              )}
            </View>
          )}
          <View style={styles.meta}>
            <Text numberOfLines={1} style={[styles.name, { color: palette.text }]}>
              {item.fileName}
            </Text>
            <Text style={[styles.status, { color: item.error ? palette.danger : palette.textMuted }]}>
              {item.error ? item.error : item.uploading ? "Uploading..." : "Ready to send"}
            </Text>
          </View>
          {item.uploading ? (
            <ActivityIndicator size="small" color={palette.accent} />
          ) : (
            <Pressable
              onPress={() => onRemove(item.id)}
              accessibilityLabel={`Remove ${item.fileName}`}
              hitSlop={8}
              style={styles.removeBtn}
            >
              <X size={15} color={palette.textMuted} />
            </Pressable>
          )}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    maxHeight: 74,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    maxWidth: 230,
    borderRadius: 14,
    borderWidth: 1,
    paddingLeft: 6,
    paddingRight: 8,
    paddingVertical: 6,
  },
  thumb: {
    width: 36,
    height: 36,
    borderRadius: 8,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  meta: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontSize: 12,
    fontWeight: "600",
  },
  status: {
    fontSize: 10.5,
    marginTop: 1,
  },
  removeBtn: {
    padding: 2,
  },
});
