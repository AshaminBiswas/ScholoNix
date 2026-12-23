import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import type {
  HelpSupportActionInput,
  HelpSupportQueryInput,
} from "@/modules/help-support/schemas";
import type {
  HelpSupportChatMessageDTO,
  HelpSupportFaqDTO,
  HelpSupportGuideDTO,
  HelpSupportTicketDTO,
  HelpSupportWorkspaceDTO,
} from "@/modules/help-support/types";
import { helpSupportStore, type StoredFaqRecord } from "@/server/school/help-support-store";
import { helpSupportStorage } from "@/server/school/help-support-storage";
import { logAuditEvent } from "@/server/security/audit-logger";

const ALLOWED_ROLES = new Set([
  "TEACHER",
  "STUDENT",
  "PARENT",
  "GUARDIAN",
  "SCHOOL_ADMIN",
  "PRINCIPAL",
  "STAFF",
  "SCHOOL_OWNER",
  "PLATFORM_SUPER_ADMIN",
  "SUPER_ADMIN",
]);

const MANAGE_ROLES = new Set([
  "SCHOOL_ADMIN",
  "PRINCIPAL",
  "STAFF",
  "PLATFORM_SUPER_ADMIN",
  "SUPER_ADMIN",
]);

export function canAccessHelpSupport(role: string): boolean {
  return ALLOWED_ROLES.has(role.trim().toUpperCase());
}

export function canManageHelpSupport(role: string): boolean {
  return MANAGE_ROLES.has(role.trim().toUpperCase());
}

function assertAccess(role: string): void {
  if (!canAccessHelpSupport(role)) {
    throw new AuthorizationError(
      "Forbidden: Help & Support portal is restricted to teachers, students, parents, and school administrators.",
    );
  }
}

function assertManage(role: string): void {
  if (!canManageHelpSupport(role)) {
    throw new AuthorizationError(
      "Forbidden: Only School Admin / Principal can manage support settings and knowledge base content.",
    );
  }
}

function formatDateTimeLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  });
}

function formatTimeLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Now";
  return d.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  });
}

const PRIORITY_RANK: Record<HelpSupportTicketDTO["priority"], number> = {
  Urgent: 0,
  High: 1,
  Medium: 2,
  Low: 3,
};

