import type { CommsIceServerDTO } from "./webrtc-ice";

export type CommsSurface = "school" | "platform";

export type CommsRole =
  | "PLATFORM_SUPER_ADMIN"
  | "COMPANY_ADMIN"
  | "OPERATIONS"
  | "BILLING_MANAGER"
  | "SUPPORT_AGENT"
  | "ADMIN"
  | "PRINCIPAL"
  | "STAFF"
  | "TEACHER"
  | "DRIVER"
  | "STUDENT"
  | "PARENT";

export type CommsConversationType = "CLASS" | "GROUP" | "DM";

export type CommsRoomSubtype =
  | "CLASS_GROUP"
  | "STAFF_GROUP"
  | "TRIP_CHAT"
  | "ADMIN_DESK"
  | "SUPPORT_LINK"
  | "ANNOUNCEMENT"
  | "BRANCH_INTERNAL";

export type CommsMessageType =
  | "TEXT"
  | "IMAGE"
  | "PDF"
  | "AUDIO"
  | "DOC"
  | "VIDEO"
  | "SYSTEM"
  | "CALL_EVENT";

export type CommsReceiptStatus = "SENT" | "DELIVERED" | "READ";

export type CommsCallType = "AUDIO" | "VIDEO";

export type CommsCallKind =
  | "AUDIO_1TO1"
  | "VIDEO_1TO1"
  | "GROUP_AUDIO"
  | "GROUP_VIDEO"
  | "BROADCAST";

export type CommsCallScope = "DM" | "GROUP" | "CLASS" | "TRIP" | "SUPPORT" | "INTERNAL";

export type CommsCallStatus =
  | "INITIATED"
  | "RINGING"
  | "ACCEPTED"
  | "DECLINED"
  | "MISSED"
  | "ENDED"
  | "FAILED"
  | "BUSY";

export type CommsStudentCallingPolicy = "DISABLED" | "TEACHER_ONLY" | "CLASS_GROUP";

export type CommsParentDriverChatMode = "DISABLED" | "ACTIVE_TRIP_ONLY" | "ASSIGNED_ROUTE";

export type CommsRtcProvider = "REALTIMEKIT" | "WEBRTC" | "LIVEKIT" | "AGORA";

export interface SocketTicketClaims {
  sub: string;
  sid: string;
  surface: CommsSurface;
  schoolId: string | null;
  schoolSlug: string | null;
  role: string;
  normalizedRole: CommsRole;
  portal: string;
  displayName: string;
  jti: string;
  iat: number;
  exp: number;
}

export interface CommsAttachmentSummary {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storageProvider: string;
  downloadUrl: string;
  previewUrl?: string | null;
  durationSeconds?: number | null;
}

export interface CommsReactionSummary {
  emoji: string;
  count: number;
  reactedByMe: boolean;
  userIds: string[];
}

