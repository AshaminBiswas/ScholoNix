export type NoticeCategory =
  | "NOTICE"
  | "CIRCULAR"
  | "ANNOUNCEMENT"
  | "HOLIDAY"
  | "EXAM"
  | "FEE";

export type NoticeStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export type NoticeTargetScope = "WHOLE_SCHOOL" | "CLASSES";

export type NoticeAudienceRole = "ALL" | "TEACHER" | "PARENT" | "STUDENT" | "STAFF";

export type NoticePriority = "NORMAL" | "IMPORTANT" | "URGENT";

export interface NoticeAttachmentRecord {
  id: string;
  name: string;
  fileUrl: string | null;
  mimeType: string | null;
  sizeKb: number | null;
}

export interface NoticeReadReceiptRecord {
  userId: string;
  userName: string;
  role: string;
  readAt: string;
}

export interface NoticeAcknowledgementRecord {
  userId: string;
  userName: string;
  role: string;
  acknowledgedAt: string;
  note: string | null;
}

export interface SchoolNoticeRecord {
  id: string;
  schoolId: string;
  circularNumber: string;
  title: string;
  body: string;
  category: NoticeCategory;
  priority: NoticePriority;
  status: NoticeStatus;
  isPinned: boolean;
  requiresAcknowledgement: boolean;
  targetScope: NoticeTargetScope;
  targetClasses: string[];
  targetSections: string[];
  audienceRoles: NoticeAudienceRole[];
  publishDate: string; // YYYY-MM-DD
  expiryDate: string | null; // YYYY-MM-DD
  attachments: NoticeAttachmentRecord[];
  createdByUserId: string;
  createdByName: string;
  publishedAt: string | null;
  archivedAt: string | null;
  readReceipts: NoticeReadReceiptRecord[];
  acknowledgements: NoticeAcknowledgementRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface SchoolNoticeViewItem {
  id: string;
  circularNumber: string;
  title: string;
  body: string;
  category: NoticeCategory;
  priority: NoticePriority;
  status: NoticeStatus;
  isPinned: boolean;
  requiresAcknowledgement: boolean;
  targetScope: NoticeTargetScope;
  targetClasses: string[];
  targetSections: string[];
  audienceRoles: NoticeAudienceRole[];
  publishDate: string;
  expiryDate: string | null;
  attachments: NoticeAttachmentRecord[];
  createdByName: string;
  publishedAt: string | null;
  archivedAt: string | null;
  readCount: number;
  acknowledgementCount: number;
  isReadByMe: boolean;
  isAcknowledgedByMe: boolean;
  isImportantByMe?: boolean;
  isArchivedByMe?: boolean;
  isExpired: boolean;
  createdAt: string;
  updatedAt: string;
  // Populated only for school leadership / staff managers to preserve bulk recipient privacy
  readReceipts?: NoticeReadReceiptRecord[];
  acknowledgements?: NoticeAcknowledgementRecord[];
}

export interface AnnouncementHistoryEventRecord {
  id: string;
  noticeId: string;
  circularNumber: string;
  noticeTitle: string;
  action:
    | "CREATED"
    | "EDITED"
    | "PUBLISHED"
    | "ARCHIVED"
    | "PINNED"
    | "UNPINNED"
    | "ACKNOWLEDGED";
  actorUserId: string;
  actorName: string;
  actorRole: string;
  summary: string;
  createdAt: string;
}

export interface InAppNotificationFeedItem {
  id: string;
  noticeId: string | null;
  title: string;
  message: string;
  category: string;
  targetScope: NoticeTargetScope;
  targetClasses: string[];
  audienceRoles: NoticeAudienceRole[];
  createdAt: string;
  isRead: boolean;
}

export interface CommunicationsWorkspaceSnapshot {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  canManageNotices: boolean;
  availableClasses: Array<{ name: string; sections: string[] }>;
  summary: {
    totalNotices: number;
    publishedCount: number;
    draftCount: number;
    archivedCount: number;
    pinnedCount: number;
    unreadInAppCount: number;
    acknowledgementRequiredCount: number;
  };
  notices: SchoolNoticeViewItem[];
  inAppNotifications: InAppNotificationFeedItem[];
  announcementHistory: AnnouncementHistoryEventRecord[];
}
