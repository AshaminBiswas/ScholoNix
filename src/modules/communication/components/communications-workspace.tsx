"use client";

import React, { useMemo, useState } from "react";
import {
  Archive,
  Bell,
  CheckCheck,
  CheckCircle2,
  Edit3,
  Eye,
  History,
  Megaphone,
  Paperclip,
  Pin,
  PinOff,
  Plus,
  Search,
  Send,
  Trash2,
  Users,
} from "lucide-react";
import type {
  CommunicationsWorkspaceSnapshot,
  NoticeAttachmentRecord,
  NoticeAudienceRole,
  NoticeCategory,
  NoticePriority,
  NoticeStatus,
  NoticeTargetScope,
  SchoolNoticeViewItem,
} from "@/modules/communication/types";

const CARD =
  "rounded-2xl border border-[#E5E8F5] bg-white/95 p-5 shadow-xs dark:border-[#272B4D] dark:bg-[#141731]/95";
const SUBTLE =
  "rounded-xl border border-[#E5E8F5] bg-[#F9FAFE] p-3.5 dark:border-[#272B4D] dark:bg-[#10132C]";
const INPUT =
  "w-full rounded-xl border border-[#D4DAF0] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] placeholder:text-[#76799C] focus:border-[#663CF6] focus:outline-none focus:ring-2 focus:ring-[#663CF6]/20 dark:border-[#2F355E] dark:bg-[#0D1025] dark:text-[#F3F5FF] dark:placeholder:text-[#7E87B5]";

type WorkspaceTab = "board" | "composer" | "notifications" | "history";

const STATUS_BADGE: Record<NoticeStatus, string> = {
  PUBLISHED: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  DRAFT: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  ARCHIVED: "bg-slate-100 text-slate-600 dark:bg-slate-800/70 dark:text-slate-300",
};

