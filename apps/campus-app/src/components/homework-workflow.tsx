import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { MobileApiError, type MobileParentDashboardData } from "@scholonix/mobile-shared";

type HomeworkItem = NonNullable<MobileParentDashboardData["homework"]>[number];
type HomeworkSubScreen = "overview" | "list" | "details" | "submit" | "success" | "history";
type HomeworkFilter = "ALL" | "PENDING" | "SUBMITTED" | "OVERDUE";

interface HomeworkWorkflowProps {
  isDark: boolean;
  data: MobileParentDashboardData | null;
  onSubmitHomework: (payload: {
    homeworkId: string;
    fileName?: string;
    fileSizeLabel?: string;
    remarks?: string;
  }) => Promise<{
    success: boolean;
    submission: {
      homeworkId: string;
      status: string;
      fileName: string;
      fileSizeLabel: string;
      remarks: string;
      submittedAt: string;
    };
  }>;
  onSubmittedRefresh: () => void;
}

function normalizeStatus(raw?: string): "PENDING" | "SUBMITTED" | "OVERDUE" {
  const upper = (raw || "PENDING").trim().toUpperCase();
  if (upper === "SUBMITTED" || upper === "COMPLETED") return "SUBMITTED";
  if (upper === "OVERDUE") return "OVERDUE";
  return "PENDING";
}

function getStatusPillColors(status: "PENDING" | "SUBMITTED" | "OVERDUE", isDark: boolean) {
  if (status === "SUBMITTED") {
    return {
      bg: isDark ? "#064E3B" : "#DCFCE7",
      text: isDark ? "#6EE7B7" : "#15803D",
      label: "Submitted",
    };
  }
  if (status === "OVERDUE") {
    return {
      bg: isDark ? "#4C0519" : "#FFE4E6",
      text: isDark ? "#FDA4AF" : "#BE123C",
      label: "Overdue",
    };
  }
  return {
    bg: isDark ? "#451A03" : "#FEF3C7",
    text: isDark ? "#FCD34D" : "#B45309",
    label: "Pending",
  };
}

