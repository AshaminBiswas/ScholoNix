"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  Calendar,
  Copy,
  Download,
  Edit3,
  Eye,
  Gift,
  Globe,
  History,
  Layers,
  Loader2,
  Megaphone,
  Percent,
  Plus,
  Search,
  Tag,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import type {
  PlatformCampaignRecord,
  PlatformCampaignType,
  PlatformCouponDiscountType,
  PlatformCouponRecord,
  PlatformCouponRedemptionRecord,
  PlatformCouponRedemptionStatus,
  PlatformPlanRecord,
} from "@/modules/platform/types";
import { exportRowsToCsv, formatDateShort, formatInrFromPaise } from "./platform-shared";

export type CouponInnerView = "coupons" | "campaigns" | "history";

const CARD_SURFACE =
  "rounded-[18px] border border-[#F7F9FC] bg-white/95 backdrop-blur-md shadow-[0_8px_24px_rgba(79,39,232,0.05)] dark:border-[#1E293B] dark:bg-[#0F172A]/95 dark:shadow-[0_10px_28px_rgba(2,6,23,0.45)]";

const INPUT_CLS =
  "w-full rounded-[11px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]";

const SELECT_CLS =
  "rounded-[11px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#1E293B] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]";

const CAMPAIGN_TYPE_LABELS: Record<PlatformCampaignType, string> = {
  SEASONAL: "Seasonal",
  PROMOTIONAL: "Promotional",
  DISCOUNT: "Discount",
  LIMITED_TIME: "Limited Time",
  REFERRAL: "Referral",
};

function getCouponLifecycleStatus(c: PlatformCouponRecord): "ACTIVE" | "SCHEDULED" | "EXPIRED" | "INACTIVE" {
  if (!c.isActive) return "INACTIVE";
  const now = Date.now();
  if (c.startsAt && new Date(`${c.startsAt}T00:00:00.000Z`).getTime() > now) return "SCHEDULED";
  if (c.expiresAt && new Date(`${c.expiresAt}T23:59:59.999Z`).getTime() < now) return "EXPIRED";
  return "ACTIVE";
}

function getCampaignLifecycleStatus(c: PlatformCampaignRecord): "ACTIVE" | "SCHEDULED" | "COMPLETED" | "PAUSED" {
  if (!c.isActive) return "PAUSED";
  const now = Date.now();
  if (c.startsAt && new Date(`${c.startsAt}T00:00:00.000Z`).getTime() > now) return "SCHEDULED";
  if (c.endsAt && new Date(`${c.endsAt}T23:59:59.999Z`).getTime() < now) return "COMPLETED";
  return "ACTIVE";
}

function formatPlanBadges(
  codes: string[],
  plansByCode: Map<string, PlatformPlanRecord>,
): string {
  if (!codes || codes.length === 0) return "All Plans";
  return codes
    .map((code) => plansByCode.get(code.toLowerCase())?.name || code)
    .join(", ");
}

function slugifyCampaignName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
}

function SixMonthTrendChart({
  title,
  values,
  labels,
}: {
  title: string;
  values: number[];
  labels: string[];
}) {
  const maxVal = Math.max(10, ...values);
  const w = 360;
  const h = 112;
  const padX = 14;
  const padY = 12;
  const stepX = values.length > 1 ? (w - padX * 2) / (values.length - 1) : 0;

  const points = values.map((val, idx) => {
    const x = padX + idx * stepX;
    const y = h - padY - ((val / maxVal) * (h - padY * 2));
    return { x, y, val };
  });

  const polyline = points.map((p) => `${p.x},${p.y}`).join(" ");
  const area = `${padX},${h - padY} ${polyline} ${padX + (values.length - 1) * stepX},${h - padY}`;

  return (
    <section className={`${CARD_SURFACE} p-4 flex flex-col justify-between`}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
            <BarChart3 className="h-3.5 w-3.5" />
          </span>
          <h4 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">{title}</h4>
        </div>
        <span className="rounded-lg border border-[#F7F9FC] px-2 py-0.5 text-[10px] font-bold text-[#475569] dark:border-[#334155] dark:text-[#94A3B8]">
          Last 6 Months
        </span>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-28 overflow-visible"
        role="img"
        aria-label={title}
      >
        <defs>
          <linearGradient id="couponTrendGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7A38E5" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#7A38E5" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <polygon points={area} fill="url(#couponTrendGrad)" />
        <polyline
          fill="none"
          stroke="#7A38E5"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyline}
        />
        {points.map((pt, i) => (
          <circle
            key={i}
            cx={pt.x}
            cy={pt.y}
            r="3.2"
            fill="#FFFFFF"
            stroke="#7A38E5"
            strokeWidth="2"
          />
        ))}
      </svg>

      <div className="mt-1 flex items-center justify-between px-1 text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
        {labels.map((lbl) => (
          <span key={lbl}>{lbl}</span>
        ))}
      </div>
    </section>
  );
}

