"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  Compass,
  FileSearch,
  GraduationCap,
  Loader2,
  Search,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import type {
  GlobalSearchApiResponse,
  GlobalSearchRecordItem,
} from "@/app/api/school/search/route";
import {
  buildGlobalSearchNavCatalog,
  type GlobalSearchNavItem,
} from "./global-search-catalog";

export interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  schoolSlug: string;
  schoolName: string;
}

type SearchCategoryFilter =
  | "all"
  | "pages"
  | "student"
  | "staff"
  | "guardian"
  | "admission"
  | "exam";

interface UnifiedResultEntry {
  key: string;
  group: "pages" | "student" | "staff" | "guardian" | "admission" | "exam";
  title: string;
  subtitle: string;
  badge?: string;
  subPath: string;
}

const CATEGORY_TABS: ReadonlyArray<{ id: SearchCategoryFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "pages", label: "Pages & Modules" },
  { id: "student", label: "Students" },
  { id: "staff", label: "Staff" },
  { id: "guardian", label: "Parents" },
  { id: "admission", label: "Admissions" },
  { id: "exam", label: "Exams" },
];

function getCategoryMeta(group: UnifiedResultEntry["group"]) {
  switch (group) {
    case "student":
      return {
        label: "Students",
        icon: GraduationCap,
        badgeClass:
          "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30",
      };
    case "staff":
      return {
        label: "Staff & Teachers",
        icon: UserCheck,
        badgeClass:
          "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30",
      };
    case "guardian":
      return {
        label: "Parents & Guardians",
        icon: Users,
        badgeClass:
          "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
      };
    case "admission":
      return {
        label: "Admission Enquiries",
        icon: UserPlus,
        badgeClass:
          "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
      };
    case "exam":
      return {
        label: "Examinations",
        icon: Award,
        badgeClass:
          "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30",
      };
    case "pages":
    default:
      return {
        label: "Pages & Modules",
        icon: Compass,
        badgeClass:
          "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
      };
  }
}