export function HomeworkWorkflowView({
  isDark,
  data,
  onSubmitHomework,
  onSubmittedRefresh,
}: HomeworkWorkflowProps) {
  const [subScreen, setSubScreen] = useState<HomeworkSubScreen>("overview");
  const [filter, setFilter] = useState<HomeworkFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedItem, setSelectedItem] = useState<HomeworkItem | null>(null);
  const [localSubmittedIds, setLocalSubmittedIds] = useState<Record<string, { fileName: string; fileSizeLabel: string; submittedAt: string }>>({});

  const [selectedFileName, setSelectedFileName] = useState("Homework_Work.pdf");
  const [selectedFileSize, setSelectedFileSize] = useState("2.4 MB");
  const [remarks, setRemarks] = useState("");
  const [historySubject, setHistorySubject] = useState("ALL");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const items = useMemo<HomeworkItem[]>(() => {
    return (data?.homework ?? []).map((item) => {
      const local = localSubmittedIds[item.id];
      if (!local) return item;
      return {
        ...item,
        status: "SUBMITTED",
        submittedAt: local.submittedAt,
      };
    });
  }, [data?.homework, localSubmittedIds]);

  const counts = useMemo(() => {
    let pending = 0;
    let submitted = 0;
    let overdue = 0;
    for (const item of items) {
      const st = normalizeStatus(item.status);
      if (st === "SUBMITTED") submitted += 1;
      else if (st === "OVERDUE") overdue += 1;
      else pending += 1;
    }
    return { total: items.length, pending, submitted, overdue };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const st = normalizeStatus(item.status);
      if (filter !== "ALL" && st !== filter) return false;
      if (!q) return true;
      return `${item.title} ${item.subjectName ?? ""}`.toLowerCase().includes(q);
    });
  }, [filter, items, searchQuery]);

  const handleOpenDetails = (item: HomeworkItem) => {
    setSelectedItem(item);
    setSubmitError(null);
    setSubScreen("details");
  };

  const handleSubmit = async () => {
    if (!selectedItem) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      const res = await onSubmitHomework({
        homeworkId: selectedItem.id,
        fileName: selectedFileName.trim() || "Homework_Work.pdf",
        fileSizeLabel: selectedFileSize,
        remarks: remarks.trim() || undefined,
      });
      setLocalSubmittedIds((prev) => ({
        ...prev,
        [selectedItem.id]: {
          fileName: res.submission.fileName,
          fileSizeLabel: res.submission.fileSizeLabel,
          submittedAt: res.submission.submittedAt,
        },
      }));
      setSubScreen("success");
      onSubmittedRefresh();
    } catch (err) {
      setSubmitError(
        err instanceof MobileApiError ? err.message : "Failed to submit assignment.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  // SCREEN 1: Overview
  if (subScreen === "overview") {
    const upcoming = items.filter((i) => normalizeStatus(i.status) !== "SUBMITTED");
    const completionPct =
      counts.total > 0 ? Math.round((counts.submitted / counts.total) * 100) : 0;
    return (
      <View style={{ gap: 14 }}>
        <View style={styles.heroCard}>
          <View style={styles.heroIconBox}>
            <Text style={{ fontSize: 22 }}>📖</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Homework &amp; Assignments</Text>
            <Text style={styles.heroSub}>Keep up with your classwork and deadlines.</Text>
          </View>
        </View>

        {/* Homework Overview Completion Ring */}
        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <View style={styles.rowBetween}>
            <Text style={[styles.sectionTitle, { color: textPrimary }]}>Homework Overview</Text>
            <Pressable onPress={() => setSubScreen("history")}>
              <Text style={styles.linkText}>History ({counts.submitted}) ›</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            <View
              style={{
                width: 78,
                height: 78,
                borderRadius: 39,
                borderWidth: 6,
                borderColor: "#10B981",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: "#10B981", fontSize: 16, fontWeight: "900" }}>
                {completionPct}%
              </Text>
              <Text style={{ color: textMuted, fontSize: 9.5, fontWeight: "700" }}>
                Completed
              </Text>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.itemSub, { color: textMuted }]}>Completed</Text>
                <Text style={[styles.itemTitle, { color: "#10B981" }]}>{counts.submitted}</Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={[styles.itemSub, { color: textMuted }]}>Pending</Text>
                <Text style={[styles.itemTitle, { color: "#D97706" }]}>{counts.pending}</Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={[styles.itemSub, { color: textMuted }]}>Overdue</Text>
                <Text style={[styles.itemTitle, { color: "#E11D48" }]}>{counts.overdue}</Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={[styles.itemSub, { color: textMuted }]}>Total</Text>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>{counts.total}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.kpiGrid}>
          <Pressable
            onPress={() => {
              setFilter("ALL");
              setSubScreen("list");
            }}
            style={[styles.kpiTile, { backgroundColor: card, borderColor: border }]}
          >
            <Text style={styles.kpiIcon}>📅</Text>
            <View>
              <Text style={[styles.kpiNum, { color: textPrimary }]}>{counts.total}</Text>
              <Text style={[styles.kpiLabel, { color: textMuted }]}>Total</Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => {
              setFilter("PENDING");
              setSubScreen("list");
            }}
            style={[styles.kpiTile, { backgroundColor: card, borderColor: border }]}
          >
            <Text style={styles.kpiIcon}>🕒</Text>
            <View>
              <Text style={[styles.kpiNum, { color: "#D97706" }]}>{counts.pending}</Text>
              <Text style={[styles.kpiLabel, { color: textMuted }]}>Pending</Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => {
              setFilter("SUBMITTED");
              setSubScreen("list");
            }}
            style={[styles.kpiTile, { backgroundColor: card, borderColor: border }]}
          >
            <Text style={styles.kpiIcon}>✅</Text>
            <View>
              <Text style={[styles.kpiNum, { color: "#10B981" }]}>{counts.submitted}</Text>
              <Text style={[styles.kpiLabel, { color: textMuted }]}>Submitted</Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => {
              setFilter("OVERDUE");
              setSubScreen("list");
            }}
            style={[styles.kpiTile, { backgroundColor: card, borderColor: border }]}
          >
            <Text style={styles.kpiIcon}>⚠️</Text>
            <View>
              <Text style={[styles.kpiNum, { color: "#E11D48" }]}>{counts.overdue}</Text>
              <Text style={[styles.kpiLabel, { color: textMuted }]}>Overdue</Text>
            </View>
          </Pressable>
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <View style={styles.rowBetween}>
            <Text style={[styles.sectionTitle, { color: textPrimary }]}>Upcoming Deadlines</Text>
            <Pressable
              onPress={() => {
                setFilter("ALL");
                setSubScreen("list");
              }}
            >
              <Text style={styles.linkText}>View All</Text>
            </Pressable>
          </View>
          {upcoming.length > 0 ? (
            upcoming.slice(0, 4).map((item) => (
              <Pressable
                key={item.id}
                onPress={() => handleOpenDetails(item)}
                style={[styles.listRow, { borderTopColor: border }]}
              >
                <View style={[styles.smallIconBox, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
                  <Text style={{ fontSize: 18 }}>📘</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: textPrimary }]}>
                    {item.subjectName ? `${item.subjectName} — ${item.title}` : item.title}
                  </Text>
                  <Text style={[styles.itemSub, { color: textMuted }]}>
                    {item.dueDate ? `Due: ${item.dueDate}` : "Due soon"}
                  </Text>
                </View>
                <Text style={{ fontSize: 18, color: textMuted }}>›</Text>
              </Pressable>
            ))
          ) : (
            <Text style={[styles.itemSub, { color: textMuted }]}>
              All homework assignments are up to date.
            </Text>
          )}
        </View>
      </View>
    );
  }

  // SCREEN 2: Assignments List
  if (subScreen === "list") {
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("overview")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Assignments</Text>
        </Pressable>

        <View style={styles.filterRow}>
          {(
            [
              { id: "ALL", label: "All" },
              { id: "PENDING", label: "Pending" },
              { id: "SUBMITTED", label: "Submitted" },
              { id: "OVERDUE", label: "Overdue" },
            ] as const
          ).map((f) => {
            const active = filter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setFilter(f.id)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? "#6366F1" : subCard,
                    borderColor: active ? "#6366F1" : border,
                  },
                ]}
              >
                <Text style={{ fontSize: 11.5, fontWeight: "800", color: active ? "#FFFFFF" : textPrimary }}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search assignments..."
          placeholderTextColor={textMuted}
          style={[styles.searchInput, { color: textPrimary, borderColor: border, backgroundColor: card }]}
        />

        {filteredItems.length > 0 ? (
          filteredItems.map((item) => {
            const st = normalizeStatus(item.status);
            const pill = getStatusPillColors(st, isDark);
            return (
              <Pressable
                key={item.id}
                onPress={() => handleOpenDetails(item)}
                style={[styles.assignCard, { backgroundColor: card, borderColor: border }]}
              >
                <View style={[styles.smallIconBox, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
                  <Text style={{ fontSize: 18 }}>📘</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: textPrimary }]}>
                    {item.subjectName || item.title}
                  </Text>
                  <Text style={[styles.itemSub, { color: textMuted }]} numberOfLines={1}>
                    {item.title} {item.dueDate ? `· Due: ${item.dueDate}` : ""}
                  </Text>
                </View>
                <View style={[styles.statusPill, { backgroundColor: pill.bg }]}>
                  <Text style={{ fontSize: 10.5, fontWeight: "800", color: pill.text }}>{pill.label}</Text>
                </View>
                <Text style={{ fontSize: 18, color: textMuted }}>›</Text>
              </Pressable>
            );
          })
        ) : (
          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>No matching assignments found.</Text>
          </View>
        )}
      </View>
    );
  }

  // SCREEN 3: Assignment Details
  if (subScreen === "details" && selectedItem) {
    const st = normalizeStatus(selectedItem.status);
    const pill = getStatusPillColors(st, isDark);
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("list")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Assignment Details</Text>
        </Pressable>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <View style={styles.rowBetween}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
              <View style={[styles.smallIconBox, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
                <Text style={{ fontSize: 18 }}>📘</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>
                  {selectedItem.subjectName || "Subject"}
                </Text>
                <Text style={[styles.itemSub, { color: textMuted }]}>{selectedItem.title}</Text>
              </View>
            </View>
            <View style={[styles.statusPill, { backgroundColor: pill.bg }]}>
              <Text style={{ fontSize: 11, fontWeight: "800", color: pill.text }}>{pill.label}</Text>
            </View>
          </View>

          <View style={[styles.detailRow, { borderTopColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>📅 Due Date</Text>
            <Text style={[styles.itemTitle, { color: textPrimary }]}>{selectedItem.dueDate || "—"}</Text>
          </View>
          <View style={[styles.detailRow, { borderTopColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>🗓️ Assigned On</Text>
            <Text style={[styles.itemTitle, { color: textPrimary }]}>{selectedItem.assignedAt || "—"}</Text>
          </View>
          <View style={[styles.detailRow, { borderTopColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>👤 Teacher</Text>
            <Text style={[styles.itemTitle, { color: textPrimary }]}>
              {selectedItem.teacherName || "Subject Teacher"}
            </Text>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>Description</Text>
          <Text style={[styles.itemSub, { color: textMuted }]}>
            {selectedItem.description ||
              "Complete the assigned classwork and upload your completed PDF or photo before the due date."}
          </Text>
        </View>

        {st !== "SUBMITTED" ? (
          <Pressable onPress={() => setSubScreen("submit")} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>📤  Submit Assignment</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  // SCREEN 4: Submit Assignment
  if (subScreen === "submit" && selectedItem) {
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("details")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Submit Assignment</Text>
        </Pressable>

        <View style={[styles.uploadBox, { backgroundColor: card, borderColor: "#6366F1" }]}>
          <Text style={{ fontSize: 32 }}>☁️</Text>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>Upload Your Work</Text>
          <Text style={[styles.itemSub, { color: textMuted, textAlign: "center" }]}>
            Upload PDF, images or a single file (Max size: 10 MB)
          </Text>
          <Pressable
            onPress={() => {
              setSelectedFileName(`${selectedItem.title.replace(/\s+/g, "_")}_Submission.pdf`);
              setSelectedFileSize("2.8 MB");
            }}
            style={[styles.chooseBtn, { backgroundColor: subCard, borderColor: border }]}
          >
            <Text style={[styles.itemTitle, { color: "#6366F1" }]}>📁  Choose File</Text>
          </Pressable>
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>Selected File</Text>
          <TextInput
            value={selectedFileName}
            onChangeText={setSelectedFileName}
            placeholder="Filename (e.g. Worksheet4.pdf)"
            placeholderTextColor={textMuted}
            style={[styles.searchInput, { color: textPrimary, borderColor: border, backgroundColor: subCard }]}
          />
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>Remarks (Optional)</Text>
          <TextInput
            value={remarks}
            onChangeText={(val) => setRemarks(val.slice(0, 200))}
            multiline
            numberOfLines={3}
            placeholder="Add a note for your teacher..."
            placeholderTextColor={textMuted}
            style={[
              styles.searchInput,
              { color: textPrimary, borderColor: border, backgroundColor: subCard, minHeight: 72 },
            ]}
          />
          <Text style={[styles.itemSub, { color: textMuted, textAlign: "right" }]}>
            {remarks.length}/200
          </Text>
        </View>

        {submitError ? <Text style={styles.errorText}>{submitError}</Text> : null}

        <Pressable onPress={() => void handleSubmit()} disabled={submitting} style={styles.primaryBtn}>
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>➤  Submit</Text>
          )}
        </Pressable>
      </View>
    );
  }

  // SCREEN 6: Assignment History
  if (subScreen === "history") {
    const submittedItems = items.filter((i) => normalizeStatus(i.status) === "SUBMITTED");
    const subjects = Array.from(
      new Set(submittedItems.map((i) => i.subjectName || "General")),
    );
    const filteredHistory =
      historySubject === "ALL"
        ? submittedItems
        : submittedItems.filter((i) => (i.subjectName || "General") === historySubject);

    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("overview")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Assignment History</Text>
        </Pressable>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {["ALL", ...subjects].map((subj) => {
            const active = historySubject === subj;
            return (
              <Pressable
                key={subj}
                onPress={() => setHistorySubject(subj)}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: active ? "#6366F1" : border,
                  backgroundColor: active ? "#6366F1" : subCard,
                }}
              >
                <Text style={{ fontSize: 11.5, fontWeight: "700", color: active ? "#FFFFFF" : textPrimary }}>
                  {subj === "ALL" ? "All Subjects" : subj}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {filteredHistory.length > 0 ? (
          filteredHistory.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => handleOpenDetails(item)}
              style={[styles.card, { backgroundColor: card, borderColor: border }]}
            >
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: textPrimary }]}>{item.title}</Text>
                  <Text style={[styles.itemSub, { color: textMuted }]}>
                    {item.subjectName || "Subject"} · Due {item.dueDate || "—"}
                  </Text>
                </View>
                <View
                  style={{
                    backgroundColor: isDark ? "#064E3B" : "#DCFCE7",
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: 999,
                  }}
                >
                  <Text style={{ color: isDark ? "#6EE7B7" : "#15803D", fontSize: 11, fontWeight: "800" }}>
                    Submitted
                  </Text>
                </View>
              </View>
            </Pressable>
          ))
        ) : (
          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>
              No submitted assignments in this filter yet.
            </Text>
          </View>
        )}
      </View>
    );
  }

  // SCREEN 5: Assignment Submitted!
  return (
    <View style={[styles.card, { backgroundColor: card, borderColor: border, alignItems: "center", paddingVertical: 24 }]}>
      <View style={styles.successCircle}>
        <Text style={{ fontSize: 30, color: "#FFFFFF" }}>✓</Text>
      </View>
      <Text style={[styles.sectionTitle, { color: textPrimary, fontSize: 18 }]}>
        Assignment Submitted!
      </Text>
      <Text style={[styles.itemSub, { color: textMuted, textAlign: "center" }]}>
        Your homework has been successfully submitted.
      </Text>

      {selectedItem ? (
        <View style={[styles.summaryBox, { backgroundColor: subCard, borderColor: border }]}>
          <Text style={[styles.itemTitle, { color: textPrimary }]}>
            {selectedItem.subjectName ? `${selectedItem.subjectName} — ${selectedItem.title}` : selectedItem.title}
          </Text>
          <Text style={[styles.itemSub, { color: textMuted }]}>File: {selectedFileName}</Text>
          <Text style={[styles.itemSub, { color: "#10B981", fontWeight: "800" }]}>Status: Submitted</Text>
          {remarks.trim() ? (
            <Text style={[styles.itemSub, { color: textMuted }]}>Notes: {remarks.trim()}</Text>
          ) : null}
        </View>
      ) : null}

      <View style={[styles.summaryBox, { backgroundColor: subCard, borderColor: border }]}>
        <Text style={[styles.itemTitle, { color: textPrimary }]}>Teacher Feedback</Text>
        <Text style={[styles.itemSub, { color: textMuted }]}>
          {selectedItem?.teacherName || "Subject Teacher"} · Pending review after submission.
        </Text>
      </View>

      <Pressable
        onPress={() =>
          void Share.share({
            message: `Assignment Submitted: ${selectedItem?.title || "Homework"} (${selectedFileName})`,
          }).catch(() => {})
        }
        style={[styles.secondaryBtn, { width: "100%", borderColor: border, backgroundColor: subCard }]}
      >
        <Text style={[styles.itemTitle, { color: textPrimary }]}>📤 Share Submission Receipt</Text>
      </Pressable>

      <Pressable onPress={() => setSubScreen("details")} style={[styles.primaryBtn, { width: "100%" }]}>
        <Text style={styles.primaryBtnText}>View Submission</Text>
      </Pressable>
      <Pressable
        onPress={() => setSubScreen("history")}
        style={[styles.secondaryBtn, { width: "100%", borderColor: border, backgroundColor: subCard }]}
      >
        <Text style={[styles.itemTitle, { color: textPrimary }]}>Assignment History</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 20,
    padding: 18,
    backgroundColor: "#6366F1",
  },
  heroIconBox: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 17, fontWeight: "900" },
  heroSub: { color: "#E0E7FF", fontSize: 12, fontWeight: "600", marginTop: 2 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpiTile: {
    width: "48%",
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  kpiIcon: { fontSize: 22 },
  kpiNum: { fontSize: 20, fontWeight: "900" },
  kpiLabel: { fontSize: 12, fontWeight: "700" },
  card: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 10 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 15, fontWeight: "800" },
  linkText: { fontSize: 12, fontWeight: "800", color: "#6366F1" },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  smallIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  itemTitle: { fontSize: 13.5, fontWeight: "700" },
  itemSub: { fontSize: 12, lineHeight: 17 },
  backRow: { paddingVertical: 4 },
  backText: { fontSize: 16, fontWeight: "800" },
  filterRow: { flexDirection: "row", gap: 6 },
  filterPill: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 8,
    alignItems: "center",
  },
  searchInput: { borderWidth: 1, borderRadius: 14, padding: 11, fontSize: 13.5 },
  assignCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
  },
  statusPill: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4 },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 10,
    borderTopWidth: 1,
  },
  uploadBox: {
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: "dashed",
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  chooseBtn: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 10,
    marginTop: 4,
  },
  primaryBtn: {
    backgroundColor: "#6366F1",
    borderRadius: 24,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  secondaryBtn: {
    borderWidth: 1,
    borderRadius: 24,
    paddingVertical: 13,
    alignItems: "center",
  },
  errorText: { color: "#E11D48", fontSize: 12, fontWeight: "700" },
  successCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
  },
  summaryBox: {
    width: "100%",
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 4,
  },
});
