import type {
  CommsConversationDTO,
  CommsIceServerDTO,
  CommsMessageDTO,
  CommsRtcProvider,
} from "@scholonix/comms-contracts";

export type LocalDeliveryState = "SENDING" | "FAILED";

export type UiMessage = CommsMessageDTO & {
  _localState?: LocalDeliveryState;
};

export interface CommsContactItem {
  userId: string;
  name: string;
  role: string;
  subtitle: string;
  avatarUrl?: string | null;
}

export interface PendingAttachment {
  id: string;
  attachmentId?: string;
  fileName: string;
  messageType: CommsMessageDTO["messageType"];
  downloadUrl?: string;
  localPreviewUri?: string;
  fileSizeBytes?: number;
  mimeType?: string;
  storageProvider?: string;
  uploading: boolean;
  error?: string;
}

export interface ActiveCallState {
  callId: string;
  roomId: string;
  peerUserId: string;
  peerName: string;
  callType: "AUDIO" | "VIDEO";
  phase: "RINGING" | "CONNECTING" | "CONNECTED";
  rtcProvider?: CommsRtcProvider;
  meetingId: string;
  authToken: string;
  iceServers?: CommsIceServerDTO[];
  muted: boolean;
  videoEnabled: boolean;
  speakerMuted: boolean;
  startedAtMs: number;
  mediaStatus?: string;
  isGroup?: boolean;
  startedByCurrentUser?: boolean;
}

export type MessageListRow =
  | { kind: "date"; key: string; label: string }
  | { kind: "unread"; key: string }
  | {
      kind: "message";
      key: string;
      message: UiMessage;
      isMine: boolean;
      isFirstInGroup: boolean;
      isLastInGroup: boolean;
      showAvatar: boolean;
      showTime: boolean;
    };

export interface MessagingScreenProps {
  mode: "light" | "dark";
  baseUrl: string;
  authToken: string;
  currentUserId: string;
  currentUserName?: string;
  currentUserRole: "TEACHER" | "PARENT" | "STUDENT" | "DRIVER";
  activeTripId?: string | null;
  /** Opens a specific conversation directly (e.g. from tapping a push notification). */
  initialRoomId?: string | null;
  /** Called whenever the user opens or exits a conversation room (syncs URL/navigation params). */
  onRoomChange?: (roomId: string | null) => void;
  /** Called when exiting the Messaging inbox (back arrow or Android hardware back). */
  onExit: () => void;
  /** Whether this screen currently has navigation focus (guards Android BackHandler on tabs). */
  isFocused?: boolean;
}

export function getInitials(name: string): string {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function formatListTimestamp(iso: string | null): string {
  if (!iso) return "";
  try {
    const date = new Date(iso);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMin = Math.floor(diffMs / 60_000);
    if (diffMin < 1) return "now";
    if (diffMin < 60) return `${diffMin}m`;
    const isToday =
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate();
    if (isToday) {
      return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    }
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const isYesterday =
      date.getFullYear() === yesterday.getFullYear() &&
      date.getMonth() === yesterday.getMonth() &&
      date.getDate() === yesterday.getDate();
    if (isYesterday) return "Yesterday";
    if (diffMs < 6 * 24 * 3600_000) {
      return date.toLocaleDateString([], { weekday: "short" });
    }
    return date.toLocaleDateString([], { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

export function formatTimeShort(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  } catch {
    return "";
  }
}

export function formatDateSeparator(iso: string): string {
  try {
    const date = new Date(iso);
    const now = new Date();
    if (
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate()
    ) {
      return "Today";
    }
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (
      date.getFullYear() === yesterday.getFullYear() &&
      date.getMonth() === yesterday.getMonth() &&
      date.getDate() === yesterday.getDate()
    ) {
      return "Yesterday";
    }
    return date.toLocaleDateString([], {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}

export function getConversationDisplayName(conv: CommsConversationDTO): string {
  if (conv.type === "DM" && conv.otherParticipant?.name) {
    return conv.otherParticipant.name;
  }
  return conv.title;
}

export function getConversationAvatarUrl(conv: CommsConversationDTO): string | null {
  return conv.avatarUrl ?? null;
}

export function formatRoleLabel(role: string): string {
  const upper = (role || "").toUpperCase();
  if (upper === "TEACHER") return "Teacher";
  if (upper === "ADMIN" || upper === "SCHOOL_ADMIN") return "School Admin";
  if (upper === "PRINCIPAL") return "Principal";
  if (upper === "STUDENT") return "Student";
  if (upper === "PARENT" || upper === "GUARDIAN") return "Parent";
  if (upper === "DRIVER") return "Driver";
  if (upper === "STAFF") return "Staff";
  return role;
}
