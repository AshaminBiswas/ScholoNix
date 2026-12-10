import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { MobileSkeletonBox } from "./mobile-skeleton";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import { STITCH_COLORS, STITCH_GRADIENTS } from "../theme/stitch-theme";
import type {
  MobileLocale,
  MobileParentDashboardData,
  MobileSessionPayload,
  MobileTeacherDashboardData,
} from "@scholonix/mobile-shared";
import type { ParentMobileScreen } from "./parent-views";
import type { TeacherMobileScreen } from "./teacher-views";

export type SettingsSubScreen =
  | "hub"
  | "security"
  | "notifications"
  | "appPrefs"
  | "profilePrivacy";

export type AppThemeMode = "light" | "dark" | "system";
export type AppFontSize = "small" | "medium" | "large";

export interface SettingsStatePayload {
  preferences: {
    locale: MobileLocale;
    themeMode: AppThemeMode;
    fontSize: AppFontSize;
    wifiOnlyVideo: boolean;
    downloadOverMobileData: boolean;
  };
  notifications: {
    academicUpdates: boolean;
    feeAlerts: boolean;
    attendanceAlerts: boolean;
    noticesAlerts: boolean;
    transportAlerts: boolean;
    supportUpdates: boolean;
    pushChannel: boolean;
    emailChannel: boolean;
  };
  security: {
    twoFactorEnabled: boolean;
    emailVerified: boolean;
    phoneVerified: boolean;
    devices: Array<{
      id: string;
      name: string;
      platform: string;
      lastActiveAt: string;
      current: boolean;
    }>;
  };
  privacy: {
    profileVisibility: "school" | "class" | "private";
    analyticsOptIn: boolean;
    dataSharingConsent: boolean;
  };
  profileOverrides: {
    displayName?: string;
    phone?: string;
    email?: string;
  };
}

interface SettingsWorkflowViewProps {
  isDark: boolean;
  locale: MobileLocale;
  themeMode: AppThemeMode;
  fontSize: AppFontSize;
  session: MobileSessionPayload;
  parentData: MobileParentDashboardData | null;
  teacherData?: MobileTeacherDashboardData | null;
  onNavigateTeacher?: (screen: TeacherMobileScreen) => void;
  onChangeLocale: (lang: MobileLocale) => void;
  onChangeThemeMode: (mode: AppThemeMode) => void;
  onChangeFontSize: (size: AppFontSize) => void;
  onLoadSettings: () => Promise<{ success: boolean; settings: SettingsStatePayload }>;
  onUpdateSettings: (payload: Record<string, unknown>) => Promise<{
    success: boolean;
    message?: string;
    settings?: SettingsStatePayload;
    exportBundle?: Record<string, unknown>;
  }>;
  onNavigate?: (screen: ParentMobileScreen) => void;
  onSignOut: () => void;
}

const DEFAULT_STATE: SettingsStatePayload = {
  preferences: {
    locale: "en",
    themeMode: "system",
    fontSize: "medium",
    wifiOnlyVideo: true,
    downloadOverMobileData: false,
  },
  notifications: {
    academicUpdates: true,
    feeAlerts: true,
    attendanceAlerts: true,
    noticesAlerts: true,
    transportAlerts: true,
    supportUpdates: true,
    pushChannel: true,
    emailChannel: true,
  },
  security: {
    twoFactorEnabled: true,
    emailVerified: true,
    phoneVerified: true,
    devices: [
      {
        id: "dev_current_mobile",
        name: "This Mobile Device",
        platform: "Expo / Campus App",
        lastActiveAt: new Date().toISOString(),
        current: true,
      },
    ],
  },
  privacy: {
    profileVisibility: "class",
    analyticsOptIn: true,
    dataSharingConsent: true,
  },
  profileOverrides: {},
};

