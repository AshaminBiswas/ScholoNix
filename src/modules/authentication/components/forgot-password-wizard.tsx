"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Send,
  Lock,
  Smartphone,
  Mail,
  Eye,
  EyeOff,
  Clock,
  Loader2,
  Pencil,
  Check,
  ShieldCheck,
  Zap,
  ArrowLeft,
  ArrowRight,
  Home,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";
import { SchoolIllustration } from "@/modules/schools/components/school-illustration";
import { CountryCodeSelect } from "@/components/ui/country-code-select";
import { BrandLogo } from "@/components/ui/brand-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export type ForgotPasswordStep = 1 | 2 | 3 | 4;
export type ResetChannel = "phone" | "email";

const RESET_STATE_STORAGE_KEY = "scholonix_password_reset_state";

interface PersistedResetState {
  channel: ResetChannel;
  countryDialCode: string;
  phoneDigits: string;
  phone: string;
  email: string;
  verificationToken: string | null;
}

interface ForgotPasswordWizardProps {
  initialStep?: ForgotPasswordStep;
  initialChannel?: ResetChannel;
}

export function ForgotPasswordWizard({
  initialStep = 1,
  initialChannel = "phone",
}: ForgotPasswordWizardProps) {
  const [step, setStep] = useState<ForgotPasswordStep>(initialStep);
  const [channel, setChannel] = useState<ResetChannel>(initialChannel);

  // Form Fields
  const [countryDialCode, setCountryDialCode] = useState<string>("+91");
  const [phoneDigits, setPhoneDigits] = useState<string>("");
  const [phone, setPhone] = useState<string>("");
  const [email, setEmail] = useState<string>("");

  // OTP & Verification Proof Fields
  const [otp, setOtp] = useState<string[]>(["", "", "", "", "", ""]);
  const [verificationToken, setVerificationToken] = useState<string | null>(null);
  const [resendTimer, setResendTimer] = useState<number>(0);
  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Password Fields
  const [password, setPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState<boolean>(false);

  // Status & Error
  const [hasHydratedState, setHasHydratedState] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsReverification, setNeedsReverification] = useState<boolean>(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  const computeFormattedPhone = (dialCode: string, digits: string, currentPhone: string): string => {
    const trimmedDigits = digits.trim();
    if (trimmedDigits) {
      return trimmedDigits.startsWith("+") ? trimmedDigits : `${dialCode} ${trimmedDigits}`.trim();
    }
    return currentPhone.trim();
  };

  const persistResetState = (next: Partial<PersistedResetState>) => {
    if (typeof window === "undefined") return;
    try {
      const nextDial = next.countryDialCode ?? countryDialCode;
      const nextDigits = next.phoneDigits ?? phoneDigits;
      const nextPhone =
        next.phone !== undefined
          ? next.phone
          : computeFormattedPhone(nextDial, nextDigits, phone);
      const payload: PersistedResetState = {
        channel: next.channel ?? channel,
        countryDialCode: nextDial,
        phoneDigits: nextDigits,
        phone: nextPhone,
        email: next.email ?? email,
        verificationToken:
          next.verificationToken !== undefined ? next.verificationToken : verificationToken,
      };
      window.sessionStorage.setItem(RESET_STATE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota or private mode restrictions
    }
  };

  const clearPersistedResetState = () => {
    if (typeof window === "undefined") return;
    try {
      window.sessionStorage.removeItem(RESET_STATE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  // Sync with URL query parameters and restore verified reset state across reloads
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const rawSaved = window.sessionStorage.getItem(RESET_STATE_STORAGE_KEY);
        if (rawSaved) {
          const saved = JSON.parse(rawSaved) as Partial<PersistedResetState>;
          if (saved.channel === "email" || saved.channel === "phone") {
            setChannel(saved.channel);
          }
          if (typeof saved.countryDialCode === "string") setCountryDialCode(saved.countryDialCode);
          if (typeof saved.phoneDigits === "string") setPhoneDigits(saved.phoneDigits);
          if (typeof saved.phone === "string") setPhone(saved.phone);
          if (typeof saved.email === "string") setEmail(saved.email);
          if (typeof saved.verificationToken === "string" && saved.verificationToken) {
            setVerificationToken(saved.verificationToken);
          }
        }
      } catch {
        // Ignore corrupted session state
      }

      const params = new URLSearchParams(window.location.search);
      const stepParam = params.get("step");
      const channelParam = params.get("channel");

      if (channelParam === "email") {
        setChannel("email");
      } else if (channelParam === "phone") {
        setChannel("phone");
      }

      if (stepParam === "1") setStep(1);
      else if (stepParam === "2") setStep(2);
      else if (stepParam === "3") setStep(3);
      else if (stepParam === "4") setStep(4);

      setHasHydratedState(true);
    }
  }, []);

  // Update URL without full refresh for clean bookmarking & back button
  const goToStep = (newStep: ForgotPasswordStep, targetChannel: ResetChannel = channel) => {
    setStep(newStep);
    setErrorMessage(null);
    setNeedsReverification(false);
    if (newStep === 1) {
      setVerificationToken(null);
      persistResetState({ channel: targetChannel, verificationToken: null });
    }
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("step", newStep.toString());
      url.searchParams.set("channel", targetChannel);
      window.history.pushState({}, "", url.toString());
    }
  };

  // Resend OTP countdown timer
  useEffect(() => {
    if (step === 2 && resendTimer > 0) {
      const timer = setInterval(() => {
        setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [step, resendTimer]);

  // Resolved recipient text (auto-derives formatted phone even if autofill skipped phone state)
  const resolvedPhone = computeFormattedPhone(countryDialCode, phoneDigits, phone);
  const recipientDisplay = channel === "phone" ? resolvedPhone : email.trim();
  const hasVerifiedSession = Boolean(
    recipientDisplay && (verificationToken || otp.join("").length === 6),
  );
  const showVerifiedPasswordForm =
    step === 3 && hasHydratedState && hasVerifiedSession && !needsReverification;
  const showUnverifiedStep3Gate =
    step === 3 && hasHydratedState && (!hasVerifiedSession || needsReverification);

  // Handle OTP digit changes
  const handleOtpChange = (index: number, val: string) => {
    const clean = val.replace(/\D/g, "");
    const updated = [...otp];
    updated[index] = clean.slice(-1);
    setOtp(updated);

    if (clean && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    const updated = [...otp];
    for (let i = 0; i < 6; i++) {
      updated[i] = pasted[i] || "";
    }
    setOtp(updated);
    const nextIndex = Math.min(pasted.length, 5);
    otpInputRefs.current[nextIndex]?.focus();
  };

  // Step 1: Send OTP handler
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setNeedsReverification(false);
    setIsLoading(true);

    try {
      const trimmedEmail = email.trim();
      if (channel === "phone" && resolvedPhone.replace(/\D/g, "").length < 7) {
        throw new Error("Please enter a valid mobile number");
      }
      if (channel === "email" && !trimmedEmail.includes("@")) {
        throw new Error("Please enter a valid email address");
      }

      if (channel === "phone" && resolvedPhone !== phone) {
        setPhone(resolvedPhone);
      }

      const res = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: channel === "phone" ? resolvedPhone : undefined,
          email: channel === "email" ? trimmedEmail : undefined,
          purpose: "PASSWORD_RESET",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to send verification code");
      }

      setVerificationToken(null);
      persistResetState({
        channel,
        countryDialCode,
        phoneDigits,
        phone: resolvedPhone,
        email: trimmedEmail,
        verificationToken: null,
      });
      setResendTimer(data.data?.cooldownSeconds || 60);
      goToStep(2);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to send OTP";
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  // Step 2: Resend OTP handler
  const handleResendOtp = async () => {
    if (resendTimer > 0) return;
    setIsLoading(true);
    setErrorMessage(null);
    setNeedsReverification(false);
    try {
      const trimmedEmail = email.trim();
      const res = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: channel === "phone" ? resolvedPhone : undefined,
          email: channel === "email" ? trimmedEmail : undefined,
          purpose: "PASSWORD_RESET",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || "Could not resend OTP. Please try again.");
      }

      setVerificationToken(null);
      setOtp(["", "", "", "", "", ""]);
      persistResetState({
        channel,
        countryDialCode,
        phoneDigits,
        phone: resolvedPhone,
        email: trimmedEmail,
        verificationToken: null,
      });
      setResendTimer(data.data?.cooldownSeconds || 60);
      setResendNotice("A new 6-digit verification code has been sent!");
      setTimeout(() => setResendNotice(null), 4000);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Could not resend OTP. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  // Step 2: Verify OTP
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setNeedsReverification(false);
    const code = otp.join("");
    if (code.length < 6) {
      setErrorMessage("Please enter all 6 digits of the OTP");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: recipientDisplay,
          channel: channel === "email" ? "EMAIL" : "SMS",
          purpose: "PASSWORD_RESET",
          code,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || "Invalid or expired verification code");
      }

      const issuedToken: string | null =
        data.data?.verificationToken || data.verificationToken || null;
      if (!issuedToken) {
        throw new Error("Verification token was not issued. Please try verifying your OTP again.");
      }
      setVerificationToken(issuedToken);
      persistResetState({
        channel,
        countryDialCode,
        phoneDigits,
        phone: resolvedPhone,
        email: email.trim(),
        verificationToken: issuedToken,
      });
      goToStep(3);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Verification failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  // Step 3: Password validation rules
  const hasMinLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecialChar = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password);
  const isPasswordValid =
    hasMinLength && hasUppercase && hasLowercase && hasNumber && hasSpecialChar;
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  // Step 3: Create New Password submit
  const handleCreatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setNeedsReverification(false);

    if (!isPasswordValid) {
      setErrorMessage("Please meet all password requirements before continuing.");
      return;
    }
    if (!passwordsMatch) {
      setErrorMessage("Confirm password does not match new password.");
      return;
    }
    if (!recipientDisplay || (!verificationToken && otp.join("").length < 6)) {
      setNeedsReverification(true);
      setErrorMessage(
        "Your OTP verification session expired or is missing. Please verify your mobile number or email again.",
      );
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipient: recipientDisplay,
          channel,
          ...(verificationToken ? { verificationToken } : { otp: otp.join("") }),
          password,
          confirmPassword,
        }),
      });

      const responseData = await res.json().catch(() => null);
      if (!res.ok || !responseData?.success) {
        const errorCode = responseData?.error?.code as string | undefined;
        if (
          res.status === 400 &&
          errorCode &&
          [
            "VERIFICATION_EXPIRED",
            "VERIFICATION_MISMATCH",
            "VERIFICATION_ALREADY_USED",
            "OTP_INVALID",
            "OTP_EXPIRED",
            "OTP_ALREADY_USED",
            "OTP_LOCKED",
          ].includes(errorCode)
        ) {
          setNeedsReverification(true);
          setVerificationToken(null);
          setOtp(["", "", "", "", "", ""]);
          persistResetState({ verificationToken: null });
        }
        const fieldErrors = responseData?.error?.details as Record<string, string[]> | undefined;
        const firstFieldMessage = fieldErrors
          ? Object.values(fieldErrors).flat().find(Boolean)
          : undefined;
        const apiErrorMessage =
          firstFieldMessage ||
          (typeof responseData?.error?.message === "string"
            ? responseData.error.message
            : undefined) ||
          (typeof responseData?.error === "string" ? responseData.error : undefined) ||
          (typeof responseData?.message === "string" ? responseData.message : undefined);
        throw new Error(
          apiErrorMessage ||
            `Unable to update password (HTTP ${res.status}). Please verify a new OTP and try again.`,
        );
      }

      clearPersistedResetState();
      setVerificationToken(null);
      goToStep(4);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to reset password";
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  // Left column content configuration by step
  const leftContent = {
    1: {
      headline: "Forgot Password?",
      subtitle:
        "No worries! Reset your account password using your registered mobile number or email address.",
      badge1: "Secure Password Reset",
      badge2: "Quick and Easy",
      badge3: "Keep Your Account Safe",
    },
    2: {
      headline: "Verify Your Account",
      subtitle: `Enter the one-time password (OTP) sent to your registered ${
        channel === "phone" ? "mobile number " + phone : "email address " + email
      }.`,
      badge1: "Secure Verification",
      badge2: "Quick and Easy",
      badge3: "Keep Your Account Safe",
    },
    3: showUnverifiedStep3Gate
      ? {
          headline: "Verification Required",
          subtitle:
            "Verify your registered mobile number or email address with a one-time password (OTP) before creating a new password.",
          badge1: "OTP Protected",
          badge2: "Quick Recovery",
          badge3: "Keep Your Data Safe",
        }
      : {
          headline: "Create New Password",
          subtitle:
            "Set a new password for your account so you can sign in to the School Web Panel.",
          badge1: "Secure Account",
          badge2: "Quick and Easy",
          badge3: "Keep Your Data Safe",
        },
    4: {
      headline: "Password Reset Successful!",
      subtitle:
        "Your password has been changed successfully. You can now sign in to your account with your new password.",
      badge1: "Secure Account",
      badge2: "Quick and Easy",
      badge3: "Keep Your Data Safe",
    },
  }[step];

  return (
    <div className="relative min-h-screen overflow-x-clip text-[#1E293B] flex flex-col justify-between dark:text-[#E2E8F0]">
      {/* Background Aurora & Wave Effect */}
      <AtmosphericBackground />

      {/* Top Utility Bar */}
      <div className="relative z-20 mx-auto flex w-full max-w-7xl items-center justify-end px-4 pt-4 sm:px-4 lg:px-4">
        <ThemeToggle />
      </div>

      {/* Main Two-Column Layout */}
      <main className="relative z-10 mx-auto w-full max-w-7xl px-4 py-4 sm:px-4 sm:py-4 lg:px-4 flex-1 flex items-center">
        <div className="w-full grid grid-cols-1 items-center gap-4 lg:grid-cols-12 lg:gap-4">
          {/* =========================================================================
              LEFT COLUMN: Vector School Illustration & Badges
              (On mobile, stacked below the card for immediate input access)
              ========================================================================= */}
          <div className="order-2 lg:order-1 lg:col-span-6 flex flex-col items-center lg:items-start text-center lg:text-left space-y-4">
            {/* Top Brand Logo */}
            <BrandLogo className="h-8 sm:h-9" />

            {/* Step Heading & Subtitle */}
            <div className="space-y-2.5 max-w-md">
              <h1 className="text-3xl font-extrabold tracking-tight text-[#0F172A] sm:text-4xl lg:text-5xl leading-tight dark:text-[#F8FAFC]">
                {leftContent.headline}
              </h1>
              <p className="text-sm sm:text-base leading-relaxed text-[#475569] font-medium dark:text-[#94A3B8]">
                {leftContent.subtitle}
              </p>
            </div>

            {/* School Building Vector Illustration */}
            <div className="w-full max-w-md py-2">
              <SchoolIllustration />
            </div>

            {/* Three Security & Convenience Value Badges */}
            <div className="grid grid-cols-3 gap-3 w-full max-w-md pt-2">
              {/* Badge 1: Shield */}
              <div className="flex flex-col items-center text-center p-2 rounded-[14px] bg-white/70 border border-[#E2E8F0] shadow-xs backdrop-blur-xs transition-transform hover:-translate-y-1 dark:bg-[#0F172A]/80 dark:border-[#1E293B]">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F6F2FF] text-[#4666E5] ring-1 ring-[#E4D8FD] mb-2 shadow-xs dark:bg-[#1D1538] dark:text-[#D8C8FE] dark:ring-[#4A3B8F]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <span className="text-[11px] font-bold text-[#0F172A] leading-tight dark:text-[#F8FAFC]">
                  {leftContent.badge1}
                </span>
              </div>

              {/* Badge 2: Quick & Easy */}
              <div className="flex flex-col items-center text-center p-2 rounded-[14px] bg-white/70 border border-[#E2E8F0] shadow-xs backdrop-blur-xs transition-transform hover:-translate-y-1 dark:bg-[#0F172A]/80 dark:border-[#1E293B]">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F6F2FF] text-[#4666E5] ring-1 ring-[#E4D8FD] mb-2 shadow-xs dark:bg-[#1D1538] dark:text-[#D8C8FE] dark:ring-[#4A3B8F]">
                  <Zap className="h-5 w-5 fill-[#4666E5]/20" />
                </div>
                <span className="text-[11px] font-bold text-[#0F172A] leading-tight dark:text-[#F8FAFC]">
                  {leftContent.badge2}
                </span>
              </div>

              {/* Badge 3: Keep Safe */}
              <div className="flex flex-col items-center text-center p-2 rounded-[14px] bg-white/70 border border-[#E2E8F0] shadow-xs backdrop-blur-xs transition-transform hover:-translate-y-1 dark:bg-[#0F172A]/80 dark:border-[#1E293B]">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F6F2FF] text-[#4666E5] ring-1 ring-[#E4D8FD] mb-2 shadow-xs dark:bg-[#1D1538] dark:text-[#D8C8FE] dark:ring-[#4A3B8F]">
                  <Lock className="h-5 w-5" />
                </div>
                <span className="text-[11px] font-bold text-[#0F172A] leading-tight dark:text-[#F8FAFC]">
                  {leftContent.badge3}
                </span>
              </div>
            </div>
          </div>

          {/* =========================================================================
              RIGHT COLUMN: Interactive Step Form Card
              ========================================================================= */}
          <div className="order-1 lg:order-2 lg:col-span-6 w-full flex justify-center">
            <div className="w-full max-w-lg rounded-[24px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F6F2FF]/90 to-[#EFFAFF]/88 p-6 sm:p-8 shadow-[0_20px_50px_rgba(79,39,232,0.12)] backdrop-blur-md dark:border-[#2C325B] dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/88 dark:shadow-[0_24px_56px_rgba(2, 6, 23,0.65)]">
              {/* Card Header Branding */}
              <div className="mb-4 flex items-center justify-center py-1">
                <BrandLogo variant="full" imgClassName="h-8 sm:h-9" asLink={false} />
              </div>

              {/* Error Alert Message */}
              {errorMessage && (
                <div
                  role="alert"
                  aria-live="assertive"
                  className="mb-4 flex flex-col gap-2 rounded-[12px] border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-600 animate-in fade-in dark:border-red-800 dark:bg-red-950/50 dark:text-red-300"
                >
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                  {needsReverification && step !== 1 && (
                    <button
                      type="button"
                      onClick={() => goToStep(1)}
                      className="self-start rounded-lg border border-red-300 bg-white px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100 transition dark:border-red-700 dark:bg-[#1A1020] dark:text-red-300 dark:hover:bg-red-950/70"
                    >
                      Request a New OTP
                    </button>
                  )}
                </div>
              )}

              {/* Success Notification */}
              {resendNotice && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mb-4 flex items-center gap-2 rounded-[12px] border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-700 animate-in fade-in dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>{resendNotice}</span>
                </div>
              )}

              {/* =====================================================================
                  STEP 1: FORGOT PASSWORD (Enter Phone / Email)
                  ===================================================================== */}
              {step === 1 && (
                <div>
                  <div className="text-center mb-4">
                    <h2 className="text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl dark:text-[#F8FAFC]">
                      Forgot Password
                    </h2>
                    <p className="mt-1.5 text-xs sm:text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
                      Reset your account password in a few simple steps.
                    </p>
                  </div>

                  {/* Channel Toggle Tabs */}
                  <div className="grid grid-cols-2 p-1 rounded-[14px] bg-[#F1F3F9] border border-[#E2E8F0] mb-4 dark:bg-[#0E1126] dark:border-[#262B4D]">
                    <button
                      type="button"
                      onClick={() => {
                        setChannel("phone");
                        setErrorMessage(null);
                        setNeedsReverification(false);
                      }}
                      className={cn(
                        "flex items-center justify-center gap-2 py-2.5 rounded-[10px] text-xs font-bold transition-all",
                        channel === "phone"
                          ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-sm"
                          : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]",
                      )}
                    >
                      <Smartphone className="h-4 w-4" />
                      <span>Mobile Number</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setChannel("email");
                        setErrorMessage(null);
                        setNeedsReverification(false);
                      }}
                      className={cn(
                        "flex items-center justify-center gap-2 py-2.5 rounded-[10px] text-xs font-bold transition-all",
                        channel === "email"
                          ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-sm"
                          : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]",
                      )}
                    >
                      <Mail className="h-4 w-4" />
                      <span>Email Address</span>
                    </button>
                  </div>

                  {/* Step 1 Form */}
                  <form onSubmit={handleSendOtp} className="space-y-4">
                    {channel === "phone" ? (
                      <div>
                        <label
                          htmlFor="forgot-password-phone-input"
                          className="block text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]"
                        >
                          Mobile Number <span className="text-red-500">*</span>
                        </label>
                        <div className="flex gap-2">
                          <CountryCodeSelect
                            value={countryDialCode}
                            onChange={(c) => {
                              setCountryDialCode(c.dialCode);
                              const formattedPhone = phoneDigits.trim().startsWith("+")
                                ? phoneDigits.trim()
                                : `${c.dialCode} ${phoneDigits}`.trim();
                              setPhone(formattedPhone);
                            }}
                          />
                          <div className="relative flex-1">
                            <input
                              id="forgot-password-phone-input"
                              type="tel"
                              autoComplete="tel-national"
                              value={phoneDigits}
                              onChange={(e) => {
                                const val = e.target.value;
                                setPhoneDigits(val);
                                const formattedPhone = val.trim().startsWith("+")
                                  ? val.trim()
                                  : `${countryDialCode} ${val}`.trim();
                                setPhone(formattedPhone);
                              }}
                              placeholder="98765 43210"
                              className="w-full rounded-[12px] border border-[#E2E8F0] bg-white px-3.5 py-3 text-sm font-semibold text-[#0F172A] shadow-xs transition focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B]"
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label
                          htmlFor="forgot-password-email-input"
                          className="block text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]"
                        >
                          Email Address <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B] dark:text-[#94A3B8]" />
                          <input
                            id="forgot-password-email-input"
                            type="email"
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="principal@sunriseis.edu.in"
                            className="w-full rounded-[12px] border border-[#E2E8F0] bg-white pl-10 pr-3.5 py-3 text-sm font-semibold text-[#0F172A] shadow-xs transition focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B]"
                          />
                        </div>
                      </div>
                    )}

                    {/* Primary Submit Button */}
                    <Button
                      type="submit"
                      variant="gradient"
                      disabled={isLoading}
                      className="w-full rounded-[14px] py-3.5 text-sm font-bold shadow-md shadow-purple-500/25 flex items-center justify-center gap-2 hover:opacity-95 transition-all mt-2"
                    >
                      <Send className="h-4 w-4" />
                      <span>{isLoading ? "Sending OTP..." : "Send OTP"}</span>
                    </Button>

                    {/* Divider with 'or' */}
                    <div className="relative flex items-center justify-center my-4">
                      <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-[#E2E8F0] dark:border-[#262B4D]" />
                      </div>
                      <span className="relative bg-white px-3 text-xs font-semibold text-[#64748B] dark:bg-[#0F172A] dark:text-[#94A3B8]">
                        or
                      </span>
                    </div>

                    {/* Secondary Action: Back to Login */}
                    <Link
                      href="/login"
                      className="flex items-center justify-center gap-2 w-full rounded-[14px] border-[1.5px] border-[#E2E8F0] bg-white py-3 text-sm font-bold text-[#4666E5] hover:border-[#4666E5] hover:bg-[#F6F2FF] transition-all dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD] dark:hover:border-[#1FA2FF] dark:hover:bg-[#162036]"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Back to Login</span>
                    </Link>
                  </form>

                  {/* Security Trust Callout */}
                  <div className="mt-4 flex items-start gap-3 rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFF] p-3.5 dark:border-[#2E2A5C] dark:bg-[#0B1222]">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#F6F2FF] text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        Your data is secure
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                        We use OTP verification to ensure only you can reset your password.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* =====================================================================
                  STEP 2: VERIFY OTP
                  ===================================================================== */}
              {step === 2 && (
                <div>
                  <div className="text-center mb-4">
                    <h2 className="text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl dark:text-[#F8FAFC]">
                      Verify OTP
                    </h2>
                    <p className="mt-1.5 text-xs sm:text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
                      We&apos;ve sent a 6-digit OTP to{" "}
                      <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{recipientDisplay}</span>.
                    </p>
                  </div>

                  <form onSubmit={handleVerifyOtp} className="space-y-4">
                    {/* 6 Digit OTP Inputs */}
                    <div className="flex items-center justify-between gap-1.5 sm:gap-2.5 max-w-[340px] mx-auto w-full my-4">
                      {otp.map((digit, index) => (
                        <input
                          key={index}
                          ref={(el) => {
                            otpInputRefs.current[index] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          maxLength={1}
                          value={digit}
                          onChange={(e) => handleOtpChange(index, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(index, e)}
                          onPaste={handleOtpPaste}
                          aria-label={`Digit ${index + 1}`}
                          className={cn(
                            "h-11 sm:h-13 w-10 sm:w-12 flex-1 min-w-0 max-w-[48px] text-center text-lg sm:text-xl font-black text-[#0F172A] rounded-[12px] border bg-white shadow-xs transition-all outline-none dark:bg-[#0B1222] dark:text-[#F8FAFC]",
                            digit
                              ? "border-[#7A38E5] ring-2 ring-[#7A38E5]/20 dark:border-[#1FA2FF] dark:ring-[#1FA2FF]/30"
                              : "border-[#E2E8F0] focus:border-[#7A38E5] focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:focus:border-[#1FA2FF] dark:focus:ring-[#1FA2FF]/30",
                          )}
                        />
                      ))}
                    </div>

                    {/* Resend Countdown Timer */}
                    <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                      <Clock className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
                      {isLoading ? (
                        <span className="inline-flex items-center gap-1 text-[#7A38E5] dark:text-[#29D8F5]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Sending code...</span>
                        </span>
                      ) : resendTimer > 0 ? (
                        <span>
                          Resend OTP in 00:
                          {resendTimer < 10 ? `0${resendTimer}` : resendTimer}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={handleResendOtp}
                          disabled={isLoading}
                          className="text-[#7A38E5] font-bold hover:underline dark:text-[#29D8F5]"
                        >
                          Resend OTP
                        </button>
                      )}
                    </div>

                    {/* Change Verification Method Link */}
                    <div className="flex justify-center pt-1 pb-2">
                      <button
                        type="button"
                        onClick={() => goToStep(1)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7A38E5] hover:underline dark:text-[#29D8F5]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Change Verification Method</span>
                      </button>
                    </div>

                    {/* Verify Primary CTA */}
                    <Button
                      type="submit"
                      variant="gradient"
                      disabled={isLoading}
                      className="w-full rounded-[14px] py-3.5 text-sm font-bold shadow-md shadow-purple-500/25 flex items-center justify-center gap-2 hover:opacity-95 transition-all"
                    >
                      <Check className="h-4 w-4" />
                      <span>Verify</span>
                    </Button>

                    {/* Back Secondary Button */}
                    <button
                      type="button"
                      onClick={() => goToStep(1)}
                      className="flex items-center justify-center gap-2 w-full rounded-[14px] border-[1.5px] border-[#E2E8F0] bg-white py-3 text-sm font-bold text-[#4666E5] hover:border-[#4666E5] hover:bg-[#F6F2FF] transition-all dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD] dark:hover:border-[#1FA2FF] dark:hover:bg-[#162036]"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Back</span>
                    </button>
                  </form>

                  {/* Security Trust Callout */}
                  <div className="mt-4 flex items-start gap-3 rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFF] p-3.5 dark:border-[#2E2A5C] dark:bg-[#0B1222]">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#F6F2FF] text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        Your data is secure
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                        We use OTP verification to ensure only you can access your account.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* =====================================================================
                  STEP 3: VERIFICATION GATE OR CREATE NEW PASSWORD
                  ===================================================================== */}
              {step === 3 && !hasHydratedState && (
                <div className="py-4 flex flex-col items-center justify-center text-center gap-3">
                  <Loader2 className="h-7 w-7 animate-spin text-[#7A38E5] dark:text-[#29D8F5]" />
                  <p className="text-xs sm:text-sm font-semibold text-[#475569] dark:text-[#94A3B8]">
                    Checking your verification session...
                  </p>
                </div>
              )}

              {showUnverifiedStep3Gate && (
                <div>
                  <div className="text-center mb-4">
                    <h2 className="text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl dark:text-[#F8FAFC]">
                      Verification Required
                    </h2>
                    <p className="mt-1.5 text-xs sm:text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
                      Verify your mobile number or email address before setting a new password.
                    </p>
                  </div>

                  <div className="mb-4 flex items-start gap-3 rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFF] p-4 dark:border-[#2E2A5C] dark:bg-[#0B1222]">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#FEF3C7] text-[#B45309] ring-1 ring-[#FDE68A] dark:bg-[#2E2110] dark:text-[#FBBF24] dark:ring-[#78350F]">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        No active OTP verification session
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                        To protect your account, password resets require a verified 6-digit OTP sent
                        to your registered mobile number or email address.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <Link
                      href="/forgot-password?step=1"
                      onClick={(e) => {
                        if (
                          typeof window !== "undefined" &&
                          window.location.pathname === "/forgot-password"
                        ) {
                          e.preventDefault();
                          goToStep(1);
                        }
                      }}
                      className="flex items-center justify-center gap-2 w-full rounded-[14px] bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] py-3.5 text-sm font-bold text-white shadow-lg shadow-purple-500/25 hover:from-[#6528C8] hover:to-[#1E40AF] hover:shadow-xl transition-all"
                    >
                      <ArrowRight className="h-4 w-4" />
                      <span>Verify Your Account</span>
                    </Link>

                    <Link
                      href="/login"
                      className="flex items-center justify-center gap-2 w-full rounded-[14px] border-[1.5px] border-[#E2E8F0] bg-white py-3 text-sm font-bold text-[#4666E5] hover:border-[#4666E5] hover:bg-[#F6F2FF] transition-all dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD] dark:hover:border-[#1FA2FF] dark:hover:bg-[#162036]"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Back to Login</span>
                    </Link>
                  </div>
                </div>
              )}

              {showVerifiedPasswordForm && (
                <div>
                  <div className="text-center mb-4">
                    <h2 className="text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl dark:text-[#F8FAFC]">
                      Create New Password
                    </h2>
                    <p className="mt-1.5 text-xs sm:text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
                      Your account is verified. Now set a new password.
                    </p>
                  </div>

                  <form onSubmit={handleCreatePassword} className="space-y-4">
                    {/* Accessible hidden username field so password managers and assistive tools associate the reset with the verified account */}
                    <input
                      type={channel === "email" ? "email" : "tel"}
                      name="username"
                      autoComplete="username"
                      value={recipientDisplay}
                      readOnly
                      tabIndex={-1}
                      aria-hidden="true"
                      className="sr-only"
                    />
                    {/* New Password */}
                    <div>
                      <label
                        htmlFor="new-password-input"
                        className="block text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]"
                      >
                        New Password <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B] dark:text-[#94A3B8]" />
                        <input
                          id="new-password-input"
                          name="newPassword"
                          autoComplete="new-password"
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter new password"
                          className="w-full rounded-[12px] border border-[#E2E8F0] bg-white pl-10 pr-4 py-3 text-sm font-semibold text-[#0F172A] shadow-xs transition focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                          aria-label="Toggle password visibility"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Confirm New Password */}
                    <div>
                      <label
                        htmlFor="confirm-new-password-input"
                        className="block text-xs font-bold text-[#0F172A] mb-1.5 dark:text-[#F8FAFC]"
                      >
                        Confirm New Password <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B] dark:text-[#94A3B8]" />
                        <input
                          id="confirm-new-password-input"
                          name="confirmNewPassword"
                          autoComplete="new-password"
                          type={showConfirmPassword ? "text" : "password"}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Confirm new password"
                          className="w-full rounded-[12px] border border-[#E2E8F0] bg-white pl-10 pr-4 py-3 text-sm font-semibold text-[#0F172A] shadow-xs transition focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                          aria-label="Toggle confirm password visibility"
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Password Requirements Checklist Card */}
                    <div className="rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFF] p-3.5 space-y-2 mt-4 text-left dark:border-[#2E2A5C] dark:bg-[#0B1222]">
                      <div className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        Password must contain:
                      </div>
                      <ul className="space-y-1.5 text-xs">
                        <li
                          className={cn(
                            "flex items-center gap-2 transition-colors",
                            hasMinLength
                              ? "text-[#15803D] font-semibold dark:text-emerald-400"
                              : "text-[#64748B] dark:text-[#94A3B8]",
                          )}
                        >
                          <Check
                            className={cn(
                              "h-3.5 w-3.5 shrink-0",
                              hasMinLength
                                ? "text-[#16A34A] stroke-[3] dark:text-emerald-400"
                                : "text-[#94A3B8] dark:text-[#6B7399]",
                            )}
                          />
                          <span>At least 8 characters</span>
                        </li>
                        <li
                          className={cn(
                            "flex items-center gap-2 transition-colors",
                            hasUppercase
                              ? "text-[#15803D] font-semibold dark:text-emerald-400"
                              : "text-[#64748B] dark:text-[#94A3B8]",
                          )}
                        >
                          <Check
                            className={cn(
                              "h-3.5 w-3.5 shrink-0",
                              hasUppercase
                                ? "text-[#16A34A] stroke-[3] dark:text-emerald-400"
                                : "text-[#94A3B8] dark:text-[#6B7399]",
                            )}
                          />
                          <span>At least one uppercase letter (A-Z)</span>
                        </li>
                        <li
                          className={cn(
                            "flex items-center gap-2 transition-colors",
                            hasLowercase
                              ? "text-[#15803D] font-semibold dark:text-emerald-400"
                              : "text-[#64748B] dark:text-[#94A3B8]",
                          )}
                        >
                          <Check
                            className={cn(
                              "h-3.5 w-3.5 shrink-0",
                              hasLowercase
                                ? "text-[#16A34A] stroke-[3] dark:text-emerald-400"
                                : "text-[#94A3B8] dark:text-[#6B7399]",
                            )}
                          />
                          <span>At least one lowercase letter (a-z)</span>
                        </li>
                        <li
                          className={cn(
                            "flex items-center gap-2 transition-colors",
                            hasNumber
                              ? "text-[#15803D] font-semibold dark:text-emerald-400"
                              : "text-[#64748B] dark:text-[#94A3B8]",
                          )}
                        >
                          <Check
                            className={cn(
                              "h-3.5 w-3.5 shrink-0",
                              hasNumber
                                ? "text-[#16A34A] stroke-[3] dark:text-emerald-400"
                                : "text-[#94A3B8] dark:text-[#6B7399]",
                            )}
                          />
                          <span>At least one number (0-9)</span>
                        </li>
                        <li
                          className={cn(
                            "flex items-center gap-2 transition-colors",
                            hasSpecialChar
                              ? "text-[#15803D] font-semibold dark:text-emerald-400"
                              : "text-[#64748B] dark:text-[#94A3B8]",
                          )}
                        >
                          <Check
                            className={cn(
                              "h-3.5 w-3.5 shrink-0",
                              hasSpecialChar
                                ? "text-[#16A34A] stroke-[3] dark:text-emerald-400"
                                : "text-[#94A3B8] dark:text-[#6B7399]",
                            )}
                          />
                          <span>At least one special character (e.g., !@#$%^&*)</span>
                        </li>
                      </ul>
                    </div>

                    {/* Create New Password Primary CTA */}
                    <Button
                      type="submit"
                      variant="gradient"
                      disabled={isLoading}
                      className="w-full rounded-[14px] py-3.5 text-sm font-bold shadow-md shadow-purple-500/25 flex items-center justify-center gap-2 hover:opacity-95 transition-all mt-4"
                    >
                      <Check className="h-4 w-4" />
                      <span>
                        {isLoading ? "Updating Password..." : "Create New Password"}
                      </span>
                    </Button>

                    {/* Back to Login Secondary Action */}
                    <Link
                      href="/login"
                      className="flex items-center justify-center gap-2 w-full rounded-[14px] border-[1.5px] border-[#E2E8F0] bg-white py-3 text-sm font-bold text-[#4666E5] hover:border-[#4666E5] hover:bg-[#F6F2FF] transition-all dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD] dark:hover:border-[#1FA2FF] dark:hover:bg-[#162036]"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Back to Login</span>
                    </Link>
                  </form>
                </div>
              )}

              {/* =====================================================================
                  STEP 4: PASSWORD CHANGED SUCCESSFULLY (Celebration)
                  ===================================================================== */}
              {step === 4 && (
                <div className="text-center py-2">
                  {/* Glowing Checkmark with Festive Floating Confetti */}
                  <div className="relative mx-auto flex h-24 w-24 items-center justify-center mb-4">
                    {/* Glowing emerald aura */}
                    <div className="absolute inset-0 rounded-full bg-emerald-400/20 blur-xl animate-pulse" />

                    {/* Confetti Particles */}
                    <div className="absolute -top-1 -left-2 h-2.5 w-2.5 rounded-xs bg-[#1FA2FF] rotate-12" />
                    <div className="absolute -top-2 right-1 h-3 w-1.5 rounded-xs bg-[#F59E0B] -rotate-45" />
                    <div className="absolute top-1/2 -left-4 h-2 w-2 rounded-full bg-[#EC4899]" />
                    <div className="absolute top-1/3 -right-3 h-2.5 w-2 rounded-xs bg-[#10B981] rotate-45" />
                    <div className="absolute -bottom-1 right-2 h-2.5 w-2.5 rounded-xs bg-[#F97316] rotate-12" />
                    <div className="absolute bottom-2 -left-3 h-2 w-3 rounded-xs bg-[#3B82F6] -rotate-12" />

                    {/* Main Green Check Circle */}
                    <div className="relative z-10 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-tr from-[#16A34A] via-[#22C55E] to-[#4ADE80] shadow-[0_10px_25px_rgba(22,163,74,0.35)] ring-4 ring-white dark:ring-[#0F172A]">
                      <Check className="h-10 w-10 text-white stroke-[3.5]" />
                    </div>
                  </div>

                  <h2 className="text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl dark:text-[#F8FAFC]">
                    Password Changed Successfully!
                  </h2>
                  <p className="mt-2 text-xs sm:text-sm font-medium text-[#475569] max-w-sm mx-auto leading-relaxed dark:text-[#94A3B8]">
                    Your account password has been updated. Please use your new password
                    to sign in.
                  </p>

                  <div className="mt-4 space-y-3">
                    {/* Primary CTA: Go to Login */}
                    <Link
                      href="/login"
                      className="flex items-center justify-center gap-2 w-full rounded-[14px] bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] py-3.5 text-sm font-bold text-white shadow-lg shadow-purple-500/25 hover:from-[#6528C8] hover:to-[#1E40AF] hover:shadow-xl transition-all"
                    >
                      <ArrowRight className="h-4 w-4" />
                      <span>Go to Login</span>
                    </Link>

                    {/* Secondary CTA: Go to Home */}
                    <Link
                      href="/"
                      className="flex items-center justify-center gap-2 w-full rounded-[14px] border-[1.5px] border-[#E2E8F0] bg-white py-3.5 text-sm font-bold text-[#0F172A] hover:border-[#4666E5] hover:bg-[#F6F2FF] hover:text-[#4666E5] transition-all dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:border-[#1FA2FF] dark:hover:bg-[#162036]"
                    >
                      <Home className="h-4 w-4" />
                      <span>Go to Home</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Footer copyright */}
      <footer className="relative z-10 py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
        © 2026 ScholoNix. All rights reserved. · Secure Password Recovery
      </footer>
    </div>
  );
}
