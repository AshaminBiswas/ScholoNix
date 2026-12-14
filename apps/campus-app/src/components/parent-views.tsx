import React, { useEffect, useState } from "react";
import { Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import {
  getStitchPalette,
  STITCH_COLORS,
  STITCH_GRADIENTS,
} from "../theme/stitch-theme";
import { StudentAvatar } from "./student-avatar";
import { API_BASE_URL, campusApiClient } from "../services/api-client";
import {
  getSafeAttendancePct,
  tMobile,
  type MobileLocale,
  type MobileParentDashboardData,
  type MobileSessionPayload,
  type MobileTransportData,
} from "@scholonix/mobile-shared";

export type ParentMobileScreen =
  | "home"
  | "children"
  | "child360"
  | "academics"
  | "subjects"
  | "homework"
  | "resources"
  | "exams"
  | "timetable"
  | "transport"
  | "fees"
  | "attendance"
  | "events"
  | "notices"
  | "support"
  | "profile";

interface SharedViewProps {
  isDark: boolean;
  locale: MobileLocale;
  session: MobileSessionPayload;
  parentData: MobileParentDashboardData | null;
  selectedStudentId?: string;
  onSelectChild?: (studentId: string) => void;
  onNavigate: (screen: ParentMobileScreen) => void;
}

export function ParentHomeView({
  isDark,
  locale,
  session,
  parentData,
  selectedStudentId,
  onSelectChild,
  onNavigate,
}: SharedViewProps) {
  const [transportInfo, setTransportInfo] = useState<MobileTransportData | null>(null);
  const stitch = getStitchPalette(isDark);
  const card = stitch.surfaceContainerLowest;
  const border = isDark ? stitch.border : "rgba(109, 40, 217, 0.14)";
  const textPrimary = stitch.textPrimary;
  const textMuted = stitch.textMuted;

  const children = parentData?.children ?? [];
  const activeChildId =
    parentData?.selectedChild?.id || selectedStudentId || children[0]?.studentId;

  useEffect(() => {
    if (session.entitlements?.modules?.transportLiveGps === false) return;
    let active = true;
    campusApiClient
      .request<{ success: boolean; transport: MobileTransportData }>(
        `/api/mobile/transport${activeChildId ? `?studentId=${encodeURIComponent(activeChildId)}` : ""}`,
      )
      .then((res) => {
        if (active && res?.transport) {
          setTransportInfo(res.transport);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeChildId, session.entitlements?.modules?.transportLiveGps]);

  const latestNotices = (parentData?.communications ?? []).slice(0, 3);
  const schoolInitials = (session.school.name || "S")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");

  return (
    <View style={{ gap: 16 }}>
      {/* 1. Top of Dashboard: School Name & Logo */}
      <LinearGradient
        colors={STITCH_GRADIENTS.hero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          borderRadius: 20,
          padding: 16,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
        }}
      >
        {session.school.logoUrl ? (
          <Image
            source={{ uri: session.school.logoUrl }}
            style={{
              width: 48,
              height: 48,
              borderRadius: 14,
              backgroundColor: "#FFFFFF",
            }}
            resizeMode="cover"
          />
        ) : (
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 14,
              backgroundColor: "rgba(255,255,255,0.22)",
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.35)",
            }}
          >
            <Text style={{ fontSize: 18, fontWeight: "900", color: "#FFFFFF" }}>
              {schoolInitials || "S"}
            </Text>
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text
            style={{ fontSize: 16, fontWeight: "900", color: "#FFFFFF" }}
            numberOfLines={1}
          >
            {session.school.name}
          </Text>
          <Text
            style={{
              fontSize: 12,
              fontWeight: "600",
              color: "rgba(255,255,255,0.88)",
              marginTop: 2,
            }}
            numberOfLines={1}
          >
            Welcome, {parentData?.guardian?.fullName || session.user.name}
          </Text>
        </View>
      </LinearGradient>

      {/* 2. Children Cards (Left-Right Slideable when multiple children) */}
      <View style={{ gap: 8 }}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.stitchSectionTitleWhite}>
            My Children {children.length > 1 ? `(${children.length})` : ""}
          </Text>
          <Pressable onPress={() => onNavigate("children")}>
            <Text style={styles.stitchSectionLinkWhite}>Manage</Text>
          </Pressable>
        </View>

        {children.length > 0 ? (
          <ScrollView
            horizontal={children.length > 1}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={
              children.length > 1 ? { gap: 12, paddingRight: 4 } : { width: "100%" }
            }
          >
            {children.map((child) => {
              const active = child.studentId === activeChildId;
              const isSelectedDetail =
                parentData?.selectedChild?.id === child.studentId
                  ? parentData.selectedChild
                  : null;
              const photoUrl = child.photoUrl ?? isSelectedDetail?.photoUrl ?? null;
              const rollNo =
                child.rollNumber ?? isSelectedDetail?.rollNumber ?? child.admissionNumber;
              const hasSection = Boolean(child.section && child.section.trim().length > 0);

              return (
                <Pressable
                  key={child.studentId}
                  onPress={() => {
                    onSelectChild?.(child.studentId);
                    onNavigate("child360");
                  }}
                  style={[
                    {
                      width: children.length > 1 ? 268 : "100%",
                      borderRadius: 18,
                      borderWidth: active ? 2 : 1,
                      borderColor: active ? STITCH_COLORS.gradientStart : border,
                      backgroundColor: card,
                      padding: 14,
                      gap: 10,
                    },
                  ]}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <StudentAvatar
                      photoUrl={photoUrl}
                      name={child.studentName}
                      size={52}
                      apiBaseUrl={API_BASE_URL}
                      token={session.token}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        style={{ fontSize: 15, fontWeight: "900", color: textPrimary }}
                        numberOfLines={1}
                      >
                        {child.studentName}
                      </Text>
                      <Text
                        style={{ fontSize: 12, fontWeight: "700", color: STITCH_COLORS.gradientStart }}
                        numberOfLines={1}
                      >
                        Class {child.grade}
                        {hasSection ? ` · Sec ${child.section}` : ""}
                      </Text>
                      <Text
                        style={{ fontSize: 11, fontWeight: "600", color: textMuted }}
                        numberOfLines={1}
                      >
                        Roll No: {rollNo || "—"}
                      </Text>
                    </View>
                    <MaterialIcons name="chevron-right" size={22} color={textMuted} />
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : (
          <View style={[styles.sectionCard, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>
              {tMobile(locale, "parent.noChild")}
            </Text>
          </View>
        )}
      </View>

      {/* 3. Bus Timing Card */}
      <Pressable
        onPress={() => onNavigate("transport")}
        style={{
          borderRadius: 18,
          borderWidth: 1,
          borderColor: border,
          backgroundColor: card,
          padding: 14,
          gap: 10,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                backgroundColor: isDark ? "#1E293B" : "#FEF3C7",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MaterialIcons name="directions-bus" size={22} color="#D97706" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: "800", color: textPrimary }}>
                Bus Timing
              </Text>
              <Text style={{ fontSize: 11.5, fontWeight: "600", color: textMuted }} numberOfLines={1}>
                {transportInfo?.routeName
                  ? `${transportInfo.routeName}${
                      transportInfo.busNumber ? ` · ${transportInfo.busNumber}` : ""
                    }`
                  : "Tap to view school bus route & live status"}
              </Text>
            </View>
          </View>
          <MaterialIcons name="chevron-right" size={22} color={textMuted} />
        </View>

        {transportInfo?.routeName && (
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              borderTopWidth: 1,
              borderTopColor: border,
              paddingTop: 8,
              gap: 8,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 10, fontWeight: "700", color: textMuted }}>PICKUP</Text>
              <Text style={{ fontSize: 12, fontWeight: "800", color: textPrimary }}>
                {transportInfo.pickupTime || "Scheduled"}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 10, fontWeight: "700", color: textMuted }}>DROP</Text>
              <Text style={{ fontSize: 12, fontWeight: "800", color: textPrimary }}>
                {transportInfo.dropTime || "Scheduled"}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 10, fontWeight: "700", color: textMuted }}>STOP</Text>
              <Text style={{ fontSize: 12, fontWeight: "800", color: textPrimary }} numberOfLines={1}>
                {transportInfo.yourStop || "Assigned"}
              </Text>
            </View>
          </View>
        )}
      </Pressable>

      {/* 4. Latest Notices */}
      <View style={{ gap: 8 }}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.stitchSectionTitleWhite}>Latest Notices</Text>
          <Pressable onPress={() => onNavigate("notices")}>
            <Text style={styles.stitchSectionLinkWhite}>View All</Text>
          </Pressable>
        </View>

        <View
          style={{
            borderRadius: 18,
            borderWidth: 1,
            borderColor: border,
            backgroundColor: card,
            overflow: "hidden",
          }}
        >
          {latestNotices.length === 0 ? (
            <View style={{ padding: 14 }}>
              <Text style={{ fontSize: 12, color: textMuted }}>No recent notices.</Text>
            </View>
          ) : (
            latestNotices.map((notice, idx) => (
              <Pressable
                key={notice.id}
                onPress={() => onNavigate("notices")}
                style={[
                  {
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    padding: 14,
                  },
                  idx > 0 && {
                    borderTopWidth: 1,
                    borderTopColor: border,
                  },
                ]}
              >
                <MaterialIcons name="campaign" size={22} color={STITCH_COLORS.roseAccent} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: "800", color: textPrimary }} numberOfLines={1}>
                    {notice.subject || notice.senderName}
                  </Text>
                  <Text style={{ fontSize: 11.5, color: textMuted, marginTop: 2 }} numberOfLines={1}>
                    {notice.body}
                  </Text>
                </View>
                <MaterialIcons name="chevron-right" size={20} color={textMuted} />
              </Pressable>
            ))
          )}
        </View>
      </View>

      {/* Quick Access Row */}
      <View style={styles.stitchQuickGrid}>
        {(
          [
            { key: "attendance", icon: "event-available" as const, color: STITCH_COLORS.gradientStart, label: tMobile(locale, "tabs.attendance"), target: "attendance" as const },
            { key: "fees", icon: "credit-card" as const, color: STITCH_COLORS.gradientStart, label: tMobile(locale, "tabs.fees"), target: "fees" as const },
            { key: "homework", icon: "edit-note" as const, color: STITCH_COLORS.amberAccent, label: "Homework", target: "homework" as const },
            { key: "events", icon: "emoji-events" as const, color: STITCH_COLORS.emeraldAccent, label: "Winners", target: "events" as const },
          ] as const
        ).map((item) => (
          <Pressable
            key={item.key}
            onPress={() => onNavigate(item.target)}
            style={styles.stitchQuickTileWrap}
          >
            <View
              style={[
                styles.stitchQuickTile,
                { backgroundColor: card, borderWidth: 1, borderColor: border },
              ]}
            >
              <MaterialIcons name={item.icon} size={24} color={item.color} />
              <Text style={[styles.stitchQuickTileLabel, { color: textPrimary }]} numberOfLines={1}>
                {item.label}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function MyChildrenView({
  isDark,
  locale,
  session,
  parentData,
  selectedStudentId,
  onSelectChild,
  onNavigate,
  onRequestLinkChild,
}: SharedViewProps & {
  onRequestLinkChild?: (payload: {
    admissionNumber: string;
    studentName: string;
    notes: string;
  }) => Promise<void>;
}) {
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showMedicalModal, setShowMedicalModal] = useState(false);
  const [showAccessModal, setShowAccessModal] = useState(false);

  const [admNo, setAdmNo] = useState("");
  const [childNameInput, setChildNameInput] = useState("");
  const [notesInput, setNotesInput] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const children = parentData?.children ?? [];
  const activeChild =
    parentData?.selectedChild ||
    children.find((c) => c.studentId === selectedStudentId) ||
    children[0];

  const handleLinkSubmit = async () => {
    if (!admNo.trim() || !childNameInput.trim()) {
      Alert.alert("Required", "Please enter both Admission Number and Student Name.");
      return;
    }
    setSubmitting(true);
    try {
      await onRequestLinkChild?.({
        admissionNumber: admNo.trim(),
        studentName: childNameInput.trim(),
        notes: notesInput.trim(),
      });
      setShowLinkModal(false);
      setAdmNo("");
      setChildNameInput("");
      setNotesInput("");
      Alert.alert(
        "Request Sent",
        "Your child-linking request has been sent to the school office for verification.",
      );
    } catch (err) {
      Alert.alert("Failed", err instanceof Error ? err.message : "Could not send request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      {/* Hero Banner */}
      <View style={styles.heroBanner}>
        <View style={styles.heroIconBox}>
          <Text style={{ fontSize: 22 }}>👨‍👩‍👧</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: "#FFFFFF", fontSize: 16, fontWeight: "800" }}>
            Manage Your Children
          </Text>
          <Text style={{ color: "rgba(255,255,255,0.9)", fontSize: 12, marginTop: 2 }}>
            View and switch between your children&apos;s school information.
          </Text>
        </View>
      </View>

      {/* Linked Children List */}
      {children.length > 0 ? (
        <View style={{ gap: 8 }}>
          {children.map((child) => {
            const active = child.studentId === (parentData?.selectedChild?.id || selectedStudentId || children[0]?.studentId);
            return (
              <Pressable
                key={child.studentId}
                onPress={() => onSelectChild?.(child.studentId)}
                style={[
                  styles.childRowCard,
                  {
                    backgroundColor: card,
                    borderColor: active ? "#6D28D9" : border,
                    borderWidth: active ? 1.5 : 1,
                  },
                ]}
              >
                <View style={styles.childAvatar}>
                  <Text style={styles.childAvatarText}>
                    {child.studentName.slice(0, 1).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: textPrimary }]}>
                    {child.studentName}
                  </Text>
                  <Text style={[styles.itemSub, { color: textMuted }]}>
                    {child.grade} – Section {child.section}
                  </Text>
                </View>
                <Text style={{ fontSize: 18, color: active ? "#6D28D9" : textMuted }}>
                  {active ? "◉" : "○"}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={[styles.sectionCard, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.itemSub, { color: textMuted }]}>
            {tMobile(locale, "parent.noChild")}
          </Text>
        </View>
      )}

      {/* Link Another Child */}
      <Pressable
        onPress={() => setShowLinkModal(true)}
        style={[
          styles.childRowCard,
          {
            backgroundColor: subCard,
            borderColor: "#6D28D9",
            borderStyle: "dashed",
            justifyContent: "center",
          },
        ]}
      >
        <Text style={{ color: "#6D28D9", fontWeight: "800", fontSize: 13 }}>
          + Link Another Child
        </Text>
      </Pressable>

      {/* Child Quick Actions */}
      <View style={[styles.sectionCard, { backgroundColor: card, borderColor: border, gap: 0, padding: 0, overflow: "hidden" }]}>
        {[
          {
            icon: "👤",
            label: "Child 360° Profile",
            onPress: () => onNavigate("child360"),
          },
          {
            icon: "📖",
            label: "Academic Details",
            onPress: () => onNavigate("academics"),
          },
          {
            icon: "🩺",
            label: "Medical & Special Info",
            onPress: () => setShowMedicalModal(true),
          },
          {
            icon: "🛡️",
            label: "Access & Permissions",
            onPress: () => setShowAccessModal(true),
          },
        ].map((row, idx, arr) => (
          <Pressable
            key={row.label}
            onPress={row.onPress}
            style={[
              styles.detailRow,
              {
                paddingHorizontal: 14,
                paddingVertical: 14,
                borderBottomWidth: idx < arr.length - 1 ? 1 : 0,
                borderBottomColor: border,
              },
            ]}
          >
            <Text style={[styles.itemTitle, { color: textPrimary }]}>
              {row.icon}  {row.label}
            </Text>
            <Text style={[styles.chevron, { color: textMuted }]}>›</Text>
          </Pressable>
        ))}
      </View>

      {/* Link Child Modal */}
      <Modal visible={showLinkModal} transparent animationType="fade" onRequestClose={() => setShowLinkModal(false)}>
        <View style={{ flex: 1, backgroundColor: "rgba(15,23,42,0.55)", justifyContent: "center", padding: 16 }}>
          <View style={[styles.sectionCard, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.sectionTitle, { color: textPrimary }]}>Link Another Child</Text>
            <TextInput
              value={admNo}
              onChangeText={setAdmNo}
              placeholder="Admission Number (e.g. ADM-2026-041)"
              placeholderTextColor={textMuted}
              style={{ borderWidth: 1, borderColor: border, borderRadius: 12, padding: 10, color: textPrimary, backgroundColor: subCard }}
            />
            <TextInput
              value={childNameInput}
              onChangeText={setChildNameInput}
              placeholder="Student Full Name"
              placeholderTextColor={textMuted}
              style={{ borderWidth: 1, borderColor: border, borderRadius: 12, padding: 10, color: textPrimary, backgroundColor: subCard }}
            />
            <TextInput
              value={notesInput}
              onChangeText={setNotesInput}
              placeholder="Class / Section or Relationship note (optional)"
              placeholderTextColor={textMuted}
              style={{ borderWidth: 1, borderColor: border, borderRadius: 12, padding: 10, color: textPrimary, backgroundColor: subCard }}
            />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pressable onPress={() => setShowLinkModal(false)} style={[styles.segmentBtn, { borderColor: border, backgroundColor: subCard }]}>
                <Text style={{ color: textPrimary, fontWeight: "700" }}>Cancel</Text>
              </Pressable>
              <Pressable disabled={submitting} onPress={handleLinkSubmit} style={[styles.segmentBtn, { borderColor: "#6D28D9", backgroundColor: "#6D28D9" }]}>
                <Text style={{ color: "#FFFFFF", fontWeight: "800" }}>{submitting ? "Sending..." : "Submit Request"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Child Profile Modal */}
      <Modal visible={showProfileModal} transparent animationType="fade" onRequestClose={() => setShowProfileModal(false)}>
        <View style={{ flex: 1, backgroundColor: "rgba(15,23,42,0.55)", justifyContent: "center", padding: 16 }}>
          <View style={[styles.sectionCard, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.sectionTitle, { color: textPrimary }]}>Child&apos;s Profile</Text>
            <Text style={{ color: textMuted, fontSize: 13 }}>
              Name: <Text style={{ color: textPrimary, fontWeight: "700" }}>{activeChild?.studentName || "—"}</Text>{"\n"}
              Class: <Text style={{ color: textPrimary, fontWeight: "700" }}>{activeChild ? `${activeChild.grade} – ${activeChild.section}` : "—"}</Text>{"\n"}
              Admission No.: <Text style={{ color: textPrimary, fontWeight: "700" }}>{activeChild?.admissionNumber || "—"}</Text>{"\n"}
              Roll No.: <Text style={{ color: textPrimary, fontWeight: "700" }}>{parentData?.selectedChild?.rollNumber || "—"}</Text>{"\n"}
              School: <Text style={{ color: textPrimary, fontWeight: "700" }}>{session.school.name}</Text>
            </Text>
            <Pressable onPress={() => setShowProfileModal(false)} style={[styles.segmentBtn, { borderColor: "#6D28D9", backgroundColor: "#6D28D9" }]}>
              <Text style={{ color: "#FFFFFF", fontWeight: "800" }}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Medical & Special Info Modal */}
      <Modal visible={showMedicalModal} transparent animationType="fade" onRequestClose={() => setShowMedicalModal(false)}>
        <View style={{ flex: 1, backgroundColor: "rgba(15,23,42,0.55)", justifyContent: "center", padding: 16 }}>
          <View style={[styles.sectionCard, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.sectionTitle, { color: textPrimary }]}>Medical & Special Info</Text>
            <Text style={{ color: textMuted, fontSize: 13, lineHeight: 20 }}>
              Student: {activeChild?.studentName || "—"}{"\n"}
              Emergency Guardian: {parentData?.guardian?.fullName || session.user.name}{"\n"}
              Emergency Phone: {parentData?.guardian?.phone || session.user.phone || "On file"}{"\n\n"}
              To update allergies, blood group, or medical accommodations, please raise a Helpdesk request under General.
            </Text>
            <Pressable onPress={() => setShowMedicalModal(false)} style={[styles.segmentBtn, { borderColor: "#6D28D9", backgroundColor: "#6D28D9" }]}>
              <Text style={{ color: "#FFFFFF", fontWeight: "800" }}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Access & Permissions Modal */}
      <Modal visible={showAccessModal} transparent animationType="fade" onRequestClose={() => setShowAccessModal(false)}>
        <View style={{ flex: 1, backgroundColor: "rgba(15,23,42,0.55)", justifyContent: "center", padding: 16 }}>
          <View style={[styles.sectionCard, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.sectionTitle, { color: textPrimary }]}>Access & Permissions</Text>
            <Text style={{ color: textMuted, fontSize: 13, lineHeight: 20 }}>
              • Parent Portal Access: Active for {activeChild?.studentName || "linked children"}{"\n"}
              • Minor Student Policy: Students in Nursery–Class 8 (or ages 5–16) are managed exclusively through the Parent Portal without standalone student credentials.
            </Text>
            <Pressable onPress={() => setShowAccessModal(false)} style={[styles.segmentBtn, { borderColor: "#6D28D9", backgroundColor: "#6D28D9" }]}>
              <Text style={{ color: "#FFFFFF", fontWeight: "800" }}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

export function HomeDashboardView({
  isDark,
  locale,
  session,
  parentData,
  onNavigate,
}: SharedViewProps) {
  const card = isDark ? "#0F172A" : "#FFFFFF";
  const tileBg = isDark ? "#162038" : "#FFFFFF";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const att = parentData?.attendanceSummary;
  const fee = parentData?.feeSummary;
  const exams = parentData?.examResults ?? [];
  const notices = parentData?.communications ?? [];

  const gridItems: Array<{
    key: string;
    icon: string;
    label: string;
    target: ParentMobileScreen;
    badge?: string;
    enabled?: boolean;
  }> = [
    {
      key: "attendance",
      icon: "📅",
      label: tMobile(locale, "tabs.attendance"),
      target: "attendance",
      enabled: session.entitlements.modules.attendance !== false,
    },
    {
      key: "homework",
      icon: "📖",
      label: tMobile(locale, "tabs.homework"),
      target: "academics",
      enabled: session.entitlements.modules.academics !== false,
    },
    {
      key: "resources",
      icon: "📁",
      label: "Study Material",
      target: "academics",
      enabled: session.entitlements.modules.resources !== false,
    },
    {
      key: "exams",
      icon: "🅰️",
      label: "Exams",
      target: "academics",
      enabled: session.entitlements.modules.examsResults !== false,
    },
    {
      key: "results",
      icon: "📊",
      label: tMobile(locale, "tabs.results"),
      target: "exams",
      enabled: session.entitlements.modules.examsResults !== false,
    },
    {
      key: "fees",
      icon: "💳",
      label: tMobile(locale, "tabs.fees"),
      target: "fees",
      enabled: session.entitlements.modules.feeLedgers !== false,
    },
    {
      key: "timetable",
      icon: "🗓️",
      label: tMobile(locale, "tabs.timetable"),
      target: "academics",
      enabled: session.entitlements.modules.academics !== false,
    },
    {
      key: "notices",
      icon: "📣",
      label: tMobile(locale, "tabs.notices"),
      target: "notices",
      enabled: session.entitlements.modules.communications !== false,
    },
    {
      key: "transport",
      icon: "🚌",
      label: "Transport",
      target: "transport",
      badge: "Live",
      enabled: session.entitlements.modules.transportLiveGps !== false,
    },
  ];

  return (
    <View style={{ gap: 14 }}>
      <Pressable onPress={() => onNavigate("academics")} style={styles.heroBanner}>
        <View style={styles.heroIconBox}>
          <Text style={{ fontSize: 20 }}>📅</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroBannerTitle}>Today&apos;s Schedule</Text>
          <Text style={styles.heroBannerSub}>
            {att ? `Attendance ${Math.round(getSafeAttendancePct(att))}%` : "Synced"} •{" "}
            {fee?.dueAmount ? `₹${fee.dueAmount.toLocaleString()} Due` : "Fees Up to Date"}
          </Text>
        </View>
        <Text style={styles.heroArrow}>›</Text>
      </Pressable>

      <View style={styles.gridWrap}>
        {gridItems.map((item) => (
          <Pressable
            key={item.key}
            onPress={() => onNavigate(item.target)}
            style={[
              styles.gridTile,
              {
                backgroundColor: tileBg,
                borderColor: border,
                opacity: item.enabled === false ? 0.45 : 1,
              },
            ]}
          >
            {item.badge ? (
              <View style={styles.liveBadge}>
                <Text style={styles.liveBadgeText}>{item.badge}</Text>
              </View>
            ) : null}
            <View
              style={[
                styles.gridIconCircle,
                { backgroundColor: isDark ? "#2C2833" : STITCH_COLORS.cardGradStart },
              ]}
            >
              <Text style={{ fontSize: 20 }}>{item.icon}</Text>
            </View>
            <Text style={[styles.gridLabel, { color: textPrimary }]} numberOfLines={1}>
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={[styles.sectionCard, { backgroundColor: card, borderColor: border }]}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>
            Today&apos;s Classes &amp; Results
          </Text>
          <Pressable onPress={() => onNavigate("academics")}>
            <Text style={styles.viewAllText}>View All</Text>
          </Pressable>
        </View>
        {exams.length > 0 ? (
          exams.slice(0, 3).map((r, idx) => (
            <View key={`${r.examTitle}-${idx}`} style={[styles.listItem, { borderTopColor: border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>
                  {r.subjectName || r.examTitle}
                </Text>
                <Text style={[styles.itemSub, { color: textMuted }]}>{r.examTitle}</Text>
              </View>
              <Text style={styles.itemScore}>
                {r.marksObtained ?? "—"}/{r.maxMarks ?? "—"} {r.grade ? `(${r.grade})` : ""}
              </Text>
            </View>
          ))
        ) : (
          <Text style={[styles.itemSub, { color: textMuted }]}>
            {notices[0]?.subject || "Published exam results and class updates appear here."}
          </Text>
        )}
      </View>
    </View>
  );
}

export function AcademicsOverviewView({
  isDark,
  locale,
  parentData,
  onNavigate,
}: SharedViewProps) {
  const [subTab, setSubTab] = useState<"overview" | "assignments" | "results">("overview");
  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const attPct = parentData?.attendanceSummary
    ? `${Math.round(getSafeAttendancePct(parentData.attendanceSummary))}%`
    : "—";
  const latestExam = parentData?.examResults?.[0];

  const rows: Array<{
    icon: string;
    title: string;
    sub: string;
    target: ParentMobileScreen;
  }> = [
    {
      icon: "📅",
      title: tMobile(locale, "tabs.attendance"),
      sub: `Present: ${attPct}`,
      target: "attendance",
    },
    {
      icon: "📖",
      title: tMobile(locale, "tabs.homework"),
      sub: "Daily class assignments",
      target: "academics",
    },
    {
      icon: "🅰️",
      title: "Examinations",
      sub: latestExam ? `Latest: ${latestExam.examTitle}` : "Upcoming exam schedule",
      target: "academics",
    },
    {
      icon: "📊",
      title: tMobile(locale, "tabs.results"),
      sub:
        latestExam?.percentage !== undefined && latestExam?.percentage !== null
          ? `Last Score: ${Math.round(latestExam.percentage)}%`
          : "Report cards & marks",
      target: "academics",
    },
    {
      icon: "📁",
      title: "Study Material",
      sub: "Notes & shared resources",
      target: "academics",
    },
    {
      icon: "🗓️",
      title: tMobile(locale, "tabs.timetable"),
      sub: "View class schedule",
      target: "academics",
    },
  ];

  return (
    <View style={{ gap: 12 }}>
      <View style={styles.segmentRow}>
        {(
          [
            { id: "overview", label: "Overview" },
            { id: "assignments", label: "Assignments" },
            { id: "results", label: "Results" },
          ] as const
        ).map((tab) => {
          const active = subTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setSubTab(tab.id)}
              style={[
                styles.segmentBtn,
                {
                  backgroundColor: active ? "#6366F1" : subCard,
                  borderColor: active ? "#6366F1" : border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "800",
                  color: active ? "#FFFFFF" : textPrimary,
                }}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {subTab === "results" ? (
        <View style={[styles.sectionCard, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>
            {tMobile(locale, "parent.resultsTitle")}
          </Text>
          {(parentData?.examResults ?? []).length > 0 ? (
            parentData!.examResults!.map((r, idx) => (
              <View key={`${r.examTitle}-${idx}`} style={[styles.listItem, { borderTopColor: border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: textPrimary }]}>
                    {r.subjectName || r.examTitle}
                  </Text>
                  <Text style={[styles.itemSub, { color: textMuted }]}>{r.examTitle}</Text>
                </View>
                <Text style={styles.itemScore}>
                  {r.marksObtained ?? "—"}/{r.maxMarks ?? "—"} {r.grade ? `(${r.grade})` : ""}
                </Text>
              </View>
            ))
          ) : (
            <Text style={[styles.itemSub, { color: textMuted }]}>No published results yet.</Text>
          )}
        </View>
      ) : (
        rows.map((row) => (
          <Pressable
            key={row.title}
            onPress={() => {
              if (row.title === tMobile(locale, "tabs.results")) {
                setSubTab("results");
              } else {
                onNavigate(row.target);
              }
            }}
            style={[styles.academicCard, { backgroundColor: card, borderColor: border }]}
          >
            <View
              style={[
                styles.academicIconBox,
                { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" },
              ]}
            >
              <Text style={{ fontSize: 19 }}>{row.icon}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>{row.title}</Text>
              <Text style={[styles.itemSub, { color: textMuted }]}>{row.sub}</Text>
            </View>
            <Text style={[styles.chevron, { color: textMuted }]}>›</Text>
          </Pressable>
        ))
      )}
    </View>
  );
}

export function TransportView({ isDark, locale }: SharedViewProps) {
  const [subTab, setSubTab] = useState<"my" | "live">("live");
  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  return (
    <View style={{ gap: 12 }}>
      <View style={styles.segmentRow}>
        {(
          [
            { id: "my", label: "My Transport" },
            { id: "live", label: "Live Tracking" },
          ] as const
        ).map((tab) => {
          const active = subTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setSubTab(tab.id)}
              style={[
                styles.segmentBtn,
                {
                  backgroundColor: active ? "#6366F1" : subCard,
                  borderColor: active ? "#6366F1" : border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "800",
                  color: active ? "#FFFFFF" : textPrimary,
                }}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.sectionCard, { backgroundColor: card, borderColor: border }]}>
        <View style={styles.busHeaderRow}>
          <View style={[styles.busBadge, { backgroundColor: isDark ? "#1E293B" : "#FEF3C7" }]}>
            <Text style={{ fontSize: 22 }}>🚌</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.itemTitle, { color: textPrimary }]}>School Bus Route</Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>
              {tMobile(locale, "parent.busNote")}
            </Text>
          </View>
          <View style={styles.onTripPill}>
            <Text style={styles.onTripText}>{subTab === "live" ? "Ready" : "Assigned"}</Text>
          </View>
        </View>

        <View
          style={[
            styles.routeMapPlaceholder,
            { backgroundColor: isDark ? "#162038" : "#EEF2FF", borderColor: border },
          ]}
        >
          <Text style={{ fontSize: 28 }}>📍 ━━ 🚌 ━━ 🏫</Text>
          <Text style={[styles.itemSub, { color: textMuted, textAlign: "center" }]}>
            Live trip checkpoints &amp; ETA stream automatically when the driver starts the trip.
          </Text>
        </View>
      </View>
    </View>
  );
}

export function ProfileSettingsView({
  isDark,
  locale,
  session,
  parentData,
  onChangeLocale,
  onNavigate,
  onSignOut,
}: {
  isDark: boolean;
  locale: MobileLocale;
  session: MobileSessionPayload;
  parentData: MobileParentDashboardData | null;
  onChangeLocale: (lang: MobileLocale) => void;
  onNavigate?: (screen: ParentMobileScreen) => void;
  onSignOut: () => void;
}) {
  const [profileTab, setProfileTab] = useState<"personal" | "academic" | "documents">("personal");
  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const child = parentData?.selectedChild;
  const displayName = child?.studentName || session.user.name;

  return (
    <View style={{ gap: 12 }}>
      {/* Screen 5 Gradient Profile Hero Card */}
      <View style={styles.profileHero}>
        <View style={styles.profileHeroAvatar}>
          <Text style={styles.profileHeroAvatarText}>
            {displayName.slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.profileHeroName}>{displayName}</Text>
          <Text style={styles.profileHeroSub}>
            {child
              ? `${child.grade} – Section ${child.section}`
              : `${session.user.role} · ${session.school.name}`}
          </Text>
          {child?.admissionNumber ? (
            <Text style={styles.profileHeroMeta}>
              Admission No. {child.admissionNumber}
            </Text>
          ) : null}
        </View>
      </View>

      {/* Personal / Academic / Documents Tabs */}
      <View style={styles.segmentRow}>
        {(
          [
            { id: "personal", label: "Personal" },
            { id: "academic", label: "Academic" },
            { id: "documents", label: "Documents" },
          ] as const
        ).map((tab) => {
          const active = profileTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setProfileTab(tab.id)}
              style={[
                styles.segmentBtn,
                {
                  backgroundColor: active ? "#6366F1" : subCard,
                  borderColor: active ? "#6366F1" : border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "800",
                  color: active ? "#FFFFFF" : textPrimary,
                }}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Details Card */}
      <View style={[styles.sectionCard, { backgroundColor: card, borderColor: border }]}>
        {profileTab === "personal" ? (
          <>
            <View style={[styles.detailRow, { borderBottomColor: border }]}>
              <Text style={[styles.detailLabel, { color: textMuted }]}>👤 Full Name</Text>
              <Text style={[styles.detailValue, { color: textPrimary }]}>{displayName}</Text>
            </View>
            <View style={[styles.detailRow, { borderBottomColor: border }]}>
              <Text style={[styles.detailLabel, { color: textMuted }]}>📱 Mobile</Text>
              <Text style={[styles.detailValue, { color: textPrimary }]}>
                {parentData?.guardian?.phone || session.user.phone || "—"}
              </Text>
            </View>
            <View style={[styles.detailRow, { borderBottomColor: border }]}>
              <Text style={[styles.detailLabel, { color: textMuted }]}>✉️ Email</Text>
              <Text style={[styles.detailValue, { color: textPrimary }]}>
                {parentData?.guardian?.email || session.user.email || "—"}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={[styles.detailLabel, { color: textMuted }]}>🏫 School</Text>
              <Text style={[styles.detailValue, { color: textPrimary }]}>
                {session.school.name}
              </Text>
            </View>
          </>
        ) : profileTab === "academic" ? (
          <>
            <View style={[styles.detailRow, { borderBottomColor: border }]}>
              <Text style={[styles.detailLabel, { color: textMuted }]}>🎓 Class</Text>
              <Text style={[styles.detailValue, { color: textPrimary }]}>
                {child ? `${child.grade} - ${child.section}` : session.user.role}
              </Text>
            </View>
            <View style={[styles.detailRow, { borderBottomColor: border }]}>
              <Text style={[styles.detailLabel, { color: textMuted }]}>🪪 Roll No.</Text>
              <Text style={[styles.detailValue, { color: textPrimary }]}>
                {child?.rollNumber || "—"}
              </Text>
            </View>
          </>
        ) : (
          <View style={styles.actionCardRow}>
            <Pressable
              onPress={() => onNavigate?.("academics")}
              style={[styles.docActionBtn, { backgroundColor: subCard, borderColor: border }]}
            >
              <Text style={{ fontSize: 22 }}>🪪</Text>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>ID Card</Text>
            </Pressable>
            <Pressable
              onPress={() => onNavigate?.("academics")}
              style={[styles.docActionBtn, { backgroundColor: subCard, borderColor: border }]}
            >
              <Text style={{ fontSize: 22 }}>📄</Text>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>Report Card</Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Language Switcher */}
      <View style={[styles.sectionCard, { backgroundColor: card, borderColor: border }]}>
        <Text style={[styles.sectionTitle, { color: textPrimary }]}>Language / भाषा / اللغة</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(["en", "hi", "ar"] as const).map((lang) => (
            <Pressable
              key={lang}
              onPress={() => onChangeLocale(lang)}
              style={[
                styles.segmentBtn,
                {
                  backgroundColor: locale === lang ? "#6366F1" : subCard,
                  borderColor: locale === lang ? "#6366F1" : border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "800",
                  color: locale === lang ? "#FFFFFF" : textPrimary,
                }}
              >
                {lang.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <Pressable onPress={onSignOut} style={styles.signOutBtn}>
        <Text style={styles.signOutBtnText}>Sign Out</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  heroBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 20,
    padding: 16,
    backgroundColor: "#6366F1",
  },
  heroIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroBannerTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  heroBannerSub: { color: "#E0E7FF", fontSize: 12, fontWeight: "600", marginTop: 2 },
  heroArrow: { color: "#FFFFFF", fontSize: 22, fontWeight: "700" },
  childRowCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    padding: 12,
  },
  childAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#6366F1",
    alignItems: "center",
    justifyContent: "center",
  },
  childAvatarText: { color: "#FFFFFF", fontSize: 16, fontWeight: "900" },
  gridWrap: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  gridTile: {
    width: "31%",
    flexGrow: 1,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: "center",
    gap: 8,
    position: "relative",
  },
  gridIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  gridLabel: { fontSize: 11.5, fontWeight: "700", textAlign: "center" },
  liveBadge: {
    position: "absolute",
    top: 6,
    right: 6,
    backgroundColor: "#E11D48",
    borderRadius: 8,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  liveBadgeText: { color: "#FFFFFF", fontSize: 9, fontWeight: "800" },
  sectionCard: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 10 },
  sectionHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 15, fontWeight: "800" },
  viewAllText: { fontSize: 12, fontWeight: "800", color: "#6366F1" },
  listItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 10,
    borderTopWidth: 1,
  },
  itemTitle: { fontSize: 13.5, fontWeight: "700" },
  itemSub: { fontSize: 12, lineHeight: 17 },
  itemScore: { fontSize: 12.5, fontWeight: "800", color: "#6366F1" },
  segmentRow: { flexDirection: "row", gap: 8 },
  segmentBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 9,
    alignItems: "center",
  },
  academicCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  academicIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  chevron: { fontSize: 20, fontWeight: "700" },
  busHeaderRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  busBadge: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  onTripPill: {
    backgroundColor: "#DCFCE7",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  onTripText: { color: "#15803D", fontSize: 11, fontWeight: "800" },
  routeMapPlaceholder: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    alignItems: "center",
    gap: 8,
  },
  profileHero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 22,
    padding: 16,
    backgroundColor: STITCH_COLORS.gradientStart,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.4)",
  },
  profileHeroAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.22)",
    alignItems: "center",
    justifyContent: "center",
  },
  profileHeroAvatarText: { color: "#FFFFFF", fontSize: 22, fontWeight: "900" },
  profileHeroName: { color: "#FFFFFF", fontSize: 17, fontWeight: "900" },
  profileHeroSub: { color: "#E0E7FF", fontSize: 12, fontWeight: "600", marginTop: 2 },
  profileHeroMeta: { color: "#C7D2FE", fontSize: 11, fontWeight: "700", marginTop: 2 },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  detailLabel: { fontSize: 12, fontWeight: "600" },
  detailValue: { fontSize: 12.5, fontWeight: "700", flexShrink: 1, textAlign: "right" },
  actionCardRow: { flexDirection: "row", gap: 10 },
  docActionBtn: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 16,
    alignItems: "center",
    gap: 6,
  },
  signOutBtn: {
    backgroundColor: "#FFF1F2",
    borderWidth: 1,
    borderColor: "#FECDD3",
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
  },
  signOutBtnText: { color: "#E11D48", fontSize: 14, fontWeight: "800" },
  stitchHeroScheduleCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.5)",
    padding: 16,
    gap: 12,
    boxShadow: "0px 10px 24px rgba(15, 12, 41, 0.3)",
    elevation: 6,
  },
  stitchScheduleTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  stitchHeroTitle: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
  },
  stitchHeroSub: {
    color: "rgba(255, 255, 255, 0.92)",
    fontSize: 12,
  },
  stitchNextClassPill: {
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
  stitchNextClassText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "500",
  },
  stitchNextClassTime: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
  stitchBentoCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.4)",
    padding: 12,
    gap: 8,
  },
  stitchStatusPill: {
    borderRadius: 9999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  stitchStatusPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  stitchBentoTitle: {
    fontSize: 14,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
    color: "#0F172A",
  },
  stitchBentoSub: {
    fontSize: 12,
    color: "#334155",
  },
  stitchSectionTitleWhite: {
    fontSize: 16,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
    color: "#FFFFFF",
  },
  stitchSectionLinkWhite: {
    fontSize: 12,
    fontWeight: "600",
    color: "rgba(255, 255, 255, 0.95)",
  },
  stitchQuickGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  stitchQuickTileWrap: {
    width: "23%",
    flexGrow: 1,
    minWidth: 72,
  },
  stitchQuickTile: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.4)",
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  stitchQuickTileLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#0F172A",
    textAlign: "center",
  },
  stitchGroupedListCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.4)",
    overflow: "hidden",
  },
  stitchClassRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
  },
  stitchClassTitle: {
    fontSize: 14,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
    color: "#0F172A",
  },
  stitchClassSub: {
    fontSize: 12,
    color: "#334155",
  },
  stitchUpNextBadge: {
    backgroundColor: "#E9D5FF",
    borderRadius: 9999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  stitchUpNextText: {
    fontSize: 11,
    fontWeight: "700",
    color: STITCH_COLORS.gradientStart,
  },
  stitchChildrenGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  stitchChildCardWrap: {
    width: "48%",
    flexGrow: 1,
  },
  stitchChildCard: {
    borderRadius: 16,
    padding: 12,
    gap: 8,
  },
  stitchChildAvatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
});
