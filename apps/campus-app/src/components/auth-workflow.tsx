import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import { OnboardingScreen } from "./onboarding-screen";
import { useHardwareBack } from "../services/back-navigation";
import {
  getStitchPalette,
  STITCH_COLORS,
  STITCH_GRADIENTS,
  StitchGradientButton,
} from "../theme/stitch-theme";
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
  const [roleChoice, setRoleChoice] = useState<"STUDENT" | "PARENT" | "TEACHER">(
    "PARENT",
  );
  const [schoolSlug, setSchoolSlug] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [otpChannel, setOtpChannel] = useState<"SMS" | "EMAIL">("SMS");
  const [otpCode, setOtpCode] = useState("");
  const otpInputRef = useRef<TextInput>(null);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [pendingSession, setPendingSession] = useState<MobileSessionPayload | null>(null);

  const [fpVerificationToken, setFpVerificationToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useHardwareBack(() => {
    const previousStep: Partial<Record<AuthWorkflowStep, AuthWorkflowStep>> = {
      role: "splash",
      login: "role",
      otp_channel: "login",
      otp_enter: "otp_channel",
      fp_input: "login",
      fp_otp: "fp_input",
      fp_reset: "fp_otp",
    };
    const target = previousStep[step];
    if (!target) return false;

    const hasUnsavedInput =
      (step === "login" && Boolean(identifier.trim() || password)) ||
      (step === "otp_enter" && Boolean(otpCode.trim())) ||
      (step === "fp_reset" && Boolean(newPassword || confirmPassword));
    const leave = () => {
      setErrorMsg(null);
      if (step === "login") {
        setIdentifier("");
        setPassword("");
      } else if (step === "otp_enter") {
        setOtpCode("");
      } else if (step === "fp_reset") {
        setNewPassword("");
        setConfirmPassword("");
      }
      setStep(target);
    };

    if (hasUnsavedInput) {
      Alert.alert("Discard changes?", "Your entered information will be cleared.", [
        { text: "Stay", style: "cancel" },
        { text: "Discard", style: "destructive", onPress: leave },
      ]);
      return true;
    }
    leave();
    return true;
  });

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setTimeout(
      () => setResendSeconds((prev) => Math.max(0, prev - 1)),
      1000,
    );
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  const rtl = isMobileRtl(locale);
  const stitch = getStitchPalette(isDark);
  const card = "#FFFFFF";
  const subCard = "#FFFFFF";
  const border = "rgba(148, 163, 184, 0.4)";
  const textPrimary = "#0F172A";
  const textMuted = "#334155";

  const hasMinLen = newPassword.length >= 8;
  const hasUpper = /[A-Z]/.test(newPassword);
  const hasNumber = /[0-9]/.test(newPassword);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  const handlePasswordLogin = async () => {
    setErrorMsg(null);
    if (!identifier.trim()) {
      setErrorMsg("Please enter your Login ID, Email, or Mobile Number.");
      return;
    }
    setLoading(true);
    try {
      const nextSession = await api.login({
        identifier: identifier.trim(),
        password,
        appSurface: "campus",
      });
      onAuthenticated(nextSession, rememberMe);
    } catch (err) {
      setErrorMsg(
        err instanceof MobileApiError
          ? err.message
          : "Unable to sign in. Check credentials.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (
    purpose: "LOGIN" | "PASSWORD_RESET",
    nextStep: AuthWorkflowStep,
  ) => {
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
      setErrorMsg(
        err instanceof MobileApiError ? err.message : "Invalid or expired OTP.",
      );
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
      setErrorMsg(
        err instanceof MobileApiError ? err.message : "Invalid or expired OTP.",
      );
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
      setErrorMsg(
        err instanceof MobileApiError ? err.message : "Failed to update password.",
      );
    } finally {
      setLoading(false);
    }
  };

  // STEP 1: Splash Screen (Stitch Gradient Onboarding)
  if (step === "splash") {
    return (
      <OnboardingScreen
        locale={locale}
        onChangeLocale={onChangeLocale}
        onGetStarted={() => {
          setErrorMsg(null);
          setStep("role");
        }}
        isDark={isDark}
      />
    );
  }

  // STEP 2: Stitch Role Selection Screen
  if (step === "role") {
    const roleCards = [
      {
        id: "STUDENT" as const,
        icon: "school" as const,
        title: "Student",
        sub: "Classes, homework & results",
        accentBorder: STITCH_COLORS.neonCyan,
        highlight: true,
      },
      {
        id: "PARENT" as const,
        icon: "group" as const,
        title: "Parent",
        sub: "Track children, fees & notices",
        accentBorder: "rgba(157, 77, 255, 0.55)",
        highlight: false,
      },
      {
        id: "TEACHER" as const,
        icon: "badge" as const,
        title: "Teacher",
        sub: "Attendance, classes & grading",
        accentBorder: "rgba(157, 77, 255, 0.55)",
        highlight: false,
      },
    ];

    return (
      <LinearGradient
        colors={STITCH_GRADIENTS.hero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ flex: 1, direction: rtl ? "rtl" : "ltr" }}
      >
        <ScrollView
          contentContainerStyle={styles.stitchRoleScroll}
          keyboardShouldPersistTaps="handled"
        >
          {/* Top Brand Emblem */}
          <View style={styles.stitchSignInHeader}>
            <Image
              source={require("../../assets/images/scholonix-logo.png")}
              style={{ width: 64, height: 64 }}
              resizeMode="contain"
              accessibilityLabel="ScholoNix emblem"
            />
            <Text style={styles.stitchSignInTitle}>Get Started</Text>
            <Text style={styles.stitchPortalKicker}>Choose your role to continue</Text>
          </View>

          {/* Role Cards */}
          <View style={styles.stitchRoleList}>
            {roleCards.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => {
                  setRoleChoice(item.id);
                  setErrorMsg(null);
                  setStep("login");
                }}
                style={({ pressed }) => [
                  styles.stitchRoleCardOuter,
                  {
                    borderColor: item.highlight
                      ? STITCH_COLORS.neonCyan
                      : "rgba(34, 211, 238, 0.4)",
                    borderWidth: item.highlight ? 2 : 1,
                    opacity: pressed ? 0.92 : 1,
                  },
                ]}
              >
                <LinearGradient
                  colors={STITCH_GRADIENTS.pastelCard}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.stitchRoleCardInner}
                >
                  <View style={styles.stitchRoleLeft}>
                    <View
                      style={[
                        styles.stitchRoleAvatarBox,
                        { borderColor: item.accentBorder },
                      ]}
                    >
                      <MaterialIcons
                        name={item.icon}
                        size={30}
                        color={STITCH_COLORS.gradientStart}
                      />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.stitchRoleKicker}>I&apos;m a</Text>
                      <Text style={styles.stitchRoleTitle}>{item.title}</Text>
                      <Text style={styles.stitchRoleSub}>{item.sub}</Text>
                    </View>
                  </View>
                  <LinearGradient
                    colors={[STITCH_COLORS.gradientStart, STITCH_COLORS.gradientMid]}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={styles.stitchRoleChevronCircle}
                  >
                    <MaterialIcons name="chevron-right" size={24} color="#FFFFFF" />
                  </LinearGradient>
                </LinearGradient>
              </Pressable>
            ))}
          </View>

          {/* Footer Step Indicator */}
          <View style={styles.stitchRoleFooter}>
            <View style={styles.stitchRoleDotsRow} accessibilityLabel="Step 2 of 3">
              <View style={styles.stitchRoleDot} />
              <View style={[styles.stitchRoleDot, styles.stitchRoleDotActive]} />
              <View style={styles.stitchRoleDot} />
            </View>
            <Text style={styles.stitchSupportText}>
              Secure • OTP Verified • Role Based
            </Text>
          </View>
        </ScrollView>
      </LinearGradient>
    );
  }

  // STEP 3: Stitch Portal Sign-In Screen (exact luminous Stitch light sheet, never black)
  if (step === "login") {
    const inputBg = "#FFFFFF";
    const inputDivider = "rgba(148, 163, 184, 0.4)";
    const sheetIconColor = STITCH_COLORS.gradientStart;
    const sheetTextPrimary = "#0F172A";
    const sheetTextMuted = "#334155";
    const sheetPlaceholder = "rgba(51, 65, 85, 0.65)";

    return (
      <LinearGradient
        colors={STITCH_GRADIENTS.hero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ flex: 1, direction: rtl ? "rtl" : "ltr" }}
      >
        <ScrollView
          contentContainerStyle={styles.stitchSignInScroll}
          keyboardShouldPersistTaps="handled"
        >
          {/* Top Brand & Welcome Hero */}
          <View style={styles.stitchSignInHeader}>
            <Image
              source={require("../../assets/images/scholonix-logo.png")}
              style={{ width: 64, height: 64 }}
              resizeMode="contain"
              accessibilityLabel="ScholoNix emblem"
            />
            <Text style={styles.stitchPortalKicker}>ScholoNix Portal</Text>
            <Text style={styles.stitchSignInTitle}>Sign In to Your School</Text>
          </View>

          {/* Luminous Apple-Style Grouped Sign-In Sheet */}
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.stitchSignInSheet, { borderColor: "rgba(34, 211, 238, 0.4)" }]}
          >
            {/* Segmented Role Switcher */}
            <View
              style={[
                styles.segmentedWrap,
                { backgroundColor: "rgba(255, 255, 255, 0.6)" },
              ]}
            >
              {(
                [
                  { id: "STUDENT" as const, icon: "school" as const, label: "Student" },
                  { id: "PARENT" as const, icon: "group" as const, label: "Parent" },
                  { id: "TEACHER" as const, icon: "badge" as const, label: "Staff" },
                ] as const
              ).map((item) => {
                const active = roleChoice === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setRoleChoice(item.id)}
                    style={[
                      styles.segmentedTab,
                      active && {
                        backgroundColor: "#FFFFFF",
                        boxShadow: "0px 2px 6px rgba(15, 23, 42, 0.08)",
                        elevation: 2,
                      },
                    ]}
                  >
                    <MaterialIcons
                      name={item.icon}
                      size={18}
                      color={active ? sheetIconColor : sheetTextMuted}
                    />
                    <Text
                      style={[
                        styles.segmentedTabText,
                        { color: active ? sheetIconColor : sheetTextMuted },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {roleChoice === "STUDENT" && (
              <View
                style={[
                  styles.warnBox,
                  { backgroundColor: STITCH_COLORS.amberContainer },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: "600",
                    color: STITCH_COLORS.amberAccent,
                  }}
                >
                  Students in Nursery–Class 8 (or aged 5–16) must sign in via the Parent
                  role.
                </Text>
              </View>
            )}

            {/* Apple Grouped Input Stack */}
            <View
              style={[
                styles.groupedInputCard,
                { backgroundColor: inputBg, borderColor: inputDivider },
              ]}
            >
              <View
                style={[
                  styles.groupedInputRow,
                  { borderBottomColor: inputDivider, borderBottomWidth: 1 },
                ]}
              >
                <MaterialIcons name="mail" size={20} color={sheetIconColor} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.groupedLabel, { color: sheetTextMuted }]}>
                    Login ID, Email or Mobile
                  </Text>
                  <TextInput
                    value={identifier}
                    onChangeText={setIdentifier}
                    placeholder="SNX-S-... / email / mobile"
                    placeholderTextColor={sheetPlaceholder}
                    autoCapitalize="none"
                    style={[styles.groupedTextInput, { color: sheetTextPrimary }]}
                  />
                </View>
              </View>

              <View style={styles.groupedInputRow}>
                <MaterialIcons name="lock" size={20} color={sheetIconColor} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.groupedLabel, { color: sheetTextMuted }]}>
                    Password
                  </Text>
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Enter your password"
                    placeholderTextColor={sheetPlaceholder}
                    secureTextEntry={!showPassword}
                    style={[styles.groupedTextInput, { color: sheetTextPrimary }]}
                  />
                </View>
                <Pressable
                  onPress={() => setShowPassword((prev) => !prev)}
                  hitSlop={8}
                  accessibilityLabel="Toggle password visibility"
                >
                  <MaterialIcons
                    name={showPassword ? "visibility" : "visibility-off"}
                    size={20}
                    color={sheetTextMuted}
                  />
                </Pressable>
              </View>
            </View>

            {/* Keep me signed in + Forgot Password */}
            <View style={styles.loginMetaRow}>
              <Pressable
                onPress={() => setRememberMe((prev) => !prev)}
                style={styles.rememberRow}
              >
                <View
                  style={[
                    styles.checkbox,
                    {
                      borderColor: rememberMe ? sheetIconColor : "#94A3B8",
                      backgroundColor: rememberMe ? sheetIconColor : "#FFFFFF",
                    },
                  ]}
                >
                  {rememberMe ? (
                    <MaterialIcons name="check" size={12} color="#FFFFFF" />
                  ) : null}
                </View>
                <Text
                  style={{ fontSize: 12, color: sheetTextPrimary, fontWeight: "500" }}
                >
                  Keep me signed in
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setErrorMsg(null);
                  setStep("fp_input");
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: "700", color: sheetIconColor }}>
                  Forgot Password?
                </Text>
              </Pressable>
            </View>

            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

            {/* Primary Gradient Sign In Button */}
            <StitchGradientButton
              label={loading ? "Signing In..." : "Sign In"}
              onPress={handlePasswordLogin}
              disabled={loading}
              icon={
                loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <MaterialIcons name="arrow-forward" size={18} color="#FFFFFF" />
                )
              }
            />

            {/* Divider */}
            <View style={styles.dividerRow}>
              <View style={[styles.dividerLine, { backgroundColor: inputDivider }]} />
              <Text style={{ fontSize: 12, color: sheetTextMuted }}>or</Text>
              <View style={[styles.dividerLine, { backgroundColor: inputDivider }]} />
            </View>

            {/* Continue with OTP Secondary Pill */}
            <Pressable
              onPress={() => {
                setErrorMsg(null);
                setStep("otp_channel");
              }}
              style={[
                styles.otpPillBtn,
                {
                  backgroundColor: inputBg,
                  borderColor: "#94A3B8",
                },
              ]}
            >
              <MaterialIcons name="smartphone" size={18} color={sheetIconColor} />
              <Text style={[styles.otpPillText, { color: sheetIconColor }]}>
                Continue with OTP
              </Text>
            </Pressable>
          </LinearGradient>

          {/* Support Footer */}
          <View style={styles.stitchSupportFooter}>
            <MaterialIcons
              name="support-agent"
              size={16}
              color={STITCH_COLORS.neonCyan}
            />
            <Text style={styles.stitchSupportText}>
              Need help? Contact your school admin
            </Text>
          </View>
        </ScrollView>
      </LinearGradient>
    );
  }

  // STEP 4: Stitch Verification Method Screen ("Verify Your Identity")
  if (step === "otp_channel") {
    return (
      <LinearGradient
        colors={STITCH_GRADIENTS.hero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ flex: 1, direction: rtl ? "rtl" : "ltr" }}
      >
        <ScrollView
          contentContainerStyle={styles.stitchSignInScroll}
          keyboardShouldPersistTaps="handled"
        >
          {/* Contextual Header */}
          <View style={[styles.stitchContextHeader, { justifyContent: "center" }]}>
            <Text style={styles.stitchContextTitle}>Verification</Text>
          </View>

          {/* Centered Content Group */}
          <View style={styles.stitchCenteredGroup}>
            <View style={styles.stitchVerifyHero}>
              <MaterialIcons
                name="verified-user"
                size={48}
                color={STITCH_COLORS.neonCyan}
              />
              <Text style={styles.stitchSignInTitle}>Verify Your Identity</Text>
              <Text style={styles.stitchVerifySub}>
                Choose how you want to receive the verification code
              </Text>
            </View>

            {/* Verification Method Sheet */}
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[
                styles.stitchSignInSheet,
                { borderColor: "rgba(34, 211, 238, 0.4)" },
              ]}
            >
              {/* Identifier Input */}
              <View
                style={[
                  styles.groupedInputCard,
                  { backgroundColor: "#FFFFFF", borderColor: "rgba(148, 163, 184, 0.4)" },
                ]}
              >
                <View style={styles.groupedInputRow}>
                  <MaterialIcons
                    name={otpChannel === "SMS" ? "smartphone" : "mail"}
                    size={20}
                    color={STITCH_COLORS.gradientStart}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.groupedLabel, { color: "#334155" }]}>
                      {otpChannel === "SMS" ? "Mobile Number" : "Email Address"}
                    </Text>
                    <TextInput
                      value={identifier}
                      onChangeText={setIdentifier}
                      placeholder={
                        otpChannel === "SMS"
                          ? "+91 98765 43210"
                          : "arjun.roy@scholonix.com"
                      }
                      placeholderTextColor="rgba(51, 65, 85, 0.6)"
                      autoCapitalize="none"
                      style={[styles.groupedTextInput, { color: "#0F172A" }]}
                    />
                  </View>
                </View>
              </View>

              {/* Radio Options */}
              <View style={{ gap: 12 }}>
                {(
                  [
                    {
                      id: "SMS" as const,
                      icon: "smartphone" as const,
                      iconColor: STITCH_COLORS.gradientStart,
                      title: "Verify Mobile Number",
                      sub: "Get OTP on your mobile",
                    },
                    {
                      id: "EMAIL" as const,
                      icon: "mail" as const,
                      iconColor: STITCH_COLORS.skyAccent,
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
                        styles.stitchVerifyOption,
                        {
                          backgroundColor: active
                            ? "#FFFFFF"
                            : "rgba(255, 255, 255, 0.85)",
                          borderColor: active
                            ? STITCH_COLORS.gradientStart
                            : "rgba(148, 163, 184, 0.5)",
                          borderWidth: active ? 2 : 1,
                        },
                      ]}
                    >
                      <View style={styles.stitchVerifyOptionLeft}>
                        <MaterialIcons name={opt.icon} size={28} color={opt.iconColor} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.stitchVerifyOptionTitle}>{opt.title}</Text>
                          <Text style={styles.stitchVerifyOptionSub}>{opt.sub}</Text>
                        </View>
                      </View>
                      <View
                        style={[
                          styles.radioOuter,
                          {
                            borderColor: active ? STITCH_COLORS.gradientStart : "#64748B",
                          },
                        ]}
                      >
                        {active ? (
                          <View
                            style={[
                              styles.radioInner,
                              { backgroundColor: STITCH_COLORS.gradientStart },
                            ]}
                          />
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

              <StitchGradientButton
                label={loading ? "Sending OTP..." : "Continue"}
                onPress={() => void handleSendOtp("LOGIN", "otp_enter")}
                disabled={loading}
                icon={
                  loading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <MaterialIcons name="arrow-forward" size={20} color="#FFFFFF" />
                  )
                }
              />
            </LinearGradient>
          </View>

          <View style={styles.stitchSupportFooter}>
            <MaterialIcons name="lock" size={18} color={STITCH_COLORS.neonCyan} />
            <Text style={styles.stitchSupportText}>
              6-digit one-time passcode protection
            </Text>
          </View>
        </ScrollView>
      </LinearGradient>
    );
  }

  // STEP 5 & FP STEP 2: Stitch OTP Verification Screen ("Enter Verification Code")
  if (step === "otp_enter" || step === "fp_otp") {
    const activeIndex = Math.min(otpCode.length, 5);

    return (
      <LinearGradient
        colors={STITCH_GRADIENTS.hero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ flex: 1, direction: rtl ? "rtl" : "ltr" }}
      >
        <ScrollView
          contentContainerStyle={styles.stitchSignInScroll}
          keyboardShouldPersistTaps="handled"
        >
          {/* Contextual Header */}
          <View style={[styles.stitchContextHeader, { justifyContent: "center" }]}>
            <Text style={styles.stitchContextTitle}>OTP Verification</Text>
          </View>

          {/* Centered Content Group */}
          <View style={styles.stitchCenteredGroup}>
            <View style={styles.stitchVerifyHero}>
              <MaterialIcons
                name="mark-email-read"
                size={48}
                color={STITCH_COLORS.neonCyan}
              />
              <Text style={styles.stitchSignInTitle}>Enter Verification Code</Text>
              <Text style={styles.stitchVerifySub}>
                We&apos;ve sent a 6-digit OTP to{"\n"}
                {identifier.trim() || "your registered contact"}
              </Text>
            </View>

            {/* OTP Entry Sheet */}
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[
                styles.stitchSignInSheet,
                { borderColor: "rgba(34, 211, 238, 0.4)" },
              ]}
            >
              {/* 6-Digit OTP Boxes (tap anywhere to type) */}
              <Pressable
                onPress={() => otpInputRef.current?.focus()}
                style={styles.stitchOtpGrid}
                accessibilityLabel="6-digit verification code"
              >
                {[0, 1, 2, 3, 4, 5].map((idx) => {
                  const char = otpCode[idx] || "";
                  const isFocused = idx === activeIndex;
                  return (
                    <View
                      key={idx}
                      style={[
                        styles.stitchOtpCell,
                        {
                          borderColor:
                            isFocused || char ? STITCH_COLORS.gradientStart : "#94A3B8",
                          borderWidth: isFocused ? 2 : 1,
                        },
                      ]}
                    >
                      <Text style={styles.stitchOtpCellText}>{char}</Text>
                    </View>
                  );
                })}
                <TextInput
                  ref={otpInputRef}
                  value={otpCode}
                  onChangeText={(val) =>
                    setOtpCode(val.replace(/[^0-9]/g, "").slice(0, 6))
                  }
                  keyboardType="number-pad"
                  maxLength={6}
                  autoFocus
                  caretHidden
                  style={styles.stitchHiddenOtpInput}
                  accessibilityLabel="Enter 6-digit OTP"
                />
              </Pressable>

              {/* Resend Timer */}
              <Pressable
                disabled={resendSeconds > 0 || loading}
                onPress={() =>
                  void handleSendOtp(
                    step === "otp_enter" ? "LOGIN" : "PASSWORD_RESET",
                    step,
                  )
                }
                style={styles.stitchResendRow}
              >
                {resendSeconds > 0 ? (
                  <>
                    <Text style={styles.stitchResendMuted}>Resend OTP in </Text>
                    <Text style={styles.stitchResendTimer}>
                      00:{String(resendSeconds).padStart(2, "0")}
                    </Text>
                  </>
                ) : (
                  <Text style={styles.stitchResendTimer}>Resend OTP</Text>
                )}
              </Pressable>

              {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

              <StitchGradientButton
                label={loading ? "Verifying..." : "Verify"}
                onPress={() =>
                  void (step === "otp_enter"
                    ? handleVerifyLoginOtp()
                    : handleVerifyResetOtp())
                }
                disabled={loading}
                icon={
                  loading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <MaterialIcons name="check-circle" size={20} color="#FFFFFF" />
                  )
                }
              />
            </LinearGradient>
          </View>

          <View style={styles.stitchSupportFooter}>
            <MaterialIcons
              name="support-agent"
              size={18}
              color={STITCH_COLORS.neonCyan}
            />
            <Text style={styles.stitchSupportText}>
              Didn&apos;t receive a code? Check SMS or Spam
            </Text>
          </View>
        </ScrollView>
      </LinearGradient>
    );
  }

  // STEP 6: Stitch Verification Successful Screen ("Account Verified")
  if (step === "otp_success") {
    const verifiedPhone =
      pendingSession?.user?.phone || (otpChannel === "SMS" ? identifier.trim() : null);
    const verifiedEmail =
      pendingSession?.user?.email || (otpChannel === "EMAIL" ? identifier.trim() : null);

    return (
      <LinearGradient
        colors={STITCH_GRADIENTS.hero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ flex: 1, direction: rtl ? "rtl" : "ltr" }}
      >
        <ScrollView
          contentContainerStyle={styles.stitchSignInScroll}
          keyboardShouldPersistTaps="handled"
        >
          {/* Top Label */}
          <View style={styles.stitchTopLabelRow}>
            <Text style={styles.stitchContextTitle}>Account Verified</Text>
          </View>

          {/* Centered Content Group */}
          <View style={styles.stitchCenteredGroup}>
            <View style={styles.stitchVerifyHero}>
              <MaterialIcons
                name="check-circle"
                size={56}
                color={STITCH_COLORS.neonCyan}
              />
              <Text style={styles.stitchSignInTitle}>Verification Successful</Text>
              <Text style={styles.stitchVerifySub}>
                {otpChannel === "EMAIL"
                  ? "Your email address has been verified successfully."
                  : "Your mobile number has been verified successfully."}
              </Text>
            </View>

            {/* Verified Details Sheet */}
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[
                styles.stitchSignInSheet,
                { borderColor: "rgba(34, 211, 238, 0.4)" },
              ]}
            >
              <View
                style={[
                  styles.groupedInputCard,
                  { backgroundColor: "#FFFFFF", borderColor: "rgba(148, 163, 184, 0.4)" },
                ]}
              >
                {verifiedPhone ? (
                  <View
                    style={[
                      styles.stitchVerifiedRow,
                      verifiedEmail
                        ? {
                            borderBottomColor: "rgba(148, 163, 184, 0.4)",
                            borderBottomWidth: 1,
                          }
                        : undefined,
                    ]}
                  >
                    <MaterialIcons
                      name="check-circle"
                      size={28}
                      color={STITCH_COLORS.emeraldAccent}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.stitchVerifyOptionTitle}>
                        Mobile Number Verified
                      </Text>
                      <Text style={styles.stitchVerifyOptionSub}>{verifiedPhone}</Text>
                    </View>
                  </View>
                ) : null}

                {verifiedEmail ? (
                  <View style={styles.stitchVerifiedRow}>
                    <MaterialIcons
                      name="check-circle"
                      size={28}
                      color={STITCH_COLORS.emeraldAccent}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.stitchVerifyOptionTitle}>Email Verified</Text>
                      <Text style={styles.stitchVerifyOptionSub}>{verifiedEmail}</Text>
                    </View>
                  </View>
                ) : null}
              </View>

              <StitchGradientButton
                label="Continue to App"
                onPress={() => {
                  if (pendingSession) {
                    onAuthenticated(pendingSession, rememberMe);
                  }
                }}
                icon={<MaterialIcons name="arrow-forward" size={20} color="#FFFFFF" />}
              />
            </LinearGradient>
          </View>

          <View style={styles.stitchSupportFooter}>
            <MaterialIcons name="shield" size={18} color={STITCH_COLORS.neonCyan} />
            <Text style={styles.stitchSupportText}>Protected by ScholoNix Identity</Text>
          </View>
        </ScrollView>
      </LinearGradient>
    );
  }

  // FORGOT PASSWORD STEP 1: Stitch Account Recovery Screen
  if (step === "fp_input") {
    return (
      <LinearGradient
        colors={STITCH_GRADIENTS.hero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ flex: 1, direction: rtl ? "rtl" : "ltr" }}
      >
        <ScrollView
          contentContainerStyle={styles.stitchSignInScroll}
          keyboardShouldPersistTaps="handled"
        >
          {/* Contextual Header */}
          <View style={[styles.stitchContextHeader, { justifyContent: "center" }]}>
            <Text style={styles.stitchContextTitle}>Account Recovery</Text>
          </View>

          {/* Centered Content Group */}
          <View style={styles.stitchCenteredGroup}>
            <View style={styles.stitchVerifyHero}>
              <MaterialIcons name="lock-reset" size={48} color={STITCH_COLORS.neonCyan} />
              <Text style={styles.stitchSignInTitle}>Forgot Password?</Text>
              <Text style={styles.stitchVerifySub}>
                No worries! Enter your registered email or mobile number.
              </Text>
            </View>

            {/* Recovery Form Sheet */}
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[
                styles.stitchSignInSheet,
                { borderColor: "rgba(34, 211, 238, 0.4)" },
              ]}
            >
              <View
                style={[
                  styles.groupedInputCard,
                  { backgroundColor: "#FFFFFF", borderColor: "rgba(148, 163, 184, 0.4)" },
                ]}
              >
                <View style={styles.groupedInputRow}>
                  <MaterialIcons
                    name="mail"
                    size={22}
                    color={STITCH_COLORS.gradientStart}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.groupedLabel, { color: "#334155" }]}>
                      Email or Mobile Number
                    </Text>
                    <TextInput
                      value={identifier}
                      onChangeText={setIdentifier}
                      placeholder="arjun.roy@scholonix.com"
                      placeholderTextColor="rgba(51, 65, 85, 0.65)"
                      autoCapitalize="none"
                      style={[styles.groupedTextInput, { color: "#0F172A" }]}
                    />
                  </View>
                </View>
              </View>

              {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

              <StitchGradientButton
                label={loading ? "Sending OTP..." : "Send OTP"}
                onPress={() => void handleSendOtp("PASSWORD_RESET", "fp_otp")}
                disabled={loading}
                icon={
                  loading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <MaterialIcons name="send" size={20} color="#FFFFFF" />
                  )
                }
              />
            </LinearGradient>
          </View>

          <Pressable
            onPress={() => {
              setErrorMsg(null);
              setStep("login");
            }}
            style={styles.stitchSupportFooter}
          >
            <MaterialIcons
              name="support-agent"
              size={18}
              color={STITCH_COLORS.neonCyan}
            />
            <Text style={styles.stitchSupportText}>
              Remember your password? Back to Sign In
            </Text>
          </Pressable>
        </ScrollView>
      </LinearGradient>
    );
  }

  // FORGOT PASSWORD STEP 3: Stitch Set New Password Screen ("Reset Password")
  if (step === "fp_reset") {
    return (
      <LinearGradient
        colors={STITCH_GRADIENTS.hero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ flex: 1, direction: rtl ? "rtl" : "ltr" }}
      >
        <ScrollView
          contentContainerStyle={styles.stitchSignInScroll}
          keyboardShouldPersistTaps="handled"
        >
          {/* Contextual Header */}
          <View style={[styles.stitchContextHeader, { justifyContent: "center" }]}>
            <Text style={styles.stitchContextTitle}>Set New Password</Text>
          </View>

          {/* Centered Content Group */}
          <View style={styles.stitchCenteredGroup}>
            <View style={styles.stitchVerifyHero}>
              <MaterialIcons name="vpn-key" size={48} color={STITCH_COLORS.neonCyan} />
              <Text style={styles.stitchSignInTitle}>Reset Password</Text>
              <Text style={styles.stitchVerifySub}>
                Create a new password for your account.
              </Text>
            </View>

            {/* Reset Form Sheet */}
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[
                styles.stitchSignInSheet,
                { borderColor: "rgba(34, 211, 238, 0.4)" },
              ]}
            >
              {/* Grouped Password Stack */}
              <View
                style={[
                  styles.groupedInputCard,
                  { backgroundColor: "#FFFFFF", borderColor: "rgba(148, 163, 184, 0.4)" },
                ]}
              >
                <View
                  style={[
                    styles.groupedInputRow,
                    {
                      borderBottomColor: "rgba(148, 163, 184, 0.4)",
                      borderBottomWidth: 1,
                    },
                  ]}
                >
                  <MaterialIcons
                    name="lock"
                    size={22}
                    color={STITCH_COLORS.gradientStart}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.groupedLabel, { color: "#334155" }]}>
                      New Password
                    </Text>
                    <TextInput
                      value={newPassword}
                      onChangeText={setNewPassword}
                      placeholder="Enter new password"
                      placeholderTextColor="rgba(51, 65, 85, 0.65)"
                      secureTextEntry={!showNewPassword}
                      style={[styles.groupedTextInput, { color: "#0F172A" }]}
                    />
                  </View>
                  <Pressable
                    onPress={() => setShowNewPassword((prev) => !prev)}
                    hitSlop={8}
                    accessibilityLabel="Toggle new password visibility"
                  >
                    <MaterialIcons
                      name={showNewPassword ? "visibility" : "visibility-off"}
                      size={22}
                      color="#334155"
                    />
                  </Pressable>
                </View>

                <View style={styles.groupedInputRow}>
                  <MaterialIcons
                    name="verified-user"
                    size={22}
                    color={STITCH_COLORS.gradientStart}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.groupedLabel, { color: "#334155" }]}>
                      Confirm Password
                    </Text>
                    <TextInput
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      placeholder="Re-enter new password"
                      placeholderTextColor="rgba(51, 65, 85, 0.65)"
                      secureTextEntry={!showConfirmPassword}
                      style={[styles.groupedTextInput, { color: "#0F172A" }]}
                    />
                  </View>
                  <Pressable
                    onPress={() => setShowConfirmPassword((prev) => !prev)}
                    hitSlop={8}
                    accessibilityLabel="Toggle confirm password visibility"
                  >
                    <MaterialIcons
                      name={showConfirmPassword ? "visibility" : "visibility-off"}
                      size={22}
                      color="#334155"
                    />
                  </Pressable>
                </View>
              </View>

              {/* Password Requirements */}
              <View style={{ gap: 6, paddingHorizontal: 4 }}>
                {(
                  [
                    { met: hasMinLen, label: "At least 8 characters" },
                    { met: hasUpper, label: "One uppercase letter (A–Z)" },
                    { met: hasNumber, label: "One number (0–9)" },
                  ] as const
                ).map((req) => (
                  <View
                    key={req.label}
                    style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                  >
                    <MaterialIcons
                      name={req.met ? "check" : "radio-button-unchecked"}
                      size={18}
                      color={req.met ? STITCH_COLORS.emeraldAccent : "#64748B"}
                    />
                    <Text style={{ fontSize: 12, color: "#0F172A", fontWeight: "500" }}>
                      {req.label}
                    </Text>
                  </View>
                ))}
              </View>

              {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

              <StitchGradientButton
                label={loading ? "Updating..." : "Update Password"}
                onPress={() => void handleResetPassword()}
                disabled={loading}
                icon={
                  loading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <MaterialIcons name="arrow-forward" size={20} color="#FFFFFF" />
                  )
                }
              />
            </LinearGradient>
          </View>

          <View style={styles.stitchSupportFooter}>
            <MaterialIcons name="shield" size={18} color={STITCH_COLORS.neonCyan} />
            <Text style={styles.stitchSupportText}>Encrypted end-to-end</Text>
          </View>
        </ScrollView>
      </LinearGradient>
    );
  }

  // FORGOT PASSWORD STEP 4: Stitch Reset Complete Screen ("Password Updated!")
  return (
    <LinearGradient
      colors={STITCH_GRADIENTS.hero}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ flex: 1, direction: rtl ? "rtl" : "ltr" }}
    >
      <ScrollView
        contentContainerStyle={styles.stitchSignInScroll}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Label */}
        <View style={styles.stitchTopLabelRow}>
          <Text style={styles.stitchContextTitle}>Reset Complete</Text>
        </View>

        {/* Centered Content Group */}
        <View style={styles.stitchCenteredGroup}>
          <View style={styles.stitchVerifyHero}>
            <MaterialIcons name="check-circle" size={56} color={STITCH_COLORS.neonCyan} />
            <Text style={styles.stitchSignInTitle}>Password Updated!</Text>
            <Text style={styles.stitchVerifySub}>
              Your password has been reset successfully.
            </Text>
          </View>

          {/* Action Sheet */}
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.stitchSignInSheet,
              { borderColor: "rgba(34, 211, 238, 0.4)", alignItems: "center" },
            ]}
          >
            <Text
              style={{
                fontSize: 14,
                lineHeight: 20,
                color: "#334155",
                textAlign: "center",
              }}
            >
              You can now sign in with your new credentials.
            </Text>

            <View style={{ width: "100%" }}>
              <StitchGradientButton
                label="Login Now"
                onPress={() => {
                  setPassword("");
                  setNewPassword("");
                  setConfirmPassword("");
                  setErrorMsg(null);
                  setStep("login");
                }}
                icon={<MaterialIcons name="login" size={20} color="#FFFFFF" />}
              />
            </View>
          </LinearGradient>
        </View>

        <View style={styles.stitchSupportFooter}>
          <MaterialIcons name="verified-user" size={18} color={STITCH_COLORS.neonCyan} />
          <Text style={styles.stitchSupportText}>ScholoNix Portal Security</Text>
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

