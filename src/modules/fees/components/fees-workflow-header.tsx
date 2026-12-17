"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  HandCoins,
  Layers,
  LayoutDashboard,
  Receipt,
  Search,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import { formatInrFromPaise } from "@/modules/fees/calculator";
import type { FeesWorkspaceSnapshot } from "@/modules/fees/types";
import type { FeesWorkspaceTab } from "./fees-plan-micro-strip";

interface FeesWorkflowHeaderProps {
  workspace: FeesWorkspaceSnapshot;
  activeTab: FeesWorkspaceTab;
  canWrite: boolean;
  busy: boolean;
  onSelectTab: (tab: FeesWorkspaceTab) => void;
  onCollectStudent: (studentId: string) => void;
  onOpenLedger: (studentId: string) => void;
  onQuickBootstrap: () => Promise<void>;
}

type WorkflowGroupId =
  | "overview"
  | "collect"
  | "setup"
  | "assign"
  | "dues"
  | "reports";

interface SubTabItem {
  id: FeesWorkspaceTab;
  label: string;
  writeOnly?: boolean;
}

const GROUP_SUBTABS: Record<WorkflowGroupId, SubTabItem[]> = {
  overview: [{ id: "dashboard", label: "Fees Dashboard" }],
  collect: [{ id: "collect", label: "Counter Collection" }],
  setup: [
    { id: "structures", label: "Class Structures" },
    { id: "heads", label: "Fee Heads", writeOnly: true },
    { id: "categories", label: "Categories" },
    { id: "activity", label: "Activity Fees" },
  ],
  assign: [
    { id: "assignment", label: "Assign Fees" },
    { id: "concessions", label: "Concessions" },
  ],
  dues: [
    { id: "dues", label: "Due & Defaulters" },
    { id: "ledgers", label: "Student Ledgers" },
    { id: "receipts", label: "Fee Receipts" },
  ],
  reports: [
    { id: "reports", label: "Reports & CSV", writeOnly: true },
    { id: "settings", label: "Fee Settings" },
  ],
};

function resolveGroupForTab(tab: FeesWorkspaceTab): WorkflowGroupId {
  if (tab === "dashboard") return "overview";
  if (tab === "collect") return "collect";
  if (tab === "heads" || tab === "categories" || tab === "structures" || tab === "activity") {
    return "setup";
  }
  if (tab === "assign" || tab === "assignment" || tab === "concessions") return "assign";
  if (tab === "dues" || tab === "ledgers" || tab === "receipts") return "dues";
  return "reports";
}

