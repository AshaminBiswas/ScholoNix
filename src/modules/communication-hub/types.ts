export type CommHubTabKey = "messages" | "notices" | "circulars" | "events";

export type CommHubRecipientCategory = "GROUPS" | "STUDENTS" | "PARENTS" | "TEACHERS" | "STAFF";

export type CommHubStorageProvider = "imagekit" | "r2" | "local" | "memory";

export interface CommHubStorageInfo {
  activeProvider: CommHubStorageProvider;
  imagekitConfigured: boolean;
  r2Configured: boolean;
  maxFileSizeBytes: number;
}

export interface CommHubAttachmentDTO {
  id: string;
  scope: "MESSAGE" | "NOTICE" | "CIRCULAR";
  storageProvider: CommHubStorageProvider;
  storageKey: string;
  fileId: string | null;
  fileUrl: string | null;
  downloadUrl: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  createdAt: string;
}

export interface CommHubRoomDTO {
  id: string;
  type: "CLASS" | "GROUP" | "DM";
  title: string;
  participantCount: number;
  roleTags: CommHubRecipientCategory[];
  lastMessagePreview: string;
  lastMessageAt: string | null;
  unreadCount: number;
  isMuted: boolean;
}

export interface CommHubRecipientDTO {
  id: string;
  category: CommHubRecipientCategory;
  targetType: "ROOM" | "USER";
  roomId: string | null;
  userId: string | null;
  label: string;
  subtitle: string;
  badgeLabel: string;
  recipientCount: number;
}

export interface CommHubNoticeDTO {
  id: string;
  circularNumber: string;
  category: string;
  title: string;
  body: string;
  publishedBy: string;
  publishDate: string;
  validUntil: string | null;
  targetAudience: string;
  requiresAcknowledgement: boolean;
  isReadByMe: boolean;
  isAcknowledgedByMe: boolean;
  attachments: Array<{
    id: string;
    name: string;
    fileUrl: string | null;
    mimeType: string | null;
    sizeKb: number | null;
  }>;
}

export interface CommHubCircularDTO {
  id: string;
  circularNumber: string;
  title: string;
  body: string;
  department: string;
  applicableTo: string;
  publishDate: string;
  validUntil: string | null;
  pageCount: number;
  downloadCount: number;
  storageProvider: CommHubStorageProvider | null;
  storageKey: string | null;
  fileUrl: string | null;
  downloadUrl: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number;
  audienceRoles: string[];
  createdByName: string;
  createdByUserId: string;
  createdAt: string;
}

export interface CommHubEventDTO {
  id: string;
  title: string;
  categoryName: string;
  status: string;
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  venueName: string | null;
  organizerName: string | null;
  description: string | null;
  isRsvpedByMe: boolean;
  rsvpCount: number;
}

export interface CommHubMessageDTO {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  isMine: boolean;
  body: string;
  subject: string | null;
  replyToMessageId: string | null;
  replyToSnippet: string | null;
  attachment: CommHubAttachmentDTO | null;
  createdAt: string;
}

export interface CommHubRoomDetailResponse {
  room: CommHubRoomDTO;
  participants: Array<{
    userId: string;
    userName: string;
    role: string;
  }>;
  messages: CommHubMessageDTO[];
}

export interface CommHubWorkspaceResponse {
  canManageCirculars: boolean;
  storage: CommHubStorageInfo;
  stats: {
    messagesCount: number;
    unreadMessagesCount: number;
    noticesCount: number;
    eventsCount: number;
    circularsCount: number;
  };
  rooms: CommHubRoomDTO[];
  recipients: CommHubRecipientDTO[];
  notices: CommHubNoticeDTO[];
  circulars: CommHubCircularDTO[];
  events: CommHubEventDTO[];
}
