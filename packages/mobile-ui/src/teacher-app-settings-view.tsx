import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Svg, {
  Defs,
  LinearGradient as SvgLinearGradient,
  Path,
  Stop,
} from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  Bell,
  ChevronRight,
  Database,
  Download,
  Globe,
  Info,
  Key,
  LogOut,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  Settings,
  ShieldCheck,
  Smartphone,
  Star,
  Sun,
  Trash2,
  Type,
  User,
  X,
} from "lucide-react-native";
import {
  MOBILE_LANGUAGE_OPTIONS,
  getTeacherAppThemeTokens,
  type AppSettingsLocaleCode,
  type AppSettingsNotificationsDTO,
  type AppSettingsTextSize,
  type AppSettingsThemeMode,
  type AppSettingsTwoFactorMethod,
  type AppSettingsWorkspaceDTO,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";

export interface TeacherAppSettingsViewProps {
  mode: ResolvedThemeMode;
  workspace: AppSettingsWorkspaceDTO | null;
  activeThemePreference: AppSettingsThemeMode;
  activeLocale: AppSettingsLocaleCode;
  loading: boolean;
  refreshing: boolean;
  busy: boolean;
  banner: { ok: boolean; text: string } | null;
  onRefresh: () => void;
  onUpdatePreferences: (patch: {
    theme?: AppSettingsThemeMode;
    language?: AppSettingsLocaleCode;
    textSize?: AppSettingsTextSize;
    autoDownload?: boolean;
  }) => void;
  onUpdateNotification: (patch: Partial<AppSettingsNotificationsDTO>) => void;
  onUpdate2FA: (enabled: boolean, method: AppSettingsTwoFactorMethod) => Promise<boolean>;
  onRevokeDevice: (deviceId: string) => void;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<boolean>;
  onClearCache: () => Promise<boolean>;
  onSubmitRating: (rating: number, feedback: string) => Promise<boolean>;
  onSignOut: () => Promise<void>;
}

const ACTIVE_GRADIENT: readonly [string, string, string] = ["#A52BFF", "#6815F5", "#1535D9"];

const NOTIFICATION_ITEMS: Array<{ key: keyof AppSettingsNotificationsDTO; label: string }> = [
  { key: "push", label: "Push Notifications" },
  { key: "attendance", label: "Attendance Reminders" },
  { key: "schedule", label: "Class Schedule Reminders" },
  { key: "assignments", label: "Assignment Notifications" },
  { key: "exams", label: "Examination Notifications" },
  { key: "students", label: "Student-Related Notifications" },
  { key: "announcements", label: "School Announcements" },
  { key: "messages", label: "Messages & Communication" },
  { key: "leave", label: "Leave Application Updates" },
];

const TWO_FA_METHODS: readonly AppSettingsTwoFactorMethod[] = [
  "SMS OTP",
  "Email OTP",
  "Authenticator App",
];

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

export function TeacherAppSettingsView({
  mode,
  workspace,
  activeThemePreference,
  activeLocale,
  loading,
  refreshing,
  busy,
  banner,
  onRefresh,
  onUpdatePreferences,
  onUpdateNotification,
  onUpdate2FA,
  onRevokeDevice,
  onChangePassword,
  onClearCache,
  onSubmitRating,
  onSignOut,
}: TeacherAppSettingsViewProps) {
  const { t } = useTranslation();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const isDark = mode === "dark";

  const cardSurface = isDark ? "#181C42" : "#FFFFFF";
  const subSurface = isDark ? "#121636" : "#F8FAFC";

  // Modals
  const [pwdOpen, setPwdOpen] = useState(false);
  const [tfaOpen, setTfaOpen] = useState(false);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [cacheOpen, setCacheOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [rateOpen, setRateOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);

  // Forms
  const [currPwd, setCurrPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [pwdErr, setPwdErr] = useState<string | null>(null);
  const [tfaMethod, setTfaMethod] = useState<AppSettingsTwoFactorMethod>(
    workspace?.security.twoFactorMethod ?? "SMS OTP",
  );
  const [rating, setRating] = useState(5);
  const [feedback, setFeedback] = useState("");

  const prefs = workspace?.preferences ?? {
    theme: activeThemePreference,
    language: activeLocale,
    textSize: "medium" as AppSettingsTextSize,
    autoDownload: true,
    cacheSizeMb: 24.8,
  };
  const notifs = workspace?.notifications ?? {
    push: true,
    attendance: true,
    schedule: true,
    assignments: true,
    exams: true,
    students: true,
    announcements: true,
    messages: true,
    leave: true,
  };
  const security = workspace?.security ?? {
    twoFactorEnabled: false,
    twoFactorMethod: "SMS OTP" as AppSettingsTwoFactorMethod,
    emailVerified: true,
    phoneVerified: true,
    devices: [],
  };
  const about = workspace?.about ?? {
    appVersion: "v2.4.0",
    buildNumber: "2026.12.23.420",
    lastRating: null,
  };

  const pwdScore = useMemo(() => {
    let score = 0;
    if (newPwd.length >= 8) score += 1;
    if (/[A-Z]/.test(newPwd) && /[0-9]/.test(newPwd)) score += 1;
    if (/[^A-Za-z0-9]/.test(newPwd)) score += 1;
    return score;
  }, [newPwd]);

  const submitPwd = async () => {
    if (!currPwd || newPwd.length < 8) {
      setPwdErr("Enter current password and a new password (min 8 chars).");
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdErr("New passwords do not match.");
      return;
    }
    setPwdErr(null);
    const ok = await onChangePassword(currPwd, newPwd);
    if (ok) {
      setCurrPwd("");
      setNewPwd("");
      setConfirmPwd("");
      setPwdOpen(false);
    }
  };

  return (
    <LinearGradient colors={tokens.canvasGradient} style={styles.root}>
      {/* Cosmic Header — Parent App Exact, NO back button, NO standalone theme toggle */}
      <LinearGradient
        colors={tokens.headerGradient}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.hero}
      >
        <Svg
          viewBox="0 0 390 120"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <Defs>
            <SvgLinearGradient id="appSetWave" x1="0%" y1="100%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#00D9FF" stopOpacity={0.65} />
              <Stop offset="50%" stopColor="#E83CFF" stopOpacity={0.8} />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0.8} />
            </SvgLinearGradient>
          </Defs>
          <Path
            d="M0 102 C 110 96, 195 62, 265 44 C 315 32, 355 34, 390 48 L 390 120 L 0 120 Z"
            fill="#6815F5"
            fillOpacity={0.22}
          />
          <Path
            d="M0 102 C 110 96, 195 62, 265 44 C 315 32, 355 34, 390 48"
            fill="none"
            stroke="url(#appSetWave)"
            strokeWidth={1.6}
          />
        </Svg>

        <SafeAreaView edges={["top"]}>
          <View style={styles.heroRow}>
            <View style={styles.heroIconBox}>
              <Settings size={22} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={styles.heroTitle}>
                {t("appSettings.title", "App Settings")}
              </Text>
              <Text numberOfLines={1} style={styles.heroSub}>
                {t("appSettings.subtitle", "Manage your app preferences and account")}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh Settings"
              onPress={onRefresh}
              style={({ pressed }) => [
                styles.heroBtn,
                webNoOutline,
                { opacity: pressed ? 0.78 : 1 },
              ]}
            >
              <RefreshCw size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </SafeAreaView>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={tokens.primary}
            colors={[tokens.primary]}
          />
        }
      >
        {banner ? (
          <View
            style={[
              styles.banner,
              {
                backgroundColor: banner.ok ? tokens.successTintBg : tokens.pinkTintBg,
                borderColor: banner.ok ? tokens.successTintText : tokens.pinkTintText,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: banner.ok ? tokens.successTintText : tokens.pinkTintText,
              }}
            >
              {banner.text}
            </Text>
          </View>
        ) : null}

        {loading && !workspace ? (
          <View style={{ alignItems: "center", paddingVertical: 18 }}>
            <ActivityIndicator size="small" color={tokens.primary} />
          </View>
        ) : null}

        {/* ACCOUNT SECTION */}
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.leftRow}>
            <User size={17} color={tokens.primary} />
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
              {t("appSettings.account", "Account")}
            </Text>
          </View>

          <SettingsRow
            icon={<Key size={18} color={tokens.primary} />}
            iconBg={tokens.lavenderBg}
            title={t("appSettings.changePassword", "Change Password")}
            subtitle="Update your account password"
            onPress={() => setPwdOpen(true)}
            tokens={tokens}
          />
          <View style={[styles.divider, { backgroundColor: tokens.surfaceBorder }]} />
          <SettingsRow
            icon={<ShieldCheck size={18} color={tokens.successTintText} />}
            iconBg={tokens.successTintBg}
            title={t("appSettings.twoFactor", "Two-Factor Authentication")}
            subtitle="Add an extra layer of security"
            right={
              <View
                style={[
                  styles.pillBadge,
                  {
                    backgroundColor: security.twoFactorEnabled
                      ? tokens.successTintBg
                      : subSurface,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 10.5,
                    fontWeight: "700",
                    color: security.twoFactorEnabled
                      ? tokens.successTintText
                      : tokens.textMuted,
                  }}
                >
                  {security.twoFactorEnabled ? "On" : "Off"}
                </Text>
              </View>
            }
            onPress={() => {
              setTfaMethod(security.twoFactorMethod);
              setTfaOpen(true);
            }}
            tokens={tokens}
          />
          <View style={[styles.divider, { backgroundColor: tokens.surfaceBorder }]} />
          <SettingsRow
            icon={<Monitor size={18} color={tokens.blueTintText} />}
            iconBg={tokens.blueTintBg}
            title={t("appSettings.linkedDevices", "Linked Devices")}
            subtitle={`${security.devices.length} active session${security.devices.length === 1 ? "" : "s"}`}
            onPress={() => setDevicesOpen(true)}
            tokens={tokens}
          />
        </View>

        {/* APP PREFERENCES SECTION */}
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.leftRow}>
            <Settings size={17} color={tokens.primary} />
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
              {t("appSettings.preferences", "App Preferences")}
            </Text>
          </View>

          <SettingsRow
            icon={<Bell size={18} color={tokens.primary} />}
            iconBg={tokens.lavenderBg}
            title={t("appSettings.notifications", "Notifications")}
            subtitle="Choose what notifications you receive"
            onPress={() => setNotifOpen(true)}
            tokens={tokens}
          />
          <View style={[styles.divider, { backgroundColor: tokens.surfaceBorder }]} />

          {/* Appearance */}
          <View style={{ gap: 8, paddingVertical: 4 }}>
            <View style={styles.leftRow10}>
              <View style={[styles.iconBox, { backgroundColor: tokens.pinkTintBg }]}>
                <Palette size={18} color={tokens.pinkTintText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                  {t("appSettings.appearance", "Appearance")}
                </Text>
                <Text style={{ fontSize: 11, color: tokens.textMuted }}>
                  Light, Dark or System theme
                </Text>
              </View>
            </View>
            <View
              style={[
                styles.segmentWrap,
                { backgroundColor: subSurface, borderColor: tokens.surfaceBorder },
              ]}
            >
              {(
                [
                  { key: "light", label: "Light", icon: Sun },
                  { key: "dark", label: "Dark", icon: Moon },
                  { key: "system", label: "System", icon: Smartphone },
                ] as const
              ).map(({ key, label, icon: Icon }) => {
                const active = activeThemePreference === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => onUpdatePreferences({ theme: key })}
                    style={{ flex: 1 }}
                  >
                    {active ? (
                      <LinearGradient colors={ACTIVE_GRADIENT} style={styles.segmentBtn}>
                        <Icon size={13} color="#FFFFFF" />
                        <Text style={{ fontSize: 11.5, fontWeight: "700", color: "#FFFFFF" }}>
                          {label}
                        </Text>
                      </LinearGradient>
                    ) : (
                      <View style={styles.segmentBtn}>
                        <Icon size={13} color={tokens.textMuted} />
                        <Text style={{ fontSize: 11.5, fontWeight: "600", color: tokens.textPrimary }}>
                          {label}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>
          <View style={[styles.divider, { backgroundColor: tokens.surfaceBorder }]} />

          {/* Language */}
          <View style={{ gap: 8, paddingVertical: 4 }}>
            <View style={styles.leftRow10}>
              <View style={[styles.iconBox, { backgroundColor: tokens.blueTintBg }]}>
                <Globe size={18} color={tokens.blueTintText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                  {t("appSettings.language", "Language")}
                </Text>
                <Text style={{ fontSize: 11, color: tokens.textMuted }}>
                  Select your preferred language
                </Text>
              </View>
            </View>
            <View style={styles.languageGrid}>
              {MOBILE_LANGUAGE_OPTIONS.map(({ code, nativeLabel }) => {
                const active = activeLocale === code;
                return (
                  <Pressable
                    key={code}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => onUpdatePreferences({ language: code })}
                    style={[
                      styles.languageGridItem,
                      !active && {
                        backgroundColor: subSurface,
                        borderColor: tokens.surfaceBorder,
                        borderWidth: 1,
                      },
                    ]}
                  >
                    {active ? (
                      <LinearGradient colors={ACTIVE_GRADIENT} style={styles.languagePillBtn}>
                        <Text style={{ fontSize: 12.5, fontWeight: "700", color: "#FFFFFF" }}>
                          {nativeLabel}
                        </Text>
                      </LinearGradient>
                    ) : (
                      <View style={styles.languagePillBtn}>
                        <Text style={{ fontSize: 12.5, fontWeight: "600", color: tokens.textPrimary }}>
                          {nativeLabel}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>
          <View style={[styles.divider, { backgroundColor: tokens.surfaceBorder }]} />

          {/* Text Size */}
          <View style={styles.between}>
            <View style={[styles.leftRow10, { flex: 1 }]}>
              <View style={[styles.iconBox, { backgroundColor: tokens.successTintBg }]}>
                <Type size={18} color={tokens.successTintText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                  {t("appSettings.textSize", "Text Size")}
                </Text>
                <Text style={{ fontSize: 11, color: tokens.textMuted }}>Adjust app text size</Text>
              </View>
            </View>
            <View
              style={[
                styles.sizeGroup,
                { backgroundColor: subSurface, borderColor: tokens.surfaceBorder },
              ]}
            >
              {(
                [
                  ["small", "A"],
                  ["medium", "A+"],
                  ["large", "A++"],
                ] as const
              ).map(([sizeKey, label]) => {
                const active = prefs.textSize === sizeKey;
                return (
                  <Pressable
                    key={sizeKey}
                    onPress={() => onUpdatePreferences({ textSize: sizeKey })}
                  >
                    {active ? (
                      <LinearGradient colors={ACTIVE_GRADIENT} style={styles.sizePill}>
                        <Text style={{ fontSize: 11, fontWeight: "700", color: "#FFFFFF" }}>
                          {label}
                        </Text>
                      </LinearGradient>
                    ) : (
                      <View style={styles.sizePill}>
                        <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.textMuted }}>
                          {label}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {/* DATA & STORAGE SECTION */}
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.leftRow}>
            <Database size={17} color={tokens.primary} />
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
              {t("appSettings.dataStorage", "Data & Storage")}
            </Text>
          </View>
          <View style={styles.between}>
            <View style={[styles.leftRow10, { flex: 1 }]}>
              <View style={[styles.iconBox, { backgroundColor: tokens.blueTintBg }]}>
                <Download size={18} color={tokens.blueTintText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                  {t("appSettings.autoDownload", "Auto Download")}
                </Text>
                <Text style={{ fontSize: 11, color: tokens.textMuted }}>
                  Automatically download files on Wi-Fi
                </Text>
              </View>
            </View>
            <Switch
              value={prefs.autoDownload}
              onValueChange={(v) => onUpdatePreferences({ autoDownload: v })}
              trackColor={{ false: tokens.surfaceBorder, true: tokens.primary }}
              thumbColor="#FFFFFF"
            />
          </View>
          <View style={[styles.divider, { backgroundColor: tokens.surfaceBorder }]} />
          <SettingsRow
            icon={<Trash2 size={18} color={tokens.warningTintText} />}
            iconBg={tokens.warningTintBg}
            title={t("appSettings.clearCache", "Clear Cache")}
            subtitle={`Free up storage space (${prefs.cacheSizeMb.toFixed(1)} MB)`}
            onPress={() => setCacheOpen(true)}
            tokens={tokens}
          />
        </View>

        {/* ABOUT SECTION */}
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.leftRow}>
            <Info size={17} color={tokens.primary} />
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
              {t("appSettings.about", "About")}
            </Text>
          </View>
          <SettingsRow
            icon={<Info size={18} color={tokens.primary} />}
            iconBg={tokens.lavenderBg}
            title={t("appSettings.aboutApp", "About ScholoNix")}
            subtitle="App version, terms and policies"
            right={
              <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.textMuted }}>
                {about.appVersion}
              </Text>
            }
            onPress={() => setAboutOpen(true)}
            tokens={tokens}
          />
          <View style={[styles.divider, { backgroundColor: tokens.surfaceBorder }]} />
          <SettingsRow
            icon={<Star size={18} color={tokens.warningTintText} />}
            iconBg={tokens.warningTintBg}
            title={t("appSettings.rateApp", "Rate the App")}
            subtitle={
              about.lastRating
                ? `Your last rating: ${about.lastRating.rating}/5`
                : "Your feedback helps us improve"
            }
            onPress={() => setRateOpen(true)}
            tokens={tokens}
          />
          <View style={[styles.divider, { backgroundColor: tokens.surfaceBorder }]} />
          <SettingsRow
            icon={<LogOut size={18} color={tokens.pinkTintText} />}
            iconBg={tokens.pinkTintBg}
            title={t("appSettings.logout", "Log Out")}
            subtitle="Sign out from your account"
            onPress={() => setLogoutOpen(true)}
            tokens={tokens}
          />
        </View>
      </ScrollView>

      {/* CHANGE PASSWORD MODAL */}
      <Modal visible={pwdOpen} transparent animationType="slide" onRequestClose={() => setPwdOpen(false)}>
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <SheetHeader title="Change Password" onClose={() => setPwdOpen(false)} tokens={tokens} />
            <TextInput
              secureTextEntry
              value={currPwd}
              onChangeText={setCurrPwd}
              placeholder="Current Password"
              placeholderTextColor={tokens.textMuted}
              style={[styles.input, { backgroundColor: cardSurface, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
            />
            <TextInput
              secureTextEntry
              value={newPwd}
              onChangeText={setNewPwd}
              placeholder="New Password (min 8 chars)"
              placeholderTextColor={tokens.textMuted}
              style={[styles.input, { backgroundColor: cardSurface, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
            />
            <View style={{ height: 6, borderRadius: 3, backgroundColor: subSurface, overflow: "hidden" }}>
              <View
                style={{
                  height: 6,
                  width: pwdScore === 0 ? "15%" : pwdScore === 1 ? "45%" : pwdScore === 2 ? "75%" : "100%",
                  backgroundColor: pwdScore <= 1 ? tokens.warningTintText : tokens.successTintText,
                }}
              />
            </View>
            <TextInput
              secureTextEntry
              value={confirmPwd}
              onChangeText={setConfirmPwd}
              placeholder="Confirm New Password"
              placeholderTextColor={tokens.textMuted}
              style={[styles.input, { backgroundColor: cardSurface, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
            />
            {pwdErr ? (
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.pinkTintText }}>{pwdErr}</Text>
            ) : null}
            <Pressable disabled={busy} onPress={() => void submitPwd()}>
              <LinearGradient colors={ACTIVE_GRADIENT} style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>{busy ? "Updating..." : "Update Password"}</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* 2FA MODAL */}
      <Modal visible={tfaOpen} transparent animationType="slide" onRequestClose={() => setTfaOpen(false)}>
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <SheetHeader title="Two-Factor Authentication" onClose={() => setTfaOpen(false)} tokens={tokens} />
            <Text style={{ fontSize: 12.5, color: tokens.textSecondary }}>
              Choose your preferred verification method for extra account security.
            </Text>
            <View style={{ gap: 6 }}>
              {TWO_FA_METHODS.map((m) => {
                const active = tfaMethod === m;
                return (
                  <Pressable
                    key={m}
                    onPress={() => setTfaMethod(m)}
                    style={[
                      styles.optionRow,
                      {
                        backgroundColor: active ? tokens.lavenderBg : subSurface,
                        borderColor: active ? tokens.primary : tokens.surfaceBorder,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 13, fontWeight: active ? "800" : "600", color: active ? tokens.primary : tokens.textPrimary }}>
                      {m}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              disabled={busy}
              onPress={async () => {
                const ok = await onUpdate2FA(!security.twoFactorEnabled, tfaMethod);
                if (ok) setTfaOpen(false);
              }}
            >
              <LinearGradient colors={ACTIVE_GRADIENT} style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>
                  {security.twoFactorEnabled ? "Disable 2FA" : "Enable 2FA"}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* LINKED DEVICES MODAL */}
      <Modal visible={devicesOpen} transparent animationType="slide" onRequestClose={() => setDevicesOpen(false)}>
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <SheetHeader title="Linked Devices" onClose={() => setDevicesOpen(false)} tokens={tokens} />
            <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 8 }}>
              {security.devices.map((d) => (
                <View
                  key={d.id}
                  style={[
                    styles.deviceRow,
                    { backgroundColor: subSurface, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <View style={styles.leftRow}>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                        {d.name}
                      </Text>
                      {d.current ? (
                        <View style={[styles.pillBadge, { backgroundColor: tokens.successTintBg }]}>
                          <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.successTintText }}>
                            Current
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={{ fontSize: 11, color: tokens.textMuted }}>
                      {d.platform} · {d.location} · {d.lastActiveLabel}
                    </Text>
                  </View>
                  {!d.current ? (
                    <Pressable
                      onPress={() => onRevokeDevice(d.id)}
                      style={[styles.pillBadge, { backgroundColor: tokens.pinkTintBg }]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.pinkTintText }}>
                        Revoke
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* NOTIFICATIONS MODAL */}
      <Modal visible={notifOpen} transparent animationType="slide" onRequestClose={() => setNotifOpen(false)}>
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <SheetHeader title="Notification Preferences" onClose={() => setNotifOpen(false)} tokens={tokens} />
            <ScrollView style={{ maxHeight: 360 }}>
              {NOTIFICATION_ITEMS.map((item) => (
                <View
                  key={item.key}
                  style={[
                    styles.between,
                    { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={{ fontSize: 13, color: tokens.textPrimary, fontWeight: "600" }}>
                    {item.label}
                  </Text>
                  <Switch
                    value={notifs[item.key]}
                    onValueChange={(v) => onUpdateNotification({ [item.key]: v })}
                    trackColor={{ false: tokens.surfaceBorder, true: tokens.primary }}
                    thumbColor="#FFFFFF"
                  />
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* CLEAR CACHE MODAL */}
      <Modal visible={cacheOpen} transparent animationType="fade" onRequestClose={() => setCacheOpen(false)}>
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <SheetHeader title="Clear Temporary Cache" onClose={() => setCacheOpen(false)} tokens={tokens} />
            <Text style={{ fontSize: 12.5, color: tokens.textSecondary }}>
              Clearing cache ({prefs.cacheSizeMb.toFixed(1)} MB) removes temporary preview files. Your documents and profile data stay safe.
            </Text>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pressable
                onPress={() => setCacheOpen(false)}
                style={[styles.secondaryBtn, { backgroundColor: subSurface, borderColor: tokens.surfaceBorder }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={busy}
                onPress={async () => {
                  const ok = await onClearCache();
                  if (ok) setCacheOpen(false);
                }}
                style={{ flex: 1 }}
              >
                <LinearGradient colors={ACTIVE_GRADIENT} style={styles.primaryBtn}>
                  <Text style={styles.primaryBtnText}>Clear Now</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* ABOUT MODAL */}
      <Modal visible={aboutOpen} transparent animationType="fade" onRequestClose={() => setAboutOpen(false)}>
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <SheetHeader title="About ScholoNix" onClose={() => setAboutOpen(false)} tokens={tokens} />
            <View style={[styles.deviceRow, { backgroundColor: subSurface, borderColor: tokens.surfaceBorder, flexDirection: "column", alignItems: "stretch", gap: 6 }]}>
              <View style={styles.between}>
                <Text style={{ fontSize: 12, color: tokens.textMuted }}>Version</Text>
                <Text style={{ fontSize: 12.5, fontWeight: "800", color: tokens.textPrimary }}>{about.appVersion}</Text>
              </View>
              <View style={styles.between}>
                <Text style={{ fontSize: 12, color: tokens.textMuted }}>Build Number</Text>
                <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>{about.buildNumber}</Text>
              </View>
            </View>
            <Text style={{ fontSize: 12, color: tokens.textSecondary, lineHeight: 17 }}>
              School records, attendance, documents, and messages are encrypted and strictly isolated per school tenant.
            </Text>
          </View>
        </View>
      </Modal>

      {/* RATE APP MODAL */}
      <Modal visible={rateOpen} transparent animationType="slide" onRequestClose={() => setRateOpen(false)}>
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <SheetHeader title="Rate ScholoNix" onClose={() => setRateOpen(false)} tokens={tokens} />
            <View style={{ flexDirection: "row", justifyContent: "center", gap: 10, paddingVertical: 6 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable key={n} onPress={() => setRating(n)}>
                  <Star
                    size={28}
                    color={n <= rating ? tokens.primary : tokens.surfaceBorder}
                    fill={n <= rating ? tokens.primary : "transparent"}
                  />
                </Pressable>
              ))}
            </View>
            <TextInput
              value={feedback}
              onChangeText={setFeedback}
              placeholder="Share suggestions or feedback..."
              placeholderTextColor={tokens.textMuted}
              multiline
              style={[
                styles.input,
                { minHeight: 80, textAlignVertical: "top", backgroundColor: cardSurface, borderColor: tokens.surfaceBorder, color: tokens.textPrimary },
              ]}
            />
            <Pressable
              disabled={busy}
              onPress={async () => {
                const ok = await onSubmitRating(rating, feedback.trim());
                if (ok) {
                  setFeedback("");
                  setRateOpen(false);
                }
              }}
            >
              <LinearGradient colors={ACTIVE_GRADIENT} style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>Submit Feedback</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* LOG OUT MODAL */}
      <Modal visible={logoutOpen} transparent animationType="fade" onRequestClose={() => setLogoutOpen(false)}>
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <SheetHeader title="Log Out of ScholoNix?" onClose={() => setLogoutOpen(false)} tokens={tokens} />
            <Text style={{ fontSize: 12.5, color: tokens.textSecondary }}>
              Logging out clears your active session tokens on this device. You can sign back in anytime.
            </Text>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pressable
                onPress={() => setLogoutOpen(false)}
                style={[styles.secondaryBtn, { backgroundColor: subSurface, borderColor: tokens.surfaceBorder }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>Stay Signed In</Text>
              </Pressable>
              <Pressable
                onPress={() => void onSignOut()}
                style={[styles.secondaryBtn, { backgroundColor: tokens.pinkTintBg, borderColor: tokens.pinkTintText }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.pinkTintText }}>Log Out</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </LinearGradient>
  );
}

function SettingsRow({
  icon,
  iconBg,
  title,
  subtitle,
  right,
  onPress,
  tokens,
}: {
  icon: React.ReactNode;
  iconBg: string;
  title: string;
  subtitle: string;
  right?: React.ReactNode;
  onPress: () => void;
  tokens: ReturnType<typeof getTeacherAppThemeTokens>;
}) {
  return (
    <Pressable onPress={onPress} style={styles.rowPress}>
      <View style={[styles.iconBox, { backgroundColor: iconBg }]}>{icon}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>{title}</Text>
        <Text style={{ fontSize: 11, color: tokens.textMuted }} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      {right}
      <ChevronRight size={17} color={tokens.textMuted} />
    </Pressable>
  );
}

function SheetHeader({
  title,
  onClose,
  tokens,
}: {
  title: string;
  onClose: () => void;
  tokens: ReturnType<typeof getTeacherAppThemeTokens>;
}) {
  return (
    <View style={styles.between}>
      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>{title}</Text>
      <Pressable onPress={onClose} accessibilityLabel="Close">
        <X size={20} color={tokens.textPrimary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hero: {
    position: "relative",
    zIndex: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "hidden",
  },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  heroIconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "rgba(165, 43, 255, 0.42)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.30)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  heroSub: { color: "rgba(255,255,255,0.88)", fontSize: 12, marginTop: 2 },
  heroBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(165, 43, 255, 0.42)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.30)",
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 132,
    gap: 12,
    zIndex: 2,
  },
  banner: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 8,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 3,
  },
  cardTitle: { fontSize: 14.5, fontWeight: "800" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  leftRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  leftRow10: { flexDirection: "row", alignItems: "center", gap: 10 },
  rowPress: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 5 },
  iconBox: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  divider: { height: 1, opacity: 0.7 },
  pillBadge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  segmentWrap: { flexDirection: "row", borderRadius: 999, borderWidth: 1, padding: 3, gap: 3 },
  languageGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  languageGridItem: {
    width: "48.5%",
    borderRadius: 14,
    overflow: "hidden",
  },
  languagePillBtn: {
    minHeight: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  segmentBtn: {
    borderRadius: 999,
    paddingVertical: 7,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  sizeGroup: { flexDirection: "row", borderRadius: 999, borderWidth: 1, padding: 2, gap: 2 },
  sizePill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  backdrop: { flex: 1, backgroundColor: "rgba(8,11,36,0.58)", justifyContent: "flex-end" },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 18,
    gap: 12,
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  optionRow: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 11 },
  deviceRow: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  primaryBtn: { borderRadius: 14, paddingVertical: 12, alignItems: "center", justifyContent: "center" },
  primaryBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  secondaryBtn: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});
