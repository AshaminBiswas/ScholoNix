import React from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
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
});
