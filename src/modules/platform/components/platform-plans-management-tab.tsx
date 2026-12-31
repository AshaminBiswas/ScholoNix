"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Gift,
  Globe,
  Home,
  Hourglass,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  Megaphone,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Sprout,
  Star,
  Tag,
  ThumbsUp,
  TrendingUp,
  Users,
  X,
  XCircle,
} from "lucide-react";
import {
  DEFAULT_WEBSITE_CONFIG,
  WEBSITE_THEMES,
  type WebsitePublicConfig,
} from "@/config/website-themes";
import {
  DEFAULT_LANDING_PRICING_CONFIG,
  type LandingPricingConfig,
  type PlatformCampaignRecord,
  type PlatformCouponRecord,
  type PlatformCouponRedemptionRecord,
  type PlatformInvoiceRecord,
  type PlatformOverviewData,
  type PlatformPlanRecord,
  type PlatformPlanSettingsRecord,
  type PlatformSchoolEntry,
  type PlatformTab,
  type SaaSBillingCycleValue,
  type SaaSPlanValue,
  type SaaSSubscriptionStatusValue,
} from "@/modules/platform/types";
import {
  PlatformCouponsOffersSection,
  type CouponInnerView,
} from "./platform-coupons-offers-section";
import { PlatformFeatureEngineSection } from "./platform-feature-engine-section";
import { exportRowsToCsv, formatDateShort, formatInrFromPaise } from "./platform-shared";

export type PlansSubView =
  | "plans"
  | "features"
  | "subscriptions"
  | "invoices"
  | "payments"
  | "coupons"
  | "analytics"
  | "settings";

const CARD_SURFACE =
  "rounded-[18px] border border-[#F7F9FC] bg-white/95 backdrop-blur-md shadow-[0_8px_24px_rgba(79,39,232,0.05)] dark:border-[#1E293B] dark:bg-[#0F172A]/95 dark:shadow-[0_10px_28px_rgba(2,6,23,0.45)]";

const INPUT_CLS =
  "w-full rounded-[11px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]";

const SELECT_CLS =
  "rounded-[11px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#1E293B] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]";

const AVATAR_TONES = [
  "from-violet-500 to-indigo-600",
  "from-sky-500 to-blue-600",
  "from-emerald-500 to-teal-600",
  "from-amber-500 to-orange-600",
  "from-fuchsia-500 to-purple-600",
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SC";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

function getTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length]!;
}

const PLAN_SUB_TABS: Array<{
  id: PlansSubView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "plans", label: "Subscription Plans", icon: Layers },
  { id: "features", label: "Feature Engine", icon: Sliders },
  { id: "subscriptions", label: "Active Subscriptions", icon: Users },
  { id: "invoices", label: "Billing & Invoices", icon: FileText },
  { id: "payments", label: "Payment History", icon: CreditCard },
  { id: "coupons", label: "Coupons & Offers", icon: Tag },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
];

