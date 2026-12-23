"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Archive,
  Bell,
  Calendar,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Edit3,
  Eye,
  FileText,
  Filter,
  FolderOpen,
  History,
  Megaphone,
  MessageSquare,
  MoreHorizontal,
  Paperclip,
  Pin,
  PinOff,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react";
import { ChatVideoWorkspace } from "@/modules/communication/components/chat-video-workspace";
import { CommsRealtimeWorkspace } from "@/modules/communication/components/realtime/comms-realtime-workspace";
import type {
  CommunicationsWorkspaceSnapshot,
  NoticeAttachmentRecord,
  NoticeAudienceRole,
  NoticeCategory,
  NoticePriority,
  NoticeTargetScope,
  SchoolNoticeViewItem,
} from "@/modules/communication/types";

const CARD =
  "rounded-2xl border border-[#E2E8F0]/90 bg-white/95 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95";
const SUBTLE =
  "rounded-xl border border-[#E2E8F0]/80 bg-[#F8FAFC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]";
const INPUT =
  "w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";

type WorkspaceTab =
  | "board"
  | "announcements"
  | "composer"
  | "notifications"
  | "acknowledgements"
  | "history"
  | "chat"
  | "video"
  | "realtime";
type BoardStatusFilter = "ALL" | "PUBLISHED" | "SCHEDULED" | "DRAFT" | "ARCHIVED";

function normalizeWorkspaceTab(tab?: string | null): WorkspaceTab {
  if (tab === "announcements") return "announcements";
  if (tab === "composer") return "composer";
  if (tab === "notifications") return "notifications";
  if (tab === "acknowledgements") return "acknowledgements";
  if (tab === "history") return "history";
  if (tab === "chat") return "chat";
  if (tab === "video") return "video";
  if (tab === "realtime") return "realtime";
  return "board";
}

const CATEGORY_LIST: ReadonlyArray<{
  key: "ALL" | NoticeCategory;
  label: string;
  pillCls: string;
}> = [
  {
    key: "ALL",
    label: "All Notices",
    pillCls: "bg-[#F0EBFE] text-[#5B21B6] dark:bg-[#1D183D] dark:text-[#C4B5FD]",
  },
  {
    key: "NOTICE",
    label: "General",
    pillCls: "bg-slate-100 text-slate-700 dark:bg-slate-800/80 dark:text-slate-200",
  },
  {
    key: "CIRCULAR",
    label: "Academic",
    pillCls: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
  },
  {
    key: "EXAM",
    label: "Examination",
    pillCls: "bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
  },
  {
    key: "ANNOUNCEMENT",
    label: "Events",
    pillCls: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  },
  {
    key: "HOLIDAY",
    label: "Holidays",
    pillCls: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  },
  {
    key: "FEE",
    label: "Fee Related",
    pillCls: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  },
];

const CATEGORY_META = Object.fromEntries(
  CATEGORY_LIST.filter((c) => c.key !== "ALL").map((c) => [c.key, c]),
) as Record<NoticeCategory, { key: NoticeCategory; label: string; pillCls: string }>;

const PRIORITY_BADGE: Record<NoticePriority, string> = {
  NORMAL: "bg-[#F1F3FC] text-[#475569] dark:bg-[#1D2246] dark:text-[#94A3B8]",
  IMPORTANT: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  URGENT: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
};

function getDisplayStatus(
  notice: Pick<SchoolNoticeViewItem, "status" | "publishDate">,
  todayIso: string,
): { label: string; key: Exclude<BoardStatusFilter, "ALL">; cls: string } {
  if (notice.status === "ARCHIVED") {
    return {
      key: "ARCHIVED",
      label: "Archived",
      cls: "bg-slate-100 text-slate-600 dark:bg-slate-800/80 dark:text-slate-300",
    };
  }
  if (notice.status === "DRAFT") {
    return {
      key: "DRAFT",
      label: "Draft",
      cls: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    };
  }
  if (notice.publishDate > todayIso) {
    return {
      key: "SCHEDULED",
      label: "Scheduled",
      cls: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    };
  }
  return {
    key: "PUBLISHED",
    label: "Published",
    cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  };
}

function formatAudienceSummary(notice: SchoolNoticeViewItem): string {
  if (notice.targetScope === "WHOLE_SCHOOL") {
    return notice.audienceRoles.includes("ALL")
      ? "Whole School"
      : `Whole School (${notice.audienceRoles.join(", ")})`;
  }
  if (notice.targetClasses.length === 0) return "Selected Classes";
  return notice.targetClasses.join(", ");
}

interface ComposerFormState {
  editingId: string | null;
  title: string;
  body: string;
  category: NoticeCategory;
  priority: NoticePriority;
  isPinned: boolean;
  requiresAcknowledgement: boolean;
  targetScope: NoticeTargetScope;
  targetClasses: string[];
  targetSections: string[];
  audienceRoles: NoticeAudienceRole[];
  publishDate: string;
  expiryDate: string;
  publishImmediately: boolean;
  attachments: NoticeAttachmentRecord[];
}

function defaultFormState(): ComposerFormState {
  const todayIso = new Date().toISOString().slice(0, 10);
  return {
    editingId: null,
    title: "",
    body: "",
    category: "CIRCULAR",
    priority: "NORMAL",
    isPinned: false,
    requiresAcknowledgement: false,
    targetScope: "WHOLE_SCHOOL",
    targetClasses: [],
    targetSections: [],
    audienceRoles: ["ALL"],
    publishDate: todayIso,
    expiryDate: "",
    publishImmediately: true,
    attachments: [],
  };
}