export const helpSupportService = {
  async getWorkspace(
    actor: { schoolId: string; userId: string; userName: string; role: string },
    query: HelpSupportQueryInput,
  ): Promise<HelpSupportWorkspaceDTO> {
    assertAccess(actor.role);
    const canManage = canManageHelpSupport(actor.role);
    const state = await helpSupportStore.getState(actor.schoolId);

    const visibleTickets = canManage
      ? state.tickets
      : state.tickets.filter((t) => t.createdByUserId === actor.userId);

    const ticketCounts = {
      all: visibleTickets.length,
      open: visibleTickets.filter((t) => t.status === "Open").length,
      inProgress: visibleTickets.filter(
        (t) => t.status === "In Progress" || t.status === "Waiting for Response",
      ).length,
      resolved: visibleTickets.filter((t) => t.status === "Resolved" || t.status === "Closed")
        .length,
    };

    const q = query.search.trim().toLowerCase();
    const filteredTickets = visibleTickets
      .filter((t) => (query.status === "All" ? true : t.status === query.status))
      .filter((t) => {
        if (!q) return true;
        return `${t.subject} ${t.ticketCode} ${t.category} ${t.description} ${t.module}`
          .toLowerCase()
          .includes(q);
      });

    filteredTickets.sort((a, b) => {
      if (query.sort === "priority") {
        return (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9);
      }
      if (query.sort === "oldest") {
        return a.createdAt.localeCompare(b.createdAt);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });

    const userBookmarks = new Set(state.bookmarksByUser[actor.userId] ?? []);
    const guides: HelpSupportGuideDTO[] = state.guides.map((g) => ({
      ...g,
      bookmarked: userBookmarks.has(g.id),
    }));

    const faqs: HelpSupportFaqDTO[] = state.faqs.map((f) => ({
      id: f.id,
      category: f.category,
      question: f.question,
      answer: f.answer,
      helpful: f.helpful,
      notHelpful: f.notHelpful,
      userVote: f.votesByUser?.[actor.userId] ?? null,
    }));

    const existingChat = state.chatByUser[actor.userId];
    const chatMessages: HelpSupportChatMessageDTO[] =
      existingChat && existingChat.length > 0
        ? existingChat
        : [
            {
              id: "welcome-msg",
              sender: "agent",
              authorName: "ScholoNix Support Desk",
              text: `Hi ${actor.userName}! Welcome to ScholoNix Help & Support. How can we assist you today?`,
              timeLabel: "Online",
              createdAt: new Date().toISOString(),
            },
          ];

    return {
      canManageSupport: canManage,
      viewerRole: actor.role,
      storage: helpSupportStorage.getStorageInfo(),
      contact: state.contact,
      ticketCounts,
      tickets: filteredTickets,
      faqs,
      guides,
      videos: state.videos,
      chatMessages,
    };
  },

  async applyAction(
    actor: { schoolId: string; userId: string; userName: string; role: string },
    input: HelpSupportActionInput,
  ) {
    assertAccess(actor.role);
    const canManage = canManageHelpSupport(actor.role);
    const nowIso = new Date().toISOString();
    const nowLabel = formatDateTimeLabel(nowIso);
    const timeLabel = formatTimeLabel(nowIso);

    if (input.action === "CREATE_TICKET") {
      let created: HelpSupportTicketDTO | null = null;
      await helpSupportStore.saveState(actor.schoolId, (cur) => {
        const seq = cur.nextTicketSeq || 1001;
        const ticketCode = `SNX-${seq}`;
        const rec: HelpSupportTicketDTO = {
          id: randomUUID(),
          ticketCode,
          subject: input.subject,
          category: input.category,
          priority: input.priority,
          module: input.module,
          status: "Open",
          description: input.description,
          createdByUserId: actor.userId,
          createdByName: actor.userName,
          createdByRole: actor.role,
          assignedAgentName: "Support Desk",
          assignedAgentRole: "School Administration",
          attachments: input.attachments,
          timeline: [
            `${nowLabel} · Ticket created by ${actor.userName}`,
            `${nowLabel} · Queued for School Support Desk`,
          ],
          messages: [
            {
              id: randomUUID(),
              sender: "user",
              authorName: actor.userName,
              timeLabel,
              text: input.description,
              createdAt: nowIso,
            },
          ],
          createdAt: nowIso,
          updatedAt: nowIso,
          createdAtLabel: nowLabel,
        };
        created = rec;
        return { ...cur, nextTicketSeq: seq + 1, tickets: [rec, ...cur.tickets] };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "help_support.ticket_created",
        entityType: "help_ticket",
        entityId: created ? (created as HelpSupportTicketDTO).ticketCode : actor.schoolId,
        details: { category: input.category, priority: input.priority, module: input.module },
      }).catch(() => undefined);
      return { ticket: created };
    }

    if (input.action === "REPLY_TICKET") {
      let updated: HelpSupportTicketDTO | null = null;
      await helpSupportStore.saveState(actor.schoolId, (cur) => {
        const idx = cur.tickets.findIndex(
          (t) => t.id === input.ticketId || t.ticketCode === input.ticketId,
        );
        if (idx < 0) throw new NotFoundError("Support ticket not found.");
        const prev = cur.tickets[idx]!;
        if (!canManage && prev.createdByUserId !== actor.userId) {
          throw new AuthorizationError("Forbidden: You can only reply to your own tickets.");
        }
        const msg = {
          id: randomUUID(),
          sender: canManage && prev.createdByUserId !== actor.userId ? ("agent" as const) : ("user" as const),
          authorName: actor.userName,
          timeLabel,
          text: input.message,
          createdAt: nowIso,
        };
        const nextStatus =
          !canManage && (prev.status === "Resolved" || prev.status === "Closed")
            ? "Open"
            : prev.status;
        const next: HelpSupportTicketDTO = {
          ...prev,
          status: nextStatus,
          messages: [...prev.messages, msg],
          timeline: [...prev.timeline, `${nowLabel} · Reply added by ${actor.userName}`],
          updatedAt: nowIso,
        };
        updated = next;
        const tickets = [...cur.tickets];
        tickets[idx] = next;
        return { ...cur, tickets };
      });
      return { ticket: updated };
    }

    if (input.action === "UPDATE_TICKET_STATUS") {
      let updated: HelpSupportTicketDTO | null = null;
      await helpSupportStore.saveState(actor.schoolId, (cur) => {
        const idx = cur.tickets.findIndex(
          (t) => t.id === input.ticketId || t.ticketCode === input.ticketId,
        );
        if (idx < 0) throw new NotFoundError("Support ticket not found.");
        const prev = cur.tickets[idx]!;
        if (!canManage && prev.createdByUserId !== actor.userId) {
          throw new AuthorizationError("Forbidden: You can only update your own tickets.");
        }
        if (!canManage && input.status !== "Open" && input.status !== "Resolved") {
          throw new AuthorizationError("Forbidden: Only Support Admin can set this ticket status.");
        }
        const next: HelpSupportTicketDTO = {
          ...prev,
          status: input.status,
          timeline: [...prev.timeline, `${nowLabel} · Status changed to ${input.status} by ${actor.userName}`],
          updatedAt: nowIso,
        };
        updated = next;
        const tickets = [...cur.tickets];
        tickets[idx] = next;
        return { ...cur, tickets };
      });
      return { ticket: updated };
    }

    if (input.action === "VOTE_FAQ") {
      let resultFaq: HelpSupportFaqDTO | null = null;
      await helpSupportStore.saveState(actor.schoolId, (cur) => {
        const idx = cur.faqs.findIndex((f) => f.id === input.faqId);
        if (idx < 0) throw new NotFoundError("FAQ not found.");
        const prev = cur.faqs[idx]!;
        const votes = { ...(prev.votesByUser ?? {}) };
        const oldVote = votes[actor.userId] ?? null;
        let helpful = prev.helpful;
        let notHelpful = prev.notHelpful;
        if (oldVote !== input.direction) {
          if (oldVote === "up") helpful = Math.max(0, helpful - 1);
          if (oldVote === "down") notHelpful = Math.max(0, notHelpful - 1);
          votes[actor.userId] = input.direction;
          if (input.direction === "up") helpful += 1;
          else notHelpful += 1;
        }
        const next: StoredFaqRecord = { ...prev, helpful, notHelpful, votesByUser: votes };
        resultFaq = {
          id: next.id,
          category: next.category,
          question: next.question,
          answer: next.answer,
          helpful: next.helpful,
          notHelpful: next.notHelpful,
          userVote: votes[actor.userId] ?? null,
        };
        const faqs = [...cur.faqs];
        faqs[idx] = next;
        return { ...cur, faqs };
      });
      return { faq: resultFaq };
    }

    if (input.action === "TOGGLE_BOOKMARK") {
      let bookmarked = false;
      await helpSupportStore.saveState(actor.schoolId, (cur) => {
        const list = [...(cur.bookmarksByUser[actor.userId] ?? [])];
        const idx = list.indexOf(input.guideId);
        if (idx >= 0) {
          list.splice(idx, 1);
          bookmarked = false;
        } else {
          list.push(input.guideId);
          bookmarked = true;
        }
        return {
          ...cur,
          bookmarksByUser: { ...cur.bookmarksByUser, [actor.userId]: list },
        };
      });
      return { guideId: input.guideId, bookmarked };
    }

    if (input.action === "SEND_CHAT_MESSAGE") {
      let chatMessages: HelpSupportChatMessageDTO[] = [];
      await helpSupportStore.saveState(actor.schoolId, (cur) => {
        const existing = cur.chatByUser[actor.userId] ?? [
          {
            id: "welcome-msg",
            sender: "agent" as const,
            authorName: "ScholoNix Support Desk",
            text: `Hi ${actor.userName}! Welcome to ScholoNix Help & Support. How can we assist you today?`,
            timeLabel: "Online",
            createdAt: nowIso,
          },
        ];
        const userMsg: HelpSupportChatMessageDTO = {
          id: randomUUID(),
          sender: "user",
          authorName: actor.userName,
          text: input.text,
          timeLabel,
          createdAt: nowIso,
        };
        const ackMsg: HelpSupportChatMessageDTO = {
          id: randomUUID(),
          sender: "agent",
          authorName: "ScholoNix Support Desk",
          text: "Thanks for your message! Our team has logged your request and will respond shortly. You can also raise a tracked ticket for attachments.",
          timeLabel,
          createdAt: nowIso,
        };
        chatMessages = [...existing, userMsg, ackMsg].slice(-80);
        return {
          ...cur,
          chatByUser: { ...cur.chatByUser, [actor.userId]: chatMessages },
        };
      });
      return { chatMessages };
    }

    if (input.action === "UPDATE_CONTACT") {
      assertManage(actor.role);
      const nextContact = {
        phone: input.phone,
        email: input.email,
        whatsapp: input.whatsapp,
        hoursLabel: input.hoursLabel || "Mon–Sat, 8:00 AM – 6:00 PM IST",
      };
      await helpSupportStore.saveState(actor.schoolId, (cur) => ({
        ...cur,
        contact: nextContact,
      }));
      return { contact: nextContact };
    }

    // UPSERT_FAQ (Admin only)
    assertManage(actor.role);
    let savedFaq: StoredFaqRecord | null = null;
    await helpSupportStore.saveState(actor.schoolId, (cur) => {
      const faqs = [...cur.faqs];
      const existingIdx = input.faqId ? faqs.findIndex((f) => f.id === input.faqId) : -1;
      if (existingIdx >= 0) {
        const prev = faqs[existingIdx]!;
        savedFaq = {
          ...prev,
          category: input.category,
          question: input.question,
          answer: input.answer,
        };
        faqs[existingIdx] = savedFaq;
      } else {
        savedFaq = {
          id: `faq-${randomUUID().slice(0, 8)}`,
          category: input.category,
          question: input.question,
          answer: input.answer,
          helpful: 0,
          notHelpful: 0,
          votesByUser: {},
        };
        faqs.push(savedFaq);
      }
      return { ...cur, faqs };
    });
    return { faq: savedFaq };
  },

  async uploadAttachment(
    actor: { schoolId: string; userId: string; role: string },
    params: {
      ticketId: string;
      fileName: string;
      mimeType: string;
      buffer: Buffer;
    },
  ) {
    assertAccess(actor.role);
    const uploaded = await helpSupportStorage.uploadFile({
      schoolId: actor.schoolId,
      ticketId: params.ticketId,
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
    });
    return {
      id: randomUUID(),
      ...uploaded,
    };
  },

  async readAttachment(
    actor: { schoolId: string; role: string },
    params: { key: string; provider?: string | null },
  ) {
    assertAccess(actor.role);
    return helpSupportStorage.readFile({
      schoolId: actor.schoolId,
      storageKey: params.key,
      provider: params.provider,
    });
  },
};
