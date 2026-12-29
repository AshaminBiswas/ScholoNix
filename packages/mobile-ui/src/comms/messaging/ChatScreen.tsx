import React from "react";
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Phone, Video } from "lucide-react-native";
import type {
  ChatKeyboardLangCode,
  CommsConversationDTO,
  CommsParticipantDTO,
} from "@scholonix/comms-contracts";
import type { CommsMediaPickKind } from "../media-picker";
import { ChatBackgroundArt } from "./ChatBackgroundArt";
import { ChatHeader } from "./ChatHeader";
import { MessageComposer } from "./MessageComposer";
import { MessageList } from "./MessageList";
import type { ChatThemeId } from "./config/chatThemeRegistry";
import type { MessagingPalette } from "./theme";
import type { PendingAttachment, UiMessage } from "./types";

export const ChatScreen = React.memo(function ChatScreen({
  conversation,
  messages,
  loadingMessages,
  loadingOlderMessages = false,
  hasMoreOlder = false,
  currentUserId,
  firstUnreadMessageId,
  typingName,
  baseUrl,
  authToken,
  draft,
  replyTo,
  pendingAttachments,
  recording,
  showAudioCall,
  showVideoCall,
  canAttach,
  canVoiceNote,
  topInset,
  bottomInset,
  appPalette,
  palette,
  themeId = "classic-light",
  keyboardLang,
  onChangeKeyboardLang,
  mentionSuggestions = [],
  onSelectMention,
  onBack,
  onOpenChatSettings,
  onOpenMembers,
  onOpenThemes,
  onLoadOlder,
  onReply,
  onAudioCall,
  onVideoCall,
  onJoinActiveCall,
  onChangeDraft,
  onSend,
  onClearReply,
  onPickMedia,
  onRemoveAttachment,
  onToggleVoiceRecording,
  onPressFailedMessage,
  onLongPressMessage,
  onOpenAttachment,
  onToggleReaction,
}: {
  conversation: CommsConversationDTO;
  messages: UiMessage[];
  loadingMessages: boolean;
  loadingOlderMessages?: boolean;
  hasMoreOlder?: boolean;
  currentUserId: string;
  firstUnreadMessageId: string | null;
  typingName: string | null;
  baseUrl: string;
  authToken?: string;
  draft: string;
  replyTo: UiMessage | null;
  pendingAttachments: PendingAttachment[];
  recording: boolean;
  showAudioCall: boolean;
  showVideoCall: boolean;
  canAttach: boolean;
  canVoiceNote: boolean;
  topInset: number;
  bottomInset: number;
  /** Matches the active app Light/Dark theme for header, composer, and chrome. */
  appPalette: MessagingPalette;
  /** Applied ONLY to the chat room background canvas, art, and message area. */
  palette: MessagingPalette;
  themeId?: ChatThemeId;
  keyboardLang?: ChatKeyboardLangCode;
  onChangeKeyboardLang?: (lang: ChatKeyboardLangCode) => void;
  mentionSuggestions?: CommsParticipantDTO[];
  onSelectMention?: (participant: CommsParticipantDTO) => void;
  onBack: () => void;
  onOpenChatSettings?: () => void;
  onOpenMembers?: () => void;
  onOpenThemes?: () => void;
  onLoadOlder?: () => void;
  onReply?: (msg: UiMessage) => void;
  onAudioCall: () => void;
  onVideoCall: () => void;
  onJoinActiveCall?: () => void;
  onChangeDraft: (text: string) => void;
  onSend: () => void;
  onClearReply: () => void;
  onPickMedia: (kind: CommsMediaPickKind) => void;
  onRemoveAttachment: (id: string) => void;
  onToggleVoiceRecording: () => void;
  onPressFailedMessage: (msg: UiMessage) => void;
  onLongPressMessage: (msg: UiMessage) => void;
  onOpenAttachment: (url: string, fileName: string) => void;
  onToggleReaction: (msg: UiMessage, emoji: string) => void;
}) {
  const isGroup = conversation.type === "GROUP" || conversation.type === "CLASS";

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: appPalette.bg }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={0}
    >
      <ChatHeader
        conversation={conversation}
        typingName={typingName}
        showAudioCall={showAudioCall}
        showVideoCall={showVideoCall}
        topInset={topInset}
        palette={appPalette}
        onBack={onBack}
        onOpenChatSettings={onOpenChatSettings}
        onOpenMembers={onOpenMembers}
        onOpenThemes={onOpenThemes}
        onAudioCall={onAudioCall}
        onVideoCall={onVideoCall}
      />

      {isGroup && conversation.activeCall && onJoinActiveCall ? (
        <View
          style={[
            styles.liveCallBanner,
            {
              backgroundColor: appPalette.isDark ? "rgba(6, 78, 59, 0.45)" : "#ECFDF5",
              borderBottomColor: appPalette.isDark ? "rgba(16, 185, 129, 0.35)" : "#A7F3D0",
            },
          ]}
        >
          <View style={styles.liveCallInfo}>
            <View style={styles.liveDot} />
            <Text
              numberOfLines={1}
              style={[
                styles.liveCallText,
                { color: appPalette.isDark ? "#A7F3D0" : "#065F46" },
              ]}
            >
              Live {conversation.activeCall.callType === "VIDEO" ? "Video" : "Audio"} Call ·{" "}
              {conversation.activeCall.startedByName}
            </Text>
          </View>
          <Pressable
            onPress={onJoinActiveCall}
            style={({ pressed }) => [styles.joinCallBtn, { opacity: pressed ? 0.85 : 1 }]}
          >
            {conversation.activeCall.callType === "VIDEO" ? (
              <Video size={14} color="#FFFFFF" />
            ) : (
              <Phone size={14} color="#FFFFFF" />
            )}
            <Text style={styles.joinCallBtnText}>Join</Text>
          </Pressable>
        </View>
      ) : null}

      <View
        style={[
          styles.listWrap,
          { backgroundColor: palette.bg },
          Platform.OS === "web" ? ({ contain: "layout style" } as never) : null,
        ]}
      >
        <ChatBackgroundArt themeId={themeId} palette={palette} />
        <MessageList
          roomId={conversation.id}
          messages={messages}
          loading={loadingMessages}
          loadingOlder={loadingOlderMessages}
          hasMoreOlder={hasMoreOlder}
          currentUserId={currentUserId}
          isGroup={isGroup}
          firstUnreadMessageId={firstUnreadMessageId}
          typingName={typingName}
          baseUrl={baseUrl}
          authToken={authToken}
          palette={palette}
          onLoadOlder={onLoadOlder}
          onReply={onReply}
          onPressFailed={onPressFailedMessage}
          onLongPressMessage={onLongPressMessage}
          onOpenAttachment={onOpenAttachment}
          onToggleReaction={onToggleReaction}
        />
      </View>

      <MessageComposer
        draft={draft}
        onChangeText={onChangeDraft}
        replyTo={replyTo}
        onClearReply={onClearReply}
        pendingAttachments={pendingAttachments}
        onRemoveAttachment={onRemoveAttachment}
        recording={recording}
        locked={conversation.isLocked || !conversation.canPost}
        disabled={false}
        canAttach={canAttach}
        canVoiceNote={canVoiceNote}
        bottomInset={bottomInset}
        palette={appPalette}
        keyboardLang={keyboardLang}
        onChangeKeyboardLang={onChangeKeyboardLang}
        mentionSuggestions={mentionSuggestions}
        onSelectMention={onSelectMention}
        onSend={onSend}
        onPickMedia={onPickMedia}
        onToggleVoiceRecording={onToggleVoiceRecording}
      />
    </KeyboardAvoidingView>
  );
});

const styles = StyleSheet.create({
  container: { flex: 1 },
  listWrap: { flex: 1, position: "relative", overflow: "hidden" },
  liveCallBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  liveCallInfo: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minWidth: 0,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#10B981",
  },
  liveCallText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "700",
  },
  joinCallBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    backgroundColor: "#059669",
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  joinCallBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
});
