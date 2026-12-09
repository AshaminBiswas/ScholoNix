"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Building2,
  Check,
  Crown,
  Layers,
  Lock,
  Save,
  ShieldCheck,
  Sliders,
  Sparkles,
  Users,
} from "lucide-react";
import {
  FEATURE_MODULE_DEFINITIONS,
  PLAN_TIER_ENTITLEMENTS,
  normalizeModuleEntitlementMap,
  normalizePlanTier,
  type FeatureModuleCategory,
  type FeatureModuleKey,
  type ModuleEntitlementMap,
} from "@/modules/platform/feature-engine";
import type {
  PlatformPlanRecord,
  PlatformSchoolEntry,
  SaaSPlanValue,
} from "@/modules/platform/types";

interface PlatformFeatureEngineSectionProps {
  plans: PlatformPlanRecord[];
  schools: PlatformSchoolEntry[];
  onPlansUpdated: () => Promise<void>;
  onNotify: (type: "success" | "error", text: string) => void;
}

const CARD_SURFACE =
  "rounded-[18px] border border-[#F7F9FC] bg-white/95 backdrop-blur-md shadow-[0_8px_24px_rgba(79,39,232,0.05)] dark:border-[#1E293B] dark:bg-[#0F172A]/95 dark:shadow-[0_10px_28px_rgba(2, 6, 23,0.45)]";

const INPUT_CLS =
  "w-full rounded-[10px] border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]";

const CATEGORY_ORDER: FeatureModuleCategory[] = [
  "PORTALS",
  "CORE",
  "ACADEMIC",
  "OPERATIONS",
  "ENTERPRISE",
];

const CATEGORY_LABELS: Record<FeatureModuleCategory, string> = {
  PORTALS: "School Tenant Portals",
  CORE: "Core Institution Modules",
  ACADEMIC: "Academics, Attendance & Exams",
  OPERATIONS: "Finance, Staff HRMS & Operations",
  ENTERPRISE: "Enterprise & Developer Capabilities",
};

