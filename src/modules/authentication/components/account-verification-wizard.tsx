"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Mail,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import {
  useContactVerification,
  type WebContactVerificationState,
} from "@/modules/authentication/hooks/use-contact-verification";

function resolveSafeTargetUrl(params: {
  serverRedirectTo?: string | null;
  schoolSlug?: string | null;
  callbackUrl?: string | null;
}): string {
  const { serverRedirectTo, schoolSlug, callbackUrl } = params;
  if (callbackUrl && schoolSlug) {
    const schoolBase = `/${schoolSlug}`;
    if (callbackUrl === schoolBase || callbackUrl.startsWith(`${schoolBase}/`)) {
      return callbackUrl;
    }
  }
  if (serverRedirectTo && serverRedirectTo.startsWith("/") && !serverRedirectTo.startsWith("//")) {
    return serverRedirectTo;
  }
  if (schoolSlug) {
    return `/${schoolSlug}/teacher`;
  }
  return "/dashboard";
}

interface AccountVerificationWizardProps {
  lockedSchoolSlug?: string;
  schoolName?: string;
}

export function AccountVerificationWizard({
  lockedSchoolSlug,
  schoolName,
}: AccountVerificationWizardProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl");
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const schedulePortalRedirect = (next: WebContactVerificationState) => {
    const slug = next.school?.slug || lockedSchoolSlug || null;
    const targetUrl = resolveSafeTargetUrl({
      serverRedirectTo: next.redirectTo,
      schoolSlug: slug,
      callbackUrl,
    });
    router.prefetch(targetUrl as Route);
    if (redirectTimerRef.current) {
      clearTimeout(redirectTimerRef.current);
    }
    redirectTimerRef.current = setTimeout(() => {
      router.push(targetUrl as Route);
    }, 900);
  };

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const verification = useContactVerification({
    enabled: true,
    onCompleted: (next) => {
      if (next.hasFullSession) {
        schedulePortalRedirect(next);
      }
    },
  });

  const activeSchoolSlug = verification.schoolInfo?.slug || lockedSchoolSlug || null;
  const activeSchoolName = verification.schoolInfo?.name || schoolName || null;
  const loginHref = (activeSchoolSlug ? `/${activeSchoolSlug}/login` : "/login") as Route;
  const targetPortalUrl = resolveSafeTargetUrl({
    serverRedirectTo: verification.redirectTo,
    schoolSlug: activeSchoolSlug,
    callbackUrl,
  });

  // If the user opened this page while already having a complete, verified full session, redirect cleanly
  useEffect(() => {
    if (
      !verification.loadingInitial &&
      verification.completed &&
      verification.hasFullSession &&
      targetPortalUrl
    ) {
      router.prefetch(targetPortalUrl as Route);
      const timer = setTimeout(() => {
        router.push(targetPortalUrl as Route);
      }, 900);
      return () => clearTimeout(timer);
    }
  }, [
    router,
    targetPortalUrl,
    verification.completed,
    verification.hasFullSession,
    verification.loadingInitial,
  ]);

  const verifiedCount =
    (verification.emailVerified ? 1 : 0) + (verification.phoneVerified ? 1 : 0);

  const handleUseDifferentAccount = async () => {
    await verification.cancelChallenge();
    router.push(loginHref);
  };

  return (
    <div className="relative min-h-screen text-[#1E293B] overflow-x-clip dark:text-[#E2E8F0]">
      <AtmosphericBackground />

      <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md dark:border-[#1E293B] dark:bg-[#0E1026]/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-4 lg:px-4">
          <BrandLogo className="h-8 sm:h-9" />
          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex min-h-[calc(100vh-4rem)] max-w-7xl items-center justify-center px-4 py-6">
        <div className="w-full max-w-[520px] rounded-[28px] border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-[0_16px_40px_rgba(15,23,42,0.08)] dark:border-[#2C325B] dark:bg-[#0F172A] dark:shadow-[0_20px_50px_rgba(2,6,23,0.6)]">
          <div className="mb-4 flex items-center justify-center py-1">
            <BrandLogo variant="full" imgClassName="h-8 sm:h-9" asLink={false} />
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#7A38E5] dark:bg-[#1E1B4B] dark:text-[#29D8F5]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                Verify Your Account
              </h1>
              <p className="mt-0.5 text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                {verification.userName ? `Welcome, ${verification.userName}. ` : ""}
                Complete both email and mobile verification
                {activeSchoolName ? ` for ${activeSchoolName}` : ""} to continue.
              </p>
            </div>
          </div>

          {verification.loadingInitial ? (
            <div className="mt-6 flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] py-10 dark:border-[#1E293B] dark:bg-[#0B1222]">
              <Loader2 className="h-6 w-6 animate-spin text-[#7A38E5] dark:text-[#29D8F5]" />
              <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                Loading your verification status...
              </p>
            </div>
          ) : verification.unauthorized ? (
            <div className="mt-6 space-y-4">
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs font-semibold text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  Your verification session has expired or has not been started. Please sign in
                  first so we can securely verify your email and mobile number.
                </span>
              </div>

              <Link
                href={loginHref}
                className="flex w-full items-center justify-center gap-2 rounded-[14px] bg-gradient-to-r from-[#7A38E5] to-[#4666E5] py-3 text-sm font-bold text-white shadow-md shadow-purple-500/20 hover:opacity-95"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back to Sign In</span>
              </Link>
            </div>
          ) : (
            <>
              {/* Progress indicator */}
              <div className="mt-5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
                <div className="flex items-center justify-between text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  <span>Verification Progress</span>
                  <span className="text-[#7A38E5] dark:text-[#29D8F5]">
                    {verifiedCount}/2 verified
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#7A38E5] to-[#4666E5] transition-all duration-300"
                    style={{ width: `${(verifiedCount / 2) * 100}%` }}
                  />
                </div>
              </div>

              {verification.feedback && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
                    verification.feedback.ok
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                      : "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                  }`}
                >
                  {verification.feedback.text}
                </div>
              )}

              {verification.completed && verification.hasFullSession ? (
                <div className="mt-5 space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 text-center dark:border-emerald-800/70 dark:bg-emerald-950/30">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-white shadow-md">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Account Verified!
                    </h2>
                    <p className="mt-1 text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                      Redirecting you to your portal automatically...
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="gradient"
                    onClick={() => router.push(targetPortalUrl as Route)}
                    className="w-full rounded-[14px] py-3 text-sm font-bold flex items-center justify-center gap-2"
                  >
                    <span>Continue to Portal</span>
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <div className="mt-4 space-y-3.5">
                  {/* Email Verification Card */}
                  <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E293B] dark:bg-[#0B1222]">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="verify-account-email-input"
                        className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                      >
                        <Mail className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
                        <span>Email Address</span>
                      </label>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          verification.emailVerified
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                        }`}
                      >
                        {verification.emailVerified ? "Verified" : "Pending"}
                      </span>
                    </div>

                    <input
                      id="verify-account-email-input"
                      type="email"
                      value={verification.emailInput}
                      disabled={verification.emailVerified}
                      onChange={(e) => verification.setEmailInput(e.target.value)}
                      placeholder="Enter email address"
                      className="mt-2 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] disabled:opacity-70 focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8] dark:focus:border-[#29D8F5]"
                    />

                    {verification.emailVerified ? (
                      <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Email address verified</span>
                      </p>
                    ) : (
                      <div className="mt-2.5 space-y-2">
                        <button
                          id="send-email-verify-otp-btn"
                          type="button"
                          disabled={verification.sendingEmail || verification.emailCooldown > 0}
                          onClick={() => void verification.sendOtp("EMAIL")}
                          className="rounded-xl border border-[#7A38E5] bg-[#F3E8FF] px-3 py-1.5 text-xs font-bold text-[#7A38E5] transition hover:opacity-90 disabled:opacity-50 dark:border-[#29D8F5] dark:bg-[#1E1B4B] dark:text-[#29D8F5]"
                        >
                          {verification.sendingEmail
                            ? "Sending..."
                            : verification.emailCooldown > 0
                              ? `Resend (${verification.emailCooldown}s)`
                              : verification.emailOtpSent
                                ? "Resend Email OTP"
                                : "Send Email OTP"}
                        </button>

                        {verification.emailOtpSent && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void verification.verifyOtp("EMAIL");
                            }}
                            className="flex flex-wrap items-center gap-2 pt-1"
                          >
                            <input
                              id="verify-account-email-otp-input"
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={verification.emailOtp}
                              onChange={(e) =>
                                verification.setEmailOtp(
                                  e.target.value.replace(/\D/g, "").slice(0, 6),
                                )
                              }
                              placeholder="6-digit OTP"
                              aria-label="Email 6-digit OTP"
                              className="w-36 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-center text-xs font-extrabold tracking-widest text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:focus:border-[#29D8F5]"
                            />
                            <button
                              id="verify-account-email-submit-btn"
                              type="submit"
                              disabled={
                                verification.verifyingEmail ||
                                verification.emailOtp.trim().length !== 6
                              }
                              className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-50"
                            >
                              {verification.verifyingEmail ? "Verifying..." : "Verify Email"}
                            </button>
                          </form>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Mobile Verification Card */}
                  <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E293B] dark:bg-[#0B1222]">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="verify-account-phone-input"
                        className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                      >
                        <Phone className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
                        <span>Mobile Number</span>
                      </label>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          verification.phoneVerified
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                        }`}
                      >
                        {verification.phoneVerified ? "Verified" : "Pending"}
                      </span>
                    </div>

                    <input
                      id="verify-account-phone-input"
                      type="tel"
                      value={verification.phoneInput}
                      disabled={verification.phoneVerified}
                      onChange={(e) => verification.setPhoneInput(e.target.value)}
                      placeholder="Enter mobile number"
                      className="mt-2 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] disabled:opacity-70 focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8] dark:focus:border-[#29D8F5]"
                    />

                    {verification.phoneVerified ? (
                      <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Mobile number verified</span>
                      </p>
                    ) : (
                      <div className="mt-2.5 space-y-2">
                        <button
                          id="send-phone-verify-otp-btn"
                          type="button"
                          disabled={verification.sendingPhone || verification.phoneCooldown > 0}
                          onClick={() => void verification.sendOtp("SMS")}
                          className="rounded-xl border border-[#7A38E5] bg-[#F3E8FF] px-3 py-1.5 text-xs font-bold text-[#7A38E5] transition hover:opacity-90 disabled:opacity-50 dark:border-[#29D8F5] dark:bg-[#1E1B4B] dark:text-[#29D8F5]"
                        >
                          {verification.sendingPhone
                            ? "Sending..."
                            : verification.phoneCooldown > 0
                              ? `Resend (${verification.phoneCooldown}s)`
                              : verification.phoneOtpSent
                                ? "Resend SMS OTP"
                                : "Send SMS OTP"}
                        </button>

                        {verification.phoneOtpSent && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void verification.verifyOtp("SMS");
                            }}
                            className="flex flex-wrap items-center gap-2 pt-1"
                          >
                            <input
                              id="verify-account-phone-otp-input"
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={verification.phoneOtp}
                              onChange={(e) =>
                                verification.setPhoneOtp(
                                  e.target.value.replace(/\D/g, "").slice(0, 6),
                                )
                              }
                              placeholder="6-digit OTP"
                              aria-label="Mobile 6-digit OTP"
                              className="w-36 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-center text-xs font-extrabold tracking-widest text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:focus:border-[#29D8F5]"
                            />
                            <button
                              id="verify-account-phone-submit-btn"
                              type="submit"
                              disabled={
                                verification.verifyingPhone ||
                                verification.phoneOtp.trim().length !== 6
                              }
                              className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-50"
                            >
                              {verification.verifyingPhone ? "Verifying..." : "Verify Mobile"}
                            </button>
                          </form>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-5 flex items-center justify-between border-t border-[#E2E8F0] pt-4 text-xs dark:border-[#1E293B]">
                <button
                  type="button"
                  onClick={() => void handleUseDifferentAccount()}
                  className="inline-flex items-center gap-1.5 font-bold text-[#475569] hover:text-[#7A38E5] dark:text-[#94A3B8] dark:hover:text-[#29D8F5]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Use a different account</span>
                </button>
                <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  OTP valid for 5 mins
                </span>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
