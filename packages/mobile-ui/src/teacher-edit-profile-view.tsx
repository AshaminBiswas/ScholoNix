import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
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
  AlertCircle,
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  Layers,
  Lock,
  Phone,
  ShieldCheck,
  User,
  UserCog,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  type ResolvedThemeMode,
  type TeacherProfileBloodGroup,
  type TeacherProfileDTO,
  type TeacherProfileGender,
  type TeacherProfileMaritalStatus,
  type UpdateTeacherProfilePayload,
} from "@scholonix/mobile-shared";

export interface TeacherEditProfileViewProps {
  mode: ResolvedThemeMode;
  profile: TeacherProfileDTO | null;
  loading: boolean;
  refreshing: boolean;
  saving: boolean;
  uploadingPhoto: boolean;
  errorMessage: string | null;
  resolveAssetUrl?: (url: string) => string;
  onRefresh: () => void;
  onSaveProfile: (payload: UpdateTeacherProfilePayload) => Promise<boolean>;
  onUploadPhoto: (formData: FormData, fileName: string) => Promise<boolean>;
  onDone: () => void;
}

const GENDERS: readonly TeacherProfileGender[] = ["Female", "Male", "Other"];
const BLOOD_GROUPS: readonly TeacherProfileBloodGroup[] = [
  "O+",
  "O-",
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
];
const MARITAL_STATUSES: readonly TeacherProfileMaritalStatus[] = [
  "Married",
  "Single",
  "Prefer not to say",
];

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "T";
  if (parts.length === 1) return (parts[0] ?? "T").slice(0, 2).toUpperCase();
  return `${parts[0]?.[0] ?? ""}${parts[parts.length - 1]?.[0] ?? ""}`.toUpperCase();
}