export function GlobalSearchModal({
  open,
  onClose,
  schoolSlug,
  schoolName,
}: GlobalSearchModalProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<SearchCategoryFilter>("all");
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [recordResults, setRecordResults] = useState<GlobalSearchApiResponse["results"]>({
    students: [],
    staff: [],
    guardians: [],
    admissions: [],
    exams: [],
  });

  const navCatalog = useMemo(() => buildGlobalSearchNavCatalog(), []);

  useEffect(() => {
    if (!open) return;
    setActiveIndex(0);
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 10);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setLoading(false);
      setRecordResults({
        students: [],
        staff: [],
        guardians: [],
        admissions: [],
        exams: [],
      });
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/school/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal },
        );
        if (!res.ok || !res.headers.get("content-type")?.includes("application/json")) {
          setLoading(false);
          return;
        }
        const json = (await res.json()) as Partial<GlobalSearchApiResponse>;
        if (!controller.signal.aborted && json.results) {
          setRecordResults(json.results);
        }
      } catch {
        // Ignore aborted or transient fetch errors
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 180);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, query]);

  const matchingPages = useMemo<GlobalSearchNavItem[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return navCatalog.filter((item) => item.featured).slice(0, 8);
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    return navCatalog
      .filter((item) => {
        const haystack = `${item.title} ${item.module} ${item.keywords}`.toLowerCase();
        return tokens.every((t) => haystack.includes(t));
      })
      .slice(0, 8);
  }, [navCatalog, query]);

  const flatResults = useMemo<UnifiedResultEntry[]>(() => {
    const entries: UnifiedResultEntry[] = [];
    const pushRecords = (
      list: GlobalSearchRecordItem[],
      group: UnifiedResultEntry["group"],
    ) => {
      for (const item of list) {
        entries.push({
          key: `${group}-${item.id}`,
          group,
          title: item.title,
          subtitle: item.subtitle,
          badge: item.badge,
          subPath: item.subPath,
        });
      }
    };

    if (activeFilter === "all" || activeFilter === "student") {
      pushRecords(recordResults.students, "student");
    }
    if (activeFilter === "all" || activeFilter === "staff") {
      pushRecords(recordResults.staff, "staff");
    }
    if (activeFilter === "all" || activeFilter === "guardian") {
      pushRecords(recordResults.guardians, "guardian");
    }
    if (activeFilter === "all" || activeFilter === "admission") {
      pushRecords(recordResults.admissions, "admission");
    }
    if (activeFilter === "all" || activeFilter === "exam") {
      pushRecords(recordResults.exams, "exam");
    }
    if (activeFilter === "all" || activeFilter === "pages") {
      for (const nav of matchingPages) {
        entries.push({
          key: nav.id,
          group: "pages",
          title: nav.title,
          subtitle: `${nav.module} · /${nav.subPath || "dashboard"}`,
          badge: nav.module,
          subPath: nav.subPath,
        });
      }
    }

    return entries;
  }, [activeFilter, matchingPages, recordResults]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, activeFilter]);

  const handleSelect = useCallback(
    (entry: UnifiedResultEntry) => {
      onClose();
      setQuery("");
      router.push(buildSchoolRoute(schoolSlug, entry.subPath));
    },
    [onClose, router, schoolSlug],
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) =>
          flatResults.length === 0 ? 0 : (prev + 1) % flatResults.length,
        );
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) =>
          flatResults.length === 0
            ? 0
            : (prev - 1 + flatResults.length) % flatResults.length,
        );
        return;
      }
      if (e.key === "Enter" && flatResults[activeIndex]) {
        e.preventDefault();
        handleSelect(flatResults[activeIndex]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, flatResults, handleSelect, onClose, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 backdrop-blur-xs p-3 sm:pt-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Search ${schoolName} workspace`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl dark:border-[#334155] dark:bg-[#0F132A]">
        {/* Search Input Header */}
        <div className="flex items-center gap-2.5 border-b border-[#E2E8F0] px-4 py-3 dark:border-[#1E293B]">
          <Search
            className="h-4.5 w-4.5 shrink-0 text-[#7A38E5] dark:text-[#29D8F5]"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search students, staff, parents, exams, or jump to any module..."
            aria-label="Global workspace search"
            className="w-full bg-transparent text-sm font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
          />
          {loading && (
            <Loader2
              className="h-4 w-4 shrink-0 animate-spin text-[#7A38E5] dark:text-[#29D8F5]"
              aria-label="Searching"
            />
          )}
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search query"
              className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-semibold text-[#475569] hover:bg-[#F1F5F9] dark:border-[#334155] dark:bg-[#161A36] dark:text-[#CBD5E1]"
          >
            ESC
          </button>
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#F1F5F9] bg-[#F8FAFC]/80 px-4 py-2 dark:border-[#1E293B] dark:bg-[#0B0F23]">
          {CATEGORY_TABS.map((tab) => {
            const active = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFilter(tab.id)}
                className={
                  active
                    ? "shrink-0 rounded-full bg-[#7A38E5] px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs dark:bg-[#1FA2FF] dark:text-[#090D1F]"
                    : "shrink-0 rounded-full border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#475569] transition hover:border-[#7A38E5] hover:text-[#7A38E5] dark:border-[#334155] dark:bg-[#161A36] dark:text-[#CBD5E1] dark:hover:border-[#29D8F5] dark:hover:text-[#29D8F5]"
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Results List */}
        <div className="max-h-[58vh] overflow-y-auto p-2">
          {flatResults.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-4 text-center">
              <FileSearch
                className="mb-2 h-8 w-8 text-[#94A3B8] dark:text-[#64748B]"
                aria-hidden="true"
              />
              <p className="text-sm font-semibold text-[#334155] dark:text-[#E2E8F0]">
                {loading
                  ? "Searching school workspace..."
                  : query.trim().length >= 2
                    ? `No results found for "${query.trim()}"`
                    : "Type at least 2 characters to search records"}
              </p>
              <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                Try searching student names, admission numbers, staff, exams, or module names.
              </p>
            </div>
          ) : (
            <ul role="listbox" aria-label="Search results" className="space-y-1">
              {flatResults.map((entry, idx) => {
                const isSelected = idx === activeIndex;
                const meta = getCategoryMeta(entry.group);
                const Icon = meta.icon;
                return (
                  <li key={entry.key} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelect(entry)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                        isSelected
                          ? "bg-[#F3EEFE] text-[#0F172A] dark:bg-[#1A2145] dark:text-white"
                          : "text-[#334155] hover:bg-[#F8FAFC] dark:text-[#E2E8F0] dark:hover:bg-[#151A36]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${meta.badgeClass}`}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-[13px] font-semibold">
                              {entry.title}
                            </span>
                            {entry.badge && (
                              <span
                                className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide ${meta.badgeClass}`}
                              >
                                {entry.badge}
                              </span>
                            )}
                          </div>
                          <p className="truncate text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
                            {entry.subtitle}
                          </p>
                        </div>
                      </div>
                      <ArrowRight
                        className={`h-4 w-4 shrink-0 transition ${
                          isSelected
                            ? "translate-x-0.5 text-[#7A38E5] dark:text-[#29D8F5]"
                            : "text-[#94A3B8] dark:text-[#64748B]"
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-[11px] text-[#64748B] dark:border-[#1E293B] dark:bg-[#0B0F23] dark:text-[#94A3B8]">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="rounded border border-[#CBD5E1] bg-white px-1 py-0.5 font-mono text-[10px] dark:border-[#334155] dark:bg-[#161A36]">
                ↑↓
              </kbd>{" "}
              Navigate
            </span>
            <span>
              <kbd className="rounded border border-[#CBD5E1] bg-white px-1 py-0.5 font-mono text-[10px] dark:border-[#334155] dark:bg-[#161A36]">
                Enter
              </kbd>{" "}
              Open
            </span>
          </div>
          <span>{query.trim().length === 0 ? "Quick Jump Modules" : `${flatResults.length} results`}</span>
        </div>
      </div>
    </div>
  );
}
