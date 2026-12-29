import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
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
  ArrowLeft,
  BellRing,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Edit3,
  Globe,
  Headphones,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  Moon,
  Phone,
  ShieldAlert,
  Sun,
  User,
  UserCircle2,
  X,
} from "lucide-react-native";
import {
  BRAND_FONT_BOLD,
  BRAND_FONT_FAMILY,
  MOBILE_LANGUAGE_OPTIONS,
  PASSWORD_REQUIREMENT_KEYS,
  RADII,
  SPACING,
  evaluatePasswordStrength,
  getProfileThemeTokens,
  type AuthorizedCampusRole,
  type MobileLeaveRequestItem,
  type MobileLocale,
  type MobileSettingsState,
  type MobileSupportTicketItem,
  type ParentWardSummary,
  type PortalStudentSummary,
  type ResolvedThemeMode,
  type ThemePreference,
} from "@scholonix/mobile-shared";
import {
  useSmoothFocusEntrance,
  useSmoothKeyTransition,
  useTabBarScrollVisibility,
} from "./smooth-motion";
import { StudentAvatar } from "./student-avatar";
import { useHardwareBack } from "./use-hardware-back";

export interface ProfileViewProps {
  mode: ResolvedThemeMode;
  themePreference: ThemePreference;
  activeLocale?: MobileLocale;
  activeRole: AuthorizedCampusRole;
  displayName: string;
  identityId: string;
  email: string;
  phone: string;
  secondaryGuardian?: string;
  address?: string;
  childrenList?: ParentWardSummary[];
  selectedChild?: PortalStudentSummary | null;
  teacherSummary?: {
    department: string;
    designation: string;
    assignedClassesCount: number;
  } | null;
  settings?: MobileSettingsState | null;
  leaveRequests?: MobileLeaveRequestItem[];
  supportTickets?: MobileSupportTicketItem[];
  refreshing?: boolean;
  onRefresh?: () => void;
  onBack: () => void;
  onSelectThemePreference: (pref: ThemePreference) => void;
  onSelectLocale?: (locale: MobileLocale) => void;
  onOpenChild?: (studentId: string) => void;
  onSaveProfile: (input: {
    email?: string;
    phone?: string;
    secondaryGuardian?: string;
    address?: string;
  }) => Promise<void>;
  onToggleAlerts: (enabled: boolean) => Promise<void>;
  onChangePassword: (input: {
    currentPassword: string;
    newPassword: string;
  }) => Promise<void>;
  onCreateLeaveRequest?: (input: {
    fromDate: string;
    toDate: string;
    reason: string;
  }) => Promise<void>;
  onCreateSupportTicket?: (input: {
    subject: string;
    description: string;
  }) => Promise<void>;
  onSignOut: () => Promise<void> | void;
  isFocused?: boolean;
}

