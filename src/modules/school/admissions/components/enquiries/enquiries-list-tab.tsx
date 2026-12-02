"use client";

import React, { useDeferredValue, useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Edit3,
  Eye,
  Filter,
  Footprints,
  Globe,
  Headphones,
  Hourglass,
  ListChecks,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  Sparkles,
  Users,
  X,
  XCircle,
} from "lucide-react";
import type {
  AdmissionEnquiryRecord,
  AdmissionEnquirySourceRecord,
  AdmissionEnquiryStatusType,
} from "@/modules/school/admissions/types";
import { PortalActionMenu, formatShortDate } from "./enquiry-shared";

type EnquiryStatusPillKey = "all" | "NEW" | "IN_PROGRESS" | "CONVERTED" | "CLOSED" | "DRAFT";
type EnquiryDatePreset = "all" | "today" | "7d" | "30d" | "year";

const AVATAR_TONES = [
  "bg-[#EDE7FF] text-[#5B21B6] dark:bg-[#2A205C] dark:text-[#C4B5FD]",
  "bg-[#E0F2FE] text-[#0369A1] dark:bg-[#102A43] dark:text-[#7DD3FC]",
  "bg-[#FFE4E6] text-[#BE123C] dark:bg-[#3B1220] dark:text-[#FDA4AF]",
  "bg-[#FEF3C7] text-[#B45309] dark:bg-[#3B2608] dark:text-[#FCD34D]",
  "bg-[#DCFCE7] text-[#15803D] dark:bg-[#103221] dark:text-[#86EFAC]",
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "EN";
  const first = parts[0] ?? "";
  if (parts.length === 1) return first.slice(0, 2).toUpperCase();
  const last = parts[parts.length - 1] ?? "";
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

function getSourceVisualMeta(source: string): {
  Icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  pillCls: string;
} {
  const lower = source.toLowerCase();
  if (lower.includes("web")) {
    return {
      Icon: Globe,
      pillCls:
        "border-[#DDD6FE] bg-[#F5F2FF] text-[#5B21B6] dark:border-[#3B2E73] dark:bg-[#221A46] dark:text-[#C4B5FD]",
    };
  }
  if (lower.includes("walk")) {
    return {
      Icon: Footprints,
      pillCls:
        "border-[#DDD6FE] bg-[#FAF8FE] text-[#663CF6] dark:border-[#342F68] dark:bg-[#1B183E] dark:text-[#C4B5FD]",
    };
  }
  if (lower.includes("phone") || lower.includes("call")) {
    return {
      Icon: Phone,
      pillCls:
        "border-[#E0E7FF] bg-[#EEF2FF] text-[#4338CA] dark:border-[#2E3875] dark:bg-[#181E46] dark:text-[#A5B4FC]",
    };
  }
  if (lower.includes("refer")) {
    return {
      Icon: Users,
      pillCls:
        "border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1] dark:border-[#1E476E] dark:bg-[#10243D] dark:text-[#7DD3FC]",
    };
  }
  return {
    Icon: Share2,
    pillCls:
      "border-[#D6DBF0] bg-[#FAF9FE] text-[#4D5072] dark:border-[#2E345B] dark:bg-[#181B38] dark:text-[#B4BDD9]",
  };
}

function getStatusVisual(enq: AdmissionEnquiryRecord): {
  label: string;
  pillCls: string;
  dotCls: string;
} {
  if (enq.isDraft) {
    return {
      label: "Draft",
      pillCls:
        "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300",
      dotCls: "bg-slate-500",
    };
  }
  if (enq.status === "NEW") {
    return {
      label: "New",
      pillCls:
        "border-[#DDD6FE] bg-[#F3EEFF] text-[#663CF6] dark:border-[#403275] dark:bg-[#231A4A] dark:text-[#C4B5FD]",
      dotCls: "bg-[#7C3AED]",
    };
  }
  if (enq.status === "CONTACTED" || enq.status === "FOLLOW_UP") {
    return {
      label: "In Progress",
      pillCls:
        "border-[#BAE6FD] bg-[#EEF6FF] text-[#0284C7] dark:border-[#1E476E] dark:bg-[#10243D] dark:text-[#38BDF8]",
      dotCls: "bg-[#0EA5E9]",
    };
  }
  if (enq.status === "CONVERTED") {
    return {
      label: "Converted",
      pillCls:
        "border-[#BBF7D0] bg-[#EAFBF0] text-[#15803D] dark:border-[#1E5438] dark:bg-[#0F291B] dark:text-[#4ADE80]",
      dotCls: "bg-[#22C55E]",
    };
  }
  return {
    label: "Not Interested",
    pillCls:
      "border-[#FECDD3] bg-[#FFF0F2] text-[#E11D48] dark:border-[#632030] dark:bg-[#2E1118] dark:text-[#FB7185]",
    dotCls: "bg-[#EF4444]",
  };
}

interface EnquiriesListTabProps {
  enquiries: AdmissionEnquiryRecord[];
  sources: AdmissionEnquirySourceRecord[];
  availableAcademicYears: string[];
  availableGrades: string[];
  currentAcademicYear?: string;
  canWrite: boolean;
  canExport: boolean;
  onViewEnquiry: (enquiry: AdmissionEnquiryRecord) => void;
  onEditEnquiry: (enquiry: AdmissionEnquiryRecord) => void;
  onUpdateStatus: (enquiryId: string, status: AdmissionEnquiryStatusType) => Promise<void>;
  onConvertEnquiry: (enquiry: AdmissionEnquiryRecord) => Promise<void>;
  onExportCsv: () => void;
}

export function EnquiriesListTab({
  enquiries,
  sources,
  availableAcademicYears,
  availableGrades,
  currentAcademicYear,
  canWrite,
  canExport,
  onViewEnquiry,
  onEditEnquiry,
  onUpdateStatus,
  onConvertEnquiry,
  onExportCsv,
}: EnquiriesListTabProps) {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [gradeFilter, setGradeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<
    EnquiryStatusPillKey | AdmissionEnquiryStatusType
  >("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [datePreset, setDatePreset] = useState<EnquiryDatePreset>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [resetSpin, setResetSpin] = useState(false);

  const kpis = useMemo(() => {
    const submitted = enquiries.filter((e) => !e.isDraft);
    const total = submitted.length;
    const newCount = submitted.filter((e) => e.status === "NEW").length;
    const inProgressCount = submitted.filter(
      (e) => e.status === "CONTACTED" || e.status === "FOLLOW_UP",
    ).length;
    const convertedCount = submitted.filter((e) => e.status === "CONVERTED").length;
    const closedCount = submitted.filter((e) => e.status === "CLOSED").length;
    const draftCount = enquiries.filter((e) => e.isDraft).length;

    const conversionPct = total > 0 ? ((convertedCount / total) * 100).toFixed(1) : "0.0";
    const closedPct = total > 0 ? ((closedCount / total) * 100).toFixed(1) : "0.0";

    return {
      total,
      newCount,
      inProgressCount,
      convertedCount,
      closedCount,
      draftCount,
      conversionPct,
      closedPct,
    };
  }, [enquiries]);

  const gradeOptions = useMemo(() => {
    const set = new Set<string>(availableGrades);
    for (const e of enquiries) {
      if (e.gradeApplied) set.add(e.gradeApplied);
    }
    return Array.from(set);
  }, [availableGrades, enquiries]);

  const sourceOptions = useMemo(() => {
    const set = new Set<string>(sources.map((s) => s.name));
    for (const e of enquiries) {
      if (e.source) set.add(e.source);
    }
    return Array.from(set);
  }, [sources, enquiries]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const nowMs = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    return enquiries.filter((enq) => {
      if (gradeFilter !== "all" && enq.gradeApplied !== gradeFilter) return false;
      if (sourceFilter !== "all" && enq.source !== sourceFilter) return false;

      if (statusFilter === "DRAFT") {
        if (!enq.isDraft) return false;
      } else if (statusFilter === "IN_PROGRESS") {
        if (enq.isDraft || (enq.status !== "CONTACTED" && enq.status !== "FOLLOW_UP")) {
          return false;
        }
      } else if (statusFilter !== "all") {
        if (enq.isDraft || enq.status !== statusFilter) return false;
      }

      if (datePreset !== "all") {
        if (datePreset === "year") {
          const targetYear = currentAcademicYear || availableAcademicYears[0];
          if (targetYear && enq.academicYear !== targetYear) return false;
        } else {
          const ts = Date.parse(enq.enquiryDate || enq.createdAt);
          if (Number.isFinite(ts)) {
            if (datePreset === "today" && ts < startOfToday.getTime()) return false;
            if (datePreset === "7d" && ts < nowMs - 7 * 86_400_000) return false;
            if (datePreset === "30d" && ts < nowMs - 30 * 86_400_000) return false;
          }
        }
      }

      if (!q) return true;
      return [
        enq.enquiryCode,
        enq.studentName,
        enq.guardianName,
        enq.guardianPhone,
        enq.guardianEmail,
        enq.gradeApplied,
        enq.source,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [
    enquiries,
    deferredSearch,
    gradeFilter,
    sourceFilter,
    statusFilter,
    datePreset,
    currentAcademicYear,
    availableAcademicYears,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const paged = filtered.slice(startIdx, startIdx + pageSize);

  const pageIds = paged.map((e) => e.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));

  const toggleSelectAllPage = () => {
    if (allPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleReset = () => {
    setSearch("");
    setGradeFilter("all");
    setStatusFilter("all");
    setSourceFilter("all");
    setDatePreset("all");
    setPage(1);
    setSelectedIds([]);
    setResetSpin(true);
    setTimeout(() => setResetSpin(false), 320);
  };

  const handleBulkStatus = async (status: AdmissionEnquiryStatusType) => {
    const ids = [...selectedIds];
    setSelectedIds([]);
    await Promise.all(ids.map((id) => onUpdateStatus(id, status)));
  };

  const kpiCards: Array<{
    filterKey: EnquiryStatusPillKey;
    label: string;
    value: number;
    Icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
    cardCls: string;
    iconCls: string;
    badge?: string;
    badgeCls?: string;
  }> = [
    {
      filterKey: "all",
      label: "Total Enquiries",
      value: kpis.total,
      Icon: Headphones,
      cardCls:
        "border-[#E4DDFF] bg-white/95 hover:border-[#9B76FF] dark:border-[#342B6E] dark:bg-[#141731]/95",
      iconCls: "bg-[#F3EEFF] text-[#663CF6] dark:bg-[#251D4A] dark:text-[#C4B5FD]",
    },
    {
      filterKey: "NEW",
      label: "New Enquiries",
      value: kpis.newCount,
      Icon: Hourglass,
      cardCls:
        "border-[#FFE5C8] bg-white/95 hover:border-amber-400 dark:border-[#5C3A1E] dark:bg-[#141731]/95",
      iconCls: "bg-[#FFF6EC] text-[#D97706] dark:bg-[#2B1D12] dark:text-[#FBBF24]",
    },
    {
      filterKey: "IN_PROGRESS",
      label: "In Progress",
      value: kpis.inProgressCount,
      Icon: RefreshCw,
      cardCls:
        "border-[#D8E8FF] bg-white/95 hover:border-sky-400 dark:border-[#1E3B6E] dark:bg-[#141731]/95",
      iconCls: "bg-[#EEF6FF] text-[#0284C7] dark:bg-[#10203A] dark:text-[#60A5FA]",
    },
    {
      filterKey: "CONVERTED",
      label: "Converted to Admission",
      value: kpis.convertedCount,
      Icon: CheckCircle2,
      cardCls:
        "border-[#D1F5DF] bg-white/95 hover:border-emerald-400 dark:border-[#1E543A] dark:bg-[#141731]/95",
      iconCls: "bg-[#EAFBF0] text-[#16A34A] dark:bg-[#10291D] dark:text-[#4ADE80]",
      badge: `${kpis.conversionPct}%`,
      badgeCls:
        "bg-[#EAFBF0] text-[#15803D] dark:bg-[#10291D] dark:text-[#4ADE80]",
    },
    {
      filterKey: "CLOSED",
      label: "Not Interested",
      value: kpis.closedCount,
      Icon: XCircle,
      cardCls:
        "border-[#FECDD3] bg-white/95 hover:border-rose-400 dark:border-[#632030] dark:bg-[#141731]/95",
      iconCls: "bg-[#FFF0F2] text-[#E11D48] dark:bg-[#2E1118] dark:text-[#FB7185]",
      badge: `${kpis.closedPct}%`,
      badgeCls:
        "bg-[#FFF0F2] text-[#E11D48] dark:bg-[#2E1118] dark:text-[#FB7185]",
    },
  ];

  const statusPills: Array<{
    key: EnquiryStatusPillKey;
    label: string;
    count: number;
    Icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  }> = [
    { key: "all", label: "All Enquiries", count: kpis.total, Icon: ListChecks },
    { key: "NEW", label: "New", count: kpis.newCount, Icon: Sparkles },
    { key: "IN_PROGRESS", label: "In Progress", count: kpis.inProgressCount, Icon: RefreshCw },
    { key: "CONVERTED", label: "Converted", count: kpis.convertedCount, Icon: CheckCircle2 },
    { key: "CLOSED", label: "Not Interested", count: kpis.closedCount, Icon: XCircle },
  ];

  const pageNumbers = useMemo(() => {
    const pages: Array<number | "..."> = [];
    if (totalPages <= 6) {
      for (let i = 1; i <= totalPages; i += 1) pages.push(i);
      return pages;
    }
    pages.push(1);
    if (safePage > 3) pages.push("...");
    for (
      let i = Math.max(2, safePage - 1);
      i <= Math.min(totalPages - 1, safePage + 1);
      i += 1
    ) {
      pages.push(i);
    }
    if (safePage < totalPages - 2) pages.push("...");
    pages.push(totalPages);
    return pages;
  }, [totalPages, safePage]);

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {/* Screen-reader accessible heading */}
      <h2 className="sr-only">Enquiry List</h2>

      {/* 5 Interactive KPI Cards (Click to filter status instantly) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-2.5">
        {kpiCards.map((card) => {
          const Icon = card.Icon;
          const active = statusFilter === card.filterKey;
          return (
            <button
              key={card.filterKey}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setStatusFilter(card.filterKey);
                setPage(1);
              }}
              className={`group text-left flex items-center gap-2.5 rounded-[14px] border p-2.5 sm:p-3 transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.98] motion-reduce:transition-none cursor-pointer shadow-[0_3px_12px_rgba(24,18,77,0.04)] dark:shadow-[0_4px_16px_rgba(3,5,18,0.4)] ${card.cardCls} ${
                active ? "ring-2 ring-[#663CF6] dark:ring-[#8B5CF6]" : ""
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-150 group-hover:scale-105 ${card.iconCls}`}
              >
                <Icon className="h-4 w-4" aria-hidden={true} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[10.5px] font-semibold text-[#4D5072] dark:text-[#9DA6CC]">
                  {card.label}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span className="text-base sm:text-lg font-extrabold leading-none text-[#08093B] tabular-nums dark:text-[#F3F5FF]">
                    {card.value.toLocaleString("en-IN")}
                  </span>
                  {card.badge && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-bold tabular-nums ${card.badgeCls}`}
                    >
                      {card.badge}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Segmented Status Pill Filter Strip */}
      <div
        role="group"
        aria-label="Filter enquiries by status"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 lg:grid lg:grid-cols-5"
      >
        {statusPills.map((pill) => {
          const Icon = pill.Icon;
          const active = statusFilter === pill.key;
          return (
            <button
              key={pill.key}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setStatusFilter(pill.key);
                setPage(1);
              }}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[11.5px] font-bold transition-all active:scale-[0.98] motion-reduce:transition-none cursor-pointer ${
                active
                  ? "bg-gradient-to-r from-[#7C3AED] via-[#663CF6] to-[#4F27E8] text-white shadow-[0_4px_12px_rgba(102,60,246,0.28)]"
                  : "border border-[#D6DBF0] bg-white/95 text-[#08093B] hover:border-[#7C3AED] hover:text-[#663CF6] dark:border-[#2E345B] dark:bg-[#141731] dark:text-[#F3F5FF] dark:hover:border-[#8B5CF6]"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              <span className="whitespace-nowrap">
                {pill.label} ({pill.count.toLocaleString("en-IN")})
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Search + Filter Toolbar + Table Container */}
      <section className="rounded-[14px] border border-[#E3E6F4] bg-white/95 shadow-[0_4px_16px_rgba(24,18,77,0.04)] overflow-hidden dark:border-[#272B4D] dark:bg-[#141731]/95">
        <div className="p-2.5 sm:p-3 border-b border-[#ECEFFB] dark:border-[#232746] space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[220px]">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#663CF6] dark:text-[#A78BFA]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by student name, parent name, mobile or enquiry no..."
                aria-label="Search enquiries"
                className="w-full rounded-[10px] border border-[#D6DBF0] bg-[#FAF9FE] pl-8 pr-7 py-1.5 text-[11.5px] font-medium text-[#08093B] placeholder:text-[#76799C] focus:border-[#663CF6] focus:bg-white focus:outline-none transition dark:border-[#30365C] dark:bg-[#10142C] dark:text-[#F3F5FF] dark:placeholder:text-[#7A83AD] dark:focus:border-[#8B5CF6]"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear enquiry search"
                  onClick={() => {
                    setSearch("");
                    setPage(1);
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#76799C] hover:text-[#08093B] cursor-pointer dark:text-[#9DA6CC] dark:hover:text-[#F3F5FF]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>

            <label className="flex items-center gap-1 rounded-[10px] border border-[#D6DBF0] bg-[#FAF9FE] px-2.5 py-1.5 text-[11px] dark:border-[#30365C] dark:bg-[#10142C]">
              <span className="font-semibold text-[#76799C] dark:text-[#9DA6CC]">
                Class Interested:
              </span>
              <select
                aria-label="Filter by class interested"
                value={gradeFilter}
                onChange={(e) => {
                  setGradeFilter(e.target.value);
                  setPage(1);
                }}
                className="bg-transparent font-bold text-[#08093B] focus:outline-none cursor-pointer dark:text-[#F3F5FF] dark:[&>option]:bg-[#141731]"
              >
                <option value="all">All</option>
                {gradeOptions.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1 rounded-[10px] border border-[#D6DBF0] bg-[#FAF9FE] px-2.5 py-1.5 text-[11px] dark:border-[#30365C] dark:bg-[#10142C]">
              <span className="font-semibold text-[#76799C] dark:text-[#9DA6CC]">Status:</span>
              <select
                aria-label="Filter by enquiry status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(
                    e.target.value as EnquiryStatusPillKey | AdmissionEnquiryStatusType,
                  );
                  setPage(1);
                }}
                className="bg-transparent font-bold text-[#08093B] focus:outline-none cursor-pointer dark:text-[#F3F5FF] dark:[&>option]:bg-[#141731]"
              >
                <option value="all">All</option>
                <option value="NEW">New</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="CONTACTED">Contacted</option>
                <option value="FOLLOW_UP">Follow-up Due</option>
                <option value="CONVERTED">Converted</option>
                <option value="CLOSED">Not Interested</option>
                {kpis.draftCount > 0 && <option value="DRAFT">Draft</option>}
              </select>
            </label>

            <label className="flex items-center gap-1 rounded-[10px] border border-[#D6DBF0] bg-[#FAF9FE] px-2.5 py-1.5 text-[11px] dark:border-[#30365C] dark:bg-[#10142C]">
              <span className="font-semibold text-[#76799C] dark:text-[#9DA6CC]">Source:</span>
              <select
                aria-label="Filter by enquiry source"
                value={sourceFilter}
                onChange={(e) => {
                  setSourceFilter(e.target.value);
                  setPage(1);
                }}
                className="bg-transparent font-bold text-[#08093B] focus:outline-none cursor-pointer dark:text-[#F3F5FF] dark:[&>option]:bg-[#141731]"
              >
                <option value="all">All</option>
                {sourceOptions.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1 rounded-[10px] border border-[#D6DBF0] bg-[#FAF9FE] px-2.5 py-1.5 text-[11px] dark:border-[#30365C] dark:bg-[#10142C]">
              <Calendar
                className="h-3.5 w-3.5 text-[#663CF6] dark:text-[#A78BFA]"
                aria-hidden="true"
              />
              <select
                aria-label="Filter by enquiry date"
                value={datePreset}
                onChange={(e) => {
                  setDatePreset(e.target.value as EnquiryDatePreset);
                  setPage(1);
                }}
                className="bg-transparent font-bold text-[#08093B] focus:outline-none cursor-pointer dark:text-[#F3F5FF] dark:[&>option]:bg-[#141731]"
              >
                <option value="all">Enquiry Date</option>
                <option value="today">Today</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
                <option value="year">This Session</option>
              </select>
            </label>

            <span
              className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#D6DBF0] bg-[#FAF9FE] text-[#663CF6] dark:border-[#30365C] dark:bg-[#10142C] dark:text-[#A78BFA]"
              aria-hidden="true"
            >
              <Filter className="h-3.5 w-3.5" />
            </span>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 rounded-[10px] border border-[#D6DBF0] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#08093B] transition hover:border-[#663CF6] hover:text-[#663CF6] active:scale-95 cursor-pointer dark:border-[#30365C] dark:bg-[#10142C] dark:text-[#F3F5FF] dark:hover:border-[#8B5CF6]"
            >
              <RotateCcw
                className={`h-3 w-3 transition-transform duration-300 ${resetSpin ? "-rotate-180" : ""}`}
                aria-hidden="true"
              />
              <span>Reset</span>
            </button>
          </div>

          {/* Bulk Selection Toolbar */}
          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DDD6FE] bg-[#F5F2FF] px-3 py-1.5 text-[11px] dark:border-[#3B2E73] dark:bg-[#221A46]">
              <div className="flex items-center gap-1.5 font-bold text-[#5B21B6] dark:text-[#C4B5FD]">
                <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{selectedIds.length} enquiry record(s) selected</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {canWrite && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleBulkStatus("FOLLOW_UP")}
                      className="rounded-lg bg-[#0284C7] px-2.5 py-1 font-bold text-white transition hover:brightness-110 active:scale-95 cursor-pointer"
                    >
                      Mark In Progress
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleBulkStatus("CLOSED")}
                      className="rounded-lg bg-[#E11D48] px-2.5 py-1 font-bold text-white transition hover:brightness-110 active:scale-95 cursor-pointer"
                    >
                      Mark Not Interested
                    </button>
                  </>
                )}
                {canExport && (
                  <button
                    type="button"
                    onClick={onExportCsv}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D6DBF0] bg-white px-2.5 py-1 font-bold text-[#08093B] hover:border-[#663CF6] cursor-pointer dark:border-[#30365C] dark:bg-[#141731] dark:text-[#F3F5FF]"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    <span>Export CSV</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="rounded-lg px-2 py-1 font-semibold text-[#4D5072] hover:text-[#08093B] cursor-pointer dark:text-[#9DA6CC] dark:hover:text-[#F3F5FF]"
                >
                  Clear
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Enquiries Data Table */}
        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full min-w-[920px] text-left border-collapse">
            <thead>
              <tr className="border-b border-[#ECEFFB] bg-[#FAF9FE] text-[10.5px] font-bold text-[#4D5072] dark:border-[#232746] dark:bg-[#10142C] dark:text-[#9DA6CC]">
                <th className="py-2 pl-3 pr-2 w-8">
                  <input
                    type="checkbox"
                    aria-label="Select all enquiries on current page"
                    checked={allPageSelected}
                    onChange={toggleSelectAllPage}
                    className="h-3.5 w-3.5 rounded border-[#CAD0EB] accent-[#663CF6] cursor-pointer"
                  />
                </th>
                <th className="py-2 px-2 w-8">#</th>
                <th className="py-2 px-2">Enquiry No.</th>
                <th className="py-2 px-2">Student Name</th>
                <th className="py-2 px-2">Parent / Guardian</th>
                <th className="py-2 px-2">Contact</th>
                <th className="py-2 px-2">Class Interested</th>
                <th className="py-2 px-2">Enquiry Date</th>
                <th className="py-2 px-2">Source</th>
                <th className="py-2 px-2">Status</th>
                <th className="py-2 pl-2 pr-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4FC] text-[11.5px] dark:divide-[#1F2447]">
              {paged.length === 0 ? (
                <tr>
                  <td
                    colSpan={11}
                    className="py-8 text-center text-xs font-medium text-[#76799C] dark:text-[#9DA6CC]"
                  >
                    {enquiries.length === 0
                      ? "No enquiries recorded yet. Click Add Enquiry to log your first parent inquiry."
                      : "No enquiries match the active filters."}
                  </td>
                </tr>
              ) : (
                paged.map((enq, idx) => {
                  const rowNum = startIdx + idx + 1;
                  const checked = selectedIds.includes(enq.id);
                  const avatarTone = AVATAR_TONES[idx % AVATAR_TONES.length];
                  const sourceMeta = getSourceVisualMeta(enq.source);
                  const SourceIcon = sourceMeta.Icon;
                  const statusMeta = getStatusVisual(enq);

                  return (
                    <tr
                      key={enq.id}
                      className={`group transition-colors duration-100 hover:bg-[#FAF8FE] dark:hover:bg-[#191D3D]/70 ${
                        checked ? "bg-[#F5F2FF]/70 dark:bg-[#221A46]/45" : ""
                      }`}
                    >
                      <td className="py-2 pl-3 pr-2">
                        <input
                          type="checkbox"
                          aria-label={`Select ${enq.studentName}`}
                          checked={checked}
                          onChange={() => toggleRow(enq.id)}
                          className="h-3.5 w-3.5 rounded border-[#CAD0EB] accent-[#663CF6] cursor-pointer"
                        />
                      </td>
                      <td className="py-2 px-2 text-[#76799C] font-semibold tabular-nums dark:text-[#9DA6CC]">
                        {rowNum}
                      </td>
                      <td className="py-2 px-2 font-mono text-[11px] font-bold text-[#663CF6] whitespace-nowrap dark:text-[#C4B5FD]">
                        <button
                          type="button"
                          onClick={() => onViewEnquiry(enq)}
                          className="hover:underline cursor-pointer"
                        >
                          {enq.enquiryCode}
                        </button>
                      </td>
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${avatarTone}`}
                            aria-hidden="true"
                          >
                            {getInitials(enq.studentName)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onViewEnquiry(enq)}
                            className="truncate font-bold text-[#08093B] hover:text-[#663CF6] transition cursor-pointer dark:text-[#F3F5FF] dark:hover:text-[#C4B5FD]"
                          >
                            {enq.studentName}
                          </button>
                        </div>
                      </td>
                      <td className="py-2 px-2 text-[#1B1D45] max-w-[180px] truncate dark:text-[#DCE1F9]">
                        {enq.guardianName}
                        {enq.guardianRelation ? ` (${enq.guardianRelation})` : ""}
                      </td>
                      <td className="py-2 px-2 font-mono text-[11px] text-[#4D5072] whitespace-nowrap tabular-nums dark:text-[#9DA6CC]">
                        {enq.guardianPhone}
                      </td>
                      <td className="py-2 px-2 font-medium text-[#1B1D45] whitespace-nowrap dark:text-[#DCE1F9]">
                        {enq.gradeApplied}
                      </td>
                      <td className="py-2 px-2 text-[#4D5072] whitespace-nowrap tabular-nums dark:text-[#9DA6CC]">
                        {formatShortDate(enq.enquiryDate || enq.createdAt)}
                      </td>
                      <td className="py-2 px-2 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${sourceMeta.pillCls}`}
                        >
                          <SourceIcon className="h-3 w-3 shrink-0" aria-hidden={true} />
                          <span>{enq.source}</span>
                        </span>
                      </td>
                      <td className="py-2 px-2 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${statusMeta.pillCls}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotCls}`}
                            aria-hidden="true"
                          />
                          <span>{statusMeta.label}</span>
                        </span>
                      </td>
                      <td className="py-2 pl-2 pr-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            aria-label={`View details for ${enq.enquiryCode}`}
                            title="View Details"
                            onClick={() => onViewEnquiry(enq)}
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#663CF6] hover:bg-[#EDE7FF] active:scale-90 transition cursor-pointer dark:text-[#A78BFA] dark:hover:bg-[#251D4A]"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          {canWrite && (
                            <button
                              type="button"
                              aria-label={`Edit ${enq.enquiryCode}`}
                              title="Edit Enquiry"
                              onClick={() => onEditEnquiry(enq)}
                              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#4D5072] hover:bg-[#EDE7FF] hover:text-[#663CF6] active:scale-90 transition cursor-pointer dark:text-[#9DA6CC] dark:hover:bg-[#251D4A]"
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                          <PortalActionMenu
                            ariaLabel={`More actions for ${enq.enquiryCode}`}
                            items={[
                              { label: "View Details", onClick: () => onViewEnquiry(enq) },
                              ...(canWrite
                                ? [
                                    { label: "Edit Enquiry", onClick: () => onEditEnquiry(enq) },
                                    {
                                      label: "Convert to Application",
                                      disabled:
                                        enq.isDraft ||
                                        enq.status === "CONVERTED" ||
                                        Boolean(enq.convertedApplicationId),
                                      onClick: () => void onConvertEnquiry(enq),
                                    },
                                    {
                                      label: "Mark In Progress (Contacted)",
                                      disabled: enq.status === "CONVERTED",
                                      onClick: () => void onUpdateStatus(enq.id, "CONTACTED"),
                                    },
                                    {
                                      label: "Mark Follow-up Due",
                                      disabled: enq.status === "CONVERTED",
                                      onClick: () => void onUpdateStatus(enq.id, "FOLLOW_UP"),
                                    },
                                    {
                                      label: "Mark Not Interested",
                                      disabled: enq.status === "CLOSED",
                                      danger: true,
                                      onClick: () => void onUpdateStatus(enq.id, "CLOSED"),
                                    },
                                  ]
                                : []),
                            ]}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Bottom Numbered Pagination Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-[#ECEFFB] bg-[#FAF9FE]/70 px-3 py-2 text-[11px] text-[#4D5072] dark:border-[#232746] dark:bg-[#10142C]/80 dark:text-[#9DA6CC]">
          <p className="font-medium tabular-nums">
            Showing{" "}
            <strong className="text-[#08093B] dark:text-[#F3F5FF]">
              {filtered.length === 0 ? 0 : startIdx + 1} –{" "}
              {Math.min(startIdx + pageSize, filtered.length)}
            </strong>{" "}
            of{" "}
            <strong className="text-[#08093B] dark:text-[#F3F5FF]">
              {filtered.length.toLocaleString("en-IN")}
            </strong>{" "}
            enquiries
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5">
              <span>Rows per page:</span>
              <select
                aria-label="List rows per page"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-lg border border-[#D6DBF0] bg-white px-2 py-0.5 font-bold text-[#08093B] focus:outline-none cursor-pointer dark:border-[#30365C] dark:bg-[#141731] dark:text-[#F3F5FF]"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </label>

            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="First page"
                disabled={safePage <= 1}
                onClick={() => setPage(1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] bg-white text-[#4D5072] disabled:opacity-40 hover:border-[#663CF6] cursor-pointer dark:border-[#30365C] dark:bg-[#141731] dark:text-[#9DA6CC]"
              >
                <ChevronsLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Previous page"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] bg-white text-[#4D5072] disabled:opacity-40 hover:border-[#663CF6] cursor-pointer dark:border-[#30365C] dark:bg-[#141731] dark:text-[#9DA6CC]"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              {pageNumbers.map((p, idx) =>
                p === "..." ? (
                  <span key={`dots-${idx}`} className="px-1 text-[#76799C]">
                    ...
                  </span>
                ) : (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPage(p)}
                    aria-current={p === safePage ? "page" : undefined}
                    className={`flex h-7 min-w-7 px-1.5 items-center justify-center rounded-lg text-[11px] font-bold tabular-nums transition cursor-pointer ${
                      p === safePage
                        ? "bg-[#663CF6] text-white shadow-xs"
                        : "border border-[#D6DBF0] bg-white text-[#08093B] hover:border-[#663CF6] dark:border-[#30365C] dark:bg-[#141731] dark:text-[#F3F5FF]"
                    }`}
                  >
                    {p}
                  </button>
                ),
              )}

              <button
                type="button"
                aria-label="Next page"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] bg-white text-[#4D5072] disabled:opacity-40 hover:border-[#663CF6] cursor-pointer dark:border-[#30365C] dark:bg-[#141731] dark:text-[#9DA6CC]"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Last page"
                disabled={safePage >= totalPages}
                onClick={() => setPage(totalPages)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] bg-white text-[#4D5072] disabled:opacity-40 hover:border-[#663CF6] cursor-pointer dark:border-[#30365C] dark:bg-[#141731] dark:text-[#9DA6CC]"
              >
                <ChevronsRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
