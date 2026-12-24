import React from "react";
import { Linking, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Camera, Mic, Settings, ShieldCheck } from "lucide-react-native";
import type { MessagingPalette } from "./theme";

/**
 * Explicit user consent modal displayed BEFORE initiating or accepting an audio/video call
 * when Microphone (or Camera for video) permission is not yet granted.
 */
export function CallConsentModal({
  visible,
  callType,
  blocked,
  busy,
  palette,
  onAllow,
  onCancel,
}: {
  visible: boolean;
  callType: "AUDIO" | "VIDEO";
  blocked: boolean;
  busy: boolean;
  palette: MessagingPalette;
  onAllow: () => void;
  onCancel: () => void;
}) {
  const isVideo = callType === "VIDEO";

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable
        onPress={onCancel}
        style={[styles.backdrop, { backgroundColor: palette.overlay }]}
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.card,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
          ]}
        >
          <View style={styles.iconCluster}>
            <View style={[styles.iconCircle, { backgroundColor: palette.avatarBg }]}>
              <Mic size={22} color={palette.accent} strokeWidth={2.2} />
            </View>
            {isVideo ? (
              <View style={[styles.iconCircle, { backgroundColor: palette.avatarBg }]}>
                <Camera size={22} color={palette.accent} strokeWidth={2.2} />
              </View>
            ) : null}
          </View>

          <Text style={[styles.title, { color: palette.text }]}>
            {isVideo ? "Allow Microphone & Camera" : "Allow Microphone Access"}
          </Text>

          <Text style={[styles.body, { color: palette.textSecondary }]}>
            {blocked
              ? isVideo
                ? "Microphone or camera permission is blocked in your device settings. Open Settings to allow real-time video calls."
                : "Microphone permission is blocked in your device settings. Open Settings to allow real-time voice calls."
              : isVideo
                ? "To speak and share video in real time on this call, ScholoNix needs your consent to access the microphone and camera."
                : "To speak and hear clearly in real time on this call, ScholoNix needs your consent to access the microphone."}
          </Text>

          <View style={[styles.privacyNote, { backgroundColor: palette.inputBg }]}>
            <ShieldCheck size={16} color={palette.online} />
            <Text style={[styles.privacyText, { color: palette.textMuted }]}>
              Used only while you are actively in a call. You can mute or turn off your camera anytime.
            </Text>
          </View>

          <View style={styles.actions}>
            <Pressable
              onPress={onCancel}
              accessibilityRole="button"
              accessibilityLabel="Cancel call permission"
              style={[
                styles.secondaryBtn,
                { backgroundColor: palette.inputBg, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.secondaryText, { color: palette.text }]}>Not now</Text>
            </Pressable>

            {blocked ? (
              <Pressable
                onPress={() => {
                  onCancel();
                  void Linking.openSettings().catch(() => {});
                }}
                accessibilityRole="button"
                accessibilityLabel="Open device settings"
                style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
              >
                <Settings size={15} color="#FFFFFF" />
                <Text style={styles.primaryText}>Open Settings</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={onAllow}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel="Allow and continue"
                style={[
                  styles.primaryBtn,
                  { backgroundColor: palette.accent, opacity: busy ? 0.65 : 1 },
                ]}
              >
                <Text style={styles.primaryText}>
                  {busy ? "Requesting..." : "Allow & Continue"}
                </Text>
              </Pressable>
            )}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 22,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingVertical: 22,
    gap: 12,
    shadowColor: "#0F172A",
    shadowOpacity: 0.22,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 24,
    elevation: 12,
  },
  iconCluster: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  iconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  body: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  privacyNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  privacyText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16.5,
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 6,
  },
  secondaryBtn: {
    flex: 1,
    borderRadius: 13,
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryText: {
    fontSize: 14,
    fontWeight: "600",
  },
  primaryBtn: {
    flex: 1.35,
    flexDirection: "row",
    gap: 6,
    borderRadius: 13,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
});
