"use client";

import { useCallback, useEffect, useState } from "react";

export interface WebContactVerificationState {
  userId?: string;
  name?: string;
  role?: string;
  email: string | null;
  phone: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  requiresEmailVerification: boolean;
  requiresPhoneVerification: boolean;
  requiresVerification: boolean;
  school?: {
    id: string;
    name: string;
    slug: string;
  } | null;
  hasFullSession?: boolean;
  completed?: boolean;
  redirectTo?: string;
}

export interface ContactVerificationFeedback {
  ok: boolean;
  text: string;
}

export function useContactVerification(options: {
  enabled: boolean;
  initialState?: WebContactVerificationState | null;
  onUpdated?: (next: WebContactVerificationState) => void;
  onCompleted?: (next: WebContactVerificationState) => void;
}) {
  const { enabled, initialState, onUpdated, onCompleted } = options;

  const [userName, setUserName] = useState<string>(initialState?.name ?? "");
  const [schoolInfo, setSchoolInfo] = useState<WebContactVerificationState["school"]>(
    initialState?.school ?? null,
  );
  const [emailInput, setEmailInput] = useState(initialState?.email ?? "");
  const [phoneInput, setPhoneInput] = useState(initialState?.phone ?? "");
  const [emailVerified, setEmailVerified] = useState(Boolean(initialState?.emailVerified));
  const [phoneVerified, setPhoneVerified] = useState(Boolean(initialState?.phoneVerified));
  const [hasFullSession, setHasFullSession] = useState(Boolean(initialState?.hasFullSession));
  const [completed, setCompleted] = useState(Boolean(initialState?.completed));
  const [redirectTo, setRedirectTo] = useState<string>(initialState?.redirectTo ?? "");

  const [loadingInitial, setLoadingInitial] = useState(enabled);
  const [unauthorized, setUnauthorized] = useState(false);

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

  const [feedback, setFeedback] = useState<ContactVerificationFeedback | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setFeedback(null);
    setUnauthorized(false);
    setLoadingInitial(true);

    fetch("/api/auth/verify-contacts", { credentials: "same-origin" })
      .then(async (res) => {
        if (res.status === 401) {
          if (active) setUnauthorized(true);
          return null;
        }
        return res.json();
      })
      .then((json) => {
        if (!active || !json?.success || !json.data) return;
        const d = json.data as WebContactVerificationState;
        if (d.name) setUserName(d.name);
        if (d.school !== undefined) setSchoolInfo(d.school ?? null);
        if (d.email) setEmailInput(d.email);
        if (d.phone) setPhoneInput(d.phone);
        setEmailVerified(Boolean(d.emailVerified));
        setPhoneVerified(Boolean(d.phoneVerified));
        setHasFullSession(Boolean(d.hasFullSession));
        setCompleted(Boolean(d.completed ?? (!d.requiresVerification && d.emailVerified && d.phoneVerified)));
        if (d.redirectTo) setRedirectTo(d.redirectTo);
        onUpdated?.(d);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingInitial(false);
      });

    return () => {
      active = false;
    };
  }, [enabled, onUpdated]);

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

  const sendOtp = useCallback(
    async (channel: "EMAIL" | "SMS") => {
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
        if (res.status === 401) {
          setUnauthorized(true);
          throw new Error("Your verification session has expired. Please sign in again.");
        }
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
    },
    [emailInput, phoneInput],
  );

  const verifyOtp = useCallback(
    async (channel: "EMAIL" | "SMS") => {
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
        if (res.status === 401) {
          setUnauthorized(true);
          throw new Error("Your verification session has expired. Please sign in again.");
        }
        if (!res.ok || !json?.success || !json.data) {
          throw new Error(json?.error?.message || "Invalid or expired verification code.");
        }
        const next = json.data as WebContactVerificationState;
        setEmailVerified(Boolean(next.emailVerified));
        setPhoneVerified(Boolean(next.phoneVerified));
        if (next.email) setEmailInput(next.email);
        if (next.phone) setPhoneInput(next.phone);
        if (next.school !== undefined) setSchoolInfo(next.school ?? null);
        if (next.hasFullSession !== undefined) setHasFullSession(Boolean(next.hasFullSession));
        if (next.redirectTo) setRedirectTo(next.redirectTo);

        if (channel === "EMAIL") {
          setEmailOtp("");
          setEmailOtpSent(false);
        } else {
          setPhoneOtp("");
          setPhoneOtpSent(false);
        }

        const isDone = Boolean(
          next.completed ?? (!next.requiresVerification && next.emailVerified && next.phoneVerified),
        );
        setCompleted(isDone);
        onUpdated?.(next);

        if (isDone) {
          setFeedback({ ok: true, text: "Your account is now fully verified!" });
          onCompleted?.(next);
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
    },
    [emailInput, emailOtp, onCompleted, onUpdated, phoneInput, phoneOtp],
  );

  const cancelChallenge = useCallback(async () => {
    await fetch("/api/auth/verify-contacts", {
      method: "DELETE",
      credentials: "same-origin",
    }).catch(() => {});
  }, []);

  return {
    userName,
    schoolInfo,
    emailInput,
    setEmailInput,
    phoneInput,
    setPhoneInput,
    emailVerified,
    phoneVerified,
    hasFullSession,
    completed,
    redirectTo,
    loadingInitial,
    unauthorized,
    emailOtpSent,
    emailOtp,
    setEmailOtp,
    emailCooldown,
    sendingEmail,
    verifyingEmail,
    phoneOtpSent,
    phoneOtp,
    setPhoneOtp,
    phoneCooldown,
    sendingPhone,
    verifyingPhone,
    feedback,
    sendOtp,
    verifyOtp,
    cancelChallenge,
  };
}