const PRIORITY_BADGE: Record<NoticePriority, string> = {
  NORMAL: "bg-[#F1F3FC] text-[#4D5072] dark:bg-[#1D2246] dark:text-[#B4BDD9]",
  IMPORTANT: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  URGENT: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
};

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
}: {
  initialWorkspace: CommunicationsWorkspaceSnapshot;
  planTier: string;
}) {
  const [workspace, setWorkspace] = useState<CommunicationsWorkspaceSnapshot>(initialWorkspace);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("board");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [form, setForm] = useState<ComposerFormState>(defaultFormState);
  const [attachmentName, setAttachmentName] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [trackingNoticeId, setTrackingNoticeId] = useState<string | null>(null);

  const filteredNotices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workspace.notices.filter((n) => {
      if (categoryFilter !== "ALL" && n.category !== categoryFilter) return false;
      if (statusFilter !== "ALL" && n.status !== statusFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        n.circularNumber.toLowerCase().includes(q)
      );
    });
  }, [workspace.notices, categoryFilter, statusFilter, searchQuery]);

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

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className={`${CARD} flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <div className="flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-[#663CF6] dark:text-[#A78BFA]" aria-hidden="true" />
            <h1 className="text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              Notice &amp; Communication – Core
            </h1>
            <span className="rounded-full bg-[#EDE7FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
              {planTier}
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-[#4D5072] dark:text-[#9DA6CC]">
            Publish circulars, pin urgent announcements, target classes/sections, and track read acknowledgements.
          </p>
        </div>
        {workspace.canManageNotices && (
          <button
            type="button"
            onClick={() => {
              setForm(defaultFormState());
              setFeedback(null);
              setActiveTab("composer");
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#663CF6] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#552AE2]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New Circular / Notice
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={CARD}>
          <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            Published Circulars
          </span>
          <p className="mt-2 text-2xl font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            {workspace.summary.publishedCount}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            {workspace.summary.draftCount} drafts · {workspace.summary.archivedCount} archived
          </p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            Pinned &amp; Important
          </span>
          <p className="mt-2 text-2xl font-extrabold text-[#663CF6] dark:text-[#C4B5FD]">
            {workspace.summary.pinnedCount}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            Highlighted at top of notice board
          </p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            Pending Acknowledgements
          </span>
          <p className="mt-2 text-2xl font-extrabold text-amber-600 dark:text-amber-400">
            {workspace.summary.acknowledgementRequiredCount}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            Active circulars awaiting your confirmation
          </p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            Unread In-App Alerts
          </span>
          <p className="mt-2 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {workspace.summary.unreadInAppCount}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            Real-time announcement alerts
          </p>
        </div>
      </div>

      {/* Micro-Structure Tabs */}
      <nav
        aria-label="Communication Workspace Sections"
        role="tablist"
        className="flex flex-wrap gap-2 rounded-2xl border border-[#E5E8F5] bg-white/90 p-2 dark:border-[#272B4D] dark:bg-[#141731]/90"
      >
        {[
          { id: "board" as const, label: `Notice Board (${workspace.notices.length})`, icon: Megaphone, show: true },
          {
            id: "composer" as const,
            label: form.editingId ? "Edit Circular" : "Create Notice / Circular",
            icon: Edit3,
            show: workspace.canManageNotices,
          },
          {
            id: "notifications" as const,
            label: `In-App Notifications (${workspace.summary.unreadInAppCount})`,
            icon: Bell,
            show: true,
          },
          {
            id: "history" as const,
            label: `Announcement History (${workspace.announcementHistory.length})`,
            icon: History,
            show: true,
          },
        ]
          .filter((t) => t.show)
          .map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  selected
                    ? "bg-[#663CF6] text-white shadow-xs"
                    : "text-[#4D5072] hover:bg-[#F3F5FC] hover:text-[#08093B] dark:text-[#B5BCEA] dark:hover:bg-[#1C2043] dark:hover:text-[#F3F5FF]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
      </nav>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* TAB 1: Notice Board */}
      {activeTab === "board" && (
        <div className="space-y-4">
          <div className={`${CARD} grid grid-cols-1 gap-3 sm:grid-cols-3`}>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#76799C]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search notices and circulars"
                placeholder="Search title, circular no., or text..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`${INPUT} pl-8`}
              />
            </div>
            <select
              aria-label="Filter notices by category"
              className={INPUT}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="ALL">All Categories</option>
              <option value="CIRCULAR">Circulars</option>
              <option value="NOTICE">Notices</option>
              <option value="ANNOUNCEMENT">Announcements</option>
              <option value="EXAM">Examinations</option>
              <option value="FEE">Fees</option>
              <option value="HOLIDAY">Holidays</option>
            </select>
            <select
              aria-label="Filter notices by status"
              className={INPUT}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              <option value="PUBLISHED">Published</option>
              {workspace.canManageNotices && <option value="DRAFT">Drafts</option>}
              {workspace.canManageNotices && <option value="ARCHIVED">Archived</option>}
            </select>
          </div>

          {filteredNotices.length === 0 ? (
            <div className={`${CARD} text-center py-10`}>
              <Megaphone className="mx-auto h-9 w-9 text-[#663CF6] dark:text-[#A78BFA]" />
              <p className="mt-2 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                No Notices Match Filter
              </p>
              <p className="mt-1 text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                Adjust filters or publish a school circular to notify recipients.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredNotices.map((notice) => (
                <article key={notice.id} className={CARD}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {notice.isPinned && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#663CF6] px-2 py-0.5 text-[10px] font-extrabold text-white">
                            <Pin className="h-3 w-3" aria-hidden="true" />
                            Pinned
                          </span>
                        )}
                        <span className="rounded-full bg-[#EDE7FF] px-2 py-0.5 text-[10px] font-extrabold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                          {notice.circularNumber}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${STATUS_BADGE[notice.status]}`}>
                          {notice.status}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${PRIORITY_BADGE[notice.priority]}`}>
                          {notice.priority}
                        </span>
                        <span className="rounded-full bg-[#F1F3FC] px-2 py-0.5 text-[10px] font-bold text-[#4D5072] dark:bg-[#1D2246] dark:text-[#B4BDD9]">
                          {notice.category}
                        </span>
                      </div>
                      <h2 className="text-base font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                        {notice.title}
                      </h2>
                      <p className="text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
                        Publish: {notice.publishDate}
                        {notice.expiryDate ? ` · Expires: ${notice.expiryDate}` : ""} · Target:{" "}
                        {notice.targetScope === "WHOLE_SCHOOL"
                          ? "Whole School"
                          : `Classes: ${notice.targetClasses.join(", ")}${
                              notice.targetSections.length > 0
                                ? ` (Sec ${notice.targetSections.join(", ")})`
                                : ""
                            }`}{" "}
                        · Audience: {notice.audienceRoles.join(", ")} · By {notice.createdByName}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {!notice.isReadByMe ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction({ action: "MARK_NOTICE_READ", noticeId: notice.id })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#D4DAF0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#08093B] hover:bg-[#F3F5FC] dark:border-[#2F355E] dark:bg-[#10132C] dark:text-[#F3F5FF] dark:hover:bg-[#1A1F44]"
                        >
                          <Eye className="h-3 w-3" aria-hidden="true" />
                          Mark Read
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Read
                        </span>
                      )}

                      {notice.requiresAcknowledgement &&
                        notice.status === "PUBLISHED" &&
                        (!notice.isAcknowledgedByMe ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                { action: "ACKNOWLEDGE_NOTICE", noticeId: notice.id },
                                "Notice acknowledged.",
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-[#042416]"
                          >
                            <CheckCheck className="h-3 w-3" aria-hidden="true" />
                            Acknowledge
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-[#EDE7FF] px-2 py-1 text-[10px] font-bold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                            Acknowledged
                          </span>
                        ))}
                    </div>
                  </div>

                  <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-[#1B1D45] dark:text-[#DCE1F9]">
                    {notice.body}
                  </p>

                  {notice.attachments.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {notice.attachments.map((att) => (
                        <span
                          key={att.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DAF0] bg-[#F7F8FD] px-2.5 py-1 text-[11px] font-semibold text-[#1B1D45] dark:border-[#2F355E] dark:bg-[#10132C] dark:text-[#DCE1F9]"
                        >
                          <Paperclip className="h-3 w-3 text-[#663CF6] dark:text-[#A78BFA]" />
                          {att.fileUrl ? (
                            <a
                              href={att.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="underline hover:text-[#663CF6] dark:hover:text-[#C4B5FD]"
                            >
                              {att.name}
                            </a>
                          ) : (
                            <span>{att.name}</span>
                          )}
                        </span>
                      ))}
                    </div>
                  )}

                  {workspace.canManageNotices && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E8F5] pt-3 dark:border-[#272B4D]">
                      <div className="flex items-center gap-3 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
                        <span>Reads: {notice.readCount}</span>
                        <span>Acknowledgements: {notice.acknowledgementCount}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setTrackingNoticeId((cur) => (cur === notice.id ? null : notice.id))
                          }
                          className="inline-flex items-center gap-1 font-bold text-[#663CF6] hover:underline dark:text-[#C4B5FD]"
                        >
                          <Users className="h-3 w-3" aria-hidden="true" />
                          {trackingNoticeId === notice.id ? "Hide Tracking" : "View Tracking"}
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {notice.status !== "ARCHIVED" && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditNotice(notice)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#D4DAF0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1B1D45] hover:bg-[#F3F5FC] dark:border-[#2F355E] dark:bg-[#10132C] dark:text-[#DCE1F9]"
                            >
                              <Edit3 className="h-3 w-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                runAction({
                                  action: "TOGGLE_PIN_NOTICE",
                                  noticeId: notice.id,
                                  isPinned: !notice.isPinned,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-[#D4DAF0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1B1D45] hover:bg-[#F3F5FC] dark:border-[#2F355E] dark:bg-[#10132C] dark:text-[#DCE1F9]"
                            >
                              {notice.isPinned ? (
                                <>
                                  <PinOff className="h-3 w-3" />
                                  Unpin
                                </>
                              ) : (
                                <>
                                  <Pin className="h-3 w-3" />
                                  Pin
                                </>
                              )}
                            </button>
                          </>
                        )}
                        {notice.status === "DRAFT" && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                runAction(
                                  { action: "PUBLISH_NOTICE", noticeId: notice.id },
                                  "Notice published.",
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#663CF6] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#552AE2]"
                            >
                              <Send className="h-3 w-3" />
                              Publish
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                runAction(
                                  { action: "DELETE_NOTICE", noticeId: notice.id },
                                  "Draft deleted.",
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </button>
                          </>
                        )}
                        {notice.status === "PUBLISHED" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                { action: "ARCHIVE_NOTICE", noticeId: notice.id },
                                "Notice archived.",
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-[#D4DAF0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#4D5072] hover:bg-[#F3F5FC] dark:border-[#2F355E] dark:bg-[#10132C] dark:text-[#9EA4C8]"
                          >
                            <Archive className="h-3 w-3" />
                            Archive
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {workspace.canManageNotices && trackingNotice?.id === notice.id && (
                    <div className={`${SUBTLE} mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2`}>
                      <div>
                        <p className="text-[11px] font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                          Read Receipts ({notice.readReceipts?.length ?? 0})
                        </p>
                        {(notice.readReceipts?.length ?? 0) === 0 ? (
                          <p className="mt-1 text-[11px] text-[#5E638B] dark:text-[#98A0CA]">
                            No read receipts recorded yet.
                          </p>
                        ) : (
                          <ul className="mt-1.5 space-y-1 text-[11px] text-[#4D5072] dark:text-[#B4BDD9]">
                            {notice.readReceipts!.slice(0, 12).map((r) => (
                              <li key={r.userId}>
                                {r.userName} ({r.role})
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      <div>
                        <p className="text-[11px] font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                          Acknowledgements ({notice.acknowledgements?.length ?? 0})
                        </p>
                        {(notice.acknowledgements?.length ?? 0) === 0 ? (
                          <p className="mt-1 text-[11px] text-[#5E638B] dark:text-[#98A0CA]">
                            No acknowledgements yet.
                          </p>
                        ) : (
                          <ul className="mt-1.5 space-y-1 text-[11px] text-[#4D5072] dark:text-[#B4BDD9]">
                            {notice.acknowledgements!.slice(0, 12).map((a) => (
                              <li key={a.userId}>
                                {a.userName} ({a.role})
                                {a.note ? ` — "${a.note}"` : ""}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Create / Edit Composer */}
      {activeTab === "composer" && workspace.canManageNotices && (
        <section className={CARD} aria-label="Circular and Notice Composer">
          <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            {form.editingId ? "Edit Notice / Circular" : "Create School Notice or Circular"}
          </h2>
          <form onSubmit={handleComposerSubmit} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="notice-title"
                  className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                >
                  Notice Title
                </label>
                <input
                  id="notice-title"
                  className={INPUT}
                  placeholder="e.g. Winter Uniform Transition & PTM Schedule"
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="notice-category"
                  className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                >
                  Category
                </label>
                <select
                  id="notice-category"
                  className={INPUT}
                  value={form.category}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, category: e.target.value as NoticeCategory }))
                  }
                >
                  <option value="CIRCULAR">School Circular</option>
                  <option value="NOTICE">Notice Board</option>
                  <option value="ANNOUNCEMENT">Announcement</option>
                  <option value="EXAM">Examination</option>
                  <option value="FEE">Fee Reminder</option>
                  <option value="HOLIDAY">Holiday</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="notice-body"
                className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
              >
                Circular / Notice Content
              </label>
              <textarea
                id="notice-body"
                rows={4}
                className={INPUT}
                placeholder="Write the official notice details for parents, students, and staff..."
                value={form.body}
                onChange={(e) => setForm((p) => ({ ...p, body: e.target.value }))}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label
                  htmlFor="notice-priority"
                  className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                >
                  Priority Flag
                </label>
                <select
                  id="notice-priority"
                  className={INPUT}
                  value={form.priority}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, priority: e.target.value as NoticePriority }))
                  }
                >
                  <option value="NORMAL">Normal</option>
                  <option value="IMPORTANT">Important</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="notice-publish-date"
                  className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                >
                  Publish Date
                </label>
                <input
                  id="notice-publish-date"
                  type="date"
                  className={INPUT}
                  value={form.publishDate}
                  onChange={(e) => setForm((p) => ({ ...p, publishDate: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="notice-expiry-date"
                  className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                >
                  Expiry Date (Optional)
                </label>
                <input
                  id="notice-expiry-date"
                  type="date"
                  className={INPUT}
                  value={form.expiryDate}
                  onChange={(e) => setForm((p) => ({ ...p, expiryDate: e.target.value }))}
                />
              </div>
              <div>
                <label
                  htmlFor="notice-target-scope"
                  className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                >
                  Target Scope
                </label>
                <select
                  id="notice-target-scope"
                  className={INPUT}
                  value={form.targetScope}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      targetScope: e.target.value as NoticeTargetScope,
                    }))
                  }
                >
                  <option value="WHOLE_SCHOOL">Whole School</option>
                  <option value="CLASSES">Selected Classes &amp; Sections</option>
                </select>
              </div>
            </div>

            {form.targetScope === "CLASSES" && (
              <div className={SUBTLE}>
                <p className="text-[11px] font-bold text-[#08093B] dark:text-[#F3F5FF]">
                  Select Target Classes
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {workspace.availableClasses.map((cls) => {
                    const selected = form.targetClasses.includes(cls.name);
                    return (
                      <button
                        key={cls.name}
                        type="button"
                        onClick={() => toggleClassTarget(cls.name)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                          selected
                            ? "border-[#663CF6] bg-[#663CF6] text-white"
                            : "border-[#D4DAF0] bg-white text-[#1B1D45] dark:border-[#2F355E] dark:bg-[#0D1025] dark:text-[#DCE1F9]"
                        }`}
                      >
                        {cls.name}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3">
                  <label
                    htmlFor="notice-target-sections"
                    className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                  >
                    Optional Section Filter (comma-separated, e.g. A, B — blank for all sections)
                  </label>
                  <input
                    id="notice-target-sections"
                    className={INPUT}
                    placeholder="e.g. A, B"
                    value={form.targetSections.join(", ")}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        targetSections: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      }))
                    }
                  />
                </div>
              </div>
            )}

            <div className={SUBTLE}>
              <p className="text-[11px] font-bold text-[#08093B] dark:text-[#F3F5FF]">
                Audience Roles
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(["ALL", "PARENT", "STUDENT", "TEACHER", "STAFF"] as const).map((r) => {
                  const selected = form.audienceRoles.includes(r);
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => toggleAudienceRole(r)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                        selected
                          ? "border-[#663CF6] bg-[#663CF6] text-white"
                          : "border-[#D4DAF0] bg-white text-[#1B1D45] dark:border-[#2F355E] dark:bg-[#0D1025] dark:text-[#DCE1F9]"
                      }`}
                    >
                      {r}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={SUBTLE}>
              <p className="text-[11px] font-bold text-[#08093B] dark:text-[#F3F5FF]">
                Attachments (Circular PDFs / Links)
              </p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  className={INPUT}
                  placeholder="Attachment title (e.g. Exam Datesheet PDF)"
                  value={attachmentName}
                  onChange={(e) => setAttachmentName(e.target.value)}
                />
                <input
                  className={INPUT}
                  placeholder="Document URL (https://... or /files/...)"
                  value={attachmentUrl}
                  onChange={(e) => setAttachmentUrl(e.target.value)}
                />
                <button
                  type="button"
                  onClick={addAttachmentItem}
                  className="rounded-xl border border-[#D4DAF0] bg-white px-3 py-2 text-xs font-bold text-[#1B1D45] hover:bg-[#EDEFFE] dark:border-[#2F355E] dark:bg-[#0D1025] dark:text-[#DCE1F9]"
                >
                  Add Attachment
                </button>
              </div>
              {form.attachments.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {form.attachments.map((att) => (
                    <span
                      key={att.id}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#EDE7FF] px-2.5 py-1 text-[11px] font-bold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]"
                    >
                      {att.name}
                      <button
                        type="button"
                        aria-label={`Remove ${att.name}`}
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            attachments: p.attachments.filter((a) => a.id !== att.id),
                          }))
                        }
                        className="ml-1 text-rose-600 dark:text-rose-400"
                      >
                        &times;
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.isPinned}
                  onChange={(e) => setForm((p) => ({ ...p, isPinned: e.target.checked }))}
                />
                Pin to top of Notice Board
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.requiresAcknowledgement}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, requiresAcknowledgement: e.target.checked }))
                  }
                />
                Require acknowledgement tracking
              </label>
              {!form.editingId && (
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.publishImmediately}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, publishImmediately: e.target.checked }))
                    }
                  />
                  Publish immediately &amp; send in-app notification
                </label>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              {form.editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setForm(defaultFormState());
                    setActiveTab("board");
                  }}
                  className="rounded-xl border border-[#D4DAF0] bg-white px-4 py-2 text-xs font-bold text-[#4D5072] dark:border-[#2F355E] dark:bg-[#10132C] dark:text-[#9EA4C8]"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#663CF6] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#552AE2] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                {form.editingId
                  ? "Update Circular"
                  : form.publishImmediately
                    ? "Publish Circular"
                    : "Save Draft"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB 3: In-App Notifications */}
      {activeTab === "notifications" && (
        <section className={CARD} aria-label="In-App Notifications Feed">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              <Bell className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
              <span>In-App Notifications ({workspace.inAppNotifications.length})</span>
            </h2>
            {workspace.summary.unreadInAppCount > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(
                    { action: "MARK_NOTIFICATION_READ", notificationId: "ALL" },
                    "All notifications marked as read.",
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[#D4DAF0] bg-white px-2.5 py-1 text-xs font-bold text-[#08093B] dark:border-[#2F355E] dark:bg-[#10132C] dark:text-[#F3F5FF]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>
          <div className="mt-4 space-y-2">
            {workspace.inAppNotifications.length === 0 ? (
              <p className="text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                No in-app announcement alerts yet.
              </p>
            ) : (
              workspace.inAppNotifications.map((item) => (
                <div
                  key={item.id}
                  className={`${SUBTLE} ${
                    item.isRead ? "opacity-80" : "border-l-4 border-l-[#663CF6]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{item.title}</p>
                    <span className="rounded-full bg-[#EDE7FF] px-2 py-0.5 text-[10px] font-bold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                      {item.isRead ? "Read" : "Unread"} · {item.category}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                    {item.message}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* TAB 4: Announcement History */}
      {activeTab === "history" && (
        <section className={CARD} aria-label="Announcement History Timeline">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            <History className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
            <span>Announcement History ({workspace.announcementHistory.length})</span>
          </h2>
          <div className="mt-4 space-y-2">
            {workspace.announcementHistory.length === 0 ? (
              <p className="text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                No circular lifecycle events recorded yet.
              </p>
            ) : (
              workspace.announcementHistory.map((ev) => (
                <div
                  key={ev.id}
                  className={`${SUBTLE} flex flex-wrap items-center justify-between gap-2 text-xs`}
                >
                  <div>
                    <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{ev.summary}</p>
                    <p className="text-[11px] text-[#5E638B] dark:text-[#98A0CA]">
                      {ev.circularNumber} · {ev.actorName} ({ev.actorRole})
                    </p>
                  </div>
                  <span className="rounded-full bg-[#F1F3FC] px-2.5 py-0.5 text-[10px] font-extrabold text-[#4D5072] dark:bg-[#1D2246] dark:text-[#B4BDD9]">
                    {ev.action}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
}
