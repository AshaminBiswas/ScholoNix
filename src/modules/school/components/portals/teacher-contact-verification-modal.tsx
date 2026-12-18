"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Mail, Phone, ShieldCheck, X } from "lucide-react";

export interface WebContactVerificationState {
  email: string | null;
  phone: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  requiresEmailVerification: boolean;
  requiresPhoneVerification: boolean;
  requiresVerification: boolean;
}

export function TeacherContactVerificationModal({
  open,
  initialState,
  onClose,
  onUpdated,
}: {
  open: boolean;
  initialState: WebContactVerificationState;
  onClose: () => void;
  onUpdated: (next: WebContactVerificationState) => void;
}) {
  const [emailInput, setEmailInput] = useState(initialState.email ?? "");
  const [phoneInput, setPhoneInput] = useState(initialState.phone ?? "");
  const [emailVerified, setEmailVerified] = useState(initialState.emailVerified);
  const [phoneVerified, setPhoneVerified] = useState(initialState.phoneVerified);
  const [loadingInitial, setLoadingInitial] = useState(false);

  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtp, setEmailOtp] = useState("");
  const [emailCooldown, setEmailCooldown] = useState(0);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [verifyingEmail, setVerifyingEmail] = useState(false);

  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneOtp, setPhoneOtp] = useState("");
  const [phoneCooldown, setPhoneCooldown] = useState(0);
  const [sendingPhone, setSendingPhone] = useState(false);
  const [verifyingPhone, setVerifyingPhone] = useState(false);

  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setFeedback(null);
    setLoadingInitial(true);
    fetch("/api/auth/verify-contacts", { credentials: "same-origin" })
      .then((res) => res.json())
      .then((json) => {
        if (!active || !json?.success || !json.data) return;
        const d = json.data as WebContactVerificationState;
        if (d.email) setEmailInput(d.email);
        if (d.phone) setPhoneInput(d.phone);
        setEmailVerified(Boolean(d.emailVerified));
        setPhoneVerified(Boolean(d.phoneVerified));
        onUpdated(d);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingInitial(false);
      });
    return () => {
      active = false;
    };
  }, [onUpdated, open]);

  useEffect(() => {
    if (emailCooldown <= 0) return;
    const t = setTimeout(() => setEmailCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [emailCooldown]);

  useEffect(() => {
    if (phoneCooldown <= 0) return;
    const t = setTimeout(() => setPhoneCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [phoneCooldown]);

  if (!open) return null;

  async function sendOtp(channel: "EMAIL" | "SMS") {
    const targetValue = (channel === "EMAIL" ? emailInput : phoneInput).trim();
    if (!targetValue) {
      setFeedback({
        ok: false,
        text:
          channel === "EMAIL"
            ? "Please enter a valid email address."
            : "Please enter a valid mobile number.",
      });
      return;
    }
    setFeedback(null);
    if (channel === "EMAIL") setSendingEmail(true);
    else setSendingPhone(true);
    try {
      const res = await fetch("/api/auth/verify-contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "SEND_OTP", channel, targetValue }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Failed to send verification code.");
      }
      if (channel === "EMAIL") {
        setEmailOtpSent(true);
        setEmailCooldown(json.data?.cooldownSeconds || 60);
      } else {
        setPhoneOtpSent(true);
        setPhoneCooldown(json.data?.cooldownSeconds || 60);
      }
      setFeedback({
        ok: true,
        text: `OTP sent to ${json.data?.destinationMasked || targetValue}`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to send OTP.",
      });
    } finally {
      if (channel === "EMAIL") setSendingEmail(false);
      else setSendingPhone(false);
    }
  }

  async function verifyOtp(channel: "EMAIL" | "SMS") {
    const code = (channel === "EMAIL" ? emailOtp : phoneOtp).trim();
    const targetValue = (channel === "EMAIL" ? emailInput : phoneInput).trim();
    if (!/^\d{6}$/.test(code)) {
      setFeedback({ ok: false, text: "Please enter the 6-digit verification code." });
      return;
    }
    setFeedback(null);
    if (channel === "EMAIL") setVerifyingEmail(true);
    else setVerifyingPhone(true);
    try {
      const res = await fetch("/api/auth/verify-contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "VERIFY_OTP", channel, code, targetValue }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success || !json.data) {
        throw new Error(json?.error?.message || "Invalid or expired verification code.");
      }
      const next = json.data as WebContactVerificationState;
      setEmailVerified(next.emailVerified);
      setPhoneVerified(next.phoneVerified);
      if (next.email) setEmailInput(next.email);
      if (next.phone) setPhoneInput(next.phone);
      if (channel === "EMAIL") {
        setEmailOtp("");
        setEmailOtpSent(false);
      } else {
        setPhoneOtp("");
        setPhoneOtpSent(false);
      }
      onUpdated(next);

      if (next.emailVerified && next.phoneVerified) {
        setFeedback({ ok: true, text: "Your Teacher account is now fully verified!" });
        setTimeout(() => onClose(), 900);
      } else {
        setFeedback({
          ok: true,
          text:
            channel === "EMAIL"
              ? "Email address verified successfully."
              : "Mobile number verified successfully.",
        });
      }
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Verification failed.",
      });
    } finally {
      if (channel === "EMAIL") setVerifyingEmail(false);
      else setVerifyingPhone(false);
    }
  }

  const verifiedCount = (emailVerified ? 1 : 0) + (phoneVerified ? 1 : 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="teacher-verify-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-[#334155] dark:bg-[#0F172A]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#7A38E5] dark:bg-[#1E1B4B] dark:text-[#29D8F5]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="teacher-verify-modal-title"
                className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Verify Your Teacher Account
              </h2>
              <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                {verifiedCount}/2 contacts verified
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Verify later"
            className="rounded-lg p-1 text-[#64748B] hover:bg-slate-100 dark:text-[#94A3B8] dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
          Confirm your email address and mobile number below. Your school profile details are
          pre-filled automatically.
        </p>

        {loadingInitial && (
          <div className="mt-2 flex items-center gap-2 text-xs font-semibold text-[#7A38E5] dark:text-[#29D8F5]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Loading your contact details...</span>
          </div>
        )}

        {feedback && (
          <div
            className={`mt-3 rounded-xl border px-3 py-2 text-xs font-bold ${
              feedback.ok
                ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                : "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="mt-4 space-y-3">
          {/* Email Section */}
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                <Mail className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
                Email Address
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                  emailVerified
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                }`}
              >
                {emailVerified ? "Verified" : "Pending"}
              </span>
            </div>

            <input
              type="email"
              value={emailInput}
              disabled={emailVerified}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="Enter email address"
              className="mt-2 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] disabled:opacity-70 dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            />

            {emailVerified ? (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Email address verified
              </p>
            ) : (
              <div className="mt-2.5 space-y-2">
                <button
                  type="button"
                  disabled={sendingEmail || emailCooldown > 0}
                  onClick={() => void sendOtp("EMAIL")}
                  className="rounded-lg border border-[#7A38E5] bg-[#F3E8FF] px-3 py-1.5 text-xs font-bold text-[#7A38E5] disabled:opacity-50 dark:border-[#29D8F5] dark:bg-[#1E1B4B] dark:text-[#29D8F5]"
                >
                  {emailCooldown > 0 ? `Resend (${emailCooldown}s)` : "Send Email OTP"}
                </button>
                {emailOtpSent && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={emailOtp}
                      onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="6-digit OTP"
                      className="w-32 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-center text-xs font-extrabold tracking-widest text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                    />
                    <button
                      type="button"
                      disabled={verifyingEmail || emailOtp.trim().length !== 6}
                      onClick={() => void verifyOtp("EMAIL")}
                      className="rounded-lg bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {verifyingEmail ? "Verifying..." : "Verify Email"}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Phone Section */}
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                <Phone className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
                Mobile Number
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                  phoneVerified
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                }`}
              >
                {phoneVerified ? "Verified" : "Pending"}
              </span>
            </div>

            <input
              type="tel"
              value={phoneInput}
              disabled={phoneVerified}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="Enter mobile number"
              className="mt-2 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] disabled:opacity-70 dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            />

            {phoneVerified ? (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Mobile number verified
              </p>
            ) : (
              <div className="mt-2.5 space-y-2">
                <button
                  type="button"
                  disabled={sendingPhone || phoneCooldown > 0}
                  onClick={() => void sendOtp("SMS")}
                  className="rounded-lg border border-[#7A38E5] bg-[#F3E8FF] px-3 py-1.5 text-xs font-bold text-[#7A38E5] disabled:opacity-50 dark:border-[#29D8F5] dark:bg-[#1E1B4B] dark:text-[#29D8F5]"
                >
                  {phoneCooldown > 0 ? `Resend (${phoneCooldown}s)` : "Send SMS OTP"}
                </button>
                {phoneOtpSent && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={phoneOtp}
                      onChange={(e) => setPhoneOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="6-digit OTP"
                      className="w-32 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-center text-xs font-extrabold tracking-widest text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                    />
                    <button
                      type="button"
                      disabled={verifyingPhone || phoneOtp.trim().length !== 6}
                      onClick={() => void verifyOtp("SMS")}
                      className="rounded-lg bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {verifyingPhone ? "Verifying..." : "Verify Mobile"}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#334155] hover:bg-slate-50 dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-slate-800"
          >
            {emailVerified && phoneVerified ? "Done" : "Verify Later"}
          </button>
        </div>
      </div>
    </div>
  );
}
