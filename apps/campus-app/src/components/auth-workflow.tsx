import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  isMobileRtl,
  MobileApiError,
  type MobileLocale,
  type MobileSessionPayload,
} from "@scholonix/mobile-shared";

export type AuthWorkflowStep =
  | "splash"
  | "role"
  | "login"
  | "otp_channel"
  | "otp_enter"
  | "otp_success"
  | "fp_input"
  | "fp_otp"
  | "fp_reset"
  | "fp_success";

export interface AuthWorkflowApi {
  login: (payload: {
    identifier: string;
    password: string;
    schoolSlug?: string;
    appSurface: "campus" | "driver";
  }) => Promise<MobileSessionPayload>;
  loginWithOtp: (payload: {
    identifier: string;
    verificationToken: string;
    channel: "EMAIL" | "SMS";
    schoolSlug?: string;
    appSurface: "campus" | "driver";
  }) => Promise<MobileSessionPayload>;
  sendOtp: (payload: {
    identifier: string;
    channel: "EMAIL" | "SMS";
    purpose: "LOGIN" | "PASSWORD_RESET";
  }) => Promise<{ success: boolean; message?: string }>;
  verifyOtp: (payload: {
    identifier: string;
    channel: "EMAIL" | "SMS";
    purpose: "LOGIN" | "PASSWORD_RESET";
    code: string;
  }) => Promise<{
    success: boolean;
    verified: boolean;
    data?: { verificationToken?: string };
  }>;
  resetPassword: (payload: {
    recipient: string;
    channel: "phone" | "email";
    verificationToken: string;
    password: string;
    confirmPassword: string;
  }) => Promise<{ success: boolean; message?: string }>;
}

interface AuthWorkflowProps {
  locale: MobileLocale;
  onChangeLocale: (lang: MobileLocale) => void;
  isDark: boolean;
  api: AuthWorkflowApi;
  onAuthenticated: (session: MobileSessionPayload, rememberMe: boolean) => void;
}