export function FeesWorkflowHeader({
  workspace,
  activeTab,
  canWrite,
  busy,
  onSelectTab,
  onCollectStudent,
  onOpenLedger,
  onQuickBootstrap,
}: FeesWorkflowHeaderProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [hideChecklist, setHideChecklist] = useState(false);

  const activeGroup = resolveGroupForTab(activeTab);

  const overdueStudentsCount = useMemo(
    () => workspace.studentLedgers.filter((l) => l.overduePaise > 0).length,
    [workspace.studentLedgers],
  );

  const matchingLedgers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return workspace.studentLedgers
      .filter(
        (l) =>
          l.studentName.toLowerCase().includes(q) ||
          l.admissionNumber.toLowerCase().includes(q) ||
          l.className.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [searchQuery, workspace.studentLedgers]);

  const hasHeads = workspace.feeHeads.length > 0;
  const hasStructures = workspace.feeStructures.length > 0;
  const hasAssignments = workspace.assignments.length > 0;
  const setupNeedsAttention = canWrite && (!hasHeads || !hasStructures || !hasAssignments);

  const visibleSubTabs = GROUP_SUBTABS[activeGroup].filter(
    (item) => !item.writeOnly || canWrite,
  );

  const primaryGroups: Array<{
    id: WorkflowGroupId;
    label: string;
    defaultTab: FeesWorkspaceTab;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    {
      id: "overview",
      label: "Overview",
      defaultTab: "dashboard",
      icon: LayoutDashboard,
    },
    ...(canWrite
      ? [
          {
            id: "collect" as const,
            label: "Collect Fee",
            defaultTab: "collect" as const,
            icon: HandCoins,
          },
        ]
      : []),
    {
      id: "dues",
      label: "Dues & Ledgers",
      defaultTab: "dues",
      icon: Receipt,
      badge: overdueStudentsCount > 0 ? overdueStudentsCount : undefined,
    },
    {
      id: "assign",
      label: "Assign & Waivers",
      defaultTab: "assignment",
      icon: UserPlus,
    },
    {
      id: "setup",
      label: "Fee Setup",
      defaultTab: "structures",
      icon: Layers,
    },
    {
      id: "reports",
      label: canWrite ? "Reports & Settings" : "Settings",
      defaultTab: canWrite ? "reports" : "settings",
      icon: BarChart3,
    },
  ];

  return (
    <section
      aria-label="Fees Workflow Navigation"
      className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]"
    >
      {/* Top Bar: Context Summary + Instant Student Fee Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#4666E5] to-[#7A38E5] text-white shadow-xs">
            <CreditCard className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Fees &amp; Billing Hub
              </h1>
              <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#6D28D9] dark:bg-[#1E163B] dark:text-[#C4B5FD]">
                {workspace.currentAcademicYear}
              </span>
              {canWrite && (
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  Next: {workspace.nextReceiptPreview}
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
              Collected {formatInrFromPaise(workspace.totals.collectedPaise)} &middot; Pending{" "}
              <span className="font-bold text-amber-700 dark:text-amber-300">
                {formatInrFromPaise(workspace.totals.outstandingPaise)}
              </span>
              {overdueStudentsCount > 0 && (
                <>
                  {" "}
                  &middot;{" "}
                  <span className="font-bold text-rose-700 dark:text-rose-300">
                    {overdueStudentsCount} overdue
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Instant Student Search Jumper */}
        <div className="relative w-full lg:w-80">
          <Search
            className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Quick student fee search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Quick student jump (name / adm no)..."
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2 pl-9 pr-8 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8] dark:focus:bg-[#0D1025]"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear quick student search"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-2 text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          {searchQuery.trim().length > 0 && (
            <div className="absolute right-0 z-30 mt-1.5 w-full min-w-[300px] rounded-2xl border border-[#DCE0F4] bg-white p-2 shadow-lg dark:border-[#334155] dark:bg-[#0F172A]">
              {matchingLedgers.length === 0 ? (
                <p className="px-2 py-2 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                  No student matched &ldquo;{searchQuery.trim()}&rdquo;.
                </p>
              ) : (
                <ul className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                  {matchingLedgers.map((item) => (
                    <li
                      key={item.studentId}
                      className="flex items-center justify-between gap-2 px-2 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {item.studentName}
                        </p>
                        <p className="truncate text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                          {item.admissionNumber} &middot; {item.className}-{item.sectionName} &middot;{" "}
                          {item.outstandingPaise > 0
                            ? `Due ${formatInrFromPaise(item.outstandingPaise)}`
                            : "Cleared"}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {canWrite && (
                          <button
                            type="button"
                            aria-label={`Collect fees for ${item.studentName}`}
                            onClick={() => {
                              setSearchQuery("");
                              onCollectStudent(item.studentId);
                            }}
                            className="rounded-lg bg-[#7A38E5] px-2 py-1 text-[10px] font-extrabold text-white hover:bg-[#5E28C6]"
                          >
                            Collect
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Open ledger for ${item.studentName}`}
                          onClick={() => {
                            setSearchQuery("");
                            onOpenLedger(item.studentId);
                          }}
                          className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-[10px] font-bold text-[#0F172A] hover:border-[#7A38E5]/50 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                        >
                          Ledger
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Primary Workflow Pill Bar */}
      <div
        role="tablist"
        aria-label="Fee Workspace Sections"
        className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-[#F1F5F9] pt-3 dark:border-[#1E293B]"
      >
        {primaryGroups.map((grp) => {
          const Icon = grp.icon;
          const isActive = activeGroup === grp.id;
          return (
            <button
              key={grp.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectTab(grp.defaultTab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
                isActive
                  ? "bg-[#7A38E5] text-white shadow-xs"
                  : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:border-[#7A38E5]/40 hover:text-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1] dark:hover:text-[#C4B5FD]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{grp.label}</span>
              {grp.badge !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-black leading-none ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300"
                  }`}
                >
                  {grp.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Sub-navigation Pills when group has multiple tabs */}
      {visibleSubTabs.length > 1 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {visibleSubTabs.map((sub) => {
            const normalizedActive = activeTab === "assign" ? "assignment" : activeTab;
            const isSubActive = normalizedActive === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => onSelectTab(sub.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  isSubActive
                    ? "bg-[#F6F2FF] text-[#6D28D9] ring-1 ring-[#7A38E5]/40 dark:bg-[#1E163B] dark:text-[#C4B5FD] dark:ring-[#7A38E5]/60"
                    : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F8FAFC]"
                }`}
              >
                {sub.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Guided Quick Setup Banner for New Schools */}
      {setupNeedsAttention && !hideChecklist && (
        <div className="mt-3 rounded-2xl border border-[#DDD6FE] bg-gradient-to-r from-[#F6F2FF] via-white to-[#F0F7FF] p-3.5 dark:border-[#312E81] dark:from-[#171332] dark:via-[#0F172A] dark:to-[#0E1A33]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#4C1D95] dark:text-[#C4B5FD]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Quick Fee Setup Guide</span>
              </div>
              <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                Complete 3 quick steps to start billing &amp; collecting fees cleanly:
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onSelectTab("heads")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    hasHeads
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-white text-[#0F172A] ring-1 ring-[#CBD5E1] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:ring-[#334155]"
                  }`}
                >
                  {hasHeads ? (
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-3 w-3 text-amber-500" aria-hidden="true" />
                  )}
                  <span>1. Fee Heads ({workspace.feeHeads.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectTab("structures")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    hasStructures
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-white text-[#0F172A] ring-1 ring-[#CBD5E1] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:ring-[#334155]"
                  }`}
                >
                  {hasStructures ? (
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <FileSpreadsheet className="h-3 w-3 text-[#7A38E5]" aria-hidden="true" />
                  )}
                  <span>2. Class Fee Structures ({workspace.feeStructures.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectTab("assignment")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    hasAssignments
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-white text-[#0F172A] ring-1 ring-[#CBD5E1] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:ring-[#334155]"
                  }`}
                >
                  {hasAssignments ? (
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <UserPlus className="h-3 w-3 text-[#4666E5]" aria-hidden="true" />
                  )}
                  <span>3. Assign to Students ({workspace.assignments.length})</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {(!hasHeads || !hasStructures) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onQuickBootstrap()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#4666E5] to-[#7A38E5] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{busy ? "Setting up..." : "1-Click Starter Setup"}</span>
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss setup guide"
                onClick={() => setHideChecklist(true)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-white/70 hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F8FAFC]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