export function CommunicationsWorkspace({
  initialWorkspace,
  planTier,
  initialTab,
  currentUserId = "",
  currentUserRole = "SCHOOL_ADMIN",
}: {
  initialWorkspace: CommunicationsWorkspaceSnapshot;
  planTier: string;
  initialTab?: string;
  currentUserId?: string;
  currentUserRole?: string;
}) {
  const [workspace, setWorkspace] = useState<CommunicationsWorkspaceSnapshot>(initialWorkspace);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(() => normalizeWorkspaceTab(initialTab));

  useEffect(() => {
    setActiveTab(normalizeWorkspaceTab(initialTab));
  }, [initialTab]);

  useEffect(() => {
    const onTabSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{ nav?: string; value?: string }>).detail;
      if (detail?.nav === "communications" && detail.value) {
        setActiveTab(normalizeWorkspaceTab(detail.value));
      }
    };
    window.addEventListener("scholonix:workspace-tab", onTabSync);
    return () => window.removeEventListener("scholonix:workspace-tab", onTabSync);
  }, []);
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | NoticeCategory>("ALL");
  const [statusFilter, setStatusFilter] = useState<BoardStatusFilter>("ALL");
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(
    initialWorkspace.notices[0]?.id ?? null,
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [rowMenuId, setRowMenuId] = useState<string | null>(null);
  const [trackingNoticeId, setTrackingNoticeId] = useState<string | null>(null);

  const [form, setForm] = useState<ComposerFormState>(defaultFormState);
  const [attachmentName, setAttachmentName] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const kpis = useMemo(() => {
    let published = 0;
    let scheduled = 0;
    let archived = 0;
    let pinned = 0;
    let totalViews = 0;
    for (const n of workspace.notices) {
      const ds = getDisplayStatus(n, todayIso);
      if (ds.key === "PUBLISHED") published += 1;
      if (ds.key === "SCHEDULED") scheduled += 1;
      if (ds.key === "ARCHIVED") archived += 1;
      if (n.isPinned) pinned += 1;
      totalViews += n.readCount;
    }
    return {
      total: workspace.summary.totalNotices,
      published: Math.max(published, workspace.summary.publishedCount - scheduled),
      scheduled,
      archived: Math.max(archived, workspace.summary.archivedCount),
      pinned: Math.max(pinned, workspace.summary.pinnedCount),
      totalViews,
    };
  }, [workspace.notices, workspace.summary, todayIso]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: workspace.notices.length };
    for (const c of CATEGORY_LIST) {
      if (c.key !== "ALL") counts[c.key] = 0;
    }
    for (const n of workspace.notices) {
      counts[n.category] = (counts[n.category] ?? 0) + 1;
    }
    return counts;
  }, [workspace.notices]);

  const isAnnouncementsMode = activeTab === "announcements";
  const isNotificationsMode = activeTab === "notifications";
  const isAcknowledgementsMode = activeTab === "acknowledgements";
  const isBoardOrAnnouncements =
    activeTab === "board" ||
    activeTab === "announcements" ||
    activeTab === "notifications" ||
    activeTab === "acknowledgements";

  const filteredNotices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workspace.notices.filter((n) => {
      if (isAcknowledgementsMode && !n.requiresAcknowledgement) return false;
      if (categoryFilter !== "ALL" && n.category !== categoryFilter) return false;
      if (statusFilter !== "ALL") {
        const ds = getDisplayStatus(n, todayIso);
        if (ds.key !== statusFilter) return false;
      }
      if (pinnedOnly && !n.isPinned) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        n.circularNumber.toLowerCase().includes(q) ||
        formatAudienceSummary(n).toLowerCase().includes(q)
      );
    });
  }, [
    workspace.notices,
    isAcknowledgementsMode,
    categoryFilter,
    statusFilter,
    pinnedOnly,
    searchQuery,
    todayIso,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredNotices.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedNotices = useMemo(
    () => filteredNotices.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredNotices, safePage, pageSize],
  );

  const selectedNotice = useMemo(
    () =>
      workspace.notices.find((n) => n.id === selectedNoticeId) ??
      filteredNotices[0] ??
      workspace.notices[0] ??
      null,
    [workspace.notices, filteredNotices, selectedNoticeId],
  );

  const trackingNotice = useMemo(
    () => workspace.notices.find((n) => n.id === trackingNoticeId) ?? null,
    [workspace.notices, trackingNoticeId],
  );

  async function refreshWorkspace() {
    const res = await fetch("/api/school/communications", { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    if (json?.workspace) {
      setWorkspace(json.workspace as CommunicationsWorkspaceSnapshot);
    }
  }

  async function runAction(payload: Record<string, unknown>, successMsg?: string) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          ok: false,
          text: json?.error?.message ?? "Failed to update notice.",
        });
        return false;
      }
      await refreshWorkspace();
      if (successMsg) setFeedback({ ok: true, text: successMsg });
      return true;
    } catch {
      setFeedback({ ok: false, text: "Network error while saving communication action." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function runBulkAction(action: "PUBLISH_NOTICE" | "ARCHIVE_NOTICE" | "DELETE_NOTICE") {
    if (selectedIds.length === 0) return;
    setBusy(true);
    setFeedback(null);
    try {
      let successCount = 0;
      for (const noticeId of selectedIds) {
        const res = await fetch("/api/school/communications", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, noticeId }),
        });
        if (res.ok) successCount += 1;
      }
      await refreshWorkspace();
      setSelectedIds([]);
      const label =
        action === "PUBLISH_NOTICE"
          ? "published"
          : action === "ARCHIVE_NOTICE"
            ? "archived"
            : "deleted";
      setFeedback({
        ok: true,
        text: `${successCount} notice(s) ${label}.`,
      });
    } catch {
      setFeedback({ ok: false, text: "Failed to complete bulk action." });
    } finally {
      setBusy(false);
    }
  }

  function startEditNotice(notice: SchoolNoticeViewItem) {
    setForm({
      editingId: notice.id,
      title: notice.title,
      body: notice.body,
      category: notice.category,
      priority: notice.priority,
      isPinned: notice.isPinned,
      requiresAcknowledgement: notice.requiresAcknowledgement,
      targetScope: notice.targetScope,
      targetClasses: notice.targetClasses,
      targetSections: notice.targetSections,
      audienceRoles: notice.audienceRoles,
      publishDate: notice.publishDate,
      expiryDate: notice.expiryDate ?? "",
      publishImmediately: notice.status === "PUBLISHED",
      attachments: notice.attachments,
    });
    setFeedback(null);
    setRowMenuId(null);
    setActiveTab("composer");
  }

  function startDuplicateNotice(notice: SchoolNoticeViewItem) {
    setForm({
      editingId: null,
      title: `${notice.title} (Copy)`,
      body: notice.body,
      category: notice.category,
      priority: notice.priority,
      isPinned: false,
      requiresAcknowledgement: notice.requiresAcknowledgement,
      targetScope: notice.targetScope,
      targetClasses: notice.targetClasses,
      targetSections: notice.targetSections,
      audienceRoles: notice.audienceRoles,
      publishDate: new Date().toISOString().slice(0, 10),
      expiryDate: notice.expiryDate ?? "",
      publishImmediately: false,
      attachments: notice.attachments,
    });
    setFeedback(null);
    setRowMenuId(null);
    setActiveTab("composer");
  }

  function addAttachmentItem() {
    const name = attachmentName.trim();
    if (!name) return;
    setForm((prev) => ({
      ...prev,
      attachments: [
        ...prev.attachments,
        {
          id: `att-${Date.now()}-${prev.attachments.length}`,
          name,
          fileUrl: attachmentUrl.trim() || null,
          mimeType: null,
          sizeKb: null,
        },
      ],
    }));
    setAttachmentName("");
    setAttachmentUrl("");
  }

  function toggleClassTarget(clsName: string) {
    setForm((prev) => {
      const exists = prev.targetClasses.includes(clsName);
      return {
        ...prev,
        targetClasses: exists
          ? prev.targetClasses.filter((c) => c !== clsName)
          : [...prev.targetClasses, clsName],
      };
    });
  }

  function toggleAudienceRole(role: NoticeAudienceRole) {
    setForm((prev) => {
      if (role === "ALL") {
        return { ...prev, audienceRoles: ["ALL"] };
      }
      const filtered = prev.audienceRoles.filter((r) => r !== "ALL");
      const exists = filtered.includes(role);
      const next = exists ? filtered.filter((r) => r !== role) : [...filtered, role];
      return { ...prev, audienceRoles: next.length > 0 ? next : ["ALL"] };
    });
  }

  async function handleComposerSubmit(e: React.FormEvent) {
    e.preventDefault();
    const basePayload = {
      title: form.title,
      body: form.body,
      category: form.category,
      priority: form.priority,
      isPinned: form.isPinned,
      requiresAcknowledgement: form.requiresAcknowledgement,
      targetScope: form.targetScope,
      targetClasses: form.targetScope === "CLASSES" ? form.targetClasses : [],
      targetSections: form.targetScope === "CLASSES" ? form.targetSections : [],
      audienceRoles: form.audienceRoles,
      publishDate: form.publishDate,
      expiryDate: form.expiryDate.trim() || null,
      attachments: form.attachments,
    };

    const ok = form.editingId
      ? await runAction(
          { action: "UPDATE_NOTICE", noticeId: form.editingId, ...basePayload },
          "Notice updated cleanly.",
        )
      : await runAction(
          {
            action: "CREATE_NOTICE",
            publishImmediately: form.publishImmediately,
            ...basePayload,
          },
          form.publishImmediately
            ? "Circular published to targeted school recipients."
            : "Notice saved as draft.",
        );

    if (ok) {
      setForm(defaultFormState());
      setActiveTab("board");
    }
  }

  function toggleSelectAllOnPage() {
    const pageIds = pagedNotices.map((n) => n.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  }

  function toggleSelectRow(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  const totalRecipientsEstimate = useMemo(() => {
    const classCount = Math.max(1, workspace.availableClasses.length);
    return workspace.notices.reduce((sum, n) => {
      const base =
        n.targetScope === "WHOLE_SCHOOL"
          ? classCount * 40
          : Math.max(1, n.targetClasses.length) * 35;
      return sum + Math.max(base, n.readCount);
    }, 0);
  }, [workspace.notices, workspace.availableClasses.length]);
  const failedNotificationsCount = useMemo(
    () => workspace.notices.filter((n) => n.status === "ARCHIVED" && n.readCount === 0).length,
    [workspace.notices],
  );
  const notificationReadRate = useMemo(() => {
    if (totalRecipientsEstimate <= 0) return 0;
    return Math.min(100, Math.round((kpis.totalViews / totalRecipientsEstimate) * 1000) / 10);
  }, [kpis.totalViews, totalRecipientsEstimate]);
  const acknowledgementNotices = useMemo(
    () => workspace.notices.filter((n) => n.requiresAcknowledgement),
    [workspace.notices],
  );
  const ackKpis = useMemo(() => {
    let acked = 0;
    let pending = 0;
    let notAcked = 0;
    let totalRecipients = 0;
    let totalResponses = 0;
    for (const n of acknowledgementNotices) {
      const estTarget = Math.max(
        n.readCount,
        n.targetScope === "WHOLE_SCHOOL"
          ? Math.max(1, workspace.availableClasses.length) * 40
          : Math.max(1, n.targetClasses.length) * 35,
      );
      totalRecipients += estTarget;
      totalResponses += n.acknowledgementCount;
      if (n.acknowledgementCount > 0) acked += 1;
      else if (n.isExpired || n.status === "ARCHIVED") notAcked += 1;
      else pending += 1;
    }
    const total = acknowledgementNotices.length;
    const ackPct = total > 0 ? Math.round((acked / total) * 1000) / 10 : 0;
    const pendingPct = total > 0 ? Math.round((pending / total) * 1000) / 10 : 0;
    const notAckPct = total > 0 ? Math.round((notAcked / total) * 1000) / 10 : 0;
    const responseRate =
      totalRecipients > 0
        ? Math.min(100, Math.round((totalResponses / totalRecipients) * 1000) / 10)
        : 0;
    return {
      total,
      acked,
      ackPct,
      pending,
      pendingPct,
      notAcked,
      notAckPct,
      totalRecipients,
      responseRate,
    };
  }, [acknowledgementNotices, workspace.availableClasses.length]);

  function exportAcknowledgementsCsv(subset?: SchoolNoticeViewItem[]) {
    const rows = subset && subset.length > 0 ? subset : acknowledgementNotices;
    const header = ["Circular No", "Title", "Category", "Requested On", "Acknowledged", "Views", "Status"];
    const lines = [
      header.join(","),
      ...rows.map((n) =>
        [
          `"${n.circularNumber}"`,
          `"${n.title.replace(/"/g, '""')}"`,
          `"${n.category}"`,
          `"${n.publishDate}"`,
          String(n.acknowledgementCount),
          String(n.readCount),
          `"${n.status}"`,
        ].join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `acknowledgements-report-${todayIso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const allOnPageSelected =
    pagedNotices.length > 0 && pagedNotices.every((n) => selectedIds.includes(n.id));

  return (
    <div className="space-y-4">
      {/* Header Row matching reference */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E4D8FD] bg-[#F6F2FF] text-[#7A38E5] dark:border-[#342F68] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
            {isAcknowledgementsMode ? (
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            ) : isNotificationsMode ? (
              <Bell className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Megaphone className="h-5 w-5" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                {isAcknowledgementsMode
                  ? "Acknowledgements"
                  : isNotificationsMode
                    ? "In-app Notifications"
                    : isAnnouncementsMode
                      ? "Announcements"
                      : "Notice & Communication"}
              </h1>
              <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                {planTier}
              </span>
            </div>
            <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
              {isAcknowledgementsMode
                ? "Track and manage notice, announcement and communication acknowledgements from students, parents and staff."
                : isNotificationsMode
                  ? "Send and manage in-app notifications for students, parents and staff within ScholoNix."
                  : isAnnouncementsMode
                    ? "Create and manage school announcements for students, parents and staff."
                    : "Create and manage school notices, circulars and announcements."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAcknowledgementsMode && (
            <button
              type="button"
              onClick={() => exportAcknowledgementsCsv()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:border-[#8B5CF6] dark:hover:text-[#C4B5FD]"
            >
              <Download className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
              <span>Acknowledgement Report</span>
            </button>
          )}
          {isNotificationsMode && workspace.canManageNotices && (
            <button
              type="button"
              onClick={() => setShowTemplatesModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:border-[#8B5CF6] dark:hover:text-[#C4B5FD]"
            >
              <FileText className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
              <span>Notification Templates</span>
            </button>
          )}
          {!isAcknowledgementsMode && (
            <button
              type="button"
              onClick={() => setActiveTab((prev) => (prev === "history" ? "board" : "history"))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:border-[#8B5CF6] dark:hover:text-[#C4B5FD]"
            >
              <History className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
              <span>{isNotificationsMode ? "History" : "Announcement History"}</span>
            </button>
          )}

          {workspace.canManageNotices && (
            <button
              type="button"
              onClick={() => {
                const next = defaultFormState();
                if (isAnnouncementsMode) next.category = "ANNOUNCEMENT";
                if (isAcknowledgementsMode) next.requiresAcknowledgement = true;
                setForm(next);
                setFeedback(null);
                setActiveTab("composer");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-bold text-white shadow-[0_8px_20px_rgba(70,102,229,0.28)] transition hover:brightness-110 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isAcknowledgementsMode
                  ? "Request Acknowledgement"
                  : isNotificationsMode
                    ? "Create Notification"
                    : isAnnouncementsMode
                      ? "Create Announcement"
                      : "Create Notice"}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* 6 KPI Cards matching reference */}
      {isAcknowledgementsMode ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0EBFE] text-[#7A38E5] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Total Requests
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {ackKpis.total}
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Acknowledged
              </p>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                {ackKpis.acked}{" "}
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-300">
                  ({ackKpis.ackPct}%)
                </span>
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Pending
              </p>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                {ackKpis.pending}{" "}
                <span className="text-[11px] font-bold text-amber-600 dark:text-amber-300">
                  ({ackKpis.pendingPct}%)
                </span>
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
              <X className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Not Acknowledged
              </p>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                {ackKpis.notAcked}{" "}
                <span className="text-[11px] font-bold text-rose-600 dark:text-rose-300">
                  ({ackKpis.notAckPct}%)
                </span>
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
              <Eye className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Total Recipients
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {ackKpis.totalRecipients.toLocaleString()}
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Users className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Response Rate
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {ackKpis.responseRate}%
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <button
          type="button"
          onClick={() => {
            setStatusFilter("ALL");
            setPinnedOnly(false);
            if (!isBoardOrAnnouncements) setActiveTab("board");
            setPage(1);
          }}
          className={`${CARD} flex items-center gap-3 p-3.5 text-left transition hover:border-[#7A38E5]/60 cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0EBFE] text-[#7A38E5] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
            <Megaphone className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
              {isNotificationsMode
                ? "Total Notifications"
                : isAnnouncementsMode
                  ? "Total Announcements"
                  : "Total Notices"}
            </p>
            <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              {kpis.total}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter("PUBLISHED");
            setPinnedOnly(false);
            setActiveTab("board");
            setPage(1);
          }}
          className={`${CARD} flex items-center gap-3 p-3.5 text-left transition hover:border-emerald-400 cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
              {isNotificationsMode ? "Sent" : "Published"}
            </p>
            <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              {kpis.published}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter("SCHEDULED");
            setPinnedOnly(false);
            setActiveTab("board");
            setPage(1);
          }}
          className={`${CARD} flex items-center gap-3 p-3.5 text-left transition hover:border-amber-400 cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
            <Clock className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
              Scheduled
            </p>
            <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              {kpis.scheduled}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter("ARCHIVED");
            setPinnedOnly(false);
            setActiveTab("board");
            setPage(1);
          }}
          className={`${CARD} flex items-center gap-3 p-3.5 text-left transition hover:border-slate-400 cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800/80 dark:text-slate-300">
            <Archive className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
              {isNotificationsMode ? "Failed" : "Archived"}
            </p>
            <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              {isNotificationsMode ? failedNotificationsCount : kpis.archived}
            </p>
          </div>
        </button>

        {isNotificationsMode ? (
          <>
            <div className={`${CARD} flex items-center gap-3 p-3.5`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                <Eye className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                  Total Views
                </p>
                <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {kpis.totalViews.toLocaleString()}
                </p>
              </div>
            </div>
            <div className={`${CARD} flex items-center gap-3 p-3.5`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                  Read
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  {kpis.totalViews.toLocaleString()}{" "}
                  <span className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    ({notificationReadRate}%)
                  </span>
                </p>
              </div>
            </div>
          </>
        ) : isAnnouncementsMode ? (
          <>
            <div className={`${CARD} flex items-center gap-3 p-3.5`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                <Eye className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                  Total Views
                </p>
                <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {kpis.totalViews.toLocaleString()}
                </p>
              </div>
            </div>
            <div className={`${CARD} flex items-center gap-3 p-3.5`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                <Users className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                  Total Recipients
                </p>
                <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {totalRecipientsEstimate.toLocaleString()}
                </p>
              </div>
            </div>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                setStatusFilter("ALL");
                setPinnedOnly((prev) => !prev);
                setActiveTab("board");
                setPage(1);
              }}
              className={`${CARD} flex items-center gap-3 p-3.5 text-left transition hover:border-rose-400 cursor-pointer`}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
                <Pin className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                  Pinned
                </p>
                <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {kpis.pinned}
                </p>
              </div>
            </button>

            <div className={`${CARD} flex items-center gap-3 p-3.5`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                <Eye className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                  Total Views
                </p>
                <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {kpis.totalViews.toLocaleString()}
                </p>
              </div>
            </div>
          </>
        )}
      </div>
      )}

      {/* Compact Workspace Tabs */}
      <div
        role="tablist"
        aria-label="Communication workspace views"
        className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] pb-2 dark:border-[#1E293B]"
      >
        <button
          role="tab"
          type="button"
          aria-selected={activeTab === "board"}
          onClick={() => setActiveTab("board")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
            activeTab === "board"
              ? "bg-[#7A38E5] text-white shadow-xs"
              : "text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          }`}
        >
          <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
          Notice Board
        </button>

        <button
          role="tab"
          type="button"
          aria-selected={activeTab === "announcements"}
          onClick={() => setActiveTab("announcements")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
            activeTab === "announcements"
              ? "bg-[#7A38E5] text-white shadow-xs"
              : "text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          }`}
        >
          <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
          Announcements
        </button>

        {workspace.canManageNotices && (
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === "composer"}
            onClick={() => {
              if (!form.editingId) setForm(defaultFormState());
              setActiveTab("composer");
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
              activeTab === "composer"
                ? "bg-[#7A38E5] text-white shadow-xs"
                : "text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
            }`}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {form.editingId ? "Edit Notice" : "Create Notice"}
          </button>
        )}

        <button
          role="tab"
          type="button"
          aria-selected={activeTab === "notifications"}
          onClick={() => setActiveTab("notifications")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
            activeTab === "notifications"
              ? "bg-[#7A38E5] text-white shadow-xs"
              : "text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          }`}
        >
          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
          In-App Notifications
          {workspace.summary.unreadInAppCount > 0 && (
            <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
              {workspace.summary.unreadInAppCount}
            </span>
          )}
        </button>

        <button
          role="tab"
          type="button"
          aria-selected={activeTab === "acknowledgements"}
          onClick={() => setActiveTab("acknowledgements")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
            activeTab === "acknowledgements"
              ? "bg-[#7A38E5] text-white shadow-xs"
              : "text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          }`}
        >
          <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Acknowledgements
        </button>

        <button
          role="tab"
          type="button"
          aria-selected={activeTab === "history"}
          onClick={() => setActiveTab("history")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
            activeTab === "history"
              ? "bg-[#7A38E5] text-white shadow-xs"
              : "text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          }`}
        >
          <History className="h-3.5 w-3.5" aria-hidden="true" />
          Announcement History
        </button>

        <button
          role="tab"
          type="button"
          aria-selected={activeTab === "chat"}
          onClick={() => setActiveTab("chat")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
            activeTab === "chat"
              ? "bg-[#7A38E5] text-white shadow-xs"
              : "text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
          Live Chat &amp; DMs
        </button>

        <button
          role="tab"
          type="button"
          aria-selected={activeTab === "video"}
          onClick={() => setActiveTab("video")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
            activeTab === "video"
              ? "bg-[#7A38E5] text-white shadow-xs"
              : "text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          }`}
        >
          <Video className="h-3.5 w-3.5" aria-hidden="true" />
          Video Classes
        </button>

        <button
          role="tab"
          type="button"
          aria-selected={activeTab === "realtime"}
          onClick={() => setActiveTab("realtime")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
            activeTab === "realtime"
              ? "bg-gradient-to-r from-[#1535D9] to-[#6815F5] text-white shadow-xs"
              : "text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
          Realtime Hub &amp; Calls
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-bold ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss status message"
            className="rounded-md p-0.5 hover:bg-black/5 cursor-pointer dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* TAB 1: 3-COLUMN NOTICE BOARD / ANNOUNCEMENTS */}
      {isBoardOrAnnouncements && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 items-start">
          {/* LEFT: Categories */}
          <aside className={`${CARD} p-3 xl:col-span-2`}>
            <div className="mb-2.5 flex items-center gap-2 px-1">
              <FolderOpen className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
              <h2 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {isAcknowledgementsMode
                  ? "Acknowledgement Notices"
                  : isNotificationsMode
                    ? "Notification Categories"
                    : isAnnouncementsMode
                      ? "Announcement Categories"
                      : "Notice Categories"}
              </h2>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1 xl:flex-col xl:overflow-visible xl:pb-0">
              {CATEGORY_LIST.map((cat) => {
                const active = categoryFilter === cat.key;
                const count = isAcknowledgementsMode
                  ? cat.key === "ALL"
                    ? acknowledgementNotices.length
                    : acknowledgementNotices.filter((n) => n.category === cat.key).length
                  : categoryCounts[cat.key] ?? 0;
                const displayLabel =
                  cat.key === "ALL"
                    ? isAcknowledgementsMode
                      ? "All Requests"
                      : isNotificationsMode
                        ? "All Notifications"
                        : isAnnouncementsMode
                          ? "All Announcements"
                          : "All Notices"
                    : cat.label;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(cat.key);
                      setPage(1);
                    }}
                    className={`flex shrink-0 items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? "bg-[#F0EBFE] font-bold text-[#5B21B6] dark:bg-[#1D183D] dark:text-[#C4B5FD]"
                        : "text-[#475569] hover:bg-[#F8FAFC] dark:text-[#94A3B8] dark:hover:bg-[#162036]"
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <FileText className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                      <span>{displayLabel}</span>
                    </span>
                    <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-extrabold text-[#475569] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* CENTER: Notices List + Bulk Actions + Pagination */}
          <section className={`${CARD} p-3.5 xl:col-span-6 min-w-0 space-y-3`}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {isAcknowledgementsMode
                    ? `Acknowledgement Responses (${filteredNotices.length})`
                    : isNotificationsMode
                      ? `Notifications (${filteredNotices.length})`
                      : isAnnouncementsMode
                        ? `Announcements (${filteredNotices.length})`
                        : `Notices (${filteredNotices.length})`}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-56">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder={
                      isAcknowledgementsMode
                        ? "Search by title, class, recipient..."
                        : isNotificationsMode
                          ? "Search notification by title or keyword..."
                          : isAnnouncementsMode
                            ? "Search announcement by title or keyword..."
                            : "Search notice by title or keyword..."
                    }
                    aria-label="Search notices"
                    className={`${INPUT} pl-4 py-1.5`}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowFilters((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    showFilters || statusFilter !== "ALL" || pinnedOnly
                      ? "border-[#7A38E5] bg-[#F0EBFE] text-[#7A38E5] dark:bg-[#1D183D] dark:text-[#C4B5FD]"
                      : "border-[#CBD5E1] bg-white text-[#475569] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#94A3B8]"
                  }`}
                >
                  <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Filters</span>
                </button>
              </div>
            </div>

            {showFilters && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="notice-status-filter" className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                    Status:
                  </label>
                  <select
                    id="notice-status-filter"
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value as BoardStatusFilter);
                      setPage(1);
                    }}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    <option value="ALL">All</option>
                    <option value="PUBLISHED">Published</option>
                    <option value="SCHEDULED">Scheduled</option>
                    <option value="DRAFT">Draft</option>
                    <option value="ARCHIVED">Archived</option>
                  </select>
                </div>

                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={pinnedOnly}
                    onChange={(e) => {
                      setPinnedOnly(e.target.checked);
                      setPage(1);
                    }}
                    className="rounded border-[#CBD5E1] text-[#7A38E5] focus:ring-[#7A38E5]"
                  />
                  Pinned Only
                </label>

                {(statusFilter !== "ALL" || pinnedOnly || categoryFilter !== "ALL" || searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("ALL");
                      setPinnedOnly(false);
                      setCategoryFilter("ALL");
                      setSearchQuery("");
                      setPage(1);
                    }}
                    className="ml-auto text-[11px] font-bold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#29D8F5]"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            )}

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto rounded-xl border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] text-[11px] font-bold text-[#475569] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                  <tr>
                    <th className="w-8 px-2.5 py-2.5">
                      <input
                        type="checkbox"
                        checked={allOnPageSelected}
                        onChange={toggleSelectAllOnPage}
                        aria-label="Select all notices on page"
                        className="rounded border-[#CBD5E1] text-[#7A38E5]"
                      />
                    </th>
                    <th className="px-2.5 py-2.5">Title</th>
                    <th className="px-2.5 py-2.5">Target Audience</th>
                    <th className="px-2.5 py-2.5">Publish Date</th>
                    <th className="px-2.5 py-2.5">Expiry Date</th>
                    <th className="px-2.5 py-2.5">Status</th>
                    <th className="px-2.5 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                  {pagedNotices.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-4 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No notices match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    pagedNotices.map((notice) => {
                      const isSelected = selectedNotice?.id === notice.id;
                      const ds = getDisplayStatus(notice, todayIso);
                      const catMeta = CATEGORY_META[notice.category];
                      return (
                        <tr
                          key={notice.id}
                          onClick={() => setSelectedNoticeId(notice.id)}
                          className={`cursor-pointer transition ${
                            isSelected
                              ? "bg-[#F6F2FF]/80 dark:bg-[#1D183D]/70"
                              : "hover:bg-[#F8FAFC] dark:hover:bg-[#162036]/60"
                          }`}
                        >
                          <td
                            className="px-2.5 py-2.5 align-top"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(notice.id)}
                              onChange={() => toggleSelectRow(notice.id)}
                              aria-label={`Select ${notice.title}`}
                              className="mt-0.5 rounded border-[#CBD5E1] text-[#7A38E5]"
                            />
                          </td>
                          <td className="px-2.5 py-2.5">
                            <div className="flex items-start gap-1.5">
                              {notice.isPinned && (
                                <Pin
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500"
                                  aria-label="Pinned"
                                />
                              )}
                              <div className="min-w-0">
                                <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC] line-clamp-1">
                                  {notice.title}
                                </p>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-bold ${catMeta.pillCls}`}
                                  >
                                    {catMeta.label}
                                  </span>
                                  <span className="text-[10px] font-mono font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                    {notice.circularNumber}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-2.5 py-2.5 text-[11px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3 w-3 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                              <span className="line-clamp-1">{formatAudienceSummary(notice)}</span>
                            </span>
                          </td>
                          <td className="px-2.5 py-2.5 whitespace-nowrap text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                            {notice.publishDate}
                          </td>
                          <td className="px-2.5 py-2.5 whitespace-nowrap text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                            {notice.expiryDate || "—"}
                          </td>
                          <td className="px-2.5 py-2.5 whitespace-nowrap">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold ${ds.cls}`}
                            >
                              {ds.label}
                            </span>
                          </td>
                          <td
                            className="relative px-2.5 py-2.5 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`View ${notice.title}`}
                                onClick={() => setSelectedNoticeId(notice.id)}
                                className="rounded-lg p-1 text-[#475569] hover:bg-white hover:text-[#7A38E5] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              {workspace.canManageNotices && (
                                <>
                                  <button
                                    type="button"
                                    aria-label={`Edit ${notice.title}`}
                                    onClick={() => startEditNotice(notice)}
                                    className="rounded-lg p-1 text-[#475569] hover:bg-white hover:text-[#7A38E5] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`More actions for ${notice.title}`}
                                    onClick={() =>
                                      setRowMenuId((prev) => (prev === notice.id ? null : notice.id))
                                    }
                                    className="rounded-lg p-1 text-[#475569] hover:bg-white hover:text-[#7A38E5] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                                  >
                                    <MoreHorizontal className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>

                            {rowMenuId === notice.id && (
                              <div className="absolute right-2 top-9 z-30 w-40 rounded-xl border border-[#CBD5E1] bg-white p-1 text-left shadow-xl dark:border-[#334155] dark:bg-[#0F172A]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRowMenuId(null);
                                    void runAction(
                                      {
                                        action: "TOGGLE_PIN_NOTICE",
                                        noticeId: notice.id,
                                        isPinned: !notice.isPinned,
                                      },
                                      notice.isPinned ? "Unpinned." : "Pinned.",
                                    );
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1D183D]"
                                >
                                  {notice.isPinned ? (
                                    <PinOff className="h-3.5 w-3.5" />
                                  ) : (
                                    <Pin className="h-3.5 w-3.5" />
                                  )}
                                  <span>{notice.isPinned ? "Unpin" : "Pin Notice"}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => startDuplicateNotice(notice)}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1D183D]"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Duplicate</span>
                                </button>
                                {notice.status !== "PUBLISHED" && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRowMenuId(null);
                                      void runAction(
                                        { action: "PUBLISH_NOTICE", noticeId: notice.id },
                                        "Notice published.",
                                      );
                                    }}
                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer dark:text-emerald-300 dark:hover:bg-emerald-950/60"
                                  >
                                    <Send className="h-3.5 w-3.5" />
                                    <span>Publish</span>
                                  </button>
                                )}
                                {notice.status !== "ARCHIVED" && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRowMenuId(null);
                                      void runAction(
                                        { action: "ARCHIVE_NOTICE", noticeId: notice.id },
                                        "Notice archived.",
                                      );
                                    }}
                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1D183D]"
                                  >
                                    <Archive className="h-3.5 w-3.5" />
                                    <span>Archive</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRowMenuId(null);
                                    void runAction(
                                      { action: "DELETE_NOTICE", noticeId: notice.id },
                                      "Notice deleted.",
                                    );
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer dark:text-rose-400 dark:hover:bg-rose-950/60"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="space-y-2 md:hidden">
              {pagedNotices.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] p-4 text-center text-xs font-medium text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
                  No notices match the selected filters.
                </div>
              ) : (
                pagedNotices.map((notice) => {
                  const isSelected = selectedNotice?.id === notice.id;
                  const ds = getDisplayStatus(notice, todayIso);
                  const catMeta = CATEGORY_META[notice.category];
                  return (
                    <div
                      key={notice.id}
                      onClick={() => setSelectedNoticeId(notice.id)}
                      className={`rounded-xl border p-3 transition cursor-pointer ${
                        isSelected
                          ? "border-[#7A38E5] bg-[#F6F2FF]/70 dark:border-[#8B5CF6] dark:bg-[#1D183D]/70"
                          : "border-[#E2E8F0] bg-white dark:border-[#1E293B] dark:bg-[#0B1222]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {notice.isPinned && <Pin className="h-3 w-3 text-rose-500 shrink-0" />}
                            <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                              {notice.title}
                            </p>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span className={`rounded-md px-1.5 py-0.5 font-bold ${catMeta.pillCls}`}>
                              {catMeta.label}
                            </span>
                            <span className="font-mono text-[#64748B] dark:text-[#94A3B8]">
                              {notice.circularNumber}
                            </span>
                          </div>
                        </div>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${ds.cls}`}>
                          {ds.label}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                        <span>{formatAudienceSummary(notice)}</span>
                        <span>{notice.publishDate}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Bottom Bulk Actions & Pagination Footer */}
            <div className="flex flex-col gap-2.5 border-t border-[#E2E8F0] pt-3 sm:flex-row sm:items-center sm:justify-between dark:border-[#1E293B]">
              {workspace.canManageNotices ? (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                  <span className="text-[#475569] dark:text-[#94A3B8]">
                    {selectedIds.length} Selected
                  </span>
                  <button
                    type="button"
                    disabled={selectedIds.length === 0 || busy}
                    onClick={() => void runBulkAction("PUBLISH_NOTICE")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] px-2 py-1 text-[11px] font-bold text-[#0F172A] disabled:opacity-40 hover:border-emerald-500 cursor-pointer disabled:cursor-not-allowed dark:border-[#334155] dark:text-[#E2E8F0]"
                  >
                    <Send className="h-3 w-3" />
                    Publish
                  </button>
                  <button
                    type="button"
                    disabled={selectedIds.length === 0 || busy}
                    onClick={() => void runBulkAction("ARCHIVE_NOTICE")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] px-2 py-1 text-[11px] font-bold text-[#0F172A] disabled:opacity-40 hover:border-[#7A38E5] cursor-pointer disabled:cursor-not-allowed dark:border-[#334155] dark:text-[#E2E8F0]"
                  >
                    <Archive className="h-3 w-3" />
                    Archive
                  </button>
                  <button
                    type="button"
                    disabled={selectedIds.length === 0 || busy}
                    onClick={() => void runBulkAction("DELETE_NOTICE")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] px-2 py-1 text-[11px] font-bold text-rose-600 disabled:opacity-40 hover:border-rose-500 cursor-pointer disabled:cursor-not-allowed dark:border-[#334155] dark:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </button>
                </div>
              ) : (
                <div />
              )}

              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                <div className="flex items-center gap-1">
                  <span>Rows per page:</span>
                  <select
                    aria-label="Rows per page"
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                  >
                    {[10, 25, 50].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
                <span>
                  {filteredNotices.length === 0
                    ? "0 of 0"
                    : `${(safePage - 1) * pageSize + 1}–${Math.min(
                        safePage * pageSize,
                        filteredNotices.length,
                      )} of ${filteredNotices.length}`}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous page"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#CBD5E1] disabled:opacity-40 hover:border-[#7A38E5] cursor-pointer disabled:cursor-not-allowed dark:border-[#334155]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="flex h-7 min-w-[28px] items-center justify-center rounded-lg bg-[#7A38E5] px-2 text-xs font-extrabold text-white">
                    {safePage}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Next page"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#CBD5E1] disabled:opacity-40 hover:border-[#7A38E5] cursor-pointer disabled:cursor-not-allowed dark:border-[#334155]"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* RIGHT: Notice Details Panel */}
          <aside className={`${CARD} p-4 xl:col-span-4 space-y-3.5`}>
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5 dark:border-[#1E293B]">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {isAcknowledgementsMode
                    ? "Acknowledgement Details"
                    : isNotificationsMode
                      ? "Notification Details"
                      : isAnnouncementsMode
                        ? "Announcement Details"
                        : "Notice Details"}
                </h2>
              </div>
              {selectedNotice && (
                <span className="text-[10px] font-mono font-bold text-[#64748B] dark:text-[#94A3B8]">
                  {selectedNotice.circularNumber}
                </span>
              )}
            </div>

            {!selectedNotice ? (
              <p className="py-4 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                Select a notice from the list to inspect its details, attachments, and read tracking.
              </p>
            ) : (
              (() => {
                const ds = getDisplayStatus(selectedNotice, todayIso);
                const ackPct =
                  selectedNotice.readCount > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (selectedNotice.acknowledgementCount / selectedNotice.readCount) * 1000,
                        ) / 10,
                      )
                    : 0;
                return (
                  <div className="space-y-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {selectedNotice.title}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${PRIORITY_BADGE[selectedNotice.priority]}`}>
                            {selectedNotice.priority}
                          </span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${ds.cls}`}>
                            {ds.label}
                          </span>
                        </div>
                      </div>
                      {workspace.canManageNotices && (
                        <button
                          type="button"
                          onClick={() =>
                            void runAction({
                              action: "TOGGLE_PIN_NOTICE",
                              noticeId: selectedNotice.id,
                              isPinned: !selectedNotice.isPinned,
                            })
                          }
                          aria-label={selectedNotice.isPinned ? "Unpin notice" : "Pin notice"}
                          className={`rounded-lg border p-1.5 transition cursor-pointer ${
                            selectedNotice.isPinned
                              ? "border-rose-300 bg-rose-50 text-rose-600 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                              : "border-[#CBD5E1] text-[#64748B] hover:border-[#7A38E5] dark:border-[#334155] dark:text-[#94A3B8]"
                          }`}
                        >
                          {selectedNotice.isPinned ? (
                            <Pin className="h-3.5 w-3.5" />
                          ) : (
                            <PinOff className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                    </div>

                    <div className={`${SUBTLE} space-y-1.5 text-xs`}>
                      <div className="flex items-center gap-2 text-[#334155] dark:text-[#CBD5E1]">
                        <Calendar className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                        <span>
                          <strong>Published:</strong> {selectedNotice.publishDate}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[#334155] dark:text-[#CBD5E1]">
                        <Clock className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                        <span>
                          <strong>Expires:</strong> {selectedNotice.expiryDate || "No expiry"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[#334155] dark:text-[#CBD5E1]">
                        <Users className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                        <span>
                          <strong>Target:</strong> {formatAudienceSummary(selectedNotice)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E2E8F0] dark:border-[#1E293B]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          <Eye className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                          Views: {selectedNotice.readCount}
                          {selectedNotice.requiresAcknowledgement && (
                            <span className="ml-2 text-emerald-700 dark:text-emerald-300">
                              · Acknowledged: {selectedNotice.acknowledgementCount} ({ackPct}%)
                            </span>
                          )}
                        </span>
                        {workspace.canManageNotices && (
                          <button
                            type="button"
                            onClick={() =>
                              setTrackingNoticeId((prev) =>
                                prev === selectedNotice.id ? null : selectedNotice.id,
                              )
                            }
                            className="text-[11px] font-bold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#29D8F5]"
                          >
                            {trackingNoticeId === selectedNotice.id ? "Hide Tracking" : "View Tracking"}
                          </button>
                        )}
                      </div>
                    </div>

                    {trackingNotice && trackingNotice.id === selectedNotice.id && (
                      <div className="rounded-xl border border-[#E4D8FD] bg-[#F6F2FF]/70 p-3 text-xs space-y-2 dark:border-[#342F68] dark:bg-[#1D1538]/70">
                        <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Read &amp; Acknowledgement Tracking
                        </p>
                        <div>
                          <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                            Read Receipts ({trackingNotice.readReceipts?.length ?? 0})
                          </p>
                          {(trackingNotice.readReceipts?.length ?? 0) === 0 ? (
                            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">No reads yet.</p>
                          ) : (
                            <ul className="mt-1 space-y-1">
                              {trackingNotice.readReceipts?.map((r) => (
                                <li
                                  key={r.userId}
                                  className="text-[11px] font-semibold text-[#0F172A] dark:text-[#E2E8F0]"
                                >
                                  {r.userName} ({r.role})
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        {trackingNotice.requiresAcknowledgement && (
                          <div>
                            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                              Acknowledgements ({trackingNotice.acknowledgements?.length ?? 0})
                            </p>
                            {(trackingNotice.acknowledgements?.length ?? 0) === 0 ? (
                              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                                Pending recipient acknowledgements.
                              </p>
                            ) : (
                              <ul className="mt-1 space-y-1">
                                {trackingNotice.acknowledgements?.map((a) => (
                                  <li
                                    key={a.userId}
                                    className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                                  >
                                    {a.userName} ({a.role})
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {isAcknowledgementsMode && (
                      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
                        <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Response Summary
                        </p>
                        <div className="flex items-center gap-3.5">
                          <div
                            className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full"
                            style={{
                              background: `conic-gradient(#10B981 ${ackPct}%, #E2E8F0 ${ackPct}% 100%)`,
                            }}
                          >
                            <div className="flex h-12 w-12 flex-col items-center justify-center rounded-full bg-white text-[10px] font-extrabold text-[#0F172A] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                              <span>{ackPct}%</span>
                            </div>
                          </div>
                          <div className="space-y-1 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                            <p className="flex items-center gap-1.5">
                              <span className="h-2 w-2 rounded-full bg-emerald-500" />
                              Acknowledged: <strong className="text-[#0F172A] dark:text-[#F8FAFC]">{selectedNotice.acknowledgementCount}</strong>
                            </p>
                            <p className="flex items-center gap-1.5">
                              <span className="h-2 w-2 rounded-full bg-amber-400" />
                              Pending:{" "}
                              <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                                {Math.max(0, selectedNotice.readCount - selectedNotice.acknowledgementCount)}
                              </strong>
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    <div>
                      <p className="text-xs font-extrabold text-[#7A38E5] dark:text-[#C4B5FD]">
                        {isNotificationsMode
                          ? "Notification Message"
                          : isAnnouncementsMode
                            ? "Announcement Body"
                            : "Notice Body"}
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
                        {selectedNotice.body}
                      </p>
                    </div>

                    {selectedNotice.attachments.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          <Paperclip className="h-3.5 w-3.5 text-[#7A38E5]" aria-hidden="true" />
                          <span>Attachments ({selectedNotice.attachments.length})</span>
                        </p>
                        <div className="space-y-1.5">
                          {selectedNotice.attachments.map((att) => (
                            <div
                              key={att.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                            >
                              <span className="truncate font-semibold text-[#0F172A] dark:text-[#E2E8F0]">
                                <span>{att.name}</span>
                                {att.sizeKb ? (
                                  <span className="ml-1 text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                                    ({att.sizeKb} KB)
                                  </span>
                                ) : null}
                              </span>
                              {att.fileUrl && (
                                <a
                                  href={att.fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Download ${att.name}`}
                                  className="shrink-0 rounded-lg p-1 text-[#7A38E5] hover:bg-[#F0EBFE] dark:text-[#29D8F5] dark:hover:bg-[#1D183D]"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Recipient Read & Acknowledge Action */}
                    {(!selectedNotice.isReadByMe ||
                      (selectedNotice.requiresAcknowledgement && !selectedNotice.isAcknowledgedByMe)) && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {!selectedNotice.isReadByMe && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction({ action: "MARK_NOTICE_READ", noticeId: selectedNotice.id })
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#E2E8F0]"
                          >
                            <CheckCheck className="h-3.5 w-3.5" />
                            Mark Read
                          </button>
                        )}
                        {selectedNotice.requiresAcknowledgement && !selectedNotice.isAcknowledgedByMe && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(
                                { action: "ACKNOWLEDGE_NOTICE", noticeId: selectedNotice.id },
                                "Circular acknowledged.",
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Acknowledge
                          </button>
                        )}
                      </div>
                    )}

                    {/* Footer Actions: Edit, Duplicate, Archive */}
                    {workspace.canManageNotices && (
                      <div className="grid grid-cols-3 gap-2 border-t border-[#E2E8F0] pt-3 dark:border-[#1E293B]">
                        <button
                          type="button"
                          onClick={() => startEditNotice(selectedNotice)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#7A38E5]" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startDuplicateNotice(selectedNotice)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                        >
                          <Copy className="h-3.5 w-3.5 text-[#4666E5]" />
                          <span>Duplicate</span>
                        </button>
                        {isAcknowledgementsMode ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(
                                { action: "ARCHIVE_NOTICE", noticeId: selectedNotice.id },
                                "Acknowledgement request closed.",
                              )
                            }
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-bold text-[#0F172A] hover:border-rose-400 cursor-pointer dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                          >
                            <Archive className="h-3.5 w-3.5 text-slate-500" />
                            <span>Close Request</span>
                          </button>
                        ) : isNotificationsMode ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(
                                { action: "PUBLISH_NOTICE", noticeId: selectedNotice.id },
                                "Notification resent to targeted recipients.",
                              )
                            }
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-bold text-[#7A38E5] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#29D8F5]"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>Resend</span>
                          </button>
                        ) : selectedNotice.status !== "ARCHIVED" ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(
                                { action: "ARCHIVE_NOTICE", noticeId: selectedNotice.id },
                                "Notice archived.",
                              )
                            }
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-bold text-[#0F172A] hover:border-rose-400 cursor-pointer dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                          >
                            <Archive className="h-3.5 w-3.5 text-slate-500" />
                            <span>Archive</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(
                                { action: "PUBLISH_NOTICE", noticeId: selectedNotice.id },
                                "Notice published.",
                              )
                            }
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-bold text-emerald-700 hover:border-emerald-500 cursor-pointer dark:border-[#334155] dark:bg-[#0D1025] dark:text-emerald-300"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>Publish</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()
            )}
          </aside>
        </div>
      )}

      {/* TAB 2: COMPOSER */}
      {activeTab === "composer" && workspace.canManageNotices && (
        <form onSubmit={handleComposerSubmit} className={`${CARD} p-4 space-y-4`}>
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]">
            <div>
              <h2 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {form.editingId ? "Edit Circular / Notice" : "Create Notice or Circular"}
              </h2>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                Target the whole school or specific classes &amp; roles, schedule publish/expiry dates, and attach files.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("board")}
              className="rounded-xl border border-[#CBD5E1] px-3 py-1.5 text-xs font-bold text-[#475569] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
            >
              Back to Board
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <label
                htmlFor="composer-notice-title"
                className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Notice Title
              </label>
              <input
                id="composer-notice-title"
                aria-label="Notice Title"
                type="text"
                required
                minLength={3}
                maxLength={180}
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="e.g. Annual Function 2026 Guidelines"
                className={INPUT}
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="composer-notice-body"
                className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Circular / Notice Content
              </label>
              <textarea
                id="composer-notice-body"
                aria-label="Circular / Notice Content"
                required
                minLength={5}
                maxLength={6000}
                rows={5}
                value={form.body}
                onChange={(e) => setForm((prev) => ({ ...prev, body: e.target.value }))}
                placeholder="Write the complete notice or circular message..."
                className={INPUT}
              />
            </div>

            <div>
              <label
                htmlFor="composer-category"
                className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Category
              </label>
              <select
                id="composer-category"
                value={form.category}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, category: e.target.value as NoticeCategory }))
                }
                className={INPUT}
              >
                <option value="NOTICE">General</option>
                <option value="CIRCULAR">Academic</option>
                <option value="EXAM">Examination</option>
                <option value="ANNOUNCEMENT">Events</option>
                <option value="HOLIDAY">Holidays</option>
                <option value="FEE">Fee Related</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="composer-priority"
                className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Priority
              </label>
              <select
                id="composer-priority"
                value={form.priority}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, priority: e.target.value as NoticePriority }))
                }
                className={INPUT}
              >
                <option value="NORMAL">Normal</option>
                <option value="IMPORTANT">Important</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="composer-publish-date"
                className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Publish Date
              </label>
              <input
                id="composer-publish-date"
                type="date"
                required
                value={form.publishDate}
                onChange={(e) => setForm((prev) => ({ ...prev, publishDate: e.target.value }))}
                className={INPUT}
              />
            </div>

            <div>
              <label
                htmlFor="composer-expiry-date"
                className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Expiry Date (Optional)
              </label>
              <input
                id="composer-expiry-date"
                type="date"
                value={form.expiryDate}
                onChange={(e) => setForm((prev) => ({ ...prev, expiryDate: e.target.value }))}
                className={INPUT}
              />
            </div>

            <div>
              <label
                htmlFor="composer-target-scope"
                className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Target Scope
              </label>
              <select
                id="composer-target-scope"
                aria-label="Target Scope"
                value={form.targetScope}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    targetScope: e.target.value as NoticeTargetScope,
                  }))
                }
                className={INPUT}
              >
                <option value="WHOLE_SCHOOL">Whole School</option>
                <option value="CLASSES">Specific Classes</option>
              </select>
            </div>

            <div>
              <span className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Audience Roles
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(["ALL", "PARENT", "STUDENT", "TEACHER", "STAFF"] as const).map((role) => {
                  const active = form.audienceRoles.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => toggleAudienceRole(role)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                        active
                          ? "bg-[#7A38E5] text-white"
                          : "border border-[#CBD5E1] text-[#475569] dark:border-[#334155] dark:text-[#94A3B8]"
                      }`}
                    >
                      {role}
                    </button>
                  );
                })}
              </div>
            </div>

            {form.targetScope === "CLASSES" && (
              <div className="md:col-span-2">
                <span className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Select Target Classes
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {workspace.availableClasses.map((cls) => {
                    const active = form.targetClasses.includes(cls.name);
                    return (
                      <button
                        key={cls.name}
                        type="button"
                        onClick={() => toggleClassTarget(cls.name)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                          active
                            ? "bg-[#7A38E5] text-white"
                            : "border border-[#CBD5E1] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#94A3B8]"
                        }`}
                      >
                        {cls.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="md:col-span-2 flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                <input
                  type="checkbox"
                  checked={form.isPinned}
                  onChange={(e) => setForm((prev) => ({ ...prev, isPinned: e.target.checked }))}
                  className="rounded border-[#CBD5E1] text-[#7A38E5]"
                />
                Pin Notice to Top
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                <input
                  type="checkbox"
                  checked={form.requiresAcknowledgement}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, requiresAcknowledgement: e.target.checked }))
                  }
                  className="rounded border-[#CBD5E1] text-[#7A38E5]"
                />
                Require Parent/Student Acknowledgement
              </label>
              {!form.editingId && (
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={form.publishImmediately}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, publishImmediately: e.target.checked }))
                    }
                    className="rounded border-[#CBD5E1] text-[#7A38E5]"
                  />
                  Publish Immediately
                </label>
              )}
            </div>

            {/* Attachments */}
            <div className="md:col-span-2 space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
              <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Attachments (Optional)
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                <input
                  type="text"
                  value={attachmentName}
                  onChange={(e) => setAttachmentName(e.target.value)}
                  placeholder="Attachment title (e.g. Guidelines.pdf)"
                  className={`${INPUT} sm:col-span-2`}
                />
                <input
                  type="text"
                  value={attachmentUrl}
                  onChange={(e) => setAttachmentUrl(e.target.value)}
                  placeholder="https://... or /files/..."
                  className={`${INPUT} sm:col-span-2`}
                />
                <button
                  type="button"
                  onClick={addAttachmentItem}
                  className="rounded-xl border border-[#7A38E5] px-3 py-2 text-xs font-bold text-[#7A38E5] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#C4B5FD] dark:hover:bg-[#1D183D]"
                >
                  Add File
                </button>
              </div>
              {form.attachments.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {form.attachments.map((att) => (
                    <span
                      key={att.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0]"
                    >
                      <Paperclip className="h-3 w-3" />
                      {att.name}
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            attachments: prev.attachments.filter((a) => a.id !== att.id),
                          }))
                        }
                        aria-label={`Remove ${att.name}`}
                        className="text-rose-500 hover:text-rose-700 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setForm(defaultFormState());
                setActiveTab("board");
              }}
              className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-bold text-white shadow-xs hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {form.editingId
                  ? "Save Changes"
                  : form.publishImmediately
                    ? "Publish Circular"
                    : "Save Draft"}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: PERSONAL IN-APP NOTIFICATIONS FEED (shown below board in notifications mode) */}
      {activeTab === "notifications" && (
        <div className={`${CARD} p-4 space-y-3`}>
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]">
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Recent In-App Feed ({workspace.inAppNotifications.length})
            </h2>
            {workspace.summary.unreadInAppCount > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runAction({ action: "MARK_NOTIFICATION_READ" }, "All notifications marked read.")
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] px-3 py-1.5 text-xs font-bold text-[#7A38E5] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#29D8F5]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark All Read
              </button>
            )}
          </div>

          {workspace.inAppNotifications.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              No in-app notifications yet.
            </p>
          ) : (
            <div className="space-y-2">
              {workspace.inAppNotifications.map((notif) => (
                <div
                  key={notif.id}
                  className={`flex flex-col gap-2 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                    notif.isRead
                      ? "border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#0B1222]"
                      : "border-[#7A38E5]/40 bg-[#F6F2FF] dark:border-[#8B5CF6]/50 dark:bg-[#1D1538]"
                  }`}
                >
                  <div className="space-y-0.5">
                    <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {notif.title}
                    </p>
                    <p className="text-xs text-[#475569] dark:text-[#94A3B8]">{notif.message}</p>
                    <p className="text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      {notif.category} · {notif.createdAt.slice(0, 10)}
                    </p>
                  </div>
                  {!notif.isRead && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runAction({
                          action: "MARK_NOTIFICATION_READ",
                          notificationId: notif.id,
                        })
                      }
                      className="shrink-0 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#7A38E5] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#C4B5FD]"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: ANNOUNCEMENT HISTORY */}
      {activeTab === "history" && (
        <div className={`${CARD} p-4 space-y-3`}>
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]">
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Announcement History ({workspace.announcementHistory.length})
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab("board")}
              className="rounded-xl border border-[#CBD5E1] px-3 py-1.5 text-xs font-bold text-[#475569] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
            >
              Back to Notices
            </button>
          </div>

          {workspace.announcementHistory.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              No announcement history events recorded yet.
            </p>
          ) : (
            <div className="space-y-2">
              {workspace.announcementHistory.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-col gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:flex-row sm:items-center sm:justify-between dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <div>
                    <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {ev.summary}
                    </p>
                    <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      By {ev.actorName} ({ev.actorRole}) · {ev.circularNumber}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#F0EBFE] px-2.5 py-0.5 text-[10px] font-extrabold text-[#5B21B6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                    {ev.action}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {(activeTab === "chat" || activeTab === "video") && (
        <ChatVideoWorkspace initialMode={activeTab === "video" ? "video" : "chat"} />
      )}
      {activeTab === "realtime" && (
        <CommsRealtimeWorkspace
          currentUserId={currentUserId}
          currentUserRole={currentUserRole}
        />
      )}

      {/* NOTIFICATION TEMPLATES MODAL */}
      {showTemplatesModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="notification-templates-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs dark:bg-black/65"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xl space-y-4 dark:border-[#334155] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]">
              <h2
                id="notification-templates-title"
                className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Notification Templates
              </h2>
              <button
                type="button"
                onClick={() => setShowTemplatesModal(false)}
                aria-label="Close templates"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2">
              {[
                {
                  title: "Exam Schedule Released",
                  category: "EXAM" as NoticeCategory,
                  body: "The examination schedule for the current term has been released. Please check the Examinations section for the detailed timetable.",
                },
                {
                  title: "Fee Payment Reminder",
                  category: "FEE" as NoticeCategory,
                  body: "Friendly reminder: Please clear the pending term tuition fee before the due date to avoid late fee charges.",
                },
                {
                  title: "Parent-Teacher Meeting Reminder",
                  category: "CIRCULAR" as NoticeCategory,
                  body: "Parents are invited to attend the upcoming Parent-Teacher Meeting to review student attendance and academic progress.",
                },
                {
                  title: "School Holiday Announcement",
                  category: "HOLIDAY" as NoticeCategory,
                  body: "Please note that the school will remain closed on the upcoming holiday. Regular classes will resume the next working day.",
                },
              ].map((tpl) => (
                <button
                  key={tpl.title}
                  type="button"
                  onClick={() => {
                    const next = defaultFormState();
                    next.title = tpl.title;
                    next.category = tpl.category;
                    next.body = tpl.body;
                    setForm(next);
                    setShowTemplatesModal(false);
                    setActiveTab("composer");
                  }}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-left transition hover:border-[#7A38E5] cursor-pointer dark:border-[#1E293B] dark:bg-[#0B1222] dark:hover:border-[#8B5CF6]"
                >
                  <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {tpl.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#475569] dark:text-[#94A3B8] line-clamp-2">
                    {tpl.body}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