export function PlatformCouponsOffersSection({
  innerTab,
  onChangeInnerTab,
  plans,
  coupons,
  campaigns,
  redemptions,
  onReload,
  onToast,
}: {
  innerTab: CouponInnerView;
  onChangeInnerTab: (next: CouponInnerView) => void;
  plans: PlatformPlanRecord[];
  coupons: PlatformCouponRecord[];
  campaigns: PlatformCampaignRecord[];
  redemptions: PlatformCouponRedemptionRecord[];
  onReload: () => Promise<void>;
  onToast: (type: "success" | "error", text: string) => void;
}) {
  // Filters - Coupons
  const [couponSearch, setCouponSearch] = useState("");
  const [couponPlanFilter, setCouponPlanFilter] = useState("ALL");
  const [couponStatusFilter, setCouponStatusFilter] = useState("ALL");
  const [couponTypeFilter, setCouponTypeFilter] = useState("ALL");

  // Filters - Campaigns
  const [campaignSearch, setCampaignSearch] = useState("");
  const [campaignTypeFilter, setCampaignTypeFilter] = useState("ALL");
  const [campaignStatusFilter, setCampaignStatusFilter] = useState("ALL");
  const [campaignPlanFilter, setCampaignPlanFilter] = useState("ALL");

  // Filters - Redemption History
  const [histSearch, setHistSearch] = useState("");
  const [histTypeFilter, setHistTypeFilter] = useState("ALL");
  const [histPlanFilter, setHistPlanFilter] = useState("ALL");
  const [histStatusFilter, setHistStatusFilter] = useState("ALL");

  // Create / Edit Coupon Modal
  const [couponModalOpen, setCouponModalOpen] = useState(false);
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [cCode, setCCode] = useState("");
  const [cTitle, setCTitle] = useState("");
  const [cDescription, setCDescription] = useState("");
  const [cType, setCType] = useState<PlatformCouponDiscountType>("PERCENT");
  const [cValue, setCValue] = useState("20");
  const [cPlanCodes, setCPlanCodes] = useState<string[]>([]);
  const [cCampaignId, setCCampaignId] = useState("");
  const [cMaxRedemptions, setCMaxRedemptions] = useState("100");
  const [cStartsAt, setCStartsAt] = useState("");
  const [cExpiresAt, setCExpiresAt] = useState("");
  const [cActive, setCActive] = useState(true);
  const [savingCoupon, setSavingCoupon] = useState(false);

  // Create / Edit Campaign Modal
  const [campaignModalOpen, setCampaignModalOpen] = useState(false);
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null);
  const [cmName, setCmName] = useState("");
  const [cmSlug, setCmSlug] = useState("");
  const [cmType, setCmType] = useState<PlatformCampaignType>("SEASONAL");
  const [cmHeadline, setCmHeadline] = useState("");
  const [cmDescription, setCmDescription] = useState("");
  const [cmDiscountType, setCmDiscountType] = useState<PlatformCouponDiscountType>("PERCENT");
  const [cmDiscountValue, setCmDiscountValue] = useState("25");
  const [cmPromoCode, setCmPromoCode] = useState("");
  const [cmPlanCodes, setCmPlanCodes] = useState<string[]>([]);
  const [cmStartsAt, setCmStartsAt] = useState("");
  const [cmEndsAt, setCmEndsAt] = useState("");
  const [cmShowBanner, setCmShowBanner] = useState(true);
  const [cmIsActive, setCmIsActive] = useState(true);
  const [cmAutoCoupon, setCmAutoCoupon] = useState(true);
  const [savingCampaign, setSavingCampaign] = useState(false);

  // Redemption inspection modal
  const [inspectRedemption, setInspectRedemption] =
    useState<PlatformCouponRedemptionRecord | null>(null);

  const plansByCode = useMemo(() => {
    const map = new Map<string, PlatformPlanRecord>();
    for (const p of plans) {
      map.set(p.code.toLowerCase(), p);
    }
    return map;
  }, [plans]);

  const filteredCoupons = useMemo(() => {
    const q = couponSearch.trim().toLowerCase();
    return coupons.filter((c) => {
      const life = getCouponLifecycleStatus(c);
      if (couponStatusFilter !== "ALL" && life !== couponStatusFilter) return false;
      if (couponTypeFilter !== "ALL" && c.discountType !== couponTypeFilter) return false;
      if (couponPlanFilter !== "ALL") {
        if (
          c.applicablePlanCodes.length > 0 &&
          !c.applicablePlanCodes.some((p) => p.toLowerCase() === couponPlanFilter.toLowerCase())
        ) {
          return false;
        }
      }
      if (q) {
        const hay = `${c.code} ${c.title} ${c.description || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [coupons, couponSearch, couponStatusFilter, couponTypeFilter, couponPlanFilter]);

  const filteredCampaigns = useMemo(() => {
    const q = campaignSearch.trim().toLowerCase();
    return campaigns.filter((c) => {
      const life = getCampaignLifecycleStatus(c);
      if (campaignStatusFilter !== "ALL" && life !== campaignStatusFilter) return false;
      if (campaignTypeFilter !== "ALL" && c.campaignType !== campaignTypeFilter) return false;
      if (campaignPlanFilter !== "ALL") {
        if (
          c.applicablePlanCodes.length > 0 &&
          !c.applicablePlanCodes.some((p) => p.toLowerCase() === campaignPlanFilter.toLowerCase())
        ) {
          return false;
        }
      }
      if (q) {
        const hay = `${c.name} ${c.offerHeadline} ${c.promoCode || ""} ${c.description || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [campaigns, campaignSearch, campaignStatusFilter, campaignTypeFilter, campaignPlanFilter]);

  const filteredRedemptions = useMemo(() => {
    const q = histSearch.trim().toLowerCase();
    return redemptions.filter((r) => {
      if (histTypeFilter !== "ALL" && r.sourceType !== histTypeFilter) return false;
      if (histStatusFilter !== "ALL" && r.status !== histStatusFilter) return false;
      if (histPlanFilter !== "ALL" && r.planCode.toLowerCase() !== histPlanFilter.toLowerCase()) {
        return false;
      }
      if (q) {
        const hay = `${r.redemptionCode} ${r.schoolName} ${r.codeApplied} ${r.planName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [redemptions, histSearch, histTypeFilter, histStatusFilter, histPlanFilter]);

  // Six month labels + series computed directly from real redemptions
  const sixMonthSeries = useMemo(() => {
    const now = new Date();
    const buckets: Array<{ key: string; label: string; count: number; campaignsCount: number }> = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
      buckets.push({ key, label, count: 0, campaignsCount: 0 });
    }
    for (const r of redemptions) {
      if (r.status === "REVERSED") continue;
      const monthKey = r.redeemedAt.slice(0, 7);
      const bucket = buckets.find((b) => b.key === monthKey);
      if (bucket) {
        bucket.count += 1;
        if (r.sourceType === "OFFER" || r.campaignId) {
          bucket.campaignsCount += 1;
        }
      }
    }
    return buckets;
  }, [redemptions]);

  // Analytics breakdowns
  const couponAnalytics = useMemo(() => {
    const totalDiscountPaise = coupons.reduce((sum, c) => sum + c.totalDiscountPaise, 0) ||
      redemptions.reduce((sum, r) => sum + (r.status !== "REVERSED" ? r.discountPaise : 0), 0);
    const percentDiscount = redemptions
      .filter((r) => r.status !== "REVERSED" && r.discountLabel.includes("%"))
      .reduce((s, r) => s + r.discountPaise, 0);
    const flatDiscount = Math.max(0, totalDiscountPaise - percentDiscount);
    const topCoupons = [...coupons]
      .sort((a, b) => b.redemptionsCount - a.redemptionsCount)
      .slice(0, 4);
    return { totalDiscountPaise, percentDiscount, flatDiscount, topCoupons };
  }, [coupons, redemptions]);

  const campaignAnalytics = useMemo(() => {
    const totalParticipation = campaigns.reduce((sum, c) => sum + c.participationCount, 0);
    const totalRevenue = campaigns.reduce((sum, c) => sum + c.revenueImpactPaise, 0);
    const totalDiscount = campaigns.reduce((sum, c) => sum + c.totalDiscountPaise, 0);
    const avgOrder =
      totalParticipation > 0 ? Math.round(totalRevenue / totalParticipation) : 0;
    const avgDiscount =
      totalParticipation > 0 ? Math.round(totalDiscount / totalParticipation) : 0;
    const topCampaigns = [...campaigns]
      .sort((a, b) => b.revenueImpactPaise - a.revenueImpactPaise || b.participationCount - a.participationCount)
      .slice(0, 4);
    return { totalParticipation, totalRevenue, avgOrder, avgDiscount, topCampaigns };
  }, [campaigns]);

  const historyAnalytics = useMemo(() => {
    const valid = redemptions.filter((r) => r.status !== "REVERSED");
    const offersCount = valid.filter((r) => r.sourceType === "OFFER").length;
    const couponsCount = valid.length - offersCount;
    const totalCount = valid.length;
    const byCode = new Map<string, number>();
    for (const r of valid) {
      byCode.set(r.codeApplied, (byCode.get(r.codeApplied) || 0) + 1);
    }
    const topCodes = Array.from(byCode.entries())
      .map(([code, count]) => ({
        code,
        count,
        sharePct: totalCount > 0 ? Math.round((count / totalCount) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
    return { offersCount, couponsCount, totalCount, topCodes };
  }, [redemptions]);

  // Open Coupon Modals
  const openCreateCouponModal = () => {
    setEditingCouponId(null);
    setCCode("");
    setCTitle("");
    setCDescription("");
    setCType("PERCENT");
    setCValue("20");
    setCPlanCodes([]);
    setCCampaignId("");
    setCMaxRedemptions("100");
    setCStartsAt("");
    setCExpiresAt("");
    setCActive(true);
    setCouponModalOpen(true);
  };

  const openEditCouponModal = (c: PlatformCouponRecord) => {
    setEditingCouponId(c.id);
    setCCode(c.code);
    setCTitle(c.title);
    setCDescription(c.description || "");
    setCType(c.discountType);
    setCValue(
      c.discountType === "FLAT_PAISE"
        ? String(Math.round(c.discountValue / 100))
        : String(c.discountValue),
    );
    setCPlanCodes(c.applicablePlanCodes);
    setCCampaignId(c.campaignId || "");
    setCMaxRedemptions(c.maxRedemptions ? String(c.maxRedemptions) : "");
    setCStartsAt(c.startsAt || "");
    setCExpiresAt(c.expiresAt || "");
    setCActive(c.isActive);
    setCouponModalOpen(true);
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCoupon(true);
    try {
      const numericVal =
        cType === "FLAT_PAISE" ? Math.round(Number(cValue || 0) * 100) : Number(cValue || 0);
      const isEdit = Boolean(editingCouponId);
      const res = await fetch("/api/platform/coupons", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { id: editingCouponId } : { code: cCode.trim().toUpperCase() }),
          title: cTitle.trim(),
          description: cDescription.trim() || null,
          discountType: cType,
          discountValue: numericVal,
          applicablePlanCodes: cPlanCodes,
          campaignId: cCampaignId || null,
          maxRedemptions: cMaxRedemptions ? Number(cMaxRedemptions) : null,
          startsAt: cStartsAt || null,
          expiresAt: cExpiresAt || null,
          isActive: cActive,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Unable to save coupon.");
      }
      setCouponModalOpen(false);
      onToast(
        "success",
        isEdit
          ? `Updated coupon ${json.coupon.code} & synced linked plans.`
          : `Created coupon ${json.coupon.code} & linked with plans.`,
      );
      await onReload();
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Failed to save coupon.");
    } finally {
      setSavingCoupon(false);
    }
  };

  const handleToggleCoupon = async (c: PlatformCouponRecord) => {
    const res = await fetch("/api/platform/coupons", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: c.id, isActive: !c.isActive }),
    });
    if (res.ok) {
      onToast("success", `${c.code} marked ${c.isActive ? "Inactive" : "Active"}.`);
      await onReload();
    }
  };

  const handleDeleteCoupon = async (id: string) => {
    const res = await fetch(`/api/platform/coupons?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      onToast("success", "Coupon deleted.");
      await onReload();
    }
  };

  // Open Campaign Modals
  const openCreateCampaignModal = () => {
    setEditingCampaignId(null);
    setCmName("");
    setCmSlug("");
    setCmType("SEASONAL");
    setCmHeadline("");
    setCmDescription("");
    setCmDiscountType("PERCENT");
    setCmDiscountValue("25");
    setCmPromoCode("");
    setCmPlanCodes([]);
    setCmStartsAt("");
    setCmEndsAt("");
    setCmShowBanner(true);
    setCmIsActive(true);
    setCmAutoCoupon(true);
    setCampaignModalOpen(true);
  };

  const openEditCampaignModal = (cm: PlatformCampaignRecord) => {
    setEditingCampaignId(cm.id);
    setCmName(cm.name);
    setCmSlug(cm.slug);
    setCmType(cm.campaignType);
    setCmHeadline(cm.offerHeadline);
    setCmDescription(cm.description || "");
    setCmDiscountType(cm.discountType);
    setCmDiscountValue(
      cm.discountType === "FLAT_PAISE"
        ? String(Math.round(cm.discountValue / 100))
        : String(cm.discountValue),
    );
    setCmPromoCode(cm.promoCode || "");
    setCmPlanCodes(cm.applicablePlanCodes);
    setCmStartsAt(cm.startsAt || "");
    setCmEndsAt(cm.endsAt || "");
    setCmShowBanner(cm.showBannerOnWebsite);
    setCmIsActive(cm.isActive);
    setCmAutoCoupon(false);
    setCampaignModalOpen(true);
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCampaign(true);
    try {
      const numericDiscount =
        cmDiscountType === "FLAT_PAISE"
          ? Math.round(Number(cmDiscountValue || 0) * 100)
          : Number(cmDiscountValue || 0);
      const isEdit = Boolean(editingCampaignId);
      const finalSlug = (cmSlug.trim() || slugifyCampaignName(cmName)).toLowerCase();
      const res = await fetch("/api/platform/campaigns", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { id: editingCampaignId } : { slug: finalSlug, autoCreateCoupon: cmAutoCoupon }),
          name: cmName.trim(),
          campaignType: cmType,
          offerHeadline: cmHeadline.trim(),
          description: cmDescription.trim() || null,
          discountType: cmDiscountType,
          discountValue: numericDiscount,
          promoCode: cmPromoCode.trim().toUpperCase() || null,
          applicablePlanCodes: cmPlanCodes,
          startsAt: cmStartsAt || null,
          endsAt: cmEndsAt || null,
          showBannerOnWebsite: cmShowBanner,
          isActive: cmIsActive,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Unable to save campaign.");
      }
      setCampaignModalOpen(false);
      onToast(
        "success",
        isEdit
          ? `Campaign "${json.campaign.name}" updated & synced to website.`
          : `Campaign "${json.campaign.name}" launched!`,
      );
      await onReload();
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Failed to save campaign.");
    } finally {
      setSavingCampaign(false);
    }
  };

  const handleToggleCampaignBanner = async (cm: PlatformCampaignRecord) => {
    const res = await fetch("/api/platform/campaigns", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: cm.id, showBannerOnWebsite: !cm.showBannerOnWebsite }),
    });
    if (res.ok) {
      onToast(
        "success",
        cm.showBannerOnWebsite
          ? `Hidden "${cm.name}" banner from website.`
          : `Published "${cm.name}" banner live on website pricing & signup.`,
      );
      await onReload();
    }
  };

  const handleToggleCampaignActive = async (cm: PlatformCampaignRecord) => {
    const res = await fetch("/api/platform/campaigns", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: cm.id, isActive: !cm.isActive }),
    });
    if (res.ok) {
      onToast("success", `Campaign "${cm.name}" ${cm.isActive ? "paused" : "activated"}.`);
      await onReload();
    }
  };

  const handleDeleteCampaign = async (id: string) => {
    const res = await fetch(`/api/platform/campaigns?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      onToast("success", "Campaign removed.");
      await onReload();
    }
  };

  const handleRedemptionStatus = async (
    item: PlatformCouponRedemptionRecord,
    nextStatus: PlatformCouponRedemptionStatus,
  ) => {
    const res = await fetch("/api/platform/coupon-redemptions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, status: nextStatus }),
    });
    if (res.ok) {
      onToast("success", `${item.redemptionCode} marked ${nextStatus}.`);
      await onReload();
    }
  };

  const togglePlanSelection = (
    code: string,
    selected: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
  ) => {
    const norm = code.toLowerCase();
    setter((prev) =>
      prev.includes(norm) ? prev.filter((item) => item !== norm) : [...selected, norm],
    );
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation bar matching screenshot 1/2/3 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Coupons and Offers sections"
          className="inline-flex flex-wrap items-center gap-1.5 rounded-[14px] border border-[#F7F9FC] bg-white/95 p-1.5 dark:border-[#1E293B] dark:bg-[#0F172A]/95"
        >
          <button
            type="button"
            role="tab"
            aria-selected={innerTab === "coupons"}
            onClick={() => onChangeInnerTab("coupons")}
            className={`inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
              innerTab === "coupons"
                ? "bg-gradient-to-r from-[#1FA2FF] to-[#7A38E5] text-white shadow-[0_6px_14px_rgba(122,56,229,0.28)]"
                : "text-[#475569] hover:bg-[#F3EFFF] dark:text-[#94A3B8] dark:hover:bg-[#1E2346]"
            }`}
          >
            <Tag className="h-3.5 w-3.5" />
            <span>Coupons</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={innerTab === "campaigns"}
            onClick={() => onChangeInnerTab("campaigns")}
            className={`inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
              innerTab === "campaigns"
                ? "bg-gradient-to-r from-[#1FA2FF] to-[#7A38E5] text-white shadow-[0_6px_14px_rgba(122,56,229,0.28)]"
                : "text-[#475569] hover:bg-[#F3EFFF] dark:text-[#94A3B8] dark:hover:bg-[#1E2346]"
            }`}
          >
            <Gift className="h-3.5 w-3.5" />
            <span>Offers &amp; Campaigns</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={innerTab === "history"}
            onClick={() => onChangeInnerTab("history")}
            className={`inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
              innerTab === "history"
                ? "bg-gradient-to-r from-[#1FA2FF] to-[#7A38E5] text-white shadow-[0_6px_14px_rgba(122,56,229,0.28)]"
                : "text-[#475569] hover:bg-[#F3EFFF] dark:text-[#94A3B8] dark:hover:bg-[#1E2346]"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Redemption History</span>
          </button>
        </div>

        <div>
          {innerTab === "coupons" ? (
            <button
              type="button"
              onClick={openCreateCouponModal}
              className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white shadow-[0_6px_16px_rgba(122,56,229,0.28)] hover:opacity-95 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>+ Create Coupon</span>
            </button>
          ) : innerTab === "campaigns" ? (
            <button
              type="button"
              onClick={openCreateCampaignModal}
              className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white shadow-[0_6px_16px_rgba(122,56,229,0.28)] hover:opacity-95 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>+ Create Campaign</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                exportRowsToCsv(
                  "scholonix-redemption-report.csv",
                  [
                    "Redemption ID",
                    "School",
                    "Code Applied",
                    "Type",
                    "Plan",
                    "Discount",
                    "Order Amount (INR)",
                    "Discount Amount (INR)",
                    "Final Amount (INR)",
                    "Status",
                    "Redeemed On",
                  ],
                  filteredRedemptions.map((r) => [
                    r.redemptionCode,
                    r.schoolName,
                    r.codeApplied,
                    r.sourceType,
                    r.planName,
                    r.discountLabel,
                    (r.orderAmountPaise / 100).toFixed(2),
                    (r.discountPaise / 100).toFixed(2),
                    (r.finalAmountPaise / 100).toFixed(2),
                    r.status,
                    formatDateShort(r.redeemedAt),
                  ]),
                )
              }
              className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white shadow-[0_6px_16px_rgba(122,56,229,0.28)] hover:opacity-95 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Download Report</span>
            </button>
          )}
        </div>
      </div>

      {/* INNER TAB 1: COUPONS */}
      {innerTab === "coupons" && (
        <div className="space-y-4">
          <section className={`${CARD_SURFACE} p-4 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                <input
                  type="search"
                  value={couponSearch}
                  onChange={(e) => setCouponSearch(e.target.value)}
                  placeholder="Search coupon by code, title, or description..."
                  className={`${INPUT_CLS} pl-10`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter coupons by plan"
                  value={couponPlanFilter}
                  onChange={(e) => setCouponPlanFilter(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="ALL">Plan: All Plans</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.code}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter coupons by status"
                  value={couponStatusFilter}
                  onChange={(e) => setCouponStatusFilter(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="ALL">Status: All</option>
                  <option value="ACTIVE">Active</option>
                  <option value="SCHEDULED">Scheduled</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="EXPIRED">Expired</option>
                </select>
                <select
                  aria-label="Filter coupons by discount type"
                  value={couponTypeFilter}
                  onChange={(e) => setCouponTypeFilter(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="ALL">Type: All</option>
                  <option value="PERCENT">Percentage (%)</option>
                  <option value="FLAT_PAISE">Flat (₹)</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    exportRowsToCsv(
                      "scholonix-coupons.csv",
                      ["Code", "Title", "Discount", "Applicable Plans", "Redemptions", "Max", "Starts", "Expires", "Status"],
                      filteredCoupons.map((c) => [
                        c.code,
                        c.title,
                        c.discountType === "PERCENT"
                          ? `${c.discountValue}%`
                          : formatInrFromPaise(c.discountValue),
                        formatPlanBadges(c.applicablePlanCodes, plansByCode),
                        c.redemptionsCount,
                        c.maxRedemptions ?? "Unlimited",
                        c.startsAt || "-",
                        c.expiresAt || "-",
                        getCouponLifecycleStatus(c),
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
              <table className="w-full min-w-[940px] text-left text-xs border-collapse">
                <thead className="bg-[#F6F2FF] text-[10px] font-extrabold uppercase text-[#475569] dark:bg-[#162036] dark:text-[#94A3B8]">
                  <tr>
                    <th className="px-3 py-2.5">#</th>
                    <th className="px-3 py-2.5">Coupon Code</th>
                    <th className="px-3 py-2.5">Title / Description</th>
                    <th className="px-3 py-2.5">Discount</th>
                    <th className="px-3 py-2.5">Applicable Plans</th>
                    <th className="px-3 py-2.5">Usage</th>
                    <th className="px-3 py-2.5">Validity</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                  {filteredCoupons.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                        No coupons match the active filters. Create a coupon linked with your subscription plans.
                      </td>
                    </tr>
                  ) : (
                    filteredCoupons.map((c, idx) => {
                      const life = getCouponLifecycleStatus(c);
                      const usagePct = c.maxRedemptions
                        ? Math.min(100, Math.round((c.redemptionsCount / c.maxRedemptions) * 100))
                        : c.redemptionsCount > 0
                          ? 100
                          : 0;
                      const planNames =
                        c.applicablePlanCodes.length === 0
                          ? ["All Plans"]
                          : c.applicablePlanCodes.map(
                              (code) => plansByCode.get(code.toLowerCase())?.name || code,
                            );

                      return (
                        <tr
                          key={c.id}
                          className="hover:bg-[#F6F2FF] dark:hover:bg-[#162036]/70"
                        >
                          <td className="px-3 py-3 font-semibold text-[#64748B] dark:text-[#94A3B8]">{idx + 1}</td>
                          <td className="px-3 py-3">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-[#F6F2FF] px-2.5 py-1 font-mono text-[11px] font-black text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                              {c.code}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{c.title}</p>
                            {c.description && (
                              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] line-clamp-1">
                                {c.description}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <span className="inline-flex items-center rounded-full bg-[#F3EEFF] px-2.5 py-0.5 text-[11px] font-extrabold text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                              {c.discountType === "PERCENT"
                                ? `${c.discountValue}% Off`
                                : `${formatInrFromPaise(c.discountValue)} Off`}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap gap-1">
                              {planNames.map((pname) => (
                                <span
                                  key={pname}
                                  className="rounded-md border border-[#F7F9FC] bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-bold text-[#1E293B] dark:border-[#334155] dark:bg-[#162036] dark:text-[#E2E8F0]"
                                >
                                  {pname}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="px-3 py-3 min-w-[130px]">
                            <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                              <span>
                                {c.redemptionsCount} / {c.maxRedemptions ?? "∞"}
                              </span>
                              <span>{usagePct}%</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F7F9FC] dark:bg-[#1E293B]">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#1FA2FF] to-[#7A38E5]"
                                style={{ width: `${usagePct}%` }}
                              />
                            </div>
                          </td>
                          <td className="px-3 py-3 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3 shrink-0" />
                              {c.startsAt || "Now"} – {c.expiresAt || "No Expiry"}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <button
                              type="button"
                              onClick={() => void handleToggleCoupon(c)}
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold cursor-pointer ${
                                life === "ACTIVE"
                                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : life === "SCHEDULED"
                                    ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                                    : life === "EXPIRED"
                                      ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                      : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {life}
                            </button>
                          </td>
                          <td className="px-3 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`Copy coupon ${c.code}`}
                                onClick={() => {
                                  if (typeof navigator !== "undefined" && navigator.clipboard) {
                                    void navigator.clipboard.writeText(c.code);
                                  }
                                  onToast("success", `Copied code ${c.code}.`);
                                }}
                                className="rounded-lg border border-[#CBD5E1] p-1.5 text-[#475569] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Edit coupon ${c.code}`}
                                onClick={() => openEditCouponModal(c)}
                                className="rounded-lg border border-[#CBD5E1] p-1.5 text-[#475569] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete coupon ${c.code}`}
                                onClick={() => void handleDeleteCoupon(c.id)}
                                className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer dark:border-rose-900 dark:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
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
          </section>

          {/* Bottom 3 Analytics Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SixMonthTrendChart
              title="Redemption Trend"
              values={sixMonthSeries.map((b) => b.count)}
              labels={sixMonthSeries.map((b) => b.label)}
            />

            <section className={`${CARD_SURFACE} p-4 flex flex-col justify-between`}>
              <div className="flex items-center gap-2 mb-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <Percent className="h-3.5 w-3.5" />
                </span>
                <h4 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Discount Distribution
                </h4>
              </div>
              <div className="flex items-center gap-4">
                <div className="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-8 border-[#7A38E5]/80 dark:border-[#1FA2FF]">
                  <div className="text-center">
                    <p className="text-[11px] font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      {formatInrFromPaise(couponAnalytics.totalDiscountPaise)}
                    </p>
                    <p className="text-[9px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                      Total Discount
                    </p>
                  </div>
                </div>
                <div className="flex-1 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#475569] dark:text-[#94A3B8]">
                      Percentage Coupons
                    </span>
                    <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                      {formatInrFromPaise(couponAnalytics.percentDiscount)}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#475569] dark:text-[#94A3B8]">
                      Flat / Offer Savings
                    </span>
                    <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                      {formatInrFromPaise(couponAnalytics.flatDiscount)}
                    </strong>
                  </div>
                </div>
              </div>
            </section>

            <section className={`${CARD_SURFACE} p-4`}>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    <Trophy className="h-3.5 w-3.5" />
                  </span>
                  <h4 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Top Performing Coupons
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => onChangeInnerTab("history")}
                  className="text-[11px] font-bold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#D8C8FE]"
                >
                  View History &rarr;
                </button>
              </div>
              <div className="space-y-2 text-xs">
                {couponAnalytics.topCoupons.length === 0 ? (
                  <p className="py-4 text-center text-[11px] text-[#64748B] dark:text-[#94A3B8]">No redemptions recorded yet.</p>
                ) : (
                  couponAnalytics.topCoupons.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-xl bg-[#F6F2FF] px-3 py-2 dark:bg-[#162036]"
                    >
                      <span className="rounded bg-[#F6F2FF] px-2 py-0.5 font-mono text-[11px] font-black text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                        {c.code}
                      </span>
                      <span className="text-[#475569] dark:text-[#94A3B8]">
                        {c.redemptionsCount} uses
                      </span>
                      <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                        {formatInrFromPaise(c.totalDiscountPaise)}
                      </strong>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* INNER TAB 2: OFFERS & CAMPAIGNS */}
      {innerTab === "campaigns" && (
        <div className="space-y-4">
          <section className={`${CARD_SURFACE} p-4 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                <input
                  type="search"
                  value={campaignSearch}
                  onChange={(e) => setCampaignSearch(e.target.value)}
                  placeholder="Search campaign by name, offer, or promo code..."
                  className={`${INPUT_CLS} pl-10`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter campaigns by type"
                  value={campaignTypeFilter}
                  onChange={(e) => setCampaignTypeFilter(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="ALL">Type: All Types</option>
                  {Object.entries(CAMPAIGN_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter campaigns by status"
                  value={campaignStatusFilter}
                  onChange={(e) => setCampaignStatusFilter(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="ALL">Status: All</option>
                  <option value="ACTIVE">Active</option>
                  <option value="SCHEDULED">Scheduled</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="PAUSED">Paused</option>
                </select>
                <select
                  aria-label="Filter campaigns by plan"
                  value={campaignPlanFilter}
                  onChange={(e) => setCampaignPlanFilter(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="ALL">Plan: All Plans</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.code}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    exportRowsToCsv(
                      "scholonix-campaigns.csv",
                      ["Campaign Name", "Type", "Headline", "Promo Code", "Target Plans", "Participation", "Revenue Impact (INR)", "Status"],
                      filteredCampaigns.map((cm) => [
                        cm.name,
                        CAMPAIGN_TYPE_LABELS[cm.campaignType],
                        cm.offerHeadline,
                        cm.promoCode || "-",
                        formatPlanBadges(cm.applicablePlanCodes, plansByCode),
                        cm.participationCount,
                        (cm.revenueImpactPaise / 100).toFixed(2),
                        getCampaignLifecycleStatus(cm),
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
              <table className="w-full min-w-[980px] text-left text-xs border-collapse">
                <thead className="bg-[#F6F2FF] text-[10px] font-extrabold uppercase text-[#475569] dark:bg-[#162036] dark:text-[#94A3B8]">
                  <tr>
                    <th className="px-3 py-2.5">#</th>
                    <th className="px-3 py-2.5">Campaign Name</th>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5">Offer Details</th>
                    <th className="px-3 py-2.5">Target Plans</th>
                    <th className="px-3 py-2.5">Duration</th>
                    <th className="px-3 py-2.5">Participation</th>
                    <th className="px-3 py-2.5">Revenue Impact</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                  {filteredCampaigns.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                        No promotional campaigns yet. Launch a campaign to show live offer banners on your website pricing page.
                      </td>
                    </tr>
                  ) : (
                    filteredCampaigns.map((cm, idx) => {
                      const life = getCampaignLifecycleStatus(cm);
                      const planNames =
                        cm.applicablePlanCodes.length === 0
                          ? ["All Plans"]
                          : cm.applicablePlanCodes.map(
                              (code) => plansByCode.get(code.toLowerCase())?.name || code,
                            );

                      return (
                        <tr
                          key={cm.id}
                          className="hover:bg-[#F6F2FF] dark:hover:bg-[#162036]/70"
                        >
                          <td className="px-3 py-3 font-semibold text-[#64748B] dark:text-[#94A3B8]">{idx + 1}</td>
                          <td className="px-3 py-3">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-[#F6F2FF] px-2.5 py-1 text-[11px] font-extrabold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                              {cm.name}
                            </span>
                          </td>
                          <td className="px-3 py-3 font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                            {CAMPAIGN_TYPE_LABELS[cm.campaignType]}
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              {cm.offerHeadline}
                            </p>
                            {cm.promoCode && (
                              <span className="mt-0.5 inline-flex items-center gap-1 rounded bg-[#F3EEFF] px-1.5 py-0.5 font-mono text-[10px] font-black text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                                Code: {cm.promoCode}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap gap-1">
                              {planNames.map((pname) => (
                                <span
                                  key={pname}
                                  className="rounded-md bg-[#F3EEFF] px-2 py-0.5 text-[10px] font-bold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]"
                                >
                                  {pname}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                            {cm.startsAt || "Now"} – {cm.endsAt || "Ongoing"}
                          </td>
                          <td className="px-3 py-3 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                            {cm.participationCount}
                          </td>
                          <td className="px-3 py-3 font-extrabold text-emerald-600 dark:text-emerald-400">
                            {formatInrFromPaise(cm.revenueImpactPaise)}
                          </td>
                          <td className="px-3 py-3">
                            <button
                              type="button"
                              onClick={() => void handleToggleCampaignActive(cm)}
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold cursor-pointer ${
                                life === "ACTIVE"
                                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : life === "SCHEDULED"
                                    ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                                    : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {life}
                            </button>
                          </td>
                          <td className="px-3 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                title={
                                  cm.showBannerOnWebsite
                                    ? "Banner Live on Website"
                                    : "Banner Hidden from Website"
                                }
                                aria-label={`Toggle website banner for ${cm.name}`}
                                onClick={() => void handleToggleCampaignBanner(cm)}
                                className={`rounded-lg border p-1.5 cursor-pointer ${
                                  cm.showBannerOnWebsite
                                    ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                                    : "border-[#CBD5E1] text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]"
                                }`}
                              >
                                <Globe className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Edit campaign ${cm.name}`}
                                onClick={() => openEditCampaignModal(cm)}
                                className="rounded-lg border border-[#CBD5E1] p-1.5 text-[#475569] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete campaign ${cm.name}`}
                                onClick={() => void handleDeleteCampaign(cm.id)}
                                className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer dark:border-rose-900 dark:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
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
          </section>

          {/* Bottom 3 Analytics Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SixMonthTrendChart
              title="Campaign Performance"
              values={sixMonthSeries.map((b) => b.campaignsCount)}
              labels={sixMonthSeries.map((b) => b.label)}
            />

            <section className={`${CARD_SURFACE} p-4`}>
              <div className="flex items-center gap-2 mb-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <Activity className="h-3.5 w-3.5" />
                </span>
                <h4 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Campaign Metrics
                </h4>
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-[#F6F2FF] p-3 dark:bg-[#162036]">
                  <p className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    {campaignAnalytics.totalParticipation}
                  </p>
                  <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Total Participation
                  </p>
                </div>
                <div className="rounded-xl bg-[#F6F2FF] p-3 dark:bg-[#162036]">
                  <p className="text-base font-black text-emerald-600 dark:text-emerald-400">
                    {formatInrFromPaise(campaignAnalytics.totalRevenue)}
                  </p>
                  <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Revenue Impact
                  </p>
                </div>
                <div className="rounded-xl bg-[#F6F2FF] p-3 dark:bg-[#162036]">
                  <p className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    {formatInrFromPaise(campaignAnalytics.avgDiscount)}
                  </p>
                  <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Avg. Discount Saved
                  </p>
                </div>
                <div className="rounded-xl bg-[#F6F2FF] p-3 dark:bg-[#162036]">
                  <p className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    {formatInrFromPaise(campaignAnalytics.avgOrder)}
                  </p>
                  <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Avg. Order Value
                  </p>
                </div>
              </div>
            </section>

            <section className={`${CARD_SURFACE} p-4`}>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    <Megaphone className="h-3.5 w-3.5" />
                  </span>
                  <h4 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Top Performing Campaigns
                  </h4>
                </div>
              </div>
              <div className="space-y-2 text-xs">
                {campaignAnalytics.topCampaigns.length === 0 ? (
                  <p className="py-4 text-center text-[11px] text-[#64748B] dark:text-[#94A3B8]">No campaigns created yet.</p>
                ) : (
                  campaignAnalytics.topCampaigns.map((cm, idx) => (
                    <div
                      key={cm.id}
                      className="flex items-center justify-between rounded-xl bg-[#F6F2FF] px-3 py-2 dark:bg-[#162036]"
                    >
                      <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {idx + 1}. {cm.name}
                      </span>
                      <span className="text-[#64748B] dark:text-[#94A3B8]">
                        {cm.participationCount} uses
                      </span>
                      <strong className="text-[#7A38E5] dark:text-[#D8C8FE]">
                        {formatInrFromPaise(cm.revenueImpactPaise)}
                      </strong>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* INNER TAB 3: REDEMPTION HISTORY (REDEEM HISTORY) */}
      {innerTab === "history" && (
        <div className="space-y-4">
          <section className={`${CARD_SURFACE} p-4 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                <input
                  type="search"
                  value={histSearch}
                  onChange={(e) => setHistSearch(e.target.value)}
                  placeholder="Search by school, coupon code, or redemption ID..."
                  className={`${INPUT_CLS} pl-10`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter redemptions by type"
                  value={histTypeFilter}
                  onChange={(e) => setHistTypeFilter(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="ALL">Type: All Types</option>
                  <option value="OFFER">Offer</option>
                  <option value="COUPON">Coupon</option>
                </select>
                <select
                  aria-label="Filter redemptions by plan"
                  value={histPlanFilter}
                  onChange={(e) => setHistPlanFilter(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="ALL">Plan: All Plans</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.code}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter redemptions by status"
                  value={histStatusFilter}
                  onChange={(e) => setHistStatusFilter(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="ALL">Status: All</option>
                  <option value="REDEEMED">Redeemed</option>
                  <option value="PENDING">Pending</option>
                  <option value="REVERSED">Reversed</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#F7F9FC] dark:border-[#1E293B]">
              <table className="w-full min-w-[1040px] text-left text-xs border-collapse">
                <thead className="bg-[#F6F2FF] text-[10px] font-extrabold uppercase text-[#475569] dark:bg-[#162036] dark:text-[#94A3B8]">
                  <tr>
                    <th className="px-3 py-2.5">#</th>
                    <th className="px-3 py-2.5">Redemption ID</th>
                    <th className="px-3 py-2.5">School / Organization</th>
                    <th className="px-3 py-2.5">Coupon / Offer</th>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5">Plan</th>
                    <th className="px-3 py-2.5">Discount</th>
                    <th className="px-3 py-2.5">Order Amount</th>
                    <th className="px-3 py-2.5">Discount Amount</th>
                    <th className="px-3 py-2.5">Final Amount</th>
                    <th className="px-3 py-2.5">Redeemed On</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                  {filteredRedemptions.length === 0 ? (
                    <tr>
                      <td colSpan={13} className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                        No coupon or campaign redemptions recorded yet. When schools sign up with an offer code, records appear here automatically.
                      </td>
                    </tr>
                  ) : (
                    filteredRedemptions.map((r, idx) => (
                      <tr
                        key={r.id}
                        className="hover:bg-[#F6F2FF] dark:hover:bg-[#162036]/70"
                      >
                        <td className="px-3 py-3 font-semibold text-[#64748B]">{idx + 1}</td>
                        <td className="px-3 py-3 font-mono text-[11px] font-extrabold text-[#7A38E5] dark:text-[#D8C8FE]">
                          {r.redemptionCode}
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                            {r.schoolName}
                          </p>
                          {r.schoolDomain && (
                            <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                              {r.schoolDomain}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <span className="rounded bg-[#F6F2FF] px-2 py-0.5 font-mono text-[11px] font-black text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                            {r.codeApplied}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F3EEFF] px-2 py-0.5 text-[10px] font-bold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                            {r.sourceType === "OFFER" ? "Offer" : "Coupon"}
                          </span>
                        </td>
                        <td className="px-3 py-3 font-bold">{r.planName}</td>
                        <td className="px-3 py-3 font-bold text-[#7A38E5] dark:text-[#D8C8FE]">
                          {r.discountLabel}
                        </td>
                        <td className="px-3 py-3">{formatInrFromPaise(r.orderAmountPaise)}</td>
                        <td className="px-3 py-3 text-rose-600 dark:text-rose-400">
                          -{formatInrFromPaise(r.discountPaise)}
                        </td>
                        <td className="px-3 py-3 font-black text-[#0F172A] dark:text-[#F8FAFC]">
                          {formatInrFromPaise(r.finalAmountPaise)}
                        </td>
                        <td className="px-3 py-3 text-[11px]">{formatDateShort(r.redeemedAt)}</td>
                        <td className="px-3 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                              r.status === "REDEEMED"
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : r.status === "REVERSED"
                                  ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                  : "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Inspect redemption ${r.redemptionCode}`}
                              onClick={() => setInspectRedemption(r)}
                              className="rounded-lg border border-[#CBD5E1] p-1.5 text-[#475569] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            {r.status !== "REVERSED" ? (
                              <button
                                type="button"
                                onClick={() => void handleRedemptionStatus(r, "REVERSED")}
                                className="rounded-lg border border-rose-200 px-2 py-1 text-[10px] font-bold text-rose-600 cursor-pointer dark:border-rose-900 dark:text-rose-400"
                              >
                                Reverse
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleRedemptionStatus(r, "REDEEMED")}
                                className="rounded-lg border border-emerald-200 px-2 py-1 text-[10px] font-bold text-emerald-700 cursor-pointer dark:border-emerald-900 dark:text-emerald-300"
                              >
                                Restore
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Bottom 3 Analytics Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SixMonthTrendChart
              title="Redemption Trend"
              values={sixMonthSeries.map((b) => b.count)}
              labels={sixMonthSeries.map((b) => b.label)}
            />

            <section className={`${CARD_SURFACE} p-4 flex flex-col justify-between`}>
              <div className="flex items-center gap-2 mb-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <Layers className="h-3.5 w-3.5" />
                </span>
                <h4 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Redemption by Type
                </h4>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-8 border-[#7A38E5] dark:border-[#1FA2FF]">
                  <div className="text-center">
                    <p className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      {historyAnalytics.totalCount}
                    </p>
                    <p className="text-[9px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                      Redemptions
                    </p>
                  </div>
                </div>
                <div className="flex-1 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#475569] dark:text-[#94A3B8]">Offers</span>
                    <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                      {historyAnalytics.offersCount}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#475569] dark:text-[#94A3B8]">Coupons</span>
                    <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                      {historyAnalytics.couponsCount}
                    </strong>
                  </div>
                </div>
              </div>
            </section>

            <section className={`${CARD_SURFACE} p-4`}>
              <div className="flex items-center gap-2 mb-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <Trophy className="h-3.5 w-3.5" />
                </span>
                <h4 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Top Redeemed Codes
                </h4>
              </div>
              <div className="space-y-2 text-xs">
                {historyAnalytics.topCodes.length === 0 ? (
                  <p className="py-4 text-center text-[11px] text-[#64748B] dark:text-[#94A3B8]">No codes redeemed yet.</p>
                ) : (
                  historyAnalytics.topCodes.map((row, idx) => (
                    <div
                      key={row.code}
                      className="flex items-center justify-between rounded-xl bg-[#F6F2FF] px-3 py-2 dark:bg-[#162036]"
                    >
                      <span className="font-mono text-[11px] font-black text-[#4666E5] dark:text-[#D8C8FE]">
                        {idx + 1}. {row.code}
                      </span>
                      <span className="text-[#64748B] dark:text-[#94A3B8]">{row.count} uses</span>
                      <strong className="text-[#0F172A] dark:text-[#F8FAFC]">{row.sharePct}%</strong>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT COUPON LINKED WITH PLANS */}
      {couponModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingCouponId ? "Edit promotional coupon" : "Create promotional coupon"}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F7F9FC] pb-3 dark:border-[#1E293B]">
              <div>
                <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {editingCouponId ? `Edit Coupon ${cCode}` : "Create Promotional Coupon"}
                </h3>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Link coupon codes directly to subscription plans for live website validation.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close coupon modal"
                onClick={() => setCouponModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] cursor-pointer dark:border-[#334155]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCoupon} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Coupon Code *</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingCouponId)}
                    value={cCode}
                    onChange={(e) => setCCode(e.target.value.toUpperCase())}
                    placeholder="LAUNCH20"
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Offer Title *</label>
                  <input
                    type="text"
                    required
                    value={cTitle}
                    onChange={(e) => setCTitle(e.target.value)}
                    placeholder="Welcome Discount 20% Off"
                    className={INPUT_CLS}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold">Description</label>
                <input
                  type="text"
                  value={cDescription}
                  onChange={(e) => setCDescription(e.target.value)}
                  placeholder="20% off first subscription cycle"
                  className={INPUT_CLS}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Discount Type</label>
                  <select
                    value={cType}
                    onChange={(e) => setCType(e.target.value as PlatformCouponDiscountType)}
                    className={`${SELECT_CLS} w-full`}
                  >
                    <option value="PERCENT">Percentage (%)</option>
                    <option value="FLAT_PAISE">Flat Amount (₹)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Value *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={cValue}
                    onChange={(e) => setCValue(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
              </div>

              {/* Applicable Plans Linked Selector */}
              <div className="rounded-xl border border-[#F7F9FC] bg-[#F6F2FF] p-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Applicable Subscription Plans
                  </span>
                  <button
                    type="button"
                    onClick={() => setCPlanCodes([])}
                    className="text-[10px] font-bold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#D8C8FE]"
                  >
                    {cPlanCodes.length === 0 ? "All Plans Selected" : "Reset to All Plans"}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {plans.map((p) => {
                    const checked = cPlanCodes.includes(p.code.toLowerCase());
                    return (
                      <label
                        key={p.id}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                          checked
                            ? "border-[#7A38E5] bg-[#F6F2FF] text-[#4666E5] dark:border-[#1FA2FF] dark:bg-[#1D1538] dark:text-[#D8C8FE]"
                            : "border-[#CBD5E1] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#94A3B8]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePlanSelection(p.code, cPlanCodes, setCPlanCodes)}
                          className="h-3.5 w-3.5 accent-[#7A38E5]"
                        />
                        <span>{p.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Max Uses</label>
                  <input
                    type="number"
                    min={1}
                    value={cMaxRedemptions}
                    onChange={(e) => setCMaxRedemptions(e.target.value)}
                    placeholder="Unlimited"
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Starts On</label>
                  <input
                    type="date"
                    value={cStartsAt}
                    onChange={(e) => setCStartsAt(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Expires On</label>
                  <input
                    type="date"
                    value={cExpiresAt}
                    onChange={(e) => setCExpiresAt(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
              </div>

              {campaigns.length > 0 && (
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Link to Campaign (Optional)</label>
                  <select
                    value={cCampaignId}
                    onChange={(e) => setCCampaignId(e.target.value)}
                    className={`${SELECT_CLS} w-full`}
                  >
                    <option value="">Standalone Coupon (No Campaign)</option>
                    {campaigns.map((cm) => (
                      <option key={cm.id} value={cm.id}>
                        {cm.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={cActive}
                  onChange={(e) => setCActive(e.target.checked)}
                  className="h-4 w-4 accent-[#7A38E5]"
                />
                <span>Coupon is Active</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCouponModalOpen(false)}
                  className="rounded-[10px] border border-[#CBD5E1] px-4 py-2 text-xs font-bold cursor-pointer dark:border-[#334155]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCoupon}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#1FA2FF] to-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  {savingCoupon && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingCouponId ? "Save Changes" : "Save Coupon"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT OFFER CAMPAIGN */}
      {campaignModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingCampaignId ? "Edit promotional campaign" : "Create promotional campaign"}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F7F9FC] pb-3 dark:border-[#1E293B]">
              <div>
                <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {editingCampaignId ? `Edit Campaign: ${cmName}` : "Create Promotional Campaign"}
                </h3>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Publish live offer banners synced directly to your website pricing &amp; registration pages.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close campaign modal"
                onClick={() => setCampaignModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] cursor-pointer dark:border-[#334155]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCampaign} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Campaign Name *</label>
                  <input
                    type="text"
                    required
                    value={cmName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCmName(val);
                      if (!editingCampaignId) setCmSlug(slugifyCampaignName(val));
                    }}
                    placeholder="Back to School Offer"
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Campaign Type *</label>
                  <select
                    value={cmType}
                    onChange={(e) => setCmType(e.target.value as PlatformCampaignType)}
                    className={`${SELECT_CLS} w-full`}
                  >
                    {Object.entries(CAMPAIGN_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold">Offer Headline (Website Banner) *</label>
                <input
                  type="text"
                  required
                  value={cmHeadline}
                  onChange={(e) => setCmHeadline(e.target.value)}
                  placeholder="Flat 25% off on Professional & Business annual plans!"
                  className={INPUT_CLS}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Discount Type</label>
                  <select
                    value={cmDiscountType}
                    onChange={(e) =>
                      setCmDiscountType(e.target.value as PlatformCouponDiscountType)
                    }
                    className={`${SELECT_CLS} w-full`}
                  >
                    <option value="PERCENT">Percentage (%)</option>
                    <option value="FLAT_PAISE">Flat (₹)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Discount Value *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={cmDiscountValue}
                    onChange={(e) => setCmDiscountValue(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Promo Code</label>
                  <input
                    type="text"
                    value={cmPromoCode}
                    onChange={(e) => setCmPromoCode(e.target.value.toUpperCase())}
                    placeholder="SCHOOL25"
                    className={INPUT_CLS}
                  />
                </div>
              </div>

              {/* Target Plans Selector */}
              <div className="rounded-xl border border-[#F7F9FC] bg-[#F6F2FF] p-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Target Subscription Plans
                  </span>
                  <button
                    type="button"
                    onClick={() => setCmPlanCodes([])}
                    className="text-[10px] font-bold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#D8C8FE]"
                  >
                    {cmPlanCodes.length === 0 ? "All Plans Selected" : "Reset to All Plans"}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {plans.map((p) => {
                    const checked = cmPlanCodes.includes(p.code.toLowerCase());
                    return (
                      <label
                        key={p.id}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                          checked
                            ? "border-[#7A38E5] bg-[#F6F2FF] text-[#4666E5] dark:border-[#1FA2FF] dark:bg-[#1D1538] dark:text-[#D8C8FE]"
                            : "border-[#CBD5E1] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#94A3B8]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePlanSelection(p.code, cmPlanCodes, setCmPlanCodes)}
                          className="h-3.5 w-3.5 accent-[#7A38E5]"
                        />
                        <span>{p.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Start Date</label>
                  <input
                    type="date"
                    value={cmStartsAt}
                    onChange={(e) => setCmStartsAt(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">End Date</label>
                  <input
                    type="date"
                    value={cmEndsAt}
                    onChange={(e) => setCmEndsAt(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cmShowBanner}
                    onChange={(e) => setCmShowBanner(e.target.checked)}
                    className="h-4 w-4 accent-[#7A38E5]"
                  />
                  <span>Publish promotional banner live on Website (/pricing &amp; /register)</span>
                </label>
                {!editingCampaignId && cmPromoCode.trim() && (
                  <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cmAutoCoupon}
                      onChange={(e) => setCmAutoCoupon(e.target.checked)}
                      className="h-4 w-4 accent-[#7A38E5]"
                    />
                    <span>Auto-create redeemable coupon {cmPromoCode.trim()} linked to this campaign</span>
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCampaignModalOpen(false)}
                  className="rounded-[10px] border border-[#CBD5E1] px-4 py-2 text-xs font-bold cursor-pointer dark:border-[#334155]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCampaign}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#1FA2FF] to-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  {savingCampaign && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingCampaignId ? "Update Campaign" : "Launch Campaign"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: INSPECT REDEMPTION RECORD */}
      {inspectRedemption && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Inspect coupon redemption"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F7F9FC] pb-3 dark:border-[#1E293B]">
              <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Redemption {inspectRedemption.redemptionCode}
              </h3>
              <button
                type="button"
                aria-label="Close redemption details"
                onClick={() => setInspectRedemption(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] cursor-pointer dark:border-[#334155]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-[#64748B]">School / Organization</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {inspectRedemption.schoolName}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B]">Applied Code</dt>
                <dd className="font-mono font-black text-[#7A38E5] dark:text-[#D8C8FE]">
                  {inspectRedemption.codeApplied} ({inspectRedemption.sourceType})
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Subscription Plan</dt>
                <dd className="font-bold">
                  {inspectRedemption.planName} ({inspectRedemption.billingCycle})
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Order Amount</dt>
                <dd>{formatInrFromPaise(inspectRedemption.orderAmountPaise)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B]">Discount Given ({inspectRedemption.discountLabel})</dt>
                <dd className="font-bold text-rose-600 dark:text-rose-400">
                  -{formatInrFromPaise(inspectRedemption.discountPaise)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-[#F7F9FC] pt-2 dark:border-[#1E293B]">
                <dt className="font-extrabold">Final Amount</dt>
                <dd className="font-black text-emerald-600 dark:text-emerald-400">
                  {formatInrFromPaise(inspectRedemption.finalAmountPaise)}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
