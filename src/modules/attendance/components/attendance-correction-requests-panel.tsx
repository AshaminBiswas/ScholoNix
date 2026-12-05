"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FileText,
  Hourglass,
  Loader2,
  MessageSquarePlus,
  Plus,
  Search,
  UserCheck,
  X,
  XCircle,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import { STUDENT_MARK_STATUSES } from "@/modules/attendance/schemas";
import type {
  AttendanceCorrectionRecord,
  AttendanceCorrectionRequestRecord,
  AttendanceSessionRecord,
  StudentMarkStatus,
} from "@/modules/attendance/types";

const INPUT_CLS =
  "w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]";

function markPillClass(status: StudentMarkStatus): string {
  switch (status) {
    case "PRESENT":
      return "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300";
    case "ABSENT":
      return "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300";
    case "LATE":
      return "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300";
    case "LEAVE":
    case "EXCUSED":
    case "HALF_DAY":
      return "bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300";
    default:
      return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
  }
}

function requestStatusPill(status: AttendanceCorrectionRequestRecord["status"]): string {
  if (status === "APPROVED") {
    return "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300";
  }
  if (status === "REJECTED") {
    return "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300";
  }
  return "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "CR";
}

export function AttendanceCorrectionRequestsPanel({
  sessions,
  auditTrail,
  canSubmitRequest,
  canApproveRequests,
  onCorrectionApplied,
}: {
  sessions: AttendanceSessionRecord[];
  auditTrail: AttendanceCorrectionRecord[];
  canSubmitRequest: boolean;
  canApproveRequests: boolean;
  onCorrectionApplied: () => void;
}) {
  const [requests, setRequests] = useState<AttendanceCorrectionRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showNewForm, setShowNewForm] = useState(false);
  const [sessionId, setSessionId] = useState(sessions[0]?.id || "");
  const activeSession = sessions.find((s) => s.id === sessionId) ?? sessions[0];
  const entries = activeSession?.entries ?? [];
  const [studentId, setStudentId] = useState(entries[0]?.studentId || "");
  const [requestedStatus, setRequestedStatus] = useState<StudentMarkStatus>("PRESENT");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [classFilter, setClassFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [requesterFilter, setRequesterFilter] = useState("ALL");
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [remarkDraft, setRemarkDraft] = useState("");
  const [showRemarkInput, setShowRemarkInput] = useState(false);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(1);

  const loadRequests = useCallback(async () => {
    try {
      const res = await fetch("/api/school/attendance/corrections");
      const json = await res.json();
      if (res.ok && Array.isArray(json.requests)) {
        const list = json.requests as AttendanceCorrectionRequestRecord[];
        setRequests(list);
        if (list[0]) {
          setSelectedRequestId((prev) => prev ?? list[0]!.id);
        }
      }
    } catch {
      // ignore initial error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!sessionId || !studentId || !reason.trim()) {
      setError("Select session, student, and provide a correction reason.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/school/attendance/corrections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          studentId,
          requestedStatus,
          reason: reason.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message || json?.error || "Unable to submit correction request.");
        return;
      }
      const created = json.request as AttendanceCorrectionRequestRecord;
      setRequests((prev) => [created, ...prev]);
      setSelectedRequestId(created.id);
      setReason("");
      setShowNewForm(false);
    } catch {
      setError("Network error while submitting correction request.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (
    requestId: string,
    decision: "APPROVED" | "REJECTED",
    reviewNote?: string,
  ) => {
    setBusyId(requestId);
    setError(null);
    try {
      const res = await fetch("/api/school/attendance/corrections", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId,
          decision,
          ...(reviewNote?.trim() ? { reviewNote: reviewNote.trim() } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message || json?.error || "Failed to review request.");
        return;
      }
      const updated = json.request as AttendanceCorrectionRequestRecord;
      setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setRemarkDraft("");
      setShowRemarkInput(false);
      if (decision === "APPROVED") {
        onCorrectionApplied();
      }
    } catch {
      setError("Network error while reviewing correction request.");
    } finally {
      setBusyId(null);
    }
  };

  const kpis = useMemo(() => {
    const total = requests.length;
    const pending = requests.filter((r) => r.status === "PENDING").length;
    const approved = requests.filter((r) => r.status === "APPROVED").length;
    const rejected = requests.filter((r) => r.status === "REJECTED").length;
    const reviewedDurations = requests
      .filter((r) => r.reviewedAt && r.createdAt)
      .map((r) => Math.max(0, new Date(r.reviewedAt!).getTime() - new Date(r.createdAt).getTime()));
    const avgDays =
      reviewedDurations.length > 0
        ? Math.round(
            (reviewedDurations.reduce((a, b) => a + b, 0) /
              reviewedDurations.length /
              86_400_000) *
              10,
          ) / 10
        : 0;
    return { total, pending, approved, rejected, avgDays };
  }, [requests]);

  const classOptions = useMemo(
    () => Array.from(new Set(requests.map((r) => r.className).filter(Boolean))).sort(),
    [requests],
  );
  const requesterOptions = useMemo(
    () => Array.from(new Set(requests.map((r) => r.requestedByName).filter(Boolean))).sort(),
    [requests],
  );

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((r) => {
      if (classFilter !== "ALL" && r.className !== classFilter) return false;
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (requesterFilter !== "ALL" && r.requestedByName !== requesterFilter) return false;
      if (!q) return true;
      return (
        r.studentName.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q)
      );
    });
  }, [classFilter, requesterFilter, requests, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRequests.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const pagedRequests = useMemo(() => {
    const start = (safePage - 1) * rowsPerPage;
    return filteredRequests.slice(start, start + rowsPerPage);
  }, [filteredRequests, rowsPerPage, safePage]);

  const selectedRequest = useMemo(
    () =>
      filteredRequests.find((r) => r.id === selectedRequestId) ??
      filteredRequests[0] ??
      null,
    [filteredRequests, selectedRequestId],
  );

  return (
    <div className="space-y-5">
      {/* 5-Card KPI Strip */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <div className={`${STUDENT_CARD_SURFACE} flex items-center gap-3 p-4`}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">{kpis.total}</p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
              Total Requests
            </p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} flex items-center gap-3 p-4`}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
            <Hourglass className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">{kpis.pending}</p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">Pending</p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} flex items-center gap-3 p-4`}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">{kpis.approved}</p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">Approved</p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} flex items-center gap-3 p-4`}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
            <XCircle className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">{kpis.rejected}</p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">Rejected</p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} flex items-center gap-3 p-4`}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              {kpis.avgDays} Days
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
              Avg. Resolution Time
            </p>
          </div>
        </div>
      </div>

      {/* Search + Filter + New Request Bar */}
      <div className={`${STUDENT_CARD_SURFACE} flex flex-wrap items-center justify-between gap-3 p-3.5`}>
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            aria-label="Search correction requests"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search by student name, reason, or request ID..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by class"
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
          >
            <option value="ALL">All Classes</option>
            {classOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
          >
            <option value="ALL">All Status</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </select>

          <select
            aria-label="Filter by requester"
            value={requesterFilter}
            onChange={(e) => {
              setRequesterFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
          >
            <option value="ALL">All Requesters</option>
            {requesterOptions.map((reqName) => (
              <option key={reqName} value={reqName}>
                {reqName}
              </option>
            ))}
          </select>

          {canSubmitRequest && (
            <button
              type="button"
              onClick={() => setShowNewForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95"
            >
              <Plus className="h-3.5 w-3.5" />
              New Request
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Collapsible New Correction Request Form */}
      {canSubmitRequest && showNewForm && (
        <div className={`${STUDENT_CARD_SURFACE} space-y-3 p-5`}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Request Attendance Correction
              </h2>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                Submit a formal status correction request for Principal / Admin approval with audit reason.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:border-[#334155] dark:text-[#94A3B8]"
            >
              Close
            </button>
          </div>

          {sessions.length === 0 ? (
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Mark an attendance session first before submitting a correction request.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Session
                </label>
                <select
                  value={activeSession?.id || ""}
                  onChange={(e) => {
                    const nextSessId = e.target.value;
                    setSessionId(nextSessId);
                    const nextSess = sessions.find((s) => s.id === nextSessId);
                    setStudentId(nextSess?.entries?.[0]?.studentId || "");
                  }}
                  className={INPUT_CLS}
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.attendanceDate} &middot; {s.className}-{s.sectionName} ({s.subjectName})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Student
                </label>
                <select
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className={INPUT_CLS}
                >
                  {entries.map((entry) => (
                    <option key={entry.studentId} value={entry.studentId}>
                      {entry.studentName} ({entry.status})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Requested Status
                </label>
                <select
                  value={requestedStatus}
                  onChange={(e) => setRequestedStatus(e.target.value as StudentMarkStatus)}
                  className={INPUT_CLS}
                >
                  {STUDENT_MARK_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={submitting || !studentId}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Submit Request
                </button>
              </div>
              <div className="md:col-span-4">
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Provide detailed reason for correction (e.g. medical certificate submitted, biometric mismatch)..."
                  className={INPUT_CLS}
                />
              </div>
            </form>
          )}
        </div>
      )}

      {/* Main 2-Column Master-Detail Layout */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left: Correction Requests Table */}
        <section className={`${STUDENT_CARD_SURFACE} p-5 xl:col-span-8`}>
          {loading ? (
            <p className="py-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              Loading correction requests...
            </p>
          ) : pagedRequests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-10 text-center text-xs text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
              No correction requests match the selected filters.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[740px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2.5 pr-2">#</th>
                      <th className="py-2.5 pr-3">Request ID</th>
                      <th className="py-2.5 pr-3">Student Name</th>
                      <th className="py-2.5 pr-3">Class &amp; Sec</th>
                      <th className="py-2.5 pr-3">Date</th>
                      <th className="py-2.5 pr-2">Current</th>
                      <th className="py-2.5 pr-2">Requested</th>
                      <th className="py-2.5 pr-3">Requested By</th>
                      <th className="py-2.5 pr-2">Status</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                    {pagedRequests.map((req, idx) => {
                      const rowNum = (safePage - 1) * rowsPerPage + idx + 1;
                      const isSelected = selectedRequest?.id === req.id;
                      const shortId = req.id.slice(0, 8).toUpperCase();
                      return (
                        <tr
                          key={req.id}
                          onClick={() => setSelectedRequestId(req.id)}
                          className={`cursor-pointer transition ${
                            isSelected
                              ? "bg-indigo-50/60 dark:bg-indigo-500/10"
                              : "hover:bg-slate-50/70 dark:hover:bg-[#0B1222]/60"
                          }`}
                        >
                          <td className="py-2.5 pr-2 font-semibold text-slate-500">{rowNum}</td>
                          <td className="py-2.5 pr-3 font-mono text-[11px] font-bold text-slate-700 dark:text-[#CBD5E1]">
                            CR-{shortId}
                          </td>
                          <td className="py-2.5 pr-3 font-bold text-slate-900 dark:text-[#F8FAFC]">
                            {req.studentName}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600 dark:text-[#CBD5E1]">
                            {req.className} - {req.sectionName}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-600 dark:text-[#CBD5E1]">
                            {req.attendanceDate}
                          </td>
                          <td className="py-2.5 pr-2">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${markPillClass(
                                req.previousStatus,
                              )}`}
                            >
                              {req.previousStatus}
                            </span>
                          </td>
                          <td className="py-2.5 pr-2">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${markPillClass(
                                req.requestedStatus,
                              )}`}
                            >
                              {req.requestedStatus}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-slate-700 dark:text-[#CBD5E1]">
                            {req.requestedByName}
                          </td>
                          <td className="py-2.5 pr-2">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${requestStatusPill(
                                req.status,
                              )}`}
                            >
                              {req.status}
                            </span>
                          </td>
                          <td
                            className="py-2.5 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`Inspect request for ${req.studentName}`}
                                onClick={() => setSelectedRequestId(req.id)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-indigo-600 hover:bg-indigo-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-indigo-400"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              {canApproveRequests && req.status === "PENDING" && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busyId === req.id}
                                    aria-label={`Approve request for ${req.studentName}`}
                                    onClick={() => handleReview(req.id, "APPROVED")}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === req.id}
                                    aria-label={`Reject request for ${req.studentName}`}
                                    onClick={() => handleReview(req.id, "REJECTED")}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-[#1E293B] dark:text-[#94A3B8]">
                <span>
                  Showing {(safePage - 1) * rowsPerPage + 1} &ndash;{" "}
                  {Math.min(safePage * rowsPerPage, filteredRequests.length)} of{" "}
                  {filteredRequests.length} requests
                </span>
                <div className="flex items-center gap-2">
                  <span>Rows per page:</span>
                  <select
                    value={rowsPerPage}
                    onChange={(e) => {
                      setRowsPerPage(Number(e.target.value));
                      setPage(1);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white disabled:opacity-40 dark:border-[#1E293B] dark:bg-[#0B1222]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-2 text-xs font-bold text-white">
                    {safePage}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white disabled:opacity-40 dark:border-[#1E293B] dark:bg-[#0B1222]"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Right: Request Details Drawer Card */}
        <aside className={`${STUDENT_CARD_SURFACE} flex flex-col justify-between p-5 xl:col-span-4`}>
          {!selectedRequest ? (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
              Select a correction request to inspect full details and review history.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-[#1E293B]">
                <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                  <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  Request Details
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${requestStatusPill(
                    selectedRequest.status,
                  )}`}
                >
                  {selectedRequest.status}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-violet-100 text-xs font-extrabold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                    {getInitials(selectedRequest.studentName)}
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                      {selectedRequest.studentName}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-[#94A3B8]">
                      CR-{selectedRequest.id.slice(0, 8).toUpperCase()}
                    </p>
                  </div>
                </div>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:bg-[#0B1222] dark:text-[#CBD5E1]">
                  {selectedRequest.className} - {selectedRequest.sectionName}
                </span>
              </div>

              <div className="divide-y divide-slate-100 text-xs dark:divide-[#1E293B]">
                <div className="flex items-center justify-between py-2">
                  <span className="text-slate-500 dark:text-[#94A3B8]">Attendance Date</span>
                  <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                    {selectedRequest.attendanceDate}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-slate-500 dark:text-[#94A3B8]">Current Status</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${markPillClass(
                      selectedRequest.previousStatus,
                    )}`}
                  >
                    {selectedRequest.previousStatus}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-slate-500 dark:text-[#94A3B8]">Requested Status</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${markPillClass(
                      selectedRequest.requestedStatus,
                    )}`}
                  >
                    {selectedRequest.requestedStatus}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-slate-500 dark:text-[#94A3B8]">Requested By</span>
                  <span className="inline-flex items-center gap-1 font-bold text-slate-900 dark:text-[#F8FAFC]">
                    <UserCheck className="h-3.5 w-3.5 text-indigo-500" />
                    {selectedRequest.requestedByName}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-slate-500 dark:text-[#94A3B8]">Requested On</span>
                  <span className="font-semibold text-slate-700 dark:text-[#CBD5E1]">
                    {new Date(selectedRequest.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-bold text-slate-600 dark:text-[#94A3B8]">
                  Reason
                </p>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#CBD5E1]">
                  {selectedRequest.reason}
                </div>
              </div>

              {selectedRequest.reviewedByName && (
                <p className="text-[11px] font-semibold text-slate-500 dark:text-[#94A3B8]">
                  Reviewed by {selectedRequest.reviewedByName}
                  {selectedRequest.reviewNote ? ` — "${selectedRequest.reviewNote}"` : ""}
                </p>
              )}

              {canApproveRequests && selectedRequest.status === "PENDING" && (
                <div className="space-y-2.5 pt-1">
                  {showRemarkInput && (
                    <input
                      type="text"
                      value={remarkDraft}
                      onChange={(e) => setRemarkDraft(e.target.value)}
                      placeholder="Optional review remark..."
                      className={INPUT_CLS}
                    />
                  )}
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={busyId === selectedRequest.id}
                      onClick={() => handleReview(selectedRequest.id, "APPROVED", remarkDraft)}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === selectedRequest.id}
                      onClick={() => handleReview(selectedRequest.id, "REJECTED", remarkDraft)}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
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
                      Remark
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* Applied Correction Audit Trail */}
      {auditTrail.length > 0 && (
        <div className={`${STUDENT_CARD_SURFACE} space-y-2 p-5`}>
          <h3 className="text-xs font-black uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
            Applied Correction Audit Trail ({auditTrail.length})
          </h3>
          <div className="space-y-2">
            {auditTrail.slice(0, 12).map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs dark:border-[#1E293B]"
              >
                <span>
                  <strong className="text-[#0F172A] dark:text-[#F8FAFC]">{c.studentName}</strong> (
                  {c.attendanceDate}): {c.previousStatus} &rarr; <strong>{c.newStatus}</strong>
                </span>
                <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  By {c.correctedByName} &middot; {c.reason}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
