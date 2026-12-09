import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { isMobileRtl, tMobile, type MobileLocale } from "@scholonix/mobile-shared";

interface LoginScreenProps {
  locale: MobileLocale;
  isDark: boolean;
  schoolSlug: string;
  onChangeSchoolSlug: (val: string) => void;
  identifier: string;
  onChangeIdentifier: (val: string) => void;
  password: string;
  onChangePassword: (val: string) => void;
  loading: boolean;
  errorMsg: string | null;
  onSignIn: () => void;
  onBackToOnboarding: () => void;
}

export function LoginScreen({
  locale,
  isDark,
  schoolSlug,
  onChangeSchoolSlug,
  identifier,
  onChangeIdentifier,
  password,
  onChangePassword,
  loading,
  errorMsg,
  onSignIn,
  onBackToOnboarding,
}: LoginScreenProps) {
  const [selectedRole, setSelectedRole] = useState<"STUDENT" | "PARENT" | "TEACHER">("PARENT");
  const [showPassword, setShowPassword] = useState(false);
  const [otpModeNotice, setOtpModeNotice] = useState(false);

  const rtl = isMobileRtl(locale);
  const bg = isDark ? "#0A0F1F" : "#F3F0FF";
  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  return (
    <ScrollView
      contentContainerStyle={[
        styles.root,
        { backgroundColor: bg, direction: rtl ? "rtl" : "ltr" },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
        <Pressable onPress={onBackToOnboarding} style={styles.backBtn}>
          <Text style={[styles.backText, { color: textMuted }]}>← Back</Text>
        </Pressable>

        <Text style={[styles.title, { color: textPrimary }]}>Welcome to</Text>
        <Text style={styles.brandTitle}>ScholoNix</Text>
        <Text style={[styles.subtitle, { color: textMuted }]}>
          Continue to your school portal
        </Text>

        {/* Role Selector */}
        <View style={styles.roleRow}>
          {(
            [
              { id: "STUDENT" as const, icon: "🎓", label: "Student" },
              { id: "PARENT" as const, icon: "👨‍👩‍👧", label: "Parent" },
              { id: "TEACHER" as const, icon: "👩‍🏫", label: "Teacher" },
            ] as const
          ).map((item) => {
            const active = selectedRole === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setSelectedRole(item.id)}
                style={[
                  styles.roleCard,
                  {
                    backgroundColor: active ? "#6366F1" : subCard,
                    borderColor: active ? "#6366F1" : border,
                  },
                ]}
              >
                <Text style={styles.roleIcon}>{item.icon}</Text>
                <Text
                  style={[
                    styles.roleLabel,
                    { color: active ? "#FFFFFF" : textPrimary },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {selectedRole === "STUDENT" ? (
          <View
            style={[
              styles.noticeBox,
              {
                backgroundColor: isDark ? "#1E1B4B" : "#FEF3C7",
                borderColor: isDark ? "#4338CA" : "#F59E0B",
              },
            ]}
          >
            <Text style={[styles.noticeText, { color: isDark ? "#E0E7FF" : "#92400E" }]}>
              Students in Nursery–Class 8 (or aged 5–16) must sign in via the Parent account.
            </Text>
          </View>
        ) : null}

        <TextInput
          value={schoolSlug}
          onChangeText={onChangeSchoolSlug}
          placeholder={tMobile(locale, "auth.schoolSlug")}
          placeholderTextColor={textMuted}
          autoCapitalize="none"
          style={[
            styles.input,
            { color: textPrimary, borderColor: border, backgroundColor: subCard },
          ]}
        />

        <TextInput
          value={identifier}
          onChangeText={onChangeIdentifier}
          placeholder="Email or Mobile Number"
          placeholderTextColor={textMuted}
          autoCapitalize="none"
          style={[
            styles.input,
            { color: textPrimary, borderColor: border, backgroundColor: subCard },
          ]}
        />

        <View
          style={[
            styles.passwordWrap,
            { borderColor: border, backgroundColor: subCard },
          ]}
        >
          <TextInput
            value={password}
            onChangeText={onChangePassword}
            placeholder="Password"
            placeholderTextColor={textMuted}
            secureTextEntry={!showPassword}
            style={[styles.passwordInput, { color: textPrimary }]}
          />
          <Pressable onPress={() => setShowPassword((prev) => !prev)}>
            <Text style={[styles.eyeText, { color: textMuted }]}>
              {showPassword ? "Hide" : "Show"}
            </Text>
          </Pressable>
        </View>

        <View style={styles.forgotRow}>
          <Text style={styles.forgotText}>Forgot Password?</Text>
        </View>

        {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

        <Pressable onPress={onSignIn} disabled={loading} style={styles.primaryBtn}>
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>Login</Text>
          )}
        </Pressable>

        <View style={styles.dividerRow}>
          <View style={[styles.dividerLine, { backgroundColor: border }]} />
          <Text style={[styles.dividerText, { color: textMuted }]}>or</Text>
          <View style={[styles.dividerLine, { backgroundColor: border }]} />
        </View>

        <Pressable
          onPress={() => setOtpModeNotice((prev) => !prev)}
          style={[
            styles.secondaryBtn,
            { borderColor: border, backgroundColor: subCard },
          ]}
        >
          <Text style={[styles.secondaryBtnText, { color: textPrimary }]}>
            📱  Login with OTP
          </Text>
        </Pressable>

        {otpModeNotice ? (
          <Text style={[styles.otpHelp, { color: textMuted }]}>
            Enter your registered mobile number above and use your school-issued password or OTP.
          </Text>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, justifyContent: "center", padding: 18 },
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
  backBtn: { alignSelf: "flex-start" },
  backText: { fontSize: 12, fontWeight: "700" },
  title: { fontSize: 22, fontWeight: "800", textAlign: "center" },
  brandTitle: { fontSize: 28, fontWeight: "900", textAlign: "center", color: "#7A38E5", marginTop: -8 },
  subtitle: { fontSize: 12.5, textAlign: "center", marginBottom: 4 },
  roleRow: { flexDirection: "row", gap: 8 },
  roleCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1.5,
    paddingVertical: 12,
    alignItems: "center",
    gap: 4,
  },
  roleIcon: { fontSize: 20 },
  roleLabel: { fontSize: 12.5, fontWeight: "800" },
  noticeBox: { borderRadius: 12, borderWidth: 1, padding: 10 },
  noticeText: { fontSize: 11.5, fontWeight: "600", lineHeight: 16 },
  input: { borderWidth: 1, borderRadius: 14, padding: 12, fontSize: 14 },
  passwordWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  passwordInput: { flex: 1, paddingVertical: 12, fontSize: 14 },
  eyeText: { fontSize: 12, fontWeight: "700" },
  forgotRow: { alignItems: "flex-end" },
  forgotText: { fontSize: 12, fontWeight: "700", color: "#6366F1" },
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
  dividerText: { fontSize: 12, fontWeight: "600" },
  secondaryBtn: {
    borderWidth: 1,
    borderRadius: 24,
    paddingVertical: 13,
    alignItems: "center",
  },
  secondaryBtnText: { fontSize: 13.5, fontWeight: "800" },
  otpHelp: { fontSize: 11.5, textAlign: "center", lineHeight: 16 },
});
