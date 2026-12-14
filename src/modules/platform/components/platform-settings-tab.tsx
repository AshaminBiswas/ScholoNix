"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Fingerprint,
  KeyRound,
  Lock,
  Mail,
  Phone,
  Server,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  SAAS_PLAN_CATALOG,
  type PlatformAdminPasskeyRecord,
  type PlatformOverviewData,
  type PlatformTab,
} from "@/modules/platform/types";
import {
  isWebAuthnSupported,
  registerPlatformPasskeyClient,
} from "@/modules/platform/lib/webauthn-client";
import { formatDateTime, formatInrFromPaise } from "./platform-shared";

export function PlatformSettingsTab({
  adminUser,
  overview,
  onNavigateTab,
  onToast,
}: {
  adminUser: {
    id: string;
    name: string;
    email: string | null;
    platformRole?: string;
    twoFactorEnabled?: boolean;
  };
  overview: PlatformOverviewData;
  onNavigateTab: (tab: PlatformTab) => void;
  onToast: (type: "success" | "error", text: string) => void;
}) {
  const [passkeys, setPasskeys] = useState<PlatformAdminPasskeyRecord[]>([]);
  const [deviceName, setDeviceName] = useState("Company Admin Passkey");
  const [addingPasskey, setAddingPasskey] = useState(false);
  const [webAuthnReady, setWebAuthnReady] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPwd, setSavingPwd] = useState(false);

  const loadPasskeys = async () => {
    try {
      const res = await fetch("/api/platform/auth/passkey", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.passkeys)) {
          setPasskeys(json.passkeys);
        }
      }
    } catch {
      // legacy fallback users do not have platform_admin passkeys
    }
  };

  useEffect(() => {
    setWebAuthnReady(isWebAuthnSupported());
    void loadPasskeys();
  }, []);

  const handlePasswordRotate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPwd(true);
    try {
      const res = await fetch("/api/platform/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to update password.");
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      onToast("success", "Company Admin password updated cleanly.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Password update failed.");
    } finally {
      setSavingPwd(false);
    }
  };

  const handleAddPasskey = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingPasskey(true);
    try {
      await registerPlatformPasskeyClient(deviceName);
      onToast("success", "Passkey enrolled for passwordless login & MFA.");
      await loadPasskeys();
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Passkey enrollment failed.");
    } finally {
      setAddingPasskey(false);
    }
  };

  const handleDeletePasskey = async (pk: PlatformAdminPasskeyRecord) => {
    try {
      const res = await fetch(
        `/api/platform/auth/passkey?id=${encodeURIComponent(pk.id)}`,
        { method: "DELETE" },
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Unable to delete passkey.");
      }
      onToast("success", `Removed passkey "${pk.deviceName}".`);
      await loadPasskeys();
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Delete passkey failed.");
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 shadow-[0_8px_24px_rgba(15,23,42,0.06)] space-y-4 dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Company Portal &amp; Account Settings
            </h2>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
              Manage your Company Admin credentials, biometrics/passkeys, 2FA verification, and SaaS tier reference defaults.
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#F6F2FF] px-3 py-1 text-[11px] font-extrabold text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Role: {adminUser.platformRole || "SUPER_ADMIN"}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-[14px] border border-[#E2E8F0] bg-[#F6F2FF] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
            <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Email Verification</span>
            </p>
            <p className="mt-1 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Verified ({adminUser.email || "Active"})</span>
            </p>
          </div>
          <div className="rounded-[14px] border border-[#E2E8F0] bg-[#F6F2FF] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
            <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>MFA Policy</span>
            </p>
            <p className="mt-1 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              {adminUser.twoFactorEnabled ? "TOTP 2FA Active" : "Passkey / MFA Verified"}
            </p>
          </div>
          <div className="rounded-[14px] border border-[#E2E8F0] bg-[#F6F2FF] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
            <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1.5">
              <Server className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Environment</span>
            </p>
            <p className="mt-1 text-xs font-extrabold text-[#0F172A] uppercase dark:text-[#F8FAFC]">
              {overview.health.environment} ·{" "}
              {overview.health.databaseConnected ? "PostgreSQL Connected" : "In-Memory Fallback"}
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Password Rotation */}
        <section className="rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 shadow-[0_8px_24px_rgba(15,23,42,0.06)] space-y-3 dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
          <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-1.5 dark:text-[#F8FAFC]">
            <Lock className="h-4 w-4 text-[#7A38E5]" />
            <span>Rotate Admin Password</span>
          </h3>
          <form onSubmit={handlePasswordRotate} className="space-y-3">
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current Password"
              aria-label="Current password"
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F6F2FF] px-3 py-2 text-xs text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            />
            <input
              type="password"
              required
              minLength={12}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New Strong Password (12+ chars, Aa1!)"
              aria-label="New strong password"
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F6F2FF] px-3 py-2 text-xs text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            />
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm New Password"
              aria-label="Confirm new password"
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F6F2FF] px-3 py-2 text-xs text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            />
            <button
              type="submit"
              disabled={savingPwd}
              className="rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-bold text-white shadow-xs hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              {savingPwd ? "Updating..." : "Update Password"}
            </button>
          </form>
        </section>

        {/* Passkey Devices */}
        <section className="rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 shadow-[0_8px_24px_rgba(15,23,42,0.06)] space-y-3 dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-1.5 dark:text-[#F8FAFC]">
              <Fingerprint className="h-4 w-4 text-[#7A38E5]" />
              <span>Registered Passkeys ({passkeys.length})</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab("admins")}
              className="text-[11px] font-bold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#C4B5FD]"
            >
              Manage Team →
            </button>
          </div>

          {webAuthnReady && (
            <form onSubmit={handleAddPasskey} className="flex gap-2">
              <input
                type="text"
                required
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                aria-label="New passkey device label"
                className="flex-1 rounded-xl border border-[#CBD5E1] bg-[#F6F2FF] px-3 py-2 text-xs text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              />
              <button
                type="submit"
                disabled={addingPasskey}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#4666E5] disabled:opacity-50 cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{addingPasskey ? "Adding..." : "Enroll Passkey"}</span>
              </button>
            </form>
          )}

          {passkeys.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#E2E8F0] p-4 text-center text-xs text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
              No hardware or biometric passkeys enrolled yet.
            </p>
          ) : (
            <div className="space-y-2">
              {passkeys.map((pk) => (
                <div
                  key={pk.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F6F2FF] px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <div>
                    <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{pk.deviceName}</p>
                    <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                      Last used: {formatDateTime(pk.lastUsedAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeletePasskey(pk)}
                    aria-label={`Delete passkey ${pk.deviceName}`}
                    className="rounded p-1 text-[#64748B] dark:text-[#94A3B8] hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* SaaS Plan Tier Catalog Matrix */}
      <section className="rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 shadow-[0_8px_24px_rgba(15,23,42,0.06)] space-y-3 dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              SaaS Plan Catalog &amp; Quota Defaults
            </h3>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Used automatically when provisioning new tenants and computing platform MRR.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("billing")}
            className="text-xs font-bold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#C4B5FD]"
          >
            Open Billing →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {(["ESSENTIAL", "PROFESSIONAL", "ENTERPRISE", "CUSTOM"] as const).map((key) => {
            const cat = SAAS_PLAN_CATALOG[key];
            return (
              <div
                key={key}
                className="rounded-[14px] border border-[#E2E8F0] bg-[#F6F2FF] p-4 dark:border-[#1E293B] dark:bg-[#0B1222]"
              >
                <p className="text-xs font-extrabold text-[#7A38E5] dark:text-[#C4B5FD]">
                  {cat.name}
                </p>
                <p className="mt-1 text-lg font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {key === "CUSTOM" ? (
                    "Custom Quote"
                  ) : (
                    <>
                      {formatInrFromPaise(cat.monthlyPaise)}
                      <span className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        /mo
                      </span>
                    </>
                  )}
                </p>
                <p className="mt-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Yearly: {formatInrFromPaise(cat.yearlyMonthlyEquivalentPaise)}/mo · Up to{" "}
                  {cat.defaultMaxStudents.toLocaleString("en-IN")} students &amp;{" "}
                  {cat.defaultMaxStaff.toLocaleString("en-IN")} staff
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
