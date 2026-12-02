"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, Loader2, Plus, X } from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import { STUDENT_MARK_STATUSES } from "@/modules/attendance/schemas";
import type {
  AttendanceCorrectionRecord,
  AttendanceCorrectionRequestRecord,
  AttendanceSessionRecord,
  StudentMarkStatus,
} from "@/modules/attendance/types";

const INPUT_CLS =
  "w-full rounded-xl border border-[#CAD0EB] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] focus:border-[#663CF6] focus:outline-none dark:border-[#313761] dark:bg-[#10142C] dark:text-[#F3F5FF]";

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

  const [sessionId, setSessionId] = useState(sessions[0]?.id || "");
  const activeSession = sessions.find((s) => s.id === sessionId) ?? sessions[0];
  const entries = activeSession?.entries ?? [];
  const [studentId, setStudentId] = useState(entries[0]?.studentId || "");
  const [requestedStatus, setRequestedStatus] = useState<StudentMarkStatus>("PRESENT");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadRequests = useCallback(async () => {
    try {
      const res = await fetch("/api/school/attendance/corrections");
      const json = await res.json();
      if (res.ok && Array.isArray(json.requests)) {
        setRequests(json.requests as AttendanceCorrectionRequestRecord[]);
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
      setRequests((prev) => [json.request as AttendanceCorrectionRequestRecord, ...prev]);
      setReason("");
    } catch {
      setError("Network error while submitting correction request.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (requestId: string, decision: "APPROVED" | "REJECTED") => {
    setBusyId(requestId);
    setError(null);
    try {
      const res = await fetch("/api/school/attendance/corrections", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, decision }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message || json?.error || "Failed to review request.");
        return;
      }
      const updated = json.request as AttendanceCorrectionRequestRecord;
      setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      if (decision === "APPROVED") {
        onCorrectionApplied();
      }
    } catch {
      setError("Network error while reviewing correction request.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Submit Correction Request */}
      {canSubmitRequest && (
        <div className={`${STUDENT_CARD_SURFACE} p-5 space-y-3`}>
          <div>
            <h2 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
              Request Attendance Correction
            </h2>
            <p className="text-xs text-[#4D5072] dark:text-[#9DA6CC]">
              Submit a formal status correction request for Principal / Admin approval with audit reason.
            </p>
          </div>
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
              {error}
            </div>
          )}

          {sessions.length === 0 ? (
            <p className="text-xs text-[#76799C] dark:text-[#9DA6CC]">
              Mark an attendance session first before requesting corrections.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <select
                aria-label="Attendance session for correction"
                value={sessionId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSessionId(nextId);
                  const found = sessions.find((s) => s.id === nextId);
                  setStudentId(found?.entries?.[0]?.studentId || "");
                }}
                className={INPUT_CLS}
              >
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.attendanceDate} · {s.className}-{s.sectionName} ({s.subjectName})
                  </option>
                ))}
              </select>

              <select
                aria-label="Student for correction"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className={INPUT_CLS}
              >
                {entries.map((ent) => (
                  <option key={ent.studentId} value={ent.studentId}>
                    {ent.studentName} (Currently {ent.status})
                  </option>
                ))}
              </select>

              <select
                aria-label="Requested attendance status"
                value={requestedStatus}
                onChange={(e) => setRequestedStatus(e.target.value as StudentMarkStatus)}
                className={INPUT_CLS}
              >
                {STUDENT_MARK_STATUSES.filter((st) => st !== "HOLIDAY").map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="Reason (e.g. Medical leave note)"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className={INPUT_CLS}
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#663CF6] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#4F27E8] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  <span>Submit</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Pending & Resolved Correction Requests */}
      <div className={`${STUDENT_CARD_SURFACE} p-5 space-y-3`}>
        <h2 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
          Correction Approval Queue ({requests.length})
        </h2>
        {loading ? (
          <p className="text-xs text-[#76799C] dark:text-[#9DA6CC]">
            Loading correction requests...
          </p>
        ) : requests.length === 0 ? (
          <p className="text-xs text-[#76799C] dark:text-[#9DA6CC]">
            No attendance correction requests submitted yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {requests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E9F8] bg-[#FAF8FE]/80 p-3.5 text-xs dark:border-[#272B4D] dark:bg-[#10142C]"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
                      {req.studentName}
                    </span>
                    <span className="font-mono text-[11px] text-[#663CF6] dark:text-[#C4B5FD]">
                      {req.className}-{req.sectionName} · {req.attendanceDate}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        req.status === "APPROVED"
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : req.status === "REJECTED"
                            ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                            : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#4D5072] dark:text-[#9DA6CC]">
                    {req.previousStatus} &rarr; <strong>{req.requestedStatus}</strong> · Reason:{" "}
                    {req.reason} (Requested by {req.requestedByName})
                  </p>
                </div>

                {req.status === "PENDING" && canApproveRequests && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => void handleReview(req.id, "APPROVED")}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => void handleReview(req.id, "REJECTED")}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Immutable Audit Trail */}
      <div className={`${STUDENT_CARD_SURFACE} p-5`}>
        <h2 className="mb-1 text-sm font-bold text-slate-900 dark:text-[#F3F5FF]">
          Attendance Correction Audit Trail
        </h2>
        <p className="mb-4 text-xs text-slate-500 dark:text-[#9CA5C7]">
          Tamper-resistant log of every attendance status edit with actor, timestamp, and reason.
        </p>
        {auditTrail.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-[#8E96BC]">
            No post-submission edits recorded yet.
          </p>
        ) : (
          <div className="space-y-2">
            {auditTrail.map((c) => (
              <div
                key={c.id}
                className="flex flex-col gap-1 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs sm:flex-row sm:items-center sm:justify-between dark:border-[#272B4D] dark:bg-[#0D0F24]"
              >
                <div>
                  <span className="font-bold text-slate-900 dark:text-[#F3F5FF]">
                    {c.studentName}
                  </span>{" "}
                  <span className="font-mono text-[11px] text-slate-500">
                    ({c.attendanceDate})
                  </span>
                  <p className="mt-0.5 text-[11px] text-slate-600 dark:text-[#B4BCE0]">
                    Changed <strong>{c.previousStatus}</strong> &rarr;{" "}
                    <strong>{c.newStatus}</strong> &middot; Reason: {c.reason}
                  </p>
                </div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-[#8E96BC]">
                  By {c.correctedByName}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
