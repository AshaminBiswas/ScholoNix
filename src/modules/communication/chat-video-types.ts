export type ChatRoomType = "CLASS" | "GROUP" | "DM";

export type ChatMemberRole = "ADMIN" | "TEACHER" | "STUDENT" | "PARENT";

export type ChatReportStatus = "OPEN" | "REVIEWED" | "DISMISSED";

export type VideoSessionMode = "LECTURE" | "INTERACTIVE";

export type VideoSessionStatus = "ACTIVE" | "ENDED";

export type VideoSignalType = "OFFER" | "ANSWER" | "ICE" | "HOST_CONTROL";

export interface ChatRoomRecord {
  id: string;
  schoolId: string;
  classId: string | null;
  sectionId: string | null;
  type: ChatRoomType;
  title: string;
  dmPairKey: string | null;
  studentDmPolicy: boolean;
  isLocked: boolean;
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatRoomMemberRecord {
  id: string;
  schoolId: string;
  roomId: string;
  userId: string;
  userName: string;
  role: ChatMemberRole;
  mutedUntil: string | null;
  lastReadAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessageRecord {
  id: string;
  schoolId: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: ChatMemberRole;
  body: string;
  deletedAt: string | null;
  deletedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatReportRecord {
  id: string;
  schoolId: string;
  roomId: string;
  roomTitle?: string;
  messageId: string;
  messageBody?: string;
  messageSenderName?: string;
  reportedByUserId: string;
  reportedByName: string;
  reason: string;
  status: ChatReportStatus;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  resolutionNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VideoSessionRtcGrant {
  provider: "REALTIMEKIT";
  meetingId: string;
  authToken: string;
}

export interface VideoSessionRecord {
  id: string;
  schoolId: string;
  roomId: string;
  title: string;
  startedByUserId: string;
  startedByName: string;
  mode: VideoSessionMode;
  isLocked: boolean;
  maxPublishers: number;
  status: VideoSessionStatus;
  startedAt: string;
  endedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VideoSessionParticipantRecord {
  id: string;
  schoolId: string;
  sessionId: string;
  userId: string;
  userName: string;
  userRole: ChatMemberRole;
  canPublish: boolean;
  handRaised: boolean;
  isMutedByHost: boolean;
  joinedAt: string;
  lastSeenAt: string;
  leftAt: string | null;
}

export interface VideoSignalRecord {
  id: string;
  schoolId: string;
  sessionId: string;
  fromUserId: string;
  toUserId: string;
  type: VideoSignalType;
  payload: Record<string, unknown>;
  consumedAt: string | null;
  createdAt: string;
}

export interface EligibleDmContact {
  userId: string;
  name: string;
  role: ChatMemberRole;
  subtitle: string;
}

export interface ChatRoomView extends ChatRoomRecord {
  memberCount: number;
  isMutedByMe: boolean;
  mutedUntilForMe: string | null;
  canPost: boolean;
  canModerate: boolean;
  canStartVideo: boolean;
  canJoinVideo: boolean;
  activeVideoSession: VideoSessionRecord | null;
  lastMessage: ChatMessageRecord | null;
}

export interface ChatVideoWorkspaceSnapshot {
  actorUserId: string;
  actorName: string;
  actorRole: ChatMemberRole;
  studentDmEnabled: boolean;
  rooms: ChatRoomView[];
  eligibleDmContacts: EligibleDmContact[];
  reports: ChatReportRecord[];
  activeVideoSessions: VideoSessionRecord[];
}
