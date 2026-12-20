import React, { useState } from "react";
import {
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
  ArrowRight,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  ShieldAlert,
  User,
  X,
} from "lucide-react-native";
import {
  BRAND_FONT_BOLD,
  BRAND_FONT_FAMILY,
  LOGIN_COUNTRY_CODES,
  MobileApiError,
  RADII,
  SPACING,
  getLoginThemeTokens,
  resolveLoginIdentifier,
  validateLoginCredential,
  type LoginMethod,
  type MobileAppSurface,
  type MobileAuthUser,
  type MobileLocale,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";
import {
  CosmicWaveBackdrop,
  GraduationCapEmblem,
  LoginCampusLandscapeSvg,
} from "./cosmic-artwork";
import { useSmoothFocusEntrance, useSmoothKeyTransition } from "./smooth-motion";
import { useHardwareBack } from "./use-hardware-back";

export interface LoginShowcaseProps {
  appSurface: MobileAppSurface;
  mode: ResolvedThemeMode;
  locale?: MobileLocale;
  defaultBaseUrl: string;
  isLoading: boolean;
  mustChangePasswordUser?: MobileAuthUser | null;
  onToggleTheme?: () => void;
  onChangeLocale?: (locale: MobileLocale) => void;
  onSaveBaseUrl: (url: string) => Promise<void>;
  onRequestOtp: (params: {
    identifier: string;
    channel: "EMAIL" | "SMS";
    purpose?: "LOGIN" | "PASSWORD_RESET";
  }) => Promise<{ destinationMasked?: string }>;
  onVerifyOtp: (params: {
    identifier: string;
    code: string;
    channel: "EMAIL" | "SMS";
    purpose?: "LOGIN" | "PASSWORD_RESET";
  }) => Promise<{ verificationToken: string; channel: "EMAIL" | "SMS" }>;
  onSignIn: (params: {
    identifier: string;
    password?: string;
    verificationToken?: string;
    channel?: "EMAIL" | "SMS";
    schoolSlug?: string;
    baseUrl?: string;
    acceptedTerms?: boolean;
    termsVersion?: string;
  }) => Promise<void>;
  onChangePassword?: (params: {
    currentPassword?: string;
    newPassword: string;
  }) => Promise<void>;
  onResetPassword?: (params: {
    recipient: string;
    channel: "email" | "phone";
    verificationToken: string;
    password: string;
    confirmPassword: string;
  }) => Promise<void>;
  onOpenForgotPassword?: () => void;
  onReplayTour?: () => void;
  isFocused?: boolean;
}

export function LoginShowcase({
  appSurface,
  mode,
  defaultBaseUrl,
  isLoading,
  mustChangePasswordUser = null,
  onSaveBaseUrl,
  onRequestOtp,
  onVerifyOtp,
  onSignIn,
  onChangePassword,
  onResetPassword,
  onOpenForgotPassword,
  isFocused = true,
}: LoginShowcaseProps) {
  const { t } = useTranslation();
  const tokens = getLoginThemeTokens(mode);
  const focusEntrance = useSmoothFocusEntrance(isFocused);
  const webNoOutline =
    Platform.OS === "web"
      ? ({ outlineStyle: "none", outlineWidth: 0 } as never)
      : undefined;

  const [method, setMethod] = useState<LoginMethod>("userid");
  const [authMode, setAuthMode] = useState<"password" | "otp">("password");

  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [countryCode, setCountryCode] = useState("+91");
  const [countryModalOpen, setCountryModalOpen] = useState(false);
  const [phone, setPhone] = useState("");

  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [otpCode, setOtpCode] = useState("");
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [otpBusy, setOtpBusy] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsModalOpen, setTermsModalOpen] = useState(false);

  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [minorBlocked, setMinorBlocked] = useState(false);

  // Forced temp-password update state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwdChangeError, setPwdChangeError] = useState<string | null>(null);
  const [pwdChangeBusy, setPwdChangeBusy] = useState(false);

  // Forgot Password flow state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetRecipient, setResetRecipient] = useState("");
  const [resetOtp, setResetOtp] = useState("");
  const [resetNewPwd, setResetNewPwd] = useState("");
  const [resetConfirmPwd, setResetConfirmPwd] = useState("");
  const [resetOtpSentTo, setResetOtpSentTo] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const formMotion = useSmoothKeyTransition(`${method}-${authMode}`, 6);

  useHardwareBack(() => {
    if (termsModalOpen) {
      setTermsModalOpen(false);
      return true;
    }
    if (countryModalOpen) {
      setCountryModalOpen(false);
      return true;
    }
    if (forgotOpen) {
      setForgotOpen(false);
      return true;
    }
    return false;
  }, isFocused);

  const clearStatus = () => {
    setFeedback(null);
    setMinorBlocked(false);
  };

  const handleMethodChange = (next: LoginMethod) => {
    setMethod(next);
    clearStatus();
    setOtpSentTo(null);
  };

  const resolveIdentifier = () =>
    resolveLoginIdentifier({ method, userId, email, countryCode, phone });

  const handleSendOtp = async () => {
    clearStatus();
    const idCheck = resolveIdentifier();
    if (!idCheck.valid) {
      setFeedback({ ok: false, text: t(idCheck.errorKey) });
      return;
    }

    setOtpBusy(true);
    try {
      await onSaveBaseUrl(defaultBaseUrl);
      const channel = method === "email" || idCheck.identifier.includes("@") ? "EMAIL" : "SMS";
      const res = await onRequestOtp({ identifier: idCheck.identifier, channel });
      const target = res.destinationMasked || idCheck.identifier;
      setOtpSentTo(target);
      setFeedback({ ok: true, text: t("auth.otpSent", { destination: target }) });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setOtpBusy(false);
    }
  };

  const handleSubmit = async () => {
    clearStatus();
    const idCheck = resolveIdentifier();
    if (!idCheck.valid) {
      setFeedback({ ok: false, text: t(idCheck.errorKey) });
      return;
    }

    const credCheck = validateLoginCredential({ authMode, password, otpCode });
    if (!credCheck.valid) {
      setFeedback({ ok: false, text: t(credCheck.errorKey) });
      return;
    }

    if (!acceptedTerms) {
      setFeedback({ ok: false, text: t("auth.errTermsRequired") });
      return;
    }

    try {
      if (authMode === "password") {
        await onSignIn({
          baseUrl: defaultBaseUrl,
          identifier: idCheck.identifier,
          password: password.trim(),
          acceptedTerms: true,
          termsVersion: "2026-12",
        });
      } else {
        await onSaveBaseUrl(defaultBaseUrl);
        const channel = method === "email" || idCheck.identifier.includes("@") ? "EMAIL" : "SMS";
        const verified = await onVerifyOtp({
          identifier: idCheck.identifier,
          code: otpCode.trim(),
          channel,
        });
        await onSignIn({
          baseUrl: defaultBaseUrl,
          identifier: idCheck.identifier,
          verificationToken: verified.verificationToken,
          channel: verified.channel,
          acceptedTerms: true,
          termsVersion: "2026-12",
        });
      }
      setFeedback({
        ok: true,
        text: t("auth.signedInAs", { identity: idCheck.identifier }),
      });
    } catch (err) {
      if (err instanceof MobileApiError) {
        if (err.code === "MINOR_PORTAL_RESTRICTED") {
          setMinorBlocked(true);
        }
        if (appSurface === "driver" && err.status === 403 && err.code === "PORTAL_ACCESS_DENIED") {
          setFeedback({ ok: false, text: t("auth.driverDenied") });
          return;
        }
        if (appSurface === "campus" && err.status === 403 && err.code === "PORTAL_ACCESS_DENIED") {
          setFeedback({ ok: false, text: t("auth.campusDenied") });
          return;
        }
        setFeedback({ ok: false, text: err.message });
        return;
      }
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    }
  };

  const handleTempPasswordUpdate = async () => {
    if (!onChangePassword) return;
    setPwdChangeError(null);
    if (newPassword.trim().length < 8) {
      setPwdChangeError(t("auth.errPassword"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdChangeError(t("auth.passwordsMismatch"));
      return;
    }
    setPwdChangeBusy(true);
    try {
      await onChangePassword({
        currentPassword: password.trim() || undefined,
        newPassword: newPassword.trim(),
      });
    } catch (err) {
      setPwdChangeError(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setPwdChangeBusy(false);
    }
  };

  const openForgotModal = () => {
    setResetError(null);
    setResetOtpSentTo(null);
    setResetOtp("");
    setResetNewPwd("");
    setResetConfirmPwd("");
    if (method === "email" && email.trim()) {
      setResetRecipient(email.trim());
    } else if (method === "phone" && phone.trim()) {
      setResetRecipient(`${countryCode}${phone.replace(/\D/g, "")}`);
    }
    setForgotOpen(true);
  };

  const handleSendResetOtp = async () => {
    setResetError(null);
    const trimmed = resetRecipient.trim();
    if (trimmed.length < 3) {
      setResetError(
        method === "email" ? t("auth.errEmail") : t("auth.forgotPasswordRecipientPlaceholder"),
      );
      return;
    }
    setResetBusy(true);
    try {
      await onSaveBaseUrl(defaultBaseUrl);
      const channel: "EMAIL" | "SMS" = trimmed.includes("@") ? "EMAIL" : "SMS";
      const res = await onRequestOtp({
        identifier: trimmed,
        channel,
        purpose: "PASSWORD_RESET",
      });
      setResetOtpSentTo(res.destinationMasked || trimmed);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setResetBusy(false);
    }
  };

  const handleResetPasswordSubmit = async () => {
    if (!onResetPassword) return;
    setResetError(null);
    const trimmed = resetRecipient.trim();
    if (trimmed.length < 3) {
      setResetError(t("auth.forgotPasswordRecipientPlaceholder"));
      return;
    }
    if (!/^\d{6}$/.test(resetOtp.trim())) {
      setResetError(t("auth.errOtp"));
      return;
    }
    const pwdVal = resetNewPwd.trim();
    if (
      pwdVal.length < 8 ||
      !/[A-Z]/.test(pwdVal) ||
      !/[a-z]/.test(pwdVal) ||
      !/[0-9]/.test(pwdVal)
    ) {
      setResetError(t("auth.errPasswordStrong"));
      return;
    }
    if (pwdVal !== resetConfirmPwd.trim()) {
      setResetError(t("auth.passwordsMismatch"));
      return;
    }

    setResetBusy(true);
    try {
      await onSaveBaseUrl(defaultBaseUrl);
      const otpChannel: "EMAIL" | "SMS" = trimmed.includes("@") ? "EMAIL" : "SMS";
      const verified = await onVerifyOtp({
        identifier: trimmed,
        code: resetOtp.trim(),
        channel: otpChannel,
        purpose: "PASSWORD_RESET",
      });
      await onResetPassword({
        recipient: trimmed,
        channel: verified.channel === "EMAIL" ? "email" : "phone",
        verificationToken: verified.verificationToken,
        password: pwdVal,
        confirmPassword: resetConfirmPwd.trim(),
      });
      setForgotOpen(false);
      setFeedback({ ok: true, text: t("auth.passwordResetSuccess") });
    } catch (err) {
      setResetError(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setResetBusy(false);
    }
  };

  const methodTabs: Array<{ id: LoginMethod; label: string; Icon: typeof User }> = [
    { id: "userid", label: t("auth.userIdTab"), Icon: User },
    { id: "email", label: t("auth.emailTab"), Icon: Mail },
    { id: "phone", label: t("auth.phoneTab"), Icon: Phone },
  ];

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
            {/* Brand Header */}
            <View style={styles.brandHeader}>
              <GraduationCapEmblem tokens={tokens} width={84} height={84} />
              <Text style={[styles.brandDisplay, { color: tokens.headlineText }]}>
                {t("onboarding.brandTitle")}
              </Text>
              <Text style={[styles.brandSub, { color: tokens.subtitleText }]}>
                {appSurface === "driver"
                  ? `${t("onboarding.brandSubtitle")} · ${t("auth.driverSurfaceTag")}`
                  : t("onboarding.brandSubtitle")}
              </Text>
            </View>

            {/* Central Glass Login Card */}
            <Animated.View
              style={[
                styles.glassCard,
                {
                  backgroundColor: tokens.glassCardBg,
                  borderColor: tokens.glassCardBorder,
                },
                focusEntrance,
              ]}
            >
              <View style={styles.cardHeader}>
                <Text style={[styles.cardSubtitle, { color: tokens.subtitleText }]}>
                  {t("auth.signInToAccount")}
                </Text>
              </View>

              {/* 3-Tab Segmented Method Selector */}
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
                {methodTabs.map((tab) => {
                  const active = method === tab.id;
                  const TabIcon = tab.Icon;
                  return (
                    <Pressable
                      key={tab.id}
                      onPress={() => handleMethodChange(tab.id)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      style={styles.segTabTouchable}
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
                            style={[styles.segTabText, { color: tokens.segmentedActiveText }]}
                            numberOfLines={1}
                          >
                            {tab.label}
                          </Text>
                        </LinearGradient>
                      ) : (
                        <View style={styles.segTabInner}>
                          <TabIcon size={15} color={tokens.segmentedInactiveText} />
                          <Text
                            style={[styles.segTabText, { color: tokens.segmentedInactiveText }]}
                            numberOfLines={1}
                          >
                            {tab.label}
                          </Text>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </View>

              {/* Active Identifier Field */}
              {(() => {
                const formBody = (
                  <Animated.View style={[styles.formStack, formMotion]}>
                {method === "userid" ? (
                  <View
                    style={[
                      styles.inputWrap,
                      {
                        backgroundColor: tokens.inputBg,
                        borderColor: tokens.inputBorder,
                      },
                    ]}
                  >
                    <User size={18} color={tokens.inputIcon} />
                    <TextInput
                      value={userId}
                      onChangeText={(v) => {
                        setUserId(v);
                        clearStatus();
                      }}
                      autoCapitalize="none"
                      autoCorrect={false}
                      placeholder={t("auth.userIdPlaceholder")}
                      placeholderTextColor={tokens.inputPlaceholder}
                      style={[styles.inputField, { color: tokens.inputText }, webNoOutline]}
                    />
                  </View>
                ) : null}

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
                        clearStatus();
                      }}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      placeholder={t("auth.emailPlaceholder")}
                      placeholderTextColor={tokens.inputPlaceholder}
                      style={[styles.inputField, { color: tokens.inputText }, webNoOutline]}
                    />
                  </View>
                ) : null}

                {method === "phone" ? (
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
                          clearStatus();
                        }}
                        keyboardType="phone-pad"
                        placeholder={t("auth.phonePlaceholder")}
                        placeholderTextColor={tokens.inputPlaceholder}
                        style={[styles.inputField, { color: tokens.inputText }, webNoOutline]}
                      />
                    </View>
                  </View>
                ) : null}

                {/* Password OR OTP Credential Field */}
                {authMode === "password" ? (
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
                      value={password}
                      onChangeText={(v) => {
                        setPassword(v);
                        clearStatus();
                      }}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoComplete="current-password"
                      returnKeyType="go"
                      onSubmitEditing={() => void handleSubmit()}
                      placeholder={t("auth.passwordPlaceholder")}
                      placeholderTextColor={tokens.inputPlaceholder}
                      style={[styles.inputField, { color: tokens.inputText }, webNoOutline]}
                    />
                    <Pressable
                      onPress={() => setShowPassword((prev) => !prev)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={
                        showPassword ? t("auth.hidePassword") : t("auth.showPassword")
                      }
                      accessibilityState={{ selected: showPassword }}
                      style={[styles.eyeBtn, webNoOutline]}
                    >
                      {showPassword ? (
                        <EyeOff size={18} color={tokens.inputIcon} />
                      ) : (
                        <Eye size={18} color={tokens.inputIcon} />
                      )}
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.otpGroup}>
                    <Pressable
                      onPress={() => void handleSendOtp()}
                      disabled={otpBusy}
                      accessibilityRole="button"
                      style={[
                        styles.secondaryGlassBtn,
                        {
                          backgroundColor: tokens.inputBg,
                          borderColor: tokens.inputBorder,
                          opacity: otpBusy ? 0.65 : 1,
                        },
                        webNoOutline,
                      ]}
                    >
                      <Text style={[styles.secondaryGlassText, { color: tokens.inputText }]}>
                        {otpBusy ? t("recovery.sendingOtp") : t("auth.sendOtp")}
                      </Text>
                    </Pressable>

                    {otpSentTo ? (
                      <Text style={[styles.otpHint, { color: tokens.subtitleText }]}>
                        {t("auth.otpSent", { destination: otpSentTo })}
                      </Text>
                    ) : null}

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
                        value={otpCode}
                        onChangeText={(v) => {
                          setOtpCode(v);
                          clearStatus();
                        }}
                        keyboardType="number-pad"
                        maxLength={6}
                        placeholder={t("auth.otpLabel")}
                        placeholderTextColor={tokens.inputPlaceholder}
                        style={[styles.inputField, { color: tokens.inputText }, webNoOutline]}
                      />
                    </View>
                  </View>
                )}

                {/* Minor Restriction Alert */}
                {minorBlocked ? (
                  <View
                    style={[
                      styles.feedbackBanner,
                      {
                        backgroundColor: tokens.feedbackErrorBg,
                        borderColor: tokens.feedbackErrorBorder,
                      },
                    ]}
                  >
                    <ShieldAlert size={15} color={tokens.feedbackErrorText} />
                    <Text style={[styles.feedbackText, { color: tokens.feedbackErrorText }]}>
                      {t("auth.minorPolicyNotice")}
                    </Text>
                  </View>
                ) : null}

                {/* Terms & Conditions Consent Checkbox */}
                <View style={styles.termsRow}>
                  <Pressable
                    onPress={() => {
                      setAcceptedTerms((prev) => !prev);
                      clearStatus();
                    }}
                    hitSlop={8}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: acceptedTerms }}
                    accessibilityLabel={t("auth.termsConsentLink")}
                    style={[
                      styles.termsCheckbox,
                      {
                        backgroundColor: acceptedTerms ? "#7A38E5" : tokens.inputBg,
                        borderColor: acceptedTerms ? "#29D8F5" : tokens.inputBorder,
                      },
                      webNoOutline,
                    ]}
                  >
                    {acceptedTerms ? (
                      <Check size={13} color="#FFFFFF" strokeWidth={3} />
                    ) : null}
                  </Pressable>
                  <View style={styles.termsTextWrap}>
                    <Pressable
                      onPress={() => {
                        setAcceptedTerms((prev) => !prev);
                        clearStatus();
                      }}
                      style={webNoOutline}
                    >
                      <Text style={[styles.termsLabel, { color: tokens.subtitleText }]}>
                        {t("auth.termsConsentPrefix")}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setTermsModalOpen(true)}
                      hitSlop={6}
                      accessibilityRole="button"
                      style={webNoOutline}
                    >
                      <Text style={[styles.termsLinkText, { color: "#FFFFFF" }]}>
                        {t("auth.termsConsentLink")}
                      </Text>
                    </Pressable>
                  </View>
                </View>

                {/* Inline Validation / Auth Status Banner */}
                {feedback ? (
                  <View
                    accessibilityLiveRegion="polite"
                    style={[
                      styles.feedbackBanner,
                      {
                        backgroundColor: feedback.ok
                          ? tokens.feedbackSuccessBg
                          : tokens.feedbackErrorBg,
                        borderColor: feedback.ok
                          ? tokens.feedbackSuccessBorder
                          : tokens.feedbackErrorBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.feedbackText,
                        {
                          color: feedback.ok
                            ? tokens.feedbackSuccessText
                            : tokens.feedbackErrorText,
                        },
                      ]}
                    >
                      {feedback.text}
                    </Text>
                  </View>
                ) : null}

                {/* Login Primary Gradient CTA */}
                <Pressable
                  onPress={() => void handleSubmit()}
                  disabled={isLoading}
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    marginTop: SPACING.xs,
                    opacity: isLoading ? 0.75 : pressed ? 0.92 : 1,
                  })}
                >
                  <LinearGradient
                    colors={tokens.loginCtaGradient}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={styles.loginCtaBtn}
                  >
                    <Text style={styles.loginCtaText}>
                      {isLoading ? t("auth.signingIn") : t("auth.loginButton")}
                    </Text>
                    {!isLoading ? <ArrowRight size={18} color="#FFFFFF" /> : null}
                  </LinearGradient>
                </Pressable>

                {/* Secondary Links: OTP Switch + Forgot Password */}
                <View style={styles.cardFooterLinks}>
                  <Pressable
                    onPress={() => {
                      setAuthMode((prev) => (prev === "password" ? "otp" : "password"));
                      clearStatus();
                    }}
                    hitSlop={8}
                    accessibilityRole="button"
                    style={webNoOutline}
                  >
                    <Text style={[styles.linkText, { color: tokens.subtitleText }]}>
                      {authMode === "password"
                        ? t("auth.useOtpInstead")
                        : t("auth.usePasswordInstead")}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      if (onOpenForgotPassword) {
                        onOpenForgotPassword();
                      } else {
                        openForgotModal();
                      }
                    }}
                    hitSlop={8}
                    accessibilityRole="button"
                    style={webNoOutline}
                  >
                    <Text style={[styles.linkText, { color: tokens.subtitleText }]}>
                      {t("auth.forgotPassword")}
                    </Text>
                  </Pressable>
                </View>
              </Animated.View>
                );

                if (Platform.OS === "web") {
                  return (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSubmit();
                      }}
                      style={{ width: "100%" }}
                    >
                      {formBody}
                    </form>
                  );
                }

                return formBody;
              })()}
            </Animated.View>

            {/* Bottom Glowing Campus Landscape SVG */}
            <View style={styles.landscapeWrap} pointerEvents="none">
              <LoginCampusLandscapeSvg tokens={tokens} />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>

      {/* Terms & Conditions Modal */}
      <Modal
        visible={termsModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setTermsModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: mode === "dark" ? "#141731" : "#FFFFFF",
                borderColor: tokens.glassCardBorder,
              },
            ]}
          >
            <View style={styles.modalHeaderRow}>
              <Text
                style={[
                  styles.modalTitle,
                  { color: mode === "dark" ? "#F8FAFC" : "#1B1E66", textAlign: "left", flex: 1 },
                ]}
              >
                {t("auth.termsModalTitle")}
              </Text>
              <Pressable
                onPress={() => setTermsModalOpen(false)}
                hitSlop={8}
                style={webNoOutline}
              >
                <X size={20} color={mode === "dark" ? "#F8FAFC" : "#1B1E66"} />
              </Pressable>
            </View>
            <Text
              style={[
                styles.modalSub,
                {
                  color: mode === "dark" ? "#29D8F5" : "#6815F5",
                  fontWeight: "700",
                  textAlign: "left",
                },
              ]}
            >
              {t("auth.termsModalSubtitle")}
            </Text>
            <Text
              style={[
                styles.termsBodyText,
                { color: mode === "dark" ? "#CBD5E1" : "#475569" },
              ]}
            >
              {t("auth.termsModalBody")}
            </Text>
            <Pressable
              onPress={() => {
                setAcceptedTerms(true);
                setTermsModalOpen(false);
                clearStatus();
              }}
              style={webNoOutline}
            >
              <LinearGradient
                colors={tokens.loginCtaGradient}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={styles.loginCtaBtn}
              >
                <Text style={styles.loginCtaText}>{t("auth.termsAcceptClose")}</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Country Code Picker Modal */}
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

      {/* Mandatory Temporary Password Update Modal */}
      <Modal
        visible={Boolean(mustChangePasswordUser && onChangePassword)}
        transparent
        animationType="fade"
      >
        <View style={styles.modalBackdrop}>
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
              {t("auth.mustChangeTitle")}
            </Text>
            <Text style={[styles.modalSub, { color: tokens.subtitleText }]}>
              {t("auth.mustChangeSubtitle")}
            </Text>

            <View
              style={[
                styles.inputWrap,
                { backgroundColor: tokens.inputBg, borderColor: tokens.inputBorder },
              ]}
            >
              <Lock size={17} color={tokens.inputIcon} />
              <TextInput
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry
                autoCapitalize="none"
                placeholder={t("auth.newPasswordLabel")}
                placeholderTextColor={tokens.inputPlaceholder}
                style={[styles.inputField, { color: tokens.inputText }, webNoOutline]}
              />
            </View>

            <View
              style={[
                styles.inputWrap,
                { backgroundColor: tokens.inputBg, borderColor: tokens.inputBorder },
              ]}
            >
              <Lock size={17} color={tokens.inputIcon} />
              <TextInput
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry
                autoCapitalize="none"
                placeholder={t("auth.confirmPasswordLabel")}
                placeholderTextColor={tokens.inputPlaceholder}
                style={[styles.inputField, { color: tokens.inputText }, webNoOutline]}
              />
            </View>

            {pwdChangeError ? (
              <Text style={[styles.feedbackText, { color: tokens.feedbackErrorText }]}>
                {pwdChangeError}
              </Text>
            ) : null}

            <Pressable
              onPress={() => void handleTempPasswordUpdate()}
              disabled={pwdChangeBusy}
              style={webNoOutline}
            >
              <LinearGradient
                colors={tokens.loginCtaGradient}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={styles.loginCtaBtn}
              >
                <Text style={styles.loginCtaText}>
                  {pwdChangeBusy ? t("recovery.updatingPassword") : t("auth.updatePasswordCta")}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Forgot Password / SaaS OTP Reset Modal */}
      <Modal
        visible={forgotOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setForgotOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: mode === "dark" ? "#141731" : "#FFFFFF",
                borderColor: tokens.glassCardBorder,
              },
            ]}
          >
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { color: tokens.headlineText }]}>
                {t("auth.forgotPasswordTitle")}
              </Text>
              <Pressable
                onPress={() => setForgotOpen(false)}
                hitSlop={8}
                style={webNoOutline}
              >
                <X size={20} color={tokens.headlineText} />
              </Pressable>
            </View>

            <Text style={[styles.modalSub, { color: tokens.subtitleText }]}>
              {t("auth.forgotPasswordSubtitle")}
            </Text>

            <View
              style={[
                styles.inputWrap,
                { backgroundColor: tokens.inputBg, borderColor: tokens.inputBorder },
              ]}
            >
              <Mail size={17} color={tokens.inputIcon} />
              <TextInput
                value={resetRecipient}
                onChangeText={setResetRecipient}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder={t("auth.forgotPasswordRecipientPlaceholder")}
                placeholderTextColor={tokens.inputPlaceholder}
                style={[styles.inputField, { color: tokens.inputText }, webNoOutline]}
              />
            </View>

            <Pressable
              onPress={() => void handleSendResetOtp()}
              disabled={resetBusy}
              style={[
                styles.secondaryGlassBtn,
                {
                  backgroundColor: tokens.inputBg,
                  borderColor: tokens.inputBorder,
                  opacity: resetBusy ? 0.65 : 1,
                },
                webNoOutline,
              ]}
            >
              <Text style={[styles.secondaryGlassText, { color: tokens.inputText }]}>
                {resetBusy ? t("recovery.sendingOtp") : t("auth.sendOtp")}
              </Text>
            </Pressable>

            {resetOtpSentTo ? (
              <>
                <Text style={[styles.otpHint, { color: tokens.subtitleText }]}>
                  {t("auth.otpSent", { destination: resetOtpSentTo })}
                </Text>

                <View
                  style={[
                    styles.inputWrap,
                    { backgroundColor: tokens.inputBg, borderColor: tokens.inputBorder },
                  ]}
                >
                  <Lock size={17} color={tokens.inputIcon} />
                  <TextInput
                    value={resetOtp}
                    onChangeText={setResetOtp}
                    keyboardType="number-pad"
                    maxLength={6}
                    placeholder={t("auth.otpLabel")}
                    placeholderTextColor={tokens.inputPlaceholder}
                    style={[styles.inputField, { color: tokens.inputText }, webNoOutline]}
                  />
                </View>

                <View
                  style={[
                    styles.inputWrap,
                    { backgroundColor: tokens.inputBg, borderColor: tokens.inputBorder },
                  ]}
                >
                  <Lock size={17} color={tokens.inputIcon} />
                  <TextInput
                    value={resetNewPwd}
                    onChangeText={setResetNewPwd}
                    secureTextEntry
                    autoCapitalize="none"
                    placeholder={t("auth.newPasswordLabel")}
                    placeholderTextColor={tokens.inputPlaceholder}
                    style={[styles.inputField, { color: tokens.inputText }, webNoOutline]}
                  />
                </View>

                <View
                  style={[
                    styles.inputWrap,
                    { backgroundColor: tokens.inputBg, borderColor: tokens.inputBorder },
                  ]}
                >
                  <Lock size={17} color={tokens.inputIcon} />
                  <TextInput
                    value={resetConfirmPwd}
                    onChangeText={setResetConfirmPwd}
                    secureTextEntry
                    autoCapitalize="none"
                    placeholder={t("auth.confirmPasswordLabel")}
                    placeholderTextColor={tokens.inputPlaceholder}
                    style={[styles.inputField, { color: tokens.inputText }, webNoOutline]}
                  />
                </View>
              </>
            ) : null}

            {resetError ? (
              <Text style={[styles.feedbackText, { color: tokens.feedbackErrorText }]}>
                {resetError}
              </Text>
            ) : null}

            {resetOtpSentTo ? (
              <Pressable
                onPress={() => void handleResetPasswordSubmit()}
                disabled={resetBusy}
                style={webNoOutline}
              >
                <LinearGradient
                  colors={tokens.loginCtaGradient}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={styles.loginCtaBtn}
                >
                  <Text style={styles.loginCtaText}>
                    {resetBusy ? t("recovery.updatingPassword") : t("auth.resetPasswordCta")}
                  </Text>
                </LinearGradient>
              </Pressable>
            ) : null}
          </View>
        </View>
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
  },
  brandHeader: {
    alignItems: "center",
    marginTop: SPACING.xl,
    marginBottom: SPACING.md,
    paddingHorizontal: SPACING.lg,
  },
  brandDisplay: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: "800",
    letterSpacing: -0.4,
    marginTop: 4,
  },
  brandSub: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 14,
    lineHeight: 20,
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
  cardHeader: {
    alignItems: "center",
    marginBottom: SPACING.lg,
  },
  cardSubtitle: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "600",
  },
  segmentedWrap: {
    flexDirection: "row",
    borderRadius: RADII.pill,
    borderWidth: 1,
    padding: 5,
    gap: 5,
    marginBottom: SPACING.lg,
  },
  segTabTouchable: {
    flex: 1,
  },
  segTabInner: {
    height: 38,
    borderRadius: RADII.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 6,
  },
  segTabText: {
    fontSize: 12,
    fontWeight: "700",
  },
  formStack: {
    gap: 14,
  },
  inputWrap: {
    height: 54,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  inputField: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 4,
  },
  phoneRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  countryBtn: {
    height: 54,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  countryText: {
    fontSize: 14,
    fontWeight: "700",
  },
  eyeBtn: {
    padding: 6,
  },
  otpGroup: {
    gap: SPACING.sm,
  },
  secondaryGlassBtn: {
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.md,
  },
  secondaryGlassText: {
    fontSize: 13,
    fontWeight: "700",
  },
  otpHint: {
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
  },
  termsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 4,
    paddingTop: 2,
  },
  termsCheckbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  termsTextWrap: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
  },
  termsLabel: {
    fontSize: 12.5,
    fontWeight: "500",
    lineHeight: 18,
  },
  termsLinkText: {
    fontSize: 12.5,
    fontWeight: "700",
    lineHeight: 18,
    textDecorationLine: "underline",
  },
  termsBodyText: {
    fontSize: 13,
    lineHeight: 20,
  },
  feedbackBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 8,
  },
  feedbackText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
  },
  loginCtaBtn: {
    height: 52,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.35)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
  },
  loginCtaText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  cardFooterLinks: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
    paddingHorizontal: 4,
    gap: SPACING.sm,
  },
  linkText: {
    fontSize: 12,
    fontWeight: "600",
    textDecorationLine: "none",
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
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center",
  },
  modalHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  modalSub: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
  countryOption: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: SPACING.md,
  },
  countryOptionText: {
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
  },
});
