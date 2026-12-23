export type HelpTicketStatus =
  | "Open"
  | "In Progress"
  | "Waiting for Response"
  | "Resolved"
  | "Closed";

export type HelpTicketPriority = "Low" | "Medium" | "High" | "Urgent";

export interface HelpSupportAttachmentDTO {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storageKey: string;
  storageProvider: string;
  previewUrl: string;
  downloadUrl: string;
}

export interface HelpSupportTicketMessageDTO {
  id: string;
  sender: "user" | "agent";
  authorName: string;
  timeLabel: string;
  text: string;
  createdAt: string;
}

export interface HelpSupportTicketDTO {
  id: string;
  ticketCode: string;
  subject: string;
  category: string;
  priority: HelpTicketPriority;
  module: string;
  status: HelpTicketStatus;
  description: string;
  createdByUserId: string;
  createdByName: string;
  createdByRole: string;
  assignedAgentName: string;
  assignedAgentRole: string;
  attachments: HelpSupportAttachmentDTO[];
  timeline: string[];
  messages: HelpSupportTicketMessageDTO[];
  createdAt: string;
  updatedAt: string;
  createdAtLabel: string;
}

export interface HelpSupportFaqDTO {
  id: string;
  category: string;
  question: string;
  answer: string;
  helpful: number;
  notHelpful: number;
  userVote: "up" | "down" | null;
}

export interface HelpSupportGuideDTO {
  id: string;
  title: string;
  category: string;
  readTime: string;
  steps: string[];
  bookmarked: boolean;
}

export interface HelpSupportVideoDTO {
  id: string;
  title: string;
  category: string;
  duration: string;
  viewsLabel: string;
  summary: string;
  videoUrl: string | null;
}

export interface HelpSupportChatMessageDTO {
  id: string;
  sender: "user" | "agent";
  authorName: string;
  text: string;
  timeLabel: string;
  createdAt: string;
}

export interface HelpSupportContactDTO {
  phone: string;
  email: string;
  whatsapp: string;
  hoursLabel: string;
}

export interface HelpSupportWorkspaceDTO {
  canManageSupport: boolean;
  viewerRole: string;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileBytes: number;
  };
  contact: HelpSupportContactDTO;
  ticketCounts: {
    all: number;
    open: number;
    inProgress: number;
    resolved: number;
  };
  tickets: HelpSupportTicketDTO[];
  faqs: HelpSupportFaqDTO[];
  guides: HelpSupportGuideDTO[];
  videos: HelpSupportVideoDTO[];
  chatMessages: HelpSupportChatMessageDTO[];
}
