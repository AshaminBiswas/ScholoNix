"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";

interface PlanOption {
  id: string;
  code: string;
  name: string;
  tagline: string;
  basePlanTier: string;
  monthlyPaise: number;
  yearlyPaise: number;
  isCustomPricing: boolean;
  badgeText: string | null;
  features: string[];
}

interface BillingOverviewData {
  school?: {
    plan?: string;
    planCode?: string | null;
    subscriptionStatus?: string;
  };
  invoices?: Array<{
    id: string;
    invoiceNumber?: string;
    amountPaise: number;
    status: string;
    billingCycle?: string;
    paymentMode?: string | null;
    paymentReference?: string | null;
    dueDate?: string;
  }>;
}

interface CheckoutState {
  invoiceId: string;
  planCode: string;
  planName: string;
  orderId: string;
  amountPaise: number;
  amountRupees: number;
  upiUri: string;
  qrImage: string;
  intentLinks: {
    generic: string;
    phonepe: string;
    gpay: string;
    paytm: string;
    bhim: string;
  };
  pspProvider: string;
  pspPaymentUrl?: string;
  vpa: string;
  merchantName: string;
}

export function UpiPayBillingPanel() {
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [overview, setOverview] = useState<BillingOverviewData | null>(null);
  const [pspInfo, setPspInfo] = useState<{
    vpa: string;
    merchantName: string;
    pspProvider: string;
    hasLivePspCredentials: boolean;
  } | null>(null);

  const [selectedPlanCode, setSelectedPlanCode] = useState("test-1-inr");
  const [billingCycle, setBillingCycle] = useState<"MONTHLY" | "ANNUAL">("MONTHLY");
  const [creating, setCreating] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [checkout, setCheckout] = useState<CheckoutState | null>(null);
  const [utrReference, setUtrReference] = useState("");
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/school/billing/upipay");
      const json = await res.json();
      if (res.ok && json.success) {
        setPlans(json.plans || []);
        setOverview(json.overview || null);
        setPspInfo(json.upipay || null);
      }
    } catch {
      setBanner({ ok: false, text: "Unable to load UPIPay billing options." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleStartCheckout = async () => {
    setCreating(true);
    setBanner(null);
    try {
      const res = await fetch("/api/school/billing/upipay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_CHECKOUT",
          planCode: selectedPlanCode,
          billingCycle,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBanner({ ok: false, text: json?.error?.message || json?.error || "Failed to generate UPIPay QR." });
        return;
      }
      setCheckout({
        invoiceId: json.invoice.id,
        planCode: json.plan.code,
        planName: json.plan.name,
        ...json.checkout,
      });
      setUtrReference("");
      setBanner({
        ok: true,
        text: `UPIPay order ${json.checkout.orderId} created for ₹${json.checkout.amountRupees}. Scan the QR or use any UPI app.`,
      });
    } catch {
      setBanner({ ok: false, text: "Network error generating UPIPay checkout." });
    } finally {
      setCreating(false);
    }
  };

  const handleVerifyPayment = async () => {
    if (!checkout) return;
    setVerifying(true);
    setBanner(null);
    try {
      const res = await fetch("/api/school/billing/upipay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "VERIFY_PAYMENT",
          orderId: checkout.orderId,
          invoiceId: checkout.invoiceId,
          planCode: checkout.planCode,
          utrReference: utrReference.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({
          ok: false,
          text: json?.message || json?.error?.message || json?.error || "Payment not verified yet.",
        });
        return;
      }
      setBanner({
        ok: true,
        text: `Payment verified! Plan "${json.activatedPlan}" is now active.`,
      });
      setCheckout(null);
      await loadData();
    } catch {
      setBanner({ ok: false, text: "Network error verifying UPIPay transaction." });
    } finally {
      setVerifying(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F172A]">
        <Loader2 className="h-5 w-5 animate-spin text-[#7A38E5]" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Summary */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white/95 p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <QrCode className="h-4 w-4 text-[#7A38E5] dark:text-[#38BDF8]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Subscription &amp; UPIPay Zero-Commission Gateway
              </h2>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                0% MDR Fee
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
              Active Plan:{" "}
              <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                {overview?.school?.planCode || overview?.school?.plan || "ESSENTIAL"}
              </strong>{" "}
              · Status:{" "}
              <strong className="text-emerald-600 dark:text-emerald-400">
                {overview?.school?.subscriptionStatus || "ACTIVE"}
              </strong>{" "}
              · Merchant VPA:{" "}
              <code className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[11px] dark:bg-[#1E293B]">
                {pspInfo?.vpa || "scholonix@upi"}
              </code>
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        {banner && (
          <div
            className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
              banner.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
            }`}
          >
            {banner.text}
          </div>
        )}
      </section>

      {/* Plan Selection */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white/95 p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
            Select Subscription Plan (Includes ₹1 Test Plan)
          </h3>
          <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 dark:border-[#334155] dark:bg-[#0B1222]">
            {(["MONTHLY", "ANNUAL"] as const).map((cycle) => (
              <button
                key={cycle}
                type="button"
                onClick={() => setBillingCycle(cycle)}
                className={`rounded-lg px-3 py-1 text-[11px] font-bold ${
                  billingCycle === cycle
                    ? "bg-[#7A38E5] text-white"
                    : "text-[#475569] dark:text-[#94A3B8]"
                }`}
              >
                {cycle === "MONTHLY" ? "Monthly" : "Annual"}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 lg:grid-cols-5">
          {plans
            .filter((p) => !p.isCustomPricing)
            .map((plan) => {
              const selected = selectedPlanCode === plan.code;
              const pricePaise =
                billingCycle === "ANNUAL" ? plan.yearlyPaise : plan.monthlyPaise;
              const isTestPlan = plan.code === "test-1-inr";
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlanCode(plan.code)}
                  className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition ${
                    selected
                      ? "border-[#7A38E5] bg-[#F6F2FF] ring-2 ring-[#7A38E5]/20 dark:border-[#38BDF8] dark:bg-[#131C3A]"
                      : "border-[#E2E8F0] bg-white hover:border-[#7A38E5]/50 dark:border-[#1E293B] dark:bg-[#0B1222]"
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      {plan.name}
                    </span>
                    {isTestPlan && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[9.5px] font-extrabold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        <Sparkles className="h-2.5 w-2.5" />
                        Test
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-lg font-black text-[#7A38E5] dark:text-[#38BDF8]">
                    ₹{Math.round(pricePaise / 100).toLocaleString("en-IN")}
                    <span className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      /{billingCycle === "ANNUAL" ? "yr" : "mo"}
                    </span>
                  </p>
                  <p className="mt-1 line-clamp-2 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    {plan.tagline}
                  </p>
                </button>
              );
            })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2 text-xs text-[#475569] dark:text-[#94A3B8]">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>Direct NPCI UPI settlement · ₹0 gateway commission</span>
          </div>
          <button
            type="button"
            disabled={creating}
            onClick={() => void handleStartCheckout()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
          >
            {creating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <QrCode className="h-4 w-4" />
            )}
            <span>
              {creating ? "Generating QR..." : "Pay with UPIPay (Generate QR)"}
            </span>
          </button>
        </div>
      </section>

      {/* Active UPIPay QR & Deep Link Checkout */}
      {checkout && (
        <section className="rounded-2xl border border-[#7A38E5]/40 bg-[#F9FAFE] p-4 shadow-xs dark:border-[#38BDF8]/40 dark:bg-[#0B1222]">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-[220px_1fr]">
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F172A]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={checkout.qrImage}
                alt={`UPIPay QR for ${checkout.orderId}`}
                className="h-44 w-44 rounded-lg bg-white p-1"
              />
              <span className="mt-2 text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Scan &amp; Pay ₹{checkout.amountRupees}
              </span>
              <span className="text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Order: {checkout.orderId}
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <h4 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {checkout.planName} — ₹{checkout.amountRupees.toFixed(2)} (Locked Amount)
                </h4>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                  Pay to <strong>{checkout.merchantName}</strong> ({checkout.vpa}) via any UPI app:
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {[
                  { label: "GPay", href: checkout.intentLinks.gpay },
                  { label: "PhonePe", href: checkout.intentLinks.phonepe },
                  { label: "Paytm", href: checkout.intentLinks.paytm },
                  { label: "BHIM / Any UPI", href: checkout.intentLinks.generic },
                ].map((app) => (
                  <a
                    key={app.label}
                    href={app.href}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    <Smartphone className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#38BDF8]" />
                    <span>{app.label}</span>
                  </a>
                ))}
                {checkout.pspPaymentUrl && (
                  <a
                    href={checkout.pspPaymentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-3 py-1.5 text-xs font-bold text-white"
                  >
                    <span>Open PSP Checkout</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <input
                  type="text"
                  value={utrReference}
                  onChange={(e) => setUtrReference(e.target.value)}
                  placeholder="Enter 12-digit UPI UTR / Ref No. (after paying)"
                  aria-label="UPI UTR Transaction Reference"
                  className="min-w-[240px] flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                />
                <button
                  type="button"
                  disabled={verifying}
                  onClick={() => void handleVerifyPayment()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {verifying ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>{verifying ? "Verifying..." : "Verify & Activate Plan"}</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Recent Invoices */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white/95 p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
          Recent Subscription Invoices ({overview?.invoices?.length ?? 0})
        </h3>
        <div className="mt-3 space-y-2">
          {(overview?.invoices ?? []).slice(0, 6).map((inv) => (
            <div
              key={inv.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
            >
              <div>
                <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {inv.invoiceNumber || inv.id.slice(0, 8)}
                </span>{" "}
                <span className="text-[#64748B] dark:text-[#94A3B8]">
                  · ₹{(inv.amountPaise / 100).toLocaleString("en-IN")} · {inv.paymentMode || "PENDING"}
                </span>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                  inv.status === "PAID"
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                }`}
              >
                {inv.status}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
