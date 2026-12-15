import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
} from "lucide-react-native";
import {
  BRAND_FONT_BOLD,
  BRAND_FONT_FAMILY,
  LOGIN_COUNTRY_CODES,
  PASSWORD_REQUIREMENT_KEYS,
  RADII,
  SPACING,
  evaluatePasswordStrength,
  getRecoveryThemeTokens,
  resolveRecoveryIdentifier,
  type MobileAppSurface,
  type PasswordRequirementKey,
  type RecoveryMethod,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";
import {
  CosmicWaveBackdrop,
  GraduationCapEmblem,
  LoginCampusLandscapeSvg,
  OtpEnvelopeShieldIllustration,
  PasswordResetLockIllustration,
  SuccessOrbPedestalIllustration,
  UpdatePasswordLockIllustration,
} from "./cosmic-artwork";
import { useHardwareBack } from "./use-hardware-back";

type RecoveryStep = "request" | "otp" | "update" | "success";

export interface PasswordRecoveryShowcaseProps {
  appSurface: MobileAppSurface;
  mode: ResolvedThemeMode;
  defaultBaseUrl: string;
  onSaveBaseUrl: (url: string) => Promise<void>;
  onRequestOtp: (params: {
    identifier: string;
    channel: "EMAIL" | "SMS";
    purpose: "PASSWORD_RESET";
  }) => Promise<{
    destinationMasked?: string;
    cooldownSeconds?: number;
    expiresInMinutes?: number;
  }>;
  onVerifyOtp: (params: {
    identifier: string;
    code: string;
    channel: "EMAIL" | "SMS";
    purpose: "PASSWORD_RESET";
  }) => Promise<{ verificationToken: string; channel: "EMAIL" | "SMS" }>;
  onResetPassword: (params: {
    recipient: string;
    channel: "email" | "phone";
    verificationToken: string;
    password: string;
    confirmPassword: string;
  }) => Promise<void>;
  onAutoSignIn: (params: {
    identifier: string;
    password: string;
    baseUrl: string;
  }) => Promise<void>;
  onBackToLogin: () => void;
  isFocused?: boolean;
}

function formatMMSS(totalSec: number): string {
  const safe = Math.max(0, totalSec);
  const m = String(Math.floor(safe / 60)).padStart(2, "0");
  const s = String(safe % 60).padStart(2, "0");
  return `${m}:${s}`;
}

export function PasswordRecoveryShowcase({
  appSurface,
  mode,
  defaultBaseUrl,
  onSaveBaseUrl,
  onRequestOtp,
  onVerifyOtp,
  onResetPassword,
  onAutoSignIn,
  onBackToLogin,
  isFocused = true,
}: PasswordRecoveryShowcaseProps) {
  const { t } = useTranslation();
  const tokens = getRecoveryThemeTokens(mode);
  const webNoOutline =
    Platform.OS === "web"
      ? ({ outlineStyle: "none", outlineWidth: 0 } as never)
      : undefined;

  const [step, setStep] = useState<RecoveryStep>("request");
  const [method, setMethod] = useState<RecoveryMethod>("email");
  const [email, setEmail] = useState("");
  const [countryCode, setCountryCode] = useState("+91");
  const [countryModalOpen, setCountryModalOpen] = useState(false);
  const [phone, setPhone] = useState("");

  // Active verified context across steps
  const [activeIdentifier, setActiveIdentifier] = useState("");
  const [activeChannel, setActiveChannel] = useState<"EMAIL" | "SMS">("EMAIL");
  const [destinationMasked, setDestinationMasked] = useState("");
  const [verificationToken, setVerificationToken] = useState<string | null>(null);

  // Step 1 state
  const [sendBusy, setSendBusy] = useState(false);
  const [reqFeedback, setReqFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Step 2 (OTP Verification) state
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [focusedOtpIdx, setFocusedOtpIdx] = useState<number | null>(null);
  const otpRefs = useRef<Array<React.ComponentRef<typeof TextInput> | null>>([
    null,
    null,
    null,
    null,
    null,
    null,
  ]);
  const [expirySeconds, setExpirySeconds] = useState(300);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [otpFeedback, setOtpFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Step 3 (Update Password) state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [updateBusy, setUpdateBusy] = useState(false);
  const [updateFeedback, setUpdateFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Step 4 (Success + Auto-Login) state
  const [autoLoginFailed, setAutoLoginFailed] = useState(false);
  const floatAnim = useRef(new Animated.Value(0)).current;
  const stepFadeAnim = useRef(new Animated.Value(1)).current;
  const stepSlideAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    stepFadeAnim.setValue(0.35);
    stepSlideAnim.setValue(10);
    Animated.parallel([
      Animated.timing(stepFadeAnim, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(stepSlideAnim, {
        toValue: 0,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start();
  }, [step, stepFadeAnim, stepSlideAnim]);

  // Countdown timers on OTP step
  useEffect(() => {
    if (step !== "otp" || expirySeconds <= 0) return;
    const timer = setInterval(() => {
      setExpirySeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [step, expirySeconds]);

  useEffect(() => {
    if (step !== "otp" || resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [step, resendCooldown]);

  // Subtle floating animation on Success Orb
  useEffect(() => {
    if (step !== "success") return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: -5,
          duration: 1500,
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 1500,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [floatAnim, step]);

  // Step 4 auto-sign-in handoff into SaaS session
  useEffect(() => {
    if (step !== "success" || autoLoginFailed) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        try {
          await onAutoSignIn({
            identifier: activeIdentifier,
            password: newPassword,
            baseUrl: defaultBaseUrl,
          });
        } catch {
          if (!cancelled) {
            setAutoLoginFailed(true);
          }
        }
      })();
    }, 1500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeIdentifier, autoLoginFailed, defaultBaseUrl, newPassword, onAutoSignIn, step]);

  const handleHeaderBack = () => {
    if (step === "otp") {
      setOtpFeedback(null);
      setStep("request");
      return;
    }
    if (step === "update") {
      setUpdateFeedback(null);
      setStep("otp");
      return;
    }
    onBackToLogin();
  };

  useHardwareBack(() => {
    if (countryModalOpen) {
      setCountryModalOpen(false);
      return true;
    }
    handleHeaderBack();
    return true;
  }, isFocused);

  const handleSendOtp = async () => {
    setReqFeedback(null);
    const check = resolveRecoveryIdentifier({
      method,
      email,
      countryCode,
      phone,
    });
    if (!check.valid) {
      setReqFeedback({ ok: false, text: t(check.errorKey) });
      return;
    }

    setSendBusy(true);
    try {
      await onSaveBaseUrl(defaultBaseUrl);
      const res = await onRequestOtp({
        identifier: check.identifier,
        channel: check.channel,
        purpose: "PASSWORD_RESET",
      });

      setActiveIdentifier(check.identifier);
      setActiveChannel(check.channel);
      setDestinationMasked(res.destinationMasked || check.identifier);
      setOtpDigits(["", "", "", "", "", ""]);
      setOtpFeedback(null);
      setVerificationToken(null);
      setExpirySeconds(Math.max(60, (res.expiresInMinutes ?? 5) * 60));
      setResendCooldown(Math.max(15, res.cooldownSeconds ?? 30));
      setStep("otp");
    } catch (err) {
      setReqFeedback({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setSendBusy(false);
    }
  };

  const handleOtpDigitChange = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, "");
    setOtpFeedback(null);

    // Handle full paste across boxes
    if (clean.length > 1) {
      const pasted = clean.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""];
      for (let i = 0; i < 6; i += 1) {
        next[i] = pasted[i] ?? "";
      }
      setOtpDigits(next);
      const focusTarget = Math.min(pasted.length, 5);
      otpRefs.current[focusTarget]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[idx] = clean;
    setOtpDigits(next);
    if (clean && idx < 5) {
      otpRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpKeyPress = (idx: number, key: string) => {
    if (key === "Backspace" && !otpDigits[idx] && idx > 0) {
      const next = [...otpDigits];
      next[idx - 1] = "";
      setOtpDigits(next);
      otpRefs.current[idx - 1]?.focus();
    }
  };

  const handleVerifyOtp = async () => {
    setOtpFeedback(null);
    if (expirySeconds <= 0) {
      setOtpFeedback({ ok: false, text: t("recovery.otpExpiredErr") });
      return;
    }

    const code = otpDigits.join("");
    if (!/^\d{6}$/.test(code)) {
      setOtpFeedback({ ok: false, text: t("auth.errOtp") });
      return;
    }

    setVerifyBusy(true);
    try {
      await onSaveBaseUrl(defaultBaseUrl);
      const res = await onVerifyOtp({
        identifier: activeIdentifier,
        code,
        channel: activeChannel,
        purpose: "PASSWORD_RESET",
      });
      setVerificationToken(res.verificationToken);
      setActiveChannel(res.channel);
      setNewPassword("");
      setConfirmPassword("");
      setUpdateFeedback(null);
      setStep("update");
    } catch (err) {
      setOtpFeedback({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0) return;
    setOtpFeedback(null);
    setVerifyBusy(true);
    try {
      await onSaveBaseUrl(defaultBaseUrl);
      const res = await onRequestOtp({
        identifier: activeIdentifier,
        channel: activeChannel,
        purpose: "PASSWORD_RESET",
      });
      setOtpDigits(["", "", "", "", "", ""]);
      setExpirySeconds(Math.max(60, (res.expiresInMinutes ?? 5) * 60));
      setResendCooldown(Math.max(15, res.cooldownSeconds ?? 30));
      setOtpFeedback({ ok: true, text: t("recovery.codeResent") });
      otpRefs.current[0]?.focus();
    } catch (err) {
      setOtpFeedback({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setVerifyBusy(false);
    }
  };

  const strength = evaluatePasswordStrength(newPassword);
  const hasTypedNewPw = newPassword.length > 0;
  const hasConfirmPw = confirmPassword.length > 0;
  const passwordsMatch = hasConfirmPw && newPassword === confirmPassword;
  const canSubmitUpdate = Boolean(
    verificationToken && strength.allMet && passwordsMatch && !updateBusy,
  );

  const handleUpdatePassword = async () => {
    if (!verificationToken || !strength.allMet || !passwordsMatch) return;
    setUpdateFeedback(null);
    setUpdateBusy(true);
    try {
      await onSaveBaseUrl(defaultBaseUrl);
      await onResetPassword({
        recipient: activeIdentifier,
        channel: activeChannel === "EMAIL" ? "email" : "phone",
        verificationToken,
        password: newPassword,
        confirmPassword,
      });
      setAutoLoginFailed(false);
      setStep("success");
    } catch (err) {
      setUpdateFeedback({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setUpdateBusy(false);
    }
  };

  const reqLabelKeys: Record<PasswordRequirementKey, string> = {
    length: "recovery.reqLength",
    upper: "recovery.reqUpper",
    lower: "recovery.reqLower",
    number: "recovery.reqNumber",
    special: "recovery.reqSpecial",
  };

  const portalTargetLabel =
    appSurface === "driver"
      ? t("onboarding.tiles.transport")
      : t("dashboard.drawerDashboard");

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={tokens.backdropGradient}
        start={{ x: 0.15, y: 0 }}
        end={{ x: 0.85, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <CosmicWaveBackdrop tokens={tokens} mode={mode} variant="login" />

      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Header Row: Back Button + Centered App Brand */}
            <View style={styles.headerOuter}>
              {step !== "success" ? (
                <Pressable
                  onPress={handleHeaderBack}
                  accessibilityRole="button"
                  accessibilityLabel={
                    step === "request"
                      ? t("recovery.backToLogin")
                      : step === "otp"
                        ? t("recovery.backToForgot")
                        : t("recovery.backToOtp")
                  }
                  style={[
                    styles.backBtn,
                    {
                      backgroundColor: tokens.glassCardBg,
                      borderColor: tokens.glassCardBorder,
                    },
                    webNoOutline,
                  ]}
                >
                  <ArrowLeft size={20} color={tokens.headlineText} />
                </Pressable>
              ) : null}

              <View style={styles.brandCenter}>
                <GraduationCapEmblem tokens={tokens} width={66} height={66} />
                <Text style={[styles.brandTitle, { color: tokens.headlineText }]}>
                  {t("onboarding.brandTitle")}
                </Text>
                <Text style={[styles.brandSub, { color: tokens.subtitleText }]}>
                  {t("onboarding.brandSubtitle")}
                </Text>
              </View>
            </View>

            {/* Central Frosted Glass Recovery Card */}
            <Animated.View
              style={[
                styles.glassCard,
                {
                  backgroundColor: tokens.glassCardBg,
                  borderColor: tokens.glassCardBorder,
                  opacity: stepFadeAnim,
                  transform: [{ translateY: stepSlideAnim }],
                },
              ]}
            >
              {/* STEP 1: FORGOT PASSWORD (EMAIL | PHONE) */}
              {step === "request" ? (
                <View style={styles.stepStack}>
                  <View style={styles.illustrationCenter}>
                    <PasswordResetLockIllustration />
                  </View>

                  <Text style={[styles.cardHeading, { color: tokens.headlineText }]}>
                    {t("recovery.forgotHeading")}
                  </Text>

                  {/* Segmented Email | Phone Selector */}
                  <View
                    accessibilityRole="tablist"
                    style={[
                      styles.segmentedWrap,
                      {
                        backgroundColor: tokens.segmentedBg,
                        borderColor: tokens.segmentedBorder,
                      },
                    ]}
                  >
                    {(
                      [
                        { id: "email", label: t("auth.emailTab"), Icon: Mail },
                        { id: "phone", label: t("auth.phoneTab"), Icon: Phone },
                      ] as const
                    ).map((tab) => {
                      const active = method === tab.id;
                      const TabIcon = tab.Icon;
                      return (
                        <Pressable
                          key={tab.id}
                          onPress={() => {
                            setMethod(tab.id);
                            setReqFeedback(null);
                          }}
                          accessibilityRole="tab"
                          accessibilityState={{ selected: active }}
                          style={[styles.segTabTouch, webNoOutline]}
                        >
                          {active ? (
                            <LinearGradient
                              colors={tokens.segmentedActiveColors}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 1 }}
                              style={styles.segTabInner}
                            >
                              <TabIcon size={15} color={tokens.segmentedActiveText} />
                              <Text
                                style={[
                                  styles.segTabText,
                                  { color: tokens.segmentedActiveText },
                                ]}
                              >
                                {tab.label}
                              </Text>
                            </LinearGradient>
                          ) : (
                            <View style={styles.segTabInner}>
                              <TabIcon size={15} color={tokens.segmentedInactiveText} />
                              <Text
                                style={[
                                  styles.segTabText,
                                  { color: tokens.segmentedInactiveText },
                                ]}
                              >
                                {tab.label}
                              </Text>
                            </View>
                          )}
                        </Pressable>
                      );
                    })}
                  </View>

                  {method === "email" ? (
                    <View
                      style={[
                        styles.inputWrap,
                        {
                          backgroundColor: tokens.inputBg,
                          borderColor: tokens.inputBorder,
                        },
                      ]}
                    >
                      <Mail size={18} color={tokens.inputIcon} />
                      <TextInput
                        value={email}
                        onChangeText={(v) => {
                          setEmail(v);
                          setReqFeedback(null);
                        }}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="email-address"
                        placeholder={t("recovery.emailPlaceholder")}
                        placeholderTextColor={tokens.inputPlaceholder}
                        style={[styles.inputField, { color: tokens.inputText }, webNoOutline]}
                      />
                    </View>
                  ) : (
                    <View style={styles.phoneRow}>
                      <Pressable
                        onPress={() => setCountryModalOpen(true)}
                        accessibilityRole="button"
                        accessibilityLabel={t("auth.countryCodeLabel")}
                        style={[
                          styles.countryBtn,
                          {
                            backgroundColor: tokens.inputBg,
                            borderColor: tokens.inputBorder,
                          },
                          webNoOutline,
                        ]}
                      >
                        <Text style={[styles.countryText, { color: tokens.inputText }]}>
                          {countryCode}
                        </Text>
                        <ChevronDown size={14} color={tokens.inputIcon} />
                      </Pressable>

                      <View
                        style={[
                          styles.inputWrap,
                          styles.flex,
                          {
                            backgroundColor: tokens.inputBg,
                            borderColor: tokens.inputBorder,
                          },
                        ]}
                      >
                        <Phone size={18} color={tokens.inputIcon} />
                        <TextInput
                          value={phone}
                          onChangeText={(v) => {
                            setPhone(v);
                            setReqFeedback(null);
                          }}
                          keyboardType="phone-pad"
                          placeholder={t("recovery.phonePlaceholder")}
                          placeholderTextColor={tokens.inputPlaceholder}
                          style={[styles.inputField, { color: tokens.inputText }, webNoOutline]}
                        />
                      </View>
                    </View>
                  )}

                  {reqFeedback ? (
                    <View
                      accessibilityLiveRegion="polite"
                      style={[
                        styles.feedbackBanner,
                        {
                          backgroundColor: reqFeedback.ok
                            ? tokens.feedbackSuccessBg
                            : tokens.feedbackErrorBg,
                          borderColor: reqFeedback.ok
                            ? tokens.feedbackSuccessBorder
                            : tokens.feedbackErrorBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.feedbackText,
                          {
                            color: reqFeedback.ok
                              ? tokens.feedbackSuccessText
                              : tokens.feedbackErrorText,
                          },
                        ]}
                      >
                        {reqFeedback.text}
                      </Text>
                    </View>
                  ) : null}

                  <Pressable
                    onPress={() => void handleSendOtp()}
                    disabled={sendBusy}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      { opacity: sendBusy ? 0.72 : pressed ? 0.92 : 1 },
                      webNoOutline,
                    ]}
                  >
                    <LinearGradient
                      colors={tokens.loginCtaGradient}
                      start={{ x: 0, y: 0.5 }}
                      end={{ x: 1, y: 0.5 }}
                      style={styles.ctaBtn}
                    >
                      {sendBusy ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}
                      <Text style={styles.ctaText}>
                        {sendBusy ? t("recovery.sendingOtp") : t("recovery.sendOtp")}
                      </Text>
                      {!sendBusy ? <ArrowRight size={18} color="#FFFFFF" /> : null}
                    </LinearGradient>
                  </Pressable>

                  <Pressable
                    onPress={onBackToLogin}
                    hitSlop={8}
                    accessibilityRole="button"
                    style={[styles.centerLinkWrap, webNoOutline]}
                  >
                    <Text style={[styles.footerLinkText, { color: tokens.headlineText }]}>
                      {t("recovery.backToLogin")}
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              {/* STEP 2: OTP VERIFICATION (6 BOXES + EXPIRY + RESEND) */}
              {step === "otp" ? (
                <View style={styles.stepStack}>
                  <View style={styles.illustrationCenter}>
                    <OtpEnvelopeShieldIllustration />
                  </View>

                  <View style={styles.centerCopyBlock}>
                    <Text style={[styles.cardHeading, { color: tokens.headlineText }]}>
                      {t("recovery.verifyHeading")}
                    </Text>
                    <Text style={[styles.cardSubtext, { color: tokens.subtitleText }]}>
                      {t("recovery.verifySubtitle")}
                    </Text>
                    <Text style={[styles.destText, { color: tokens.headlineText }]}>
                      {destinationMasked}
                    </Text>
                  </View>

                  {/* 6 Individual OTP Boxes */}
                  <View style={styles.otpBoxesRow}>
                    {otpDigits.map((digit, idx) => {
                      const focused = focusedOtpIdx === idx;
                      return (
                        <TextInput
                          key={`otp-box-${idx}`}
                          ref={(el) => {
                            otpRefs.current[idx] = el;
                          }}
                          value={digit}
                          onChangeText={(txt) => handleOtpDigitChange(idx, txt)}
                          onKeyPress={({ nativeEvent }) =>
                            handleOtpKeyPress(idx, nativeEvent.key)
                          }
                          onFocus={() => setFocusedOtpIdx(idx)}
                          onBlur={() => setFocusedOtpIdx(null)}
                          keyboardType="number-pad"
                          maxLength={6}
                          textAlign="center"
                          accessibilityLabel={`OTP digit ${idx + 1}`}
                          style={[
                            styles.otpBox,
                            {
                              backgroundColor: focused
                                ? tokens.otpBoxFocusBg
                                : tokens.otpBoxBg,
                              borderColor: focused
                                ? tokens.otpBoxFocusBorder
                                : tokens.otpBoxBorder,
                              color: tokens.otpBoxText,
                            },
                            webNoOutline,
                          ]}
                        />
                      );
                    })}
                  </View>

                  {/* Expiry Countdown */}
                  <View style={styles.expiryRow}>
                    <Clock size={15} color={tokens.subtitleText} />
                    <Text style={[styles.expiryLabel, { color: tokens.subtitleText }]}>
                      {t("recovery.otpExpiresIn")}
                    </Text>
                    <Text style={[styles.expiryClock, { color: tokens.headlineText }]}>
                      {formatMMSS(expirySeconds)}
                    </Text>
                  </View>

                  {otpFeedback ? (
                    <View
                      accessibilityLiveRegion="polite"
                      style={[
                        styles.feedbackBanner,
                        {
                          backgroundColor: otpFeedback.ok
                            ? tokens.feedbackSuccessBg
                            : tokens.feedbackErrorBg,
                          borderColor: otpFeedback.ok
                            ? tokens.feedbackSuccessBorder
                            : tokens.feedbackErrorBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.feedbackText,
                          {
                            color: otpFeedback.ok
                              ? tokens.feedbackSuccessText
                              : tokens.feedbackErrorText,
                          },
                        ]}
                      >
                        {otpFeedback.text}
                      </Text>
                    </View>
                  ) : null}

                  <Pressable
                    onPress={() => void handleVerifyOtp()}
                    disabled={verifyBusy || expirySeconds <= 0}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      {
                        opacity:
                          verifyBusy || expirySeconds <= 0 ? 0.65 : pressed ? 0.92 : 1,
                      },
                      webNoOutline,
                    ]}
                  >
                    <LinearGradient
                      colors={tokens.loginCtaGradient}
                      start={{ x: 0, y: 0.5 }}
                      end={{ x: 1, y: 0.5 }}
                      style={styles.ctaBtn}
                    >
                      {verifyBusy ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}
                      <Text style={styles.ctaText}>
                        {verifyBusy ? t("recovery.verifyingOtp") : t("recovery.verifyOtp")}
                      </Text>
                      {!verifyBusy ? <ArrowRight size={18} color="#FFFFFF" /> : null}
                    </LinearGradient>
                  </Pressable>

                  <View style={styles.otpFooterActions}>
                    <View style={styles.resendRow}>
                      <Text style={[styles.mutedSmall, { color: tokens.subtitleText }]}>
                        {t("recovery.didntReceive")}
                      </Text>
                      <Pressable
                        onPress={() => void handleResendOtp()}
                        disabled={resendCooldown > 0 || verifyBusy}
                        hitSlop={6}
                        style={webNoOutline}
                      >
                        <Text
                          style={[
                            styles.footerLinkText,
                            {
                              color: tokens.linkAccent,
                              opacity: resendCooldown > 0 ? 0.65 : 1,
                            },
                          ]}
                        >
                          {resendCooldown > 0
                            ? t("recovery.resendIn", { seconds: resendCooldown })
                            : t("recovery.resendOtp")}
                        </Text>
                      </Pressable>
                    </View>

                    <Pressable
                      onPress={() => {
                        setOtpFeedback(null);
                        setStep("request");
                      }}
                      hitSlop={8}
                      style={webNoOutline}
                    >
                      <Text style={[styles.footerLinkText, { color: tokens.headlineText }]}>
                        {activeChannel === "SMS"
                          ? t("recovery.changePhone")
                          : t("recovery.changeEmail")}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}

              {/* STEP 3: UPDATE PASSWORD (5 LIVE RULES + VISIBILITY TOGGLES) */}
              {step === "update" ? (
                <View style={styles.stepStack}>
                  <View style={styles.illustrationCenter}>
                    <UpdatePasswordLockIllustration />
                  </View>

                  <View style={styles.centerCopyBlock}>
                    <Text style={[styles.cardHeading, { color: tokens.headlineText }]}>
                      {t("recovery.updateHeading")}
                    </Text>
                    <Text style={[styles.cardSubtext, { color: tokens.subtitleText }]}>
                      {t("recovery.updateSubtitle")}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.inputWrap,
                      {
                        backgroundColor: tokens.inputBg,
                        borderColor: tokens.inputBorder,
                      },
                    ]}
                  >
                    <Lock size={18} color={tokens.inputIcon} />
                    <TextInput
                      value={newPassword}
                      onChangeText={(v) => {
                        setNewPassword(v);
                        setUpdateFeedback(null);
                      }}
                      secureTextEntry={!showNewPassword}
                      autoCapitalize="none"
                      placeholder={t("recovery.newPasswordPlaceholder")}
                      placeholderTextColor={tokens.inputPlaceholder}
                      style={[styles.inputField, { color: tokens.inputText }, webNoOutline]}
                    />
                    <Pressable
                      onPress={() => setShowNewPassword((p) => !p)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={
                        showNewPassword ? t("auth.hidePassword") : t("auth.showPassword")
                      }
                      style={[styles.eyeBtn, webNoOutline]}
                    >
                      {showNewPassword ? (
                        <EyeOff size={18} color={tokens.inputIcon} />
                      ) : (
                        <Eye size={18} color={tokens.inputIcon} />
                      )}
                    </Pressable>
                  </View>

                  <View>
                    <View
                      style={[
                        styles.inputWrap,
                        {
                          backgroundColor: tokens.inputBg,
                          borderColor: tokens.inputBorder,
                        },
                      ]}
                    >
                      <Lock size={18} color={tokens.inputIcon} />
                      <TextInput
                        value={confirmPassword}
                        onChangeText={(v) => {
                          setConfirmPassword(v);
                          setUpdateFeedback(null);
                        }}
                        secureTextEntry={!showConfirmPassword}
                        autoCapitalize="none"
                        placeholder={t("recovery.confirmPasswordPlaceholder")}
                        placeholderTextColor={tokens.inputPlaceholder}
                        style={[styles.inputField, { color: tokens.inputText }, webNoOutline]}
                      />
                      <Pressable
                        onPress={() => setShowConfirmPassword((p) => !p)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={
                          showConfirmPassword ? t("auth.hidePassword") : t("auth.showPassword")
                        }
                        style={[styles.eyeBtn, webNoOutline]}
                      >
                        {showConfirmPassword ? (
                          <EyeOff size={18} color={tokens.inputIcon} />
                        ) : (
                          <Eye size={18} color={tokens.inputIcon} />
                        )}
                      </Pressable>
                    </View>

                    {hasConfirmPw && !passwordsMatch ? (
                      <Text
                        style={[
                          styles.mismatchText,
                          { color: tokens.feedbackErrorText },
                        ]}
                      >
                        {t("auth.passwordsMismatch")}
                      </Text>
                    ) : null}
                  </View>

                  {/* 5 Password Requirements Checklist Card */}
                  <View
                    style={[
                      styles.reqCard,
                      {
                        backgroundColor: tokens.reqCardBg,
                        borderColor: tokens.reqCardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.reqTitle, { color: tokens.headlineText }]}>
                      {t("recovery.requirementsTitle")}
                    </Text>

                    <View style={styles.reqList}>
                      {PASSWORD_REQUIREMENT_KEYS.map((key) => {
                        const met = strength.rules[key];
                        const dotBg = met
                          ? tokens.reqDotMetBg
                          : hasTypedNewPw
                            ? tokens.reqDotInvalidBg
                            : tokens.reqDotUnmetBg;
                        return (
                          <View key={key} style={styles.reqRow}>
                            <View
                              style={[
                                styles.reqDot,
                                {
                                  backgroundColor: dotBg,
                                  borderColor: met
                                    ? "#FFFFFF"
                                    : tokens.reqCardBorder,
                                },
                              ]}
                            >
                              <Check
                                size={11}
                                color={met ? "#FFFFFF" : tokens.reqTextUnmet}
                                strokeWidth={2.5}
                              />
                            </View>
                            <Text
                              style={[
                                styles.reqLabel,
                                {
                                  color: met
                                    ? tokens.reqTextMet
                                    : tokens.reqTextUnmet,
                                },
                              ]}
                            >
                              {t(reqLabelKeys[key])}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  </View>

                  {updateFeedback ? (
                    <View
                      accessibilityLiveRegion="polite"
                      style={[
                        styles.feedbackBanner,
                        {
                          backgroundColor: updateFeedback.ok
                            ? tokens.feedbackSuccessBg
                            : tokens.feedbackErrorBg,
                          borderColor: updateFeedback.ok
                            ? tokens.feedbackSuccessBorder
                            : tokens.feedbackErrorBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.feedbackText,
                          {
                            color: updateFeedback.ok
                              ? tokens.feedbackSuccessText
                              : tokens.feedbackErrorText,
                          },
                        ]}
                      >
                        {updateFeedback.text}
                      </Text>
                    </View>
                  ) : null}

                  <Pressable
                    onPress={() => void handleUpdatePassword()}
                    disabled={!canSubmitUpdate}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      {
                        opacity: !canSubmitUpdate ? 0.58 : pressed ? 0.92 : 1,
                      },
                      webNoOutline,
                    ]}
                  >
                    <LinearGradient
                      colors={tokens.loginCtaGradient}
                      start={{ x: 0, y: 0.5 }}
                      end={{ x: 1, y: 0.5 }}
                      style={styles.ctaBtn}
                    >
                      {updateBusy ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}
                      <Text style={styles.ctaText}>
                        {updateBusy
                          ? t("recovery.updatingPassword")
                          : t("recovery.updatePassword")}
                      </Text>
                      {!updateBusy ? <ArrowRight size={18} color="#FFFFFF" /> : null}
                    </LinearGradient>
                  </Pressable>
                </View>
              ) : null}

              {/* STEP 4: PASSWORD RESET SUCCESS & AUTOMATIC REDIRECT */}
              {step === "success" ? (
                <View style={styles.successStack}>
                  <Animated.View
                    style={[
                      styles.illustrationCenter,
                      { transform: [{ translateY: floatAnim }] },
                    ]}
                  >
                    <SuccessOrbPedestalIllustration />
                  </Animated.View>

                  <Text style={[styles.cardHeading, { color: tokens.headlineText }]}>
                    {t("recovery.successHeading")}
                  </Text>

                  <Text style={[styles.cardSubtext, { color: tokens.subtitleText }]}>
                    {autoLoginFailed
                      ? t("recovery.successFallbackBody")
                      : t("recovery.successBody")}
                  </Text>

                  {!autoLoginFailed ? (
                    <View
                      style={[
                        styles.redirectPill,
                        {
                          backgroundColor: tokens.inputBg,
                          borderColor: tokens.glassCardBorder,
                        },
                      ]}
                    >
                      <ActivityIndicator size="small" color={tokens.linkAccent} />
                      <Text style={[styles.redirectText, { color: tokens.headlineText }]}>
                        {t("recovery.openingDashboard", { portal: portalTargetLabel })}
                      </Text>
                    </View>
                  ) : (
                    <Pressable
                      onPress={onBackToLogin}
                      accessibilityRole="button"
                      style={[styles.fullWidthBtn, webNoOutline]}
                    >
                      <LinearGradient
                        colors={tokens.loginCtaGradient}
                        start={{ x: 0, y: 0.5 }}
                        end={{ x: 1, y: 0.5 }}
                        style={styles.ctaBtn}
                      >
                        <Text style={styles.ctaText}>{t("recovery.backToLogin")}</Text>
                        <ArrowRight size={18} color="#FFFFFF" />
                      </LinearGradient>
                    </Pressable>
                  )}
                </View>
              ) : null}
            </Animated.View>

            {/* Bottom Glowing School Landscape */}
            <View style={styles.landscapeWrap} pointerEvents="none">
              <LoginCampusLandscapeSvg tokens={tokens} />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>

      {/* Country Code Modal */}
      <Modal
        visible={countryModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCountryModalOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setCountryModalOpen(false)}
        >
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: mode === "dark" ? "#141731" : "#FFFFFF",
                borderColor: tokens.glassCardBorder,
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: tokens.headlineText }]}>
              {t("auth.countryCodeLabel")}
            </Text>
            {LOGIN_COUNTRY_CODES.map((cc) => {
              const selected = cc.code === countryCode;
              return (
                <Pressable
                  key={cc.code}
                  onPress={() => {
                    setCountryCode(cc.code);
                    setCountryModalOpen(false);
                  }}
                  style={[
                    styles.countryOption,
                    {
                      backgroundColor: selected ? tokens.glassRowBg : "transparent",
                      borderColor: selected ? tokens.glassCardBorder : "transparent",
                    },
                  ]}
                >
                  <Text style={[styles.countryOptionText, { color: tokens.headlineText }]}>
                    {cc.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "space-between",
    paddingTop: SPACING.sm,
  },
  headerOuter: {
    width: "90%",
    maxWidth: 368,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    marginTop: SPACING.sm,
    marginBottom: SPACING.md,
    position: "relative",
  },
  backBtn: {
    position: "absolute",
    left: 0,
    top: 4,
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 4,
  },
  brandCenter: {
    alignItems: "center",
  },
  brandTitle: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "800",
    letterSpacing: -0.3,
    marginTop: 4,
  },
  brandSub: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "500",
  },
  glassCard: {
    width: "90%",
    maxWidth: 368,
    alignSelf: "center",
    borderRadius: 28,
    borderWidth: 1,
    padding: SPACING.xxl,
  },
  stepStack: {
    gap: 14,
  },
  successStack: {
    gap: 14,
    alignItems: "center",
  },
  illustrationCenter: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  centerCopyBlock: {
    alignItems: "center",
    gap: 4,
  },
  cardHeading: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 23,
    lineHeight: 29,
    fontWeight: "800",
    textAlign: "center",
  },
  cardSubtext: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  destText: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 2,
  },
  segmentedWrap: {
    flexDirection: "row",
    borderRadius: RADII.pill,
    borderWidth: 1,
    padding: 5,
    gap: 5,
  },
  segTabTouch: { flex: 1 },
  segTabInner: {
    height: 38,
    borderRadius: RADII.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  segTabText: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 12,
    fontWeight: "700",
  },
  inputWrap: {
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  inputField: {
    flex: 1,
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 14,
    paddingVertical: 4,
  },
  phoneRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  countryBtn: {
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  countryText: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 14,
    fontWeight: "700",
  },
  eyeBtn: { padding: 4 },
  mismatchText: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 6,
    paddingHorizontal: 6,
  },
  otpBoxesRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 6,
  },
  otpBox: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 18,
    fontWeight: "800",
  },
  expiryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  expiryLabel: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 12,
  },
  expiryClock: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 12,
    fontWeight: "700",
  },
  otpFooterActions: {
    alignItems: "center",
    gap: 10,
    paddingTop: 2,
  },
  resendRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  mutedSmall: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 12,
  },
  reqCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  reqTitle: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 12,
    fontWeight: "700",
  },
  reqList: { gap: 7 },
  reqRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  reqDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  reqLabel: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 12,
    flex: 1,
  },
  feedbackBanner: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  feedbackText: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
  },
  ctaBtn: {
    height: 50,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.35)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  ctaText: {
    color: "#FFFFFF",
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 15,
    fontWeight: "700",
  },
  fullWidthBtn: {
    width: "100%",
    marginTop: 4,
  },
  redirectPill: {
    width: "100%",
    height: 48,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginTop: 4,
  },
  redirectText: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 14,
    fontWeight: "700",
  },
  centerLinkWrap: {
    alignSelf: "center",
    paddingVertical: 4,
  },
  footerLinkText: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 12,
    fontWeight: "700",
  },
  landscapeWrap: {
    width: "100%",
    marginTop: SPACING.md,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(8, 11, 99, 0.72)",
    justifyContent: "center",
    alignItems: "center",
    padding: SPACING.xl,
  },
  modalCard: {
    width: "100%",
    maxWidth: 340,
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  modalTitle: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center",
  },
  countryOption: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: SPACING.md,
  },
  countryOptionText: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
  },
});