export function TeacherEditProfileView({
  mode,
  profile,
  loading,
  refreshing,
  saving,
  uploadingPhoto,
  errorMessage,
  resolveAssetUrl,
  onRefresh,
  onSaveProfile,
  onUploadPhoto,
  onDone,
}: TeacherEditProfileViewProps) {
  const { t } = useTranslation();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);

  const [fullName, setFullName] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState<TeacherProfileGender>("Female");
  const [bloodGroup, setBloodGroup] = useState<TeacherProfileBloodGroup>("O+");
  const [maritalStatus, setMaritalStatus] = useState<TeacherProfileMaritalStatus>("Married");
  const [currentAddress, setCurrentAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [permanentAddress, setPermanentAddress] = useState("");

  const [isDirty, setIsDirty] = useState(false);
  const [photoStatus, setPhotoStatus] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpErr, setOtpErr] = useState<string | null>(null);

  const [discardModalOpen, setDiscardModalOpen] = useState(false);
  const [successModalOpen, setSuccessModalOpen] = useState(false);

  const originalPhone = profile?.contact.phone ?? "";
  const originalEmail = profile?.contact.email ?? "";

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.personal.fullName);
    setDob(profile.personal.dob);
    setGender(profile.personal.gender);
    setBloodGroup(profile.personal.bloodGroup);
    setMaritalStatus(profile.personal.maritalStatus);
    setCurrentAddress(profile.personal.currentAddress);
    setPhone(profile.contact.phone);
    setEmail(profile.contact.email);
    setEmergencyContact(profile.contact.emergencyContact);
    setPermanentAddress(profile.contact.permanentAddress);
    setIsDirty(false);
  }, [profile]);

  const resolvedAvatar = useMemo(() => {
    if (!profile?.avatarUrl) return null;
    return resolveAssetUrl ? resolveAssetUrl(profile.avatarUrl) : profile.avatarUrl;
  }, [profile?.avatarUrl, resolveAssetUrl]);

  const handleChoosePhoto = () => {
    if (Platform.OS !== "web" || typeof document === "undefined") {
      setPhotoStatus("Use web portal or update via admin on mobile.");
      return;
    }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/webp";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      if (!ALLOWED_MIME.has(file.type)) {
        setPhotoStatus("Only JPG, PNG, or WEBP images are allowed.");
        return;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        setPhotoStatus("File exceeds 5 MB limit.");
        return;
      }
      setPhotoStatus(`Uploading ${file.name}...`);
      const formData = new FormData();
      formData.append("file", file);
      const ok = await onUploadPhoto(formData, file.name);
      setPhotoStatus(ok ? file.name : "Upload failed. Try again.");
    };
    input.click();
  };

  const validateAndSubmit = async () => {
    const trimmedName = fullName.trim();
    const trimmedDob = dob.trim();
    const trimmedAddr = currentAddress.trim();
    const trimmedPhone = phone.trim();
    const trimmedEmail = email.trim();
    const trimmedEmergency = emergencyContact.trim();

    if (!trimmedName || !trimmedDob || !trimmedAddr || !trimmedEmergency) {
      setLocalError("Please fill in all required fields marked with *.");
      return;
    }
    if (trimmedPhone.replace(/\D/g, "").length < 10) {
      setLocalError("Please enter a valid 10+ digit mobile number.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setLocalError("Please enter a valid email address.");
      return;
    }
    setLocalError(null);

    const origPhoneDigits = originalPhone.replace(/\D/g, "");
    const nextPhoneDigits = trimmedPhone.replace(/\D/g, "");
    const contactChanged =
      (origPhoneDigits !== "" && nextPhoneDigits !== origPhoneDigits) ||
      (originalEmail.trim() !== "" &&
        trimmedEmail.toLowerCase() !== originalEmail.trim().toLowerCase());

    if (contactChanged) {
      setOtpCode("");
      setOtpErr(null);
      setOtpModalOpen(true);
      return;
    }

    const ok = await onSaveProfile({
      fullName: trimmedName,
      dob: trimmedDob,
      gender,
      bloodGroup,
      maritalStatus,
      currentAddress: trimmedAddr,
      phone: trimmedPhone,
      email: trimmedEmail,
      emergencyContact: trimmedEmergency,
      permanentAddress: permanentAddress.trim(),
    });
    if (ok) {
      setIsDirty(false);
      setSuccessModalOpen(true);
    }
  };

  const handleConfirmOtp = async () => {
    const cleanOtp = otpCode.replace(/\D/g, "");
    if (cleanOtp.length < 6) {
      setOtpErr("Enter a 6-digit verification code.");
      return;
    }
    setOtpErr(null);
    const ok = await onSaveProfile({
      fullName: fullName.trim(),
      dob: dob.trim(),
      gender,
      bloodGroup,
      maritalStatus,
      currentAddress: currentAddress.trim(),
      phone: phone.trim(),
      email: email.trim(),
      emergencyContact: emergencyContact.trim(),
      permanentAddress: permanentAddress.trim(),
      otpCode: cleanOtp,
    });
    if (ok) {
      setOtpModalOpen(false);
      setIsDirty(false);
      setSuccessModalOpen(true);
    } else {
      setOtpErr("Verification failed. Please check the code and retry.");
    }
  };

  const handleCancel = () => {
    if (isDirty) {
      setDiscardModalOpen(true);
    } else {
      onDone();
    }
  };

  const displayedError = localError || errorMessage;
  const employment = profile?.employment;
  const activity = profile?.activity ?? [];
  const storageLabel =
    profile?.storage.activeProvider === "r2"
      ? "Cloudflare R2"
      : profile?.storage.activeProvider === "imagekit"
        ? "ImageKit"
        : "Secure Vault";

  const inputStyle = [
    styles.input,
    {
      backgroundColor: tokens.tileBg,
      borderColor: tokens.surfaceBorder,
      color: tokens.textPrimary,
    },
    webNoOutline,
  ];

  return (
    <LinearGradient colors={tokens.canvasGradient} style={styles.root}>
      {/* Cosmic Header — Parent App exact, NO back button, NO standalone theme toggle */}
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
            <SvgLinearGradient id="editProfWave" x1="0%" y1="100%" x2="100%" y2="0%">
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
            stroke="url(#editProfWave)"
            strokeWidth={1.6}
          />
        </Svg>

        <SafeAreaView edges={["top"]}>
          <View style={styles.heroRow}>
            <View style={styles.heroIconBox}>
              <UserCog size={22} color="#FFFFFF" />
            </View>
            <View style={styles.heroCopy}>
              <Text style={styles.heroTitle} numberOfLines={1}>
                {t("editProfile.title")}
              </Text>
              <Text style={styles.heroSubtitle} numberOfLines={1}>
                {t("editProfile.subtitle")}
              </Text>
            </View>
          </View>
        </SafeAreaView>
      </LinearGradient>

      {/* Main Content — positive top padding, zero overlap */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={tokens.primary}
          />
        }
      >
        {loading && !profile ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={tokens.primary} />
          </View>
        ) : (
          <>
            {/* Profile Photo Card */}
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.photoRow}>
                <View
                  style={[
                    styles.avatarCircle,
                    { backgroundColor: tokens.lavenderBg, borderColor: tokens.primary },
                  ]}
                >
                  {resolvedAvatar ? (
                    <Image
                      source={{ uri: resolvedAvatar }}
                      style={styles.avatarImage}
                      resizeMode="cover"
                      accessibilityLabel="Teacher profile photo"
                    />
                  ) : (
                    <Text style={[styles.avatarInitials, { color: tokens.primary }]}>
                      {getInitials(fullName || profile?.personal.fullName || "T")}
                    </Text>
                  )}
                </View>

                <View style={styles.photoMeta}>
                  <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                    {t("editProfile.profilePhoto")}
                  </Text>
                  <View style={styles.photoActionRow}>
                    <Pressable
                      onPress={handleChoosePhoto}
                      disabled={uploadingPhoto}
                      accessibilityRole="button"
                      style={[
                        styles.chooseBtn,
                        { backgroundColor: tokens.lavenderBg, borderColor: tokens.tileBorder },
                        webNoOutline,
                      ]}
                    >
                      {uploadingPhoto ? (
                        <ActivityIndicator size="small" color={tokens.primary} />
                      ) : (
                        <Camera size={14} color={tokens.primary} />
                      )}
                      <Text style={[styles.chooseBtnText, { color: tokens.primary }]}>
                        {t("editProfile.choosePhoto")}
                      </Text>
                    </Pressable>
                    <View style={[styles.storageChip, { backgroundColor: tokens.blueTintBg }]}>
                      <Text style={[styles.storageChipText, { color: tokens.blueTintText }]}>
                        {storageLabel}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.helperText, { color: tokens.textMuted }]} numberOfLines={1}>
                    {photoStatus || t("editProfile.photoHint")}
                  </Text>
                </View>
              </View>
            </View>

            {/* Personal Details Card */}
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.cardHeaderRow}>
                <User size={17} color={tokens.primary} />
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  {t("editProfile.personalDetails")}
                </Text>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: tokens.textMuted }]}>Full Name *</Text>
                <TextInput
                  value={fullName}
                  onChangeText={(v) => {
                    setFullName(v);
                    setIsDirty(true);
                  }}
                  placeholder="Enter full name"
                  placeholderTextColor={tokens.textMuted}
                  style={inputStyle}
                />
              </View>

              <View style={styles.twoCol}>
                <View style={[styles.fieldGroup, styles.flex1]}>
                  <Text style={[styles.label, { color: tokens.textMuted }]}>Date of Birth *</Text>
                  <TextInput
                    value={dob}
                    onChangeText={(v) => {
                      setDob(v);
                      setIsDirty(true);
                    }}
                    placeholder="12 Jul 1990"
                    placeholderTextColor={tokens.textMuted}
                    style={inputStyle}
                  />
                </View>
                <View style={[styles.fieldGroup, styles.flex1]}>
                  <Text style={[styles.label, { color: tokens.textMuted }]}>Gender *</Text>
                  <View style={styles.pillWrap}>
                    {GENDERS.map((g) => {
                      const active = gender === g;
                      return (
                        <Pressable
                          key={g}
                          onPress={() => {
                            setGender(g);
                            setIsDirty(true);
                          }}
                          accessibilityRole="button"
                          style={[
                            styles.miniPill,
                            {
                              backgroundColor: active ? tokens.deepPurple : tokens.tileBg,
                              borderColor: active ? tokens.deepPurple : tokens.surfaceBorder,
                            },
                            webNoOutline,
                          ]}
                        >
                          <Text
                            style={[
                              styles.miniPillText,
                              { color: active ? "#FFFFFF" : tokens.textSecondary },
                            ]}
                          >
                            {g}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: tokens.textMuted }]}>Blood Group</Text>
                <View style={styles.pillWrap}>
                  {BLOOD_GROUPS.map((bg) => {
                    const active = bloodGroup === bg;
                    return (
                      <Pressable
                        key={bg}
                        onPress={() => {
                          setBloodGroup(bg);
                          setIsDirty(true);
                        }}
                        accessibilityRole="button"
                        style={[
                          styles.miniPill,
                          {
                            backgroundColor: active ? tokens.deepPurple : tokens.tileBg,
                            borderColor: active ? tokens.deepPurple : tokens.surfaceBorder,
                          },
                          webNoOutline,
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniPillText,
                            { color: active ? "#FFFFFF" : tokens.textSecondary },
                          ]}
                        >
                          {bg}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: tokens.textMuted }]}>Marital Status</Text>
                <View style={styles.pillWrap}>
                  {MARITAL_STATUSES.map((ms) => {
                    const active = maritalStatus === ms;
                    return (
                      <Pressable
                        key={ms}
                        onPress={() => {
                          setMaritalStatus(ms);
                          setIsDirty(true);
                        }}
                        accessibilityRole="button"
                        style={[
                          styles.miniPill,
                          {
                            backgroundColor: active ? tokens.deepPurple : tokens.tileBg,
                            borderColor: active ? tokens.deepPurple : tokens.surfaceBorder,
                          },
                          webNoOutline,
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniPillText,
                            { color: active ? "#FFFFFF" : tokens.textSecondary },
                          ]}
                        >
                          {ms}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: tokens.textMuted }]}>Current Address *</Text>
                <TextInput
                  value={currentAddress}
                  onChangeText={(v) => {
                    setCurrentAddress(v);
                    setIsDirty(true);
                  }}
                  placeholder="Enter current residential address"
                  placeholderTextColor={tokens.textMuted}
                  multiline
                  numberOfLines={2}
                  style={[...inputStyle, styles.textarea]}
                />
              </View>
            </View>

            {/* Contact Details Card */}
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.cardHeaderBetween}>
                <View style={styles.cardHeaderRow}>
                  <Phone size={17} color={tokens.primary} />
                  <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                    {t("editProfile.contactDetails")}
                  </Text>
                </View>
                <View style={[styles.warnBadge, { backgroundColor: tokens.warningTintBg }]}>
                  <Text style={[styles.warnBadgeText, { color: tokens.warningTintText }]}>
                    {t("editProfile.otpBadge")}
                  </Text>
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: tokens.textMuted }]}>Mobile Number *</Text>
                <TextInput
                  value={phone}
                  onChangeText={(v) => {
                    setPhone(v);
                    setIsDirty(true);
                  }}
                  placeholder="+91 98765 43210"
                  placeholderTextColor={tokens.textMuted}
                  keyboardType="phone-pad"
                  style={inputStyle}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: tokens.textMuted }]}>Email Address *</Text>
                <TextInput
                  value={email}
                  onChangeText={(v) => {
                    setEmail(v);
                    setIsDirty(true);
                  }}
                  placeholder="teacher@school.edu"
                  placeholderTextColor={tokens.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  style={inputStyle}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: tokens.textMuted }]}>Emergency Contact *</Text>
                <TextInput
                  value={emergencyContact}
                  onChangeText={(v) => {
                    setEmergencyContact(v);
                    setIsDirty(true);
                  }}
                  placeholder="+91 98301 55420 (Spouse / Parent)"
                  placeholderTextColor={tokens.textMuted}
                  style={inputStyle}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: tokens.textMuted }]}>Permanent Address</Text>
                <TextInput
                  value={permanentAddress}
                  onChangeText={(v) => {
                    setPermanentAddress(v);
                    setIsDirty(true);
                  }}
                  placeholder="Optional permanent address"
                  placeholderTextColor={tokens.textMuted}
                  multiline
                  numberOfLines={2}
                  style={[...inputStyle, styles.textarea]}
                />
              </View>
            </View>

            {/* Read-Only Employment Details Card */}
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.cardHeaderBetween}>
                <View style={styles.cardHeaderRow}>
                  <Lock size={17} color={tokens.primary} />
                  <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                    {t("editProfile.employmentDetails")}
                  </Text>
                </View>
                <View style={[styles.roBadge, { backgroundColor: tokens.tileBg }]}>
                  <Text style={[styles.roBadgeText, { color: tokens.textMuted }]}>
                    {t("editProfile.adminManaged")}
                  </Text>
                </View>
              </View>

              <View style={styles.roGrid}>
                {[
                  { label: "Employee ID", value: employment?.employeeId ?? "—" },
                  { label: "Designation", value: employment?.designation ?? "—" },
                  { label: "Department", value: employment?.department ?? "—" },
                  { label: "Joining Date", value: employment?.joiningDate ?? "—" },
                ].map((item) => (
                  <View
                    key={item.label}
                    style={[
                      styles.roCell,
                      { backgroundColor: tokens.tileBg, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <Text style={[styles.roLabel, { color: tokens.textMuted }]}>{item.label}</Text>
                    <Text
                      style={[styles.roValue, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {item.value}
                    </Text>
                  </View>
                ))}
              </View>

              {employment?.subjects && employment.subjects.length > 0 ? (
                <View style={styles.subStrip}>
                  <View style={styles.cardHeaderRow}>
                    <BookOpen size={13} color={tokens.primary} />
                    <Text style={[styles.label, { color: tokens.textMuted }]}>Subjects</Text>
                  </View>
                  <View style={styles.pillWrap}>
                    {employment.subjects.map((s) => (
                      <View
                        key={s}
                        style={[
                          styles.tagPill,
                          { backgroundColor: tokens.lavenderBg, borderColor: tokens.tileBorder },
                        ]}
                      >
                        <Text style={[styles.tagPillText, { color: tokens.primary }]}>{s}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}

              {employment?.assignedClasses && employment.assignedClasses.length > 0 ? (
                <View style={styles.subStrip}>
                  <View style={styles.cardHeaderRow}>
                    <Layers size={13} color={tokens.electricBlue} />
                    <Text style={[styles.label, { color: tokens.textMuted }]}>
                      Assigned Classes
                    </Text>
                  </View>
                  <View style={styles.pillWrap}>
                    {employment.assignedClasses.map((c) => (
                      <View
                        key={c}
                        style={[styles.tagPill, { backgroundColor: tokens.blueTintBg }]}
                      >
                        <Text style={[styles.tagPillText, { color: tokens.blueTintText }]}>
                          {c}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}
            </View>

            {/* Error Banner */}
            {displayedError ? (
              <View style={[styles.errorBanner, { backgroundColor: tokens.pinkTintBg }]}>
                <AlertCircle size={16} color={tokens.pinkTintText} />
                <Text style={[styles.errorBannerText, { color: tokens.pinkTintText }]}>
                  {displayedError}
                </Text>
              </View>
            ) : null}

            {/* Action Buttons */}
            <View style={styles.actionRow}>
              <Pressable
                onPress={handleCancel}
                disabled={saving}
                accessibilityRole="button"
                style={[
                  styles.cancelBtn,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  webNoOutline,
                ]}
              >
                <Text style={[styles.cancelBtnText, { color: tokens.textPrimary }]}>
                  {t("editProfile.cancel")}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void validateAndSubmit()}
                disabled={saving}
                accessibilityRole="button"
                style={[styles.saveBtnWrap, webNoOutline]}
              >
                <LinearGradient
                  colors={["#7028E4", "#4920B8"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.saveBtn}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.saveBtnText}>{t("editProfile.saveChanges")}</Text>
                  )}
                </LinearGradient>
              </Pressable>
            </View>

            {/* Recent Activity History */}
            {activity.length > 0 ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={styles.cardHeaderRow}>
                  <Clock size={16} color={tokens.primary} />
                  <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                    {t("editProfile.activityHistory")}
                  </Text>
                </View>
                {activity.slice(0, 5).map((item) => (
                  <View
                    key={item.id}
                    style={[
                      styles.activityRow,
                      { borderTopColor: tokens.surfaceBorder },
                    ]}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={[styles.activityTitle, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {item.title}
                      </Text>
                      <Text
                        style={[styles.helperText, { color: tokens.textMuted }]}
                        numberOfLines={1}
                      >
                        {item.description}
                      </Text>
                    </View>
                    <Text style={[styles.activityDate, { color: tokens.textMuted }]}>
                      {item.dateLabel}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Contact Change OTP Modal */}
      <Modal
        visible={otpModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setOtpModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <ShieldCheck size={19} color={tokens.primary} />
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                {t("editProfile.verifyContactTitle")}
              </Text>
            </View>
            <Text style={[styles.modalDesc, { color: tokens.textMuted }]}>
              Enter the 6-digit OTP sent to confirm your updated mobile number or email address.
            </Text>
            <TextInput
              value={otpCode}
              onChangeText={(v) => setOtpCode(v.replace(/\D/g, "").slice(0, 6))}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="123456"
              placeholderTextColor={tokens.textMuted}
              style={[...inputStyle, styles.otpInput]}
            />
            {otpErr ? (
              <Text style={[styles.helperText, { color: tokens.pinkTintText }]}>{otpErr}</Text>
            ) : null}
            <View style={styles.actionRow}>
              <Pressable
                onPress={() => setOtpModalOpen(false)}
                accessibilityRole="button"
                style={[
                  styles.cancelBtn,
                  { backgroundColor: tokens.tileBg, borderColor: tokens.surfaceBorder },
                  webNoOutline,
                ]}
              >
                <Text style={[styles.cancelBtnText, { color: tokens.textPrimary }]}>
                  {t("editProfile.cancel")}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void handleConfirmOtp()}
                disabled={saving}
                accessibilityRole="button"
                style={[styles.saveBtnWrap, webNoOutline]}
              >
                <LinearGradient
                  colors={["#7028E4", "#4920B8"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.saveBtn}
                >
                  <Text style={styles.saveBtnText}>Verify & Save</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Discard Changes Modal */}
      <Modal
        visible={discardModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDiscardModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
              {t("editProfile.discardTitle")}
            </Text>
            <Text style={[styles.modalDesc, { color: tokens.textMuted }]}>
              You have unsaved profile edits. Leaving now will discard them.
            </Text>
            <View style={styles.actionRow}>
              <Pressable
                onPress={() => setDiscardModalOpen(false)}
                accessibilityRole="button"
                style={[
                  styles.cancelBtn,
                  { backgroundColor: tokens.tileBg, borderColor: tokens.surfaceBorder },
                  webNoOutline,
                ]}
              >
                <Text style={[styles.cancelBtnText, { color: tokens.textPrimary }]}>
                  Keep Editing
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setDiscardModalOpen(false);
                  onDone();
                }}
                accessibilityRole="button"
                style={[
                  styles.discardBtn,
                  { backgroundColor: tokens.pinkTintBg },
                  webNoOutline,
                ]}
              >
                <Text style={[styles.discardBtnText, { color: tokens.pinkTintText }]}>
                  Discard
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Profile Updated Confirmation Modal */}
      <Modal
        visible={successModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setSuccessModalOpen(false);
          onDone();
        }}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <CheckCircle2 size={20} color={tokens.success} />
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                {t("editProfile.profileUpdatedTitle")}
              </Text>
            </View>
            <Text style={[styles.modalDesc, { color: tokens.textMuted }]}>
              Your profile changes have been saved and synced with your school account.
            </Text>
            <Pressable
              onPress={() => {
                setSuccessModalOpen(false);
                onDone();
              }}
              accessibilityRole="button"
              style={[styles.fullBtnWrap, webNoOutline]}
            >
              <LinearGradient
                colors={["#7028E4", "#4920B8"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.saveBtn}
              >
                <Text style={styles.saveBtnText}>Return to Profile</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hero: {
    paddingHorizontal: 16,
    paddingBottom: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "hidden",
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingTop: 10,
  },
  heroIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.20)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroCopy: { flex: 1, minWidth: 0 },
  heroTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -0.3,
  },
  heroSubtitle: {
    fontSize: 12,
    fontWeight: "500",
    color: "rgba(255,255,255,0.92)",
    marginTop: 2,
  },
  scroll: { flex: 1 },
  content: {
    padding: 16,
    paddingTop: 16,
    paddingBottom: 112,
    gap: 14,
  },
  loadingWrap: {
    paddingVertical: 64,
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 11,
  },
  photoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  avatarCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: {
    width: "100%",
    height: "100%",
  },
  avatarInitials: {
    fontSize: 22,
    fontWeight: "800",
  },
  photoMeta: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  photoActionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  chooseBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  chooseBtnText: {
    fontSize: 12,
    fontWeight: "700",
  },
  storageChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  storageChipText: {
    fontSize: 10,
    fontWeight: "700",
  },
  helperText: {
    fontSize: 11,
    fontWeight: "500",
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  cardHeaderBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap",
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  fieldGroup: { gap: 5 },
  flex1: { flex: 1 },
  twoCol: {
    flexDirection: "row",
    gap: 10,
    flexWrap: "wrap",
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    fontWeight: "500",
  },
  textarea: {
    minHeight: 62,
    textAlignVertical: "top",
  },
  pillWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  miniPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  miniPillText: {
    fontSize: 12,
    fontWeight: "600",
  },
  warnBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  warnBadgeText: {
    fontSize: 10,
    fontWeight: "700",
  },
  roBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  roBadgeText: {
    fontSize: 10,
    fontWeight: "700",
  },
  roGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  roCell: {
    width: "48%",
    flexGrow: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 2,
  },
  roLabel: {
    fontSize: 11,
    fontWeight: "500",
  },
  roValue: {
    fontSize: 13,
    fontWeight: "700",
  },
  subStrip: { gap: 6, marginTop: 2 },
  tagPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "transparent",
  },
  tagPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
  saveBtnWrap: { flex: 1 },
  fullBtnWrap: { width: "100%" },
  saveBtn: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  discardBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  discardBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
  activityRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  activityTitle: {
    fontSize: 13,
    fontWeight: "600",
  },
  activityDate: {
    fontSize: 11,
    fontWeight: "600",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(8, 11, 36, 0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    maxWidth: 380,
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "800",
  },
  modalDesc: {
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 19,
  },
  otpInput: {
    textAlign: "center",
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: 6,
  },
});
