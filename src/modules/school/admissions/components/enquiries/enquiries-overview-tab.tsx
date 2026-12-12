"use client";

import React, { useMemo, useState } from "react";
import type {
  AdmissionEnquiryRecord,
  AdmissionEnquirySourceRecord,
  AdmissionEnquiryStatusType,
} from "@/modules/school/admissions/types";
import {
  EnquiriesDonutChart,
  EnquiryTrendChart,
  getSourceColorMeta,
  type DonutSlice,
} from "./enquiry-shared";

interface EnquiriesOverviewTabProps {
  schoolName: string;
  enquiries: AdmissionEnquiryRecord[];
  sources: AdmissionEnquirySourceRecord[];
  availableGrades: string[];
  currentAcademicYear: string;
  canWrite: boolean;
  canExport: boolean;
  onViewEnquiry: (enquiry: AdmissionEnquiryRecord) => void;
  onEditEnquiry: (enquiry: AdmissionEnquiryRecord) => void;
  onOpenNewEnquiryForm: () => void;
  onQuickCreateEnquiry: (payload: {
    guardianName: string;
    studentName: string;
    guardianPhone: string;
    guardianEmail: string;
    gradeApplied: string;
    source: string;
    notes: string;
    academicYear: string;
  }) => Promise<void>;
  onUpdateEnquiryStatus: (
    enquiryId: string,
    status: AdmissionEnquiryStatusType,
  ) => Promise<void>;
  onConvertEnquiry: (enquiry: AdmissionEnquiryRecord) => Promise<void>;
  onExportCsv: () => void;
  onSwitchSubTab: (tab: "list" | "followups" | "sources" | "reports") => void;
}

export function EnquiriesOverviewTab({
  enquiries,
  sources,
  onSwitchSubTab,
}: EnquiriesOverviewTabProps) {
  const [trendRange, setTrendRange] = useState<3 | 6 | 12>(6);

  const submittedEnquiries = useMemo(
    () => enquiries.filter((e) => !e.isDraft),
    [enquiries],
  );

  const kpis = useMemo(() => {
    const total = submittedEnquiries.length;
    const open = submittedEnquiries.filter(
      (e) => e.status === "NEW" || e.status === "CONTACTED",
    ).length;
    const followUp = submittedEnquiries.filter((e) => e.status === "FOLLOW_UP").length;
    const converted = submittedEnquiries.filter((e) => e.status === "CONVERTED").length;
    const closed = submittedEnquiries.filter((e) => e.status === "CLOSED").length;
    return { total, open, followUp, converted, closed };
  }, [submittedEnquiries]);

  const sourceSlices = useMemo<DonutSlice[]>(() => {
    const total = submittedEnquiries.length;
    if (total === 0) return [];
    const counts = new Map<string, number>();
    for (const enq of submittedEnquiries) {
      counts.set(enq.source, (counts.get(enq.source) ?? 0) + 1);
    }
    const sourceMetaMap = new Map(sources.map((s) => [s.name.toLowerCase(), s.colorToken]));
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({
        label: name,
        count,
        percentage: (count / total) * 100,
        color: getSourceColorMeta(name, sourceMetaMap.get(name.toLowerCase())).hex,
      }));
  }, [submittedEnquiries, sources]);

  const trendPoints = useMemo(() => {
    const now = new Date();
    const months: Array<{ key: string; label: string; count: number }> = [];
    for (let i = trendRange - 1; i >= 0; i -= 1) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      const label = new Intl.DateTimeFormat("en-US", {
        month: "short",
        timeZone: "UTC",
      }).format(d);
      months.push({ key, label, count: 0 });
    }
    const byKey = new Map(months.map((m) => [m.key, m]));
    for (const enq of submittedEnquiries) {
      const d = new Date(enq.enquiryDate || enq.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      const bucket = byKey.get(key);
      if (bucket) bucket.count += 1;
    }
    return months;
  }, [submittedEnquiries, trendRange]);

  return (
    <div className="space-y-4">
      {/* 5 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="rounded-[18px] border border-[#DFD8FA] bg-gradient-to-br from-[#F7F3FF] to-[#EFE9FF] p-4 shadow-xs dark:border-[#2F295C] dark:from-[#1B173D] dark:to-[#151232]">
          <p className="text-xs font-bold text-[#5B4B9A] dark:text-violet-300">Total Enquiries</p>
          <p className="mt-1.5 text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {kpis.total}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Active cohort records
          </p>
        </div>

        <div className="rounded-[18px] border border-sky-200/80 bg-gradient-to-br from-[#EFFAFF] to-[#EFFAFF] p-4 shadow-xs dark:border-sky-900/50 dark:from-[#112238] dark:to-[#0E1B2E]">
          <p className="text-xs font-bold text-sky-700 dark:text-sky-300">Open</p>
          <p className="mt-1.5 text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {kpis.open}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            New &amp; contacted
          </p>
        </div>

        <div className="rounded-[18px] border border-amber-200/80 bg-gradient-to-br from-[#FFFBEB] to-[#FEF3C7]/60 p-4 shadow-xs dark:border-amber-900/50 dark:from-[#2B210E] dark:to-[#22190B]">
          <p className="text-xs font-bold text-amber-800 dark:text-amber-300">Follow-up Due</p>
          <p className="mt-1.5 text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {kpis.followUp}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Scheduled outreach
          </p>
        </div>

        <div className="rounded-[18px] border border-emerald-200/80 bg-gradient-to-br from-[#ECFDF5] to-[#D1FAE5]/60 p-4 shadow-xs dark:border-emerald-900/50 dark:from-[#0E2920] dark:to-[#0A1F18]">
          <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">Converted</p>
          <p className="mt-1.5 text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {kpis.converted}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Converted to applications
          </p>
        </div>

        <div className="rounded-[18px] border border-rose-200/80 bg-gradient-to-br from-[#FFF1F2] to-[#FFE4E6]/60 p-4 shadow-xs dark:border-rose-900/50 dark:from-[#2C1219] dark:to-[#220E14]">
          <p className="text-xs font-bold text-rose-700 dark:text-rose-300">Closed</p>
          <p className="mt-1.5 text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {kpis.closed}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Completed or dropped
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-5 rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 shadow-[0_8px_24px_rgba(15, 23, 42,0.06)] dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Enquiries by Source
            </h3>
            <button
              type="button"
              onClick={() => onSwitchSubTab("sources")}
              className="text-xs font-semibold text-[#6528C8] hover:underline dark:text-violet-300"
            >
              Manage Sources &rarr;
            </button>
          </div>
          <EnquiriesDonutChart
            centerValue={kpis.total}
            centerLabel="Enquiries"
            slices={sourceSlices}
            emptyLabel="Log an enquiry to view source distribution"
          />
        </section>

        <section className="lg:col-span-7 rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 shadow-[0_8px_24px_rgba(15, 23, 42,0.06)] dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Enquiry Trend
            </h3>
            <select
              aria-label="Enquiry trend range"
              value={trendRange}
              onChange={(e) => setTrendRange(Number(e.target.value) as 3 | 6 | 12)}
              className="rounded-lg border border-[#CBD5E1] bg-[#F7F9FC] px-2.5 py-1 text-xs font-semibold text-[#1E293B] dark:border-[#334155] dark:bg-[#162036] dark:text-[#E2E8F0]"
            >
              <option value={3}>Last 3 Months</option>
              <option value={6}>Last 6 Months</option>
              <option value={12}>Last 12 Months</option>
            </select>
          </div>
          <EnquiryTrendChart points={trendPoints} />
        </section>
      </div>
    </div>
  );
}