export function AuthWorkflow({
  locale,
  onChangeLocale,
  isDark,
  api,
  onAuthenticated,
}: AuthWorkflowProps) {
  const [step, setStep] = useState<AuthWorkflowStep>("splash");
  const [roleChoice, setRoleChoice] = useState<"STUDENT" | "PARENT" | "TEACHER">("PARENT");
  const [schoolSlug, setSchoolSlug] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [otpChannel, setOtpChannel] = useState<"SMS" | "EMAIL">("SMS");
  const [otpCode, setOtpCode] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);
  const [pendingSession, setPendingSession] = useState<MobileSessionPayload | null>(null);

  const [fpVerificationToken, setFpVerificationToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setTimeout(() => setResendSeconds((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  const rtl = isMobileRtl(locale);
  const bg = isDark ? "#0A0F1F" : "#F3F0FF";
  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const hasMinLen = newPassword.length >= 8;
  const hasUpper = /[A-Z]/.test(newPassword);
  const hasNumber = /[0-9]/.test(newPassword);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  const handlePasswordLogin = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const nextSession = await api.login({
        identifier: identifier.trim(),
        password,
        schoolSlug: schoolSlug.trim() || undefined,
        appSurface: "campus",
      });
      onAuthenticated(nextSession, rememberMe);
    } catch (err) {
      setErrorMsg(
        err instanceof MobileApiError ? err.message : "Unable to sign in. Check credentials.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (purpose: "LOGIN" | "PASSWORD_RESET", nextStep: AuthWorkflowStep) => {
    setErrorMsg(null);
    const cleanId = identifier.trim();
    if (cleanId.length < 3) {
      setErrorMsg("Please enter your registered mobile number or email address.");
      return;
    }
    const resolvedChannel: "SMS" | "EMAIL" =
      purpose === "PASSWORD_RESET"
        ? cleanId.includes("@")
          ? "EMAIL"
          : "SMS"
        : otpChannel;
    if (purpose === "PASSWORD_RESET") {
      setOtpChannel(resolvedChannel);
    }
    setLoading(true);
    try {
      await api.sendOtp({
        identifier: cleanId,
        channel: resolvedChannel,
        purpose,
      });
      setOtpCode("");
      setResendSeconds(30);
      setStep(nextStep);
    } catch (err) {
      setErrorMsg(err instanceof MobileApiError ? err.message : "Failed to send OTP.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyLoginOtp = async () => {
    setErrorMsg(null);
    const cleanCode = otpCode.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMsg("Enter the 6-digit verification code.");
      return;
    }
    setLoading(true);
    try {
      const verified = await api.verifyOtp({
        identifier: identifier.trim(),
        channel: otpChannel,
        purpose: "LOGIN",
        code: cleanCode,
      });
      const token = verified.data?.verificationToken;
      if (!token) {
        setErrorMsg("Verification token missing. Please request a new OTP.");
        return;
      }
      const nextSession = await api.loginWithOtp({
        identifier: identifier.trim(),
        verificationToken: token,
        channel: otpChannel,
        schoolSlug: schoolSlug.trim() || undefined,
        appSurface: "campus",
      });
      setPendingSession(nextSession);
      setStep("otp_success");
    } catch (err) {
      setErrorMsg(err instanceof MobileApiError ? err.message : "Invalid or expired OTP.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyResetOtp = async () => {
    setErrorMsg(null);
    const cleanCode = otpCode.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMsg("Enter the 6-digit verification code.");
      return;
    }
    setLoading(true);
    try {
      const verified = await api.verifyOtp({
        identifier: identifier.trim(),
        channel: otpChannel,
        purpose: "PASSWORD_RESET",
        code: cleanCode,
      });
      const token = verified.data?.verificationToken;
      if (!token) {
        setErrorMsg("Verification token missing. Please request a new OTP.");
        return;
      }
      setFpVerificationToken(token);
      setStep("fp_reset");
    } catch (err) {
      setErrorMsg(err instanceof MobileApiError ? err.message : "Invalid or expired OTP.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    setErrorMsg(null);
    if (!hasMinLen || !hasUpper || !hasNumber || !passwordsMatch) {
      setErrorMsg("Please meet all password requirements and confirm password.");
      return;
    }
    setLoading(true);
    try {
      await api.resetPassword({
        recipient: identifier.trim(),
        channel: otpChannel === "EMAIL" ? "email" : "phone",
        verificationToken: fpVerificationToken,
        password: newPassword,
        confirmPassword,
      });
      setStep("fp_success");
    } catch (err) {
      setErrorMsg(err instanceof MobileApiError ? err.message : "Failed to update password.");
    } finally {
      setLoading(false);
    }
  };

  // STEP 1: Splash Screen
  if (step === "splash") {
    return (
      <View style={[styles.splashRoot, { backgroundColor: bg, direction: rtl ? "rtl" : "ltr" }]}>
        <View style={styles.topLangRow}>
          {(["en", "hi", "ar"] as const).map((lang) => (
            <Pressable
              key={lang}
              onPress={() => onChangeLocale(lang)}
              style={[
                styles.langChip,
                { backgroundColor: locale === lang ? "#7A38E5" : card },
              ]}
            >
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: "800",
                  color: locale === lang ? "#FFFFFF" : textPrimary,
                }}
              >
                {lang.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border, alignItems: "center" }]}>
          <View style={styles.logoBadge}>
            <Text style={{ fontSize: 28 }}>📖✨</Text>
          </View>
          <Text style={styles.brandTitle}>ScholoNix</Text>
          <Text style={[styles.subtitle, { color: textPrimary, fontWeight: "700" }]}>
            Student &amp; Parent App
          </Text>
          <View style={[styles.illustrationBox, { backgroundColor: subCard }]}>
            <Text style={{ fontSize: 44 }}>🎓📚</Text>
            <Text style={[styles.tagline, { color: "#6366F1" }]}>
              Learn  ·  Track  ·  Engage
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => {
            setErrorMsg(null);
            setStep("role");
          }}
          style={styles.primaryBtn}
        >
          <Text style={styles.primaryBtnText}>Get Started  →</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[
        styles.scrollRoot,
        { backgroundColor: bg, direction: rtl ? "rtl" : "ltr" },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
        {/* STEP 2: Role Selection */}
        {step === "role" && (
          <>
            <Pressable onPress={() => setStep("splash")} style={styles.backBtn}>
              <Text style={[styles.backText, { color: textMuted }]}>← Back</Text>
            </Pressable>
            <View style={[styles.iconCircle, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
              <Text style={{ fontSize: 24 }}>📖</Text>
            </View>
            <Text style={[styles.stepTitle, { color: textPrimary }]}>Get Started</Text>
            <Text style={[styles.subtitle, { color: textMuted }]}>
              Choose your role to continue
            </Text>

            {(
              [
                { id: "STUDENT" as const, icon: "🎓", title: "I'm a Student", sub: "Class 9+ standalone portal" },
                { id: "PARENT" as const, icon: "👨‍👩‍👧", title: "I'm a Parent", sub: "Track children, fees & transport" },
                { id: "TEACHER" as const, icon: "👩‍🏫", title: "I'm a Teacher / Staff", sub: "Classes, timetable & duties" },
              ] as const
            ).map((item) => (
              <Pressable
                key={item.id}
                onPress={() => {
                  setRoleChoice(item.id);
                  setErrorMsg(null);
                  setStep("login");
                }}
                style={[styles.roleOptionCard, { backgroundColor: subCard, borderColor: border }]}
              >
                <View style={styles.roleEmojiBox}>
                  <Text style={{ fontSize: 22 }}>{item.icon}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.roleOptionTitle, { color: textPrimary }]}>{item.title}</Text>
                  <Text style={[styles.roleOptionSub, { color: textMuted }]}>{item.sub}</Text>
                </View>
                <Text style={[styles.chevron, { color: "#6366F1" }]}>›</Text>
              </Pressable>
            ))}
          </>
        )}

        {/* STEP 3: Login */}
        {step === "login" && (
          <>
            <Pressable onPress={() => setStep("role")} style={styles.backBtn}>
              <Text style={[styles.backText, { color: textMuted }]}>← Role ({roleChoice})</Text>
            </Pressable>
            <Text style={styles.brandTitleSmall}>ScholoNix</Text>
            <Text style={[styles.stepTitle, { color: textPrimary }]}>Welcome Back</Text>
            <Text style={[styles.subtitle, { color: textMuted }]}>
              Sign in to your {roleChoice.toLowerCase()} account
            </Text>

            {roleChoice === "STUDENT" && (
              <View style={[styles.warnBox, { backgroundColor: isDark ? "#1E1B4B" : "#FEF3C7" }]}>
                <Text style={{ fontSize: 11.5, fontWeight: "600", color: isDark ? "#E0E7FF" : "#92400E" }}>
                  Students in Nursery–Class 8 (or aged 5–16) must sign in via the Parent role.
                </Text>
              </View>
            )}

            <TextInput
              value={schoolSlug}
              onChangeText={setSchoolSlug}
              placeholder="School Code / Slug (optional)"
              placeholderTextColor={textMuted}
              autoCapitalize="none"
              style={[styles.input, { color: textPrimary, borderColor: border, backgroundColor: subCard }]}
            />
            <TextInput
              value={identifier}
              onChangeText={setIdentifier}
              placeholder="Email or Mobile Number"
              placeholderTextColor={textMuted}
              autoCapitalize="none"
              style={[styles.input, { color: textPrimary, borderColor: border, backgroundColor: subCard }]}
            />
            <View style={[styles.passwordWrap, { borderColor: border, backgroundColor: subCard }]}>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Password"
                placeholderTextColor={textMuted}
                secureTextEntry={!showPassword}
                style={[styles.passwordInput, { color: textPrimary }]}
              />
              <Pressable onPress={() => setShowPassword((prev) => !prev)}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: textMuted }}>
                  {showPassword ? "Hide" : "Show"}
                </Text>
              </Pressable>
            </View>

            <View style={styles.loginMetaRow}>
              <Pressable onPress={() => setRememberMe((prev) => !prev)} style={styles.rememberRow}>
                <View
                  style={[
                    styles.checkbox,
                    {
                      borderColor: rememberMe ? "#6366F1" : border,
                      backgroundColor: rememberMe ? "#6366F1" : "transparent",
                    },
                  ]}
                >
                  {rememberMe ? <Text style={{ color: "#FFFFFF", fontSize: 10 }}>✓</Text> : null}
                </View>
                <Text style={{ fontSize: 12, color: textMuted, fontWeight: "600" }}>Remember me</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setErrorMsg(null);
                  setStep("fp_input");
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#6366F1" }}>
                  Forgot Password?
                </Text>
              </Pressable>
            </View>

            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

            <Pressable onPress={handlePasswordLogin} disabled={loading} style={styles.primaryBtn}>
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Login</Text>
              )}
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={[styles.dividerLine, { backgroundColor: border }]} />
              <Text style={{ fontSize: 12, color: textMuted }}>or</Text>
              <View style={[styles.dividerLine, { backgroundColor: border }]} />
            </View>

            <Pressable
              onPress={() => {
                setErrorMsg(null);
                setStep("otp_channel");
              }}
              style={[styles.secondaryBtn, { borderColor: border, backgroundColor: subCard }]}
            >
              <Text style={{ fontSize: 13.5, fontWeight: "800", color: textPrimary }}>
                📱  Login with OTP
              </Text>
            </Pressable>
          </>
        )}

        {/* STEP 4: Choose Verification Channel */}
        {step === "otp_channel" && (
          <>
            <Pressable onPress={() => setStep("login")} style={styles.backBtn}>
              <Text style={[styles.backText, { color: textMuted }]}>← Back</Text>
            </Pressable>
            <View style={[styles.iconCircle, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
              <Text style={{ fontSize: 24 }}>🛡️</Text>
            </View>
            <Text style={[styles.stepTitle, { color: textPrimary }]}>Verify Your Identity</Text>
            <Text style={[styles.subtitle, { color: textMuted }]}>
              Choose how you want to receive the verification code
            </Text>

            <TextInput
              value={identifier}
              onChangeText={setIdentifier}
              placeholder={otpChannel === "SMS" ? "Mobile Number (+91...)" : "Email Address"}
              placeholderTextColor={textMuted}
              autoCapitalize="none"
              style={[styles.input, { color: textPrimary, borderColor: border, backgroundColor: subCard }]}
            />

            {(
              [
                {
                  id: "SMS" as const,
                  icon: "📱",
                  title: "Verify Mobile Number",
                  sub: "Get OTP on your mobile",
                },
                {
                  id: "EMAIL" as const,
                  icon: "✉️",
                  title: "Verify Email Address",
                  sub: "Get OTP on your email",
                },
              ] as const
            ).map((opt) => {
              const active = otpChannel === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => setOtpChannel(opt.id)}
                  style={[
                    styles.roleOptionCard,
                    {
                      backgroundColor: subCard,
                      borderColor: active ? "#6366F1" : border,
                      borderWidth: active ? 1.5 : 1,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 20 }}>{opt.icon}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.roleOptionTitle, { color: textPrimary }]}>{opt.title}</Text>
                    <Text style={[styles.roleOptionSub, { color: textMuted }]}>{opt.sub}</Text>
                  </View>
                  <View
                    style={[
                      styles.radioOuter,
                      { borderColor: active ? "#6366F1" : border },
                    ]}
                  >
                    {active ? <View style={styles.radioInner} /> : null}
                  </View>
                </Pressable>
              );
            })}

            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

            <Pressable
              onPress={() => void handleSendOtp("LOGIN", "otp_enter")}
              disabled={loading}
              style={styles.primaryBtn}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Continue</Text>
              )}
            </Pressable>
          </>
        )}

        {/* STEP 5 & FP STEP 2: Enter 6-Digit OTP */}
        {(step === "otp_enter" || step === "fp_otp") && (
          <>
            <Pressable
              onPress={() => setStep(step === "otp_enter" ? "otp_channel" : "fp_input")}
              style={styles.backBtn}
            >
              <Text style={[styles.backText, { color: textMuted }]}>← Back</Text>
            </Pressable>
            <View style={[styles.iconCircle, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
              <Text style={{ fontSize: 24 }}>📩</Text>
            </View>
            <Text style={[styles.stepTitle, { color: textPrimary }]}>
              Enter Verification Code
            </Text>
            <Text style={[styles.subtitle, { color: textMuted }]}>
              We&apos;ve sent a 6-digit OTP to {identifier.trim()}
            </Text>

            <View style={styles.otpBoxesRow}>
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <View
                  key={idx}
                  style={[
                    styles.otpBox,
                    {
                      backgroundColor: subCard,
                      borderColor: otpCode[idx] ? "#6366F1" : border,
                    },
                  ]}
                >
                  <Text style={[styles.otpDigit, { color: textPrimary }]}>
                    {otpCode[idx] || "•"}
                  </Text>
                </View>
              ))}
            </View>

            <TextInput
              value={otpCode}
              onChangeText={(val) => setOtpCode(val.replace(/[^0-9]/g, "").slice(0, 6))}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="Enter 6-digit OTP"
              placeholderTextColor={textMuted}
              style={[
                styles.input,
                {
                  color: textPrimary,
                  borderColor: border,
                  backgroundColor: subCard,
                  textAlign: "center",
                  letterSpacing: 6,
                  fontWeight: "800",
                },
              ]}
            />

            <Pressable
              disabled={resendSeconds > 0 || loading}
              onPress={() =>
                void handleSendOtp(step === "otp_enter" ? "LOGIN" : "PASSWORD_RESET", step)
              }
            >
              <Text style={{ fontSize: 12, fontWeight: "700", textAlign: "center", color: "#6366F1" }}>
                {resendSeconds > 0
                  ? `Resend OTP in 00:${String(resendSeconds).padStart(2, "0")}`
                  : "Resend OTP"}
              </Text>
            </Pressable>

            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

            <Pressable
              onPress={() =>
                void (step === "otp_enter" ? handleVerifyLoginOtp() : handleVerifyResetOtp())
              }
              disabled={loading}
              style={styles.primaryBtn}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Verify</Text>
              )}
            </Pressable>
          </>
        )}

        {/* STEP 6: Verification Successful */}
        {step === "otp_success" && (
          <>
            <View style={styles.successCircle}>
              <Text style={{ fontSize: 30, color: "#FFFFFF" }}>✓</Text>
            </View>
            <Text style={[styles.stepTitle, { color: textPrimary }]}>
              Verification Successful
            </Text>
            <Text style={[styles.subtitle, { color: textMuted }]}>
              Your identity has been verified successfully.
            </Text>
            <View style={[styles.roleOptionCard, { backgroundColor: subCard, borderColor: border }]}>
              <Text style={{ fontSize: 18 }}>✅</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.roleOptionTitle, { color: textPrimary }]}>
                  {otpChannel === "EMAIL" ? "Email Verified" : "Mobile Number Verified"}
                </Text>
                <Text style={[styles.roleOptionSub, { color: textMuted }]}>{identifier.trim()}</Text>
              </View>
            </View>
            <Pressable
              onPress={() => {
                if (pendingSession) {
                  onAuthenticated(pendingSession, rememberMe);
                }
              }}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>Continue to App</Text>
            </Pressable>
          </>
        )}

        {/* FORGOT PASSWORD STEP 1 */}
        {step === "fp_input" && (
          <>
            <Pressable onPress={() => setStep("login")} style={styles.backBtn}>
              <Text style={[styles.backText, { color: textMuted }]}>← Back to Login</Text>
            </Pressable>
            <View style={[styles.iconCircle, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
              <Text style={{ fontSize: 24 }}>🔒</Text>
            </View>
            <Text style={[styles.stepTitle, { color: textPrimary }]}>Forgot Password?</Text>
            <Text style={[styles.subtitle, { color: textMuted }]}>
              No worries! Enter your registered email or mobile number.
            </Text>
            <TextInput
              value={identifier}
              onChangeText={setIdentifier}
              placeholder="Email or Mobile Number"
              placeholderTextColor={textMuted}
              autoCapitalize="none"
              style={[styles.input, { color: textPrimary, borderColor: border, backgroundColor: subCard }]}
            />
            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
            <Pressable
              onPress={() => void handleSendOtp("PASSWORD_RESET", "fp_otp")}
              disabled={loading}
              style={styles.primaryBtn}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Send OTP</Text>
              )}
            </Pressable>
          </>
        )}

        {/* FORGOT PASSWORD STEP 3: Reset Password */}
        {step === "fp_reset" && (
          <>
            <Pressable onPress={() => setStep("fp_otp")} style={styles.backBtn}>
              <Text style={[styles.backText, { color: textMuted }]}>← Back</Text>
            </Pressable>
            <View style={[styles.iconCircle, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
              <Text style={{ fontSize: 24 }}>🔑</Text>
            </View>
            <Text style={[styles.stepTitle, { color: textPrimary }]}>Reset Password</Text>
            <Text style={[styles.subtitle, { color: textMuted }]}>
              Create a new password for your account.
            </Text>

            <View style={[styles.passwordWrap, { borderColor: border, backgroundColor: subCard }]}>
              <TextInput
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="New Password"
                placeholderTextColor={textMuted}
                secureTextEntry={!showNewPassword}
                style={[styles.passwordInput, { color: textPrimary }]}
              />
              <Pressable onPress={() => setShowNewPassword((prev) => !prev)}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: textMuted }}>
                  {showNewPassword ? "Hide" : "Show"}
                </Text>
              </Pressable>
            </View>

            <TextInput
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Confirm Password"
              placeholderTextColor={textMuted}
              secureTextEntry={!showNewPassword}
              style={[styles.input, { color: textPrimary, borderColor: border, backgroundColor: subCard }]}
            />

            <View style={{ gap: 4 }}>
              <Text style={{ fontSize: 11.5, color: hasMinLen ? "#10B981" : textMuted, fontWeight: "600" }}>
                {hasMinLen ? "✓" : "•"} At least 8 characters
              </Text>
              <Text style={{ fontSize: 11.5, color: hasUpper ? "#10B981" : textMuted, fontWeight: "600" }}>
                {hasUpper ? "✓" : "•"} One uppercase letter (A-Z)
              </Text>
              <Text style={{ fontSize: 11.5, color: hasNumber ? "#10B981" : textMuted, fontWeight: "600" }}>
                {hasNumber ? "✓" : "•"} One number (0-9)
              </Text>
            </View>

            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

            <Pressable
              onPress={() => void handleResetPassword()}
              disabled={loading}
              style={styles.primaryBtn}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Update Password</Text>
              )}
            </Pressable>
          </>
        )}

        {/* FORGOT PASSWORD STEP 4: Reset Success */}
        {step === "fp_success" && (
          <>
            <View style={styles.successCircle}>
              <Text style={{ fontSize: 30, color: "#FFFFFF" }}>✓</Text>
            </View>
            <Text style={[styles.stepTitle, { color: textPrimary }]}>Password Updated!</Text>
            <Text style={[styles.subtitle, { color: textMuted }]}>
              Your password has been reset successfully.
            </Text>
            <Pressable
              onPress={() => {
                setPassword("");
                setErrorMsg(null);
                setStep("login");
              }}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>Login Now</Text>
            </Pressable>
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  splashRoot: { flex: 1, justifyContent: "space-between", padding: 20, paddingBottom: 28 },
  scrollRoot: { flexGrow: 1, justifyContent: "center", padding: 18 },
  topLangRow: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 6 },
  langChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  card: {
    borderRadius: 28,
    borderWidth: 1,
    padding: 22,
    gap: 12,
    shadowColor: "#7A38E5",
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 3,
  },
  logoBadge: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: "#7A38E5",
    alignItems: "center",
    justifyContent: "center",
  },
  brandTitle: { fontSize: 28, fontWeight: "900", color: "#7A38E5", textAlign: "center" },
  brandTitleSmall: { fontSize: 22, fontWeight: "900", color: "#7A38E5", textAlign: "center" },
  illustrationBox: {
    width: "100%",
    borderRadius: 20,
    paddingVertical: 32,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 6,
  },
  tagline: { fontSize: 13, fontWeight: "800", letterSpacing: 0.5 },
  backBtn: { alignSelf: "flex-start" },
  backText: { fontSize: 12, fontWeight: "700" },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
  },
  successCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
  },
  stepTitle: { fontSize: 21, fontWeight: "900", textAlign: "center" },
  subtitle: { fontSize: 12.5, textAlign: "center", lineHeight: 18 },
  roleOptionCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  roleEmojiBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "#EDE9FE",
    alignItems: "center",
    justifyContent: "center",
  },
  roleOptionTitle: { fontSize: 14, fontWeight: "800" },
  roleOptionSub: { fontSize: 11.5, marginTop: 1 },
  chevron: { fontSize: 22, fontWeight: "700" },
  warnBox: { borderRadius: 12, padding: 10 },
  input: { borderWidth: 1, borderRadius: 14, padding: 12, fontSize: 14 },
  passwordWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  passwordInput: { flex: 1, paddingVertical: 12, fontSize: 14 },
  loginMetaRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rememberRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  checkbox: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  errorText: { color: "#E11D48", fontSize: 12, fontWeight: "700" },
  primaryBtn: {
    backgroundColor: "#6366F1",
    borderRadius: 24,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  dividerRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  dividerLine: { flex: 1, height: 1 },
  secondaryBtn: {
    borderWidth: 1,
    borderRadius: 24,
    paddingVertical: 13,
    alignItems: "center",
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  radioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#6366F1" },
  otpBoxesRow: { flexDirection: "row", justifyContent: "space-between", gap: 6 },
  otpBox: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  otpDigit: { fontSize: 18, fontWeight: "900" },
});
