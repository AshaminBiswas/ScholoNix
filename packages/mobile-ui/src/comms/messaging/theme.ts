import {
  CHAT_THEME_LIST,
  DEFAULT_CHAT_THEME_ID,
  getChatThemeDefinition,
  type ChatThemeDefinition,
  type ChatThemeId,
} from "./config/chatThemeRegistry";

export type { ChatThemeDefinition, ChatThemeId };
export { CHAT_THEME_LIST, DEFAULT_CHAT_THEME_ID };

/** Legacy alias kept for any external callers referencing `ChatRoomThemeId`. */
export type ChatRoomThemeId = ChatThemeId;
export const CHAT_ROOM_THEMES = CHAT_THEME_LIST;

export interface MessagingPalette {
  isDark: boolean;
  bg: string;
  headerBg: string;
  surface: string;
  inputBg: string;
  border: string;
  divider: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  sentBubble: string;
  sentBubbleBorder: string;
  sentText: string;
  sentMeta: string;
  receivedBubble: string;
  receivedText: string;
  receivedMeta: string;
  accent: string;
  iconColor: string;
  halo: string;
  datePillBg: string;
  datePillText: string;
  online: string;
  unreadBadge: string;
  danger: string;
  overlay: string;
  avatarBg: string;
  avatarText: string;
  readTick: string;
}

/**
 * Converts a canonical `ChatThemeDefinition` into the flat `MessagingPalette`
 * consumed by ChatHeader, MessageList, MessageBubble, MessageComposer, and overlays.
 */
export function chatThemeToPalette(def: ChatThemeDefinition): MessagingPalette {
  return {
    isDark: def.isDark,
    bg: def.background,
    headerBg: def.headerBackground,
    surface: def.surface,
    inputBg: def.inputBackground,
    border: def.border,
    divider: def.divider,
    text: def.primaryText,
    textSecondary: def.secondaryText,
    textMuted: def.secondaryText,
    sentBubble: def.outgoingBubble,
    sentBubbleBorder: def.isDark ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.22)",
    sentText: "#FFFFFF",
    sentMeta: def.sentMeta,
    receivedBubble: def.incomingBubble,
    receivedText: def.primaryText,
    receivedMeta: def.secondaryText,
    accent: def.outgoingBubble,
    iconColor: def.iconColor,
    halo: def.isDark ? "rgba(112,64,232,0.16)" : `${def.outgoingBubble}12`,
    datePillBg: def.datePillBg,
    datePillText: def.datePillText,
    online: def.online,
    unreadBadge: def.outgoingBubble,
    danger: def.danger,
    overlay: def.overlay,
    avatarBg: def.avatarBg,
    avatarText: def.avatarText,
    readTick: def.readTick,
  };
}

/**
 * Inbox / outer shell palette synced with the app's Light / Dark mode.
 */
export function getMessagingPalette(mode: "light" | "dark"): MessagingPalette {
  if (mode === "dark") {
    return chatThemeToPalette(getChatThemeDefinition("dark-mode"));
  }
  return chatThemeToPalette(getChatThemeDefinition("classic-light"));
}

/**
 * Resolves a palette strictly from one of the 5 canonical ScholoNix chatroom themes.
 */
export function getChatRoomPalette(
  _mode: "light" | "dark",
  themeId?: string | null,
): MessagingPalette {
  return chatThemeToPalette(getChatThemeDefinition(themeId));
}
