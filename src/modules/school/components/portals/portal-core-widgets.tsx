"use client";

import React, { useState } from "react";
import {
  Bell,
  BookMarked,
  Building2,
  Bus,
  CalendarClock,
  CheckCheck,
  FileDown,
  HelpCircle,
  Receipt,
  Send,
} from "lucide-react";
import type {
  PortalExamScheduleItem,
  PortalHelpdeskCategory,
  PortalHelpdeskRequestItem,
  PortalNotificationItem,
  PortalSchoolInfoSummary,
  StudentPortalPayload,
} from "@/modules/school/portals";

const CARD =
  "rounded-2xl border border-[#F7F9FC] bg-white/95 p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95";
const SUBTLE =
  "rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]";
const INPUT =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";

function formatInr(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
}

export function PortalSchoolInfoBanner({
  schoolInfo,
}: {
  schoolInfo?: PortalSchoolInfoSummary | null;
}) {
  if (!schoolInfo) return null;
  return (
    <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 py-3.5`}>
      <div className="flex items-center gap-3">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
          <Building2 className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {schoolInfo.name} &middot; {schoolInfo.affiliationBoard}
          </p>
          <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
            Code: {schoolInfo.code} &middot; {schoolInfo.category}
            {schoolInfo.city ? ` · ${schoolInfo.city}, ${schoolInfo.state}` : ""}
          </p>
        </div>
      </div>
      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
        Starter Portal Active
      </span>
    </div>
  );
}

export function PortalExamScheduleCard({
  schedules = [],
}: {
  schedules?: PortalExamScheduleItem[];
}) {
  return (
    <section className={CARD}>
      <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
        <CalendarClock className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
        <span>Published Exam Schedule ({schedules.length})</span>
      </h2>
      {schedules.length === 0 ? (
        <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
          No upcoming examination timetable papers scheduled yet.
        </p>
      ) : (
        <div className="mt-4 space-y-2">
          {schedules.slice(0, 6).map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
            >
              <div>
                <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {item.subjectName} &middot;{" "}
                  <span className="font-semibold text-[#4666E5] dark:text-[#C4B5FD]">
                    {item.examTitle}
                  </span>
                </p>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  {item.examDate} &middot; {item.startTime}&ndash;{item.endTime}
                  {item.roomName ? ` · Room ${item.roomName}` : ""}
                </p>
              </div>
              <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[10px] font-bold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                Max {item.maxMarks}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function PortalFeeReceiptsCard({
  feeSummary,
  title = "Fee Dues & Downloadable Receipts",
}: {
  feeSummary: StudentPortalPayload["feeSummary"];
  title?: string;
}) {
  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          <Receipt className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
          <span>{title}</span>
        </h2>
        <span className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
          Outstanding: {formatInr(feeSummary.outstandingPaise)}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
        <div className={SUBTLE}>
          <p className="text-[10px] font-bold uppercase text-[#475569] dark:text-[#94A3B8]">Net Billed</p>
          <p className="mt-0.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {formatInr(Math.max(0, feeSummary.totalFeePaise - feeSummary.concessionPaise))}
          </p>
        </div>
        <div className={SUBTLE}>
          <p className="text-[10px] font-bold uppercase text-[#475569] dark:text-[#94A3B8]">Paid</p>
          <p className="mt-0.5 font-extrabold text-emerald-600 dark:text-emerald-400">
            {formatInr(feeSummary.paidPaise)}
          </p>
        </div>
        <div className={SUBTLE}>
          <p className="text-[10px] font-bold uppercase text-[#475569] dark:text-[#94A3B8]">Due</p>
          <p className="mt-0.5 font-extrabold text-amber-600 dark:text-amber-400">
            {formatInr(feeSummary.outstandingPaise)}
          </p>
        </div>
      </div>

      {feeSummary.recentReceipts.length === 0 ? (
        <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
          No fee receipts issued yet.
        </p>
      ) : (
        <div className="mt-4 space-y-2">
          {feeSummary.recentReceipts.slice(0, 6).map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
            >
              <div>
                <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {r.receiptNumber} &middot; {r.feeHead}
                </p>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  {new Date(r.paymentDate).toLocaleDateString("en-IN")} &middot; {r.paymentMode}
                </p>
              </div>
              <div className="text-right">
                <span className="block font-extrabold text-emerald-600 dark:text-emerald-400">
                  {formatInr(r.amountPaise)}
                </span>
                <a
                  href={`/api/school/fees/receipt/pdf?receiptNumber=${encodeURIComponent(r.receiptNumber)}`}
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-[#4666E5] hover:underline dark:text-[#C4B5FD]"
                >
                  <FileDown className="h-3 w-3" aria-hidden="true" />
                  <span>Receipt PDF</span>
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function PortalLeaderboardSummaryCard({
  summary,
}: {
  summary?: StudentPortalPayload["leaderboardSummary"];
}) {
  if (!summary || !summary.enabled) return null;
  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          <CalendarClock className="h-4 w-4 text-amber-500 dark:text-amber-400" aria-hidden="true" />
          <span>Recognition &amp; Leaderboard · {summary.periodLabel}</span>
        </h2>
        <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
          {summary.totalPoints} pts
        </span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
        <div className={SUBTLE}>
          <span className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            School Rank
          </span>
          <p className="mt-1 text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {summary.schoolRank ? `#${summary.schoolRank}` : "Class Only"}
          </p>
        </div>
        <div className={SUBTLE}>
          <span className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            Class Rank
          </span>
          <p className="mt-1 text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {summary.classRank ? `#${summary.classRank}` : "—"}
          </p>
        </div>
      </div>
      {summary.badges.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {summary.badges.map((b, idx) => (
            <span
              key={`${b.code}-${idx}`}
              className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
            >
              {b.title}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

export function PortalDocumentsAndCertificatesCard({
  certificates = [],
  documents = [],
}: {
  certificates?: NonNullable<StudentPortalPayload["issuedCertificates"]>;
  documents?: NonNullable<StudentPortalPayload["studentDocuments"]>;
}) {
  return (
    <section className={CARD}>
      <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
        <FileDown className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
        <span>
          Documents &amp; Certificates ({certificates.length + documents.length})
        </span>
      </h2>
      {certificates.length === 0 && documents.length === 0 ? (
        <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
          Issued Bonafide/Character/Transfer certificates and verified student documents appear here.
        </p>
      ) : (
        <div className="mt-4 space-y-2">
          {certificates.map((cert) => (
            <div
              key={cert.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
            >
              <div>
                <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {cert.title}{" "}
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    {cert.certificateNumber}
                  </span>
                </p>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Issued {cert.issueDate} · {cert.certificateType}
                </p>
              </div>
              <a
                href={cert.pdfUrl}
                className="inline-flex items-center gap-1 rounded-lg bg-[#7A38E5] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#552AE2]"
              >
                <FileDown className="h-3 w-3" aria-hidden="true" />
                PDF
              </a>
            </div>
          ))}
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
            >
              <div>
                <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {doc.documentTitle}
                </p>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  {doc.category} · {doc.verificationStatus}
                </p>
              </div>
              <a
                href={doc.downloadUrl}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] hover:bg-[#F3F5FC] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <FileDown className="h-3 w-3" aria-hidden="true" />
                Download
              </a>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function PortalLibraryBooksCard({
  books = [],
}: {
  books?: NonNullable<StudentPortalPayload["libraryBooks"]>;
}) {
  return (
    <section className={CARD}>
      <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
        <BookMarked className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
        <span>Library Books Issued ({books.length})</span>
      </h2>
      {books.length === 0 ? (
        <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
          No library books issued or borrowed under this profile yet.
        </p>
      ) : (
        <div className="mt-4 space-y-2">
          {books.slice(0, 6).map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
            >
              <div>
                <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {b.bookTitle}{" "}
                  <span className="rounded-full bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-bold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    {b.accessionCode}
                  </span>
                </p>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Issued {b.issueDate} · Due {b.dueDate}
                  {b.returnDate ? ` · Returned ${b.returnDate}` : ""}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                  b.status === "RETURNED"
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : b.status === "OVERDUE"
                      ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                      : "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                }`}
              >
                {b.status}
                {b.overdueDays > 0 && b.status !== "RETURNED" ? ` (${b.overdueDays}d)` : ""}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function PortalTransportCard({
  transport,
}: {
  transport?: StudentPortalPayload["transportAssignment"];
}) {
  return (
    <section className={CARD}>
      <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
        <Bus className="h-4 w-4 text-[#1FA2FF] dark:text-[#29D8F5]" aria-hidden="true" />
        <span>School Transport Details</span>
      </h2>
      {!transport ? (
        <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
          No school bus or transport route allocated to this student profile yet.
        </p>
      ) : (
        <div className="mt-4 space-y-2.5 text-xs">
          <div className={`${SUBTLE} flex flex-wrap items-center justify-between gap-2`}>
            <div>
              <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {transport.routeCode} · {transport.routeName}
              </p>
              <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                Stop: {transport.stopName} · Pickup {transport.pickupTime} · Drop{" "}
                {transport.dropTime}
              </p>
            </div>
            <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
              {transport.tripMode.replace("_", " ")}
            </span>
          </div>
          <div className={`${SUBTLE} grid grid-cols-1 gap-2 sm:grid-cols-2 text-[11px]`}>
            <div>
              <span className="font-semibold text-[#475569] dark:text-[#94A3B8]">Vehicle</span>
              <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {transport.vehicleCode ?? "—"} ({transport.registrationNumber ?? "TBA"})
              </p>
            </div>
            <div>
              <span className="font-semibold text-[#475569] dark:text-[#94A3B8]">
                Driver &amp; Emergency
              </span>
              <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {transport.driverName ?? "TBA"}
                {transport.driverPhone ? ` · ${transport.driverPhone}` : ""}
                {transport.emergencyContact ? ` (SOS: ${transport.emergencyContact})` : ""}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export function PortalStudyResourcesCard({
  resources = [],
}: {
  resources?: NonNullable<StudentPortalPayload["studyResources"]>;
}) {
  return (
    <section className={CARD}>
      <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
        <FileDown className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
        <span>Study Materials &amp; Resources ({resources.length})</span>
      </h2>
      {resources.length === 0 ? (
        <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
          No study materials assigned to your class yet.
        </p>
      ) : (
        <div className="mt-4 space-y-2">
          {resources.slice(0, 6).map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
            >
              <div>
                <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {item.title}{" "}
                  <span className="rounded-full bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-bold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    {item.resourceType}
                  </span>
                </p>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  {item.subjectName} · {item.className}
                  {item.fileExtension ? ` · .${item.fileExtension}` : ""} ·{" "}
                  {new Date(item.uploadedAt).toLocaleDateString("en-IN")}
                </p>
              </div>
              <a
                href={item.downloadUrl}
                className="inline-flex items-center gap-1 rounded-lg bg-[#7A38E5] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#552AE2]"
              >
                <FileDown className="h-3 w-3" aria-hidden="true" />
                Download
              </a>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function PortalNotificationsAndHelpdeskPanel({
  portalType,
  studentId,
  initialNotifications = [],
  initialRequests = [],
}: {
  portalType: "student" | "parent";
  studentId?: string | null;
  initialNotifications?: PortalNotificationItem[];
  initialRequests?: PortalHelpdeskRequestItem[];
}) {
  const [notifications, setNotifications] = useState<PortalNotificationItem[]>(initialNotifications);
  const [requests, setRequests] = useState<PortalHelpdeskRequestItem[]>(initialRequests);
  const [category, setCategory] = useState<PortalHelpdeskCategory>("GENERAL");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  async function handleMarkAllRead() {
    setBusy(true);
    try {
      const res = await fetch(`/api/school/portals/${portalType}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "MARK_NOTIFICATION_READ", notificationId: "ALL" }),
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitHelpdesk(e: React.FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/school/portals/${portalType}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_HELPDESK_REQUEST",
          studentId: studentId ?? null,
          category,
          subject: subject.trim(),
          message: message.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ticket) {
        setStatusMsg(json?.error?.message || "Unable to submit request.");
        return;
      }
      setRequests((prev) => [json.ticket as PortalHelpdeskRequestItem, ...prev]);
      setSubject("");
      setMessage("");
      setStatusMsg("Helpdesk request submitted to school office.");
    } catch {
      setStatusMsg("Network error submitting request.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* In-App Notifications */}
      <section className={CARD}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <Bell className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
            <span>In-App Notifications ({unreadCount} unread)</span>
          </h2>
          {unreadCount > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleMarkAllRead()}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4666E5] hover:underline dark:text-[#C4B5FD]"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mark All Read</span>
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
            No unread portal notifications right now.
          </p>
        ) : (
          <div className="mt-4 space-y-2 max-h-64 overflow-y-auto">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                  n.isRead
                    ? "border-[#F7F9FC] bg-[#F9FAFE] dark:border-[#1E293B] dark:bg-[#0B1222]"
                    : "border-[#C4B5FD] bg-[#F5F2FF] dark:border-[#5B45A8] dark:bg-[#1D1538]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{n.title}</p>
                  <span className="text-[10px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                    {n.category}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">{n.message}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Helpdesk & Contact Request Entry */}
      <section className={CARD}>
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          <HelpCircle className="h-4 w-4 text-[#1FA2FF] dark:text-[#29D8F5]" aria-hidden="true" />
          <span>School Helpdesk &amp; Contact Request</span>
        </h2>

        {statusMsg && (
          <p className="mt-2 text-xs font-bold text-[#4666E5] dark:text-[#C4B5FD]">{statusMsg}</p>
        )}

        <form onSubmit={handleSubmitHelpdesk} className="mt-3 space-y-2.5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <select
              aria-label="Helpdesk Category"
              value={category}
              onChange={(e) => setCategory(e.target.value as PortalHelpdeskCategory)}
              className={INPUT}
            >
              <option value="GENERAL">General Query</option>
              <option value="ATTENDANCE">Attendance Correction</option>
              <option value="EXAMS">Exams &amp; Marks</option>
              <option value="FEES">Fee &amp; Receipts</option>
              <option value="TIMETABLE">Timetable</option>
              <option value="TRANSPORT">Transport</option>
            </select>
            <input
              required
              minLength={3}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Request subject (e.g. Fee receipt query)"
              className={`${INPUT} sm:col-span-2`}
            />
          </div>
          <textarea
            rows={2}
            required
            minLength={5}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe your request for the school office..."
            className={INPUT}
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#4666E5] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Submit Request</span>
          </button>
        </form>

        {requests.length > 0 && (
          <div className="mt-4 space-y-2 max-h-40 overflow-y-auto">
            {requests.slice(0, 5).map((req) => (
              <div
                key={req.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
              >
                <div className="min-w-0">
                  <p className="truncate font-bold text-[#0F172A] dark:text-[#F8FAFC]">{req.subject}</p>
                  <p className="truncate text-[10px] text-[#475569] dark:text-[#94A3B8]">
                    {req.category} &middot; {req.replyNote || req.message}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-extrabold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                  {req.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
