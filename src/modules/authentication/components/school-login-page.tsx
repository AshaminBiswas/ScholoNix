"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
  Users,
  Info,
  Send,
  Lock,
  Smartphone,
  Mail,
  Eye,
  EyeOff,
  LogIn,
  Clock,
  Loader2,
  Pencil,
  Check,
  X,
  Monitor,
  GraduationCap,
  Building2,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";
import { CountryCodeSelect } from "@/components/ui/country-code-select";
import { BrandLogo } from "@/components/ui/brand-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";

type LoginMode = "otp" | "email" | "password" | "otp-verify";
type OtpChannel = "phone" | "email";
type LoginPersona = "teacher" | "admin";

const LOGIN_PERSONA_CONFIG: Record<
  LoginPersona,
  {
    label: string;
    title: string;
    subtitle: string;
    emailPlaceholder: string;
    idPlaceholder: string;
    icon: typeof Building2;
  }
> = {
  teacher: {
    label: "Teacher",
    title: "Teacher Sign In",
    subtitle: "Access your classes, attendance, marks, timetable, and leave requests.",
    emailPlaceholder: "teacher@sunriseis.edu.in",
    idPlaceholder: "teacher@sunriseis.edu.in or Teacher ID",
    icon: GraduationCap,
  },
  admin: {
    label: "Admin",
    title: "Admin Sign In",
    subtitle: "Sign in to manage school operations, staff, fees, transport, and reports.",
    emailPlaceholder: "principal@sunriseis.edu.in",
    idPlaceholder: "principal@sunriseis.edu.in or 9876543210",
    icon: Building2,
  },
};

function resolvePostLoginUrl(
  schoolSlug?: string | null,
  requestedCallbackUrl?: string | null,
): string {
  if (!schoolSlug) {
    return "/dashboard";
  }
  const schoolBase = `/${schoolSlug}`;
  if (
    requestedCallbackUrl &&
    (requestedCallbackUrl === schoolBase || requestedCallbackUrl.startsWith(`${schoolBase}/`))
  ) {
    return requestedCallbackUrl;
  }
  return schoolBase;
}

interface SchoolLoginPageProps {
  lockedSchoolSlug?: string;
}