export function PlatformFeatureEngineSection({
  plans,
  schools,
  onPlansUpdated,
  onNotify,
}: PlatformFeatureEngineSectionProps) {
  const [selectedPlanId, setSelectedPlanId] = useState<string>("");
  const [draftLimits, setDraftLimits] = useState({
    maxStudents: 500,
    maxStaff: 50,
    maxTeachers: 35,
    maxBranches: 1,
    maxStorageMb: 2048,
  });
  const [draftModules, setDraftModules] = useState<ModuleEntitlementMap>(
    PLAN_TIER_ENTITLEMENTS.ESSENTIAL.modules,
  );
  const [savingPlan, setSavingPlan] = useState(false);

  // Per-School Override state
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>("");
  const [schoolPlan, setSchoolPlan] = useState<SaaSPlanValue>("ESSENTIAL");
  const [schoolLimits, setSchoolLimits] = useState({
    maxStudentsLimit: 500,
    maxStaffLimit: 50,
    maxTeachersLimit: 35,
    maxBranchesLimit: 1,
    maxStorageMb: 2048,
  });
  const [schoolModules, setSchoolModules] = useState<Record<string, boolean>>({});
  const [overrideNotes, setOverrideNotes] = useState("");
  const [savingSchool, setSavingSchool] = useState(false);

  const orderedPlans = useMemo(
    () => [...plans].sort((a, b) => a.sortOrder - b.sortOrder),
    [plans],
  );

  useEffect(() => {
    if (orderedPlans.length > 0 && !orderedPlans.some((p) => p.id === selectedPlanId)) {
      setSelectedPlanId(orderedPlans[0]!.id);
    }
  }, [orderedPlans, selectedPlanId]);

  const activePlan = useMemo(
    () => orderedPlans.find((p) => p.id === selectedPlanId) || orderedPlans[0] || null,
    [orderedPlans, selectedPlanId],
  );

  useEffect(() => {
    if (!activePlan) return;
    setDraftLimits({
      maxStudents: activePlan.maxStudents,
      maxStaff: activePlan.maxStaff,
      maxTeachers: activePlan.maxTeachers,
      maxBranches: activePlan.maxBranches,
      maxStorageMb: activePlan.maxStorageMb,
    });
    setDraftModules(
      normalizeModuleEntitlementMap(
        activePlan.basePlanTier,
        activePlan.moduleEntitlements,
        activePlan.portalEntitlements,
      ),
    );
  }, [activePlan]);

  useEffect(() => {
    if (schools.length > 0 && !schools.some((s) => s.school.id === selectedSchoolId)) {
      setSelectedSchoolId(schools[0]!.school.id);
    }
  }, [schools, selectedSchoolId]);

  const activeSchoolEntry = useMemo(
    () => schools.find((s) => s.school.id === selectedSchoolId) || null,
    [schools, selectedSchoolId],
  );

  useEffect(() => {
    if (!activeSchoolEntry) return;
    const sc = activeSchoolEntry.school;
    const tier = normalizePlanTier(sc.plan);
    const tierDefaults = PLAN_TIER_ENTITLEMENTS[tier];
    setSchoolPlan(tier);
    setSchoolLimits({
      maxStudentsLimit: sc.maxStudentsLimit || tierDefaults.defaultLimits.maxStudents,
      maxStaffLimit: sc.maxStaffLimit || tierDefaults.defaultLimits.maxStaff,
      maxTeachersLimit: sc.maxTeachersLimit || tierDefaults.defaultLimits.maxTeachers,
      maxBranchesLimit: sc.maxBranchesLimit || tierDefaults.defaultLimits.maxBranches,
      maxStorageMb: sc.maxStorageMb || tierDefaults.defaultLimits.maxStorageMb,
    });
    const baseModules = { ...tierDefaults.modules };
    const combinedOverrides = {
      ...(sc.enabledModules as unknown as Record<string, boolean>),
      ...(sc.featureOverrides || {}),
    };
    const nextMap: Record<string, boolean> = {};
    for (const def of FEATURE_MODULE_DEFINITIONS) {
      nextMap[def.key] =
        typeof combinedOverrides[def.key] === "boolean"
          ? Boolean(combinedOverrides[def.key])
          : baseModules[def.key];
    }
    setSchoolModules(nextMap);
  }, [activeSchoolEntry]);

  const handleTogglePlanModule = (key: FeatureModuleKey) => {
    if (key === "portalAdmin") return;
    setDraftModules((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSavePlanEntitlements = async () => {
    if (!activePlan) return;
    setSavingPlan(true);
    try {
      const res = await fetch("/api/platform/feature-engine", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_plan_entitlements",
          planId: activePlan.id,
          ...draftLimits,
          moduleEntitlements: draftModules,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        onNotify("error", payload?.error?.message || "Failed to update plan entitlements");
        return;
      }
      await onPlansUpdated();
      onNotify("success", `Updated Feature Engine entitlements for ${activePlan.name}.`);
    } catch {
      onNotify("error", "Network error while saving plan entitlements.");
    } finally {
      setSavingPlan(false);
    }
  };

  const handleSaveSchoolOverrides = async () => {
    if (!activeSchoolEntry) return;
    setSavingSchool(true);
    try {
      const matchedPlanForTier =
        plans.find(
          (p) =>
            p.code.toLowerCase() === (activeSchoolEntry.school.planCode || "").toLowerCase() &&
            p.basePlanTier === schoolPlan,
        ) ?? plans.find((p) => p.basePlanTier === schoolPlan);

      const res = await fetch("/api/platform/feature-engine", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_school_entitlements",
          schoolId: activeSchoolEntry.school.id,
          plan: schoolPlan,
          planCode: matchedPlanForTier?.code ?? schoolPlan.toLowerCase(),
          ...schoolLimits,
          featureOverrides: schoolModules,
          notes: overrideNotes.trim() || null,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        onNotify("error", payload?.error?.message || "Failed to save school overrides");
        return;
      }
      await onPlansUpdated();
      onNotify(
        "success",
        `Updated entitlements & limits for ${activeSchoolEntry.school.name}.`,
      );
    } catch {
      onNotify("error", "Network error while saving tenant overrides.");
    } finally {
      setSavingSchool(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Feature Engine Overview Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={`${CARD_SURFACE} p-4`}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
              Plan Tiers
            </span>
            <Crown className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {orderedPlans.length}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            Essential, Professional, Enterprise, Custom
          </p>
        </div>

        <div className={`${CARD_SURFACE} p-4`}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
              Feature Modules
            </span>
            <Layers className="h-4 w-4 text-[#1FA2FF] dark:text-[#29D8F5]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {FEATURE_MODULE_DEFINITIONS.length}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            Centralized Entitlement Catalog
          </p>
        </div>

        <div className={`${CARD_SURFACE} p-4`}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
              Tenant Portals
            </span>
            <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            4 Portals
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            Student, Parent, Teacher & Admin
          </p>
        </div>

        <div className={`${CARD_SURFACE} p-4`}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
              Security Enforcement
            </span>
            <ShieldCheck className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            3-Layer
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            Tenant + Entitlement + RBAC
          </p>
        </div>
      </div>

      {/* Plan Entitlements & Limits Editor */}
      <div className={`${CARD_SURFACE} p-5`}>
        <div className="flex flex-col gap-3 border-b border-[#F7F9FC] pb-4 dark:border-[#1E293B] sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Sliders className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              Plan Engine · Modules, Entitlements & Quotas
            </h3>
            <p className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
              Configure which modules, tenant portals, and hard limits apply to each plan tier.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {orderedPlans.map((plan) => (
              <button
                key={plan.id}
                type="button"
                onClick={() => setSelectedPlanId(plan.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  activePlan?.id === plan.id
                    ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-sm"
                    : "border border-[#CBD5E1] bg-white text-[#1E293B] hover:bg-[#F7F9FC] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] dark:hover:bg-[#191E3D]"
                }`}
              >
                {plan.name}
              </button>
            ))}
          </div>
        </div>

        {activePlan && (
          <div className="mt-5 space-y-5">
            {/* Limits Grid */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Max Students
                </label>
                <input
                  type="number"
                  min={10}
                  value={draftLimits.maxStudents}
                  onChange={(e) =>
                    setDraftLimits((p) => ({ ...p, maxStudents: Number(e.target.value) || 0 }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Max Staff
                </label>
                <input
                  type="number"
                  min={1}
                  value={draftLimits.maxStaff}
                  onChange={(e) =>
                    setDraftLimits((p) => ({ ...p, maxStaff: Number(e.target.value) || 0 }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Max Teachers
                </label>
                <input
                  type="number"
                  min={1}
                  value={draftLimits.maxTeachers}
                  onChange={(e) =>
                    setDraftLimits((p) => ({ ...p, maxTeachers: Number(e.target.value) || 0 }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Max Branches
                </label>
                <input
                  type="number"
                  min={1}
                  value={draftLimits.maxBranches}
                  onChange={(e) =>
                    setDraftLimits((p) => ({ ...p, maxBranches: Number(e.target.value) || 0 }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Storage Quota (MB)
                </label>
                <input
                  type="number"
                  min={128}
                  value={draftLimits.maxStorageMb}
                  onChange={(e) =>
                    setDraftLimits((p) => ({ ...p, maxStorageMb: Number(e.target.value) || 128 }))
                  }
                  className={INPUT_CLS}
                />
              </div>
            </div>

            {/* Modules & Portals by Category */}
            <div className="space-y-4">
              {CATEGORY_ORDER.map((category) => {
                const mods = FEATURE_MODULE_DEFINITIONS.filter((m) => m.category === category);
                return (
                  <div
                    key={category}
                    className="rounded-2xl border border-[#F7F9FC] bg-[#F9FAFE] p-4 dark:border-[#1E293B] dark:bg-[#0B1222]"
                  >
                    <h4 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-[#475569] dark:text-[#A8B0D9]">
                      {CATEGORY_LABELS[category]}
                    </h4>
                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                      {mods.map((mod) => {
                        const enabled = Boolean(draftModules[mod.key]);
                        const lockedAdmin = mod.key === "portalAdmin";
                        return (
                          <button
                            key={mod.key}
                            type="button"
                            disabled={lockedAdmin}
                            onClick={() => handleTogglePlanModule(mod.key)}
                            className={`flex items-start justify-between gap-2.5 rounded-xl border p-3 text-left transition ${
                              enabled
                                ? "border-[#C4B5FD] bg-white dark:border-[#4F3B96] dark:bg-[#162036]"
                                : "border-[#E2E6F4] bg-white/60 opacity-75 dark:border-[#252A4A] dark:bg-[#131731]/60"
                            }`}
                          >
                            <div>
                              <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                                <span>{mod.name}</span>
                                {lockedAdmin && (
                                  <Lock className="h-3 w-3 text-[#7A38E5] dark:text-[#29D8F5]" />
                                )}
                              </div>
                              <p className="mt-0.5 text-[11px] leading-snug text-[#475569] dark:text-[#94A3B8]">
                                {mod.description}
                              </p>
                            </div>
                            <span
                              className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                                enabled
                                  ? "bg-[#7A38E5] text-white"
                                  : "border border-[#CBD5E1] bg-transparent text-transparent dark:border-[#3A4175]"
                              }`}
                            >
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={savingPlan}
                onClick={handleSavePlanEntitlements}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {savingPlan ? "Saving Entitlements..." : `Save ${activePlan.name} Entitlements`}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Per-School Tenant Custom Entitlement Override */}
      <div className={`${CARD_SURFACE} p-5`}>
        <div className="flex flex-col gap-3 border-b border-[#F7F9FC] pb-4 dark:border-[#1E293B] sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Building2 className="h-4 w-4 text-[#1FA2FF] dark:text-[#29D8F5]" />
              Per-Tenant Custom Entitlements & Limits
            </h3>
            <p className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
              Assign Custom contracts or override specific modules & quotas for any School Tenant.
            </p>
          </div>

          <div className="min-w-[240px]">
            <select
              value={selectedSchoolId}
              onChange={(e) => setSelectedSchoolId(e.target.value)}
              aria-label="Select school tenant for entitlement overrides"
              className={INPUT_CLS}
            >
              {schools.length === 0 ? (
                <option value="">No schools provisioned yet</option>
              ) : (
                schools.map((entry) => (
                  <option key={entry.school.id} value={entry.school.id}>
                    {entry.school.name} ({entry.school.plan})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {activeSchoolEntry ? (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Assigned Tier
                </label>
                <select
                  value={schoolPlan}
                  onChange={(e) => {
                    const nextTier = normalizePlanTier(e.target.value);
                    setSchoolPlan(nextTier);
                    const def = PLAN_TIER_ENTITLEMENTS[nextTier];
                    setSchoolLimits({
                      maxStudentsLimit: def.defaultLimits.maxStudents,
                      maxStaffLimit: def.defaultLimits.maxStaff,
                      maxTeachersLimit: def.defaultLimits.maxTeachers,
                      maxBranchesLimit: def.defaultLimits.maxBranches,
                      maxStorageMb: def.defaultLimits.maxStorageMb,
                    });
                    setSchoolModules({ ...def.modules });
                  }}
                  className={INPUT_CLS}
                >
                  <option value="ESSENTIAL">Essential</option>
                  <option value="PROFESSIONAL">Professional</option>
                  <option value="ENTERPRISE">Enterprise</option>
                  <option value="CUSTOM">Custom</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Max Students
                </label>
                <input
                  type="number"
                  min={10}
                  value={schoolLimits.maxStudentsLimit}
                  onChange={(e) =>
                    setSchoolLimits((p) => ({
                      ...p,
                      maxStudentsLimit: Number(e.target.value) || 0,
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Max Staff
                </label>
                <input
                  type="number"
                  min={1}
                  value={schoolLimits.maxStaffLimit}
                  onChange={(e) =>
                    setSchoolLimits((p) => ({
                      ...p,
                      maxStaffLimit: Number(e.target.value) || 0,
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Max Teachers
                </label>
                <input
                  type="number"
                  min={1}
                  value={schoolLimits.maxTeachersLimit}
                  onChange={(e) =>
                    setSchoolLimits((p) => ({
                      ...p,
                      maxTeachersLimit: Number(e.target.value) || 0,
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Max Branches
                </label>
                <input
                  type="number"
                  min={1}
                  value={schoolLimits.maxBranchesLimit}
                  onChange={(e) =>
                    setSchoolLimits((p) => ({
                      ...p,
                      maxBranchesLimit: Number(e.target.value) || 0,
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Storage (MB)
                </label>
                <input
                  type="number"
                  min={128}
                  value={schoolLimits.maxStorageMb}
                  onChange={(e) =>
                    setSchoolLimits((p) => ({
                      ...p,
                      maxStorageMb: Number(e.target.value) || 128,
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {FEATURE_MODULE_DEFINITIONS.map((mod) => {
                const enabled = Boolean(schoolModules[mod.key]);
                const lockedAdmin = mod.key === "portalAdmin";
                return (
                  <button
                    key={mod.key}
                    type="button"
                    disabled={lockedAdmin}
                    onClick={() =>
                      setSchoolModules((prev) => ({ ...prev, [mod.key]: !prev[mod.key] }))
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition ${
                      enabled
                        ? "border-[#7A38E5]/50 bg-[#F2ECFF] text-[#4666E5] dark:border-[#5D43C7] dark:bg-[#241C4E] dark:text-[#C4B5FD]"
                        : "border-[#E2E8F0] bg-white text-[#5F6488] dark:border-[#2C325B] dark:bg-[#0B1222] dark:text-[#8E95BD]"
                    }`}
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>{mod.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <input
                type="text"
                value={overrideNotes}
                onChange={(e) => setOverrideNotes(e.target.value)}
                placeholder="Optional audit note (e.g. Custom enterprise contract addendum)"
                className={`${INPUT_CLS} sm:max-w-md`}
              />
              <button
                type="button"
                disabled={savingSchool}
                onClick={handleSaveSchoolOverrides}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#1FA2FF] to-[#2563EB] px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {savingSchool ? "Applying Overrides..." : "Apply Tenant Entitlements"}
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
            Provision or register a school tenant to configure per-school overrides.
          </p>
        )}
      </div>
    </div>
  );
}