export function SettingsWorkflowView({
  isDark,
  locale,
  themeMode,
  fontSize,
  session,
  parentData,
  teacherData,
  onNavigateTeacher,
  onChangeLocale,
  onChangeThemeMode,
  onChangeFontSize,
  onLoadSettings,
  onUpdateSettings,
  onNavigate,
  onSignOut,
}: SettingsWorkflowViewProps) {
  const [subScreen, setSubScreen] = useState<SettingsSubScreen>("hub");
  const [settings, setSettings] = useState<SettingsStatePayload>(DEFAULT_STATE);
  const [loading, setLoading] = useState(true);

  // Modals
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showActivityModal, setShowActivityModal] = useState(false);
  const [showDevicesModal, setShowDevicesModal] = useState(false);
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showDataUsageModal, setShowDataUsageModal] = useState(false);
  const [exportPreview, setExportPreview] = useState<string | null>(null);

  // Form states
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingAction, setSavingAction] = useState(false);

  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");

  const [profileTab, setProfileTab] = useState<"personal" | "academic" | "documents">("personal");

  const palette = useMemo(
    () => ({
      card: isDark ? "#0F172A" : "#FFFFFF",
      subCard: isDark ? "#162038" : "#F8FAFC",
      border: isDark ? "#1E293B" : "#E2E8F0",
      text: isDark ? "#F8FAFC" : "#0F172A",
      muted: isDark ? "#94A3B8" : "#475569",
      accent: "#6D28D9",
      accentSoft: isDark ? "#3B0764" : "#F3E8FF",
      accentText: isDark ? "#D8B4FE" : "#6D28D9",
      successBg: isDark ? "#064E3B" : "#DCFCE7",
      successText: isDark ? "#6EE7B7" : "#15803D",
      dangerBg: isDark ? "#450A0A" : "#FEE2E2",
      dangerText: isDark ? "#FCA5A5" : "#DC2626",
    }),
    [isDark],
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await onLoadSettings();
      if (res.success && res.settings) {
        setSettings(res.settings);
      }
    } catch {
      // Keep defaults on transient network error
    } finally {
      setLoading(false);
    }
  }, [onLoadSettings]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const child = parentData?.selectedChild;
  const displayName =
    settings.profileOverrides.displayName || child?.studentName || session.user.name;
  const displayEmail =
    settings.profileOverrides.email ||
    parentData?.guardian?.email ||
    session.user.email ||
    "student@scholonix.edu.in";
  const displayPhone =
    settings.profileOverrides.phone ||
    parentData?.guardian?.phone ||
    session.user.phone ||
    "+91 98765 43210";

  const persistUpdate = async (payload: Record<string, unknown>) => {
    try {
      const res = await onUpdateSettings(payload);
      if (res.success && res.settings) {
        setSettings(res.settings);
      }
    } catch (err) {
      Alert.alert(
        "Update Failed",
        err instanceof Error ? err.message : "Could not save settings.",
      );
    }
  };

  const handlePasswordSubmit = async () => {
    if (currentPassword.length < 4) {
      Alert.alert("Current Password", "Please enter your current password.");
      return;
    }
    if (newPassword.length < 8) {
      Alert.alert("New Password", "New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert("Mismatch", "New password and confirmation do not match.");
      return;
    }
    setSavingAction(true);
    try {
      const res = await onUpdateSettings({
        action: "CHANGE_PASSWORD",
        currentPassword,
        newPassword,
      });
      if (res.success) {
        setShowPasswordModal(false);
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        Alert.alert("Success", res.message || "Password updated successfully.");
      }
    } catch (err) {
      Alert.alert(
        "Password Update Failed",
        err instanceof Error ? err.message : "Unable to update password.",
      );
    } finally {
      setSavingAction(false);
    }
  };

  const handleSaveProfile = async () => {
    setSavingAction(true);
    try {
      await persistUpdate({
        action: "UPDATE_PROFILE",
        displayName: editName.trim() || undefined,
        phone: editPhone.trim() || undefined,
        email: editEmail.trim() || undefined,
      });
      setShowEditProfileModal(false);
      Alert.alert("Saved", "Profile details updated.");
    } finally {
      setSavingAction(false);
    }
  };

  const handleExportData = async () => {
    setSavingAction(true);
    try {
      const res = await onUpdateSettings({ action: "EXPORT_DATA" });
      if (res.success && res.exportBundle) {
        setExportPreview(JSON.stringify(res.exportBundle, null, 2));
      }
    } catch (err) {
      Alert.alert("Export Failed", err instanceof Error ? err.message : "Could not export data.");
    } finally {
      setSavingAction(false);
    }
  };

  const renderSubHeader = (title: string) => (
    <View style={styles.subHeaderRow}>
      <Pressable
        onPress={() => setSubScreen("hub")}
        style={[styles.backBtn, { backgroundColor: palette.card, borderColor: palette.border }]}
      >
        <Text style={{ color: palette.text, fontWeight: "700", fontSize: 15 }}>‹ Back</Text>
      </Pressable>
      <Text style={[styles.subHeaderTitle, { color: palette.text }]}>{title}</Text>
      <View style={{ width: 62 }} />
    </View>
  );

  // 1. Settings Hub
  if (subScreen === "hub") {
    const menuItems = [
      {
        icon: "👤",
        title: "My Profile",
        sub: "View and update your details",
        onPress: () => setSubScreen("profilePrivacy"),
      },
      ...(session.user.role === "PARENT"
        ? [
            {
              icon: "👨‍👩‍👧",
              title: "Linked Children",
              sub: `Manage linked children (${parentData?.children.length ?? 0})`,
              onPress: () => onNavigate?.("children"),
            },
          ]
        : []),
      {
        icon: "🛡️",
        title: "Account & Security",
        sub: "Password, 2FA and login activity",
        onPress: () => setSubScreen("security"),
      },
      {
        icon: "🔔",
        title: "Notifications",
        sub: "Manage alerts and updates",
        onPress: () => setSubScreen("notifications"),
      },
      {
        icon: "🎛️",
        title: "App Preferences",
        sub: "Language, theme and more",
        onPress: () => setSubScreen("appPrefs"),
      },
      {
        icon: "🔒",
        title: "Privacy & Data",
        sub: "Control your data and visibility",
        onPress: () => setSubScreen("profilePrivacy"),
      },
      {
        icon: "🎧",
        title: "Help & Support",
        sub: "Get help or raise a request",
        onPress: () => onNavigate?.("support"),
      },
      {
        icon: "ℹ️",
        title: "About ScholoNix",
        sub: "App version and legal info",
        onPress: () => setShowAboutModal(true),
      },
    ];

    return (
      <View style={styles.container}>
        <View style={[styles.heroCard, { backgroundColor: palette.accent }]}>
          <View style={styles.heroIconWrap}>
            <Text style={{ fontSize: 26 }}>⚙️</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Settings</Text>
            <Text style={styles.heroSub}>
              Manage your account, security, notifications and app preferences.
            </Text>
          </View>
        </View>

        {loading && (
          <View style={{ gap: 8 }}>
            <MobileSkeletonBox isDark={isDark} height={44} borderRadius={12} />
            <MobileSkeletonBox isDark={isDark} height={44} borderRadius={12} />
          </View>
        )}

        <View style={[styles.menuCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
          {menuItems.map((item, idx) => (
            <Pressable
              key={item.title}
              onPress={item.onPress}
              style={[
                styles.menuRow,
                idx < menuItems.length - 1 && {
                  borderBottomWidth: 1,
                  borderBottomColor: palette.border,
                },
              ]}
            >
              <View style={[styles.menuIconBox, { backgroundColor: palette.accentSoft }]}>
                <Text style={{ fontSize: 18 }}>{item.icon}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.menuTitle, { color: palette.text }]}>{item.title}</Text>
                <Text style={[styles.menuSub, { color: palette.muted }]}>{item.sub}</Text>
              </View>
              <Text style={{ color: palette.muted, fontSize: 18 }}>›</Text>
            </Pressable>
          ))}
        </View>

        {/* Account Overview */}
        <View style={[styles.menuCard, { backgroundColor: palette.card, borderColor: palette.border, padding: 14, gap: 8 }]}>
          <Text style={[styles.menuTitle, { color: palette.text }]}>Account Overview</Text>
          {session.user.role === "PARENT" ? (
            <Pressable
              onPress={() => onNavigate?.("children")}
              style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
            >
              <Text style={{ color: palette.muted, fontSize: 13 }}>👨‍👩‍👧 Linked Children</Text>
              <Text style={{ color: palette.text, fontWeight: "800", fontSize: 13 }}>
                {parentData?.children.length ?? 0} ›
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => setSubScreen("security")}
            style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
          >
            <Text style={{ color: palette.muted, fontSize: 13 }}>💻 Active Sessions</Text>
            <Text style={{ color: palette.text, fontWeight: "800", fontSize: 13 }}>
              {settings.security.devices.length} ›
            </Text>
          </Pressable>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ color: palette.muted, fontSize: 13 }}>🏫 Workspace</Text>
            <Text style={{ color: palette.text, fontWeight: "700", fontSize: 12 }}>
              {session.school.name}
            </Text>
          </View>
        </View>

        {/* Log Out */}
        <Pressable
          onPress={onSignOut}
          style={[styles.logoutCard, { backgroundColor: palette.dangerBg, borderColor: palette.border }]}
        >
          <Text style={{ fontSize: 18 }}>🚪</Text>
          <Text style={{ color: palette.dangerText, fontSize: 14, fontWeight: "800", flex: 1 }}>
            Log Out
          </Text>
          <Text style={{ color: palette.dangerText, fontSize: 18 }}>›</Text>
        </Pressable>

        <Modal
          visible={showAboutModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowAboutModal(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>About ScholoNix</Text>
              <Text style={{ color: palette.muted, fontSize: 13, lineHeight: 20 }}>
                ScholoNix Campus App · Version 1.0.0{"\n"}
                Workspace: {session.school.name} ({session.entitlements.planName}){"\n\n"}
                Tenant-isolated student, parent, and teacher companion portal with real-time academic, fee, transport, and helpdesk sync.
              </Text>
              <Pressable
                onPress={() => setShowAboutModal(false)}
                style={[styles.primaryBtn, { backgroundColor: palette.accent, marginTop: 14 }]}
              >
                <Text style={styles.primaryBtnText}>Close</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  // 2. Account & Security
  if (subScreen === "security") {
    return (
      <View style={styles.container}>
        {renderSubHeader("Account & Security")}

        <View style={[styles.heroCard, { backgroundColor: palette.accent }]}>
          <View style={styles.heroIconWrap}>
            <Text style={{ fontSize: 24 }}>🛡️</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Keep Your Account Secure</Text>
            <Text style={styles.heroSub}>
              Manage your password, verification and login activity.
            </Text>
          </View>
        </View>

        <View style={[styles.menuCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <Pressable
            onPress={() => setShowPasswordModal(true)}
            style={[styles.menuRow, { borderBottomWidth: 1, borderBottomColor: palette.border }]}
          >
            <View style={[styles.menuIconBox, { backgroundColor: palette.accentSoft }]}>
              <Text style={{ fontSize: 18 }}>🔑</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.menuTitle, { color: palette.text }]}>Change Password</Text>
              <Text style={[styles.menuSub, { color: palette.muted }]}>
                Update your account password
              </Text>
            </View>
            <Text style={{ color: palette.muted, fontSize: 18 }}>›</Text>
          </Pressable>

          <View style={styles.menuRow}>
            <View style={[styles.menuIconBox, { backgroundColor: palette.accentSoft }]}>
              <Text style={{ fontSize: 18 }}>🔐</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.menuTitle, { color: palette.text }]}>
                Two-Factor Authentication
              </Text>
              <Text style={[styles.menuSub, { color: palette.muted }]}>
                Add an extra layer of security
              </Text>
            </View>
            <Switch
              value={settings.security.twoFactorEnabled}
              onValueChange={(val) => {
                setSettings((prev) => ({
                  ...prev,
                  security: { ...prev.security, twoFactorEnabled: val },
                }));
                void persistUpdate({ action: "UPDATE_SECURITY", twoFactorEnabled: val });
              }}
              trackColor={{ false: "#94A3B8", true: palette.accent }}
            />
          </View>
        </View>

        <View style={[styles.menuCard, { backgroundColor: palette.card, borderColor: palette.border, padding: 14, gap: 10 }]}>
          <Text style={[styles.menuTitle, { color: palette.text }]}>Linked Contact Details</Text>
          <Text style={[styles.menuSub, { color: palette.muted }]}>
            Manage your verified email and mobile number
          </Text>

          <View style={[styles.contactPill, { backgroundColor: palette.subCard, borderColor: palette.border }]}>
            <Text style={{ color: palette.text, fontSize: 13, flex: 1 }} numberOfLines={1}>
              ✉️ {displayEmail}
            </Text>
            <View style={[styles.verifiedBadge, { backgroundColor: palette.successBg }]}>
              <Text style={{ color: palette.successText, fontSize: 11, fontWeight: "700" }}>
                Verified
              </Text>
            </View>
          </View>

          <View style={[styles.contactPill, { backgroundColor: palette.subCard, borderColor: palette.border }]}>
            <Text style={{ color: palette.text, fontSize: 13, flex: 1 }} numberOfLines={1}>
              📞 {displayPhone}
            </Text>
            <View style={[styles.verifiedBadge, { backgroundColor: palette.successBg }]}>
              <Text style={{ color: palette.successText, fontSize: 11, fontWeight: "700" }}>
                Verified
              </Text>
            </View>
          </View>
        </View>

        <View style={[styles.menuCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <Pressable
            onPress={() => setShowActivityModal(true)}
            style={[styles.menuRow, { borderBottomWidth: 1, borderBottomColor: palette.border }]}
          >
            <View style={[styles.menuIconBox, { backgroundColor: palette.accentSoft }]}>
              <Text style={{ fontSize: 18 }}>💻</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.menuTitle, { color: palette.text }]}>Login Activity</Text>
              <Text style={[styles.menuSub, { color: palette.muted }]}>
                View recent login devices and sessions
              </Text>
            </View>
            <Text style={{ color: palette.muted, fontSize: 18 }}>›</Text>
          </Pressable>

          <Pressable onPress={() => setShowDevicesModal(true)} style={styles.menuRow}>
            <View style={[styles.menuIconBox, { backgroundColor: palette.accentSoft }]}>
              <Text style={{ fontSize: 18 }}>📱</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.menuTitle, { color: palette.text }]}>Manage Devices</Text>
              <Text style={[styles.menuSub, { color: palette.muted }]}>
                See and remove trusted devices ({settings.security.devices.length})
              </Text>
            </View>
            <Text style={{ color: palette.muted, fontSize: 18 }}>›</Text>
          </Pressable>
        </View>

        {/* Change Password Modal */}
        <Modal
          visible={showPasswordModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowPasswordModal(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>Change Password</Text>
              <TextInput
                secureTextEntry
                value={currentPassword}
                onChangeText={setCurrentPassword}
                placeholder="Current Password"
                placeholderTextColor={palette.muted}
                style={[styles.input, { backgroundColor: palette.subCard, borderColor: palette.border, color: palette.text }]}
              />
              <TextInput
                secureTextEntry
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="New Password (min 8 chars)"
                placeholderTextColor={palette.muted}
                style={[styles.input, { backgroundColor: palette.subCard, borderColor: palette.border, color: palette.text }]}
              />
              <TextInput
                secureTextEntry
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Confirm New Password"
                placeholderTextColor={palette.muted}
                style={[styles.input, { backgroundColor: palette.subCard, borderColor: palette.border, color: palette.text }]}
              />
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Pressable
                  onPress={() => setShowPasswordModal(false)}
                  style={[styles.secondaryBtn, { flex: 1, borderColor: palette.border }]}
                >
                  <Text style={{ color: palette.text, fontWeight: "700" }}>Cancel</Text>
                </Pressable>
                <Pressable
                  disabled={savingAction}
                  onPress={handlePasswordSubmit}
                  style={[styles.primaryBtn, { flex: 1, backgroundColor: palette.accent }]}
                >
                  <Text style={styles.primaryBtnText}>
                    {savingAction ? "Saving..." : "Update"}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>

        {/* Login Activity Modal */}
        <Modal
          visible={showActivityModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowActivityModal(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>Recent Login Activity</Text>
              {settings.security.devices.map((dev) => (
                <View
                  key={dev.id}
                  style={[styles.contactPill, { backgroundColor: palette.subCard, borderColor: palette.border, marginBottom: 8 }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: palette.text, fontWeight: "700", fontSize: 13 }}>
                      {dev.name}
                    </Text>
                    <Text style={{ color: palette.muted, fontSize: 11 }}>
                      {dev.platform} • {dev.current ? "Active Now" : "Recent Session"}
                    </Text>
                  </View>
                </View>
              ))}
              <Pressable
                onPress={() => setShowActivityModal(false)}
                style={[styles.primaryBtn, { backgroundColor: palette.accent, marginTop: 8 }]}
              >
                <Text style={styles.primaryBtnText}>Done</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        {/* Manage Devices Modal */}
        <Modal
          visible={showDevicesModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowDevicesModal(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>Trusted Devices</Text>
              {settings.security.devices.map((dev) => (
                <View
                  key={dev.id}
                  style={[styles.contactPill, { backgroundColor: palette.subCard, borderColor: palette.border, marginBottom: 8 }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: palette.text, fontWeight: "700", fontSize: 13 }}>
                      {dev.name}
                    </Text>
                    <Text style={{ color: palette.muted, fontSize: 11 }}>{dev.platform}</Text>
                  </View>
                  {dev.current ? (
                    <Text style={{ color: palette.successText, fontSize: 11, fontWeight: "700" }}>
                      Current
                    </Text>
                  ) : (
                    <Pressable
                      onPress={() => {
                        setSettings((prev) => ({
                          ...prev,
                          security: {
                            ...prev.security,
                            devices: prev.security.devices.filter((d) => d.id !== dev.id),
                          },
                        }));
                        void persistUpdate({ action: "REVOKE_DEVICE", deviceId: dev.id });
                      }}
                    >
                      <Text style={{ color: palette.dangerText, fontSize: 12, fontWeight: "700" }}>
                        Remove
                      </Text>
                    </Pressable>
                  )}
                </View>
              ))}
              <Pressable
                onPress={() => setShowDevicesModal(false)}
                style={[styles.primaryBtn, { backgroundColor: palette.accent, marginTop: 8 }]}
              >
                <Text style={styles.primaryBtnText}>Done</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  // 3. Notification Preferences
  if (subScreen === "notifications") {
    const alertItems: Array<{
      key: keyof SettingsStatePayload["notifications"];
      icon: string;
      title: string;
      sub: string;
    }> = [
      {
        key: "academicUpdates",
        icon: "📖",
        title: "Academic Updates",
        sub: "Homework, assignments, results",
      },
      {
        key: "feeAlerts",
        icon: "💳",
        title: "Fee & Payment Alerts",
        sub: "Due dates, payment confirmation",
      },
      {
        key: "attendanceAlerts",
        icon: "📅",
        title: "Attendance Alerts",
        sub: "Daily attendance and leave updates",
      },
      {
        key: "noticesAlerts",
        icon: "📣",
        title: "Notices & Announcements",
        sub: "School notices, circulars and events",
      },
      {
        key: "transportAlerts",
        icon: "🚌",
        title: "Transport Alerts",
        sub: "Pickup, drop and delay updates",
      },
      {
        key: "supportUpdates",
        icon: "🎧",
        title: "Support Updates",
        sub: "Request status and responses",
      },
    ];

    const toggleNotif = (key: keyof SettingsStatePayload["notifications"], val: boolean) => {
      const next = { ...settings.notifications, [key]: val };
      setSettings((prev) => ({ ...prev, notifications: next }));
      void persistUpdate({ action: "UPDATE_NOTIFICATIONS", [key]: val });
    };

    return (
      <View style={styles.container}>
        {renderSubHeader("Notification Preferences")}

        <View style={[styles.heroCard, { backgroundColor: palette.accent }]}>
          <View style={styles.heroIconWrap}>
            <Text style={{ fontSize: 24 }}>🔔</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Notifications</Text>
            <Text style={styles.heroSub}>Choose what updates you want to receive.</Text>
          </View>
        </View>

        <View style={[styles.menuCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
          {alertItems.map((item, idx) => (
            <View
              key={item.key}
              style={[
                styles.menuRow,
                idx < alertItems.length - 1 && {
                  borderBottomWidth: 1,
                  borderBottomColor: palette.border,
                },
              ]}
            >
              <View style={[styles.menuIconBox, { backgroundColor: palette.accentSoft }]}>
                <Text style={{ fontSize: 18 }}>{item.icon}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.menuTitle, { color: palette.text }]}>{item.title}</Text>
                <Text style={[styles.menuSub, { color: palette.muted }]}>{item.sub}</Text>
              </View>
              <Switch
                value={settings.notifications[item.key]}
                onValueChange={(val) => toggleNotif(item.key, val)}
                trackColor={{ false: "#94A3B8", true: palette.accent }}
              />
            </View>
          ))}
        </View>

        <Text style={[styles.sectionTitle, { color: palette.text }]}>Notification Channels</Text>
        <View style={[styles.menuCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <Pressable
            onPress={() => toggleNotif("pushChannel", !settings.notifications.pushChannel)}
            style={[styles.menuRow, { borderBottomWidth: 1, borderBottomColor: palette.border }]}
          >
            <Text style={{ fontSize: 18 }}>
              {settings.notifications.pushChannel ? "☑️" : "⬜"}
            </Text>
            <Text style={[styles.menuTitle, { color: palette.text, flex: 1 }]}>
              Push Notification (App)
            </Text>
          </Pressable>
          <Pressable
            onPress={() => toggleNotif("emailChannel", !settings.notifications.emailChannel)}
            style={styles.menuRow}
          >
            <Text style={{ fontSize: 18 }}>
              {settings.notifications.emailChannel ? "☑️" : "⬜"}
            </Text>
            <Text style={[styles.menuTitle, { color: palette.text, flex: 1 }]}>
              Email Notification
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // 4. App Preferences
  if (subScreen === "appPrefs") {
    return (
      <View style={styles.container}>
        {renderSubHeader("App Preferences")}

        <View style={[styles.heroCard, { backgroundColor: palette.accent }]}>
          <View style={styles.heroIconWrap}>
            <Text style={{ fontSize: 24 }}>🎛️</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>App Preferences</Text>
            <Text style={styles.heroSub}>Personalize your app experience.</Text>
          </View>
        </View>

        {/* Language */}
        <View style={[styles.menuCard, { backgroundColor: palette.card, borderColor: palette.border, padding: 14, gap: 10 }]}>
          <Text style={[styles.menuTitle, { color: palette.text }]}>🌐 Language</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(
              [
                { code: "en", label: "English" },
                { code: "hi", label: "हिन्दी" },
                { code: "ar", label: "العربية" },
              ] as const
            ).map((lang) => {
              const active = locale === lang.code;
              return (
                <Pressable
                  key={lang.code}
                  onPress={() => {
                    onChangeLocale(lang.code);
                    void persistUpdate({ action: "UPDATE_PREFERENCES", locale: lang.code });
                  }}
                  style={[
                    styles.segmentBtn,
                    {
                      backgroundColor: active ? palette.accent : palette.subCard,
                      borderColor: active ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? "#FFFFFF" : palette.text,
                      fontWeight: "700",
                      fontSize: 12,
                    }}
                  >
                    {lang.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Theme */}
        <View style={[styles.menuCard, { backgroundColor: palette.card, borderColor: palette.border, padding: 14, gap: 8 }]}>
          <Text style={[styles.menuTitle, { color: palette.text }]}>🌙 Theme</Text>
          {(
            [
              { id: "light", label: "☀️ Light" },
              { id: "dark", label: "🌙 Dark" },
              { id: "system", label: "🖥️ System Default" },
            ] as const
          ).map((opt) => {
            const active = themeMode === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => {
                  onChangeThemeMode(opt.id);
                  void persistUpdate({ action: "UPDATE_PREFERENCES", themeMode: opt.id });
                }}
                style={[
                  styles.radioRow,
                  {
                    backgroundColor: active ? palette.accentSoft : palette.subCard,
                    borderColor: active ? palette.accent : palette.border,
                  },
                ]}
              >
                <Text style={{ color: palette.text, fontWeight: "700", fontSize: 13 }}>
                  {opt.label}
                </Text>
                <Text style={{ color: palette.accentText, fontSize: 16 }}>
                  {active ? "◉" : "○"}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Font Size */}
        <View style={[styles.menuCard, { backgroundColor: palette.card, borderColor: palette.border, padding: 14, gap: 10 }]}>
          <Text style={[styles.menuTitle, { color: palette.text }]}>🔤 Font Size</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(
              [
                { id: "small", label: "A Small" },
                { id: "medium", label: "A Medium" },
                { id: "large", label: "A Large" },
              ] as const
            ).map((sz) => {
              const active = fontSize === sz.id;
              return (
                <Pressable
                  key={sz.id}
                  onPress={() => {
                    onChangeFontSize(sz.id);
                    void persistUpdate({ action: "UPDATE_PREFERENCES", fontSize: sz.id });
                  }}
                  style={[
                    styles.segmentBtn,
                    {
                      backgroundColor: active ? palette.accent : palette.subCard,
                      borderColor: active ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? "#FFFFFF" : palette.text,
                      fontWeight: "700",
                      fontSize: 12,
                    }}
                  >
                    {sz.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Data Usage */}
        <View style={[styles.menuCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <View style={[styles.menuRow, { borderBottomWidth: 1, borderBottomColor: palette.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.menuTitle, { color: palette.text }]}>
                Auto-play videos on Wi-Fi only
              </Text>
            </View>
            <Switch
              value={settings.preferences.wifiOnlyVideo}
              onValueChange={(val) => {
                setSettings((prev) => ({
                  ...prev,
                  preferences: { ...prev.preferences, wifiOnlyVideo: val },
                }));
                void persistUpdate({ action: "UPDATE_PREFERENCES", wifiOnlyVideo: val });
              }}
              trackColor={{ false: "#94A3B8", true: palette.accent }}
            />
          </View>
          <View style={styles.menuRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.menuTitle, { color: palette.text }]}>
                Download over mobile data
              </Text>
            </View>
            <Switch
              value={settings.preferences.downloadOverMobileData}
              onValueChange={(val) => {
                setSettings((prev) => ({
                  ...prev,
                  preferences: { ...prev.preferences, downloadOverMobileData: val },
                }));
                void persistUpdate({
                  action: "UPDATE_PREFERENCES",
                  downloadOverMobileData: val,
                });
              }}
              trackColor={{ false: "#94A3B8", true: palette.accent }}
            />
          </View>
        </View>
      </View>
    );
  }

  // 5. My Profile & Privacy (Stitch Parent / Student / Teacher Profile)
  const isParentAccount = session.user.role.toUpperCase() === "PARENT";
  const isTeacherAccount = ["TEACHER", "STAFF", "PRINCIPAL", "ACCOUNTANT", "SCHOOL_ADMIN"].includes(
    session.user.role.toUpperCase(),
  );
  const teacherProfile = teacherData?.teacher;
  const teacherAssignments = teacherData?.classAssignments ?? [];
  const classTeacherAssignment = teacherAssignments.find((a) => a.isClassTeacher);
  const linkedChildren = parentData?.children ?? [];
  const heroDisplayName = isTeacherAccount
    ? teacherProfile?.fullName || displayName
    : displayName;
  const profileIdLabel = isTeacherAccount
    ? `ID: ${teacherProfile?.employeeCode || session.user.id.slice(0, 10).toUpperCase()}`
    : child?.admissionNumber
      ? `ID: ${child.admissionNumber}`
      : `ID: ${session.user.id.slice(0, 10).toUpperCase()}`;

  return (
    <View style={styles.container}>
      {renderSubHeader("My Profile")}

      {/* Glowing Gradient Identity Hero Card */}
      <LinearGradient
        colors={STITCH_GRADIENTS.cta}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.stitchProfileHero}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
          <View style={{ position: "relative" }}>
            <View style={styles.stitchProfileAvatar}>
              <Text style={{ color: "#FFFFFF", fontSize: 24, fontWeight: "800" }}>
                {heroDisplayName.slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setEditName(heroDisplayName);
                setEditPhone(displayPhone);
                setEditEmail(displayEmail);
                setShowEditProfileModal(true);
              }}
              style={styles.stitchCameraBadge}
              accessibilityLabel="Update profile photo"
            >
              <MaterialIcons
                name="photo-camera"
                size={15}
                color={STITCH_COLORS.gradientStart}
              />
            </Pressable>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: "#FFFFFF", fontSize: 18, fontWeight: "800" }}>
              {heroDisplayName}
            </Text>
            <Text style={{ color: "rgba(255, 255, 255, 0.95)", fontSize: 12.5 }}>
              {isTeacherAccount
                ? `${teacherProfile?.designation || session.user.role}${
                    teacherProfile?.department ? ` · ${teacherProfile.department}` : ""
                  }`
                : isParentAccount
                  ? `Parent • ${linkedChildren.length} ${linkedChildren.length === 1 ? "Child" : "Children"}`
                  : child
                    ? `${child.grade} – Section ${child.section}`
                    : `${session.user.role} • ${session.school.name}`}
            </Text>
            <Text style={{ color: "rgba(255, 255, 255, 0.9)", fontSize: 11.5 }}>
              {profileIdLabel}
            </Text>
          </View>
        </View>

        <View style={styles.stitchHeroPillBar}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <MaterialIcons name="verified" size={18} color={STITCH_COLORS.neonCyan} />
            <Text style={styles.stitchHeroPillText}>
              {isTeacherAccount
                ? classTeacherAssignment
                  ? `Class Teacher: ${classTeacherAssignment.className}${
                      classTeacherAssignment.sectionName
                        ? `-${classTeacherAssignment.sectionName}`
                        : ""
                    }`
                  : `Dept: ${teacherProfile?.department || "Faculty"}`
                : isParentAccount
                  ? "Verified Guardian"
                  : "Verified Account"}
            </Text>
          </View>
          <Text style={styles.stitchHeroPillText}>
            {isTeacherAccount
              ? `${teacherProfile?.weeklyLoadPeriods ?? 0} Periods/Wk`
              : isParentAccount
                ? `${linkedChildren.length} Linked ${linkedChildren.length === 1 ? "Ward" : "Wards"}`
                : session.entitlements.planName}
          </Text>
        </View>
      </LinearGradient>

      {/* Apple-style Segmented Control */}
      <LinearGradient
        colors={STITCH_GRADIENTS.pastelCard}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.stitchSegmentedTrack}
      >
        {(
          [
            { id: "personal", label: "Personal" },
            { id: "academic", label: isParentAccount ? "Children" : "Academic" },
            { id: "documents", label: "Documents" },
          ] as const
        ).map((tab) => {
          const active = profileTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setProfileTab(tab.id)}
              style={[
                styles.stitchSegmentedPill,
                active && styles.stitchSegmentedPillActive,
              ]}
            >
              <Text
                style={{
                  color: active ? STITCH_COLORS.gradientStart : "#334155",
                  fontSize: 12,
                  fontWeight: "700",
                }}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </LinearGradient>

      {/* Segmented Panel */}
      <LinearGradient
        colors={STITCH_GRADIENTS.pastelCard}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.stitchInfoCard}
      >
        {profileTab === "personal" ? (
          <View>
            {(
              isTeacherAccount
                ? ([
                    { icon: "person" as const, label: "Full Name", value: heroDisplayName },
                    {
                      icon: "school" as const,
                      label: "Department",
                      value: teacherProfile?.department || "General",
                    },
                    {
                      icon: "workspace-premium" as const,
                      label: "Designation",
                      value: teacherProfile?.designation || session.user.role,
                    },
                    {
                      icon: "call" as const,
                      label: "Mobile Number",
                      value: teacherProfile?.phone || displayPhone,
                    },
                    {
                      icon: "mail" as const,
                      label: "Email Address",
                      value: teacherProfile?.email || displayEmail,
                    },
                    { icon: "location-on" as const, label: "School", value: session.school.name },
                  ] as const)
                : ([
                    { icon: "person" as const, label: "Full Name", value: displayName },
                    {
                      icon: "family-restroom" as const,
                      label: isParentAccount ? "Relation" : "Role",
                      value: isParentAccount ? "Parent / Guardian" : session.user.role,
                    },
                    { icon: "call" as const, label: "Mobile Number", value: displayPhone },
                    { icon: "mail" as const, label: "Email Address", value: displayEmail },
                    { icon: "location-on" as const, label: "School", value: session.school.name },
                  ] as const)
            ).map((row, idx, arr) => (
              <View
                key={row.label}
                style={[
                  styles.stitchInfoRow,
                  idx < arr.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: "rgba(148, 163, 184, 0.4)",
                  },
                ]}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <MaterialIcons
                    name={row.icon}
                    size={20}
                    color={STITCH_COLORS.gradientStart}
                  />
                  <Text style={{ color: "#334155", fontSize: 12.5 }}>{row.label}</Text>
                </View>
                <Text
                  style={{
                    color: "#0F172A",
                    fontSize: 12.5,
                    fontWeight: "700",
                    maxWidth: "55%",
                    textAlign: "right",
                  }}
                  numberOfLines={1}
                >
                  {row.value}
                </Text>
              </View>
            ))}
          </View>
        ) : profileTab === "academic" ? (
          <View style={{ gap: 10 }}>
            {isTeacherAccount ? (
              <>
                <View style={styles.stitchInfoRow}>
                  <Text style={{ color: "#334155", fontSize: 12.5 }}>Assigned Classes</Text>
                  <Text
                    style={{
                      color: "#0F172A",
                      fontSize: 12.5,
                      fontWeight: "700",
                      maxWidth: "55%",
                      textAlign: "right",
                    }}
                    numberOfLines={1}
                  >
                    {teacherAssignments.length > 0
                      ? teacherAssignments
                          .map((a) => `${a.className}${a.sectionName ? `-${a.sectionName}` : ""}`)
                          .join(", ")
                      : "Unassigned"}
                  </Text>
                </View>
                <View style={styles.stitchInfoRow}>
                  <Text style={{ color: "#334155", fontSize: 12.5 }}>Class Teacher</Text>
                  <Text style={{ color: "#0F172A", fontSize: 12.5, fontWeight: "700" }}>
                    {classTeacherAssignment
                      ? `${classTeacherAssignment.className}${
                          classTeacherAssignment.sectionName
                            ? ` – Sec ${classTeacherAssignment.sectionName}`
                            : ""
                        }`
                      : "—"}
                  </Text>
                </View>
                <View style={styles.stitchInfoRow}>
                  <Text style={{ color: "#334155", fontSize: 12.5 }}>Weekly Load</Text>
                  <Text
                    style={{
                      color: STITCH_COLORS.emeraldAccent,
                      fontSize: 12.5,
                      fontWeight: "700",
                    }}
                  >
                    {teacherProfile?.weeklyLoadPeriods ?? 0} Periods
                  </Text>
                </View>
              </>
            ) : isParentAccount && linkedChildren.length > 0 ? (
              linkedChildren.map((c) => (
                <View key={c.studentId} style={styles.stitchInfoRow}>
                  <Text style={{ color: "#334155", fontSize: 12.5 }}>{c.studentName}</Text>
                  <Text style={{ color: "#0F172A", fontSize: 12.5, fontWeight: "700" }}>
                    {c.grade} – Sec {c.section}
                  </Text>
                </View>
              ))
            ) : (
              <>
                <View style={styles.stitchInfoRow}>
                  <Text style={{ color: "#334155", fontSize: 12.5 }}>Class</Text>
                  <Text style={{ color: "#0F172A", fontSize: 12.5, fontWeight: "700" }}>
                    {child ? `${child.grade} – ${child.section}` : session.user.role}
                  </Text>
                </View>
                <View style={styles.stitchInfoRow}>
                  <Text style={{ color: "#334155", fontSize: 12.5 }}>Roll No.</Text>
                  <Text style={{ color: "#0F172A", fontSize: 12.5, fontWeight: "700" }}>
                    {child?.rollNumber || "—"}
                  </Text>
                </View>
              </>
            )}
            <View style={styles.stitchInfoRow}>
              <Text style={{ color: "#334155", fontSize: 12.5 }}>Plan</Text>
              <Text style={{ color: STITCH_COLORS.emeraldAccent, fontSize: 12.5, fontWeight: "700" }}>
                {session.entitlements.planName}
              </Text>
            </View>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <View style={styles.stitchInfoRow}>
              <Text style={{ color: "#0F172A", fontSize: 12.5, fontWeight: "700" }}>
                {isTeacherAccount
                  ? "Teaching License.pdf"
                  : isParentAccount
                    ? "Guardian ID Proof.pdf"
                    : "Student ID Card.pdf"}
              </Text>
              <Text style={{ color: STITCH_COLORS.emeraldAccent, fontSize: 12, fontWeight: "700" }}>
                Verified
              </Text>
            </View>
            <View style={styles.stitchInfoRow}>
              <Text style={{ color: "#0F172A", fontSize: 12.5, fontWeight: "700" }}>
                {isTeacherAccount ? "Degree Certificate.pdf" : "Address Proof.pdf"}
              </Text>
              <Text style={{ color: STITCH_COLORS.emeraldAccent, fontSize: 12, fontWeight: "700" }}>
                Verified
              </Text>
            </View>
          </View>
        )}
      </LinearGradient>

      {/* 4-Column Quick Profile Actions */}
      <View style={styles.stitchQuickActionsGrid}>
        {(
          isTeacherAccount
            ? ([
                {
                  key: "idcard",
                  icon: "badge" as const,
                  color: STITCH_COLORS.gradientStart,
                  label: "ID Card",
                  onPress: () => onNavigateTeacher?.("classes"),
                },
                {
                  key: "timetable",
                  icon: "calendar-today" as const,
                  color: STITCH_COLORS.skyAccent,
                  label: "Timetable",
                  onPress: () => onNavigateTeacher?.("timetable"),
                },
                {
                  key: "payslips",
                  icon: "receipt-long" as const,
                  color: STITCH_COLORS.emeraldAccent,
                  label: "Payslips",
                  onPress: () => onNavigateTeacher?.("tasks"),
                },
                {
                  key: "support",
                  icon: "support-agent" as const,
                  color: STITCH_COLORS.roseAccent,
                  label: "Support",
                  onPress: () => onNavigateTeacher?.("tasks"),
                },
              ] as const)
            : ([
                {
                  key: "idcard",
                  icon: "badge" as const,
                  color: STITCH_COLORS.gradientStart,
                  label: "ID Card",
                  onPress: () => onNavigate?.("child360"),
                },
                {
                  key: "children",
                  icon: "group" as const,
                  color: STITCH_COLORS.skyAccent,
                  label: isParentAccount ? "Children" : "Academics",
                  onPress: () => onNavigate?.(isParentAccount ? "children" : "academics"),
                },
                {
                  key: "receipts",
                  icon: "receipt-long" as const,
                  color: STITCH_COLORS.emeraldAccent,
                  label: "Receipts",
                  onPress: () => onNavigate?.("fees"),
                },
                {
                  key: "support",
                  icon: "support-agent" as const,
                  color: STITCH_COLORS.roseAccent,
                  label: "Support",
                  onPress: () => onNavigate?.("support"),
                },
              ] as const)
        ).map((item) => (
          <Pressable key={item.key} onPress={item.onPress} style={{ flex: 1 }}>
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.stitchQuickActionTile}
            >
              <MaterialIcons name={item.icon} size={26} color={item.color} />
              <Text style={styles.stitchQuickActionLabel} numberOfLines={1}>
                {item.label}
              </Text>
            </LinearGradient>
          </Pressable>
        ))}
      </View>

      {/* Profile & Privacy Actions */}
      <View style={[styles.menuCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <Pressable
          onPress={() => {
            setEditName(displayName);
            setEditPhone(displayPhone);
            setEditEmail(displayEmail);
            setShowEditProfileModal(true);
          }}
          style={[styles.menuRow, { borderBottomWidth: 1, borderBottomColor: palette.border }]}
        >
          <View style={[styles.menuIconBox, { backgroundColor: palette.accentSoft }]}>
            <Text style={{ fontSize: 18 }}>✏️</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.menuTitle, { color: palette.text }]}>Edit Profile</Text>
            <Text style={[styles.menuSub, { color: palette.muted }]}>Update your personal details</Text>
          </View>
          <Text style={{ color: palette.muted, fontSize: 18 }}>›</Text>
        </Pressable>

        <Pressable
          onPress={() => setShowPrivacyModal(true)}
          style={[styles.menuRow, { borderBottomWidth: 1, borderBottomColor: palette.border }]}
        >
          <View style={[styles.menuIconBox, { backgroundColor: palette.accentSoft }]}>
            <Text style={{ fontSize: 18 }}>🔒</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.menuTitle, { color: palette.text }]}>Privacy Settings</Text>
            <Text style={[styles.menuSub, { color: palette.muted }]}>
              Manage your data and visibility
            </Text>
          </View>
          <Text style={{ color: palette.muted, fontSize: 18 }}>›</Text>
        </Pressable>

        <Pressable
          onPress={() => setShowDataUsageModal(true)}
          style={[styles.menuRow, { borderBottomWidth: 1, borderBottomColor: palette.border }]}
        >
          <View style={[styles.menuIconBox, { backgroundColor: palette.accentSoft }]}>
            <Text style={{ fontSize: 18 }}>🗄️</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.menuTitle, { color: palette.text }]}>Data & Usage</Text>
            <Text style={[styles.menuSub, { color: palette.muted }]}>See how your data is used</Text>
          </View>
          <Text style={{ color: palette.muted, fontSize: 18 }}>›</Text>
        </Pressable>

        <Pressable onPress={handleExportData} style={styles.menuRow}>
          <View style={[styles.menuIconBox, { backgroundColor: palette.accentSoft }]}>
            <Text style={{ fontSize: 18 }}>⬇️</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.menuTitle, { color: palette.text }]}>Download My Data</Text>
            <Text style={[styles.menuSub, { color: palette.muted }]}>Get a copy of your account data</Text>
          </View>
          <Text style={{ color: palette.muted, fontSize: 18 }}>›</Text>
        </Pressable>
      </View>

      {/* Logout Button */}
      <Pressable
        onPress={onSignOut}
        style={[styles.logoutCard, { backgroundColor: palette.dangerBg, borderColor: palette.border }]}
      >
        <Text style={{ fontSize: 18 }}>🚪</Text>
        <View style={{ flex: 1 }}>
          <Text style={{ color: palette.dangerText, fontSize: 14, fontWeight: "800" }}>Logout</Text>
          <Text style={{ color: palette.dangerText, fontSize: 12, opacity: 0.85 }}>
            Sign out from your account
          </Text>
        </View>
        <Text style={{ color: palette.dangerText, fontSize: 18 }}>›</Text>
      </Pressable>

      <Text style={{ color: palette.muted, fontSize: 11, textAlign: "center", marginTop: 4 }}>
        ScholoNix Student App · Version 1.0.0
      </Text>

      {/* Edit Profile Modal */}
      <Modal
        visible={showEditProfileModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowEditProfileModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>Edit Profile</Text>
            <TextInput
              value={editName}
              onChangeText={setEditName}
              placeholder="Full Name"
              placeholderTextColor={palette.muted}
              style={[styles.input, { backgroundColor: palette.subCard, borderColor: palette.border, color: palette.text }]}
            />
            <TextInput
              value={editPhone}
              onChangeText={setEditPhone}
              placeholder="Mobile Number"
              placeholderTextColor={palette.muted}
              style={[styles.input, { backgroundColor: palette.subCard, borderColor: palette.border, color: palette.text }]}
            />
            <TextInput
              value={editEmail}
              onChangeText={setEditEmail}
              placeholder="Email Address"
              placeholderTextColor={palette.muted}
              style={[styles.input, { backgroundColor: palette.subCard, borderColor: palette.border, color: palette.text }]}
            />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pressable
                onPress={() => setShowEditProfileModal(false)}
                style={[styles.secondaryBtn, { flex: 1, borderColor: palette.border }]}
              >
                <Text style={{ color: palette.text, fontWeight: "700" }}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={savingAction}
                onPress={handleSaveProfile}
                style={[styles.primaryBtn, { flex: 1, backgroundColor: palette.accent }]}
              >
                <Text style={styles.primaryBtnText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Privacy Settings Modal */}
      <Modal
        visible={showPrivacyModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPrivacyModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>Privacy Settings</Text>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <Text style={{ color: palette.text, fontSize: 13, fontWeight: "600" }}>
                Allow School Analytics
              </Text>
              <Switch
                value={settings.privacy.analyticsOptIn}
                onValueChange={(val) => {
                  setSettings((prev) => ({
                    ...prev,
                    privacy: { ...prev.privacy, analyticsOptIn: val },
                  }));
                  void persistUpdate({ action: "UPDATE_PRIVACY", analyticsOptIn: val });
                }}
                trackColor={{ false: "#94A3B8", true: palette.accent }}
              />
            </View>
            <Pressable
              onPress={() => setShowPrivacyModal(false)}
              style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
            >
              <Text style={styles.primaryBtnText}>Done</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Data & Usage Modal */}
      <Modal
        visible={showDataUsageModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDataUsageModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>Data & Usage</Text>
            <Text style={{ color: palette.muted, fontSize: 13, lineHeight: 20 }}>
              • Profile & Academic records are strictly isolated to {session.school.name}.{"\n"}
              • Wi-Fi only video playback: {settings.preferences.wifiOnlyVideo ? "Enabled" : "Disabled"}{"\n"}
              • Mobile data downloads: {settings.preferences.downloadOverMobileData ? "Enabled" : "Disabled"}
            </Text>
            <Pressable
              onPress={() => setShowDataUsageModal(false)}
              style={[styles.primaryBtn, { backgroundColor: palette.accent, marginTop: 12 }]}
            >
              <Text style={styles.primaryBtnText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Export Data Modal */}
      <Modal
        visible={exportPreview !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setExportPreview(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: palette.card, borderColor: palette.border, maxHeight: "75%" }]}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>Your Account Data Copy</Text>
            <ScrollView style={{ maxHeight: 260, backgroundColor: palette.subCard, borderRadius: 10, padding: 10 }}>
              <Text style={{ color: palette.text, fontSize: 11, fontFamily: "monospace" }}>
                {exportPreview}
              </Text>
            </ScrollView>
            <Pressable
              onPress={() => setExportPreview(null)}
              style={[styles.primaryBtn, { backgroundColor: palette.accent, marginTop: 12 }]}
            >
              <Text style={styles.primaryBtnText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12, paddingBottom: 16 },
  heroCard: {
    borderRadius: 18,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  heroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 17, fontWeight: "800" },
  heroSub: { color: "rgba(255,255,255,0.9)", fontSize: 12, marginTop: 2 },
  menuCard: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
  },
  menuIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  menuTitle: { fontSize: 14, fontWeight: "700" },
  menuSub: { fontSize: 12, marginTop: 1 },
  subHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  subHeaderTitle: { fontSize: 16, fontWeight: "800" },
  sectionTitle: { fontSize: 14, fontWeight: "800", marginTop: 4 },
  contactPill: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  verifiedBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  segmentBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 9,
    alignItems: "center",
  },
  radioRow: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  avatarCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  logoutCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "center",
    padding: 16,
  },
  modalCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  modalTitle: { fontSize: 17, fontWeight: "800", marginBottom: 12 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 10,
  },
  primaryBtn: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  secondaryBtn: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  stitchProfileHero: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.5)",
    padding: 16,
    gap: 12,
    boxShadow: "0px 10px 24px rgba(15, 12, 41, 0.25)",
    elevation: 6,
  },
  stitchProfileAvatar: {
    width: 64,
    height: 64,
    borderRadius: 9999,
    borderWidth: 2,
    borderColor: STITCH_COLORS.neonCyan,
    backgroundColor: "rgba(255, 255, 255, 0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchCameraBadge: {
    position: "absolute",
    bottom: -2,
    right: -2,
    width: 26,
    height: 26,
    borderRadius: 9999,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchHeroPillBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderRadius: 9999,
    backgroundColor: "rgba(15, 12, 41, 0.35)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.2)",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  stitchHeroPillText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
  stitchSegmentedTrack: {
    flexDirection: "row",
    borderRadius: 9999,
    padding: 4,
    gap: 4,
  },
  stitchSegmentedPill: {
    flex: 1,
    borderRadius: 9999,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: "center",
  },
  stitchSegmentedPillActive: {
    backgroundColor: "#FFFFFF",
  },
  stitchInfoCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.4)",
    padding: 14,
  },
  stitchInfoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
  },
  stitchQuickActionsGrid: {
    flexDirection: "row",
    gap: 8,
  },
  stitchQuickActionTile: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.4)",
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  stitchQuickActionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#0F172A",
  },
});
