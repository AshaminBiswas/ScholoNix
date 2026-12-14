"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Headphones,
  Home,
  Info,
  Loader2,
  Mail,
  Phone,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import {
  ADMISSION_STATUS_META,
  type AdmissionApplicationRecord,
} from "@/modules/school/admissions/types";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";

interface ApplicationSubmittedViewProps {
  schoolName: string;
  schoolSlug: string;
  schoolContactEmail?: string | null;
  schoolContactPhone?: string | null;
  application: AdmissionApplicationRecord;
  onAdmitNow?: (applicationId: string) => Promise<void>;
  onViewApplications: () => void;
  onSubmitAnother: () => void;
}

function formatSubmittedTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(parsed);
}

export function ApplicationSubmittedView({
  schoolName,
  schoolSlug,
  schoolContactEmail,
  schoolContactPhone,
  application,
  onAdmitNow,
  onViewApplications,
  onSubmitAnother,
}: ApplicationSubmittedViewProps) {
  const [copiedField, setCopiedField] = useState<"appId" | "studentId" | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [admittingNow, setAdmittingNow] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const autoDownloadedIdRef = useRef<string | null>(null);

  const statusMeta = ADMISSION_STATUS_META[application.status] ?? ADMISSION_STATUS_META.UNDER_REVIEW;
  const dashboardHref = buildSchoolRoute(schoolSlug);
  const helpHref = buildSchoolRoute(schoolSlug, "help");
  const admissionTypeLabel =
    application.admissionType === "TRANSFER" ? "Admission (Transfer)" : "Fresh Admission";
  const pdfBaseUrl =
    application.generatedPdfUrl ||
    `/api/school/admissions/applications/${encodeURIComponent(application.id)}/pdf?schoolSlug=${encodeURIComponent(schoolSlug)}`;
  const pdfInlineUrl = `${pdfBaseUrl}${pdfBaseUrl.includes("?") ? "&" : "?"}disposition=inline`;
  const pdfFilename = `${application.applicationCode}${
    application.studentIdNumber ? `_${application.studentIdNumber}` : ""
  }_Application.pdf`;

  const handleCopy = async (field: "appId" | "studentId", value: string) => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(value);
      }
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const triggerPdfDownload = useCallback(
    async (isAutoTrigger: boolean) => {
      if (
        typeof window === "undefined" ||
        typeof URL.createObjectURL !== "function" ||
        typeof fetch !== "function"
      ) {
        return;
      }

      setDownloadingPdf(true);
      try {
        const res = await fetch(pdfBaseUrl, { method: "GET" });
        if (!res || !res.ok) {
          throw new Error(`Unable to generate PDF (HTTP ${res?.status ?? 500}).`);
        }
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = blobUrl;
        link.download = pdfFilename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);
        setPdfNotice(
          isAutoTrigger
            ? `A4 PDF (${pdfFilename}) auto-generated & downloaded.`
            : `Downloaded ${pdfFilename}.`,
        );
      } catch (err: unknown) {
        if (!isAutoTrigger) {
          setPdfNotice(err instanceof Error ? err.message : "Failed to download PDF.");
        }
      } finally {
        setDownloadingPdf(false);
      }
    },
    [pdfBaseUrl, pdfFilename],
  );

  useEffect(() => {
    if (autoDownloadedIdRef.current === application.id) return;
    autoDownloadedIdRef.current = application.id;
    void triggerPdfDownload(true);
  }, [application.id, triggerPdfDownload]);

  const handleDownloadApplication = () => {
    void triggerPdfDownload(false);
  };

  return (
    <div className="space-y-4">
      {/* Header matching mockup */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight dark:text-[#F8FAFC]">
            Application Submitted!
          </h2>
          <p className="mt-1 text-xs sm:text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
            Your admission application has been successfully submitted.
          </p>
        </div>

        <button
          type="button"
          onClick={onSubmitAnother}
          className="inline-flex w-fit items-center gap-1.5 rounded-[10px] border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:border-[#1FA2FF]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>New Form Entry</span>
        </button>
      </div>

      {/* Main Confirmation Card */}
      <section className="relative overflow-hidden rounded-[24px] border border-[#E2E8F0] bg-gradient-to-b from-white via-[#F6F2FF] to-[#F3F0FF]/80 p-4 sm:p-4 shadow-sm dark:border-[#1E293B] dark:from-[#0F172A] dark:via-[#161938] dark:to-[#1B1840]">
        {/* Celebratory Icon + Confetti accents */}
        <div className="relative mx-auto flex max-w-md flex-col items-center text-center pt-2">
          <div className="relative mb-4 flex items-center justify-center" aria-hidden="true">
            <span className="absolute -left-16 -top-1 h-2 w-4 -rotate-12 rounded-full bg-rose-400/80" />
            <span className="absolute -left-24 top-6 h-2 w-3 rotate-45 rounded-full bg-sky-400/80" />
            <span className="absolute -left-12 bottom-0 h-2.5 w-2.5 rotate-12 rounded-sm bg-amber-400/85" />
            <span className="absolute -right-16 -top-2 h-2 w-4 rotate-12 rounded-full bg-amber-400/85" />
            <span className="absolute -right-24 top-5 h-2 w-3 -rotate-45 rounded-full bg-violet-400/80" />
            <span className="absolute -right-12 bottom-1 h-2.5 w-2.5 -rotate-12 rounded-sm bg-emerald-400/80" />

            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-lg shadow-emerald-500/25 ring-8 ring-emerald-100 dark:ring-emerald-950/60">
              <Check className="h-8 w-8 stroke-[3]" />
            </div>
          </div>

          <h3 className="text-xl sm:text-2xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            Application Submitted Successfully!
          </h3>
          <p className="mt-2 text-xs sm:text-sm font-bold text-[#1E293B] dark:text-[#E2E8F0]">
            Thank you for applying to {schoolName}.
          </p>
          <p className="mt-1 text-xs text-[#475569] dark:text-[#94A3B8]">
            Your application has been received and is under review by our admissions team.
          </p>
        </div>

        {/* Inner Application Details Card */}
        <div className="mx-auto mt-4 max-w-4xl rounded-[20px] border border-[#E2E8F0] bg-white/95 p-4 shadow-xs dark:border-[#334155] dark:bg-[#0B1222]/90">
          <div className="flex items-center gap-2 border-b border-[#EDEFF8] pb-3 mb-4 dark:border-[#1E293B]">
            <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </span>
            <h4 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Application Details
            </h4>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3 text-xs">
            {/* Left column */}
            <div className="space-y-3">
              <div className="flex items-center justify-between sm:justify-start gap-3">
                <span className="w-32 shrink-0 text-[#475569] dark:text-[#94A3B8]">
                  Application ID
                </span>
                <div className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#F6F2FF] px-2.5 py-1 font-mono font-extrabold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <span>{application.applicationCode}</span>
                  <button
                    type="button"
                    onClick={() => handleCopy("appId", application.applicationCode)}
                    aria-label="Copy Application ID"
                    className="rounded p-0.5 text-[#7A38E5] hover:bg-white/70 cursor-pointer dark:text-[#D8C8FE] dark:hover:bg-[#0F172A]"
                  >
                    {copiedField === "appId" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {application.studentIdNumber && (
                <div className="flex items-center justify-between sm:justify-start gap-3">
                  <span className="w-32 shrink-0 text-[#475569] dark:text-[#94A3B8]">
                    Student ID
                  </span>
                  <div className="inline-flex items-center gap-1.5 rounded-[9px] bg-emerald-50 px-2.5 py-1 font-mono font-extrabold text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70">
                    <span>{application.studentIdNumber}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy("studentId", application.studentIdNumber!)}
                      aria-label="Copy Student ID"
                      className="rounded p-0.5 text-emerald-700 hover:bg-white/70 cursor-pointer dark:text-emerald-300 dark:hover:bg-[#0F172A]"
                    >
                      {copiedField === "studentId" ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-3">
                <span className="w-32 shrink-0 text-[#475569] dark:text-[#94A3B8]">
                  Student Name
                </span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  : &nbsp;{application.studentName}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="w-32 shrink-0 text-[#475569] dark:text-[#94A3B8]">
                  Grade Applying For
                </span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  : &nbsp;{application.gradeApplied}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="w-32 shrink-0 text-[#475569] dark:text-[#94A3B8]">
                  Admission Type
                </span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  : &nbsp;{admissionTypeLabel}
                </span>
              </div>
            </div>

            {/* Right column */}
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="w-32 shrink-0 text-[#475569] dark:text-[#94A3B8]">
                  Application Date
                </span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {formatSubmittedTimestamp(application.appliedAt)}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="w-32 shrink-0 text-[#475569] dark:text-[#94A3B8]">
                  Academic Year
                </span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {application.academicYear}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="w-32 shrink-0 text-[#475569] dark:text-[#94A3B8]">
                  Status
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusMeta.bgClass} ${statusMeta.textClass} ${statusMeta.borderClass}`}
                >
                  <Check className="h-3 w-3" aria-hidden="true" />
                  <span>{statusMeta.label}</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* What Happens Next Info Box */}
        <div className="mx-auto mt-4 max-w-4xl rounded-[16px] border border-[#E4D8FD] bg-[#F5F2FF]/80 px-4 py-3.5 flex items-start gap-3 dark:border-[#372D6B] dark:bg-[#19163C]">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#7A38E5] text-white">
            <Info className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="text-xs">
            <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              {application.status === "ADMITTED" ? "Student Admitted" : "What Happens Next?"}
            </p>
            <p className="mt-0.5 text-[#475569] leading-relaxed dark:text-[#94A3B8]">
              {application.status === "ADMITTED"
                ? `${application.studentName} is now admitted${application.admissionNumber ? ` (Admission No: ${application.admissionNumber})` : ""} and appears in the Admitted List.`
                : "This application is currently Under Review. Click Admit Student Now below to move this student directly into the Admitted List, or review it later from Applications."}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          {application.status !== "ADMITTED" && onAdmitNow && (
            <button
              type="button"
              disabled={admittingNow}
              onClick={async () => {
                setAdmittingNow(true);
                try {
                  await onAdmitNow(application.id);
                } finally {
                  setAdmittingNow(false);
                }
              }}
              className="inline-flex items-center gap-2 rounded-[12px] bg-gradient-to-r from-[#059669] via-[#10B981] to-[#0D9488] px-4 py-2.5 text-xs font-bold text-white shadow-md transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
            >
              {admittingNow ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{admittingNow ? "Admitting..." : "Admit Student Now"}</span>
            </button>
          )}

          <Link
            href={dashboardHref}
            className="inline-flex items-center gap-2 rounded-[12px] bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2.5 text-xs font-bold text-white shadow-md transition hover:opacity-95"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Go to Dashboard</span>
          </Link>

          <button
            type="button"
            disabled={downloadingPdf}
            onClick={handleDownloadApplication}
            className="inline-flex items-center gap-2 rounded-[12px] border border-[#B9C1E8] bg-white px-4 py-2.5 text-xs font-bold text-[#4666E5] shadow-2xs transition hover:border-[#7A38E5] hover:bg-[#F6F2FF] disabled:opacity-60 cursor-pointer dark:border-[#3A4173] dark:bg-[#0B1222] dark:text-[#C4B5FD] dark:hover:border-[#1FA2FF]"
          >
            {downloadingPdf ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{downloadingPdf ? "Generating PDF..." : "Download Application"}</span>
          </button>

          <a
            href={pdfInlineUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:text-[#7A38E5] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:border-[#1FA2FF]"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Preview A4 PDF</span>
          </a>

          <button
            type="button"
            onClick={onViewApplications}
            className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-bold text-[#475569] transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0]"
          >
            <span>View All Applications</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {pdfNotice && (
          <p className="mt-3 text-center text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            {pdfNotice}
          </p>
        )}
      </section>

      {/* Bottom Support / Need Further Assistance Card */}
      <section className="overflow-hidden rounded-[22px] border border-[#E2E8F0] bg-gradient-to-r from-[#F6F3FF] via-white to-[#EEF4FF] px-4 py-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 dark:border-[#1E293B] dark:from-[#171836] dark:via-[#0F172A] dark:to-[#131C3A]">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
              <Headphones className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h4 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Need Further Assistance?
              </h4>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                Our support team is here to help you.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
            {schoolContactEmail && (
              <span className="inline-flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                <span>{schoolContactEmail}</span>
              </span>
            )}
            {schoolContactPhone && (
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                <span>{schoolContactPhone}</span>
              </span>
            )}
            <Link
              href={helpHref}
              className="inline-flex items-center gap-1 text-[#7A38E5] font-bold hover:underline dark:text-[#C4B5FD]"
            >
              <span>Visit Help Center</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Decorative mini campus illustration */}
        <svg
          className="hidden md:block h-20 w-44 shrink-0"
          viewBox="0 0 180 80"
          fill="none"
          aria-hidden="true"
        >
          <rect x="20" y="34" width="140" height="42" rx="6" className="fill-[#F6F2FF] dark:fill-[#1D1538]" />
          <rect x="65" y="18" width="50" height="58" rx="4" className="fill-[#E4D8FD] dark:fill-[#322761]" />
          <polygon points="90,4 58,20 122,20" className="fill-[#7A38E5] dark:fill-[#1FA2FF]" />
          <rect x="82" y="52" width="16" height="24" rx="2" className="fill-[#7A38E5] dark:fill-[#29D8F5]" />
          <rect x="34" y="46" width="10" height="10" rx="2" className="fill-white/80 dark:fill-[#0F172A]" />
          <rect x="48" y="46" width="10" height="10" rx="2" className="fill-white/80 dark:fill-[#0F172A]" />
          <rect x="122" y="46" width="10" height="10" rx="2" className="fill-white/80 dark:fill-[#0F172A]" />
          <rect x="136" y="46" width="10" height="10" rx="2" className="fill-white/80 dark:fill-[#0F172A]" />
          <rect x="10" y="74" width="160" height="4" rx="2" className="fill-[#C4B5FD] dark:fill-[#4C3B94]" />
        </svg>
      </section>
    </div>
  );
}
