import React, { useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  Camera,
  FileText,
  Image as ImageIcon,
  Languages,
  Lock,
  Mic,
  Paperclip,
  Send,
  Smile,
  Square,
  X,
} from "lucide-react-native";
import {
  DEFAULT_CHAT_KEYBOARD_LANG,
  resolveChatKeyboardLanguage,
  type ChatKeyboardLangCode,
  type CommsParticipantDTO,
} from "@scholonix/comms-contracts";
import type { CommsMediaPickKind } from "../media-picker";
import { AttachmentPreview } from "./AttachmentPreview";
import { LanguageKeyboardBar } from "./LanguageKeyboardBar";
import type { MessagingPalette } from "./theme";
import { formatRoleLabel, getInitials, type PendingAttachment, type UiMessage } from "./types";

const QUICK_EMOJIS = ["😊", "🙏", "👍", "❤️", "😂", "👏", "✅", "📚"];

export const MessageComposer = React.memo(function MessageComposer({
  draft,
  onChangeText,
  replyTo,
  onClearReply,
  pendingAttachments,
  onRemoveAttachment,
  recording,
  locked,
  disabled,
  canAttach,
  canVoiceNote,
  bottomInset,
  palette,
  keyboardLang = DEFAULT_CHAT_KEYBOARD_LANG,
  onChangeKeyboardLang,
  mentionSuggestions = [],
  onSelectMention,
  onSend,
  onPickMedia,
  onToggleVoiceRecording,
}: {
  draft: string;
  onChangeText: (text: string) => void;
  replyTo: UiMessage | null;
  onClearReply: () => void;
  pendingAttachments: PendingAttachment[];
  onRemoveAttachment: (id: string) => void;
  recording: boolean;
  locked: boolean;
  disabled: boolean;
  canAttach: boolean;
  canVoiceNote: boolean;
  bottomInset: number;
  palette: MessagingPalette;
  keyboardLang?: ChatKeyboardLangCode;
  onChangeKeyboardLang?: (lang: ChatKeyboardLangCode) => void;
  mentionSuggestions?: CommsParticipantDTO[];
  onSelectMention?: (participant: CommsParticipantDTO) => void;
  onSend: () => void;
  onPickMedia: (kind: CommsMediaPickKind) => void;
  onToggleVoiceRecording: () => void;
}) {
  const [showEmoji, setShowEmoji] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showLanguageBar, setShowLanguageBar] = useState(false);
  const activeLang = resolveChatKeyboardLanguage(keyboardLang);

  const hasReadyAttachment = pendingAttachments.some((a) => !a.uploading && !a.error && a.attachmentId);
  const isUploading = pendingAttachments.some((a) => a.uploading);
  const showSend = draft.trim().length > 0 || hasReadyAttachment;

  if (locked) {
    return (
      <View
        style={[
          styles.lockedBar,
          {
            backgroundColor: palette.surface,
            borderTopColor: palette.divider,
            paddingBottom: Math.max(bottomInset, 10),
          },
        ]}
      >
        <Lock size={14} color={palette.textMuted} />
        <Text style={[styles.lockedText, { color: palette.textMuted }]}>
          This conversation is read-only.
        </Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: palette.headerBg,
          borderTopColor: palette.divider,
          paddingBottom: Math.max(bottomInset, 10),
        },
      ]}
    >
      {replyTo ? (
        <View style={[styles.replyBar, { backgroundColor: palette.inputBg }]}>
          <View style={[styles.replyAccent, { backgroundColor: palette.accent }]} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={[styles.replySender, { color: palette.text }]}>
              Replying to {replyTo.senderName}
            </Text>
            <Text numberOfLines={1} style={[styles.replyBody, { color: palette.textMuted }]}>
              {replyTo.body}
            </Text>
          </View>
          <Pressable onPress={onClearReply} hitSlop={8} accessibilityLabel="Cancel reply">
            <X size={16} color={palette.textMuted} />
          </Pressable>
        </View>
      ) : null}

      <AttachmentPreview
        items={pendingAttachments}
        palette={palette}
        onRemove={onRemoveAttachment}
      />

      {mentionSuggestions.length > 0 && onSelectMention ? (
        <View
          style={[
            styles.mentionList,
            {
              backgroundColor: palette.surface,
              borderTopColor: palette.divider,
            },
          ]}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={{ maxHeight: 190 }}
          >
            {mentionSuggestions.map((p) => (
              <Pressable
                key={p.userId}
                onPress={() => onSelectMention(p)}
                accessibilityLabel={`Mention ${p.userName}`}
                style={({ pressed }) => [
                  styles.mentionItem,
                  {
                    borderBottomColor: palette.divider,
                    backgroundColor: pressed ? palette.inputBg : "transparent",
                  },
                ]}
              >
                <View style={[styles.mentionAvatar, { backgroundColor: palette.avatarBg }]}>
                  <Text style={[styles.mentionAvatarText, { color: palette.avatarText }]}>
                    {getInitials(p.userName)}
                  </Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={[styles.mentionName, { color: palette.text }]}>
                    {p.userName}
                  </Text>
                  <Text numberOfLines={1} style={[styles.mentionSub, { color: palette.textMuted }]}>
                    @{p.username} • {formatRoleLabel(p.role)}
                  </Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {showLanguageBar && onChangeKeyboardLang ? (
        <LanguageKeyboardBar
          langCode={activeLang.code}
          draft={draft}
          palette={palette}
          onSelectLang={onChangeKeyboardLang}
          onChangeDraft={onChangeText}
        />
      ) : null}

      {showEmoji ? (
        <View style={[styles.emojiBar, { borderTopColor: palette.divider }]}>
          {QUICK_EMOJIS.map((emoji) => (
            <Pressable
              key={emoji}
              onPress={() => onChangeText(`${draft}${emoji}`)}
              style={styles.emojiBtn}
            >
              <Text style={{ fontSize: 22 }}>{emoji}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {showAttachMenu && canAttach ? (
        <View style={[styles.attachRow, { borderTopColor: palette.divider }]}>
          <Pressable
            onPress={() => {
              setShowAttachMenu(false);
              onPickMedia("PHOTO");
            }}
            style={[styles.attachBtn, { backgroundColor: palette.inputBg }]}
          >
            <ImageIcon size={18} color={palette.accent} />
            <Text style={[styles.attachLabel, { color: palette.text }]}>Photo</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setShowAttachMenu(false);
              onPickMedia("CAMERA");
            }}
            style={[styles.attachBtn, { backgroundColor: palette.inputBg }]}
          >
            <Camera size={18} color={palette.accent} />
            <Text style={[styles.attachLabel, { color: palette.text }]}>Camera</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setShowAttachMenu(false);
              onPickMedia("DOCUMENT");
            }}
            style={[styles.attachBtn, { backgroundColor: palette.inputBg }]}
          >
            <FileText size={18} color={palette.accent} />
            <Text style={[styles.attachLabel, { color: palette.text }]}>PDF / Doc</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.bar}>
        <View
          style={[
            styles.pill,
            {
              backgroundColor: palette.inputBg,
              borderColor: palette.border,
              borderWidth: StyleSheet.hairlineWidth,
            },
          ]}
        >
          {canAttach ? (
            <Pressable
              onPress={() => {
                setShowEmoji(false);
                setShowAttachMenu((v) => !v);
              }}
              hitSlop={8}
              accessibilityLabel="Attach file"
              style={styles.innerIconBtn}
            >
              <Paperclip size={19} color={showAttachMenu ? palette.accent : palette.iconColor} />
            </Pressable>
          ) : null}

          <TextInput
            value={draft}
            onChangeText={onChangeText}
            placeholder={
              recording ? "Recording voice note..." : activeLang.placeholder
            }
            placeholderTextColor={palette.textMuted}
            multiline
            editable={!disabled && !recording}
            blurOnSubmit={false}
            onKeyPress={(e) => {
              if (Platform.OS === "web") {
                const keyEv = e.nativeEvent as unknown as { key?: string; shiftKey?: boolean };
                if (keyEv.key === "Enter" && !keyEv.shiftKey) {
                  (e as unknown as { preventDefault?: () => void }).preventDefault?.();
                  if (showSend && !isUploading) onSend();
                }
              }
            }}
            style={[
              styles.input,
              {
                color: palette.text,
                textAlign: activeLang.dir === "rtl" ? "right" : "left",
                writingDirection: activeLang.dir,
              },
            ]}
          />

          {onChangeKeyboardLang ? (
            <Pressable
              onPress={() => {
                setShowAttachMenu(false);
                setShowEmoji(false);
                setShowLanguageBar((v) => !v);
              }}
              hitSlop={8}
              accessibilityLabel={`Typing language (${activeLang.label})`}
              style={styles.innerIconBtn}
            >
              <Languages
                size={18}
                color={
                  showLanguageBar || activeLang.code !== DEFAULT_CHAT_KEYBOARD_LANG
                    ? palette.accent
                    : palette.iconColor
                }
              />
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => {
              setShowAttachMenu(false);
              setShowLanguageBar(false);
              setShowEmoji((v) => !v);
            }}
            hitSlop={8}
            accessibilityLabel="Emoji"
            style={styles.innerIconBtn}
          >
            <Smile size={19} color={showEmoji ? palette.accent : palette.iconColor} />
          </Pressable>
        </View>

        {showSend ? (
          <Pressable
            onPress={onSend}
            disabled={disabled || isUploading}
            accessibilityLabel="Send message"
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: palette.sentBubble,
                opacity: disabled || isUploading ? 0.55 : pressed ? 0.85 : 1,
              },
            ]}
          >
            <Send size={18} color="#FFFFFF" />
          </Pressable>
        ) : canVoiceNote ? (
          <Pressable
            onPress={onToggleVoiceRecording}
            disabled={disabled}
            accessibilityLabel={recording ? "Stop recording" : "Record voice note"}
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: recording ? palette.danger : palette.inputBg,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            {recording ? (
              <Square size={15} color="#FFFFFF" fill="#FFFFFF" />
            ) : (
              <Mic size={19} color={palette.iconColor} />
            )}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    borderTopWidth: StyleSheet.hairlineWidth,
    shadowColor: "#0F172A",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: -2 },
    elevation: 4,
  },
  lockedBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingTop: 14,
    paddingHorizontal: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  lockedText: {
    fontSize: 13,
    fontWeight: "500",
  },
  replyBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  replyAccent: {
    width: 3,
    height: 28,
    borderRadius: 2,
  },
  replySender: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  replyBody: {
    fontSize: 12,
  },
  emojiBar: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  emojiBtn: {
    padding: 4,
  },
  attachRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  attachBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderRadius: 12,
    paddingVertical: 10,
  },
  attachLabel: {
    fontSize: 13,
    fontWeight: "600",
  },
  bar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  pill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-end",
    borderRadius: 22,
    paddingHorizontal: 8,
    paddingVertical: Platform.OS === "ios" ? 7 : 4,
    minHeight: 42,
    gap: 4,
  },
  innerIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
    maxHeight: 110,
    paddingTop: Platform.OS === "ios" ? 6 : 6,
    paddingBottom: Platform.OS === "ios" ? 6 : 6,
    paddingHorizontal: 2,
    margin: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    ...(Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as object) : {}),
  },
  actionBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  mentionList: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  mentionItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  mentionAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  mentionAvatarText: {
    fontSize: 11,
    fontWeight: "700",
  },
  mentionName: {
    fontSize: 13.5,
    fontWeight: "600",
  },
  mentionSub: {
    fontSize: 11.5,
  },
});
