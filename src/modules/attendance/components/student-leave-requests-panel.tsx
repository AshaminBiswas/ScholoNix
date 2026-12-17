"use client";

import React, { useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Hourglass,
  Loader2,
  MessageSquarePlus,
  Paperclip,
  RefreshCw,
  Search,
  UserCheck,
  X,
  XCircle,
} from "lucide-react";
import type { StudentLeaveApplicationItem, StudentLeaveStatus } from "@/modules/school/portals";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";

const INPUT_CLS =
  "w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]";

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_ATTACHMENT_DATA_URL_RE =
  /^data:(?:image\/(?:png|jpeg|jpg|webp|gif)|application\/pdf);base64,[A-Za-z0-9+/=]+$/i;

function statusBadgeClass(status: StudentLeaveStatus): string {
  switch (status) {
    case "APPROVED":
      return "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300";
    case "REJECTED":
      return "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300";
    case "CANCELLED":
      return "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";
    case "PENDING":
    default:
      return "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300";
  }
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] ?? "")
      .join("")
      .toUpperCase() || "ST"
  );
}

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface StudentLeaveRequestsPanelProps {
  initialRequests: StudentLeaveApplicationItem[];
  canApproveRequests: boolean;
  onReviewApplied?: (updated: StudentLeaveApplicationItem) => void;
}

