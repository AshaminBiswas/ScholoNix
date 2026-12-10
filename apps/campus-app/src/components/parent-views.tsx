import React, { useState } from "react";
import { Alert, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import {
  getStitchPalette,
  STITCH_COLORS,
  STITCH_GRADIENTS,
} from "../theme/stitch-theme";
import {
  tMobile,
  type MobileLocale,
  type MobileParentDashboardData,
  type MobileSessionPayload,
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
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const stitch = getStitchPalette(isDark);
  const card = stitch.surfaceContainerLowest;
  const tileBg = isDark ? stitch.surfaceContainerLow : "#FFFFFF";
  const subCard = isDark ? stitch.surfaceContainer : "#F8FAFC";
  const border = isDark ? stitch.border : "rgba(109, 40, 217, 0.14)";
  const textPrimary = stitch.textPrimary;
  const textMuted = stitch.textMuted;

  const children = parentData?.children ?? [];
  const activeChildId =
    parentData?.selectedChild?.id || selectedStudentId || children[0]?.studentId;
  const selectedChild =
    parentData?.selectedChild ||
    children.find((c) => c.studentId === selectedStudentId) ||
    children[0];

  const attendancePct = parentData?.attendanceSummary?.attendancePercentage;
  const homeworkCount = parentData?.homework?.filter((h) => h.status !== "SUBMITTED").length ?? 0;
  const eventsCount = parentData?.communications?.length ?? 0;

  const gridItems: Array<{
    key: string;
    icon: string;
    label: string;
    target: ParentMobileScreen;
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
      key: "academics",
      icon: "📖",
      label: "Academics",
      target: "academics",
      enabled: session.entitlements.modules.academics !== false,
    },
    {
      key: "fees",
      icon: "💳",
      label: tMobile(locale, "tabs.fees"),
      target: "fees",
      enabled: session.entitlements.modules.feeLedgers !== false,
    },
    {
      key: "homework",
      icon: "📝",
      label: tMobile(locale, "tabs.homework"),
      target: "homework",
      enabled: session.entitlements.modules.academics !== false,
    },
    {
      key: "timetable",
      icon: "🗓️",
      label: tMobile(locale, "tabs.timetable"),
      target: "timetable",
      enabled: session.entitlements.modules.academics !== false,
    },
    {
      key: "transport",
      icon: "🚌",
      label: "Transport",
      target: "transport",
      enabled: session.entitlements.modules.transportLiveGps !== false,
    },
    {
      key: "notices",
      icon: "📣",
      label: tMobile(locale, "tabs.notices"),
      target: "notices",
      enabled: session.entitlements.modules.communications !== false,
    },
    {
      key: "events",
      icon: "📆",
      label: "Events",
      target: "notices",
      enabled: session.entitlements.modules.communications !== false,
    },
    {
      key: "support",
      icon: "🎧",
      label: "Support",
      target: "support",
      enabled: true,
    },
  ];

  const pendingFeeAmount = parentData?.feeSummary?.dueAmount ?? 0;
  const pendingFeeCount = parentData?.feeSummary?.pendingCount ?? 0;
  const upcomingEvent = parentData?.upcomingEvents?.[0];
  const latestNotices = (parentData?.communications ?? []).slice(0, 2);

  return (
    <View style={{ gap: 16 }}>
      {/* Bento 2-Column Children Switcher */}
      <View style={{ gap: 8 }}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.stitchSectionTitleWhite}>My Children</Text>
          <Pressable onPress={() => onNavigate("children")}>
            <Text style={styles.stitchSectionLinkWhite}>Manage</Text>
          </Pressable>
        </View>

        {children.length > 0 ? (
          <View style={styles.stitchChildrenGrid}>
            {children.map((child) => {
              const active = child.studentId === activeChildId;
              return (
                <Pressable
                  key={child.studentId}
                  onPress={() => onSelectChild?.(child.studentId)}
                  style={[
                    styles.stitchChildCardWrap,
                    children.length === 1 && { width: "100%" },
                  ]}
                >
                  <LinearGradient
                    colors={STITCH_GRADIENTS.pastelCard}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[
                      styles.stitchChildCard,
                      {
                        borderColor: active
                          ? STITCH_COLORS.neonCyan
                          : "rgba(34, 211, 238, 0.4)",
                        borderWidth: active ? 2 : 1,
                      },
                    ]}
                  >
                    <View style={styles.sectionHeaderRow}>
                      <View
                        style={[
                          styles.stitchChildAvatarCircle,
                          { backgroundColor: STITCH_COLORS.gradientStart },
                        ]}
                      >
                        <Text style={styles.childAvatarText}>
                          {child.studentName.slice(0, 1).toUpperCase()}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.stitchStatusPill,
                          { backgroundColor: STITCH_COLORS.emeraldContainer },
                        ]}
                      >
                        <Text
                          style={[
                            styles.stitchStatusPillText,
                            { color: STITCH_COLORS.emeraldAccent },
                          ]}
                        >
                          {active && typeof attendancePct === "number"
                            ? `${Math.round(attendancePct)}%`
                            : "Present"}
                        </Text>
                      </View>
                    </View>
                    <View>
                      <Text style={styles.stitchBentoTitle} numberOfLines={1}>
                        {child.studentName}
                      </Text>
                      <Text style={styles.stitchBentoSub} numberOfLines={1}>
                        {child.grade} – Sec {child.section}
                      </Text>
                    </View>
                  </LinearGradient>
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
      </View>

      {/* Hero Fee & Upcoming Event Card */}
      <Pressable onPress={() => onNavigate("fees")}>
        <LinearGradient
          colors={STITCH_GRADIENTS.cta}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.stitchHeroScheduleCard}
        >
          <View style={styles.stitchScheduleTopRow}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
              <MaterialIcons name="account-balance-wallet" size={28} color="#FFFFFF" />
              <View style={{ flex: 1 }}>
                <Text style={styles.stitchHeroTitle}>Term Fee Summary</Text>
                <Text style={styles.stitchHeroSub}>
                  {pendingFeeAmount > 0
                    ? `₹${pendingFeeAmount.toLocaleString("en-IN")} Due${
                        pendingFeeCount > 0 ? ` • ${pendingFeeCount} Invoice${pendingFeeCount > 1 ? "s" : ""}` : ""
                      }`
                    : "All school fees paid"}
                </Text>
              </View>
            </View>
            <MaterialIcons name="chevron-right" size={24} color="#FFFFFF" />
          </View>

          <View style={styles.stitchNextClassPill}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
              <MaterialIcons name="event" size={18} color={STITCH_COLORS.neonCyan} />
              <Text style={styles.stitchNextClassText} numberOfLines={1}>
                {upcomingEvent ? `Next: ${upcomingEvent.title}` : "View School Calendar"}
              </Text>
            </View>
            <Text style={styles.stitchNextClassTime}>
              {upcomingEvent?.startDate || "Events"}
            </Text>
          </View>
        </LinearGradient>
      </Pressable>

      {/* Compact 4-Column Quick Modules */}
      <View style={{ gap: 8 }}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.stitchSectionTitleWhite}>Quick Modules</Text>
          <Pressable onPress={() => onNavigate("child360")}>
            <Text style={styles.stitchSectionLinkWhite}>All 8</Text>
          </Pressable>
        </View>

        <View style={styles.stitchQuickGrid}>
          {(
            [
              { key: "attendance", icon: "event-available" as const, color: STITCH_COLORS.gradientStart, label: tMobile(locale, "tabs.attendance"), target: "attendance" as const },
              { key: "academics", icon: "menu-book" as const, color: STITCH_COLORS.skyAccent, label: "Academics", target: "academics" as const },
              { key: "results", icon: "bar-chart" as const, color: STITCH_COLORS.emeraldAccent, label: "Results", target: "exams" as const },
              { key: "fees", icon: "credit-card" as const, color: STITCH_COLORS.gradientStart, label: tMobile(locale, "tabs.fees"), target: "fees" as const },
              { key: "homework", icon: "edit-note" as const, color: STITCH_COLORS.amberAccent, label: "Homework", target: "homework" as const },
              { key: "transport", icon: "directions-bus" as const, color: STITCH_COLORS.gradientStart, label: "Transport", target: "transport" as const },
              { key: "notices", icon: "campaign" as const, color: STITCH_COLORS.roseAccent, label: "Notice", target: "notices" as const },
              { key: "calendar", icon: "calendar-month" as const, color: STITCH_COLORS.skyAccent, label: "Calendar", target: "timetable" as const },
            ] as const
          ).map((item) => {
            const match = gridItems.find((g) => g.target === item.target);
            const enabled = match ? match.enabled !== false : true;
            return (
              <Pressable
                key={item.key}
                onPress={() => onNavigate(item.target)}
                style={[styles.stitchQuickTileWrap, { opacity: enabled ? 1 : 0.45 }]}
              >
                <LinearGradient
                  colors={STITCH_GRADIENTS.pastelCard}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.stitchQuickTile}
                >
                  <MaterialIcons name={item.icon} size={26} color={item.color} />
                  <Text style={styles.stitchQuickTileLabel} numberOfLines={1}>
                    {item.label}
                  </Text>
                </LinearGradient>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Apple Grouped Inset List: Recent Updates */}
      <View style={{ gap: 8 }}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.stitchSectionTitleWhite}>Recent Updates</Text>
          <Pressable onPress={() => onNavigate("notices")}>
            <Text style={styles.stitchSectionLinkWhite}>View All</Text>
          </Pressable>
        </View>

        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.stitchGroupedListCard}
        >
          {latestNotices.map((notice, idx) => (
            <Pressable
              key={notice.id}
              onPress={() => onNavigate("notices")}
              style={[
                styles.stitchClassRow,
                idx > 0 && {
                  borderTopWidth: 1,
                  borderTopColor: "rgba(148, 163, 184, 0.4)",
                },
              ]}
            >
              <MaterialIcons
                name="campaign"
                size={26}
                color={STITCH_COLORS.roseAccent}
              />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={styles.stitchClassTitle} numberOfLines={1}>
                    {notice.subject || notice.senderName}
                  </Text>
                  {idx === 0 ? (
                    <View
                      style={[
                        styles.stitchStatusPill,
                        { backgroundColor: STITCH_COLORS.roseContainer },
                      ]}
                    >
                      <Text
                        style={[
                          styles.stitchStatusPillText,
                          { color: STITCH_COLORS.roseAccent },
                        ]}
                      >
                        New
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.stitchClassSub} numberOfLines={1}>
                  {notice.createdAt ? `${notice.createdAt} • ` : ""}
                  {notice.channel || "School Notice"}
                </Text>
              </View>
              <MaterialIcons name="chevron-right" size={22} color="#334155" />
            </Pressable>
          ))}

          <Pressable
            onPress={() => onNavigate("transport")}
            style={[
              styles.stitchClassRow,
              latestNotices.length > 0 && {
                borderTopWidth: 1,
                borderTopColor: "rgba(148, 163, 184, 0.4)",
              },
            ]}
          >
            <MaterialIcons
              name="directions-bus"
              size={26}
              color={STITCH_COLORS.gradientStart}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.stitchClassTitle} numberOfLines={1}>
                Live Bus Tracking &amp; Route
              </Text>
              <Text style={styles.stitchClassSub} numberOfLines={1}>
                Tap to view bus route, stops &amp; live ETA
              </Text>
            </View>
            <MaterialIcons name="chevron-right" size={22} color="#334155" />
          </Pressable>
        </LinearGradient>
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
              • Minor Student Policy: Students in Nursery–Class 8 (or ages 5–16) are managed exclusively through the Parent Portal without standalone student credentials.{"\n"}
              • Plan: {session.entitlements.planName}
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
            {att ? `Attendance ${Math.round(att.attendancePercentage)}%` : "Synced"} •{" "}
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
    ? `${Math.round(parentData.attendanceSummary.attendancePercentage)}%`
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
            <View style={styles.detailRow}>
              <Text style={[styles.detailLabel, { color: textMuted }]}>🛡️ Plan</Text>
              <Text style={[styles.detailValue, { color: textPrimary }]}>
                {session.entitlements.planName}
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