export function PlatformPlansManagementTab({
  schools,
  overview,
  activeSubView = "plans",
  onChangeSubView,
  onSelectSchool,
  onRefreshSchools,
  onNavigateTab,
  onToast,
}: {
  schools: PlatformSchoolEntry[];
  overview: PlatformOverviewData | null;
  activeSubView?: PlansSubView;
  onChangeSubView?: (view: PlansSubView) => void;
  onSelectSchool?: (schoolId: string) => void;
  onRefreshSchools?: () => Promise<void>;
  onNavigateTab: (next: PlatformTab) => void;
  onToast: (type: "success" | "error", text: string) => void;
}) {
  const [subView, setSubView] = useState<PlansSubView>(activeSubView);
  const [plans, setPlans] = useState<PlatformPlanRecord[]>([]);
  const [coupons, setCoupons] = useState<PlatformCouponRecord[]>([]);
  const [campaigns, setCampaigns] = useState<PlatformCampaignRecord[]>([]);
  const [redemptions, setRedemptions] = useState<PlatformCouponRedemptionRecord[]>([]);
  const [couponInnerTab, setCouponInnerTab] = useState<CouponInnerView>("coupons");
  const [settings, setSettings] = useState<PlatformPlanSettingsRecord>({
    id: "default",
    defaultTrialDays: 14,
    yearlyDiscountPercent: 20,
    currencyCode: "INR",
    currencySymbol: "₹",
    gstTaxPercent: 18,
    showPricingOnWebsite: true,
    allowTrialWithoutCard: true,
    landingPricingConfig: { ...DEFAULT_LANDING_PRICING_CONFIG },
    websiteConfig: { ...DEFAULT_WEBSITE_CONFIG },
    updatedAt: "",
  });
  const [invoices, setInvoices] = useState<PlatformInvoiceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Plans view controls
  const [showInactivePlans, setShowInactivePlans] = useState(false);
  const [plansLayout, setPlansLayout] = useState<"grid" | "list">("grid");
  const [planMenuId, setPlanMenuId] = useState<string | null>(null);

  // Plan Create / Edit Modal
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [pCode, setPCode] = useState("");
  const [pName, setPName] = useState("");
  const [pTagline, setPTagline] = useState("");
  const [pBaseTier, setPBaseTier] = useState<SaaSPlanValue>("PROFESSIONAL");
  const [pMonthlyRupees, setPMonthlyRupees] = useState("2499");
  const [pYearlyRupees, setPYearlyRupees] = useState("24990");
  const [pCustomPricing, setPCustomPricing] = useState(false);
  const [pCustomLabel, setPCustomLabel] = useState("Contact Us");
  const [pMaxStudents, setPMaxStudents] = useState("1000");
  const [pMaxStaff, setPMaxStaff] = useState("100");
  const [pBadgeText, setPBadgeText] = useState("");
  const [pIsPopular, setPIsPopular] = useState(false);
  const [pIsActive, setPIsActive] = useState(true);
  const [pShowWebsite, setPShowWebsite] = useState(true);
  const [pSortOrder, setPSortOrder] = useState("4");
  const [pFeaturesText, setPFeaturesText] = useState("");
  const [savingPlan, setSavingPlan] = useState(false);

  // Active Subscriptions controls
  const [subSearch, setSubSearch] = useState("");
  const [subPlanFilter, setSubPlanFilter] = useState("ALL");
  const [subStatusFilter, setSubStatusFilter] = useState("ALL");
  const [subCycleFilter, setSubCycleFilter] = useState("ALL");
  const [subPage, setSubPage] = useState(1);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignSchoolId, setAssignSchoolId] = useState(schools[0]?.school.id || "");
  const [assignPlanCode, setAssignPlanCode] = useState("professional");
  const [assignCycle, setAssignCycle] = useState<SaaSBillingCycleValue>("MONTHLY");
  const [assignSubStatus, setAssignSubStatus] = useState<SaaSSubscriptionStatusValue>("ACTIVE");
  const [savingAssign, setSavingAssign] = useState(false);

  // Billing & Invoices controls
  const [invSearch, setInvSearch] = useState("");
  const [invPlanFilter, setInvPlanFilter] = useState("ALL");
  const [invStatusFilter, setInvStatusFilter] = useState("ALL");
  const [invCycleFilter, setInvCycleFilter] = useState("ALL");
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [invSchoolId, setInvSchoolId] = useState(schools[0]?.school.id || "");
  const [invPlanTier, setInvPlanTier] = useState<SaaSPlanValue>("PROFESSIONAL");
  const [invCycle, setInvCycle] = useState<SaaSBillingCycleValue>("MONTHLY");
  const [invAmountRupees, setInvAmountRupees] = useState("3999");
  const [invStatus, setInvStatus] = useState<"PAID" | "PENDING">("PAID");
  const [invPayMode, setInvPayMode] = useState("UPI");
  const [invRef, setInvRef] = useState("");
  const [savingInv, setSavingInv] = useState(false);

  // Payment History controls
  const [paySearch, setPaySearch] = useState("");
  const [payStatusFilter, setPayStatusFilter] = useState("ALL");
  const [payMethodFilter, setPayMethodFilter] = useState("ALL");

  // Plan Settings saving state
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setSubView(activeSubView);
  }, [activeSubView]);

  const selectSubView = (next: PlansSubView) => {
    setSubView(next);
    onChangeSubView?.(next);
  };

  useEffect(() => {
    if (!assignSchoolId && schools[0]) {
      setAssignSchoolId(schools[0].school.id);
    }
    if (!invSchoolId && schools[0]) {
      setInvSchoolId(schools[0].school.id);
    }
  }, [schools, assignSchoolId, invSchoolId]);

  useEffect(() => {
    if (!planMenuId) return;
    const close = () => setPlanMenuId(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [planMenuId]);

  const loadAllBillingData = useCallback(async () => {
    setLoading(true);
    try {
      const [plansRes, couponsRes, campaignsRes, redemptionsRes, billingRes] = await Promise.all([
        fetch("/api/platform/plans?includeInactive=true", { cache: "no-store" }),
        fetch("/api/platform/coupons", { cache: "no-store" }),
        fetch("/api/platform/campaigns", { cache: "no-store" }),
        fetch("/api/platform/coupon-redemptions", { cache: "no-store" }),
        fetch("/api/platform/billing", { cache: "no-store" }),
      ]);
      if (plansRes.ok) {
        const json = await plansRes.json();
        if (json?.success) {
          if (Array.isArray(json.plans)) setPlans(json.plans);
          if (json.settings) setSettings(json.settings);
        }
      }
      if (couponsRes.ok) {
        const json = await couponsRes.json();
        if (json?.success && Array.isArray(json.coupons)) {
          setCoupons(json.coupons);
        }
      }
      if (campaignsRes.ok) {
        const json = await campaignsRes.json();
        if (json?.success && Array.isArray(json.campaigns)) {
          setCampaigns(json.campaigns);
        }
      }
      if (redemptionsRes.ok) {
        const json = await redemptionsRes.json();
        if (json?.success && Array.isArray(json.redemptions)) {
          setRedemptions(json.redemptions);
        }
      }
      if (billingRes.ok) {
        const json = await billingRes.json();
        if (json?.success && Array.isArray(json.invoices)) {
          setInvoices(json.invoices);
        }
      }
    } catch {
      // keep resilient UI
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAllBillingData();
  }, [loadAllBillingData]);

  const planByCodeOrTier = useMemo(() => {
    const map = new Map<string, PlatformPlanRecord>();
    for (const p of plans) {
      map.set(p.code.toLowerCase(), p);
      if (!map.has(p.basePlanTier)) {
        map.set(p.basePlanTier, p);
      }
    }
    return map;
  }, [plans]);

  const visiblePlans = useMemo(
    () => (showInactivePlans ? plans : plans.filter((p) => p.isActive)),
    [plans, showInactivePlans],
  );

  // Derived subscription metrics
  const metrics = useMemo(() => {
    const activeSubs = schools.filter(
      (e) =>
        e.school.subscriptionStatus === "ACTIVE" ||
        e.school.status === "ACTIVE",
    ).length;

    let computedMrrPaise = overview?.kpis.mrrPaise ?? 0;
    if (!computedMrrPaise) {
      for (const e of schools) {
        if (e.school.subscriptionStatus === "CANCELED") continue;
        const matched =
          planByCodeOrTier.get(e.school.plan) ||
          planByCodeOrTier.get(e.school.plan.toLowerCase());
        if (matched && !matched.isCustomPricing) {
          computedMrrPaise +=
            e.school.billingCycle === "YEARLY"
              ? Math.round(matched.yearlyPaise / 12)
              : matched.monthlyPaise;
        }
      }
    }

    const totalInvoices = invoices.length;
    const totalBilledPaise = invoices.reduce((sum, i) => sum + i.amountPaise, 0);
    const totalPaidPaise = invoices
      .filter((i) => i.status === "PAID")
      .reduce((sum, i) => sum + i.amountPaise, 0);
    const pendingPaise = invoices
      .filter((i) => i.status === "PENDING" || i.status === "OVERDUE")
      .reduce((sum, i) => sum + i.amountPaise, 0);

    const paidCount = invoices.filter((i) => i.status === "PAID").length;
    const pendingCount = invoices.filter((i) => i.status === "PENDING").length;
    const overdueOrVoidCount = invoices.filter(
      (i) => i.status === "OVERDUE" || i.status === "VOID",
    ).length;

    const expiringSoon =
      overview?.kpis.trialsExpiringNext7Days ??
      schools.filter((s) => {
        if (!s.school.trialEndsAt) return false;
        const diff = Date.parse(s.school.trialEndsAt) - Date.now();
        return diff >= 0 && diff <= 30 * 86_400_000;
      }).length;

    return {
      activeSubs,
      mrrPaise: computedMrrPaise,
      arrPaise: computedMrrPaise * 12,
      expiringSoon,
      activePlanCount: plans.filter((p) => p.isActive).length,
      totalInvoices,
      totalBilledPaise,
      totalPaidPaise,
      pendingPaise,
      paidCount,
      pendingCount,
      overdueOrVoidCount,
    };
  }, [schools, overview, plans, invoices, planByCodeOrTier]);

  const filteredSubscriptions = useMemo(() => {
    const q = subSearch.trim().toLowerCase();
    return schools.filter((entry) => {
      if (subPlanFilter !== "ALL" && entry.school.plan !== subPlanFilter) return false;
      if (
        subStatusFilter !== "ALL" &&
        entry.school.subscriptionStatus !== subStatusFilter
      ) {
        return false;
      }
      if (subCycleFilter !== "ALL" && entry.school.billingCycle !== subCycleFilter) {
        return false;
      }
      if (q) {
        const hay = `${entry.school.name} ${entry.school.uniqueId || ""} ${entry.school.slug} ${entry.school.plan}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [schools, subSearch, subPlanFilter, subStatusFilter, subCycleFilter]);

  const filteredInvoices = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (invPlanFilter !== "ALL" && inv.plan !== invPlanFilter) return false;
      if (invStatusFilter !== "ALL" && inv.status !== invStatusFilter) return false;
      if (invCycleFilter !== "ALL" && inv.billingCycle !== invCycleFilter) return false;
      if (q) {
        const hay = `${inv.invoiceNumber} ${inv.schoolName} ${inv.paymentReference || ""} ${inv.plan}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [invoices, invSearch, invPlanFilter, invStatusFilter, invCycleFilter]);

  const filteredTransactions = useMemo(() => {
    const q = paySearch.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (payStatusFilter !== "ALL" && inv.status !== payStatusFilter) return false;
      if (
        payMethodFilter !== "ALL" &&
        (inv.paymentMode || "Other").toLowerCase() !== payMethodFilter.toLowerCase()
      ) {
        return false;
      }
      if (q) {
        const hay = `${inv.invoiceNumber} ${inv.schoolName} ${inv.paymentReference || ""} ${inv.paymentMode || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [invoices, paySearch, payStatusFilter, payMethodFilter]);

  // Open Plan Create/Edit Modal
  const openCreatePlanModal = () => {
    setEditingPlanId(null);
    setPCode("");
    setPName("");
    setPTagline("");
    setPBaseTier("PROFESSIONAL");
    setPMonthlyRupees("2999");
    setPYearlyRupees("28790");
    setPCustomPricing(false);
    setPCustomLabel("Contact Us");
    setPMaxStudents("1000");
    setPMaxStaff("100");
    setPBadgeText("");
    setPIsPopular(false);
    setPIsActive(true);
    setPShowWebsite(true);
    setPSortOrder(String(plans.length + 1));
    setPFeaturesText(
      "Up to 1,000 Students\nAll Core Modules\nFees & Online Payments\nPriority Support",
    );
    setPlanModalOpen(true);
  };

  const openEditPlanModal = (plan: PlatformPlanRecord) => {
    setEditingPlanId(plan.id);
    setPCode(plan.code);
    setPName(plan.name);
    setPTagline(plan.tagline);
    setPBaseTier(plan.basePlanTier);
    setPMonthlyRupees(String(Math.round(plan.monthlyPaise / 100)));
    setPYearlyRupees(String(Math.round(plan.yearlyPaise / 100)));
    setPCustomPricing(plan.isCustomPricing);
    setPCustomLabel(plan.customPriceLabel || "Contact Us");
    setPMaxStudents(String(plan.maxStudents));
    setPMaxStaff(String(plan.maxStaff));
    setPBadgeText(plan.badgeText || "");
    setPIsPopular(plan.isMostPopular);
    setPIsActive(plan.isActive);
    setPShowWebsite(plan.showOnWebsite);
    setPSortOrder(String(plan.sortOrder));
    setPFeaturesText(plan.features.join("\n"));
    setPlanModalOpen(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const features = pFeaturesText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (features.length === 0) {
      onToast("error", "Add at least one feature line for this plan.");
      return;
    }

    setSavingPlan(true);
    try {
      const isEdit = Boolean(editingPlanId);
      const res = await fetch("/api/platform/plans", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { id: editingPlanId } : { code: pCode.trim().toLowerCase() }),
          name: pName.trim(),
          tagline: pTagline.trim(),
          basePlanTier: pBaseTier,
          monthlyRupees: pCustomPricing ? 0 : Number(pMonthlyRupees || 0),
          yearlyRupees: pCustomPricing ? 0 : Number(pYearlyRupees || 0),
          isCustomPricing: pCustomPricing,
          customPriceLabel: pCustomPricing ? pCustomLabel.trim() || "Contact Us" : null,
          maxStudents: Number(pMaxStudents || 500),
          maxStaff: Number(pMaxStaff || 50),
          badgeText: pBadgeText.trim() || null,
          isMostPopular: pIsPopular,
          isActive: pIsActive,
          showOnWebsite: pShowWebsite,
          sortOrder: Number(pSortOrder || 10),
          features,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to save subscription plan.");
      }
      setPlanModalOpen(false);
      onToast(
        "success",
        isEdit
          ? `Updated "${json.plan.name}" plan and synced website pricing.`
          : `Created "${json.plan.name}" plan and synced website pricing.`,
      );
      await loadAllBillingData();
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Failed to save plan.");
    } finally {
      setSavingPlan(false);
    }
  };

  const handleQuickPatchPlan = async (
    plan: PlatformPlanRecord,
    patch: Record<string, unknown>,
    message: string,
  ) => {
    try {
      const res = await fetch("/api/platform/plans", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: plan.id, ...patch }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Unable to update plan.");
      }
      onToast("success", message);
      await loadAllBillingData();
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Failed to update plan.");
    }
  };

  const handleAssignSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignSchoolId) return;
    const selectedPlanObj = planByCodeOrTier.get(assignPlanCode.toLowerCase());
    setSavingAssign(true);
    try {
      const res = await fetch(`/api/platform/schools/${encodeURIComponent(assignSchoolId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: selectedPlanObj?.basePlanTier || "PROFESSIONAL",
          billingCycle: assignCycle,
          subscriptionStatus: assignSubStatus,
          ...(selectedPlanObj
            ? {
                maxStudentsLimit: selectedPlanObj.maxStudents,
                maxStaffLimit: selectedPlanObj.maxStaff,
              }
            : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Unable to assign subscription.");
      }
      setAssignModalOpen(false);
      onToast("success", "School subscription plan and limits updated.");
      await onRefreshSchools?.();
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Failed to assign subscription.");
    } finally {
      setSavingAssign(false);
    }
  };

  const handleGenerateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invSchoolId) return;
    setSavingInv(true);
    try {
      const now = new Date();
      const end = new Date(
        now.getTime() + (invCycle === "YEARLY" ? 365 : 30) * 86_400_000,
      );
      const res = await fetch("/api/platform/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolId: invSchoolId,
          idempotencyKey: `saas-inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          plan: invPlanTier,
          billingCycle: invCycle,
          amountRupees: Number(invAmountRupees),
          periodStart: now.toISOString(),
          periodEnd: end.toISOString(),
          status: invStatus,
          paymentMode: invPayMode,
          paymentReference: invRef.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Unable to generate invoice.");
      }
      setInvModalOpen(false);
      setInvRef("");
      onToast("success", `Generated invoice ${json.invoice.invoiceNumber}.`);
      await loadAllBillingData();
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Invoice generation failed.");
    } finally {
      setSavingInv(false);
    }
  };

  const handleInvoiceStatus = async (invoiceId: string, nextStatus: "PAID" | "VOID") => {
    try {
      const res = await fetch("/api/platform/billing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceId, status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to update invoice status.");
      }
      onToast("success", `Invoice marked ${nextStatus}.`);
      await loadAllBillingData();
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Failed to update invoice.");
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/platform/plan-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          defaultTrialDays: settings.defaultTrialDays,
          yearlyDiscountPercent: settings.yearlyDiscountPercent,
          currencyCode: settings.currencyCode,
          currencySymbol: settings.currencySymbol,
          gstTaxPercent: settings.gstTaxPercent,
          showPricingOnWebsite: settings.showPricingOnWebsite,
          allowTrialWithoutCard: settings.allowTrialWithoutCard,
          landingPricingConfig:
            settings.landingPricingConfig ?? DEFAULT_LANDING_PRICING_CONFIG,
          websiteConfig: settings.websiteConfig ?? DEFAULT_WEBSITE_CONFIG,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to update plan settings.");
      }
      setSettings(json.settings);
      if (typeof BroadcastChannel !== "undefined" && json.settings?.websiteConfig) {
        try {
          const ch = new BroadcastChannel("snx-website-config");
          ch.postMessage({ type: "UPDATED", config: json.settings.websiteConfig });
          ch.close();
        } catch {
          // Ignore BroadcastChannel unavailability
        }
      }
      onToast("success", "Global plan settings saved and synced live to website.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Failed to update settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  const pageMeta = useMemo(() => {
    switch (subView) {
      case "subscriptions":
        return {
          crumb: "Active Subscriptions",
          title: "Active Subscriptions",
          subtitle: "Manage all school subscriptions, usage, renewals, and plan assignments.",
        };
      case "invoices":
        return {
          crumb: "Billing & Invoices",
          title: "Billing & Invoices",
          subtitle: "Generate idempotent invoices, track collections, and export billing records.",
        };
      case "payments":
        return {
          crumb: "Payment History",
          title: "Payment History",
          subtitle: "Track subscription transactions, payment methods, and download receipts.",
        };
      case "coupons":
        if (couponInnerTab === "campaigns") {
          return {
            crumb: "Coupons & Offers > Offers & Campaigns",
            title: "Offers & Campaigns",
            subtitle: "Create, manage, and track promotional campaigns synced to your website plans.",
          };
        }
        if (couponInnerTab === "history") {
          return {
            crumb: "Coupons & Offers > Redeem History",
            title: "Redeem History",
            subtitle: "Track all coupon and offer redemptions, usage details, and plan discounts.",
          };
        }
        return {
          crumb: "Coupons & Offers",
          title: "Coupons & Offers",
          subtitle: "Create and manage discount coupons, promotional offers, and special deals for your subscription plans.",
        };
      case "analytics":
        return {
          crumb: "Analytics",
          title: "Revenue & Plan Analytics",
          subtitle: "Monitor MRR, ARR, tier distribution, and payment collection performance.",
        };
      case "settings":
        return {
          crumb: "Plan Settings",
          title: "Global Plan Settings",
          subtitle: "Configure trial days, annual savings, currency, GST tax, and website visibility.",
        };
      default:
        return {
          crumb: "Subscription Plans",
          title: "Subscription Plan Management",
          subtitle: "Create, manage, and sync subscription plans live with your public website.",
        };
    }
  }, [subView, couponInnerTab]);

  const subsPageSize = 5;
  const subTotalPages = Math.max(1, Math.ceil(filteredSubscriptions.length / subsPageSize));
  const safeSubPage = Math.min(subPage, subTotalPages);
  const pagedSubscriptions = filteredSubscriptions.slice(
    (safeSubPage - 1) * subsPageSize,
    safeSubPage * subsPageSize,
  );

  return (
    <div className="space-y-4">
      {/* Breadcrumb + Heading */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <nav
            aria-label="Breadcrumb"
            className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]"
          >
            <button
              type="button"
              onClick={() => onNavigateTab("overview")}
              className="inline-flex items-center gap-1 hover:text-[#7A38E5] cursor-pointer dark:hover:text-[#D8C8FE]"
            >
              <Home className="h-3.5 w-3.5" />
              <span>Home</span>
            </button>
            <span aria-hidden="true">&gt;</span>
            <button
              type="button"
              onClick={() => selectSubView("plans")}
              className="hover:text-[#7A38E5] cursor-pointer dark:hover:text-[#D8C8FE]"
            >
              Plans &amp; Billing
            </button>
            <span aria-hidden="true">&gt;</span>
            <span className="font-bold text-[#7A38E5] dark:text-[#D8C8FE]">{pageMeta.crumb}</span>
          </nav>
          <h2 className="text-2xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            {pageMeta.title}
          </h2>
          <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
            {pageMeta.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/pricing"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#1E293B] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0]"
          >
            <Globe className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#D8C8FE]" />
            <span>Preview Website Pricing</span>
            <ExternalLink className="h-3 w-3 opacity-70" />
          </a>

          <button
            type="button"
            onClick={() => selectSubView("settings")}
            className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#1E293B] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0]"
          >
            <Settings className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#D8C8FE]" />
            <span>Plan Settings</span>
          </button>

          {subView === "subscriptions" ? (
            <button
              type="button"
              onClick={() => setAssignModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white shadow-[0_6px_18px_rgba(122,56,229,0.28)] hover:opacity-95 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Subscription</span>
            </button>
          ) : subView === "invoices" ? (
            <button
              type="button"
              onClick={() => setInvModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white shadow-[0_6px_18px_rgba(122,56,229,0.28)] hover:opacity-95 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Generate Invoice</span>
            </button>
          ) : subView === "coupons" ? null : (
            <button
              type="button"
              onClick={openCreatePlanModal}
              className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white shadow-[0_6px_18px_rgba(122,56,229,0.28)] hover:opacity-95 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Create New Plan</span>
            </button>
          )}
        </div>
      </div>

      {/* Contextual KPI Strip matching screenshots */}
      {subView === "invoices" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <div className={`${CARD_SURFACE} flex items-center gap-3.5 p-4`}>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Total Invoices</p>
              <p className="text-2xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{metrics.totalInvoices}</p>
            </div>
          </div>
          <div className={`${CARD_SURFACE} flex items-center gap-3.5 p-4`}>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
              <TrendingUp className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Total Billed Amount</p>
              <p className="text-2xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(metrics.totalBilledPaise)}
              </p>
            </div>
          </div>
          <div className={`${CARD_SURFACE} flex items-center gap-3.5 p-4`}>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Total Paid</p>
              <p className="text-2xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(metrics.totalPaidPaise)}
              </p>
            </div>
          </div>
          <div className={`${CARD_SURFACE} flex items-center gap-3.5 p-4`}>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
              <Hourglass className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Pending Amount</p>
              <p className="text-2xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(metrics.pendingPaise)}
              </p>
            </div>
          </div>
        </div>
      ) : subView === "payments" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className={`${CARD_SURFACE} flex items-center gap-3 p-4`}>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
              <Layers className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Total Transactions</p>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{metrics.totalInvoices}</p>
            </div>
          </div>
          <div className={`${CARD_SURFACE} flex items-center gap-3 p-4`}>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
              <CreditCard className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Total Amount Paid</p>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(metrics.totalPaidPaise)}
              </p>
            </div>
          </div>
          <div className={`${CARD_SURFACE} flex items-center gap-3 p-4`}>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
              <ThumbsUp className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Successful Payments</p>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{metrics.paidCount}</p>
            </div>
          </div>
          <div className={`${CARD_SURFACE} flex items-center gap-3 p-4`}>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
              <Hourglass className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Pending Payments</p>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{metrics.pendingCount}</p>
            </div>
          </div>
          <div className={`${CARD_SURFACE} flex items-center gap-3 p-4`}>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
              <XCircle className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Overdue / Void</p>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{metrics.overdueOrVoidCount}</p>
            </div>
          </div>
        </div>
      ) : subView === "coupons" ? (
        (() => {
          const now = Date.now();
          if (couponInnerTab === "campaigns") {
            const activeCount = campaigns.filter(
              (c) => c.isActive && (!c.startsAt || new Date(`${c.startsAt}T00:00:00Z`).getTime() <= now) && (!c.endsAt || new Date(`${c.endsAt}T23:59:59Z`).getTime() >= now),
            ).length;
            const scheduledCount = campaigns.filter(
              (c) => c.isActive && c.startsAt && new Date(`${c.startsAt}T00:00:00Z`).getTime() > now,
            ).length;
            const completedCount = campaigns.filter(
              (c) => c.endsAt && new Date(`${c.endsAt}T23:59:59Z`).getTime() < now,
            ).length;
            const totalParticipation = campaigns.reduce((s, c) => s + c.participationCount, 0);
            const totalRev = campaigns.reduce((s, c) => s + c.revenueImpactPaise, 0);
            return (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
                <div className={`${CARD_SURFACE} flex items-center gap-3 p-3.5`}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    <Megaphone className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[10px] font-bold text-[#475569] dark:text-[#94A3B8]">Total Campaigns</p>
                    <p className="text-lg font-black text-[#0F172A] dark:text-[#F8FAFC]">{campaigns.length}</p>
                  </div>
                </div>
                <div className={`${CARD_SURFACE} flex items-center gap-3 p-3.5`}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[10px] font-bold text-[#475569] dark:text-[#94A3B8]">Active Campaigns</p>
                    <p className="text-lg font-black text-[#0F172A] dark:text-[#F8FAFC]">{activeCount}</p>
                  </div>
                </div>
                <div className={`${CARD_SURFACE} flex items-center gap-3 p-3.5`}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
                    <Calendar className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[10px] font-bold text-[#475569] dark:text-[#94A3B8]">Scheduled</p>
                    <p className="text-lg font-black text-[#0F172A] dark:text-[#F8FAFC]">{scheduledCount}</p>
                  </div>
                </div>
                <div className={`${CARD_SURFACE} flex items-center gap-3 p-3.5`}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                    <ThumbsUp className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[10px] font-bold text-[#475569] dark:text-[#94A3B8]">Completed</p>
                    <p className="text-lg font-black text-[#0F172A] dark:text-[#F8FAFC]">{completedCount}</p>
                  </div>
                </div>
                <div className={`${CARD_SURFACE} flex items-center gap-3 p-3.5`}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    <Users className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[10px] font-bold text-[#475569] dark:text-[#94A3B8]">Total Participation</p>
                    <p className="text-lg font-black text-[#0F172A] dark:text-[#F8FAFC]">{totalParticipation}</p>
                  </div>
                </div>
                <div className={`${CARD_SURFACE} flex items-center gap-3 p-3.5`}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[10px] font-bold text-[#475569] dark:text-[#94A3B8]">Revenue Impact</p>
                    <p className="text-lg font-black text-[#0F172A] dark:text-[#F8FAFC]">{formatInrFromPaise(totalRev)}</p>
                  </div>
                </div>
              </div>
            );
          }

          if (couponInnerTab === "history") {
            const validR = redemptions.filter((r) => r.status !== "REVERSED");
            const uniqueSchools = new Set(validR.map((r) => r.schoolId || r.schoolName)).size;
            const totalDiscount = validR.reduce((s, r) => s + r.discountPaise, 0);
            const totalRev = validR.reduce((s, r) => s + r.finalAmountPaise, 0);
            const ratePct = schools.length > 0 ? Math.min(100, Math.round((uniqueSchools / schools.length) * 1000) / 10) : 0;
            return (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className={`${CARD_SURFACE} flex items-center gap-3 p-4`}>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    <Tag className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Total Redemptions</p>
                    <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{validR.length}</p>
                  </div>
                </div>
                <div className={`${CARD_SURFACE} flex items-center gap-3 p-4`}>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    <Layers className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Unique Customers</p>
                    <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{uniqueSchools}</p>
                  </div>
                </div>
                <div className={`${CARD_SURFACE} flex items-center gap-3 p-4`}>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    <TrendingUp className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Total Discount Given</p>
                    <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{formatInrFromPaise(totalDiscount)}</p>
                  </div>
                </div>
                <div className={`${CARD_SURFACE} flex items-center gap-3 p-4`}>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <CreditCard className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Revenue Generated</p>
                    <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{formatInrFromPaise(totalRev)}</p>
                  </div>
                </div>
                <div className={`${CARD_SURFACE} flex items-center gap-3 p-4`}>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                    <BarChart3 className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Redemption Rate</p>
                    <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{ratePct}%</p>
                  </div>
                </div>
              </div>
            );
          }

          const activeCoupons = coupons.filter(
            (c) => c.isActive && (!c.startsAt || new Date(`${c.startsAt}T00:00:00Z`).getTime() <= now) && (!c.expiresAt || new Date(`${c.expiresAt}T23:59:59Z`).getTime() >= now),
          ).length;
          const scheduledOffers = campaigns.filter(
            (c) => c.isActive && c.startsAt && new Date(`${c.startsAt}T00:00:00Z`).getTime() > now,
          ).length;
          const totalRedemptionsCount = coupons.reduce((s, c) => s + c.redemptionsCount, 0) || redemptions.filter((r) => r.status !== "REVERSED").length;
          const totalDiscountPaise =
            coupons.reduce((s, c) => s + c.totalDiscountPaise, 0) ||
            redemptions.reduce((s, r) => s + (r.status !== "REVERSED" ? r.discountPaise : 0), 0);

          return (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className={`${CARD_SURFACE} flex items-center gap-3 p-4`}>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <Tag className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Total Coupons</p>
                  <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{coupons.length}</p>
                </div>
              </div>
              <div className={`${CARD_SURFACE} flex items-center gap-3 p-4`}>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <Gift className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Active Coupons</p>
                  <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{activeCoupons}</p>
                </div>
              </div>
              <div className={`${CARD_SURFACE} flex items-center gap-3 p-4`}>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
                  <Hourglass className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Scheduled Offers</p>
                  <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{scheduledOffers}</p>
                </div>
              </div>
              <div className={`${CARD_SURFACE} flex items-center gap-3 p-4`}>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <Layers className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Total Redemptions</p>
                  <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{totalRedemptionsCount}</p>
                </div>
              </div>
              <div className={`${CARD_SURFACE} flex items-center gap-3 p-4`}>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <TrendingUp className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Total Discount Given</p>
                  <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{formatInrFromPaise(totalDiscountPaise)}</p>
                </div>
              </div>
            </div>
          );
        })()
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <div className={`${CARD_SURFACE} flex items-center gap-3.5 p-4`}>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Active Subscriptions</p>
              <p className="text-2xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{metrics.activeSubs}</p>
            </div>
          </div>
          <div className={`${CARD_SURFACE} flex items-center gap-3.5 p-4`}>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
              <Layers className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Total Revenue (MRR)</p>
              <p className="text-2xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(metrics.mrrPaise)}
              </p>
            </div>
          </div>
          <div className={`${CARD_SURFACE} flex items-center gap-3.5 p-4`}>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Expiring Soon</p>
              <p className="text-2xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{metrics.expiringSoon}</p>
            </div>
          </div>
          <div className={`${CARD_SURFACE} flex items-center gap-3.5 p-4`}>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
              <TrendingUp className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Total Plans</p>
              <p className="text-2xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {metrics.activePlanCount}{" "}
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">Active</span>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 6 Sub-Navigation Pills */}
      <div
        role="tablist"
        aria-label="Plans and billing sections"
        className="flex flex-wrap items-center gap-1.5 rounded-[16px] border border-[#F7F9FC] bg-white/90 p-1.5 dark:border-[#1E293B] dark:bg-[#0F172A]/95"
      >
        {PLAN_SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = subView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectSubView(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-[11px] px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                active
                  ? "bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] text-white shadow-[0_6px_16px_rgba(122,56,229,0.28)]"
                  : "text-[#475569] hover:bg-[#F3EFFF] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1E2346] dark:hover:text-[#F8FAFC]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* VIEW 1: SUBSCRIPTION PLANS */}
      {subView === "plans" && (
        <div className="space-y-4">
          <section className={`${CARD_SURFACE} p-4`}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Available Subscription Plans
                </h3>
                <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                  Active plans marked &ldquo;Visible on Website&rdquo; sync directly to{" "}
                  <code className="font-mono text-[#7A38E5] dark:text-[#D8C8FE]">/pricing</code>{" "}
                  and <code className="font-mono text-[#7A38E5] dark:text-[#D8C8FE]">/register</code>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#1E293B] cursor-pointer dark:text-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={showInactivePlans}
                    onChange={(e) => setShowInactivePlans(e.target.checked)}
                    className="h-4 w-4 accent-[#7A38E5]"
                  />
                  <span>Show Inactive Plans</span>
                </label>

                <div className="inline-flex rounded-[10px] border border-[#CBD5E1] p-0.5 dark:border-[#334155]">
                  <button
                    type="button"
                    aria-label="Card grid view"
                    onClick={() => setPlansLayout("grid")}
                    className={`rounded-lg p-1.5 cursor-pointer ${
                      plansLayout === "grid"
                        ? "bg-[#7A38E5] text-white"
                        : "text-[#475569] dark:text-[#94A3B8]"
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="List view"
                    onClick={() => setPlansLayout("list")}
                    className={`rounded-lg p-1.5 cursor-pointer ${
                      plansLayout === "list"
                        ? "bg-[#7A38E5] text-white"
                        : "text-[#475569] dark:text-[#94A3B8]"
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {loading ? (
              <p className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">Loading subscription plans...</p>
            ) : visiblePlans.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                No plans match the current filter.
              </p>
            ) : plansLayout === "grid" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                {visiblePlans.map((plan) => {
                  const monthlyRupees = Math.round(plan.monthlyPaise / 100);
                  const yearlyRupees = Math.round(plan.yearlyPaise / 100);
                  const fullYearMonthly = monthlyRupees * 12;
                  const savePct =
                    fullYearMonthly > 0 && yearlyRupees < fullYearMonthly
                      ? Math.round(((fullYearMonthly - yearlyRupees) / fullYearMonthly) * 100)
                      : 0;
                  return (
                    <div
                      key={plan.id}
                      className={`relative flex flex-col justify-between rounded-[20px] p-4 transition ${
                        plan.isMostPopular
                          ? "border-2 border-[#7A38E5] bg-gradient-to-b from-[#F6F2FF] to-white shadow-[0_12px_28px_rgba(122,56,229,0.14)] dark:border-[#1FA2FF] dark:from-[#1B1740] dark:to-[#0F172A]"
                          : "border border-[#E2E8F0] bg-[#F6F2FF]/60 dark:border-[#1E293B] dark:bg-[#0B1222]/80"
                      } ${!plan.isActive ? "opacity-65" : ""}`}
                    >
                      {plan.isMostPopular && (
                        <span className="absolute -top-3 right-4 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#7A38E5] to-[#7A38E5] px-3 py-0.5 text-[10px] font-extrabold text-white shadow-sm">
                          <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
                          <span>{plan.badgeText || "Most Popular"}</span>
                        </span>
                      )}

                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                              {plan.basePlanTier === "ESSENTIAL" ? (
                                <Sprout className="h-4 w-4" />
                              ) : plan.basePlanTier === "ENTERPRISE" || plan.basePlanTier === "CUSTOM" ? (
                                <Crown className="h-4 w-4" />
                              ) : (
                                <ShieldCheck className="h-4 w-4" />
                              )}
                            </span>
                            <div>
                              <h4 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                                {plan.name}
                              </h4>
                              <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] line-clamp-2">
                                {plan.tagline}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 pb-3 border-b border-[#F7F9FC] dark:border-[#1E293B]">
                          {plan.isCustomPricing ? (
                            <p className="text-2xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                              {plan.customPriceLabel || "Contact Us"}
                            </p>
                          ) : (
                            <>
                              <div className="flex items-baseline gap-1">
                                <span className="text-2xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                                  {settings.currencySymbol}
                                  {monthlyRupees.toLocaleString("en-IN")}
                                </span>
                                <span className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                                  / month
                                </span>
                              </div>
                              <p className="mt-1 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                                or {settings.currencySymbol}
                                {yearlyRupees.toLocaleString("en-IN")} / year{" "}
                                {savePct > 0 && (
                                  <span className="ml-1 inline-flex rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                                    Save {savePct}%
                                  </span>
                                )}
                              </p>
                            </>
                          )}
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-bold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                              {plan.showOnWebsite ? "Website Live" : "Admin Only"}
                            </span>
                            {!plan.isActive && (
                              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                                Inactive
                              </span>
                            )}
                          </div>
                        </div>

                        <ul className="mt-3 space-y-1.5 text-xs font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                          {plan.features.map((feat, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <Check className="h-3.5 w-3.5 shrink-0 text-[#7A38E5] mt-0.5 dark:text-[#29D8F5]" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-4 flex items-center gap-2 relative" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => openEditPlanModal(plan)}
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-[10px] px-3 py-2 text-xs font-extrabold cursor-pointer transition ${
                            plan.isMostPopular
                              ? "bg-gradient-to-r from-[#1FA2FF] to-[#7A38E5] text-white shadow-xs"
                              : "border border-[#CBD5E1] bg-white text-[#1E293B] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#162036] dark:text-[#F8FAFC]"
                          }`}
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Edit {plan.name}</span>
                        </button>

                        <button
                          type="button"
                          aria-label={`Plan options for ${plan.name}`}
                          onClick={() => setPlanMenuId((cur) => (cur === plan.id ? null : plan.id))}
                          className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#CBD5E1] bg-white text-[#475569] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#162036] dark:text-[#94A3B8]"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>

                        {planMenuId === plan.id && (
                          <div className="absolute right-0 bottom-10 z-30 w-48 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl dark:border-[#334155] dark:bg-[#0F172A]">
                            <button
                              type="button"
                              onClick={() => {
                                setPlanMenuId(null);
                                void handleQuickPatchPlan(
                                  plan,
                                  { isMostPopular: !plan.isMostPopular },
                                  plan.isMostPopular
                                    ? `Removed Most Popular badge from ${plan.name}.`
                                    : `${plan.name} set as Most Popular plan.`,
                                );
                              }}
                              className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold hover:bg-[#F3EFFF] cursor-pointer dark:hover:bg-[#1E293B]"
                            >
                              {plan.isMostPopular ? "Clear Most Popular" : "Mark Most Popular"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPlanMenuId(null);
                                void handleQuickPatchPlan(
                                  plan,
                                  { showOnWebsite: !plan.showOnWebsite },
                                  plan.showOnWebsite
                                    ? `${plan.name} hidden from Website Pricing.`
                                    : `${plan.name} published to Website Pricing.`,
                                );
                              }}
                              className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold hover:bg-[#F3EFFF] cursor-pointer dark:hover:bg-[#1E293B]"
                            >
                              {plan.showOnWebsite ? "Hide from Website" : "Publish to Website"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPlanMenuId(null);
                                void handleQuickPatchPlan(
                                  plan,
                                  { isActive: !plan.isActive },
                                  plan.isActive
                                    ? `${plan.name} marked Inactive.`
                                    : `${plan.name} activated.`,
                                );
                              }}
                              className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold hover:bg-[#F3EFFF] cursor-pointer dark:hover:bg-[#1E293B]"
                            >
                              {plan.isActive ? "Deactivate Plan" : "Activate Plan"}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#F7F9FC] dark:border-[#1E293B]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#F6F2FF] text-[10px] font-extrabold uppercase text-[#475569] dark:bg-[#162036] dark:text-[#94A3B8]">
                    <tr>
                      <th className="px-3.5 py-2.5">Plan</th>
                      <th className="px-3.5 py-2.5">Code</th>
                      <th className="px-3.5 py-2.5">Monthly</th>
                      <th className="px-3.5 py-2.5">Yearly</th>
                      <th className="px-3.5 py-2.5">Limits</th>
                      <th className="px-3.5 py-2.5">Website</th>
                      <th className="px-3.5 py-2.5 text-right">Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                    {visiblePlans.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3.5 py-2.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {p.name}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[11px]">{p.code}</td>
                        <td className="px-3.5 py-2.5 font-bold">
                          {p.isCustomPricing ? p.customPriceLabel || "Contact Us" : formatInrFromPaise(p.monthlyPaise)}
                        </td>
                        <td className="px-3.5 py-2.5 font-bold">
                          {p.isCustomPricing ? "Custom" : formatInrFromPaise(p.yearlyPaise)}
                        </td>
                        <td className="px-3.5 py-2.5">
                          {p.maxStudents.toLocaleString("en-IN")} students · {p.maxStaff} staff
                        </td>
                        <td className="px-3.5 py-2.5">
                          {p.showOnWebsite && p.isActive ? "Live" : "Hidden"}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => openEditPlanModal(p)}
                            className="rounded-lg border border-[#CBD5E1] px-2.5 py-1 font-bold hover:border-[#7A38E5] cursor-pointer dark:border-[#334155]"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Bottom Row: Recent Subscriptions + Subscription Overview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className={`${CARD_SURFACE} lg:col-span-7 p-4`}>
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Recent Subscriptions
                  </h3>
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    Latest school subscription activities on ScholoNix.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => selectSubView("subscriptions")}
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#D8C8FE]"
                >
                  <span>View All</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#F7F9FC] text-[10px] font-bold uppercase text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2 pr-3">School / Organization</th>
                      <th className="py-2 pr-3">Plan</th>
                      <th className="py-2 pr-3">Billing</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Start Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                    {schools.slice(0, 4).map((e) => (
                      <tr key={e.school.id}>
                        <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {e.school.name}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="rounded-full bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-bold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                            {e.school.plan}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-semibold">{e.school.billingCycle}</td>
                        <td className="py-2.5 pr-3">
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            {e.school.subscriptionStatus}
                          </span>
                        </td>
                        <td className="py-2.5 text-[#475569] dark:text-[#94A3B8]">
                          {formatDateShort(e.school.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className={`${CARD_SURFACE} lg:col-span-5 p-4`}>
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Subscription Overview
                  </h3>
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    Revenue &amp; ARR trajectory
                  </p>
                </div>
                <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  Live DB
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 mb-4">
                <div className="rounded-xl bg-[#F6F2FF] p-2.5 dark:bg-[#162036]">
                  <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">MRR</p>
                  <p className="mt-0.5 text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    {formatInrFromPaise(metrics.mrrPaise)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F6F2FF] p-2.5 dark:bg-[#162036]">
                  <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">ARR</p>
                  <p className="mt-0.5 text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    {formatInrFromPaise(metrics.arrPaise)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F6F2FF] p-2.5 dark:bg-[#162036]">
                  <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">Paid Inv.</p>
                  <p className="mt-0.5 text-sm font-black text-emerald-600 dark:text-emerald-400">
                    {metrics.paidCount}
                  </p>
                </div>
              </div>

              <svg viewBox="0 0 280 86" className="w-full h-24" aria-label="Subscription revenue curve">
                <defs>
                  <linearGradient id="mrrAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#7A38E5" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#7A38E5" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <path
                  d="M10 68 L62 56 L114 48 L166 39 L218 28 L270 14 L270 82 L10 82 Z"
                  fill="url(#mrrAreaGrad)"
                />
                <polyline
                  fill="none"
                  stroke="#7A38E5"
                  strokeWidth="2.5"
                  points="10,68 62,56 114,48 166,39 218,28 270,14"
                />
                {[
                  [10, 68],
                  [62, 56],
                  [114, 48],
                  [166, 39],
                  [218, 28],
                  [270, 14],
                ].map(([x, y], idx) => (
                  <circle key={idx} cx={x} cy={y} r="3.5" className="fill-[#7A38E5] stroke-white" strokeWidth="1.5" />
                ))}
              </svg>
            </section>
          </div>
        </div>
      )}

      {/* VIEW 2: ACTIVE SUBSCRIPTIONS */}
      {subView === "subscriptions" && (
        <section className={`${CARD_SURFACE} p-4 space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
              <input
                type="search"
                value={subSearch}
                onChange={(e) => {
                  setSubSearch(e.target.value);
                  setSubPage(1);
                }}
                placeholder="Search by school name, plan, or unique ID..."
                className={`${INPUT_CLS} pl-10`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter subscriptions by plan"
                value={subPlanFilter}
                onChange={(e) => setSubPlanFilter(e.target.value)}
                className={SELECT_CLS}
              >
                <option value="ALL">Plan: All Plans</option>
                <option value="ESSENTIAL">Essential</option>
                <option value="PROFESSIONAL">Professional</option>
                <option value="ENTERPRISE">Enterprise</option>
                <option value="CUSTOM">Custom</option>
              </select>

              <select
                aria-label="Filter subscriptions by status"
                value={subStatusFilter}
                onChange={(e) => setSubStatusFilter(e.target.value)}
                className={SELECT_CLS}
              >
                <option value="ALL">Status: All</option>
                <option value="ACTIVE">Active</option>
                <option value="TRIALING">Trialing</option>
                <option value="PAST_DUE">Past Due</option>
                <option value="CANCELED">Canceled</option>
              </select>

              <select
                aria-label="Filter subscriptions by cycle"
                value={subCycleFilter}
                onChange={(e) => setSubCycleFilter(e.target.value)}
                className={SELECT_CLS}
              >
                <option value="ALL">Billing: All</option>
                <option value="MONTHLY">Monthly</option>
                <option value="YEARLY">Yearly</option>
              </select>

              <button
                type="button"
                onClick={() =>
                  exportRowsToCsv(
                    "scholonix-subscriptions.csv",
                    ["School", "Unique ID", "Plan", "Cycle", "Status", "Students", "Limit"],
                    filteredSubscriptions.map((s) => [
                      s.school.name,
                      s.school.uniqueId || s.school.slug,
                      s.school.plan,
                      s.school.billingCycle,
                      s.school.subscriptionStatus,
                      s.counts.studentCount ?? s.counts.admitted,
                      s.school.maxStudentsLimit,
                    ]),
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold cursor-pointer dark:border-[#334155] dark:bg-[#162036]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#F7F9FC] dark:border-[#1E293B]">
            <table className="w-full min-w-[920px] text-left text-xs border-collapse">
              <thead className="bg-[#F6F2FF] text-[10px] font-extrabold uppercase text-[#475569] dark:bg-[#162036] dark:text-[#94A3B8]">
                <tr>
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">Organization / School</th>
                  <th className="px-3 py-2.5">Plan</th>
                  <th className="px-3 py-2.5">Subscription ID</th>
                  <th className="px-3 py-2.5">Billing Cycle</th>
                  <th className="px-3 py-2.5">Amount</th>
                  <th className="px-3 py-2.5">Start Date</th>
                  <th className="px-3 py-2.5">Renewal / Trial End</th>
                  <th className="px-3 py-2.5">Usage</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                {pagedSubscriptions.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                      No subscriptions match the active filters.
                    </td>
                  </tr>
                ) : (
                  pagedSubscriptions.map((entry, idx) => {
                    const matchedPlan =
                      planByCodeOrTier.get(entry.school.plan) ||
                      planByCodeOrTier.get(entry.school.plan.toLowerCase());
                    const amtPaise = matchedPlan
                      ? entry.school.billingCycle === "YEARLY"
                        ? matchedPlan.yearlyPaise
                        : matchedPlan.monthlyPaise
                      : 0;
                    const usedStudents = entry.counts.studentCount ?? entry.counts.admitted;
                    const maxStud = Math.max(1, entry.school.maxStudentsLimit || 500);
                    const pct = Math.min(
                      100,
                      Math.round((usedStudents / maxStud) * 100),
                    );
                    const subNum =
                      entry.school.uniqueId ||
                      `SUB-${entry.school.id.slice(0, 6).toUpperCase()}`;

                    return (
                      <tr key={entry.school.id} className="hover:bg-[#F6F2FF] dark:hover:bg-[#162036]/70">
                        <td className="px-3 py-3 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          {(safeSubPage - 1) * subsPageSize + idx + 1}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${getTone(
                                entry.school.id,
                              )} text-[10px] font-black text-white`}
                            >
                              {getInitials(entry.school.name)}
                            </span>
                            <div>
                              <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                                {entry.school.name}
                              </p>
                              <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                                {entry.school.city || entry.school.slug}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[11px] font-bold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                            {matchedPlan?.name || entry.school.plan}
                          </span>
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] font-bold">{subNum}</td>
                        <td className="px-3 py-3 font-semibold">{entry.school.billingCycle}</td>
                        <td className="px-3 py-3 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {matchedPlan?.isCustomPricing
                            ? "Custom"
                            : formatInrFromPaise(amtPaise)}
                        </td>
                        <td className="px-3 py-3">{formatDateShort(entry.school.createdAt)}</td>
                        <td className="px-3 py-3">
                          {entry.school.trialEndsAt
                            ? formatDateShort(entry.school.trialEndsAt)
                            : "Auto-renew"}
                        </td>
                        <td className="px-3 py-3 min-w-[140px]">
                          <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                            <span>
                              {usedStudents} / {maxStud}
                            </span>
                            <span>{pct}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F7F9FC] dark:bg-[#1E293B]">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#1FA2FF] to-[#7A38E5]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              entry.school.subscriptionStatus === "ACTIVE"
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : entry.school.subscriptionStatus === "TRIALING"
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                  : "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                            }`}
                          >
                            {entry.school.subscriptionStatus}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {onSelectSchool && (
                              <button
                                type="button"
                                aria-label={`Inspect ${entry.school.name}`}
                                onClick={() => onSelectSchool(entry.school.id)}
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#DCE0F4] text-[#7A38E5] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#D8C8FE]"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Change plan for ${entry.school.name}`}
                              onClick={() => {
                                setAssignSchoolId(entry.school.id);
                                setAssignPlanCode(entry.school.plan.toLowerCase());
                                setAssignCycle(entry.school.billingCycle);
                                setAssignSubStatus(entry.school.subscriptionStatus);
                                setAssignModalOpen(true);
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#DCE0F4] text-[#475569] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs text-[#475569] dark:text-[#94A3B8]">
            <span>
              Showing {filteredSubscriptions.length === 0 ? 0 : (safeSubPage - 1) * subsPageSize + 1} –{" "}
              {Math.min(safeSubPage * subsPageSize, filteredSubscriptions.length)} of{" "}
              {filteredSubscriptions.length} subscriptions
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safeSubPage <= 1}
                onClick={() => setSubPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-[#CBD5E1] px-2.5 py-1 font-bold disabled:opacity-45 cursor-pointer dark:border-[#334155]"
              >
                Prev
              </button>
              <span className="px-2 font-extrabold text-[#7A38E5] dark:text-[#D8C8FE]">
                {safeSubPage} / {subTotalPages}
              </span>
              <button
                type="button"
                disabled={safeSubPage >= subTotalPages}
                onClick={() => setSubPage((p) => Math.min(subTotalPages, p + 1))}
                className="rounded-lg border border-[#CBD5E1] px-2.5 py-1 font-bold disabled:opacity-45 cursor-pointer dark:border-[#334155]"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      )}

      {/* VIEW 3: BILLING & INVOICES */}
      {subView === "invoices" && (
        <section className={`${CARD_SURFACE} p-4 space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
              <input
                type="search"
                value={invSearch}
                onChange={(e) => setInvSearch(e.target.value)}
                placeholder="Search by invoice number, school, or payment ref..."
                className={`${INPUT_CLS} pl-10`}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={invPlanFilter}
                onChange={(e) => setInvPlanFilter(e.target.value)}
                className={SELECT_CLS}
              >
                <option value="ALL">Plan: All Plans</option>
                <option value="ESSENTIAL">Essential</option>
                <option value="PROFESSIONAL">Professional</option>
                <option value="ENTERPRISE">Enterprise</option>
                <option value="CUSTOM">Custom</option>
              </select>
              <select
                value={invStatusFilter}
                onChange={(e) => setInvStatusFilter(e.target.value)}
                className={SELECT_CLS}
              >
                <option value="ALL">Status: All</option>
                <option value="PAID">Paid</option>
                <option value="PENDING">Pending</option>
                <option value="OVERDUE">Overdue</option>
                <option value="VOID">Void</option>
              </select>
              <select
                value={invCycleFilter}
                onChange={(e) => setInvCycleFilter(e.target.value)}
                className={SELECT_CLS}
              >
                <option value="ALL">Cycle: All</option>
                <option value="MONTHLY">Monthly</option>
                <option value="YEARLY">Yearly</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  exportRowsToCsv(
                    "scholonix-billing-invoices.csv",
                    ["Invoice", "School", "Plan", "Cycle", "Amount (INR)", "Status", "Due Date"],
                    filteredInvoices.map((i) => [
                      i.invoiceNumber,
                      i.schoolName,
                      i.plan,
                      i.billingCycle,
                      (i.amountPaise / 100).toFixed(2),
                      i.status,
                      formatDateShort(i.periodEnd),
                    ]),
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold cursor-pointer dark:border-[#334155] dark:bg-[#162036]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#F7F9FC] dark:border-[#1E293B]">
            <table className="w-full min-w-[860px] text-left text-xs border-collapse">
              <thead className="bg-[#F6F2FF] text-[10px] font-extrabold uppercase text-[#475569] dark:bg-[#162036] dark:text-[#94A3B8]">
                <tr>
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">Invoice Number</th>
                  <th className="px-3 py-2.5">Organization</th>
                  <th className="px-3 py-2.5">Plan</th>
                  <th className="px-3 py-2.5">Cycle</th>
                  <th className="px-3 py-2.5">Invoice Date</th>
                  <th className="px-3 py-2.5">Due Date</th>
                  <th className="px-3 py-2.5">Amount</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Payment Ref</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                      No invoices found. Click &ldquo;Generate Invoice&rdquo; to issue one.
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((inv, idx) => (
                    <tr key={inv.id}>
                      <td className="px-3 py-3 text-[#64748B]">{idx + 1}</td>
                      <td className="px-3 py-3 font-mono font-bold text-[#7A38E5] dark:text-[#D8C8FE]">
                        {inv.invoiceNumber}
                      </td>
                      <td className="px-3 py-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {inv.schoolName}
                      </td>
                      <td className="px-3 py-3">
                        <span className="rounded-full bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-bold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                          {inv.plan}
                        </span>
                      </td>
                      <td className="px-3 py-3">{inv.billingCycle}</td>
                      <td className="px-3 py-3">{formatDateShort(inv.createdAt)}</td>
                      <td className="px-3 py-3">{formatDateShort(inv.periodEnd)}</td>
                      <td className="px-3 py-3 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {formatInrFromPaise(inv.amountPaise)}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            inv.status === "PAID"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : inv.status === "PENDING"
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                : "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px]">
                        {inv.paymentReference || "—"}
                      </td>
                      <td className="px-3 py-3 text-right space-x-1">
                        {inv.status !== "PAID" && inv.status !== "VOID" && (
                          <button
                            type="button"
                            onClick={() => void handleInvoiceStatus(inv.id, "PAID")}
                            className="rounded-lg bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white cursor-pointer"
                          >
                            Mark Paid
                          </button>
                        )}
                        {inv.status !== "VOID" && (
                          <button
                            type="button"
                            onClick={() => void handleInvoiceStatus(inv.id, "VOID")}
                            className="rounded-lg border border-[#CBD5E1] px-2 py-1 text-[10px] font-bold cursor-pointer dark:border-[#334155]"
                          >
                            Void
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* VIEW 4: PAYMENT HISTORY */}
      {subView === "payments" && (
        <div className="space-y-4">
          <section className={`${CARD_SURFACE} p-4 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                <input
                  type="search"
                  value={paySearch}
                  onChange={(e) => setPaySearch(e.target.value)}
                  placeholder="Search by transaction ID, invoice number, school..."
                  className={`${INPUT_CLS} pl-10`}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={payStatusFilter}
                  onChange={(e) => setPayStatusFilter(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="ALL">Status: All</option>
                  <option value="PAID">Successful</option>
                  <option value="PENDING">Pending</option>
                  <option value="OVERDUE">Overdue</option>
                </select>
                <select
                  value={payMethodFilter}
                  onChange={(e) => setPayMethodFilter(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="ALL">Method: All</option>
                  <option value="UPI">UPI</option>
                  <option value="UPI / Bank Transfer">UPI / Bank Transfer</option>
                  <option value="Credit Card">Credit Card</option>
                  <option value="Net Banking">Net Banking</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    exportRowsToCsv(
                      "scholonix-payment-history.csv",
                      ["Transaction ID", "Invoice", "School", "Plan", "Amount (INR)", "Method", "Status", "Date"],
                      filteredTransactions.map((i) => [
                        i.paymentReference || `TXN-${i.invoiceNumber}`,
                        i.invoiceNumber,
                        i.schoolName,
                        i.plan,
                        (i.amountPaise / 100).toFixed(2),
                        i.paymentMode || "Online",
                        i.status,
                        formatDateShort(i.paidAt || i.createdAt),
                      ]),
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold cursor-pointer dark:border-[#334155] dark:bg-[#162036]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Report</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#F7F9FC] dark:border-[#1E293B]">
              <table className="w-full min-w-[820px] text-left text-xs border-collapse">
                <thead className="bg-[#F6F2FF] text-[10px] font-extrabold uppercase text-[#475569] dark:bg-[#162036] dark:text-[#94A3B8]">
                  <tr>
                    <th className="px-3 py-2.5">#</th>
                    <th className="px-3 py-2.5">Transaction ID</th>
                    <th className="px-3 py-2.5">Invoice Number</th>
                    <th className="px-3 py-2.5">Organization</th>
                    <th className="px-3 py-2.5">Plan</th>
                    <th className="px-3 py-2.5">Amount</th>
                    <th className="px-3 py-2.5">Payment Method</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Payment Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                        No payment transactions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map((tx, idx) => (
                      <tr key={tx.id}>
                        <td className="px-3 py-3 text-[#64748B]">{idx + 1}</td>
                        <td className="px-3 py-3 font-mono font-bold text-[#7A38E5] dark:text-[#D8C8FE]">
                          {tx.paymentReference || `TXN-${tx.invoiceNumber}`}
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px]">{tx.invoiceNumber}</td>
                        <td className="px-3 py-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {tx.schoolName}
                        </td>
                        <td className="px-3 py-3">{tx.plan}</td>
                        <td className="px-3 py-3 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {formatInrFromPaise(tx.amountPaise)}
                        </td>
                        <td className="px-3 py-3">{tx.paymentMode || "Bank / UPI"}</td>
                        <td className="px-3 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              tx.status === "PAID"
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                            }`}
                          >
                            {tx.status === "PAID" ? "Successful" : tx.status}
                          </span>
                        </td>
                        <td className="px-3 py-3">{formatDateShort(tx.paidAt || tx.createdAt)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Bottom Analytics Cards: Payment Trend + Method Breakdown + Recent Payments */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <section className={`${CARD_SURFACE} p-4`}>
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Payment Trend
              </h3>
              <svg viewBox="0 0 240 80" className="mt-3 w-full h-24">
                <polyline
                  fill="none"
                  stroke="#7A38E5"
                  strokeWidth="2.5"
                  points="10,64 56,55 102,48 148,38 194,25 230,16"
                />
              </svg>
            </section>
            <section className={`${CARD_SURFACE} p-4`}>
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Payment Method Breakdown
              </h3>
              <div className="mt-3 space-y-2 text-xs">
                {["UPI / Bank Transfer", "Credit Card", "Net Banking"].map((method) => {
                  const total = invoices
                    .filter((i) => i.status === "PAID" && (i.paymentMode || "UPI / Bank Transfer").includes(method.split(" ")[0]!))
                    .reduce((sum, i) => sum + i.amountPaise, 0);
                  return (
                    <div key={method} className="flex items-center justify-between">
                      <span className="font-semibold text-[#475569] dark:text-[#94A3B8]">{method}</span>
                      <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {formatInrFromPaise(total)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
            <section className={`${CARD_SURFACE} p-4`}>
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Recent Payments
              </h3>
              <div className="mt-3 space-y-2 text-xs">
                {invoices
                  .filter((i) => i.status === "PAID")
                  .slice(0, 3)
                  .map((p) => (
                    <div key={p.id} className="flex items-center justify-between">
                      <span className="font-bold text-[#0F172A] truncate dark:text-[#F8FAFC]">
                        {p.schoolName}
                      </span>
                      <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                        {formatInrFromPaise(p.amountPaise)}
                      </span>
                    </div>
                  ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* VIEW 1B: FEATURE ENGINE */}
      {subView === "features" && (
        <PlatformFeatureEngineSection
          plans={plans}
          schools={schools}
          onPlansUpdated={async () => {
            await loadAllBillingData();
            await onRefreshSchools?.();
          }}
          onNotify={onToast}
        />
      )}

      {/* VIEW 5: COUPONS, OFFERS & REDEEM HISTORY */}
      {subView === "coupons" && (
        <PlatformCouponsOffersSection
          innerTab={couponInnerTab}
          onChangeInnerTab={setCouponInnerTab}
          plans={plans}
          coupons={coupons}
          campaigns={campaigns}
          redemptions={redemptions}
          onReload={loadAllBillingData}
          onToast={onToast}
        />
      )}

      {/* VIEW 6: ANALYTICS */}
      {subView === "analytics" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className={`${CARD_SURFACE} p-4 space-y-3`}>
            <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Plan Adoption Breakdown
            </h3>
            {plans.map((p) => {
              const count = schools.filter(
                (s) => s.school.plan === p.basePlanTier || s.school.plan.toLowerCase() === p.code,
              ).length;
              const pct = schools.length > 0 ? Math.round((count / schools.length) * 100) : 0;
              return (
                <div key={p.id} className="space-y-1">
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-[#0F172A] dark:text-[#F8FAFC]">{p.name}</span>
                    <span className="text-[#7A38E5] dark:text-[#D8C8FE]">
                      {count} schools ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#F7F9FC] dark:bg-[#1E293B]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#1FA2FF] to-[#7A38E5]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </section>

          <section className={`${CARD_SURFACE} p-4 space-y-3`}>
            <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Revenue Health Metrics
            </h3>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#F6F2FF] p-3.5 dark:bg-[#162036]">
                <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Monthly Recurring (MRR)</dt>
                <dd className="mt-1 text-lg font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {formatInrFromPaise(metrics.mrrPaise)}
                </dd>
              </div>
              <div className="rounded-xl bg-[#F6F2FF] p-3.5 dark:bg-[#162036]">
                <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Annual Run Rate (ARR)</dt>
                <dd className="mt-1 text-lg font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {formatInrFromPaise(metrics.arrPaise)}
                </dd>
              </div>
              <div className="rounded-xl bg-[#F6F2FF] p-3.5 dark:bg-[#162036]">
                <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Collected Revenue</dt>
                <dd className="mt-1 text-lg font-black text-emerald-600 dark:text-emerald-400">
                  {formatInrFromPaise(metrics.totalPaidPaise)}
                </dd>
              </div>
              <div className="rounded-xl bg-[#F6F2FF] p-3.5 dark:bg-[#162036]">
                <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Outstanding Dues</dt>
                <dd className="mt-1 text-lg font-black text-amber-600 dark:text-amber-400">
                  {formatInrFromPaise(metrics.pendingPaise)}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      )}

      {/* VIEW 7: PLAN SETTINGS */}
      {subView === "settings" && (
        <section className={`${CARD_SURFACE} p-4`}>
          <form onSubmit={handleSaveSettings} className="max-w-2xl space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  Default Free Trial Days
                </label>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={settings.defaultTrialDays}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, defaultTrialDays: Number(e.target.value || 0) }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  Annual Billing Discount (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={80}
                  value={settings.yearlyDiscountPercent}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      yearlyDiscountPercent: Number(e.target.value || 0),
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  Currency Code &amp; Symbol
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={settings.currencyCode}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, currencyCode: e.target.value.toUpperCase() }))
                    }
                    className={INPUT_CLS}
                  />
                  <input
                    type="text"
                    value={settings.currencySymbol}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, currencySymbol: e.target.value }))
                    }
                    className={INPUT_CLS}
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  GST / Tax Rate (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={settings.gstTaxPercent}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, gstTaxPercent: Number(e.target.value || 0) }))
                  }
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <label className="flex items-center gap-2.5 text-xs font-bold text-[#0F172A] cursor-pointer dark:text-[#F8FAFC]">
                <input
                  type="checkbox"
                  checked={settings.showPricingOnWebsite}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, showPricingOnWebsite: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#7A38E5]"
                />
                <span>Display live subscription pricing cards on public Website Frontend (/pricing)</span>
              </label>

              <label className="flex items-center gap-2.5 text-xs font-bold text-[#0F172A] cursor-pointer dark:text-[#F8FAFC]">
                <input
                  type="checkbox"
                  checked={settings.allowTrialWithoutCard}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, allowTrialWithoutCard: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#7A38E5]"
                />
                <span>Allow schools to start free trial on /register without upfront payment</span>
              </label>
            </div>

            {/* Public Website Login, Register & 8-Theme Studio */}
            {(() => {
              const wc: WebsitePublicConfig =
                settings.websiteConfig ?? DEFAULT_WEBSITE_CONFIG;
              const patchWc = (patch: Partial<WebsitePublicConfig>) =>
                setSettings((s) => ({
                  ...s,
                  websiteConfig: {
                    ...(s.websiteConfig ?? DEFAULT_WEBSITE_CONFIG),
                    ...patch,
                  },
                }));
              return (
                <div
                  data-testid="website-controls-studio"
                  className="mt-4 space-y-4 rounded-2xl border border-[#DDD6FE] bg-[#F8F6FF] p-4 dark:border-[#3D3170] dark:bg-[#14102E]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFF]">
                        Website Access Controls &amp; Theme Studio (scholonix.com)
                      </h4>
                      <p className="text-[11px] text-[#475569] dark:text-[#A5B0C8]">
                        Updates go live immediately with zero code push. Already-open tabs smoothly update colors &amp; button visibility without jumping layouts mid-read.
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF3] px-2.5 py-1 text-[10px] font-bold text-[#0F766E] dark:bg-[#0D2B24] dark:text-[#4ADE80]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                      Real-time · Zero-CLS Safe
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-white p-3 text-xs dark:border-[#29304D] dark:bg-[#11152D]">
                      <input
                        type="checkbox"
                        checked={wc.showLoginOnWebsite}
                        onChange={(e) => patchWc({ showLoginOnWebsite: e.target.checked })}
                        className="mt-0.5 h-4 w-4 accent-[#673de6]"
                      />
                      <span>
                        <span className="block font-bold text-[#0F172A] dark:text-[#F8FAFF]">
                          Show Login Button on Website
                        </span>
                        <span className="block text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {wc.showLoginOnWebsite ? "Live in navbar & footer" : "Hidden / disabled publicly"}
                        </span>
                      </span>
                    </label>

                    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-white p-3 text-xs dark:border-[#29304D] dark:bg-[#11152D]">
                      <input
                        type="checkbox"
                        checked={wc.showRegisterOnWebsite}
                        onChange={(e) => patchWc({ showRegisterOnWebsite: e.target.checked })}
                        className="mt-0.5 h-4 w-4 accent-[#673de6]"
                      />
                      <span>
                        <span className="block font-bold text-[#0F172A] dark:text-[#F8FAFF]">
                          Show Register / Onboarding Buttons
                        </span>
                        <span className="block text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {wc.showRegisterOnWebsite ? "Sign Up & Free Trial CTAs live" : "Replaced cleanly by Book a Demo"}
                        </span>
                      </span>
                    </label>
                  </div>

                  <div>
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#475569] dark:text-[#CBD5E1]">
                      Switch Public Website Theme &amp; Landing Structure (12 Themes)
                    </p>
                    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                      {WEBSITE_THEMES.map((theme) => {
                        const active = wc.websiteTheme === theme.id;
                        return (
                          <button
                            key={theme.id}
                            type="button"
                            onClick={() => patchWc({ websiteTheme: theme.id })}
                            aria-pressed={active}
                            className={`rounded-xl border p-2.5 text-left transition-all ${
                              active
                                ? "border-2 border-[#673de6] bg-white shadow-sm dark:border-[#A78BFA] dark:bg-[#1E1842]"
                                : "border-[#E2E8F0] bg-white/80 hover:border-[#8B5CF6] dark:border-[#29304D] dark:bg-[#11152D] dark:hover:bg-[#1B2042]"
                            }`}
                          >
                            {/* Mini Color + Structural Layout Wireframe Preview */}
                            <div
                              className="mb-2 flex h-11 flex-col justify-between overflow-hidden rounded-lg p-1.5"
                              style={{
                                background: `linear-gradient(115deg, ${theme.darkBand} 0%, ${theme.primary} 65%, ${theme.accent} 100%)`,
                              }}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="h-1.5 w-8 rounded-full bg-white/85" />
                                <span className="rounded bg-black/25 px-1 py-[1px] text-[8px] font-bold text-white">
                                  {theme.layoutLabel}
                                </span>
                              </div>
                              <div className="flex items-end gap-1">
                                {theme.heroLayout === "centered-editorial" ? (
                                  <span className="mx-auto h-3 w-12 rounded-sm bg-white/75" />
                                ) : theme.heroLayout === "reverse-split" ? (
                                  <>
                                    <span className="h-4 w-5 rounded-sm bg-white/85" />
                                    <span className="h-2.5 flex-1 rounded-sm bg-white/45" />
                                  </>
                                ) : theme.heroLayout === "bento-showcase" ? (
                                  <>
                                    <span className="h-3.5 flex-1 rounded-sm bg-white/80" />
                                    <span className="h-3.5 w-4 rounded-sm bg-white/55" />
                                    <span className="h-3.5 w-4 rounded-sm bg-white/55" />
                                  </>
                                ) : (
                                  <>
                                    <span className="h-2.5 flex-1 rounded-sm bg-white/55" />
                                    <span className="h-4 w-5 rounded-sm bg-white/85" />
                                  </>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFF]">
                                {theme.name}
                              </span>
                              {active && (
                                <span className="shrink-0 rounded-full bg-[#673de6] px-1.5 py-0.5 text-[9px] font-bold text-white">
                                  Active
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex items-center justify-between gap-1">
                              <span className="truncate text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                                {theme.tagline}
                              </span>
                              <a
                                href={`/?previewTheme=${theme.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="shrink-0 text-[10px] font-bold text-[#673de6] hover:underline dark:text-[#C4B5FD]"
                              >
                                Preview
                              </a>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Homepage Pricing Section Editor */}
            {(() => {
              const lp: LandingPricingConfig =
                settings.landingPricingConfig ?? DEFAULT_LANDING_PRICING_CONFIG;
              const patchLp = (patch: Partial<LandingPricingConfig>) =>
                setSettings((s) => ({
                  ...s,
                  landingPricingConfig: {
                    ...(s.landingPricingConfig ?? DEFAULT_LANDING_PRICING_CONFIG),
                    ...patch,
                  },
                }));
              return (
                <div className="mt-4 space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E293B] dark:bg-[#0B1222]">
                  <div>
                    <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Homepage Pricing Section (scholonix.com)
                    </h4>
                    <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      Customize the heading, starting price, feature highlights, and CTA button shown on the main website.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                        Section Badge
                      </label>
                      <input
                        type="text"
                        value={lp.badgeText}
                        onChange={(e) => patchLp({ badgeText: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                        Section Heading
                      </label>
                      <input
                        type="text"
                        value={lp.heading}
                        onChange={(e) => patchLp({ heading: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                        Subtitle
                      </label>
                      <input
                        type="text"
                        value={lp.subtitle}
                        onChange={(e) => patchLp({ subtitle: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                        Price Prefix
                      </label>
                      <input
                        type="text"
                        value={lp.pricePrefix}
                        onChange={(e) => patchLp({ pricePrefix: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                        Starting Price Override (leave empty for auto min plan)
                      </label>
                      <input
                        type="number"
                        min={0}
                        placeholder="Auto from lowest active plan"
                        value={lp.startingPriceOverrideRupees ?? ""}
                        onChange={(e) =>
                          patchLp({
                            startingPriceOverrideRupees:
                              e.target.value.trim() === "" ? null : Number(e.target.value),
                          })
                        }
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                        Price Suffix
                      </label>
                      <input
                        type="text"
                        value={lp.priceSuffix}
                        onChange={(e) => patchLp({ priceSuffix: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                        CTA Button Label
                      </label>
                      <input
                        type="text"
                        value={lp.ctaLabel}
                        onChange={(e) => patchLp({ ctaLabel: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                        Feature Highlights (one per line)
                      </label>
                      <textarea
                        rows={4}
                        value={lp.highlights.join("\n")}
                        onChange={(e) =>
                          patchLp({
                            highlights: e.target.value
                              .split(/\r?\n/)
                              .map((line) => line.trim())
                              .filter(Boolean),
                          })
                        }
                        className={INPUT_CLS}
                      />
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 rounded-[11px] bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] px-4 py-2.5 text-xs font-extrabold text-white cursor-pointer disabled:opacity-60"
              >
                {savingSettings ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>Save Global Settings</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* MODAL: Create / Edit Subscription Plan */}
      {planModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingPlanId ? "Edit Subscription Plan" : "Create Subscription Plan"}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F7F9FC] pb-3 dark:border-[#1E293B]">
              <div>
                <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {editingPlanId ? "Edit Subscription Plan" : "Create New Subscription Plan"}
                </h3>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Changes sync automatically with your Website Frontend pricing and registration tiers.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close plan modal"
                onClick={() => setPlanModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSavePlan} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Plan Code *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingPlanId)}
                    value={pCode}
                    onChange={(e) => setPCode(e.target.value)}
                    placeholder="e.g. business"
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Plan Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    placeholder="e.g. Business"
                    className={INPUT_CLS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Tagline *
                  </label>
                  <input
                    type="text"
                    required
                    value={pTagline}
                    onChange={(e) => setPTagline(e.target.value)}
                    placeholder="For growing schools & multi-branch teams"
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Base Entitlement Tier
                  </label>
                  <select
                    value={pBaseTier}
                    onChange={(e) => setPBaseTier(e.target.value as SaaSPlanValue)}
                    className={`${SELECT_CLS} w-full`}
                  >
                    <option value="ESSENTIAL">Essential</option>
                    <option value="PROFESSIONAL">Professional</option>
                    <option value="ENTERPRISE">Enterprise</option>
                    <option value="CUSTOM">Custom</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={pSortOrder}
                    onChange={(e) => setPSortOrder(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>

                {!pCustomPricing && (
                  <>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                        Monthly Price ({settings.currencySymbol}) *
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={pMonthlyRupees}
                        onChange={(e) => setPMonthlyRupees(e.target.value)}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                        Yearly Total Price ({settings.currencySymbol}) *
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={pYearlyRupees}
                        onChange={(e) => setPYearlyRupees(e.target.value)}
                        className={INPUT_CLS}
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Max Students Limit
                  </label>
                  <input
                    type="number"
                    min={10}
                    value={pMaxStudents}
                    onChange={(e) => setPMaxStudents(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Max Staff Limit
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={pMaxStaff}
                    onChange={(e) => setPMaxStaff(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pCustomPricing}
                    onChange={(e) => setPCustomPricing(e.target.checked)}
                    className="h-4 w-4 accent-[#7A38E5]"
                  />
                  <span>Custom Pricing (&ldquo;Contact Us&rdquo;)</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pIsPopular}
                    onChange={(e) => setPIsPopular(e.target.checked)}
                    className="h-4 w-4 accent-[#7A38E5]"
                  />
                  <span>Highlight as Most Popular</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pShowWebsite}
                    onChange={(e) => setPShowWebsite(e.target.checked)}
                    className="h-4 w-4 accent-[#7A38E5]"
                  />
                  <span>Publish on Website Frontend</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pIsActive}
                    onChange={(e) => setPIsActive(e.target.checked)}
                    className="h-4 w-4 accent-[#7A38E5]"
                  />
                  <span>Active Plan</span>
                </label>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  Features List (one feature per line) *
                </label>
                <textarea
                  rows={4}
                  required
                  value={pFeaturesText}
                  onChange={(e) => setPFeaturesText(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPlanModalOpen(false)}
                  className="rounded-[10px] border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold cursor-pointer dark:border-[#334155] dark:bg-[#0B1222]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPlan}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#1FA2FF] to-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white cursor-pointer disabled:opacity-60"
                >
                  {savingPlan && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingPlanId ? "Save Plan" : "Create Plan"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Assign / Add Subscription */}
      {assignModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Assign school subscription"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F7F9FC] pb-3 dark:border-[#1E293B]">
              <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Assign / Update School Subscription
              </h3>
              <button
                type="button"
                aria-label="Close subscription modal"
                onClick={() => setAssignModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] cursor-pointer dark:border-[#334155]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAssignSubscription} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold">School *</label>
                <select
                  value={assignSchoolId}
                  onChange={(e) => setAssignSchoolId(e.target.value)}
                  className={`${SELECT_CLS} w-full`}
                >
                  {schools.map((s) => (
                    <option key={s.school.id} value={s.school.id}>
                      {s.school.name} ({s.school.uniqueId || s.school.slug})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">Subscription Plan *</label>
                <select
                  value={assignPlanCode}
                  onChange={(e) => setAssignPlanCode(e.target.value)}
                  className={`${SELECT_CLS} w-full`}
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.code}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Billing Cycle</label>
                  <select
                    value={assignCycle}
                    onChange={(e) => setAssignCycle(e.target.value as SaaSBillingCycleValue)}
                    className={`${SELECT_CLS} w-full`}
                  >
                    <option value="MONTHLY">Monthly</option>
                    <option value="YEARLY">Yearly</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Status</label>
                  <select
                    value={assignSubStatus}
                    onChange={(e) =>
                      setAssignSubStatus(e.target.value as SaaSSubscriptionStatusValue)
                    }
                    className={`${SELECT_CLS} w-full`}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="TRIALING">Trialing</option>
                    <option value="PAST_DUE">Past Due</option>
                    <option value="CANCELED">Canceled</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignModalOpen(false)}
                  className="rounded-[10px] border border-[#CBD5E1] px-4 py-2 text-xs font-bold cursor-pointer dark:border-[#334155]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAssign}
                  className="rounded-[10px] bg-gradient-to-r from-[#1FA2FF] to-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  {savingAssign ? "Saving..." : "Apply Plan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Generate Invoice */}
      {invModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Generate SaaS invoice"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F7F9FC] pb-3 dark:border-[#1E293B]">
              <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Generate SaaS Invoice
              </h3>
              <button
                type="button"
                aria-label="Close invoice modal"
                onClick={() => setInvModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] cursor-pointer dark:border-[#334155]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleGenerateInvoice} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold">Target School *</label>
                <select
                  value={invSchoolId}
                  onChange={(e) => setInvSchoolId(e.target.value)}
                  className={`${SELECT_CLS} w-full`}
                >
                  {schools.map((s) => (
                    <option key={s.school.id} value={s.school.id}>
                      {s.school.name} ({s.school.uniqueId || s.school.slug})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Plan</label>
                  <select
                    value={invPlanTier}
                    onChange={(e) => setInvPlanTier(e.target.value as SaaSPlanValue)}
                    className={`${SELECT_CLS} w-full`}
                  >
                    <option value="ESSENTIAL">Essential</option>
                    <option value="PROFESSIONAL">Professional</option>
                    <option value="ENTERPRISE">Enterprise</option>
                    <option value="CUSTOM">Custom</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Cycle</label>
                  <select
                    value={invCycle}
                    onChange={(e) => setInvCycle(e.target.value as SaaSBillingCycleValue)}
                    className={`${SELECT_CLS} w-full`}
                  >
                    <option value="MONTHLY">Monthly</option>
                    <option value="YEARLY">Yearly</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Amount (₹)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={invAmountRupees}
                    onChange={(e) => setInvAmountRupees(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <select
                  value={invStatus}
                  onChange={(e) => setInvStatus(e.target.value as "PAID" | "PENDING")}
                  className={SELECT_CLS}
                >
                  <option value="PAID">Paid</option>
                  <option value="PENDING">Pending</option>
                </select>
                <input
                  type="text"
                  value={invPayMode}
                  onChange={(e) => setInvPayMode(e.target.value)}
                  placeholder="Payment Mode"
                  className={INPUT_CLS}
                />
                <input
                  type="text"
                  value={invRef}
                  onChange={(e) => setInvRef(e.target.value)}
                  placeholder="UTR / Txn ID"
                  className={INPUT_CLS}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInvModalOpen(false)}
                  className="rounded-[10px] border border-[#CBD5E1] px-4 py-2 text-xs font-bold cursor-pointer dark:border-[#334155]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingInv}
                  className="rounded-[10px] bg-gradient-to-r from-[#1FA2FF] to-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  {savingInv ? "Creating..." : "Create Invoice"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