export function StudentLeaveRequestsPanel({
  initialRequests,
  canApproveRequests,
  onReviewApplied,
}: StudentLeaveRequestsPanelProps) {
  const [requests, setRequests] = useState<StudentLeaveApplicationItem[]>(initialRequests);
  const [statusFilter, setStatusFilter] = useState<"ALL" | StudentLeaveStatus>("ALL");
  const [classFilter, setClassFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>(initialRequests[0]?.id ?? "");
  const [remarkDraft, setRemarkDraft] = useState("");
  const [showRemarkInput, setShowRemarkInput] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const kpis = useMemo(() => {
    const total = requests.length;
    const pending = requests.filter((r) => r.status === "PENDING").length;
    const approved = requests.filter((r) => r.status === "APPROVED").length;
    const rejected = requests.filter((r) => r.status === "REJECTED").length;
    return { total, pending, approved, rejected };
  }, [requests]);

  const classOptions = useMemo(
    () => Array.from(new Set(requests.map((r) => r.className).filter(Boolean))).sort(),
    [requests],
  );

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (classFilter !== "ALL" && r.className !== classFilter) return false;
      if (!q) return true;
      return (
        r.studentName.toLowerCase().includes(q) ||
        r.applicationCode.toLowerCase().includes(q) ||
        r.leaveType.toLowerCase().includes(q) ||
        r.requesterName.toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q)
      );
    });
  }, [classFilter, requests, searchQuery, statusFilter]);

  const selectedRequest = useMemo(
    () =>
      filteredRequests.find((r) => r.id === selectedId) ??
      filteredRequests[0] ??
      null,
    [filteredRequests, selectedId],
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch("/api/mobile/leave", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || data?.error || "Unable to refresh leave applications.");
        return;
      }
      const next = (data.applications ?? []) as StudentLeaveApplicationItem[];
      setRequests(next);
      if (next[0] && !next.some((r) => r.id === selectedId)) {
        setSelectedId(next[0].id);
      }
    } catch {
      setError("Network error while loading student leave requests.");
    } finally {
      setRefreshing(false);
    }
  };

  const handleReview = async (
    requestId: string,
    action: "APPROVE" | "REJECT",
    reviewerNote?: string,
  ) => {
    setBusyId(requestId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/mobile/leave", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          requestId,
          ...(reviewerNote?.trim() ? { reviewerNote: reviewerNote.trim() } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message || json?.error || "Failed to submit decision.");
        return;
      }
      const updated = json.application as StudentLeaveApplicationItem;
      setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setRemarkDraft("");
      setShowRemarkInput(false);
      setNotice(
        `Leave application ${updated.applicationCode} marked ${updated.status} — guardian notified.`,
      );
      onReviewApplied?.(updated);
    } catch {
      setError("Network error while reviewing student leave application.");
    } finally {
      setBusyId(null);
    }
  };

  const safeAttachmentDataUrl =
    selectedRequest?.attachmentDataUrl &&
    SAFE_ATTACHMENT_DATA_URL_RE.test(selectedRequest.attachmentDataUrl)
      ? selectedRequest.attachmentDataUrl
      : null;
  const safeImagePreview =
    selectedRequest?.attachmentDataUrl &&
    SAFE_IMAGE_DATA_URL_RE.test(selectedRequest.attachmentDataUrl)
      ? selectedRequest.attachmentDataUrl
      : null;

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
        >
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notice">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Header Card & Summary Strip */}
      <div className={`${STUDENT_CARD_SURFACE} p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Student Leave Applications
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Review parent and student leave requests submitted from the Campus App and School Portal.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#334155] transition hover:bg-[#F8FAFC] disabled:opacity-60 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Refreshing..." : "Refresh Queue"}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 dark:border-amber-800/40 dark:bg-amber-950/25">
            <div className="flex items-center justify-between text-[11px] font-bold text-amber-700 dark:text-amber-300">
              <span>Pending Review</span>
              <Hourglass className="h-3.5 w-3.5" />
            </div>
            <p className="mt-1 text-xl font-black text-amber-900 dark:text-amber-100">
              {kpis.pending}
            </p>
          </div>

          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3 dark:border-emerald-800/40 dark:bg-emerald-950/25">
            <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              <span>Approved</span>
              <CheckCircle2 className="h-3.5 w-3.5" />
            </div>
            <p className="mt-1 text-xl font-black text-emerald-900 dark:text-emerald-100">
              {kpis.approved}
            </p>
          </div>

          <div className="rounded-xl border border-rose-200/80 bg-rose-50/70 p-3 dark:border-rose-800/40 dark:bg-rose-950/25">
            <div className="flex items-center justify-between text-[11px] font-bold text-rose-700 dark:text-rose-300">
              <span>Rejected</span>
              <XCircle className="h-3.5 w-3.5" />
            </div>
            <p className="mt-1 text-xl font-black text-rose-900 dark:text-rose-100">
              {kpis.rejected}
            </p>
          </div>

          <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/70 p-3 dark:border-indigo-800/40 dark:bg-indigo-950/25">
            <div className="flex items-center justify-between text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
              <span>Total Requests</span>
              <FileText className="h-3.5 w-3.5" />
            </div>
            <p className="mt-1 text-xl font-black text-indigo-900 dark:text-indigo-100">
              {kpis.total}
            </p>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className={`${STUDENT_CARD_SURFACE} flex flex-wrap items-center justify-between gap-3 p-3.5`}>
        <div className="flex flex-wrap items-center gap-1.5">
          {(["ALL", "PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const).map((st) => {
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? "bg-[#6D28D9] text-white shadow-xs"
                    : "border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                }`}
              >
                {st === "ALL" ? `All (${kpis.total})` : st}
              </button>
            );
          })}
        </div>

        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          <select
            aria-label="Filter by class"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
          >
            <option value="ALL">All Classes</option>
            {classOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student, ID, guardian, reason..."
              className="w-full rounded-xl border border-[#CBD5E1] bg-white py-1.5 pl-8 pr-3 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            />
          </div>
        </div>
      </div>

      {/* Master-Detail Workspace */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left List */}
        <div className={`${STUDENT_CARD_SURFACE} overflow-hidden lg:col-span-7`}>
          {filteredRequests.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                <CalendarDays className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                No Student Leave Applications Found
              </p>
              <p className="mt-1 max-w-sm text-xs text-[#64748B] dark:text-[#94A3B8]">
                When parents or students submit a leave request from the Campus App or portal, it will appear here for approval.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
              {filteredRequests.map((req) => {
                const isSelected = selectedRequest?.id === req.id;
                return (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(req.id);
                      setShowRemarkInput(false);
                      setRemarkDraft("");
                    }}
                    className={`flex w-full items-start justify-between gap-3 p-4 text-left transition ${
                      isSelected
                        ? "bg-[#F5F3FF] dark:bg-[#1E1B4B]/50"
                        : "hover:bg-[#F8FAFC] dark:hover:bg-[#0F172A]"
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#6D28D9] to-[#4338CA] text-xs font-extrabold text-white">
                        {getInitials(req.studentName)}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {req.studentName}
                          </span>
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {req.className} • {req.sectionName}
                          </span>
                          <span className="rounded-md bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                            {req.applicationCode}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          {req.leaveType} · {req.startDate}
                          {req.endDate !== req.startDate ? ` → ${req.endDate}` : ""} (
                          {req.daysCount} {req.daysCount === 1 ? "day" : "days"})
                        </p>
                        <p className="line-clamp-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                          {req.reason}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusBadgeClass(
                          req.status,
                        )}`}
                      >
                        {req.status}
                      </span>
                      {req.attachmentName ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#6D28D9] dark:text-[#A78BFA]">
                          <Paperclip className="h-3 w-3" />
                          Attached
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Detail Panel */}
        <aside className={`${STUDENT_CARD_SURFACE} p-4 lg:col-span-5`}>
          {!selectedRequest ? (
            <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              Select a student leave application from the list to view full details and approve or reject.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#6D28D9] dark:text-[#A78BFA]">
                    {selectedRequest.applicationCode}
                  </span>
                  <h3 className="mt-0.5 text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {selectedRequest.studentName}
                  </h3>
                  <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    {selectedRequest.className} • Section {selectedRequest.sectionName}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ${statusBadgeClass(
                    selectedRequest.status,
                  )}`}
                >
                  {selectedRequest.status}
                </span>
              </div>

              <div className="divide-y divide-[#E2E8F0] text-xs dark:divide-[#1E293B]">
                <div className="flex items-center justify-between py-2">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Leave Type</span>
                  <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {selectedRequest.leaveType}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Duration</span>
                  <span className="inline-flex items-center gap-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    <Clock className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#A78BFA]" />
                    {selectedRequest.startDate}
                    {selectedRequest.endDate !== selectedRequest.startDate
                      ? ` to ${selectedRequest.endDate}`
                      : ""}{" "}
                    ({selectedRequest.daysCount}d)
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Applied By</span>
                  <span className="inline-flex items-center gap-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    <UserCheck className="h-3.5 w-3.5 text-indigo-500" />
                    {selectedRequest.requesterName} ({selectedRequest.requesterRole})
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Submitted On</span>
                  <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    {new Date(selectedRequest.createdAt).toLocaleString()}
                  </span>
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                  Leave Reason
                </p>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs leading-relaxed text-[#334155] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#CBD5E1]">
                  {selectedRequest.reason}
                </div>
              </div>

              {selectedRequest.attachmentName && (
                <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      <Paperclip className="h-3.5 w-3.5 shrink-0 text-[#6D28D9] dark:text-[#A78BFA]" />
                      <span className="truncate">{selectedRequest.attachmentName}</span>
                      {selectedRequest.attachmentSizeBytes ? (
                        <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                          ({formatFileSize(selectedRequest.attachmentSizeBytes)})
                        </span>
                      ) : null}
                    </span>
                    {safeAttachmentDataUrl && (
                      <a
                        href={safeAttachmentDataUrl}
                        download={selectedRequest.attachmentName || "leave-attachment"}
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#6D28D9] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#5B21B6]"
                      >
                        <Download className="h-3 w-3" />
                        Download
                      </a>
                    )}
                  </div>
                  {safeImagePreview && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={safeImagePreview}
                      alt={`Attachment for ${selectedRequest.applicationCode}`}
                      className="max-h-48 w-full rounded-lg border border-[#E2E8F0] object-contain dark:border-[#1E293B]"
                    />
                  )}
                </div>
              )}

              {selectedRequest.reviewerName && (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]">
                  <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Reviewed by {selectedRequest.reviewerName}
                  </p>
                  {selectedRequest.reviewedAt && (
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {new Date(selectedRequest.reviewedAt).toLocaleString()}
                    </p>
                  )}
                  {selectedRequest.reviewerNote && (
                    <p className="mt-1 text-[#334155] dark:text-[#CBD5E1]">
                      &ldquo;{selectedRequest.reviewerNote}&rdquo;
                    </p>
                  )}
                </div>
              )}

              {canApproveRequests && selectedRequest.status === "PENDING" && (
                <div className="space-y-2.5 pt-1">
                  {showRemarkInput && (
                    <input
                      type="text"
                      maxLength={400}
                      value={remarkDraft}
                      onChange={(e) => setRemarkDraft(e.target.value)}
                      placeholder="Optional note for parent/student..."
                      className={INPUT_CLS}
                    />
                  )}
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={busyId === selectedRequest.id}
                      onClick={() =>
                        void handleReview(selectedRequest.id, "APPROVE", remarkDraft)
                      }
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                    >
                      {busyId === selectedRequest.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === selectedRequest.id}
                      onClick={() =>
                        void handleReview(selectedRequest.id, "REJECT", remarkDraft)
                      }
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRemarkInput((v) => !v)}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300"
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                      Note
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
