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
import { StudentAvatar } from "./student-avatar";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import { STITCH_COLORS, STITCH_GRADIENTS } from "../theme/stitch-theme";
import { useHardwareBack } from "../services/back-navigation";
import { requestMediaLibraryPermission } from "../services/permissions";
import type {
  MobileLocale,
  MobileParentDashboardData,
  MobileSessionPayload,
  MobileTeacherDashboardData,
} from "@scholonix/mobile-shared";
import type { ParentMobileScreen } from "./parent-views";
import type { TeacherMobileScreen } from "./teacher-views";

export type SettingsSubScreen =
  "hub" | "security" | "notifications" | "appPrefs" | "profilePrivacy";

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
  apiBaseUrl?: string;
  onUpdatePhoto?: (payload: {
    studentId?: string;
    fileName: string;
    mimeType: string;
    contentBase64: string;
  }) => Promise<{ success: boolean; photoUrl: string }>;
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
  apiBaseUrl = "https://www.scholonix.com",
  onUpdatePhoto,
}: SettingsWorkflowViewProps) {
  const [subScreen, setSubScreen] = useState<SettingsSubScreen>("hub");
  useHardwareBack(() => {
    if (subScreen !== "hub") {
      setSubScreen("hub");
      return true;
    }
    return false;
  });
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
  const [localPhotoUrl, setLocalPhotoUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const handlePickAndUploadPhoto = async () => {
    if (!onUpdatePhoto || isTeacherAccount) {
      setEditName(heroDisplayName);
      setEditPhone(displayPhone);
      setEditEmail(displayEmail);
      setShowEditProfileModal(true);
      return;
    }
    try {
      const granted = await requestMediaLibraryPermission();
      if (!granted) return;
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.75,
        base64: true,
      });
      if (picked.canceled || !picked.assets?.[0]) return;
      const asset = picked.assets[0];
      if (!asset.base64) {
        Alert.alert("Upload Failed", "Could not read selected image.");
        return;
      }
      setUploadingPhoto(true);
      const ext = asset.mimeType?.includes("png") ? "png" : "jpg";
      const res = await onUpdatePhoto({
        studentId: child?.id,
        fileName: asset.fileName || `student-avatar.${ext}`,
        mimeType: asset.mimeType || (ext === "png" ? "image/png" : "image/jpeg"),
        contentBase64: asset.base64,
      });
      if (res?.photoUrl) {
        setLocalPhotoUrl(res.photoUrl);
      }
      Alert.alert("Photo Updated", "Your profile picture has been updated.");
    } catch (err) {
      Alert.alert(
        "Upload Failed",
        err instanceof Error ? err.message : "Could not update profile picture.",
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  // Form states
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingAction, setSavingAction] = useState(false);

  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");

  const [profileTab, setProfileTab] = useState<"personal" | "academic" | "documents">(
    "personal",
  );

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
      Alert.alert(
        "Export Failed",
        err instanceof Error ? err.message : "Could not export data.",
      );
    } finally {
      setSavingAction(false);
    }
  };

  // 1. Settings Hub (Stitch Gradient Design)
  if (subScreen === "hub") {
    const menuItems: Array<{
      icon: keyof typeof MaterialIcons.glyphMap;
      title: string;
      sub: string;
      onPress: () => void;
    }> = [
      {
        icon: "person",
        title: "My Profile",
        sub: "View and update your details",
        onPress: () => setSubScreen("profilePrivacy"),
      },
      ...(session.user.role === "PARENT"
        ? [
            {
              icon: "groups" as const,
              title: "Linked Children",
              sub: `Manage linked children (${parentData?.children.length ?? 0})`,
              onPress: () => onNavigate?.("children"),
            },
          ]
        : []),
      {
        icon: "verified-user",
        title: "Account & Security",
        sub: "Password, 2FA and login activity",
        onPress: () => setSubScreen("security"),
      },
      {
        icon: "notifications",
        title: "Notifications",
        sub: "Manage alerts and updates",
        onPress: () => setSubScreen("notifications"),
      },
      {
        icon: "tune",
        title: "App Preferences",
        sub: "Language, theme and more",
        onPress: () => setSubScreen("appPrefs"),
      },
      {
        icon: "lock",
        title: "Privacy & Data",
        sub: "Control your data and visibility",
        onPress: () => setSubScreen("profilePrivacy"),
      },
      {
        icon: "help",
        title: "Help & Support",
        sub: "Get help or raise a request",
        onPress: () => onNavigate?.("support"),
      },
      {
        icon: "info",
        title: "About ScholoNix",
        sub: "App version and legal info",
        onPress: () => setShowAboutModal(true),
      },
    ];

    return (
      <View style={styles.container}>
        {/* Glowing Gradient Settings Hero Banner */}
        <LinearGradient
          colors={STITCH_GRADIENTS.cta}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            borderRadius: 18,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.5)",
            padding: 16,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
          }}
        >
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              backgroundColor: "rgba(15, 12, 41, 0.3)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialIcons name="settings" size={30} color={STITCH_COLORS.neonCyan} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.heroTitle}>Settings</Text>
            <Text style={styles.heroSub}>
              Manage your account, security, notifications and app preferences.
            </Text>
          </View>
        </LinearGradient>

        {loading && (
          <View style={{ gap: 8 }}>
            <MobileSkeletonBox isDark={isDark} height={44} borderRadius={12} />
            <MobileSkeletonBox isDark={isDark} height={44} borderRadius={12} />
          </View>
        )}

        {/* Settings Menu List */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 20,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            overflow: "hidden",
          }}
        >
          {menuItems.map((item, idx) => (
            <Pressable
              key={item.title}
              onPress={item.onPress}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 14,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                borderTopWidth: idx > 0 ? 1 : 0,
                borderTopColor: "rgba(148, 163, 184, 0.4)",
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  flex: 1,
                  minWidth: 0,
                }}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 12,
                    backgroundColor: "rgba(255, 255, 255, 0.72)",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <MaterialIcons
                    name={item.icon}
                    size={22}
                    color={STITCH_COLORS.gradientStart}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                  <Text
                    style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}
                    numberOfLines={1}
                  >
                    {item.title}
                  </Text>
                  <Text style={{ fontSize: 12, color: "#334155" }} numberOfLines={1}>
                    {item.sub}
                  </Text>
                </View>
              </View>
              <MaterialIcons name="chevron-right" size={22} color="#334155" />
            </Pressable>
          ))}
        </LinearGradient>

        {/* Account Overview */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 16,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            padding: 14,
            gap: 8,
          }}
        >
          <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>
            Account Overview
          </Text>
          {session.user.role === "PARENT" ? (
            <Pressable
              onPress={() => onNavigate?.("children")}
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Text style={{ color: "#334155", fontSize: 13 }}>Linked Children</Text>
              <Text
                style={{
                  color: "#0F172A",
                  fontWeight: "700",
                  fontSize: 13,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {parentData?.children.length ?? 0} ›
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => setSubScreen("security")}
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Text style={{ color: "#334155", fontSize: 13 }}>Active Sessions</Text>
            <Text
              style={{
                color: "#0F172A",
                fontWeight: "700",
                fontSize: 13,
                fontVariant: ["tabular-nums"],
              }}
            >
              {settings.security.devices.length} ›
            </Text>
          </Pressable>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Text style={{ color: "#334155", fontSize: 13 }}>Workspace</Text>
            <Text style={{ color: "#0F172A", fontWeight: "700", fontSize: 12 }}>
              {session.school.name}
            </Text>
          </View>
        </LinearGradient>

        {/* Log Out */}
        <Pressable
          onPress={onSignOut}
          style={{
            borderRadius: 16,
            backgroundColor: STITCH_COLORS.roseContainer,
            borderWidth: 1,
            borderColor: "rgba(190, 18, 60, 0.25)",
            padding: 14,
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
          }}
        >
          <MaterialIcons name="logout" size={20} color={STITCH_COLORS.roseAccent} />
          <Text
            style={{
              color: STITCH_COLORS.roseAccent,
              fontSize: 14,
              fontWeight: "700",
              flex: 1,
            }}
          >
            Log Out
          </Text>
          <MaterialIcons
            name="chevron-right"
            size={20}
            color={STITCH_COLORS.roseAccent}
          />
        </Pressable>

        <Modal
          visible={showAboutModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowAboutModal(false)}
        >
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.modalCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                About ScholoNix
              </Text>
              <Text style={{ color: palette.muted, fontSize: 13, lineHeight: 20 }}>
                ScholoNix Campus App · Version 1.0.0{"\n"}
                Workspace: {session.school.name}
                {["PLATFORM_SUPER_ADMIN", "SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL"].includes(
                  (session.user.role || "").toUpperCase(),
                )
                  ? ` (${session.entitlements.planName})`
                  : ""}
                {"\n\n"}
                Tenant-isolated student, parent, and teacher companion portal with
                real-time academic, fee, transport, and helpdesk sync.
              </Text>
              <Pressable
                onPress={() => setShowAboutModal(false)}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: palette.accent, marginTop: 14 },
                ]}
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
        {/* Contextual Header */}
        <View
          style={{ alignItems: "center", justifyContent: "center", paddingVertical: 4 }}
        >
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>
            Account &amp; Security
          </Text>
        </View>

        {/* Glowing Gradient Security Hero Banner */}
        <LinearGradient
          colors={STITCH_GRADIENTS.cta}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            borderRadius: 18,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.5)",
            padding: 14,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
          }}
        >
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              backgroundColor: "rgba(15, 12, 41, 0.3)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialIcons
              name="verified-user"
              size={28}
              color={STITCH_COLORS.neonCyan}
            />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.heroTitle}>Keep Your Account Secure</Text>
            <Text style={styles.heroSub}>
              Manage your password, verification and login activity.
            </Text>
          </View>
        </LinearGradient>

        {/* Security Controls Card */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 20,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            overflow: "hidden",
          }}
        >
          {/* Change Password */}
          <Pressable
            onPress={() => setShowPasswordModal(true)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 14,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                flex: 1,
                minWidth: 0,
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  backgroundColor: "rgba(255, 255, 255, 0.72)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <MaterialIcons
                  name="vpn-key"
                  size={20}
                  color={STITCH_COLORS.gradientStart}
                />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>
                  Change Password
                </Text>
                <Text style={{ fontSize: 12, color: "#334155" }}>
                  Update your account password
                </Text>
              </View>
            </View>
            <MaterialIcons name="chevron-right" size={22} color="#334155" />
          </Pressable>

          {/* Two-Factor Authentication */}
          <View
            style={{
              paddingHorizontal: 14,
              paddingVertical: 14,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              borderTopWidth: 1,
              borderTopColor: "rgba(148, 163, 184, 0.4)",
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                flex: 1,
                minWidth: 0,
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  backgroundColor: "rgba(255, 255, 255, 0.72)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <MaterialIcons
                  name="security"
                  size={20}
                  color={STITCH_COLORS.gradientStart}
                />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>
                  Two-Factor Authentication
                </Text>
                <Text style={{ fontSize: 12, color: "#334155" }}>
                  Add an extra layer of security
                </Text>
              </View>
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
              trackColor={{ false: "#94A3B8", true: STITCH_COLORS.gradientStart }}
            />
          </View>

          {/* Linked Contact Details */}
          <View
            style={{
              paddingHorizontal: 14,
              paddingVertical: 14,
              gap: 10,
              borderTopWidth: 1,
              borderTopColor: "rgba(148, 163, 184, 0.4)",
            }}
          >
            <Pressable
              onPress={() => setSubScreen("profilePrivacy")}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  flex: 1,
                  minWidth: 0,
                }}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 12,
                    backgroundColor: "rgba(255, 255, 255, 0.72)",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <MaterialIcons
                    name="contact-phone"
                    size={20}
                    color={STITCH_COLORS.gradientStart}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>
                    Linked Contact Details
                  </Text>
                  <Text style={{ fontSize: 12, color: "#334155" }}>
                    Manage your email and mobile number
                  </Text>
                </View>
              </View>
              <MaterialIcons name="chevron-right" size={22} color="#334155" />
            </Pressable>

            <View
              style={{
                borderRadius: 12,
                backgroundColor: "rgba(255, 255, 255, 0.78)",
                borderWidth: 1,
                borderColor: "rgba(148, 163, 184, 0.4)",
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    flex: 1,
                    minWidth: 0,
                  }}
                >
                  <MaterialIcons
                    name="mail"
                    size={18}
                    color={STITCH_COLORS.gradientStart}
                  />
                  <Text
                    style={{ fontSize: 12, color: "#0F172A", flex: 1 }}
                    numberOfLines={1}
                  >
                    {displayEmail}
                  </Text>
                </View>
                <View
                  style={{
                    borderRadius: 999,
                    backgroundColor: STITCH_COLORS.emeraldContainer,
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 10,
                      fontWeight: "700",
                      color: STITCH_COLORS.emeraldAccent,
                    }}
                  >
                    Verified
                  </Text>
                </View>
              </View>

              <View
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  borderTopWidth: 1,
                  borderTopColor: "rgba(148, 163, 184, 0.3)",
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    flex: 1,
                    minWidth: 0,
                  }}
                >
                  <MaterialIcons
                    name="call"
                    size={18}
                    color={STITCH_COLORS.gradientStart}
                  />
                  <Text
                    style={{
                      fontSize: 12,
                      color: "#0F172A",
                      fontVariant: ["tabular-nums"],
                      flex: 1,
                    }}
                    numberOfLines={1}
                  >
                    {displayPhone}
                  </Text>
                </View>
                <View
                  style={{
                    borderRadius: 999,
                    backgroundColor: STITCH_COLORS.emeraldContainer,
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 10,
                      fontWeight: "700",
                      color: STITCH_COLORS.emeraldAccent,
                    }}
                  >
                    Verified
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Login Activity */}
          <Pressable
            onPress={() => setShowActivityModal(true)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 14,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              borderTopWidth: 1,
              borderTopColor: "rgba(148, 163, 184, 0.4)",
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                flex: 1,
                minWidth: 0,
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  backgroundColor: "rgba(255, 255, 255, 0.72)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <MaterialIcons
                  name="devices"
                  size={20}
                  color={STITCH_COLORS.gradientStart}
                />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>
                  Login Activity
                </Text>
                <Text style={{ fontSize: 12, color: "#334155" }}>
                  View recent login devices and sessions
                </Text>
              </View>
            </View>
            <MaterialIcons name="chevron-right" size={22} color="#334155" />
          </Pressable>

          {/* Manage Devices */}
          <Pressable
            onPress={() => setShowDevicesModal(true)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 14,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              borderTopWidth: 1,
              borderTopColor: "rgba(148, 163, 184, 0.4)",
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                flex: 1,
                minWidth: 0,
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  backgroundColor: "rgba(255, 255, 255, 0.72)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <MaterialIcons
                  name="phonelink"
                  size={20}
                  color={STITCH_COLORS.gradientStart}
                />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>
                  Manage Devices
                </Text>
                <Text style={{ fontSize: 12, color: "#334155" }}>
                  See and remove trusted devices ({settings.security.devices.length})
                </Text>
              </View>
            </View>
            <MaterialIcons name="chevron-right" size={22} color="#334155" />
          </Pressable>
        </LinearGradient>

        {/* Change Password Modal */}
        <Modal
          visible={showPasswordModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowPasswordModal(false)}
        >
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.modalCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                Change Password
              </Text>
              <TextInput
                secureTextEntry
                value={currentPassword}
                onChangeText={setCurrentPassword}
                placeholder="Current Password"
                placeholderTextColor={palette.muted}
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.subCard,
                    borderColor: palette.border,
                    color: palette.text,
                  },
                ]}
              />
              <TextInput
                secureTextEntry
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="New Password (min 8 chars)"
                placeholderTextColor={palette.muted}
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.subCard,
                    borderColor: palette.border,
                    color: palette.text,
                  },
                ]}
              />
              <TextInput
                secureTextEntry
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Confirm New Password"
                placeholderTextColor={palette.muted}
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.subCard,
                    borderColor: palette.border,
                    color: palette.text,
                  },
                ]}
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
                  style={[
                    styles.primaryBtn,
                    { flex: 1, backgroundColor: palette.accent },
                  ]}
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
            <View
              style={[
                styles.modalCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                Recent Login Activity
              </Text>
              {settings.security.devices.map((dev) => (
                <View
                  key={dev.id}
                  style={[
                    styles.contactPill,
                    {
                      backgroundColor: palette.subCard,
                      borderColor: palette.border,
                      marginBottom: 8,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{ color: palette.text, fontWeight: "700", fontSize: 13 }}
                    >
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
                style={[
                  styles.primaryBtn,
                  { backgroundColor: palette.accent, marginTop: 8 },
                ]}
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
            <View
              style={[
                styles.modalCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                Trusted Devices
              </Text>
              {settings.security.devices.map((dev) => (
                <View
                  key={dev.id}
                  style={[
                    styles.contactPill,
                    {
                      backgroundColor: palette.subCard,
                      borderColor: palette.border,
                      marginBottom: 8,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{ color: palette.text, fontWeight: "700", fontSize: 13 }}
                    >
                      {dev.name}
                    </Text>
                    <Text style={{ color: palette.muted, fontSize: 11 }}>
                      {dev.platform}
                    </Text>
                  </View>
                  {dev.current ? (
                    <Text
                      style={{
                        color: palette.successText,
                        fontSize: 11,
                        fontWeight: "700",
                      }}
                    >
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
                      <Text
                        style={{
                          color: palette.dangerText,
                          fontSize: 12,
                          fontWeight: "700",
                        }}
                      >
                        Remove
                      </Text>
                    </Pressable>
                  )}
                </View>
              ))}
              <Pressable
                onPress={() => setShowDevicesModal(false)}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: palette.accent, marginTop: 8 },
                ]}
              >
                <Text style={styles.primaryBtnText}>Done</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  // 3. Notification Preferences (Stitch Gradient Design)
  if (subScreen === "notifications") {
    const alertItems: Array<{
      key: keyof SettingsStatePayload["notifications"];
      icon: keyof typeof MaterialIcons.glyphMap;
      title: string;
      sub: string;
    }> = [
      {
        key: "academicUpdates",
        icon: "menu-book",
        title: "Academic Updates",
        sub: "Homework, assignments, results",
      },
      {
        key: "feeAlerts",
        icon: "credit-card",
        title: "Fee & Payment Alerts",
        sub: "Due dates, payment confirmation",
      },
      {
        key: "attendanceAlerts",
        icon: "event-available",
        title: "Attendance Alerts",
        sub: "Daily attendance and leave updates",
      },
      {
        key: "noticesAlerts",
        icon: "campaign",
        title: "Notices & Announcements",
        sub: "School notices, circulars and events",
      },
      {
        key: "transportAlerts",
        icon: "directions-bus",
        title: "Transport Alerts",
        sub: "Pickup, drop and delay updates",
      },
      {
        key: "supportUpdates",
        icon: "support-agent",
        title: "Support Updates",
        sub: "Request status and responses",
      },
    ];

    const toggleNotif = (
      key: keyof SettingsStatePayload["notifications"],
      val: boolean,
    ) => {
      const next = { ...settings.notifications, [key]: val };
      setSettings((prev) => ({ ...prev, notifications: next }));
      void persistUpdate({ action: "UPDATE_NOTIFICATIONS", [key]: val });
    };

    return (
      <View style={styles.container}>
        {/* Contextual Header */}
        <View
          style={{ alignItems: "center", justifyContent: "center", paddingVertical: 4 }}
        >
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>
            Notification Preferences
          </Text>
        </View>

        {/* Glowing Gradient Notifications Hero Banner */}
        <LinearGradient
          colors={STITCH_GRADIENTS.cta}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            borderRadius: 18,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.5)",
            padding: 14,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
          }}
        >
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              backgroundColor: "rgba(15, 12, 41, 0.3)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialIcons
              name="notifications"
              size={28}
              color={STITCH_COLORS.neonCyan}
            />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.heroTitle}>Notifications</Text>
            <Text style={styles.heroSub}>Choose what updates you want to receive.</Text>
          </View>
        </LinearGradient>

        {/* Alert Categories Card */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 20,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            overflow: "hidden",
          }}
        >
          {alertItems.map((item, idx) => (
            <View
              key={item.key}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 12,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                borderTopWidth: idx > 0 ? 1 : 0,
                borderTopColor: "rgba(148, 163, 184, 0.4)",
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  flex: 1,
                  minWidth: 0,
                }}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 12,
                    backgroundColor: "rgba(255, 255, 255, 0.72)",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <MaterialIcons
                    name={item.icon}
                    size={20}
                    color={STITCH_COLORS.gradientStart}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                  <Text
                    style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}
                    numberOfLines={1}
                  >
                    {item.title}
                  </Text>
                  <Text style={{ fontSize: 12, color: "#334155" }} numberOfLines={1}>
                    {item.sub}
                  </Text>
                </View>
              </View>
              <Switch
                value={settings.notifications[item.key]}
                onValueChange={(val) => toggleNotif(item.key, val)}
                trackColor={{ false: "#94A3B8", true: STITCH_COLORS.gradientStart }}
              />
            </View>
          ))}
        </LinearGradient>

        {/* Notification Channels */}
        <View style={{ gap: 8 }}>
          <Text
            style={{
              fontSize: 16,
              fontWeight: "700",
              color: "#FFFFFF",
              paddingHorizontal: 4,
            }}
          >
            Notification Channels
          </Text>

          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: 20,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              overflow: "hidden",
            }}
          >
            <Pressable
              onPress={() =>
                toggleNotif("pushChannel", !settings.notifications.pushChannel)
              }
              style={{
                padding: 14,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              }}
            >
              <MaterialIcons
                name={
                  settings.notifications.pushChannel
                    ? "check-box"
                    : "check-box-outline-blank"
                }
                size={22}
                color={STITCH_COLORS.gradientStart}
              />
              <MaterialIcons
                name="smartphone"
                size={20}
                color={STITCH_COLORS.gradientStart}
              />
              <Text
                style={{ fontSize: 14, fontWeight: "700", color: "#0F172A", flex: 1 }}
              >
                Push Notification (App)
              </Text>
            </Pressable>

            <Pressable
              onPress={() =>
                toggleNotif("emailChannel", !settings.notifications.emailChannel)
              }
              style={{
                padding: 14,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                borderTopWidth: 1,
                borderTopColor: "rgba(148, 163, 184, 0.4)",
              }}
            >
              <MaterialIcons
                name={
                  settings.notifications.emailChannel
                    ? "check-box"
                    : "check-box-outline-blank"
                }
                size={22}
                color={STITCH_COLORS.gradientStart}
              />
              <MaterialIcons name="mail" size={20} color={STITCH_COLORS.gradientStart} />
              <Text
                style={{ fontSize: 14, fontWeight: "700", color: "#0F172A", flex: 1 }}
              >
                Email Notification
              </Text>
            </Pressable>
          </LinearGradient>
        </View>
      </View>
    );
  }

  // 4. App Preferences (Stitch Gradient Design)
  if (subScreen === "appPrefs") {
    return (
      <View style={styles.container}>
        {/* Contextual Header */}
        <View
          style={{ alignItems: "center", justifyContent: "center", paddingVertical: 4 }}
        >
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>
            App Preferences
          </Text>
        </View>

        {/* Glowing Gradient App Preferences Hero Banner */}
        <LinearGradient
          colors={STITCH_GRADIENTS.cta}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            borderRadius: 18,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.5)",
            padding: 14,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
          }}
        >
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              backgroundColor: "rgba(15, 12, 41, 0.3)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialIcons name="tune" size={28} color={STITCH_COLORS.neonCyan} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.heroTitle}>App Preferences</Text>
            <Text style={styles.heroSub}>Personalize your app experience.</Text>
          </View>
        </LinearGradient>

        {/* Preferences Card */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 20,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            overflow: "hidden",
          }}
        >
          {/* Language */}
          <View style={{ padding: 14, gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <MaterialIcons
                name="language"
                size={22}
                color={STITCH_COLORS.gradientStart}
              />
              <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>
                Language
              </Text>
            </View>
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
                      void persistUpdate({
                        action: "UPDATE_PREFERENCES",
                        locale: lang.code,
                      });
                    }}
                    style={{
                      flex: 1,
                      borderRadius: 999,
                      paddingVertical: 8,
                      alignItems: "center",
                      borderWidth: 1,
                      borderColor: active
                        ? STITCH_COLORS.gradientStart
                        : "rgba(148, 163, 184, 0.5)",
                      backgroundColor: active
                        ? STITCH_COLORS.gradientStart
                        : "rgba(255, 255, 255, 0.8)",
                    }}
                  >
                    <Text
                      style={{
                        color: active ? "#FFFFFF" : "#0F172A",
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
          <View
            style={{
              padding: 14,
              gap: 8,
              borderTopWidth: 1,
              borderTopColor: "rgba(148, 163, 184, 0.4)",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <MaterialIcons
                name="dark-mode"
                size={22}
                color={STITCH_COLORS.gradientStart}
              />
              <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>
                Theme
              </Text>
            </View>

            {(
              [
                {
                  id: "light",
                  label: "Light",
                  icon: "light-mode",
                  iconColor: STITCH_COLORS.amberAccent,
                },
                {
                  id: "dark",
                  label: "Dark",
                  icon: "dark-mode",
                  iconColor: STITCH_COLORS.gradientStart,
                },
                {
                  id: "system",
                  label: "System Default",
                  icon: "desktop-windows",
                  iconColor: STITCH_COLORS.skyAccent,
                },
              ] as const
            ).map((opt) => {
              const active = themeMode === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => {
                    onChangeThemeMode(opt.id);
                    void persistUpdate({
                      action: "UPDATE_PREFERENCES",
                      themeMode: opt.id,
                    });
                  }}
                  style={{
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    backgroundColor: active ? "#FFFFFF" : "rgba(255, 255, 255, 0.75)",
                    borderWidth: active ? 2 : 1,
                    borderColor: active
                      ? STITCH_COLORS.gradientStart
                      : "rgba(148, 163, 184, 0.5)",
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <MaterialIcons name={opt.icon} size={20} color={opt.iconColor} />
                    <Text style={{ color: "#0F172A", fontWeight: "700", fontSize: 13 }}>
                      {opt.label}
                    </Text>
                  </View>
                  <MaterialIcons
                    name={active ? "radio-button-checked" : "radio-button-unchecked"}
                    size={20}
                    color={active ? STITCH_COLORS.gradientStart : "#64748B"}
                  />
                </Pressable>
              );
            })}
          </View>

          {/* Font Size */}
          <View
            style={{
              padding: 14,
              gap: 10,
              borderTopWidth: 1,
              borderTopColor: "rgba(148, 163, 184, 0.4)",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <MaterialIcons
                name="format-size"
                size={22}
                color={STITCH_COLORS.gradientStart}
              />
              <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>
                Font Size
              </Text>
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {(
                [
                  { id: "small", label: "A Small" },
                  { id: "medium", label: "A Medium" },
                  { id: "large", label: "A Large" },
                ] as const
              ).map((sz) => {
                const active = fontSize === sz.id;
                if (active) {
                  return (
                    <Pressable
                      key={sz.id}
                      onPress={() => {
                        onChangeFontSize(sz.id);
                        void persistUpdate({
                          action: "UPDATE_PREFERENCES",
                          fontSize: sz.id,
                        });
                      }}
                      style={{ flex: 1 }}
                    >
                      <LinearGradient
                        colors={STITCH_GRADIENTS.cta}
                        start={{ x: 0, y: 0.5 }}
                        end={{ x: 1, y: 0.5 }}
                        style={{
                          borderRadius: 999,
                          paddingVertical: 9,
                          alignItems: "center",
                        }}
                      >
                        <Text
                          style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 12 }}
                        >
                          {sz.label}
                        </Text>
                      </LinearGradient>
                    </Pressable>
                  );
                }

                return (
                  <Pressable
                    key={sz.id}
                    onPress={() => {
                      onChangeFontSize(sz.id);
                      void persistUpdate({
                        action: "UPDATE_PREFERENCES",
                        fontSize: sz.id,
                      });
                    }}
                    style={{
                      flex: 1,
                      borderRadius: 999,
                      paddingVertical: 8,
                      alignItems: "center",
                      borderWidth: 1,
                      borderColor: "rgba(148, 163, 184, 0.5)",
                      backgroundColor: "rgba(255, 255, 255, 0.8)",
                    }}
                  >
                    <Text style={{ color: "#0F172A", fontWeight: "700", fontSize: 12 }}>
                      {sz.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Data Usage */}
          <View
            style={{
              padding: 14,
              gap: 10,
              borderTopWidth: 1,
              borderTopColor: "rgba(148, 163, 184, 0.4)",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <MaterialIcons
                name="bar-chart"
                size={22}
                color={STITCH_COLORS.gradientStart}
              />
              <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>
                Data Usage
              </Text>
            </View>

            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <Text
                style={{ color: "#0F172A", fontSize: 13, fontWeight: "500", flex: 1 }}
              >
                Auto-play videos on Wi-Fi only
              </Text>
              <Switch
                value={settings.preferences.wifiOnlyVideo}
                onValueChange={(val) => {
                  setSettings((prev) => ({
                    ...prev,
                    preferences: { ...prev.preferences, wifiOnlyVideo: val },
                  }));
                  void persistUpdate({
                    action: "UPDATE_PREFERENCES",
                    wifiOnlyVideo: val,
                  });
                }}
                trackColor={{ false: "#94A3B8", true: STITCH_COLORS.gradientStart }}
              />
            </View>

            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <Text
                style={{ color: "#0F172A", fontSize: 13, fontWeight: "500", flex: 1 }}
              >
                Download over mobile data
              </Text>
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
                trackColor={{ false: "#94A3B8", true: STITCH_COLORS.gradientStart }}
              />
            </View>
          </View>
        </LinearGradient>
      </View>
    );
  }

  // 5. My Profile & Privacy (Stitch Parent / Student / Teacher Profile)
  const isParentAccount = session.user.role.toUpperCase() === "PARENT";
  const isTeacherAccount = [
    "TEACHER",
    "STAFF",
    "PRINCIPAL",
    "ACCOUNTANT",
    "SCHOOL_ADMIN",
  ].includes(session.user.role.toUpperCase());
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
      {/* Contextual Header */}
      <View
        style={{ alignItems: "center", justifyContent: "center", paddingVertical: 4 }}
      >
        <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>
          My Profile &amp; Privacy
        </Text>
      </View>

      {/* Glowing Gradient Identity Hero Card */}
      <LinearGradient
        colors={STITCH_GRADIENTS.cta}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.stitchProfileHero}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
          <View style={{ position: "relative" }}>
            <View style={[styles.stitchProfileAvatar, { overflow: "hidden" }]}>
              <StudentAvatar
                photoUrl={isTeacherAccount ? null : localPhotoUrl || child?.photoUrl}
                name={heroDisplayName}
                size={68}
                apiBaseUrl={apiBaseUrl}
                token={session.token}
                containerStyle={{ width: "100%", height: "100%", alignItems: "center", justifyContent: "center" }}
                textStyle={{ color: "#FFFFFF", fontSize: 24, fontWeight: "800" }}
              />
            </View>
            <Pressable
              onPress={() => void handlePickAndUploadPhoto()}
              disabled={uploadingPhoto}
              style={styles.stitchCameraBadge}
              accessibilityLabel="Update profile photo"
            >
              <MaterialIcons
                name={uploadingPhoto ? "hourglass-top" : "photo-camera"}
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
                : ["PLATFORM_SUPER_ADMIN", "SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL"].includes(
                      (session.user.role || "").toUpperCase(),
                    )
                  ? session.entitlements.planName
                  : child?.admissionNumber
                    ? `ID: ${child.admissionNumber}`
                    : "Active Student"}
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
            {(isTeacherAccount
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
                  {
                    icon: "location-on" as const,
                    label: "School",
                    value: session.school.name,
                  },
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
                  {
                    icon: "location-on" as const,
                    label: "School",
                    value: session.school.name,
                  },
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
                  <Text style={{ color: "#334155", fontSize: 12.5 }}>
                    Assigned Classes
                  </Text>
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
                          .map(
                            (a) =>
                              `${a.className}${a.sectionName ? `-${a.sectionName}` : ""}`,
                          )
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
                  <Text style={{ color: "#334155", fontSize: 12.5 }}>
                    {c.studentName}
                  </Text>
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
            {["PLATFORM_SUPER_ADMIN", "SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL"].includes(
              (session.user.role || "").toUpperCase(),
            ) ? (
              <View style={styles.stitchInfoRow}>
                <Text style={{ color: "#334155", fontSize: 12.5 }}>Plan</Text>
                <Text
                  style={{
                    color: STITCH_COLORS.emeraldAccent,
                    fontSize: 12.5,
                    fontWeight: "700",
                  }}
                >
                  {session.entitlements.planName}
                </Text>
              </View>
            ) : null}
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
              <Text
                style={{
                  color: STITCH_COLORS.emeraldAccent,
                  fontSize: 12,
                  fontWeight: "700",
                }}
              >
                Verified
              </Text>
            </View>
            <View style={styles.stitchInfoRow}>
              <Text style={{ color: "#0F172A", fontSize: 12.5, fontWeight: "700" }}>
                {isTeacherAccount ? "Degree Certificate.pdf" : "Address Proof.pdf"}
              </Text>
              <Text
                style={{
                  color: STITCH_COLORS.emeraldAccent,
                  fontSize: 12,
                  fontWeight: "700",
                }}
              >
                Verified
              </Text>
            </View>
          </View>
        )}
      </LinearGradient>

      {/* 4-Column Quick Profile Actions */}
      <View style={styles.stitchQuickActionsGrid}>
        {(isTeacherAccount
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
      <LinearGradient
        colors={STITCH_GRADIENTS.pastelCard}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          borderRadius: 20,
          borderWidth: 1,
          borderColor: "rgba(34, 211, 238, 0.4)",
          overflow: "hidden",
        }}
      >
        {(
          [
            {
              icon: "edit" as const,
              title: "Edit Profile",
              sub: "Update your personal details",
              onPress: () => {
                setEditName(displayName);
                setEditPhone(displayPhone);
                setEditEmail(displayEmail);
                setShowEditProfileModal(true);
              },
            },
            {
              icon: "lock" as const,
              title: "Privacy Settings",
              sub: "Manage your data and visibility",
              onPress: () => setShowPrivacyModal(true),
            },
            {
              icon: "storage" as const,
              title: "Data & Usage",
              sub: "See how your data is used",
              onPress: () => setShowDataUsageModal(true),
            },
            {
              icon: "download" as const,
              title: "Download My Data",
              sub: "Get a copy of your account data",
              onPress: handleExportData,
            },
            {
              icon: "policy" as const,
              title: "Privacy Policy",
              sub: "How we protect and handle your data",
              onPress: () =>
                Alert.alert(
                  "Privacy Policy",
                  `${session.school.name} and ScholoNix protect student, parent, and staff records with strict tenant isolation and encrypted transport.`,
                ),
            },
            {
              icon: "gavel" as const,
              title: "Terms & Conditions",
              sub: "App usage terms and guidelines",
              onPress: () =>
                Alert.alert(
                  "Terms & Conditions",
                  `Use of the ScholoNix Campus App is governed by ${session.school.name} policies and applicable academic guidelines.`,
                ),
            },
          ] as const
        ).map((item, idx) => (
          <Pressable
            key={item.title}
            onPress={item.onPress}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 14,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              borderTopWidth: idx > 0 ? 1 : 0,
              borderTopColor: "rgba(148, 163, 184, 0.4)",
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                flex: 1,
                minWidth: 0,
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  backgroundColor: "rgba(255, 255, 255, 0.72)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <MaterialIcons
                  name={item.icon}
                  size={20}
                  color={STITCH_COLORS.gradientStart}
                />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <Text
                  style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}
                  numberOfLines={1}
                >
                  {item.title}
                </Text>
                <Text style={{ fontSize: 12, color: "#334155" }} numberOfLines={1}>
                  {item.sub}
                </Text>
              </View>
            </View>
            <MaterialIcons name="chevron-right" size={22} color="#334155" />
          </Pressable>
        ))}
      </LinearGradient>

      {/* Destructive Logout Action */}
      <Pressable
        onPress={onSignOut}
        style={{
          borderRadius: 20,
          backgroundColor: STITCH_COLORS.roseContainer,
          borderWidth: 1,
          borderColor: "rgba(190, 18, 60, 0.3)",
          padding: 14,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            flex: 1,
            minWidth: 0,
          }}
        >
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              backgroundColor: "#FFFFFF",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialIcons name="logout" size={20} color={STITCH_COLORS.roseAccent} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <Text
              style={{ color: STITCH_COLORS.roseAccent, fontSize: 14, fontWeight: "700" }}
            >
              Logout
            </Text>
            <Text style={{ color: "#334155", fontSize: 12 }}>
              Sign out from your account
            </Text>
          </View>
        </View>
        <MaterialIcons name="chevron-right" size={22} color={STITCH_COLORS.roseAccent} />
      </Pressable>

      {/* App Version Footer */}
      <View style={{ alignItems: "center", gap: 3, paddingTop: 6 }}>
        <MaterialIcons name="school" size={28} color={STITCH_COLORS.neonCyan} />
        <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "700" }}>
          ScholoNix{" "}
          {isTeacherAccount ? "Teacher" : isParentAccount ? "Parent" : "Student"} App
        </Text>
        <Text
          style={{
            color: "rgba(255, 255, 255, 0.85)",
            fontSize: 11,
            fontVariant: ["tabular-nums"],
          }}
        >
          Version 1.0.0
        </Text>
      </View>

      {/* Edit Profile Modal */}
      <Modal
        visible={showEditProfileModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowEditProfileModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: palette.text }]}>Edit Profile</Text>
            <TextInput
              value={editName}
              onChangeText={setEditName}
              placeholder="Full Name"
              placeholderTextColor={palette.muted}
              style={[
                styles.input,
                {
                  backgroundColor: palette.subCard,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
            />
            <TextInput
              value={editPhone}
              onChangeText={setEditPhone}
              placeholder="Mobile Number"
              placeholderTextColor={palette.muted}
              style={[
                styles.input,
                {
                  backgroundColor: palette.subCard,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
            />
            <TextInput
              value={editEmail}
              onChangeText={setEditEmail}
              placeholder="Email Address"
              placeholderTextColor={palette.muted}
              style={[
                styles.input,
                {
                  backgroundColor: palette.subCard,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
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
          <View
            style={[
              styles.modalCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: palette.text }]}>
              Privacy Settings
            </Text>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
              }}
            >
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
          <View
            style={[
              styles.modalCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: palette.text }]}>Data & Usage</Text>
            <Text style={{ color: palette.muted, fontSize: 13, lineHeight: 20 }}>
              • Profile & Academic records are strictly isolated to {session.school.name}.
              {"\n"}• Wi-Fi only video playback:{" "}
              {settings.preferences.wifiOnlyVideo ? "Enabled" : "Disabled"}
              {"\n"}• Mobile data downloads:{" "}
              {settings.preferences.downloadOverMobileData ? "Enabled" : "Disabled"}
            </Text>
            <Pressable
              onPress={() => setShowDataUsageModal(false)}
              style={[
                styles.primaryBtn,
                { backgroundColor: palette.accent, marginTop: 12 },
              ]}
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
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: palette.card,
                borderColor: palette.border,
                maxHeight: "75%",
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: palette.text }]}>
              Your Account Data Copy
            </Text>
            <ScrollView
              style={{
                maxHeight: 260,
                backgroundColor: palette.subCard,
                borderRadius: 10,
                padding: 10,
              }}
            >
              <Text
                style={{ color: palette.text, fontSize: 11, fontFamily: "monospace" }}
              >
                {exportPreview}
              </Text>
            </ScrollView>
            <Pressable
              onPress={() => setExportPreview(null)}
              style={[
                styles.primaryBtn,
                { backgroundColor: palette.accent, marginTop: 12 },
              ]}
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
