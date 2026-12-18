"use client";

import React, { useEffect, useRef } from "react";
import { CheckCircle2, Loader2, Mail, Phone, ShieldCheck, X } from "lucide-react";
import {
  useContactVerification,
  type WebContactVerificationState,
} from "@/modules/authentication/hooks/use-contact-verification";

export type { WebContactVerificationState };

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
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const verification = useContactVerification({
    enabled: open,
    initialState,
    onUpdated,
    onCompleted: () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = setTimeout(() => onClose(), 900);
    },
  });

  if (!open) return null;

  const verifiedCount =
    (verification.emailVerified ? 1 : 0) + (verification.phoneVerified ? 1 : 0);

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

        {verification.loadingInitial && (
          <div className="mt-2 flex items-center gap-2 text-xs font-semibold text-[#7A38E5] dark:text-[#29D8F5]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Loading your contact details...</span>
          </div>
        )}

        {verification.feedback && (
          <div
            className={`mt-3 rounded-xl border px-3 py-2 text-xs font-bold ${
              verification.feedback.ok
                ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                : "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
            }`}
          >
            {verification.feedback.text}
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
                  verification.emailVerified
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                }`}
              >
                {verification.emailVerified ? "Verified" : "Pending"}
              </span>
            </div>

            <input
              type="email"
              value={verification.emailInput}
              disabled={verification.emailVerified}
              onChange={(e) => verification.setEmailInput(e.target.value)}
              placeholder="Enter email address"
              className="mt-2 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] disabled:opacity-70 dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            />

            {verification.emailVerified ? (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Email address verified
              </p>
            ) : (
              <div className="mt-2.5 space-y-2">
                <button
                  type="button"
                  disabled={verification.sendingEmail || verification.emailCooldown > 0}
                  onClick={() => void verification.sendOtp("EMAIL")}
                  className="rounded-lg border border-[#7A38E5] bg-[#F3E8FF] px-3 py-1.5 text-xs font-bold text-[#7A38E5] disabled:opacity-50 dark:border-[#29D8F5] dark:bg-[#1E1B4B] dark:text-[#29D8F5]"
                >
                  {verification.emailCooldown > 0
                    ? `Resend (${verification.emailCooldown}s)`
                    : "Send Email OTP"}
                </button>
                {verification.emailOtpSent && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={verification.emailOtp}
                      onChange={(e) =>
                        verification.setEmailOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                      placeholder="6-digit OTP"
                      className="w-32 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-center text-xs font-extrabold tracking-widest text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                    />
                    <button
                      type="button"
                      disabled={
                        verification.verifyingEmail || verification.emailOtp.trim().length !== 6
                      }
                      onClick={() => void verification.verifyOtp("EMAIL")}
                      className="rounded-lg bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {verification.verifyingEmail ? "Verifying..." : "Verify Email"}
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
                  verification.phoneVerified
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                }`}
              >
                {verification.phoneVerified ? "Verified" : "Pending"}
              </span>
            </div>

            <input
              type="tel"
              value={verification.phoneInput}
              disabled={verification.phoneVerified}
              onChange={(e) => verification.setPhoneInput(e.target.value)}
              placeholder="Enter mobile number"
              className="mt-2 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] disabled:opacity-70 dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            />

            {verification.phoneVerified ? (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Mobile number verified
              </p>
            ) : (
              <div className="mt-2.5 space-y-2">
                <button
                  type="button"
                  disabled={verification.sendingPhone || verification.phoneCooldown > 0}
                  onClick={() => void verification.sendOtp("SMS")}
                  className="rounded-lg border border-[#7A38E5] bg-[#F3E8FF] px-3 py-1.5 text-xs font-bold text-[#7A38E5] disabled:opacity-50 dark:border-[#29D8F5] dark:bg-[#1E1B4B] dark:text-[#29D8F5]"
                >
                  {verification.phoneCooldown > 0
                    ? `Resend (${verification.phoneCooldown}s)`
                    : "Send SMS OTP"}
                </button>
                {verification.phoneOtpSent && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={verification.phoneOtp}
                      onChange={(e) =>
                        verification.setPhoneOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                      placeholder="6-digit OTP"
                      className="w-32 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-center text-xs font-extrabold tracking-widest text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                    />
                    <button
                      type="button"
                      disabled={
                        verification.verifyingPhone || verification.phoneOtp.trim().length !== 6
                      }
                      onClick={() => void verification.verifyOtp("SMS")}
                      className="rounded-lg bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {verification.verifyingPhone ? "Verifying..." : "Verify Mobile"}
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
            {verification.emailVerified && verification.phoneVerified ? "Done" : "Verify Later"}
          </button>
        </div>
      </div>
    </div>
  );
}
