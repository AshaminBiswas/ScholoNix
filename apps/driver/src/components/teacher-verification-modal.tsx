import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { CheckCircle2, Mail, Phone, ShieldCheck, X } from "lucide-react-native";
import { RADII, SPACING, TYPOGRAPHY } from "@scholonix/mobile-shared";
import { PrimaryButton, StatusBadge } from "./ui";
import { useAppTheme } from "../providers/app-providers";
import { useDriverStore } from "../stores/driver-store";

interface TeacherVerificationModalProps {
  visible: boolean;
  initialEmail?: string | null;
  initialPhone?: string | null;
  initialEmailVerified?: boolean;
  initialPhoneVerified?: boolean;
  onDismiss: () => void;
}

export function TeacherVerificationModal({
  visible,
  initialEmail,
  initialPhone,
  initialEmailVerified = false,
  initialPhoneVerified = false,
  onDismiss,
}: TeacherVerificationModalProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const queryClient = useQueryClient();

  const user = useDriverStore((s) => s.user);
  const getClient = useDriverStore((s) => s.getClient);
  const updateVerifiedContacts = useDriverStore((s) => s.updateVerifiedContacts);

  const [loadingState, setLoadingState] = useState(false);
  const [emailInput, setEmailInput] = useState(initialEmail ?? user?.email ?? "");
  const [phoneInput, setPhoneInput] = useState(initialPhone ?? user?.phone ?? "");
  const [emailVerified, setEmailVerified] = useState(
    Boolean(initialEmailVerified || user?.emailVerified),
  );
  const [phoneVerified, setPhoneVerified] = useState(
    Boolean(initialPhoneVerified || user?.phoneVerified),
  );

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
    if (!visible) return;
    let mounted = true;
    setFeedback(null);
    setLoadingState(true);

    getClient()
      .getContactVerification()
      .then((res) => {
        if (!mounted) return;
        const d = res.data;
        if (d.email) setEmailInput(d.email);
        if (d.phone) setPhoneInput(d.phone);
        setEmailVerified(Boolean(d.emailVerified));
        setPhoneVerified(Boolean(d.phoneVerified));
        void updateVerifiedContacts({
          email: d.email,
          phone: d.phone,
          emailVerified: d.emailVerified,
          phoneVerified: d.phoneVerified,
        });
      })
      .catch(() => {
        if (!mounted) return;
        if (initialEmail ?? user?.email) setEmailInput(initialEmail ?? user?.email ?? "");
        if (initialPhone ?? user?.phone) setPhoneInput(initialPhone ?? user?.phone ?? "");
      })
      .finally(() => {
        if (mounted) setLoadingState(false);
      });

    return () => {
      mounted = false;
    };
  }, [
    getClient,
    initialEmail,
    initialPhone,
    updateVerifiedContacts,
    user?.email,
    user?.phone,
    visible,
  ]);

  useEffect(() => {
    if (emailCooldown <= 0) return;
    const timer = setTimeout(() => setEmailCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [emailCooldown]);

  useEffect(() => {
    if (phoneCooldown <= 0) return;
    const timer = setTimeout(() => setPhoneCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [phoneCooldown]);

  const handleSendOtp = async (channel: "EMAIL" | "SMS") => {
    const targetValue = (channel === "EMAIL" ? emailInput : phoneInput).trim();
    if (!targetValue) {
      setFeedback({
        ok: false,
        text:
          channel === "EMAIL"
            ? t("teacher.emailPlaceholder")
            : t("teacher.phonePlaceholder"),
      });
      return;
    }

    setFeedback(null);
    if (channel === "EMAIL") setSendingEmail(true);
    else setSendingPhone(true);

    try {
      const res = await getClient().sendContactVerificationOtp({
        channel,
        targetValue,
      });
      if (channel === "EMAIL") {
        setEmailOtpSent(true);
        setEmailCooldown(res.data.cooldownSeconds || 60);
      } else {
        setPhoneOtpSent(true);
        setPhoneCooldown(res.data.cooldownSeconds || 60);
      }
      setFeedback({
        ok: true,
        text: t("teacher.otpSentMsg", { dest: res.data.destinationMasked }),
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      if (channel === "EMAIL") setSendingEmail(false);
      else setSendingPhone(false);
    }
  };

  const handleVerifyOtp = async (channel: "EMAIL" | "SMS") => {
    const code = (channel === "EMAIL" ? emailOtp : phoneOtp).trim();
    const targetValue = (channel === "EMAIL" ? emailInput : phoneInput).trim();
    if (!/^\d{6}$/.test(code)) {
      setFeedback({ ok: false, text: t("teacher.otpPlaceholder") });
      return;
    }

    setFeedback(null);
    if (channel === "EMAIL") setVerifyingEmail(true);
    else setVerifyingPhone(true);

    try {
      const res = await getClient().verifyContactOtp({
        channel,
        code,
        targetValue,
      });
      const d = res.data;
      setEmailVerified(Boolean(d.emailVerified));
      setPhoneVerified(Boolean(d.phoneVerified));
      if (d.email) setEmailInput(d.email);
      if (d.phone) setPhoneInput(d.phone);
      if (channel === "EMAIL") {
        setEmailOtp("");
        setEmailOtpSent(false);
      } else {
        setPhoneOtp("");
        setPhoneOtpSent(false);
      }

      await updateVerifiedContacts({
        email: d.email,
        phone: d.phone,
        emailVerified: d.emailVerified,
        phoneVerified: d.phoneVerified,
      });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });

      if (d.emailVerified && d.phoneVerified) {
        setFeedback({ ok: true, text: t("teacher.allVerifiedMsg") });
        setTimeout(() => onDismiss(), 900);
      } else {
        setFeedback({
          ok: true,
          text:
            channel === "EMAIL"
              ? t("teacher.emailVerifiedMsg")
              : t("teacher.phoneVerifiedMsg"),
        });
      }
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      if (channel === "EMAIL") setVerifyingEmail(false);
      else setVerifyingPhone(false);
    }
  };

  const verifiedCount = (emailVerified ? 1 : 0) + (phoneVerified ? 1 : 0);
  const webNoOutline =
    Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onDismiss}>
      <View style={styles.overlay}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={[styles.iconCircle, { backgroundColor: colors.brandSoftBg }]}>
              <ShieldCheck size={20} color={colors.brandAccent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                {t("teacher.verifyTitle")}
              </Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                {verifiedCount}/2 {t("teacher.verifiedBadge")}
              </Text>
            </View>
            <Pressable
              onPress={onDismiss}
              accessibilityLabel={t("teacher.verifyLaterBtn")}
              style={styles.closeBtn}
            >
              <X size={20} color={colors.textMuted} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={[styles.desc, { color: colors.textSecondary }]}>
              {t("teacher.verifySubtitle")}
            </Text>

            {loadingState ? (
              <View style={styles.loaderRow}>
                <ActivityIndicator color={colors.brandAccent} size="small" />
              </View>
            ) : null}

            {feedback ? (
              <View
                style={[
                  styles.feedbackBox,
                  {
                    backgroundColor: feedback.ok ? colors.successBg : colors.dangerBg,
                    borderColor: feedback.ok ? colors.successText : colors.dangerText,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: TYPOGRAPHY.captionSize,
                    fontWeight: "700",
                    color: feedback.ok ? colors.successText : colors.dangerText,
                  }}
                >
                  {feedback.text}
                </Text>
              </View>
            ) : null}

            {/* EMAIL CARD */}
            <View
              style={[
                styles.channelCard,
                { backgroundColor: colors.backgroundSecondary, borderColor: colors.border },
              ]}
            >
              <View style={styles.channelHeader}>
                <View style={styles.iconRow}>
                  <Mail size={16} color={colors.brandAccent} />
                  <Text style={[styles.channelLabel, { color: colors.textPrimary }]}>
                    {t("teacher.verifyEmailLabel")}
                  </Text>
                </View>
                <StatusBadge
                  label={emailVerified ? t("teacher.verifiedBadge") : t("teacher.pendingBadge")}
                  tone={emailVerified ? "success" : "warning"}
                />
              </View>

              <TextInput
                value={emailInput}
                onChangeText={setEmailInput}
                editable={!emailVerified}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder={t("teacher.emailPlaceholder")}
                placeholderTextColor={colors.textMuted}
                selectionColor={colors.brandAccent}
                style={[
                  styles.input,
                  webNoOutline,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                    color: emailVerified ? colors.textSecondary : colors.textPrimary,
                  },
                ]}
              />

              {emailVerified ? (
                <View style={styles.verifiedRow}>
                  <CheckCircle2 size={15} color={colors.successText} />
                  <Text style={{ fontSize: 12, fontWeight: "700", color: colors.successText }}>
                    {t("teacher.emailVerifiedMsg")}
                  </Text>
                </View>
              ) : (
                <>
                  <View style={styles.actionRow}>
                    <Pressable
                      disabled={sendingEmail || emailCooldown > 0}
                      onPress={() => void handleSendOtp("EMAIL")}
                      style={[
                        styles.sendBtn,
                        {
                          backgroundColor: colors.brandSoftBg,
                          borderColor: colors.brandAccent,
                          opacity: sendingEmail || emailCooldown > 0 ? 0.6 : 1,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: "800", color: colors.brandAccent }}>
                        {emailCooldown > 0
                          ? t("teacher.resendIn", { sec: emailCooldown })
                          : t("teacher.sendOtpBtn")}
                      </Text>
                    </Pressable>
                  </View>

                  {emailOtpSent ? (
                    <View style={styles.otpRow}>
                      <TextInput
                        value={emailOtp}
                        onChangeText={(txt) => setEmailOtp(txt.replace(/\D/g, "").slice(0, 6))}
                        keyboardType="number-pad"
                        maxLength={6}
                        placeholder={t("teacher.otpPlaceholder")}
                        placeholderTextColor={colors.textMuted}
                        selectionColor={colors.brandAccent}
                        style={[
                          styles.otpInput,
                          webNoOutline,
                          {
                            borderColor: colors.border,
                            backgroundColor: colors.surface,
                            color: colors.textPrimary,
                          },
                        ]}
                      />
                      <View style={{ flex: 1 }}>
                        <PrimaryButton
                          label={t("teacher.verifyCodeBtn")}
                          onPress={() => void handleVerifyOtp("EMAIL")}
                          loading={verifyingEmail}
                          disabled={emailOtp.trim().length !== 6}
                        />
                      </View>
                    </View>
                  ) : null}
                </>
              )}
            </View>

            {/* PHONE CARD */}
            <View
              style={[
                styles.channelCard,
                { backgroundColor: colors.backgroundSecondary, borderColor: colors.border },
              ]}
            >
              <View style={styles.channelHeader}>
                <View style={styles.iconRow}>
                  <Phone size={16} color={colors.brandAccent} />
                  <Text style={[styles.channelLabel, { color: colors.textPrimary }]}>
                    {t("teacher.verifyPhoneLabel")}
                  </Text>
                </View>
                <StatusBadge
                  label={phoneVerified ? t("teacher.verifiedBadge") : t("teacher.pendingBadge")}
                  tone={phoneVerified ? "success" : "warning"}
                />
              </View>

              <TextInput
                value={phoneInput}
                onChangeText={setPhoneInput}
                editable={!phoneVerified}
                keyboardType="phone-pad"
                placeholder={t("teacher.phonePlaceholder")}
                placeholderTextColor={colors.textMuted}
                selectionColor={colors.brandAccent}
                style={[
                  styles.input,
                  webNoOutline,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                    color: phoneVerified ? colors.textSecondary : colors.textPrimary,
                  },
                ]}
              />

              {phoneVerified ? (
                <View style={styles.verifiedRow}>
                  <CheckCircle2 size={15} color={colors.successText} />
                  <Text style={{ fontSize: 12, fontWeight: "700", color: colors.successText }}>
                    {t("teacher.phoneVerifiedMsg")}
                  </Text>
                </View>
              ) : (
                <>
                  <View style={styles.actionRow}>
                    <Pressable
                      disabled={sendingPhone || phoneCooldown > 0}
                      onPress={() => void handleSendOtp("SMS")}
                      style={[
                        styles.sendBtn,
                        {
                          backgroundColor: colors.brandSoftBg,
                          borderColor: colors.brandAccent,
                          opacity: sendingPhone || phoneCooldown > 0 ? 0.6 : 1,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: "800", color: colors.brandAccent }}>
                        {phoneCooldown > 0
                          ? t("teacher.resendIn", { sec: phoneCooldown })
                          : t("teacher.sendOtpBtn")}
                      </Text>
                    </Pressable>
                  </View>

                  {phoneOtpSent ? (
                    <View style={styles.otpRow}>
                      <TextInput
                        value={phoneOtp}
                        onChangeText={(txt) => setPhoneOtp(txt.replace(/\D/g, "").slice(0, 6))}
                        keyboardType="number-pad"
                        maxLength={6}
                        placeholder={t("teacher.otpPlaceholder")}
                        placeholderTextColor={colors.textMuted}
                        selectionColor={colors.brandAccent}
                        style={[
                          styles.otpInput,
                          webNoOutline,
                          {
                            borderColor: colors.border,
                            backgroundColor: colors.surface,
                            color: colors.textPrimary,
                          },
                        ]}
                      />
                      <View style={{ flex: 1 }}>
                        <PrimaryButton
                          label={t("teacher.verifyCodeBtn")}
                          onPress={() => void handleVerifyOtp("SMS")}
                          loading={verifyingPhone}
                          disabled={phoneOtp.trim().length !== 6}
                        />
                      </View>
                    </View>
                  ) : null}
                </>
              )}
            </View>

            <PrimaryButton
              label={
                emailVerified && phoneVerified
                  ? t("notifications.done")
                  : t("teacher.verifyLaterBtn")
              }
              variant={emailVerified && phoneVerified ? "primary" : "secondary"}
              onPress={onDismiss}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.6)",
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    padding: SPACING.lg,
    maxHeight: "90%",
    gap: SPACING.sm,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    marginBottom: 4,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: TYPOGRAPHY.headingSize, fontWeight: "800" },
  subtitle: { fontSize: TYPOGRAPHY.captionSize, fontWeight: "700" },
  closeBtn: { padding: 4 },
  scrollBody: { gap: SPACING.md, paddingBottom: 16 },
  desc: { fontSize: TYPOGRAPHY.captionSize, lineHeight: 19 },
  loaderRow: { alignItems: "center", paddingVertical: 4 },
  feedbackBox: {
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  channelCard: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  channelHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  iconRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  channelLabel: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "700" },
  input: {
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: TYPOGRAPHY.bodySize,
    fontWeight: "600",
  },
  verifiedRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  actionRow: { flexDirection: "row", justifyContent: "flex-start" },
  sendBtn: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  otpRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  otpInput: {
    width: 118,
    textAlign: "center",
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    fontSize: TYPOGRAPHY.bodySize,
    fontWeight: "800",
    letterSpacing: 3,
  },
});