export function SchoolLoginPage({ lockedSchoolSlug }: SchoolLoginPageProps = {}) {
  const router = useRouter();
  const [mode, setMode] = useState<LoginMode>("otp");
  const [loginAs, setLoginAs] = useState<LoginPersona>("teacher");
  const [otpChannel, setOtpChannel] = useState<OtpChannel>("phone");
  const [countryDialCode, setCountryDialCode] = useState<string>("+91");
  const [phoneDigits, setPhoneDigits] = useState<string>("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState<string[]>(["", "", "", "", "", ""]);
  const [resendTimer, setResendTimer] = useState<number>(0);
  const [isResendingOtp, setIsResendingOtp] = useState<boolean>(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [loginSuccess, setLoginSuccess] = useState<boolean>(false);
  const [loggedInUser, setLoggedInUser] = useState<{
    name: string;
    email?: string | null;
    phone?: string | null;
    role?: string;
    schoolName?: string;
    schoolSlug?: string;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [callbackUrl, setCallbackUrl] = useState<string>("");
  const [acceptedTerms, setAcceptedTerms] = useState<boolean>(false);
  const [termsModalOpen, setTermsModalOpen] = useState<boolean>(false);

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  // Sync mode and callbackUrl from URL query params
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const modeParam = params.get("mode");
      const channelParam = params.get("channel");
      const asParam = params.get("as");
      const cbParam = params.get("callbackUrl");

      if (cbParam) {
        setCallbackUrl(cbParam);
      }

      if (asParam === "teacher" || asParam === "admin") {
        setLoginAs(asParam);
      } else if (asParam === "staff") {
        setLoginAs("admin");
      }

      if (channelParam === "email") {
        setOtpChannel("email");
      }
      if (modeParam === "email" || modeParam === "email-otp") {
        setMode("email");
        setOtpChannel("email");
      } else if (modeParam === "password") {
        setMode("password");
      } else if (modeParam === "verify" || modeParam === "otp-verify") {
        setMode("otp-verify");
      } else if (modeParam === "otp") {
        setMode("otp");
        setOtpChannel("phone");
      }
    }
  }, []);

  // Resend OTP countdown timer
  useEffect(() => {
    if (mode === "otp-verify" && resendTimer > 0) {
      const interval = setInterval(() => {
        setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [mode, resendTimer]);

  const updateLoginAs = (persona: LoginPersona) => {
    setLoginAs(persona);
    setErrorMessage(null);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("as", persona);
      window.history.pushState(null, "", url.toString());
    }
  };

  const activePersona = LOGIN_PERSONA_CONFIG[loginAs];

  const updateMode = (newMode: LoginMode, channel?: OtpChannel) => {
    setMode(newMode);
    if (channel) {
      setOtpChannel(channel);
    } else if (newMode === "otp") {
      setOtpChannel("phone");
    } else if (newMode === "email") {
      setOtpChannel("email");
    }
    setErrorMessage(null);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("mode", newMode);
      if (channel) {
        url.searchParams.set("channel", channel);
      }
      window.history.pushState(null, "", url.toString());
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim()) {
      setErrorMessage("Please enter a valid mobile number");
      return;
    }
    if (!acceptedTerms) {
      setErrorMessage("Please accept the Terms & Conditions to continue");
      return;
    }
    setErrorMessage(null);
    setIsLoading(true);
    setOtpChannel("phone");

    try {
      const res = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, purpose: "LOGIN" }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to send OTP to mobile number");
      }
      setResendTimer(data.data?.cooldownSeconds || 60);
      updateMode("otp-verify", "phone");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to send OTP");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes("@")) {
      setErrorMessage("Please enter a valid email address");
      return;
    }
    if (!acceptedTerms) {
      setErrorMessage("Please accept the Terms & Conditions to continue");
      return;
    }
    setErrorMessage(null);
    setIsLoading(true);
    setOtpChannel("email");

    try {
      const res = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, purpose: "LOGIN" }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to send OTP to email address");
      }
      setResendTimer(data.data?.cooldownSeconds || 60);
      updateMode("otp-verify", "email");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to send OTP");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (mode !== "otp-verify") return;
    const timer = setTimeout(() => {
      otpInputRefs.current[0]?.focus();
    }, 50);
    return () => clearTimeout(timer);
  }, [mode]);

  const handleOtpChange = (val: string, index: number) => {
    const cleaned = val.replace(/\D/g, "");
    if (!cleaned && val === "") {
      const nextOtp = [...otp];
      nextOtp[index] = "";
      setOtp(nextOtp);
      return;
    }
    if (cleaned.length === 1) {
      const nextOtp = [...otp];
      nextOtp[index] = cleaned;
      setOtp(nextOtp);
      if (index < 5) {
        otpInputRefs.current[index + 1]?.focus();
      }
    } else if (cleaned.length === 6) {
      // Paste full 6-digit OTP
      setOtp(cleaned.split(""));
      otpInputRefs.current[5]?.focus();
    }
  };

  const handleOtpKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, index: number) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleResendOtp = async () => {
    if (resendTimer > 0 || isResendingOtp) return;
    setErrorMessage(null);
    setResendNotice(null);
    setIsResendingOtp(true);
    try {
      const payload =
        otpChannel === "email"
          ? { email, purpose: "LOGIN" }
          : { phone, purpose: "LOGIN" };
      const res = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to resend OTP");
      }
      setResendTimer(data.data?.cooldownSeconds || 60);
      setResendNotice("A new 6-digit verification code has been sent!");
      setTimeout(() => setResendNotice(null), 5000);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to resend OTP");
    } finally {
      setIsResendingOtp(false);
    }
  };

  const handleLoginResponse = (
    res: Response,
    data: {
      error?: { code?: string; message?: string; redirectTo?: string };
      data?: {
        requiresVerification?: boolean;
        redirectTo?: string;
        user?: {
          name: string;
          email?: string | null;
          phone?: string | null;
          role?: string;
        };
        school?: {
          name?: string;
          slug?: string;
        } | null;
      };
    },
    fallbackErrorMessage: string,
  ) => {
    const verificationPath =
      data?.error?.code === "ACCOUNT_VERIFICATION_PENDING" || data?.data?.requiresVerification
        ? data?.error?.redirectTo ||
          data?.data?.redirectTo ||
          (lockedSchoolSlug ? `/${lockedSchoolSlug}/verify-account` : "/verify-account")
        : null;

    if (verificationPath) {
      const nextUrl = callbackUrl
        ? `${verificationPath}?callbackUrl=${encodeURIComponent(callbackUrl)}`
        : verificationPath;
      router.prefetch(nextUrl as Route);
      router.push(nextUrl as Route);
      return;
    }

    if (!res.ok) {
      throw new Error(data.error?.message || fallbackErrorMessage);
    }

    const user = data.data?.user;
    if (!user) {
      throw new Error(fallbackErrorMessage);
    }

    const targetUrl =
      data.data?.redirectTo || resolvePostLoginUrl(data.data?.school?.slug, callbackUrl);
    setCallbackUrl(targetUrl);
    setLoggedInUser({
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      schoolName: data.data?.school?.name,
      schoolSlug: data.data?.school?.slug,
    });
    setLoginSuccess(true);
    router.prefetch(targetUrl as Route);
    redirectTimerRef.current = setTimeout(() => {
      router.push(targetUrl as Route);
    }, 1200);
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const entered = otp.join("");
    if (entered.length < 6) {
      setErrorMessage("Please enter all 6 digits of the OTP");
      return;
    }
    if (!acceptedTerms) {
      setErrorMessage("Please accept the Terms & Conditions to continue");
      return;
    }
    setErrorMessage(null);
    setIsLoading(true);

    try {
      const payload =
        otpChannel === "email"
          ? {
              method: "otp",
              email,
              otpCode: entered,
              acceptedTerms: true,
              termsVersion: "2026-12",
              ...(lockedSchoolSlug ? { schoolSlug: lockedSchoolSlug } : {}),
            }
          : {
              method: "otp",
              phone,
              otpCode: entered,
              acceptedTerms: true,
              termsVersion: "2026-12",
              ...(lockedSchoolSlug ? { schoolSlug: lockedSchoolSlug } : {}),
            };

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      handleLoginResponse(res, data, "Invalid or expired verification code");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Verification failed. Please check your code.");
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginId.trim()) {
      setErrorMessage("Please enter your Email Address, Mobile Number, or Login ID");
      return;
    }
    if (!password) {
      setErrorMessage("Please enter your Password");
      return;
    }
    if (!acceptedTerms) {
      setErrorMessage("Please accept the Terms & Conditions to continue");
      return;
    }
    setErrorMessage(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          method: "password",
          identifier: loginId,
          password,
          acceptedTerms: true,
          termsVersion: "2026-12",
          ...(lockedSchoolSlug ? { schoolSlug: lockedSchoolSlug } : {}),
        }),
      });
      const data = await res.json();
      handleLoginResponse(res, data, "Invalid credentials. Please verify your details.");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Invalid credentials. Please check your details.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen text-[#1E293B] overflow-x-clip dark:text-[#E2E8F0]">
      {/* Background Ambience */}
      <AtmosphericBackground />

      {/* Top Navbar */}
      <header id="login-header" className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md dark:border-[#1E293B] dark:bg-[#0E1026]/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-4 lg:px-4">
          <BrandLogo className="h-8 sm:h-9" />

          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Centered Login Container */}
      <main className="relative z-10 mx-auto flex min-h-[calc(100vh-4rem)] max-w-7xl items-center justify-center px-4 py-4 sm:px-4 lg:px-4">
        <div className="w-full max-w-[480px] rounded-[28px] border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-[0_16px_40px_rgba(15,23,42,0.08)] dark:border-[#2C325B] dark:bg-[#0F172A] dark:shadow-[0_20px_50px_rgba(2,6,23,0.6)]">
          {/* Card Brand Header */}
          <div className="mb-3 flex items-center justify-center py-1">
            <BrandLogo variant="full" imgClassName="h-8 sm:h-9" asLink={false} />
          </div>

          {/* Error Callout */}
          {errorMessage && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300">
              {errorMessage}
            </div>
          )}

          {/* Card Heading, Role Selector & Tabs when not in OTP Verification */}
          {mode !== "otp-verify" && (
            <>
              <div className="mt-4 text-center">
                <h1 className="text-2xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  {activePersona.title}
                </h1>
                <p className="mt-1 text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                  {activePersona.subtitle}
                </p>
              </div>

              {/* Role Switcher: Teacher & Admin */}
              <div className="mt-4">
                <p className="mb-1.5 text-center text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                  Login As
                </p>
                <div
                  role="tablist"
                  aria-label="Login as"
                  className="grid grid-cols-2 gap-1 rounded-[14px] border border-[#E2E8F0] bg-[#F1F3F9] p-1 dark:border-[#262B4D] dark:bg-[#0E1126]"
                >
                  {(["teacher", "admin"] as const).map((personaKey) => {
                    const config = LOGIN_PERSONA_CONFIG[personaKey];
                    const Icon = config.icon;
                    const isSelected = loginAs === personaKey;
                    return (
                      <button
                        key={personaKey}
                        id={`role-tab-${personaKey}`}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => updateLoginAs(personaKey)}
                        className={cn(
                          "flex items-center justify-center gap-1.5 rounded-[10px] py-2 px-1.5 text-[11px] sm:text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] dark:focus-visible:ring-[#29D8F5]",
                          isSelected
                            ? "bg-white text-[#7A38E5] shadow-xs dark:bg-[#1E2547] dark:text-[#29D8F5]"
                            : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]",
                        )}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{config.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Top Switcher Tabs: Mobile, Email, Password */}
              <div className="mt-3 grid grid-cols-3 gap-1 rounded-[14px] bg-[#F1F3F9] p-1 border border-[#E2E8F0] dark:bg-[#0E1126] dark:border-[#262B4D]">
                    <button
                      id="tab-signin-otp"
                      type="button"
                      onClick={() => updateMode("otp")}
                      className={cn(
                        "flex items-center justify-center gap-1.5 rounded-[10px] py-2 text-[11px] sm:text-xs font-bold transition-all",
                        mode === "otp"
                          ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-sm"
                          : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                      )}
                    >
                      <Smartphone className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Mobile</span>
                    </button>
                    <button
                      id="tab-signin-email"
                      type="button"
                      onClick={() => updateMode("email")}
                      className={cn(
                        "flex items-center justify-center gap-1.5 rounded-[10px] py-2 text-[11px] sm:text-xs font-bold transition-all",
                        mode === "email"
                          ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-sm"
                          : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                      )}
                    >
                      <Mail className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Email</span>
                    </button>
                    <button
                      id="tab-signin-password"
                      type="button"
                      onClick={() => updateMode("password")}
                      className={cn(
                        "flex items-center justify-center gap-1.5 rounded-[10px] py-2 text-[11px] sm:text-xs font-bold transition-all",
                        mode === "password"
                          ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-sm"
                          : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                      )}
                    >
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Password</span>
                    </button>
                  </div>
                </>
              )}

              {/* =======================================================================
                  STATE A: SIGN IN WITH MOBILE OTP
                  ======================================================================= */}
              {mode === "otp" && (
                <div className="mt-4 space-y-4">
                  <form onSubmit={handleSendOtp} className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          Mobile Number <span className="text-red-500">*</span>
                        </label>
                        <button
                          id="otp-mode-use-email-link"
                          type="button"
                          onClick={() => updateMode("email")}
                          className="text-[11px] font-bold text-[#7A38E5] hover:underline flex items-center gap-1 dark:text-[#29D8F5]"
                        >
                          <Mail className="h-3 w-3" />
                          <span>Use Email Address</span>
                        </button>
                      </div>
                      <div className="flex items-center rounded-[12px] border border-[#CBD5E1] bg-white px-3 py-2 shadow-xs transition-all focus-within:border-[#7A38E5] focus-within:ring-2 focus-within:ring-[#F6F2FF] dark:border-[#334155] dark:bg-[#0B1222] dark:focus-within:border-[#1FA2FF] dark:focus-within:ring-[#1FA2FF]/30">
                        {/* Interactive Country Code Selector */}
                        <div className="border-r border-[#E2E6F5] pr-2.5 dark:border-[#2A3058]">
                          <CountryCodeSelect
                            id="login-country-code-select"
                            value={countryDialCode}
                            onChange={(c) => {
                              setCountryDialCode(c.dialCode);
                              setPhone(`${c.dialCode} ${phoneDigits}`.trim());
                            }}
                          />
                        </div>
                        <input
                          id="login-otp-phone-input"
                          type="tel"
                          value={phoneDigits}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPhoneDigits(val);
                            setPhone(`${countryDialCode} ${val}`.trim());
                          }}
                          placeholder="98765 43210"
                          className="ml-3 w-full bg-transparent text-sm font-semibold text-[#0F172A] placeholder-[#9094B0] focus:outline-none dark:text-[#F8FAFC] dark:placeholder-[#94A3B8]"
                        />
                      </div>
                    </div>

                    {/* Helper Callout */}
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                      <Info className="h-3.5 w-3.5 text-[#666987] shrink-0 dark:text-[#94A3B8]" />
                      <span>We&apos;ll send a one-time password (OTP) to verify your number.</span>
                    </div>

                    {/* Terms & Conditions Consent */}
                    <label className="flex items-start gap-2.5 text-xs font-medium text-[#475569] dark:text-[#94A3B8] cursor-pointer select-none">
                      <input
                        id="otp-terms-consent-checkbox"
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => {
                          setAcceptedTerms(e.target.checked);
                          if (e.target.checked) setErrorMessage(null);
                        }}
                        className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#7A38E5] focus:ring-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222]"
                      />
                      <span>
                        I agree to the{" "}
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.preventDefault();
                            setTermsModalOpen(true);
                          }}
                          className="font-bold text-[#7A38E5] underline hover:opacity-80 dark:text-[#29D8F5]"
                        >
                          Terms &amp; Conditions
                        </button>
                      </span>
                    </label>

                    {/* Primary Button: Send OTP */}
                    <Button
                      id="send-otp-btn"
                      type="submit"
                      variant="gradient"
                      disabled={isLoading}
                      className="w-full rounded-[14px] py-3.5 text-sm font-bold shadow-md shadow-purple-500/25 flex items-center justify-center gap-2 hover:opacity-95 transition-all"
                    >
                      <Send className="h-4 w-4" />
                      <span>{isLoading ? "Sending OTP..." : "Send OTP"}</span>
                    </Button>
                  </form>
                </div>
              )}

              {/* =======================================================================
                  STATE B: SIGN IN WITH EMAIL ADDRESS
                  ======================================================================= */}
              {mode === "email" && (
                <div className="mt-4 space-y-4">
                  <form onSubmit={handleSendEmailOtp} className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          Email Address <span className="text-red-500">*</span>
                        </label>
                        <button
                          id="email-mode-use-phone-link"
                          type="button"
                          onClick={() => updateMode("otp")}
                          className="text-[11px] font-bold text-[#7A38E5] hover:underline flex items-center gap-1 dark:text-[#29D8F5]"
                        >
                          <Smartphone className="h-3 w-3" />
                          <span>Use Mobile Number</span>
                        </button>
                      </div>
                      <div className="flex items-center rounded-[12px] border border-[#CBD5E1] bg-white px-3 py-2.5 shadow-xs transition-all focus-within:border-[#7A38E5] focus-within:ring-2 focus-within:ring-[#F6F2FF] dark:border-[#334155] dark:bg-[#0B1222] dark:focus-within:border-[#1FA2FF] dark:focus-within:ring-[#1FA2FF]/30">
                        <Mail className="h-4 w-4 text-[#666987] shrink-0 dark:text-[#94A3B8]" />
                        <input
                          id="login-email-input"
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder={activePersona.emailPlaceholder}
                          className="ml-2.5 w-full bg-transparent text-sm font-semibold text-[#0F172A] placeholder-[#9094B0] focus:outline-none dark:text-[#F8FAFC] dark:placeholder-[#94A3B8]"
                        />
                      </div>
                    </div>

                    {/* Helper Callout */}
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                      <Info className="h-3.5 w-3.5 text-[#666987] shrink-0 dark:text-[#94A3B8]" />
                      <span>We&apos;ll send a 6-digit verification code (OTP) to your email address.</span>
                    </div>

                    {/* Terms & Conditions Consent */}
                    <label className="flex items-start gap-2.5 text-xs font-medium text-[#475569] dark:text-[#94A3B8] cursor-pointer select-none">
                      <input
                        id="email-terms-consent-checkbox"
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => {
                          setAcceptedTerms(e.target.checked);
                          if (e.target.checked) setErrorMessage(null);
                        }}
                        className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#7A38E5] focus:ring-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222]"
                      />
                      <span>
                        I agree to the{" "}
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.preventDefault();
                            setTermsModalOpen(true);
                          }}
                          className="font-bold text-[#7A38E5] underline hover:opacity-80 dark:text-[#29D8F5]"
                        >
                          Terms &amp; Conditions
                        </button>
                      </span>
                    </label>

                    {/* Primary Button: Send Email OTP */}
                    <Button
                      id="send-email-otp-btn"
                      type="submit"
                      variant="gradient"
                      disabled={isLoading}
                      className="w-full rounded-[14px] py-3.5 text-sm font-bold shadow-md shadow-purple-500/25 flex items-center justify-center gap-2 hover:opacity-95 transition-all"
                    >
                      <Send className="h-4 w-4" />
                      <span>{isLoading ? "Sending OTP..." : "Send Email OTP"}</span>
                    </Button>
                  </form>
                </div>
              )}

              {/* =======================================================================
                  STATE C: SIGN IN WITH PASSWORD
                  ======================================================================= */}
              {mode === "password" && (
                <div className="mt-4 space-y-4">
                  <form onSubmit={handlePasswordLogin} className="space-y-4">
                    {/* Identifier */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        Email Address or Mobile / Login ID <span className="text-red-500">*</span>
                      </label>
                      <div className="flex items-center rounded-[12px] border border-[#CBD5E1] bg-white px-3 py-2.5 shadow-xs transition-all focus-within:border-[#7A38E5] focus-within:ring-2 focus-within:ring-[#F6F2FF] dark:border-[#334155] dark:bg-[#0B1222] dark:focus-within:border-[#1FA2FF] dark:focus-within:ring-[#1FA2FF]/30">
                        <Mail className="h-4 w-4 text-[#666987] shrink-0 dark:text-[#94A3B8]" />
                        <input
                          id="login-id-input"
                          name="identifier"
                          autoComplete="username"
                          type="text"
                          value={loginId}
                          onChange={(e) => setLoginId(e.target.value)}
                          placeholder={activePersona.idPlaceholder}
                          className="ml-2.5 w-full bg-transparent text-sm font-semibold text-[#0F172A] placeholder-[#9094B0] focus:outline-none dark:text-[#F8FAFC] dark:placeholder-[#94A3B8]"
                        />
                      </div>
                    </div>

                    {/* Password */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        Password <span className="text-red-500">*</span>
                      </label>
                      <div className="flex items-center rounded-[12px] border border-[#CBD5E1] bg-white px-3 py-2.5 shadow-xs transition-all focus-within:border-[#7A38E5] focus-within:ring-2 focus-within:ring-[#F6F2FF] dark:border-[#334155] dark:bg-[#0B1222] dark:focus-within:border-[#1FA2FF] dark:focus-within:ring-[#1FA2FF]/30">
                        <Lock className="h-4 w-4 text-[#666987] shrink-0 dark:text-[#94A3B8]" />
                        <input
                          id="login-password-input"
                          name="password"
                          autoComplete="current-password"
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="ml-2.5 w-full bg-transparent text-sm font-semibold text-[#0F172A] placeholder-[#9094B0] focus:outline-none dark:text-[#F8FAFC] dark:placeholder-[#94A3B8]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="text-[#666987] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                          aria-label="Toggle password visibility"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Forgot Password Link */}
                    <div className="flex justify-end pt-0.5">
                      <Link
                        href="/forgot-password"
                        className="text-xs font-bold text-[#7A38E5] hover:underline dark:text-[#29D8F5]"
                      >
                        Forgot Password?
                      </Link>
                    </div>

                    {/* Terms & Conditions Consent */}
                    <label className="flex items-start gap-2.5 text-xs font-medium text-[#475569] dark:text-[#94A3B8] cursor-pointer select-none">
                      <input
                        id="password-terms-consent-checkbox"
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => {
                          setAcceptedTerms(e.target.checked);
                          if (e.target.checked) setErrorMessage(null);
                        }}
                        className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#7A38E5] focus:ring-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222]"
                      />
                      <span>
                        I agree to the{" "}
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.preventDefault();
                            setTermsModalOpen(true);
                          }}
                          className="font-bold text-[#7A38E5] underline hover:opacity-80 dark:text-[#29D8F5]"
                        >
                          Terms &amp; Conditions
                        </button>
                      </span>
                    </label>

                    {/* Sign In Primary CTA */}
                    <Button
                      id="password-signin-btn"
                      type="submit"
                      variant="gradient"
                      disabled={isLoading}
                      className="w-full rounded-[14px] py-3.5 text-sm font-bold shadow-md shadow-purple-500/25 flex items-center justify-center gap-2 hover:opacity-95 transition-all"
                    >
                      <LogIn className="h-4 w-4" />
                      <span>{isLoading ? "Signing in..." : "Sign In"}</span>
                    </Button>
                  </form>
                </div>
              )}

              {/* =======================================================================
                  STATE D: OTP VERIFICATION
                  ======================================================================= */}
              {mode === "otp-verify" && (
                <div className="mt-4 space-y-4">
                  <div className="text-center">
                    <h2 className="text-2xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                      OTP Verification
                    </h2>
                    <p className="mt-1 text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                      We&apos;ve sent a 6-digit OTP to{" "}
                      <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {otpChannel === "email" ? email : phone}
                      </span>.
                    </p>
                  </div>

                  <form onSubmit={handleVerifyOtp} className="space-y-4">
                    {/* Resend Notice Feedback */}
                    {resendNotice && (
                      <div className="flex items-center gap-2 rounded-[10px] bg-[#F0FDF4] border border-[#BBF7D0] px-3 py-2 text-xs font-semibold text-[#166534] dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                        <Check className="h-4 w-4 shrink-0 text-[#16A34A] dark:text-emerald-400" />
                        <span>{resendNotice}</span>
                      </div>
                    )}

                    {/* 6 Digit Input Boxes */}
                    <div className="flex items-center justify-between gap-1.5 sm:gap-2.5 max-w-[340px] mx-auto w-full py-1">
                      {otp.map((digit, idx) => (
                        <input
                          key={idx}
                          id={`otp-box-${idx}`}
                          ref={(el) => {
                            otpInputRefs.current[idx] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          maxLength={1}
                          value={digit}
                          onChange={(e) => handleOtpChange(e.target.value, idx)}
                          onKeyDown={(e) => handleOtpKeyDown(e, idx)}
                          className="h-11 sm:h-13 w-10 sm:w-12 flex-1 min-w-0 max-w-[48px] text-center text-lg sm:text-xl font-black text-[#0F172A] rounded-[12px] border border-[#CBD5E1] bg-white transition-all focus:border-2 focus:border-[#7A38E5] focus:ring-4 focus:ring-[#F6F2FF] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:focus:border-[#1FA2FF] dark:focus:ring-[#1FA2FF]/30"
                        />
                      ))}
                    </div>

                    {/* Timer & Change Destination Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#475569] pt-1 dark:text-[#94A3B8]">
                      <div className="flex items-center gap-1.5 text-[#475569] dark:text-[#94A3B8]">
                        <Clock className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
                        {isResendingOtp ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#7A38E5] dark:text-[#29D8F5]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Sending...
                          </span>
                        ) : resendTimer > 0 ? (
                          <span>Resend OTP in 00:{resendTimer.toString().padStart(2, "0")}</span>
                        ) : (
                          <button
                            type="button"
                            onClick={handleResendOtp}
                            disabled={isResendingOtp}
                            className="font-bold text-[#7A38E5] hover:underline dark:text-[#29D8F5]"
                          >
                            Resend OTP Now
                          </button>
                        )}
                      </div>

                      <button
                        id="change-mobile-btn"
                        type="button"
                        onClick={() => updateMode(otpChannel === "email" ? "email" : "otp")}
                        className="flex items-center gap-1 font-bold text-[#7A38E5] hover:underline dark:text-[#29D8F5]"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>
                          {otpChannel === "email" ? "Change Email Address" : "Change Mobile Number"}
                        </span>
                      </button>
                    </div>

                    {/* Terms & Conditions Consent */}
                    <label className="flex items-start gap-2.5 text-xs font-medium text-[#475569] dark:text-[#94A3B8] cursor-pointer select-none">
                      <input
                        id="verify-terms-consent-checkbox"
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => {
                          setAcceptedTerms(e.target.checked);
                          if (e.target.checked) setErrorMessage(null);
                        }}
                        className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#7A38E5] focus:ring-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222]"
                      />
                      <span>
                        I agree to the{" "}
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.preventDefault();
                            setTermsModalOpen(true);
                          }}
                          className="font-bold text-[#7A38E5] underline hover:opacity-80 dark:text-[#29D8F5]"
                        >
                          Terms &amp; Conditions
                        </button>
                      </span>
                    </label>

                    {/* Verify & Sign In CTA */}
                    <Button
                      id="verify-and-signin-btn"
                      type="submit"
                      variant="gradient"
                      disabled={isLoading}
                      className="w-full rounded-[14px] py-3.5 text-sm font-bold shadow-md shadow-purple-500/25 flex items-center justify-center gap-2 hover:opacity-95 transition-all"
                    >
                      <Check className="h-4 w-4 stroke-[2.5]" />
                      <span>{isLoading ? "Verifying..." : "Verify & Sign In"}</span>
                    </Button>
                  </form>

                  {/* "or" Divider */}
                  <div className="relative flex items-center justify-center py-1">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-[#E5E9F5] dark:border-[#262B4D]" />
                    </div>
                    <span className="relative bg-white px-3 text-xs font-semibold text-[#64748B] dark:bg-[#0F172A] dark:text-[#94A3B8]">
                      or
                    </span>
                  </div>

                  {/* Alternate Option: Sign in with Password */}
                  <Button
                    id="verify-switch-to-password-btn"
                    type="button"
                    variant="secondary"
                    onClick={() => updateMode("password")}
                    className="w-full rounded-[14px] border border-[#E2E8F0] py-3 text-xs font-bold text-[#0F172A] hover:bg-[#F6F2FF] hover:border-[#7A38E5] flex items-center justify-center gap-2 transition-colors dark:border-[#334155] dark:text-[#F8FAFC] dark:hover:bg-[#162036] dark:hover:border-[#1FA2FF]"
                  >
                    <Lock className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
                    <span>Sign in with Password</span>
                  </Button>
                </div>
              )}
        </div>
      </main>

      {/* =======================================================================
          STATE D: LOGIN SUCCESSFUL POPUP MODAL
          ======================================================================= */}
      {loginSuccess && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="login-success-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-in fade-in duration-200 dark:bg-black/65"
        >
          <div className="relative w-full max-w-md rounded-[28px] bg-white p-4 shadow-2xl border border-[#EAE6FD] text-center animate-in zoom-in-95 duration-200 dark:bg-[#0F172A] dark:border-[#334155]">
            {/* Close Button */}
            <button
              id="close-login-success-modal"
              type="button"
              onClick={() => {
                if (redirectTimerRef.current) {
                  clearTimeout(redirectTimerRef.current);
                  redirectTimerRef.current = null;
                }
                setLoginSuccess(false);
              }}
              className="absolute top-5 right-5 flex h-8 w-8 items-center justify-center rounded-full text-[#666987] hover:bg-[#F1F3F9] hover:text-[#0F172A] transition-colors dark:text-[#94A3B8] dark:hover:bg-[#162036] dark:hover:text-[#F8FAFC]"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Glowing Green Check Circle with Confetti */}
            <div className="relative mx-auto flex h-24 w-24 items-center justify-center pt-1">
              {/* Confetti Particles SVG */}
              <svg
                viewBox="0 0 100 100"
                className="absolute inset-0 h-full w-full pointer-events-none"
              >
                {/* Purple rectangle */}
                <rect x="22" y="16" width="4" height="4" rx="1" fill="#7A38E5" transform="rotate(25 24 18)" />
                {/* Yellow rectangle */}
                <rect x="75" y="24" width="4" height="4" rx="1" fill="#FBBF24" transform="rotate(-30 77 26)" />
                {/* Cyan circle */}
                <circle cx="20" cy="40" r="2.5" fill="#06B6D4" />
                {/* Pink circle */}
                <circle cx="82" cy="42" r="2.5" fill="#F43F5E" />
                {/* Purple dot */}
                <circle cx="78" cy="18" r="2" fill="#7A38E5" />
                {/* Yellow dot */}
                <circle cx="16" cy="30" r="2" fill="#F59E0B" />
              </svg>

              {/* Radiant Green Success Badge */}
              <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-[#22C55E] text-white shadow-lg ring-8 ring-[#DCFCE7] dark:ring-emerald-950/60">
                <Check className="h-8 w-8 stroke-[3]" />
              </div>
            </div>

            {/* Headings */}
            <h3
              id="login-success-title"
              className="mt-3 text-2xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]"
            >
              Login Successful!
            </h3>
            <p className="mt-1 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Welcome back, {loggedInUser?.name || activePersona.label}!
            </p>
            <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
              You have been signed in to {loggedInUser?.schoolName || "your school portal"}.
            </p>

            {/* 3 Quick-Access Modules */}
            <div className="mt-4 rounded-2xl border border-[#EAE6FD] bg-[#F7F6FE] p-4 dark:border-[#334155] dark:bg-[#0B1222]">
              <div className="grid grid-cols-3 divide-x divide-[#E5E0FA] dark:divide-[#262B4D]">
                <div className="flex flex-col items-center px-1 text-center">
                  <Monitor className="h-5 w-5 text-[#7A38E5] dark:text-[#29D8F5]" />
                  <span className="mt-1 text-[11px] font-bold text-[#0F172A] leading-tight dark:text-[#F8FAFC]">
                    Go to Dashboard
                  </span>
                </div>
                <div className="flex flex-col items-center px-1 text-center">
                  <GraduationCap className="h-5 w-5 text-[#7A38E5] dark:text-[#29D8F5]" />
                  <span className="mt-1 text-[11px] font-bold text-[#0F172A] leading-tight dark:text-[#F8FAFC]">
                    Manage Academics
                  </span>
                </div>
                <div className="flex flex-col items-center px-1 text-center">
                  <Users className="h-5 w-5 text-[#7A38E5] dark:text-[#29D8F5]" />
                  <span className="mt-1 text-[11px] font-bold text-[#0F172A] leading-tight dark:text-[#F8FAFC]">
                    Portal Access
                  </span>
                </div>
              </div>
            </div>

            {/* Primary Action Button */}
            <Link
              id="login-success-dashboard-btn"
              href={
                (callbackUrl ||
                  (loggedInUser?.schoolSlug ? `/${loggedInUser.schoolSlug}` : "/dashboard")) as Route
              }
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] py-3.5 text-sm font-bold text-white shadow-md shadow-purple-500/25 hover:opacity-95 cursor-pointer"
            >
              <span>Go to Dashboard</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}
      {termsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="terms-modal-heading"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E6F5] bg-white p-6 shadow-2xl dark:border-[#334155] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="terms-modal-heading"
                className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Terms &amp; Conditions
              </h3>
              <button
                type="button"
                onClick={() => setTermsModalOpen(false)}
                aria-label="Close Terms and Conditions"
                className="rounded-lg p-1 text-[#64748B] hover:bg-slate-100 dark:text-[#94A3B8] dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs font-bold text-[#7A38E5] dark:text-[#29D8F5]">
              ScholoNix Platform &amp; School Workspace Consent (v2026-12)
            </p>
            <p className="mt-3 text-xs leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
              By signing in to ScholoNix, you agree to use school academic, fee, attendance,
              communication, and live bus tracking services strictly for authorized educational or
              guardian purposes, and consent to secure session recording and school notification
              delivery in accordance with institutional policy.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="gradient"
                onClick={() => {
                  setAcceptedTerms(true);
                  setErrorMessage(null);
                  setTermsModalOpen(false);
                }}
                className="rounded-xl px-4 py-2 text-xs font-bold"
              >
                Accept &amp; Continue
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
