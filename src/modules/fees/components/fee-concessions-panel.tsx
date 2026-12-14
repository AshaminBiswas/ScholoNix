"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  Briefcase,
  Calendar,
  CheckCircle2,
  Coins,
  Copy,
  Eye,
  FileText,
  GraduationCap,
  Heart,
  History,
  Layers,
  Pencil,
  Percent,
  Plus,
  Search,
  Trash2,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { formatInrFromPaise } from "@/modules/fees/calculator";
import type {
  FeeConcessionRecord,
  FeeConcessionRuleRecord,
  FeesWorkspaceSnapshot,
} from "@/modules/fees/types";

interface FeeConcessionsPanelProps {
  workspace: FeesWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  onPostAction: (payload: Record<string, unknown>, successText: string) => Promise<unknown>;
}

type ConcessionSubTab =
  | "rules"
  | "student-concessions"
  | "applications"
  | "approvals"
  | "history";

const CATEGORY_LABELS: Record<FeeConcessionRuleRecord["concessionCategory"], string> = {
  SCHOLARSHIP: "Scholarship",
  DISCOUNT: "Discount",
  WAIVER: "Waiver",
};

const RULE_PILL_STYLES = [
  { pill: "bg-[#F3EEFF] text-[#6D28D9] dark:bg-[#2E1065]/70 dark:text-[#C4B5FD]", icon: Award },
  { pill: "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300", icon: Users },
  { pill: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300", icon: Briefcase },
  { pill: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300", icon: Heart },
  { pill: "bg-pink-100 text-pink-800 dark:bg-pink-950/70 dark:text-pink-300", icon: GraduationCap },
  { pill: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300", icon: Trophy },
];

function formatDisplayDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function FeeConcessionsPanel({
  workspace,
  canWrite,
  busy,
  onPostAction,
}: FeeConcessionsPanelProps) {
  const rules = useMemo(() => workspace.concessionRules ?? [], [workspace.concessionRules]);
  const [subTab, setSubTab] = useState<ConcessionSubTab>("rules");
  const [ruleSearch, setRuleSearch] = useState("");
  const [ruleStatusFilter, setRuleStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

  const [viewingRule, setViewingRule] = useState<FeeConcessionRuleRecord | null>(null);
  const [viewingConcession, setViewingConcession] = useState<FeeConcessionRecord | null>(null);

  // Add / Edit Rule Modal
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<FeeConcessionRuleRecord | null>(null);
  const [ruleName, setRuleName] = useState("");
  const [ruleCategory, setRuleCategory] =
    useState<FeeConcessionRuleRecord["concessionCategory"]>("SCHOLARSHIP");
  const [ruleValueType, setRuleValueType] = useState<"PERCENTAGE" | "FLAT_PAISE">("PERCENTAGE");
  const [ruleValueInput, setRuleValueInput] = useState("25");
  const [ruleApplicableFor, setRuleApplicableFor] = useState("Selected Students");
  const [ruleValidFrom, setRuleValidFrom] = useState("2025-04-01");
  const [ruleValidTo, setRuleValidTo] = useState("2026-03-31");
  const [ruleIsActive, setRuleIsActive] = useState(true);

  // Apply Student Concession Modal
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [applyStudentId, setApplyStudentId] = useState(workspace.students[0]?.id ?? "");
  const [applyType, setApplyType] = useState<"FLAT_PAISE" | "PERCENTAGE">("PERCENTAGE");
  const [applyValue, setApplyValue] = useState("10");
  const [applyReason, setApplyReason] = useState("");

  const studentById = useMemo(
    () => new Map(workspace.students.map((s) => [s.id, s])),
    [workspace.students],
  );

  const kpis = useMemo(() => {
    const distinctStudents = new Set(workspace.concessions.map((c) => c.studentId)).size;
    const totalConcessionPaise = workspace.totals.concessionPaise;
    const totalDemandPaise = workspace.totals.grossBilledPaise;
    const ratePct =
      totalDemandPaise > 0
        ? Math.round((totalConcessionPaise / totalDemandPaise) * 10000) / 100
        : 0;
    const activeRulesCount = rules.filter((r) => r.isActive).length;
    return {
      distinctStudents,
      totalConcessionPaise,
      totalDemandPaise,
      ratePct,
      activeRulesCount,
    };
  }, [workspace.concessions, workspace.totals, rules]);

  const filteredRules = useMemo(() => {
    const q = ruleSearch.trim().toLowerCase();
    return rules.filter((r) => {
      if (q && !r.name.toLowerCase().includes(q) && !r.applicableFor.toLowerCase().includes(q)) {
        return false;
      }
      if (ruleStatusFilter === "ACTIVE" && !r.isActive) return false;
      if (ruleStatusFilter === "INACTIVE" && r.isActive) return false;
      return true;
    });
  }, [rules, ruleSearch, ruleStatusFilter]);

  function openCreateRuleModal() {
    if (!canWrite) return;
    setEditingRule(null);
    setRuleName("");
    setRuleCategory("SCHOLARSHIP");
    setRuleValueType("PERCENTAGE");
    setRuleValueInput("25");
    setRuleApplicableFor("Selected Students");
    setRuleValidFrom("2025-04-01");
    setRuleValidTo("2026-03-31");
    setRuleIsActive(true);
    setRuleModalOpen(true);
  }

  function openEditRuleModal(rule: FeeConcessionRuleRecord) {
    if (!canWrite) return;
    setEditingRule(rule);
    setRuleName(rule.name);
    setRuleCategory(rule.concessionCategory);
    setRuleValueType(rule.valueType);
    setRuleValueInput(
      rule.valueType === "FLAT_PAISE"
        ? String(Math.round(rule.value / 100))
        : String(rule.value),
    );
    setRuleApplicableFor(rule.applicableFor);
    setRuleValidFrom(rule.validFrom);
    setRuleValidTo(rule.validTo);
    setRuleIsActive(rule.isActive);
    setRuleModalOpen(true);
  }

  async function handleSaveRule(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite) return;
    const numeric = Number(ruleValueInput) || 1;
    const value = ruleValueType === "FLAT_PAISE" ? Math.round(numeric * 100) : Math.round(numeric);

    if (editingRule) {
      const res = await onPostAction(
        {
          action: "UPDATE_CONCESSION_RULE",
          ruleId: editingRule.id,
          name: ruleName.trim(),
          concessionCategory: ruleCategory,
          valueType: ruleValueType,
          value,
          applicableFor: ruleApplicableFor.trim(),
          validFrom: ruleValidFrom,
          validTo: ruleValidTo,
          isActive: ruleIsActive,
        },
        `Updated concession rule "${ruleName.trim()}".`,
      );
      if (res) setRuleModalOpen(false);
    } else {
      const res = await onPostAction(
        {
          action: "CREATE_CONCESSION_RULE",
          name: ruleName.trim(),
          concessionCategory: ruleCategory,
          valueType: ruleValueType,
          value,
          applicableFor: ruleApplicableFor.trim(),
          validFrom: ruleValidFrom,
          validTo: ruleValidTo,
          isActive: ruleIsActive,
        },
        `Created concession rule "${ruleName.trim()}".`,
      );
      if (res) setRuleModalOpen(false);
    }
  }

  async function handleDuplicateRule(rule: FeeConcessionRuleRecord) {
    if (!canWrite) return;
    await onPostAction(
      {
        action: "CREATE_CONCESSION_RULE",
        name: `${rule.name} (Copy)`,
        concessionCategory: rule.concessionCategory,
        valueType: rule.valueType,
        value: rule.value,
        applicableFor: rule.applicableFor,
        validFrom: rule.validFrom,
        validTo: rule.validTo,
        isActive: rule.isActive,
      },
      `Duplicated concession rule "${rule.name}".`,
    );
  }

  async function handleApplyStudentConcession(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite) return;
    const raw = Number(applyValue) || 0;
    if (raw <= 0) return;
    const value = applyType === "FLAT_PAISE" ? Math.round(raw * 100) : raw;
    const res = await onPostAction(
      {
        action: "APPLY_CONCESSION",
        studentId: applyStudentId,
        academicYear: workspace.currentAcademicYear,
        concessionType: applyType,
        value,
        reason: applyReason.trim(),
      },
      "Applied student fee concession.",
    );
    if (res) {
      setApplyModalOpen(false);
      setApplyReason("");
    }
  }

  return (
    <div className="space-y-4">
      {/* 5 KPI Summary Cards */}
      <section aria-label="Fee Concessions KPIs" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-[18px] border border-[#E2E8F0] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.distinctStudents}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Students with Concession</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#D1FAE5] bg-emerald-50/40 p-3.5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
              <Coins className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(kpis.totalConcessionPaise)}
              </p>
              <p className="truncate text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                Total Concession Amount
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#DBEAFE] bg-sky-50/40 p-3.5 shadow-xs dark:border-sky-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(kpis.totalDemandPaise)}
              </p>
              <p className="truncate text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Total Fee Demand
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#FEF3C7] bg-amber-50/40 p-3.5 shadow-xs dark:border-amber-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
              <Percent className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.ratePct}%</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Concession Rate</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#FCE7F3] bg-pink-50/40 p-3.5 shadow-xs dark:border-pink-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pink-100 text-pink-700 dark:bg-pink-950/70 dark:text-pink-300">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.activeRulesCount}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Active Concession Rules</p>
            </div>
          </div>
        </div>
      </section>

      {/* 5 Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Fee Concessions Sections"
          className="flex flex-wrap items-center gap-1.5 rounded-[14px] border border-[#E2E8F0] bg-white p-1.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]"
        >
          {[
            { id: "rules" as const, label: "Concession Rules", icon: Percent },
            { id: "student-concessions" as const, label: "Student Concessions", icon: Users },
            { id: "applications" as const, label: "Applications", icon: FileText },
            { id: "approvals" as const, label: "Approval Requests", icon: CheckCircle2 },
            { id: "history" as const, label: "History", icon: History },
          ].map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-[10px] px-3 py-2 text-xs font-bold transition ${
                  active
                    ? "bg-[#7A38E5] text-white shadow-2xs"
                    : "text-[#475569] hover:bg-[#F7F9FC] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {t.label}
              </button>
            );
          })}
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={() => setApplyModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#7A38E5] bg-white px-3.5 py-2 text-xs font-extrabold text-[#7A38E5] hover:bg-[#F3EEFF] dark:bg-[#0F172A] dark:text-[#C4B5FD]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Apply Student Concession
          </button>
        )}
      </div>

      {/* Sub-tab 1: Concession Rules */}
      {subTab === "rules" && (
        <section className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                <Layers className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
                Concession Rules ({filteredRules.length})
              </h2>
              {!canWrite && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  Read-Only Role
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={ruleSearch}
                  onChange={(e) => setRuleSearch(e.target.value)}
                  placeholder="Search by rule name..."
                  aria-label="Search concession rules"
                  className="w-52 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
              </div>

              <select
                aria-label="Filter rule status"
                value={ruleStatusFilter}
                onChange={(e) => setRuleStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")}
                className="rounded-[12px] border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <option value="ALL">Status: All</option>
                <option value="ACTIVE">Status: Active</option>
                <option value="INACTIVE">Status: Inactive</option>
              </select>

              {canWrite && (
                <button
                  type="button"
                  onClick={openCreateRuleModal}
                  className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#5E28C6]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Concession Rule
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-bold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2.5 pr-3">#</th>
                  <th className="py-2.5 pr-3">Rule Name</th>
                  <th className="py-2.5 pr-3">Concession Type</th>
                  <th className="py-2.5 pr-3">Concession Value</th>
                  <th className="py-2.5 pr-3">Applicable For</th>
                  <th className="py-2.5 pr-3">Validity</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {filteredRules.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-4 text-center text-[#64748B] dark:text-[#94A3B8]">
                      No concession rules configured yet.
                    </td>
                  </tr>
                ) : (
                  filteredRules.map((rule, idx) => {
                    const style = RULE_PILL_STYLES[idx % RULE_PILL_STYLES.length]!;
                    const RuleIcon = style.icon;
                    return (
                      <tr key={rule.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#0B1222]/60">
                        <td className="py-3 pr-3 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          {idx + 1}
                        </td>
                        <td className="py-3 pr-3">
                          <span className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-bold ${style.pill}`}>
                            <RuleIcon className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{rule.name}</span>
                          </span>
                        </td>
                        <td className="py-3 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          {CATEGORY_LABELS[rule.concessionCategory]}
                        </td>
                        <td className="py-3 pr-3 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {rule.valueType === "PERCENTAGE"
                            ? `${rule.value}%`
                            : formatInrFromPaise(rule.value)}
                        </td>
                        <td className="py-3 pr-3 text-[#475569] dark:text-[#CBD5E1]">
                          {rule.applicableFor}
                        </td>
                        <td className="py-3 pr-3 text-[#475569] dark:text-[#94A3B8]">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                            {formatDisplayDate(rule.validFrom)} &ndash; {formatDisplayDate(rule.validTo)}
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              rule.isActive
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            }`}
                          >
                            {rule.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {canWrite && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => openEditRuleModal(rule)}
                                aria-label={`Edit ${rule.name}`}
                                className="rounded-lg p-1.5 text-[#7A38E5] hover:bg-[#F3EEFF] dark:text-[#C4B5FD] dark:hover:bg-[#1D1538]"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setViewingRule(rule)}
                              aria-label={`View ${rule.name}`}
                              className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            {canWrite && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDuplicateRule(rule)}
                                  aria-label={`Duplicate ${rule.name}`}
                                  className="rounded-lg p-1.5 text-[#4666E5] hover:bg-[#EEF2FF] dark:text-[#93C5FD] dark:hover:bg-[#1E293B]"
                                >
                                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void onPostAction(
                                      { action: "DELETE_CONCESSION_RULE", ruleId: rule.id },
                                      `Deleted concession rule "${rule.name}".`,
                                    )
                                  }
                                  aria-label={`Delete ${rule.name}`}
                                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Recent Concession Applications Card (Always shown on Rules tab or when Applications/Student Concessions/History selected) */}
      <section className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <FileText className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
            {subTab === "student-concessions"
              ? "Student Concessions"
              : subTab === "approvals"
                ? "Approval Requests"
                : subTab === "history"
                  ? "Concession History"
                  : "Recent Concession Applications"}
          </h2>
          {subTab === "rules" && (
            <button
              type="button"
              onClick={() => setSubTab("applications")}
              className="text-xs font-bold text-[#7A38E5] hover:underline dark:text-[#C4B5FD]"
            >
              View All Applications &rsaquo;
            </button>
          )}
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] font-bold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">Student</th>
                <th className="py-2 pr-3">Class &amp; Section</th>
                <th className="py-2 pr-3">Applied For</th>
                <th className="py-2 pr-3">Requested Value</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Applied On</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {workspace.concessions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-4 text-center text-[#64748B] dark:text-[#94A3B8]">
                    No student concessions applied yet.
                  </td>
                </tr>
              ) : (
                workspace.concessions.map((c, idx) => {
                  const stu = studentById.get(c.studentId);
                  return (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-3 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {stu ? `${stu.studentName} (${stu.admissionNumber})` : c.studentId}
                      </td>
                      <td className="py-2.5 pr-3 text-[#475569] dark:text-[#CBD5E1]">
                        {stu ? `${stu.className} – ${stu.sectionName}` : "—"}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {c.reason}
                      </td>
                      <td className="py-2.5 pr-3 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {c.concessionType === "PERCENTAGE"
                          ? `${c.inputValue}% (${formatInrFromPaise(c.amountPaise)})`
                          : formatInrFromPaise(c.amountPaise)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Approved
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-[#64748B] dark:text-[#94A3B8]">
                        {formatDisplayDate(c.appliedAt.slice(0, 10))}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setViewingConcession(c)}
                          aria-label={`View concession ${c.id}`}
                          className="rounded-lg p-1.5 text-[#7A38E5] hover:bg-[#F3EEFF] dark:text-[#C4B5FD]"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* View Rule Modal */}
      {viewingRule && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{viewingRule.name}</h3>
              <button type="button" onClick={() => setViewingRule(null)} aria-label="Close rule modal" className="p-1 text-[#64748B]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <dl className="mt-4 divide-y divide-[#F1F5F9] text-xs dark:divide-[#1E293B]">
              <div className="flex justify-between py-2"><dt className="text-[#64748B] dark:text-[#94A3B8]">Category</dt><dd className="font-bold">{CATEGORY_LABELS[viewingRule.concessionCategory]}</dd></div>
              <div className="flex justify-between py-2"><dt className="text-[#64748B]">Value</dt><dd className="font-bold">{viewingRule.valueType === "PERCENTAGE" ? `${viewingRule.value}%` : formatInrFromPaise(viewingRule.value)}</dd></div>
              <div className="flex justify-between py-2"><dt className="text-[#64748B] dark:text-[#94A3B8]">Applicable For</dt><dd className="font-bold">{viewingRule.applicableFor}</dd></div>
              <div className="flex justify-between py-2"><dt className="text-[#64748B]">Validity</dt><dd className="font-bold">{viewingRule.validFrom} &ndash; {viewingRule.validTo}</dd></div>
            </dl>
          </div>
        </div>
      )}

      {/* View Student Concession Modal */}
      {viewingConcession && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Concession Details</h3>
              <button type="button" onClick={() => setViewingConcession(null)} aria-label="Close concession modal" className="p-1 text-[#64748B]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <dl className="mt-4 divide-y divide-[#F1F5F9] text-xs dark:divide-[#1E293B]">
              <div className="flex justify-between py-2"><dt className="text-[#64748B] dark:text-[#94A3B8]">Reason</dt><dd className="font-bold">{viewingConcession.reason}</dd></div>
              <div className="flex justify-between py-2"><dt className="text-[#64748B]">Amount</dt><dd className="font-bold">{formatInrFromPaise(viewingConcession.amountPaise)}</dd></div>
              <div className="flex justify-between py-2"><dt className="text-[#64748B] dark:text-[#94A3B8]">Approved By</dt><dd className="font-bold">{viewingConcession.appliedByName}</dd></div>
            </dl>
          </div>
        </div>
      )}

      {/* Add / Edit Concession Rule Modal (Write Roles Only) */}
      {ruleModalOpen && canWrite && (
        <div role="dialog" aria-modal="true" aria-labelledby="rule-modal-title" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3 id="rule-modal-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {editingRule ? "Edit Concession Rule" : "Add Concession Rule"}
              </h3>
              <button type="button" onClick={() => setRuleModalOpen(false)} aria-label="Close rule form" className="p-1 text-[#64748B] dark:text-[#94A3B8]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveRule(e)} className="mt-4 space-y-3">
              <div>
                <label htmlFor="rule-name" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Rule Name *</label>
                <input id="rule-name" required value={ruleName} onChange={(e) => setRuleName(e.target.value)} placeholder="e.g., Merit Scholarship" className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rule-cat" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Concession Type</label>
                  <select id="rule-cat" value={ruleCategory} onChange={(e) => setRuleCategory(e.target.value as FeeConcessionRuleRecord["concessionCategory"])} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                    <option value="SCHOLARSHIP">Scholarship</option>
                    <option value="DISCOUNT">Discount</option>
                    <option value="WAIVER">Waiver</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="rule-val-type" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Value Type</label>
                  <select id="rule-val-type" value={ruleValueType} onChange={(e) => setRuleValueType(e.target.value as "PERCENTAGE" | "FLAT_PAISE")} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                    <option value="PERCENTAGE">Percentage (%)</option>
                    <option value="FLAT_PAISE">Flat Amount (₹)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rule-val" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Value *</label>
                  <input id="rule-val" type="number" min={1} required value={ruleValueInput} onChange={(e) => setRuleValueInput(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
                </div>
                <div>
                  <label htmlFor="rule-app" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Applicable For *</label>
                  <input id="rule-app" required value={ruleApplicableFor} onChange={(e) => setRuleApplicableFor(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rule-from" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Valid From</label>
                  <input id="rule-from" type="date" required value={ruleValidFrom} onChange={(e) => setRuleValidFrom(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
                </div>
                <div>
                  <label htmlFor="rule-to" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Valid To</label>
                  <input id="rule-to" type="date" required value={ruleValidTo} onChange={(e) => setRuleValidTo(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setRuleModalOpen(false)} className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#475569] dark:border-[#334155] dark:text-[#CBD5E1]">Cancel</button>
                <button type="submit" disabled={busy} className="rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#5E28C6] disabled:opacity-50">
                  {editingRule ? "Save Changes" : "Save Rule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Apply Student Concession Modal (Write Roles Only) */}
      {applyModalOpen && canWrite && (
        <div role="dialog" aria-modal="true" aria-labelledby="apply-conc-title" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3 id="apply-conc-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Apply Student Concession</h3>
              <button type="button" onClick={() => setApplyModalOpen(false)} aria-label="Close apply concession" className="p-1 text-[#64748B]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={(e) => void handleApplyStudentConcession(e)} className="mt-4 space-y-3">
              <div>
                <label htmlFor="apply-stu" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Student</label>
                <select id="apply-stu" value={applyStudentId} onChange={(e) => setApplyStudentId(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                  {workspace.students.map((st) => (
                    <option key={st.id} value={st.id}>{st.studentName} ({st.className})</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="apply-type" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Type</label>
                  <select id="apply-type" value={applyType} onChange={(e) => setApplyType(e.target.value as "FLAT_PAISE" | "PERCENTAGE")} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                    <option value="PERCENTAGE">Percentage (%)</option>
                    <option value="FLAT_PAISE">Flat Amount (₹)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="apply-val" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Value</label>
                  <input id="apply-val" type="number" min={1} required value={applyValue} onChange={(e) => setApplyValue(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
                </div>
              </div>
              <div>
                <label htmlFor="apply-reason" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Reason / Rule *</label>
                <input id="apply-reason" required value={applyReason} onChange={(e) => setApplyReason(e.target.value)} placeholder="e.g., Merit Scholarship" className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setApplyModalOpen(false)} className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#475569] dark:border-[#334155] dark:text-[#CBD5E1]">Cancel</button>
                <button type="submit" disabled={busy} className="rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#5E28C6] disabled:opacity-50">Apply Concession</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