export function MandatoryPasswordChangeView({
  session,
  api,
  onPasswordUpdated,
  onSignOut,
}: {
  session: MobileSessionPayload;
  api: {
    changePassword: (payload: {
      currentPassword?: string;
      newPassword: string;
    }) => Promise<{
      success: boolean;
      mustChangePassword: boolean;
      passwordStatus: string;
    }>;
  };
  onPasswordUpdated: (updatedSession: MobileSessionPayload) => void;
  onSignOut: () => void;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasMinLen = newPassword.length >= 8;
  const hasUpper = /[A-Z]/.test(newPassword);
  const hasLower = /[a-z]/.test(newPassword);
  const hasDigit = /[0-9]/.test(newPassword);
  const hasSpecial = /[^A-Za-z0-9]/.test(newPassword);
  const matches = newPassword.length > 0 && newPassword === confirmPassword;
  const allValid = hasMinLen && hasUpper && hasLower && hasDigit && hasSpecial && matches;

  const handleSubmit = async () => {
    setErrorMsg(null);
    if (!allValid) {
      setErrorMsg(
        "Please meet all password strength requirements and confirm your new password.",
      );
      return;
    }
    setSaving(true);
    try {
      await api.changePassword({
        currentPassword: currentPassword.trim() || undefined,
        newPassword,
      });
      onPasswordUpdated({
        ...session,
        user: {
          ...session.user,
          mustChangePassword: false,
          passwordStatus: "UPDATED",
        },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof MobileApiError ? err.message : "Could not update your password.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <LinearGradient
      colors={STITCH_GRADIENTS.hero}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ flex: 1 }}
    >
      <ScrollView
        contentContainerStyle={styles.stitchSignInScroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.stitchSignInHeader}>
          <View
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              backgroundColor: "rgba(34, 211, 238, 0.16)",
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.5)",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 4,
            }}
          >
            <MaterialIcons name="lock-reset" size={28} color={STITCH_COLORS.neonCyan} />
          </View>
          <Text style={styles.stitchSignInTitle}>Update Temporary Password</Text>
          <Text style={styles.stitchPortalKicker}>
            {session.user.name} · {session.school.name}
          </Text>
          <Text
            style={{
              fontSize: 12,
              color: "rgba(255,255,255,0.86)",
              textAlign: "center",
              marginTop: 4,
              lineHeight: 18,
            }}
          >
            For your security, you must set a strong personal password before accessing
            your dashboard.
          </Text>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: "#FFFFFF", borderColor: "rgba(34, 211, 238, 0.45)" },
          ]}
        >
          <View style={{ gap: 10 }}>
            <View style={{ gap: 4 }}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A" }}>
                Temporary / Current Password (optional if OTP login)
              </Text>
              <TextInput
                value={currentPassword}
                onChangeText={setCurrentPassword}
                secureTextEntry={!showPwd}
                placeholder="Enter temporary password"
                placeholderTextColor="#64748B"
                style={{
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: "#CBD5E1",
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  fontSize: 14,
                  color: "#0F172A",
                  backgroundColor: "#F8FAFC",
                }}
              />
            </View>

            <View style={{ gap: 4 }}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A" }}>
                New Strong Password *
              </Text>
              <TextInput
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry={!showPwd}
                placeholder="Create a strong password"
                placeholderTextColor="#64748B"
                style={{
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: "#CBD5E1",
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  fontSize: 14,
                  color: "#0F172A",
                  backgroundColor: "#F8FAFC",
                }}
              />
            </View>

            <View style={{ gap: 4 }}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A" }}>
                Confirm New Password *
              </Text>
              <TextInput
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showPwd}
                placeholder="Re-enter new password"
                placeholderTextColor="#64748B"
                style={{
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: "#CBD5E1",
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  fontSize: 14,
                  color: "#0F172A",
                  backgroundColor: "#F8FAFC",
                }}
              />
            </View>

            <Pressable
              onPress={() => setShowPwd((v) => !v)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                alignSelf: "flex-start",
              }}
            >
              <MaterialIcons
                name={showPwd ? "visibility-off" : "visibility"}
                size={18}
                color={STITCH_COLORS.gradientStart}
              />
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: STITCH_COLORS.gradientStart,
                }}
              >
                {showPwd ? "Hide passwords" : "Show passwords"}
              </Text>
            </Pressable>

            <View style={{ gap: 4, paddingTop: 4 }}>
              {[
                { ok: hasMinLen, label: "At least 8 characters" },
                { ok: hasUpper && hasLower, label: "Uppercase & lowercase letters" },
                {
                  ok: hasDigit && hasSpecial,
                  label: "At least one number & special character",
                },
                { ok: matches, label: "Passwords match" },
              ].map((rule) => (
                <View
                  key={rule.label}
                  style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                >
                  <MaterialIcons
                    name={rule.ok ? "check-circle" : "radio-button-unchecked"}
                    size={16}
                    color={rule.ok ? STITCH_COLORS.emeraldAccent : "#64748B"}
                  />
                  <Text
                    style={{
                      fontSize: 12,
                      color: rule.ok ? STITCH_COLORS.emeraldAccent : "#475569",
                      fontWeight: rule.ok ? "700" : "500",
                    }}
                  >
                    {rule.label}
                  </Text>
                </View>
              ))}
            </View>

            {errorMsg ? (
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: STITCH_COLORS.roseAccent,
                }}
              >
                {errorMsg}
              </Text>
            ) : null}

            <StitchGradientButton
              label={saving ? "Updating Password..." : "Update Password & Continue"}
              onPress={() => void handleSubmit()}
              disabled={saving}
            />

            <Pressable
              onPress={onSignOut}
              style={{ alignItems: "center", paddingVertical: 6 }}
            >
              <Text style={{ fontSize: 12, fontWeight: "700", color: "#64748B" }}>
                Sign out and switch account
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  splashRoot: {
    flex: 1,
    justifyContent: "space-between",
    padding: 16,
    paddingBottom: 16,
  },
  scrollRoot: { flexGrow: 1, justifyContent: "center", padding: 16 },
  topLangRow: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 6 },
  langChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  card: {
    borderRadius: 28,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    boxShadow: "0px 8px 24px rgba(122, 56, 229, 0.08)",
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
  brandTitleSmall: {
    fontSize: 22,
    fontWeight: "900",
    color: "#7A38E5",
    textAlign: "center",
  },
  illustrationBox: {
    width: "100%",
    borderRadius: 20,
    paddingVertical: 16,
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
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: STITCH_COLORS.cardGradStart,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.4)",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchBanner: {
    width: "100%",
    maxWidth: 420,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.4)",
  },
  stitchBannerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  stitchMiniLogo: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#E9D5FF",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchBannerTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
  },
  stitchBannerSub: {
    color: "rgba(255, 255, 255, 0.85)",
    fontSize: 12,
  },
  stitchAccentPill: {
    backgroundColor: "rgba(34, 211, 238, 0.2)",
    borderColor: STITCH_COLORS.neonCyan,
    borderWidth: 1,
    borderRadius: 9999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  stitchAccentText: {
    color: STITCH_COLORS.neonCyan,
    fontSize: 11,
    fontWeight: "700",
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
  loginMetaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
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
    backgroundColor: STITCH_COLORS.gradientStart,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.45)",
    paddingVertical: 14,
    alignItems: "center",
    boxShadow: "0px 6px 16px rgba(109, 40, 217, 0.28)",
    elevation: 4,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
  },
  dividerRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  dividerLine: { flex: 1, height: 1 },
  secondaryBtn: {
    borderWidth: 1,
    borderRadius: 9999,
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
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: STITCH_COLORS.gradientMid,
  },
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
  stitchSignInScroll: {
    flexGrow: 1,
    justifyContent: "space-between",
    padding: 16,
    gap: 16,
  },
  stitchSignInHeader: {
    alignItems: "center",
    gap: 8,
    paddingTop: 8,
    position: "relative",
  },
  stitchBackChip: {
    position: "absolute",
    left: 0,
    top: 8,
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchSignInEmblem: {
    width: 64,
    height: 64,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.45)",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 6px 16px rgba(15, 12, 41, 0.25)",
    elevation: 4,
  },
  stitchPortalKicker: {
    fontSize: 12,
    fontWeight: "600",
    color: "rgba(255, 255, 255, 0.9)",
  },
  stitchSignInTitle: {
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.25,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
    color: "#FFFFFF",
    textAlign: "center",
  },
  stitchSignInSheet: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 14,
    boxShadow: "0px 10px 24px rgba(15, 12, 41, 0.25)",
    elevation: 6,
  },
  segmentedWrap: {
    flexDirection: "row",
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  segmentedTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  segmentedTabText: {
    fontSize: 13,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
  },
  groupedInputCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
  },
  groupedInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  groupedLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  groupedTextInput: {
    fontSize: 14,
    paddingVertical: 4,
    paddingHorizontal: 0,
    ...(typeof window !== "undefined" ? ({ outlineStyle: "none" } as object) : {}),
  },
  otpPillBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 9999,
    borderWidth: 1,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  otpPillText: {
    fontSize: 14,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
  },
  stitchSupportFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingBottom: 4,
  },
  stitchSupportText: {
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.9)",
  },
  stitchRoleScroll: {
    flexGrow: 1,
    justifyContent: "space-between",
    padding: 16,
    gap: 16,
  },
  stitchRoleList: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    gap: 12,
  },
  stitchRoleCardOuter: {
    borderRadius: 16,
    overflow: "hidden",
    boxShadow: "0px 10px 20px rgba(15, 12, 41, 0.25)",
    elevation: 6,
  },
  stitchRoleCardInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    gap: 16,
  },
  stitchRoleLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  stitchRoleAvatarBox: {
    width: 60,
    height: 60,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  stitchRoleKicker: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "500",
    color: "#334155",
  },
  stitchRoleTitle: {
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.2,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
    color: "#0F172A",
  },
  stitchRoleSub: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "500",
    color: "#334155",
  },
  stitchRoleChevronCircle: {
    width: 40,
    height: 40,
    borderRadius: 9999,
    alignItems: "center",
    justifyContent: "center",
  },
  stitchRoleFooter: {
    alignItems: "center",
    gap: 12,
    paddingBottom: 8,
  },
  stitchRoleDotsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  stitchRoleDot: {
    width: 8,
    height: 8,
    borderRadius: 9999,
    backgroundColor: "rgba(255, 255, 255, 0.4)",
  },
  stitchRoleDotActive: {
    width: 24,
    backgroundColor: STITCH_COLORS.neonCyan,
  },
  stitchContextHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stitchCircleBackBtn: {
    width: 40,
    height: 40,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: "rgba(157, 77, 255, 0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchContextTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "rgba(255, 255, 255, 0.9)",
  },
  stitchCenteredGroup: {
    gap: 16,
    marginVertical: "auto",
  },
  stitchVerifyHero: {
    alignItems: "center",
    gap: 8,
  },
  stitchVerifySub: {
    fontSize: 14,
    lineHeight: 20,
    color: "rgba(255, 255, 255, 0.9)",
    textAlign: "center",
    maxWidth: 280,
  },
  stitchVerifyOption: {
    borderRadius: 16,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  stitchVerifyOptionLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  stitchVerifyOptionTitle: {
    fontSize: 14,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
    color: "#0F172A",
  },
  stitchVerifyOptionSub: {
    fontSize: 12,
    color: "#334155",
  },
  stitchOtpGrid: {
    flexDirection: "row",
    gap: 8,
    position: "relative",
  },
  stitchOtpCell: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchOtpCellText: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
  },
  stitchHiddenOtpInput: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.01,
    color: "transparent",
  },
  stitchResendRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchResendMuted: {
    fontSize: 12,
    color: "#334155",
  },
  stitchResendTimer: {
    fontSize: 12,
    fontWeight: "700",
    color: STITCH_COLORS.gradientStart,
  },
  stitchTopLabelRow: {
    alignItems: "center",
    paddingTop: 8,
  },
  stitchVerifiedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
  },
});