export function ProfileView({
  mode,
  themePreference,
  activeLocale = "en",
  activeRole,
  displayName,
  identityId,
  email,
  phone,
  secondaryGuardian = "",
  address = "",
  childrenList = [],
  selectedChild = null,
  teacherSummary = null,
  settings = null,
  leaveRequests = [],
  supportTickets = [],
  refreshing = false,
  onRefresh,
  onBack,
  onSelectThemePreference,
  onSelectLocale,
  onOpenChild,
  onSaveProfile,
  onToggleAlerts,
  onChangePassword,
  onCreateLeaveRequest,
  onCreateSupportTicket,
  onSignOut,
  isFocused = true,
}: ProfileViewProps) {
  const { t } = useTranslation();
  const tokens = getProfileThemeTokens(mode);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const focusEntrance = useSmoothFocusEntrance(isFocused);
  const handleTabBarScroll = useTabBarScrollVisibility(isFocused);
  const webNoOutline =
    Platform.OS === "web"
      ? ({ outlineStyle: "none", outlineWidth: 0 } as never)
      : undefined;

  useEffect(() => {
    if (
      Platform.OS === "android" &&
      UIManager.setLayoutAnimationEnabledExperimental
    ) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
  }, []);

  useEffect(() => {
    if (isFocused) {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [isFocused]);

  const animateLayout = () => {
    if (Platform.OS !== "web") {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
  };

  // Contact edit mode state
  const [editMode, setEditMode] = useState(false);
  const [draftEmail, setDraftEmail] = useState(email);
  const [draftPhone, setDraftPhone] = useState(phone);
  const [draftSecondary, setDraftSecondary] = useState(secondaryGuardian);
  const [draftAddress, setDraftAddress] = useState(address);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [saveBusy, setSaveBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const contactMotion = useSmoothKeyTransition(editMode, 6);

  useEffect(() => {
    if (!editMode) {
      setDraftEmail(email);
      setDraftPhone(phone);
      setDraftSecondary(secondaryGuardian);
      setDraftAddress(address);
    }
  }, [address, editMode, email, phone, secondaryGuardian]);

  // Alerts optimistic switch state
  const serverAlertsOn = settings?.notifications.pushChannel ?? true;
  const [alertsOn, setAlertsOn] = useState(serverAlertsOn);
  const [alertsBusy, setAlertsBusy] = useState(false);
  useEffect(() => {
    setAlertsOn(serverAlertsOn);
  }, [serverAlertsOn]);

  // Modals
  const [changePwdOpen, setChangePwdOpen] = useState(false);
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);

  const [leaveOpen, setLeaveOpen] = useState(false);
  const [fromDate, setFromDate] = useState(new Date().toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState("");
  const [leaveBusy, setLeaveBusy] = useState(false);

  const [helpdeskOpen, setHelpdeskOpen] = useState(false);
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketBody, setTicketBody] = useState("");
  const [ticketBusy, setTicketBusy] = useState(false);

  const [logoutModalOpen, setLogoutModalOpen] = useState(false);

  // Toast state
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastOpacity = useRef(new Animated.Value(0)).current;

  const showToast = (msg: string) => {
    setToastMessage(msg);
    toastOpacity.setValue(0);
    Animated.timing(toastOpacity, {
      toValue: 1,
      duration: 180,
      useNativeDriver: Platform.OS !== "web",
    }).start();
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      Animated.timing(toastOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: Platform.OS !== "web",
      }).start(() => setToastMessage(null));
    }, 2200);
  };

  useHardwareBack(() => {
    if (logoutModalOpen) {
      setLogoutModalOpen(false);
      return true;
    }
    if (changePwdOpen) {
      setChangePwdOpen(false);
      return true;
    }
    if (helpdeskOpen) {
      setHelpdeskOpen(false);
      return true;
    }
    if (leaveOpen) {
      setLeaveOpen(false);
      return true;
    }
    if (editMode) {
      animateLayout();
      setEditMode(false);
      setEditError(null);
      return true;
    }
    onBack();
    return true;
  }, isFocused);

  const toggleEditMode = () => {
    animateLayout();
    setEditError(null);
    setEditMode((prev) => !prev);
  };

  const handleSaveContact = async () => {
    setEditError(null);
    const cleanedEmail = draftEmail.trim();
    const cleanedPhone = draftPhone.trim();

    if (cleanedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      setEditError(t("profile.invalidEmail"));
      return;
    }
    if (cleanedPhone && cleanedPhone.length < 5) {
      setEditError(t("profile.invalidPhone"));
      return;
    }

    setSaveBusy(true);
    try {
      await onSaveProfile({
        email: cleanedEmail || undefined,
        phone: cleanedPhone || undefined,
        secondaryGuardian: draftSecondary.trim(),
        address: draftAddress.trim(),
      });
      animateLayout();
      setEditMode(false);
      showToast(t("profile.profileUpdatedToast"));
    } catch (err) {
      setEditError(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setSaveBusy(false);
    }
  };

  const handleToggleAlerts = async () => {
    if (alertsBusy) return;
    const next = !alertsOn;
    animateLayout();
    setAlertsOn(next);
    setAlertsBusy(true);
    try {
      await onToggleAlerts(next);
      showToast(
        next ? t("profile.alertsEnabledToast") : t("profile.alertsMutedToast"),
      );
    } catch (err) {
      setAlertsOn(!next);
      showToast(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setAlertsBusy(false);
    }
  };

  const pwdStrength = evaluatePasswordStrength(newPwd);
  const handlePasswordSubmit = async () => {
    setPwdError(null);
    if (currentPwd.trim().length < 4) {
      setPwdError(t("profile.currentPassword"));
      return;
    }
    if (!pwdStrength.allMet) {
      setPwdError(t("auth.errPasswordStrong"));
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdError(t("auth.passwordsMismatch"));
      return;
    }
    setPwdBusy(true);
    try {
      await onChangePassword({
        currentPassword: currentPwd,
        newPassword: newPwd,
      });
      setChangePwdOpen(false);
      setCurrentPwd("");
      setNewPwd("");
      setConfirmPwd("");
      showToast(t("profile.passwordChangedToast"));
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setPwdBusy(false);
    }
  };

  const handleLeaveSubmit = async () => {
    if (!onCreateLeaveRequest || leaveReason.trim().length < 5) return;
    setLeaveBusy(true);
    try {
      await onCreateLeaveRequest({
        fromDate: fromDate.trim(),
        toDate: toDate.trim(),
        reason: leaveReason.trim(),
      });
      setLeaveReason("");
      showToast(t("profile.leaveSubmittedToast"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setLeaveBusy(false);
    }
  };

  const handleTicketSubmit = async () => {
    if (
      !onCreateSupportTicket ||
      ticketSubject.trim().length < 3 ||
      ticketBody.trim().length < 5
    ) {
      return;
    }
    setTicketBusy(true);
    try {
      await onCreateSupportTicket({
        subject: ticketSubject.trim(),
        description: ticketBody.trim(),
      });
      setTicketSubject("");
      setTicketBody("");
      showToast(t("profile.ticketCreatedToast"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setTicketBusy(false);
    }
  };

  const headingTitle =
    activeRole === "STUDENT"
      ? t("profile.studentTitle")
      : activeRole === "TEACHER"
        ? t("profile.teacherTitle")
        : t("profile.parentTitle");

  const roleTag =
    activeRole === "STUDENT"
      ? t("dashboard.studentRole")
      : activeRole === "TEACHER"
        ? t("dashboard.teacherRole")
        : t("dashboard.parentRole");

  const themeOptions: readonly ThemePreference[] = ["light", "dark", "system"];

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={tokens.canvasGradient}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onScroll={handleTabBarScroll}
        scrollEventThrottle={16}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#FFFFFF"
            />
          ) : undefined
        }
      >
        {/* Top Purple-Blue Cosmic Gradient Header */}
        <LinearGradient
          colors={tokens.headerGradient}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={styles.headerContainer}
        >
          <Svg
            viewBox="0 0 390 190"
            preserveAspectRatio="none"
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Defs>
              <SvgLinearGradient id="ppHdrWave" x1="0%" y1="100%" x2="100%" y2="0%">
                <Stop offset="0%" stopColor="#00D9FF" stopOpacity={0.75} />
                <Stop offset="50%" stopColor="#E83CFF" stopOpacity={0.85} />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0.9} />
              </SvgLinearGradient>
            </Defs>
            <Path
              d="M0 165 C 95 158, 175 128, 240 98 C 298 72, 348 70, 390 86 L 390 190 L 0 190 Z"
              fill="#6815F5"
              fillOpacity={0.24}
            />
            <Path
              d="M0 165 C 95 158, 175 128, 240 98 C 298 72, 348 70, 390 86"
              fill="none"
              stroke="url(#ppHdrWave)"
              strokeWidth={2}
            />
            <Path
              d="M180 185 C 245 155, 315 112, 390 116"
              fill="none"
              stroke="#00D9FF"
              strokeOpacity={0.45}
              strokeWidth={1.2}
            />
          </Svg>

          <SafeAreaView edges={["top"]}>
            {/* Top App Bar: Back & Edit Toggle */}
            <View style={styles.topAppBar}>
              <Pressable
                onPress={onBack}
                accessibilityRole="button"
                accessibilityLabel={t("common.back")}
                hitSlop={10}
                style={({ pressed }) => [
                  styles.headerIconBtn,
                  { opacity: pressed ? 0.75 : 1 },
                  webNoOutline,
                ]}
              >
                <ArrowLeft size={21} color="#FFFFFF" />
              </Pressable>

              <Pressable
                onPress={toggleEditMode}
                accessibilityRole="button"
                accessibilityLabel={
                  editMode ? t("common.cancel") : t("profile.editingBadge")
                }
                hitSlop={10}
                style={({ pressed }) => [
                  styles.headerIconBtn,
                  { opacity: pressed ? 0.75 : 1 },
                  webNoOutline,
                ]}
              >
                {editMode ? (
                  <X size={20} color="#FFFFFF" />
                ) : (
                  <Edit3 size={19} color="#FFFFFF" />
                )}
              </Pressable>
            </View>

            {/* Page Heading */}
            <View style={styles.headingRow}>
              <UserCircle2 size={30} color="#FFFFFF" />
              <Text style={styles.pageTitle}>{headingTitle}</Text>
            </View>
          </SafeAreaView>
        </LinearGradient>

        {/* Overlapping Parent/User Identity Glass Card */}
        <View style={styles.overlapWrap}>
          <View
            style={[
              styles.identityGlassCard,
              {
                backgroundColor: tokens.glassCardBg,
                borderColor: tokens.glassCardBorder,
              },
            ]}
          >
            <View style={styles.identityLeft}>
              <LinearGradient
                colors={tokens.ctaGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.avatarRing}
              >
                <View style={styles.avatarInnerNavy}>
                  <User size={26} color="#FFFFFF" />
                </View>
              </LinearGradient>

              <View style={styles.identityTextCol}>
                <Text
                  style={[styles.identityName, { color: tokens.textPrimary }]}
                  numberOfLines={1}
                >
                  {displayName}
                </Text>
                <Text
                  style={[styles.identityMeta, { color: tokens.textMuted }]}
                  numberOfLines={1}
                >
                  {roleTag} • ID:{" "}
                  <Text
                    style={[styles.identityMonoId, { color: tokens.accentCountText }]}
                  >
                    {identityId}
                  </Text>
                </Text>
              </View>
            </View>

            <View
              style={[styles.verifiedPill, { backgroundColor: tokens.verifiedBg }]}
            >
              <Text
                style={[styles.verifiedText, { color: tokens.verifiedText }]}
              >
                {t("profile.verified")}
              </Text>
            </View>
          </View>
        </View>

        {/* Main Content Sections */}
        <Animated.View style={[styles.mainBody, focusEntrance]}>
          {/* Linked Children (PARENT) */}
          {activeRole === "PARENT" && childrenList.length > 0 ? (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  {t("profile.linkedChildren")}
                </Text>
                <Text
                  style={[
                    styles.sectionCountText,
                    { color: tokens.accentCountText },
                  ]}
                >
                  {childrenList.length === 1
                    ? t("profile.studentSingleCount")
                    : t("profile.studentsCount", { count: childrenList.length })}
                </Text>
              </View>

              <View style={styles.childrenList}>
                {childrenList.map((ward) => {
                  const isActiveWard = selectedChild?.id === ward.studentId;
                  const rollSuffix =
                    isActiveWard && selectedChild?.currentRollNumber
                      ? ` • ${t("profile.rollPrefix", {
                          roll: selectedChild.currentRollNumber,
                        })}`
                      : "";
                  const photoUrl = isActiveWard ? selectedChild?.photoUrl : null;
                  return (
                    <Pressable
                      key={ward.studentId}
                      onPress={() => onOpenChild?.(ward.studentId)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.childCard,
                        {
                          backgroundColor: tokens.cardBg,
                          borderColor: isActiveWard
                            ? tokens.editFieldFocusBorder
                            : tokens.cardBorder,
                          opacity: pressed ? 0.88 : 1,
                        },
                        webNoOutline,
                      ]}
                    >
                      <View style={styles.childLeft}>
                        <StudentAvatar
                          photoUrl={photoUrl}
                          name={ward.studentName}
                          size={44}
                          gradientColors={tokens.ctaGradient}
                          imageStyle={styles.childAvatarImg}
                          fallbackStyle={styles.childAvatarFallback}
                          initialsStyle={styles.childAvatarInitials}
                        />
                        <View style={styles.childTextCol}>
                          <Text
                            style={[styles.childName, { color: tokens.textPrimary }]}
                            numberOfLines={1}
                          >
                            {ward.studentName}
                          </Text>
                          <Text
                            style={[styles.childMeta, { color: tokens.textMuted }]}
                            numberOfLines={1}
                          >
                            {ward.grade} • {ward.section}
                            {rollSuffix}
                          </Text>
                        </View>
                      </View>
                      <ChevronRight size={20} color={tokens.iconTilePurpleFg} />
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {/* Student Academic Summary Card */}
          {activeRole === "STUDENT" && selectedChild ? (
            <View
              style={[
                styles.dashCard,
                { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {selectedChild.currentGrade} • {selectedChild.currentSection}
              </Text>
              <Text style={[styles.rowSubText, { color: tokens.textMuted }]}>
                {selectedChild.admissionNumber}
                {selectedChild.currentRollNumber
                  ? ` • ${t("profile.rollPrefix", {
                      roll: selectedChild.currentRollNumber,
                    })}`
                  : ""}
                {selectedChild.currentAcademicYear
                  ? ` • ${selectedChild.currentAcademicYear}`
                  : ""}
              </Text>
            </View>
          ) : null}

          {/* Teacher Department Card */}
          {activeRole === "TEACHER" && teacherSummary ? (
            <View
              style={[
                styles.dashCard,
                { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {teacherSummary.designation}
              </Text>
              <Text style={[styles.rowSubText, { color: tokens.textMuted }]}>
                {teacherSummary.department} • {teacherSummary.assignedClassesCount}{" "}
                {t("tabs.subjects")}
              </Text>
            </View>
          ) : null}

          {/* Contact & Guardian Details Card */}
          <View
            style={[
              styles.dashCard,
              { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {t("profile.contactDetailsTitle")}
              </Text>
              {editMode ? (
                <View
                  style={[
                    styles.editingBadge,
                    { backgroundColor: tokens.editingBadgeBg },
                  ]}
                >
                  <Text
                    style={[
                      styles.editingBadgeText,
                      { color: tokens.editingBadgeText },
                    ]}
                  >
                    {t("profile.editingBadge")}
                  </Text>
                </View>
              ) : null}
            </View>

            {!editMode ? (
              <Animated.View style={contactMotion}>
                <View
                  style={[styles.contactRow, { borderBottomColor: tokens.rowSepColor }]}
                >
                  <View
                    style={[
                      styles.iconTile,
                      { backgroundColor: tokens.iconTilePurpleBg },
                    ]}
                  >
                    <Mail size={18} color={tokens.iconTilePurpleFg} />
                  </View>
                  <View style={styles.contactTextCol}>
                    <Text style={[styles.contactLabel, { color: tokens.textMuted }]}>
                      {t("profile.emailLabel")}
                    </Text>
                    <Text
                      style={[styles.contactValue, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {email || t("profile.notProvided")}
                    </Text>
                  </View>
                </View>

                <View
                  style={[styles.contactRow, { borderBottomColor: tokens.rowSepColor }]}
                >
                  <View
                    style={[
                      styles.iconTile,
                      { backgroundColor: tokens.iconTileBlueBg },
                    ]}
                  >
                    <Phone size={18} color={tokens.iconTileBlueFg} />
                  </View>
                  <View style={styles.contactTextCol}>
                    <Text style={[styles.contactLabel, { color: tokens.textMuted }]}>
                      {t("profile.mobileLabel")}
                    </Text>
                    <Text
                      style={[styles.contactValue, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {phone || t("profile.notProvided")}
                    </Text>
                  </View>
                </View>

                {activeRole !== "TEACHER" ? (
                  <View
                    style={[
                      styles.contactRow,
                      { borderBottomColor: tokens.rowSepColor },
                    ]}
                  >
                    <View
                      style={[
                        styles.iconTile,
                        { backgroundColor: tokens.iconTilePurpleBg },
                      ]}
                    >
                      <ShieldAlert size={18} color={tokens.iconTilePurpleFg} />
                    </View>
                    <View style={styles.contactTextCol}>
                      <Text style={[styles.contactLabel, { color: tokens.textMuted }]}>
                        {t("profile.secondaryGuardianLabel")}
                      </Text>
                      <Text
                        style={[styles.contactValue, { color: tokens.textPrimary }]}
                        numberOfLines={2}
                      >
                        {secondaryGuardian || t("profile.notProvided")}
                      </Text>
                    </View>
                  </View>
                ) : null}

                <View style={styles.contactRowLast}>
                  <View
                    style={[
                      styles.iconTile,
                      { backgroundColor: tokens.iconTileBlueBg },
                    ]}
                  >
                    <MapPin size={18} color={tokens.iconTileBlueFg} />
                  </View>
                  <View style={styles.contactTextCol}>
                    <Text style={[styles.contactLabel, { color: tokens.textMuted }]}>
                      {t("profile.addressLabel")}
                    </Text>
                    <Text
                      style={[styles.contactValue, { color: tokens.textPrimary }]}
                    >
                      {address || t("profile.notProvided")}
                    </Text>
                  </View>
                </View>
              </Animated.View>
            ) : (
              <Animated.View style={[styles.editForm, contactMotion]}>
                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>
                    {t("profile.emailLabel")}
                  </Text>
                  <TextInput
                    value={draftEmail}
                    onChangeText={setDraftEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    onFocus={() => setFocusedField("email")}
                    onBlur={() => setFocusedField(null)}
                    placeholder={t("profile.emailLabel")}
                    placeholderTextColor={tokens.editFieldPlaceholder}
                    style={[
                      styles.editInput,
                      {
                        backgroundColor: tokens.editFieldBg,
                        borderColor:
                          focusedField === "email"
                            ? tokens.editFieldFocusBorder
                            : tokens.editFieldBorder,
                        color: tokens.editFieldText,
                      },
                      webNoOutline,
                    ]}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>
                    {t("profile.mobileLabel")}
                  </Text>
                  <TextInput
                    value={draftPhone}
                    onChangeText={setDraftPhone}
                    keyboardType="phone-pad"
                    onFocus={() => setFocusedField("phone")}
                    onBlur={() => setFocusedField(null)}
                    placeholder={t("profile.mobileLabel")}
                    placeholderTextColor={tokens.editFieldPlaceholder}
                    style={[
                      styles.editInput,
                      {
                        backgroundColor: tokens.editFieldBg,
                        borderColor:
                          focusedField === "phone"
                            ? tokens.editFieldFocusBorder
                            : tokens.editFieldBorder,
                        color: tokens.editFieldText,
                      },
                      webNoOutline,
                    ]}
                  />
                </View>

                {activeRole !== "TEACHER" ? (
                  <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>
                      {t("profile.secondaryGuardianLabel")}
                    </Text>
                    <TextInput
                      value={draftSecondary}
                      onChangeText={setDraftSecondary}
                      onFocus={() => setFocusedField("secondary")}
                      onBlur={() => setFocusedField(null)}
                      placeholder={t("profile.secondaryGuardianPlaceholder")}
                      placeholderTextColor={tokens.editFieldPlaceholder}
                      style={[
                        styles.editInput,
                        {
                          backgroundColor: tokens.editFieldBg,
                          borderColor:
                            focusedField === "secondary"
                              ? tokens.editFieldFocusBorder
                              : tokens.editFieldBorder,
                          color: tokens.editFieldText,
                        },
                        webNoOutline,
                      ]}
                    />
                  </View>
                ) : null}

                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>
                    {t("profile.addressLabel")}
                  </Text>
                  <TextInput
                    value={draftAddress}
                    onChangeText={setDraftAddress}
                    onFocus={() => setFocusedField("address")}
                    onBlur={() => setFocusedField(null)}
                    placeholder={t("profile.addressPlaceholder")}
                    placeholderTextColor={tokens.editFieldPlaceholder}
                    style={[
                      styles.editInput,
                      {
                        backgroundColor: tokens.editFieldBg,
                        borderColor:
                          focusedField === "address"
                            ? tokens.editFieldFocusBorder
                            : tokens.editFieldBorder,
                        color: tokens.editFieldText,
                      },
                      webNoOutline,
                    ]}
                  />
                </View>

                {editError ? (
                  <Text style={[styles.errorText, { color: tokens.logoutText }]}>
                    {editError}
                  </Text>
                ) : null}

                <View style={styles.editActionsRow}>
                  <Pressable
                    onPress={toggleEditMode}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.cancelEditBtn,
                      {
                        borderColor: tokens.editFieldBorder,
                        opacity: pressed ? 0.8 : 1,
                      },
                      webNoOutline,
                    ]}
                  >
                    <Text
                      style={[
                        styles.cancelEditText,
                        { color: tokens.textPrimary },
                      ]}
                    >
                      {t("common.cancel")}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => void handleSaveContact()}
                    disabled={saveBusy}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.saveEditWrap,
                      { opacity: saveBusy ? 0.72 : pressed ? 0.9 : 1 },
                      webNoOutline,
                    ]}
                  >
                    <LinearGradient
                      colors={tokens.ctaGradient}
                      start={{ x: 0, y: 0.5 }}
                      end={{ x: 1, y: 0.5 }}
                      style={styles.saveEditGrad}
                    >
                      <Text style={styles.saveEditText}>
                        {saveBusy ? t("profile.saving") : t("profile.saveChanges")}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                </View>
              </Animated.View>
            )}
          </View>

          {/* Account & Security Card */}
          <View
            style={[
              styles.dashCard,
              { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              {t("profile.accountSecurityTitle")}
            </Text>

            {/* Theme Appearance Selector (ONLY in User Profile) */}
            <View
              style={[styles.accountThemeBlock, { borderBottomColor: tokens.rowSepColor }]}
            >
              <View style={styles.accountRowLeft}>
                <View
                  style={[
                    styles.iconTile,
                    { backgroundColor: tokens.iconTilePurpleBg },
                  ]}
                >
                  {mode === "dark" ? (
                    <Moon size={18} color={tokens.iconTilePurpleFg} />
                  ) : (
                    <Sun size={18} color={tokens.iconTilePurpleFg} />
                  )}
                </View>
                <View style={styles.contactTextCol}>
                  <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                    {t("profile.appearanceTitle")}
                  </Text>
                  <Text style={[styles.rowSubText, { color: tokens.textMuted }]}>
                    {t("profile.appearanceSubtitle")}
                  </Text>
                </View>
              </View>

              <View style={styles.themeChipRow}>
                {themeOptions.map((pref) => {
                  const active = themePreference === pref;
                  return (
                    <Pressable
                      key={pref}
                      onPress={() => onSelectThemePreference(pref)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.themeChip,
                        {
                          backgroundColor: active
                            ? tokens.iconTilePurpleFg
                            : tokens.editFieldBg,
                          borderColor: active
                            ? tokens.iconTilePurpleFg
                            : tokens.editFieldBorder,
                        },
                        webNoOutline,
                      ]}
                    >
                      <Text
                        style={[
                          styles.themeChipText,
                          {
                            color: active
                              ? mode === "dark"
                                ? "#080B63"
                                : "#FFFFFF"
                              : tokens.textPrimary,
                          },
                        ]}
                      >
                        {pref.toUpperCase()}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Language Selector (matches Teacher App 4-language grid including Bengali) */}
            {onSelectLocale ? (
              <View
                style={[styles.accountThemeBlock, { borderBottomColor: tokens.rowSepColor }]}
              >
                <View style={styles.accountRowLeft}>
                  <View
                    style={[
                      styles.iconTile,
                      { backgroundColor: tokens.iconTilePurpleBg },
                    ]}
                  >
                    <Globe size={18} color={tokens.iconTilePurpleFg} />
                  </View>
                  <View style={styles.contactTextCol}>
                    <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                      {t("appSettings.language", "Language")}
                    </Text>
                    <Text style={[styles.rowSubText, { color: tokens.textMuted }]}>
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
                        onPress={() => onSelectLocale(code)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={[
                          styles.languageGridItem,
                          !active && {
                            backgroundColor: tokens.editFieldBg,
                            borderColor: tokens.editFieldBorder,
                            borderWidth: 1,
                          },
                          webNoOutline,
                        ]}
                      >
                        {active ? (
                          <LinearGradient
                            colors={["#A52BFF", "#6815F5", "#1535D9"]}
                            style={styles.languagePillBtn}
                          >
                            <Text style={styles.languagePillTextActive}>
                              {nativeLabel}
                            </Text>
                          </LinearGradient>
                        ) : (
                          <View style={styles.languagePillBtn}>
                            <Text
                              style={[
                                styles.languagePillText,
                                { color: tokens.textPrimary },
                              ]}
                            >
                              {nativeLabel}
                            </Text>
                          </View>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* Change Password Row */}
            <Pressable
              onPress={() => {
                setPwdError(null);
                setChangePwdOpen(true);
              }}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.accountRow,
                { borderBottomColor: tokens.rowSepColor, opacity: pressed ? 0.78 : 1 },
                webNoOutline,
              ]}
            >
              <View style={styles.accountRowLeft}>
                <View
                  style={[
                    styles.iconTile,
                    { backgroundColor: tokens.iconTilePurpleBg },
                  ]}
                >
                  <KeyRound size={18} color={tokens.iconTilePurpleFg} />
                </View>
                <View style={styles.contactTextCol}>
                  <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                    {t("profile.changePassword")}
                  </Text>
                  <Text style={[styles.rowSubText, { color: tokens.textMuted }]}>
                    {t("profile.changePasswordSubtitle")}
                  </Text>
                </View>
              </View>
              <ChevronRight size={20} color={tokens.textMuted} />
            </Pressable>

            {/* Push & SMS Alerts Toggle Row */}
            <View
              style={[styles.accountRow, { borderBottomColor: tokens.rowSepColor }]}
            >
              <View style={styles.accountRowLeft}>
                <View
                  style={[
                    styles.iconTile,
                    { backgroundColor: tokens.iconTileBlueBg },
                  ]}
                >
                  <BellRing size={18} color={tokens.iconTileBlueFg} />
                </View>
                <View style={styles.contactTextCol}>
                  <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                    {t("profile.pushSmsAlerts")}
                  </Text>
                  <Text style={[styles.rowSubText, { color: tokens.textMuted }]}>
                    {t("profile.pushSmsAlertsSubtitle")}
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={() => void handleToggleAlerts()}
                disabled={alertsBusy}
                accessibilityRole="switch"
                accessibilityState={{ checked: alertsOn }}
                accessibilityLabel={t("profile.pushSmsAlerts")}
                style={[
                  styles.switchTrack,
                  {
                    backgroundColor: alertsOn
                      ? tokens.switchTrackOn
                      : tokens.switchTrackOff,
                    justifyContent: alertsOn ? "flex-end" : "flex-start",
                  },
                  webNoOutline,
                ]}
              >
                <View
                  style={[
                    styles.switchThumb,
                    { backgroundColor: tokens.switchThumb },
                  ]}
                />
              </Pressable>
            </View>

            {/* Leave Applications Row */}
            {onCreateLeaveRequest ? (
              <Pressable
                onPress={() => setLeaveOpen(true)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.accountRow,
                  { borderBottomColor: tokens.rowSepColor, opacity: pressed ? 0.78 : 1 },
                  webNoOutline,
                ]}
              >
                <View style={styles.accountRowLeft}>
                  <View
                    style={[
                      styles.iconTile,
                      { backgroundColor: tokens.iconTileBlueBg },
                    ]}
                  >
                    <Calendar size={18} color={tokens.iconTileBlueFg} />
                  </View>
                  <View style={styles.contactTextCol}>
                    <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                      {t("profile.leaveRequests")}
                    </Text>
                    <Text style={[styles.rowSubText, { color: tokens.textMuted }]}>
                      {t("profile.leaveRequestsSubtitle")}
                    </Text>
                  </View>
                </View>
                <ChevronRight size={20} color={tokens.textMuted} />
              </Pressable>
            ) : null}

            {/* School Helpdesk Row */}
            <Pressable
              onPress={() => setHelpdeskOpen(true)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.accountRowLast,
                { opacity: pressed ? 0.78 : 1 },
                webNoOutline,
              ]}
            >
              <View style={styles.accountRowLeft}>
                <View
                  style={[
                    styles.iconTile,
                    { backgroundColor: tokens.iconTilePurpleBg },
                  ]}
                >
                  <Headphones size={18} color={tokens.iconTilePurpleFg} />
                </View>
                <View style={styles.contactTextCol}>
                  <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                    {t("profile.schoolHelpdesk")}
                  </Text>
                  <Text style={[styles.rowSubText, { color: tokens.textMuted }]}>
                    {t("profile.schoolHelpdeskSubtitle")}
                  </Text>
                </View>
              </View>
              <ChevronRight size={20} color={tokens.textMuted} />
            </Pressable>
          </View>

          {/* Sign Out Button */}
          <Pressable
            onPress={() => setLogoutModalOpen(true)}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.logoutBtn,
              {
                backgroundColor: tokens.logoutBg,
                borderColor: tokens.logoutBorder,
                opacity: pressed ? 0.85 : 1,
              },
              webNoOutline,
            ]}
          >
            <LogOut size={19} color={tokens.logoutText} />
            <Text style={[styles.logoutBtnText, { color: tokens.logoutText }]}>
              {t("common.signOut")}
            </Text>
          </Pressable>
        </Animated.View>
      </ScrollView>

      {/* Floating Status Toast */}
      {toastMessage ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.toastPill, { opacity: toastOpacity }]}
        >
          <CheckCircle2 size={16} color="#00D9FF" />
          <Text style={styles.toastText}>{toastMessage}</Text>
        </Animated.View>
      ) : null}

      {/* Change Password Modal */}
      <Modal
        visible={changePwdOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setChangePwdOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                {t("profile.changePassword")}
              </Text>
              <Pressable onPress={() => setChangePwdOpen(false)} hitSlop={8}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>

            <TextInput
              value={currentPwd}
              onChangeText={setCurrentPwd}
              secureTextEntry
              autoCapitalize="none"
              placeholder={t("profile.currentPassword")}
              placeholderTextColor={tokens.editFieldPlaceholder}
              style={[
                styles.editInput,
                {
                  backgroundColor: tokens.editFieldBg,
                  borderColor: tokens.editFieldBorder,
                  color: tokens.editFieldText,
                },
                webNoOutline,
              ]}
            />

            <TextInput
              value={newPwd}
              onChangeText={setNewPwd}
              secureTextEntry
              autoCapitalize="none"
              placeholder={t("recovery.newPasswordPlaceholder")}
              placeholderTextColor={tokens.editFieldPlaceholder}
              style={[
                styles.editInput,
                {
                  backgroundColor: tokens.editFieldBg,
                  borderColor: tokens.editFieldBorder,
                  color: tokens.editFieldText,
                },
                webNoOutline,
              ]}
            />

            <TextInput
              value={confirmPwd}
              onChangeText={setConfirmPwd}
              secureTextEntry
              autoCapitalize="none"
              placeholder={t("recovery.confirmPasswordPlaceholder")}
              placeholderTextColor={tokens.editFieldPlaceholder}
              style={[
                styles.editInput,
                {
                  backgroundColor: tokens.editFieldBg,
                  borderColor: tokens.editFieldBorder,
                  color: tokens.editFieldText,
                },
                webNoOutline,
              ]}
            />

            <View style={styles.pwdRulesList}>
              {PASSWORD_REQUIREMENT_KEYS.map((ruleKey) => {
                const met = pwdStrength.rules[ruleKey];
                const labelKey =
                  ruleKey === "length"
                    ? "recovery.reqLength"
                    : ruleKey === "upper"
                      ? "recovery.reqUpper"
                      : ruleKey === "lower"
                        ? "recovery.reqLower"
                        : ruleKey === "number"
                          ? "recovery.reqNumber"
                          : "recovery.reqSpecial";
                return (
                  <View key={ruleKey} style={styles.pwdRuleRow}>
                    <Check
                      size={13}
                      color={met ? tokens.verifiedText : tokens.textMuted}
                    />
                    <Text
                      style={[
                        styles.pwdRuleText,
                        { color: met ? tokens.textPrimary : tokens.textMuted },
                      ]}
                    >
                      {t(labelKey)}
                    </Text>
                  </View>
                );
              })}
            </View>

            {pwdError ? (
              <Text style={[styles.errorText, { color: tokens.logoutText }]}>
                {pwdError}
              </Text>
            ) : null}

            <Pressable
              onPress={() => void handlePasswordSubmit()}
              disabled={pwdBusy}
              style={[styles.saveEditWrap, webNoOutline]}
            >
              <LinearGradient
                colors={tokens.ctaGradient}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={styles.saveEditGrad}
              >
                <Text style={styles.saveEditText}>
                  {pwdBusy ? t("recovery.updatingPassword") : t("recovery.updatePassword")}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Leave Applications Modal */}
      <Modal
        visible={leaveOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setLeaveOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                {t("profile.leaveRequests")}
              </Text>
              <Pressable onPress={() => setLeaveOpen(false)} hitSlop={8}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.dateRow}>
              <TextInput
                value={fromDate}
                onChangeText={setFromDate}
                placeholder={t("campus.fromDate")}
                placeholderTextColor={tokens.editFieldPlaceholder}
                style={[
                  styles.editInput,
                  styles.halfInput,
                  {
                    backgroundColor: tokens.editFieldBg,
                    borderColor: tokens.editFieldBorder,
                    color: tokens.editFieldText,
                  },
                  webNoOutline,
                ]}
              />
              <TextInput
                value={toDate}
                onChangeText={setToDate}
                placeholder={t("campus.toDate")}
                placeholderTextColor={tokens.editFieldPlaceholder}
                style={[
                  styles.editInput,
                  styles.halfInput,
                  {
                    backgroundColor: tokens.editFieldBg,
                    borderColor: tokens.editFieldBorder,
                    color: tokens.editFieldText,
                  },
                  webNoOutline,
                ]}
              />
            </View>

            <TextInput
              value={leaveReason}
              onChangeText={setLeaveReason}
              placeholder={t("campus.leaveReason")}
              placeholderTextColor={tokens.editFieldPlaceholder}
              multiline
              style={[
                styles.editInput,
                styles.multiInput,
                {
                  backgroundColor: tokens.editFieldBg,
                  borderColor: tokens.editFieldBorder,
                  color: tokens.editFieldText,
                },
                webNoOutline,
              ]}
            />

            <Pressable
              onPress={() => void handleLeaveSubmit()}
              disabled={leaveBusy || leaveReason.trim().length < 5}
              style={[
                styles.saveEditWrap,
                { opacity: leaveBusy || leaveReason.trim().length < 5 ? 0.65 : 1 },
                webNoOutline,
              ]}
            >
              <LinearGradient
                colors={tokens.ctaGradient}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={styles.saveEditGrad}
              >
                <Text style={styles.saveEditText}>{t("common.submit")}</Text>
              </LinearGradient>
            </Pressable>

            <ScrollView style={styles.modalList}>
              {leaveRequests.slice(0, 5).map((item) => (
                <View
                  key={item.id}
                  style={[styles.modalListItem, { borderColor: tokens.rowSepColor }]}
                >
                  <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                    {item.fromDate.slice(0, 10)} → {item.toDate.slice(0, 10)} ({item.status})
                  </Text>
                  <Text style={[styles.rowSubText, { color: tokens.textMuted }]}>
                    {item.reason}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* School Helpdesk Modal */}
      <Modal
        visible={helpdeskOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setHelpdeskOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                {t("profile.schoolHelpdesk")}
              </Text>
              <Pressable onPress={() => setHelpdeskOpen(false)} hitSlop={8}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>

            {onCreateSupportTicket ? (
              <>
                <TextInput
                  value={ticketSubject}
                  onChangeText={setTicketSubject}
                  placeholder={t("campus.ticketSubject")}
                  placeholderTextColor={tokens.editFieldPlaceholder}
                  style={[
                    styles.editInput,
                    {
                      backgroundColor: tokens.editFieldBg,
                      borderColor: tokens.editFieldBorder,
                      color: tokens.editFieldText,
                    },
                    webNoOutline,
                  ]}
                />

                <TextInput
                  value={ticketBody}
                  onChangeText={setTicketBody}
                  placeholder={t("campus.ticketDescription")}
                  placeholderTextColor={tokens.editFieldPlaceholder}
                  multiline
                  style={[
                    styles.editInput,
                    styles.multiInput,
                    {
                      backgroundColor: tokens.editFieldBg,
                      borderColor: tokens.editFieldBorder,
                      color: tokens.editFieldText,
                    },
                    webNoOutline,
                  ]}
                />

                <Pressable
                  onPress={() => void handleTicketSubmit()}
                  disabled={
                    ticketBusy ||
                    ticketSubject.trim().length < 3 ||
                    ticketBody.trim().length < 5
                  }
                  style={[
                    styles.saveEditWrap,
                    {
                      opacity:
                        ticketBusy ||
                        ticketSubject.trim().length < 3 ||
                        ticketBody.trim().length < 5
                          ? 0.65
                          : 1,
                    },
                    webNoOutline,
                  ]}
                >
                  <LinearGradient
                    colors={tokens.ctaGradient}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={styles.saveEditGrad}
                  >
                    <Text style={styles.saveEditText}>
                      {t("campus.createTicket")}
                    </Text>
                  </LinearGradient>
                </Pressable>
              </>
            ) : null}

            <ScrollView style={styles.modalList}>
              {supportTickets.length === 0 ? (
                <Text style={[styles.rowSubText, { color: tokens.textMuted }]}>
                  {t("common.noData")}
                </Text>
              ) : (
                supportTickets.slice(0, 5).map((tk) => (
                  <View
                    key={tk.id}
                    style={[styles.modalListItem, { borderColor: tokens.rowSepColor }]}
                  >
                    <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                      {tk.ticketCode} • {tk.subject}
                    </Text>
                    <Text style={[styles.rowSubText, { color: tokens.textMuted }]}>
                      {tk.status} · {tk.priority}
                    </Text>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Logout Confirmation Modal */}
      <Modal
        visible={logoutModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setLogoutModalOpen(false)}
      >
        <View style={styles.confirmOverlay}>
          <View
            style={[
              styles.confirmCard,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.confirmIconCircle}>
              <LogOut size={24} color="#DC2626" />
            </View>
            <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
              {t("profile.signOutConfirmTitle")}
            </Text>
            <Text
              style={[
                styles.rowSubText,
                { color: tokens.textMuted, textAlign: "center" },
              ]}
            >
              {t("profile.signOutConfirmBody")}
            </Text>

            <View style={styles.editActionsRow}>
              <Pressable
                onPress={() => setLogoutModalOpen(false)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.cancelEditBtn,
                  {
                    borderColor: tokens.editFieldBorder,
                    opacity: pressed ? 0.8 : 1,
                  },
                  webNoOutline,
                ]}
              >
                <Text style={[styles.cancelEditText, { color: tokens.textPrimary }]}>
                  {t("common.cancel")}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setLogoutModalOpen(false);
                  void onSignOut();
                }}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.confirmLogoutBtn,
                  { opacity: pressed ? 0.88 : 1 },
                  webNoOutline,
                ]}
              >
                <Text style={styles.confirmLogoutText}>{t("common.signOut")}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: { paddingBottom: 40 },
  headerContainer: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 46,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "hidden",
  },
  topAppBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: SPACING.xs,
    marginBottom: SPACING.sm,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.14)",
  },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingBottom: 2,
  },
  pageTitle: {
    fontFamily: BRAND_FONT_BOLD,
    color: "#FFFFFF",
    fontSize: 26,
    lineHeight: 32,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  overlapWrap: {
    paddingHorizontal: SPACING.lg,
    marginTop: -28,
    zIndex: 20,
  },
  identityGlassCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    shadowColor: "#080B63",
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 20,
    elevation: 4,
  },
  identityLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  avatarRing: {
    width: 56,
    height: 56,
    borderRadius: 28,
    padding: 2.5,
    flexShrink: 0,
  },
  avatarInnerNavy: {
    flex: 1,
    borderRadius: 26,
    backgroundColor: "#080B63",
    alignItems: "center",
    justifyContent: "center",
  },
  identityTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  identityName: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 17,
    fontWeight: "700",
  },
  identityMeta: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 12.5,
  },
  identityMonoId: {
    fontWeight: "700",
    fontSize: 12,
  },
  verifiedPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    flexShrink: 0,
  },
  verifiedText: {
    fontSize: 12,
    fontWeight: "700",
  },
  mainBody: {
    paddingHorizontal: SPACING.lg,
    marginTop: SPACING.lg,
    gap: SPACING.lg,
  },
  sectionBlock: {
    gap: SPACING.sm,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 15,
    fontWeight: "700",
  },
  sectionCountText: {
    fontSize: 12,
    fontWeight: "700",
  },
  childrenList: {
    gap: 10,
  },
  childCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  childLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  childAvatarImg: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  childAvatarFallback: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  childAvatarInitials: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  childTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  childName: {
    fontSize: 15,
    fontWeight: "700",
  },
  childMeta: {
    fontSize: 12,
  },
  dashCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: 8,
    shadowColor: "#080B63",
    shadowOpacity: 0.07,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 2,
  },
  editingBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  editingBadgeText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  contactRowLast: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingTop: 11,
  },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  contactTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  contactLabel: {
    fontSize: 12,
  },
  contactValue: {
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
  },
  editForm: {
    gap: 12,
    paddingTop: 4,
  },
  fieldGroup: {
    gap: 4,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  editInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  multiInput: {
    minHeight: 72,
    textAlignVertical: "top",
  },
  halfInput: {
    flex: 1,
  },
  dateRow: {
    flexDirection: "row",
    gap: 8,
  },
  editActionsRow: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 4,
  },
  cancelEditBtn: {
    flex: 1,
    height: 42,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelEditText: {
    fontSize: 14,
    fontWeight: "700",
  },
  saveEditWrap: {
    flex: 1,
  },
  saveEditGrad: {
    height: 42,
    borderRadius: RADII.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
  },
  saveEditText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  accountThemeBlock: {
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  themeChipRow: {
    flexDirection: "row",
    gap: 8,
    paddingLeft: 48,
  },
  languageGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingLeft: 48,
  },
  languageGridItem: {
    width: "47.5%",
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
  languagePillTextActive: {
    fontSize: 12.5,
    fontFamily: BRAND_FONT_BOLD,
    color: "#FFFFFF",
  },
  languagePillText: {
    fontSize: 12.5,
    fontFamily: BRAND_FONT_FAMILY,
  },
  themeChip: {
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  themeChipText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  accountRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  accountRowLast: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingTop: 11,
  },
  accountRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  rowSubText: {
    fontSize: 12,
    lineHeight: 17,
  },
  switchTrack: {
    width: 44,
    height: 24,
    borderRadius: 12,
    padding: 2,
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
  },
  switchThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    shadowColor: "#000000",
    shadowOpacity: 0.16,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 2,
    elevation: 2,
  },
  logoutBtn: {
    height: 48,
    borderRadius: RADII.pill,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  logoutBtnText: {
    fontSize: 15,
    fontWeight: "700",
  },
  toastPill: {
    position: "absolute",
    bottom: 24,
    alignSelf: "center",
    backgroundColor: "#080B63",
    borderRadius: RADII.pill,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    shadowColor: "#000000",
    shadowOpacity: 0.22,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 6,
  },
  toastText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(8, 11, 99, 0.58)",
    justifyContent: "center",
    padding: SPACING.lg,
  },
  modalCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.xl,
    gap: 12,
    maxHeight: "82%",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitle: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 18,
    fontWeight: "800",
  },
  pwdRulesList: {
    gap: 4,
  },
  pwdRuleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pwdRuleText: {
    fontSize: 12,
  },
  modalList: {
    maxHeight: 160,
  },
  modalListItem: {
    borderTopWidth: 1,
    paddingVertical: 8,
    gap: 2,
  },
  confirmOverlay: {
    flex: 1,
    backgroundColor: "rgba(8, 11, 99, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: SPACING.xl,
  },
  confirmCard: {
    width: "100%",
    maxWidth: 310,
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.xl,
    alignItems: "center",
    gap: 12,
  },
  confirmIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#FEF2F2",
    alignItems: "center",
    justifyContent: "center",
  },
  confirmLogoutBtn: {
    flex: 1,
    height: 42,
    borderRadius: RADII.pill,
    backgroundColor: "#DC2626",
    alignItems: "center",
    justifyContent: "center",
  },
  confirmLogoutText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
});
