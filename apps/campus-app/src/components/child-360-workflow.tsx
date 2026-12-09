import React, { useMemo, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type {
  MobileParentDashboardData,
  MobileSessionPayload,
} from "@scholonix/mobile-shared";
import type { ParentMobileScreen } from "./parent-views";

export type Child360Tab = "overview" | "academics" | "attendance" | "more";

interface Child360WorkflowViewProps {
  isDark: boolean;
  session: MobileSessionPayload;
  data: MobileParentDashboardData | null;
  onNavigate: (screen: ParentMobileScreen) => void;
  onRequestEditChild?: (payload: {
    studentName: string;
    admissionNumber: string;
    fieldUpdates: string;
  }) => Promise<void>;
}

export function Child360WorkflowView({
  isDark,
  session,
  data,
  onNavigate,
  onRequestEditChild,
}: Child360WorkflowViewProps) {
  const [activeTab, setActiveTab] = useState<Child360Tab>("overview");
  const [selectedTerm, setSelectedTerm] = useState("Term 1");

  // Interactive modals
  const [showEditModal, setShowEditModal] = useState(false);
  const [showHealthModal, setShowHealthModal] = useState(false);
  const [showDocsModal, setShowDocsModal] = useState(false);
  const [showAchievementsModal, setShowAchievementsModal] = useState(false);
  const [showActivityModal, setShowActivityModal] = useState(false);

  const [editNotes, setEditNotes] = useState("");
  const [submittingEdit, setSubmittingEdit] = useState(false);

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
      warnBg: isDark ? "#78350F" : "#FEF3C7",
      warnText: isDark ? "#FCD34D" : "#B45309",
    }),
    [isDark],
  );

  const child = data?.selectedChild;
  const studentName = child?.studentName || session.user.name;
  const classSection = child ? `${child.grade} – Section ${child.section}` : "Class 8 – Section A";
  const admissionNo = child?.admissionNumber || "ADM-10234";
  const rollNo = child?.rollNumber || "—";

  const att = data?.attendanceSummary;
  const attPct = att?.attendancePercentage ?? 0;
  const presentDays = att?.presentDays ?? 0;
  const absentDays = att?.absentDays ?? 0;
  const lateDays = att?.lateDays ?? 0;
  const totalDays = att?.totalDays ?? 0;

  const examResults = data?.examResults ?? [];
  const overallPct = useMemo(() => {
    if (examResults.length === 0) return 0;
    const totalMax = examResults.reduce((acc, r) => acc + (r.maxMarks || 100), 0);
    const totalObt = examResults.reduce((acc, r) => acc + (r.marksObtained || 0), 0);
    return totalMax > 0 ? Math.round((totalObt / totalMax) * 1000) / 10 : 0;
  }, [examResults]);

  const overallGrade =
    overallPct >= 90
      ? "A+"
      : overallPct >= 80
        ? "A"
        : overallPct >= 70
          ? "B+"
          : overallPct >= 60
            ? "B"
            : examResults.length > 0
              ? "C"
              : "—";

  const recentRecords = att?.recentRecords ?? [];

  const handleEditSubmit = async () => {
    if (editNotes.trim().length < 4) {
      Alert.alert("Details Required", "Please describe what child details need updating.");
      return;
    }
    setSubmittingEdit(true);
    try {
      await onRequestEditChild?.({
        studentName,
        admissionNumber: admissionNo,
        fieldUpdates: editNotes.trim(),
      });
      setShowEditModal(false);
      setEditNotes("");
      Alert.alert("Request Submitted", "Your child profile update request has been sent to the school admin.");
    } catch (err) {
      Alert.alert("Failed", err instanceof Error ? err.message : "Could not submit update request.");
    } finally {
      setSubmittingEdit(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Child 360 Gradient Hero */}
      <View style={[styles.heroCard, { backgroundColor: palette.accent }]}>
        <View style={styles.avatarLarge}>
          <Text style={{ color: "#FFFFFF", fontSize: 24, fontWeight: "800" }}>
            {studentName.slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroName}>{studentName}</Text>
          <Text style={styles.heroSub}>{classSection}</Text>
          <Text style={styles.heroSub}>Admission No: {admissionNo}</Text>
          <View style={styles.activePill}>
            <Text style={{ color: "#065F46", fontSize: 11, fontWeight: "800" }}>
              {child?.status || "Active"}
            </Text>
          </View>
        </View>
      </View>

      {/* 4 Sub-tabs */}
      <View style={styles.tabRow}>
        {(
          [
            { id: "overview", label: "Overview" },
            { id: "academics", label: "Academics" },
            { id: "attendance", label: "Attendance" },
            { id: "more", label: "More" },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setActiveTab(tab.id)}
              style={[
                styles.tabPill,
                {
                  backgroundColor: active ? palette.accent : palette.card,
                  borderColor: active ? palette.accent : palette.border,
                },
              ]}
            >
              <Text
                style={{
                  color: active ? "#FFFFFF" : palette.text,
                  fontSize: 12,
                  fontWeight: "700",
                }}
                numberOfLines={1}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* TAB 1: Overview */}
      {activeTab === "overview" && (
        <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
          {[
            { icon: "🏫", label: "Class & Section", value: classSection },
            { icon: "🪪", label: "Roll Number", value: String(rollNo) },
            { icon: "🎂", label: "Admission No.", value: admissionNo },
            { icon: "🩸", label: "Status", value: child?.status || "Active" },
            {
              icon: "📱",
              label: "Guardian Contact",
              value: data?.guardian?.phone || session.user.phone || "On file",
            },
            { icon: "🏠", label: "School", value: session.school.name },
          ].map((row, idx, arr) => (
            <View
              key={row.label}
              style={[
                styles.infoRow,
                idx < arr.length - 1 && {
                  borderBottomWidth: 1,
                  borderBottomColor: palette.border,
                },
              ]}
            >
              <Text style={{ color: palette.muted, fontSize: 13 }}>
                {row.icon}  {row.label}
              </Text>
              <Text style={{ color: palette.text, fontSize: 13, fontWeight: "700", maxWidth: "55%", textAlign: "right" }}>
                {row.value}
              </Text>
            </View>
          ))}

          <Pressable
            onPress={() => setShowEditModal(true)}
            style={[
              styles.outlineBtn,
              { borderColor: palette.accent, backgroundColor: palette.accentSoft, marginTop: 8 },
            ]}
          >
            <Text style={{ color: palette.accentText, fontWeight: "800", fontSize: 13 }}>
              ✏️ Edit Child Details
            </Text>
          </Pressable>
        </View>
      )}

      {/* TAB 2: Academics */}
      {activeTab === "academics" && (
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {["Term 1", "Term 2", "Final"].map((term) => {
              const active = selectedTerm === term;
              return (
                <Pressable
                  key={term}
                  onPress={() => setSelectedTerm(term)}
                  style={[
                    styles.tabPill,
                    {
                      backgroundColor: active ? palette.accent : palette.card,
                      borderColor: active ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text style={{ color: active ? "#FFFFFF" : palette.text, fontSize: 12, fontWeight: "700" }}>
                    {term}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={[styles.perfCard, { backgroundColor: palette.accent }]}>
            <Text style={{ color: "rgba(255,255,255,0.9)", fontSize: 13, fontWeight: "700" }}>
              🏆 Overall Performance ({selectedTerm})
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8 }}>
              <View>
                <Text style={{ color: "#FFFFFF", fontSize: 28, fontWeight: "900" }}>
                  {examResults.length > 0 ? `${overallPct}%` : "—"}
                </Text>
                <Text style={{ color: "rgba(255,255,255,0.85)", fontSize: 11 }}>
                  Overall Score
                </Text>
              </View>
              <View style={{ alignItems: "center" }}>
                <Text style={{ color: "#FFFFFF", fontSize: 28, fontWeight: "900" }}>
                  {overallGrade}
                </Text>
                <Text style={{ color: "rgba(255,255,255,0.85)", fontSize: 11 }}>Grade</Text>
              </View>
            </View>
          </View>

          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text style={[styles.sectionTitle, { color: palette.text, marginBottom: 6 }]}>
              Subject-wise Result
            </Text>
            {examResults.length === 0 ? (
              <Text style={{ color: palette.muted, fontSize: 12 }}>
                No published exam marks available yet for this term.
              </Text>
            ) : (
              examResults.map((res, idx) => (
                <View
                  key={`${res.subjectName}-${idx}`}
                  style={[
                    styles.infoRow,
                    idx < examResults.length - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: palette.border,
                    },
                  ]}
                >
                  <Text style={{ color: palette.text, fontWeight: "700", fontSize: 13, flex: 1 }}>
                    {res.subjectName}
                  </Text>
                  <Text style={{ color: palette.muted, fontSize: 13, width: 80, textAlign: "right" }}>
                    {res.marksObtained} / {res.maxMarks}
                  </Text>
                  <Text style={{ color: palette.accentText, fontWeight: "800", fontSize: 13, width: 40, textAlign: "right" }}>
                    {res.grade}
                  </Text>
                </View>
              ))
            )}
          </View>

          <Pressable
            onPress={() => onNavigate("exams")}
            style={[styles.outlineBtn, { borderColor: palette.border, backgroundColor: palette.card }]}
          >
            <Text style={{ color: palette.text, fontWeight: "700", fontSize: 13 }}>
              ⬇️ View Report Card & Exam History
            </Text>
          </Pressable>
        </View>
      )}

      {/* TAB 3: Attendance */}
      {activeTab === "attendance" && (
        <View style={{ gap: 12 }}>
          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
              <View style={styles.ringBadge}>
                <Text style={{ color: "#10B981", fontSize: 18, fontWeight: "900" }}>
                  {attPct}%
                </Text>
                <Text style={{ color: palette.muted, fontSize: 10 }}>Attendance</Text>
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <View style={styles.statLine}>
                  <Text style={{ color: "#10B981", fontWeight: "700", fontSize: 13 }}>● Present</Text>
                  <Text style={{ color: palette.text, fontWeight: "800" }}>{presentDays}</Text>
                </View>
                <View style={styles.statLine}>
                  <Text style={{ color: "#EF4444", fontWeight: "700", fontSize: 13 }}>● Absent</Text>
                  <Text style={{ color: palette.text, fontWeight: "800" }}>{absentDays}</Text>
                </View>
                <View style={styles.statLine}>
                  <Text style={{ color: "#F59E0B", fontWeight: "700", fontSize: 13 }}>● Leave / Late</Text>
                  <Text style={{ color: palette.text, fontWeight: "800" }}>{lateDays}</Text>
                </View>
                <View style={styles.statLine}>
                  <Text style={{ color: palette.muted, fontWeight: "700", fontSize: 13 }}>● Total Days</Text>
                  <Text style={{ color: palette.text, fontWeight: "800" }}>{totalDays}</Text>
                </View>
              </View>
            </View>
          </View>

          {recentRecords.length > 0 && (
            <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text style={[styles.sectionTitle, { color: palette.text, marginBottom: 6 }]}>
                Recent Attendance Log
              </Text>
              {recentRecords.slice(0, 7).map((rec, idx) => (
                <View
                  key={`${rec.date}-${idx}`}
                  style={[
                    styles.infoRow,
                    idx < Math.min(recentRecords.length, 7) - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: palette.border,
                    },
                  ]}
                >
                  <Text style={{ color: palette.text, fontSize: 13 }}>{rec.date}</Text>
                  <View
                    style={[
                      styles.statusPill,
                      {
                        backgroundColor:
                          rec.status === "PRESENT"
                            ? palette.successBg
                            : rec.status === "ABSENT"
                              ? palette.dangerBg
                              : palette.warnBg,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color:
                          rec.status === "PRESENT"
                            ? palette.successText
                            : rec.status === "ABSENT"
                              ? palette.dangerText
                              : palette.warnText,
                        fontSize: 11,
                        fontWeight: "800",
                      }}
                    >
                      {rec.status}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          <Pressable
            onPress={() => onNavigate("attendance")}
            style={[styles.outlineBtn, { borderColor: palette.accent, backgroundColor: palette.accentSoft }]}
          >
            <Text style={{ color: palette.accentText, fontWeight: "800", fontSize: 13 }}>
              📊 View Full Attendance Report
            </Text>
          </Pressable>
        </View>
      )}

      {/* TAB 4: More Details */}
      {activeTab === "more" && (
        <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border, padding: 0, overflow: "hidden" }]}>
          {[
            {
              icon: "💳",
              title: "Fees & Payments",
              sub: "Dues, payments and receipts",
              onPress: () => onNavigate("fees"),
            },
            {
              icon: "📘",
              title: "Homework & Assignments",
              sub: "View and track homework",
              onPress: () => onNavigate("homework"),
            },
            {
              icon: "🗓️",
              title: "Timetable",
              sub: "Class schedule and subjects",
              onPress: () => onNavigate("timetable"),
            },
            {
              icon: "🚌",
              title: "Transport",
              sub: "Bus details and live tracking",
              onPress: () => onNavigate("transport"),
            },
            {
              icon: "🩺",
              title: "Health & Medical",
              sub: "Health records, allergies and reports",
              onPress: () => setShowHealthModal(true),
            },
            {
              icon: "📁",
              title: "Documents",
              sub: "ID card, certificates and other documents",
              onPress: () => setShowDocsModal(true),
            },
            {
              icon: "🏅",
              title: "Achievements",
              sub: "Awards and recognition",
              onPress: () => setShowAchievementsModal(true),
            },
            {
              icon: "🎭",
              title: "Activity & Participation",
              sub: "Clubs, events and co-curriculars",
              onPress: () => setShowActivityModal(true),
            },
          ].map((row, idx, arr) => (
            <Pressable
              key={row.title}
              onPress={row.onPress}
              style={[
                styles.moreRow,
                idx < arr.length - 1 && {
                  borderBottomWidth: 1,
                  borderBottomColor: palette.border,
                },
              ]}
            >
              <View style={[styles.moreIconBox, { backgroundColor: palette.accentSoft }]}>
                <Text style={{ fontSize: 18 }}>{row.icon}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.text, fontWeight: "700", fontSize: 14 }}>
                  {row.title}
                </Text>
                <Text style={{ color: palette.muted, fontSize: 12 }}>{row.sub}</Text>
              </View>
              <Text style={{ color: palette.muted, fontSize: 18 }}>›</Text>
            </Pressable>
          ))}
        </View>
      )}

      {/* Edit Child Details Modal */}
      <Modal visible={showEditModal} transparent animationType="fade" onRequestClose={() => setShowEditModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>Request Profile Update</Text>
            <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 10 }}>
              For security, changes to {studentName}&apos;s official record are verified by the school office.
            </Text>
            <TextInput
              value={editNotes}
              onChangeText={setEditNotes}
              placeholder="e.g., Update address, blood group, or emergency phone..."
              placeholderTextColor={palette.muted}
              multiline
              style={[styles.textArea, { backgroundColor: palette.subCard, borderColor: palette.border, color: palette.text }]}
            />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pressable onPress={() => setShowEditModal(false)} style={[styles.outlineBtn, { flex: 1, borderColor: palette.border }]}>
                <Text style={{ color: palette.text, fontWeight: "700" }}>Cancel</Text>
              </Pressable>
              <Pressable disabled={submittingEdit} onPress={handleEditSubmit} style={[styles.primaryBtn, { flex: 1, backgroundColor: palette.accent }]}>
                <Text style={styles.primaryBtnText}>{submittingEdit ? "Sending..." : "Submit"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Health Modal */}
      <Modal visible={showHealthModal} transparent animationType="fade" onRequestClose={() => setShowHealthModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>Health & Medical</Text>
            <Text style={{ color: palette.muted, fontSize: 13, lineHeight: 20 }}>
              Student: {studentName}{"\n"}
              Emergency Contact: {data?.guardian?.fullName || session.user.name}{"\n"}
              Phone: {data?.guardian?.phone || session.user.phone || "On file"}{"\n\n"}
              No critical medical alerts flagged. Use Helpdesk to submit updated medical certificates.
            </Text>
            <Pressable onPress={() => setShowHealthModal(false)} style={[styles.primaryBtn, { backgroundColor: palette.accent, marginTop: 12 }]}>
              <Text style={styles.primaryBtnText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Documents Modal */}
      <Modal visible={showDocsModal} transparent animationType="fade" onRequestClose={() => setShowDocsModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>Documents</Text>
            <Text style={{ color: palette.muted, fontSize: 13, lineHeight: 20 }}>
              • Student ID Card ({admissionNo}){"\n"}
              • Fee Receipts (available under Fees & Payments){"\n"}
              • Report Cards (available under Examinations)
            </Text>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              <Pressable onPress={() => { setShowDocsModal(false); onNavigate("fees"); }} style={[styles.outlineBtn, { flex: 1, borderColor: palette.border }]}>
                <Text style={{ color: palette.text, fontWeight: "700" }}>Receipts</Text>
              </Pressable>
              <Pressable onPress={() => setShowDocsModal(false)} style={[styles.primaryBtn, { flex: 1, backgroundColor: palette.accent }]}>
                <Text style={styles.primaryBtnText}>Close</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Achievements Modal */}
      <Modal visible={showAchievementsModal} transparent animationType="fade" onRequestClose={() => setShowAchievementsModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>Achievements & Awards</Text>
            <Text style={{ color: palette.muted, fontSize: 13, lineHeight: 20 }}>
              Academic & co-curricular awards published by {session.school.name} for {studentName} appear here once issued by teachers.
            </Text>
            <Pressable onPress={() => setShowAchievementsModal(false)} style={[styles.primaryBtn, { backgroundColor: palette.accent, marginTop: 12 }]}>
              <Text style={styles.primaryBtnText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Activity Modal */}
      <Modal visible={showActivityModal} transparent animationType="fade" onRequestClose={() => setShowActivityModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>Activity & Participation</Text>
            <Text style={{ color: palette.muted, fontSize: 13, lineHeight: 20 }}>
              Clubs, sports days, and school events for {classSection} are announced in Notices & Events.
            </Text>
            <Pressable onPress={() => setShowActivityModal(false)} style={[styles.primaryBtn, { backgroundColor: palette.accent, marginTop: 12 }]}>
              <Text style={styles.primaryBtnText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12, paddingBottom: 24 },
  heroCard: {
    borderRadius: 18,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  avatarLarge: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "rgba(255,255,255,0.22)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroName: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  heroSub: { color: "rgba(255,255,255,0.9)", fontSize: 12, marginTop: 1 },
  activePill: {
    alignSelf: "flex-start",
    backgroundColor: "#A7F3D0",
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
    marginTop: 6,
  },
  tabRow: { flexDirection: "row", gap: 8 },
  tabPill: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 8,
    alignItems: "center",
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  sectionTitle: { fontSize: 15, fontWeight: "800" },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
  },
  outlineBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  perfCard: {
    borderRadius: 18,
    padding: 16,
  },
  ringBadge: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 7,
    borderColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
  },
  statLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  moreRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
  },
  moreIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
  },
  modalTitle: { fontSize: 17, fontWeight: "800", marginBottom: 8 },
  textArea: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    minHeight: 90,
    marginBottom: 12,
  },
  primaryBtn: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
});