export interface CommsMessageDTO {
  id: string;
  roomId: string;
  schoolId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  messageType: CommsMessageType;
  body: string;
  clientTempId: string | null;
  replyToMessageId: string | null;
  replyToSnippet: string | null;
  attachmentId: string | null;
  attachment: CommsAttachmentSummary | null;
  metadata: Record<string, unknown> | null;
  reactions: CommsReactionSummary[];
  receiptStatus: CommsReceiptStatus;
  deliveredCount: number;
  readCount: number;
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CommsParticipantDTO {
  userId: string;
  userName: string;
  username?: string;
  role: string;
  memberRoleInRoom: "OWNER" | "MODERATOR" | "MEMBER" | "OBSERVER";
  isMutedByHost: boolean;
  mutedUntil: string | null;
  notificationsMuted: boolean;
  lastDeliveredAt: string | null;
  lastReadAt: string | null;
  presence: "online" | "away" | "offline";
  lastSeenAt: string | null;
}

export interface CommsActiveRoomCallDTO {
  callId: string;
  meetingId: string;
  callType: CommsCallType;
  startedByUserId: string;
  startedByName: string;
  startedAt: string;
}

export interface CommsConversationDTO {
  id: string;
  schoolId: string;
  type: CommsConversationType;
  subtype: CommsRoomSubtype | null;
  title: string;
  description: string | null;
  avatarUrl: string | null;
  classId: string | null;
  sectionId: string | null;
  branchId: string | null;
  tripId: string | null;
  routeId: string | null;
  broadcastOnly: boolean;
  isLocked: boolean;
  archivedAt: string | null;
  memberCount: number;
  unreadCount: number;
  isMutedByMe: boolean;
  canPost: boolean;
  canModerate: boolean;
  canAudioCall: boolean;
  canVideoCall: boolean;
  activeCall?: CommsActiveRoomCallDTO | null;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  otherParticipant?: {
    userId: string;
    name: string;
    username?: string;
    role: string;
    subtitle: string;
    presence: "online" | "away" | "offline";
    lastSeenAt: string | null;
  } | null;
  updatedAt: string;
}

export interface CommsCallLogDTO {
  id: string;
  schoolId: string;
  roomId: string;
  roomTitle?: string | null;
  videoSessionId: string | null;
  callerUserId: string;
  callerName: string;
  callerRole: string;
  calleeUserIds: string[];
  callType: CommsCallType;
  scope: CommsCallScope;
  tripId: string | null;
  status: CommsCallStatus;
  startedAt: string;
  answeredAt: string | null;
  endedAt: string | null;
  durationSeconds: number;
  endReason: string | null;
  qualityMetrics?: Record<string, unknown> | null;
}

export interface CommsPresencePayload {
  userId: string;
  schoolId: string | null;
  status: "online" | "away" | "offline";
  lastSeenAt: string;
}

export interface CommsTypingPayload {
  roomId: string;
  userId: string;
  userName: string;
  isTyping: boolean;
}

export interface CommsReceiptPayload {
  roomId: string;
  userId: string;
  status: "DELIVERED" | "READ";
  messageIds: string[];
  upToCreatedAt: string;
}

export interface CommsCallIncomingPayload {
  callId: string;
  roomId: string;
  roomTitle: string;
  callType: CommsCallType;
  scope: CommsCallScope;
  tripId: string | null;
  caller: {
    userId: string;
    name: string;
    role: string;
  };
  rtcProvider: CommsRtcProvider;
  meetingId: string;
  authToken: string;
  iceServers?: CommsIceServerDTO[];
  ringTimeoutSeconds: number;
  startedAt: string;
}

export interface CommsCallMediaStatePayload {
  callId: string;
  roomId: string;
  userId: string;
  audioMuted: boolean;
  videoEnabled: boolean;
  screenSharing: boolean;
  speakerOn?: boolean;
}

export interface TenantCommsSettingsDTO {
  schoolId: string;
  chatEnabled: boolean;
  audioCallsEnabled: boolean;
  videoCallsEnabled: boolean;
  screenShareEnabled: boolean;
  voiceNotesEnabled: boolean;
  groupCallsEnabled: boolean;
  studentDmEnabled: boolean;
  studentCallingPolicy: CommsStudentCallingPolicy;
  parentDriverChatMode: CommsParentDriverChatMode;
  maxParticipantsPerCall: number;
  maxDailyCallMinutes: number;
  maxAttachmentMb: number;
  messageRetentionDays: number;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  quietHoursTz: string;
  profanityFilterEnabled: boolean;
  rtcProvider: CommsRtcProvider;
  hidePushMessagePreview: boolean;
  updatedAt: string;
}

export interface RealtimeKitCallSessionGrant {
  configured: true;
  provider: "REALTIMEKIT";
  meetingId: string;
  authToken: string;
  callType: CommsCallType;
  roomId: string;
  callId?: string | null;
}

export function buildTenantUserRoom(schoolId: string, userId: string): string {
  return `tenant:${schoolId}:user:${userId}`;
}

export function buildTenantConvRoom(schoolId: string, roomId: string): string {
  return `tenant:${schoolId}:conv:${roomId}`;
}

export function buildTenantSchoolMonitorRoom(schoolId: string): string {
  return `tenant:${schoolId}:monitor`;
}

export function buildPlatformAdminRoom(adminId: string): string {
  return `platform:admin:${adminId}`;
}

export function buildPlatformConvRoom(roomId: string): string {
  return `platform:conv:${roomId}`;
}

export const PLATFORM_MONITOR_ROOM = "platform:monitor:global";
export const COMMS_REDIS_BRIDGE_CHANNEL = "scholonix:comms:bridge:v1";

export type CommsBridgeEvent =
  | { kind: "ROOM_MESSAGE"; surface: "school"; schoolId: string; roomId: string; message: CommsMessageDTO; memberUserIds?: string[] }
  | { kind: "ROOM_MESSAGE_UPDATED"; surface: "school"; schoolId: string; roomId: string; message: CommsMessageDTO; memberUserIds?: string[] }
  | { kind: "ROOM_MESSAGE_DELETED"; surface: "school"; schoolId: string; roomId: string; messageId: string; deletedByUserId: string; memberUserIds?: string[] }
  | { kind: "ROOM_REACTION"; surface: "school"; schoolId: string; roomId: string; messageId: string; userId: string; emoji: string; added: boolean; memberUserIds?: string[] }
  | { kind: "ROOM_RECEIPT"; surface: "school"; schoolId: string; roomId: string; receipt: CommsReceiptPayload; memberUserIds?: string[] }
  | { kind: "ROOM_LOCKED"; surface: "school"; schoolId: string; roomId: string; isLocked: boolean; reason?: string }
  | { kind: "USER_REVOKED"; surface: "school"; schoolId: string; userId: string; reason: string }
  | { kind: "CALL_FORCE_END"; surface: "school"; schoolId: string; callId: string; roomId: string; reason: string }
  | {
      kind: "GROUP_CALL_RING";
      surface: "school";
      schoolId: string;
      roomId: string;
      roomTitle: string;
      callId: string;
      callType: CommsCallType;
      scope: CommsCallScope;
      meetingId: string;
      caller: { userId: string; name: string; role: string };
      targetUserIds: string[];
      startedAt: string;
    }
  | {
      kind: "GROUP_CALL_ENDED";
      surface: "school";
      schoolId: string;
      roomId: string;
      callId: string;
      endedByUserId: string;
      reason: string;
    }
  | { kind: "PLATFORM_MESSAGE"; surface: "platform"; roomId: string; message: Record<string, unknown> }
  | { kind: "ADMIN_REVOKED"; surface: "platform"; adminId: string; reason: string };
