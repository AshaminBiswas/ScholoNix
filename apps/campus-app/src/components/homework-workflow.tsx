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
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import { STITCH_COLORS, STITCH_GRADIENTS } from "../theme/stitch-theme";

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

  // SCREEN 1: Overview (Stitch Gradient Design)
  if (subScreen === "overview") {
    const upcoming = items.filter((i) => normalizeStatus(i.status) !== "SUBMITTED");

    const subjectIconMeta = (subject: string, idx: number): {
      icon: keyof typeof MaterialIcons.glyphMap;
      color: string;
    } => {
      const s = subject.toLowerCase();
      if (s.includes("math")) return { icon: "functions", color: STITCH_COLORS.gradientStart };
      if (s.includes("sci")) return { icon: "science", color: STITCH_COLORS.amberAccent };
      if (s.includes("eng")) return { icon: "menu-book", color: STITCH_COLORS.skyAccent };
      if (s.includes("social") || s.includes("hist") || s.includes("geo"))
        return { icon: "public", color: STITCH_COLORS.emeraldAccent };
      if (s.includes("hindi") || s.includes("lang") || s.includes("sans"))
        return { icon: "translate", color: STITCH_COLORS.roseAccent };
      if (s.includes("comp") || s.includes("it"))
        return { icon: "computer", color: STITCH_COLORS.gradientStart };
      const palette: Array<{ icon: keyof typeof MaterialIcons.glyphMap; color: string }> = [
        { icon: "functions", color: STITCH_COLORS.gradientStart },
        { icon: "science", color: STITCH_COLORS.amberAccent },
        { icon: "menu-book", color: STITCH_COLORS.skyAccent },
        { icon: "public", color: STITCH_COLORS.emeraldAccent },
      ];
      return palette[idx % palette.length];
    };

    const bentoStats = [
      {
        label: "Total",
        count: counts.total,
        icon: "calendar-month" as const,
        color: STITCH_COLORS.gradientStart,
        onPress: () => {
          setFilter("ALL");
          setSubScreen("list");
        },
      },
      {
        label: "Pending",
        count: counts.pending,
        icon: "schedule" as const,
        color: STITCH_COLORS.amberAccent,
        onPress: () => {
          setFilter("PENDING");
          setSubScreen("list");
        },
      },
      {
        label: "Submitted",
        count: counts.submitted,
        icon: "check-circle" as const,
        color: STITCH_COLORS.emeraldAccent,
        onPress: () => {
          setFilter("SUBMITTED");
          setSubScreen("list");
        },
      },
      {
        label: "Overdue",
        count: counts.overdue,
        icon: "warning" as const,
        color: STITCH_COLORS.roseAccent,
        onPress: () => {
          setFilter("OVERDUE");
          setSubScreen("list");
        },
      },
    ];

    return (
      <View style={{ gap: 16 }}>
        {/* Glowing Gradient Homework Hero Banner */}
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
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: "#FFFFFF", fontSize: 16, fontWeight: "700" }}>
              Homework &amp; Assignments
            </Text>
            <Text style={{ color: "rgba(255, 255, 255, 0.92)", fontSize: 12 }}>
              Keep up with your classwork and deadlines.
            </Text>
          </View>
          <MaterialIcons name="menu-book" size={34} color={STITCH_COLORS.neonCyan} />
        </LinearGradient>

        {/* 2x2 Bento Stat Cards */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {bentoStats.map((stat) => (
            <Pressable
              key={stat.label}
              onPress={stat.onPress}
              style={{ width: "48%", flexGrow: 1 }}
            >
              <LinearGradient
                colors={STITCH_GRADIENTS.pastelCard}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: "rgba(34, 211, 238, 0.4)",
                  padding: 14,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <MaterialIcons name={stat.icon} size={28} color={stat.color} />
                <View>
                  <Text
                    style={{
                      fontSize: 18,
                      fontWeight: "800",
                      color: "#0F172A",
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {stat.count}
                  </Text>
                  <Text style={{ fontSize: 12, color: "#334155", fontWeight: "500" }}>
                    {stat.label}
                  </Text>
                </View>
              </LinearGradient>
            </Pressable>
          ))}
        </View>

        {/* Upcoming Deadlines */}
        <View style={{ gap: 8 }}>
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }}>
              Upcoming Deadlines
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Pressable onPress={() => setSubScreen("history")}>
                <Text style={{ fontSize: 12, fontWeight: "600", color: STITCH_COLORS.neonCyan }}>
                  History
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setFilter("ALL");
                  setSubScreen("list");
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: "600", color: "#FFFFFF" }}>
                  View All
                </Text>
              </Pressable>
            </View>
          </View>

          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              overflow: "hidden",
            }}
          >
            {upcoming.length > 0 ? (
              upcoming.slice(0, 5).map((item, idx) => {
                const meta = subjectIconMeta(item.subjectName || item.title, idx);
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => handleOpenDetails(item)}
                    style={{
                      padding: 14,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      borderTopWidth: idx > 0 ? 1 : 0,
                      borderTopColor: "rgba(148, 163, 184, 0.4)",
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
                      <MaterialIcons name={meta.icon} size={26} color={meta.color} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                          {item.subjectName ? `${item.subjectName} – ${item.title}` : item.title}
                        </Text>
                        <Text
                          style={{
                            fontSize: 12,
                            color: "#334155",
                            fontVariant: ["tabular-nums"],
                          }}
                          numberOfLines={1}
                        >
                          {item.dueDate ? `Due: ${item.dueDate}` : "Due soon"}
                        </Text>
                      </View>
                    </View>
                    <MaterialIcons name="chevron-right" size={22} color="#334155" />
                  </Pressable>
                );
              })
            ) : (
              <View style={{ padding: 16 }}>
                <Text style={{ fontSize: 12, color: "#334155" }}>
                  All homework assignments are up to date.
                </Text>
              </View>
            )}
          </LinearGradient>
        </View>
      </View>
    );
  }

  // SCREEN 2: Assignments List (Stitch Gradient Design)
  if (subScreen === "list") {
    const subjectIconMeta = (subject: string, idx: number): {
      icon: keyof typeof MaterialIcons.glyphMap;
      color: string;
    } => {
      const s = subject.toLowerCase();
      if (s.includes("math")) return { icon: "functions", color: STITCH_COLORS.gradientStart };
      if (s.includes("sci")) return { icon: "science", color: STITCH_COLORS.amberAccent };
      if (s.includes("eng")) return { icon: "menu-book", color: STITCH_COLORS.skyAccent };
      if (s.includes("social") || s.includes("hist") || s.includes("geo"))
        return { icon: "public", color: STITCH_COLORS.emeraldAccent };
      if (s.includes("hindi") || s.includes("lang") || s.includes("sans"))
        return { icon: "translate", color: STITCH_COLORS.roseAccent };
      if (s.includes("comp") || s.includes("it"))
        return { icon: "computer", color: STITCH_COLORS.gradientStart };
      const palette: Array<{ icon: keyof typeof MaterialIcons.glyphMap; color: string }> = [
        { icon: "functions", color: STITCH_COLORS.gradientStart },
        { icon: "science", color: STITCH_COLORS.amberAccent },
        { icon: "menu-book", color: STITCH_COLORS.skyAccent },
        { icon: "public", color: STITCH_COLORS.emeraldAccent },
      ];
      return palette[idx % palette.length];
    };

    return (
      <View style={{ gap: 12 }}>
        <Pressable
          onPress={() => setSubScreen("overview")}
          style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 }}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialIcons name="chevron-left" size={22} color="#FFFFFF" />
          </View>
          <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }}>Assignments</Text>
        </Pressable>

        {/* 4-Tab Filter Pill Bar */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ flexDirection: "row", borderRadius: 9999, padding: 4, gap: 4 }}
        >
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
                style={{
                  flex: 1,
                  borderRadius: 9999,
                  paddingVertical: 7,
                  alignItems: "center",
                  backgroundColor: active ? "#FFFFFF" : "transparent",
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "700",
                    color: active ? STITCH_COLORS.gradientStart : "#334155",
                  }}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </LinearGradient>

        {/* Search Bar */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              borderRadius: 9999,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              paddingHorizontal: 14,
              paddingVertical: 8,
            }}
          >
            <MaterialIcons name="search" size={20} color="#334155" />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search assignments..."
              placeholderTextColor="#475569"
              style={{ flex: 1, fontSize: 14, color: "#0F172A", padding: 0 }}
            />
          </LinearGradient>

          <Pressable
            onPress={() => {
              if (searchQuery) setSearchQuery("");
              else setFilter((prev) => (prev === "ALL" ? "PENDING" : "ALL"));
            }}
            accessibilityLabel="Filter or clear search"
          >
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MaterialIcons name={searchQuery ? "close" : "filter-list"} size={20} color={STITCH_COLORS.gradientStart} />
            </LinearGradient>
          </Pressable>
        </View>

        {/* Assignments List */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 16,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            overflow: "hidden",
          }}
        >
          {filteredItems.length > 0 ? (
            filteredItems.map((item, idx) => {
              const st = normalizeStatus(item.status);
              const pill =
                st === "SUBMITTED"
                  ? { bg: STITCH_COLORS.emeraldContainer, text: STITCH_COLORS.emeraldAccent, label: "Submitted" }
                  : st === "OVERDUE"
                    ? { bg: STITCH_COLORS.roseContainer, text: STITCH_COLORS.roseAccent, label: "Overdue" }
                    : { bg: STITCH_COLORS.amberContainer, text: STITCH_COLORS.amberAccent, label: "Pending" };
              const meta = subjectIconMeta(item.subjectName || item.title, idx);

              return (
                <Pressable
                  key={item.id}
                  onPress={() => handleOpenDetails(item)}
                  style={{
                    padding: 12,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    borderTopWidth: idx > 0 ? 1 : 0,
                    borderTopColor: "rgba(148, 163, 184, 0.4)",
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
                    <MaterialIcons name={meta.icon} size={26} color={meta.color} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                        {item.subjectName || "Classwork"}
                      </Text>
                      <Text style={{ fontSize: 12, color: "#334155" }} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: "600",
                          color: "#475569",
                          fontVariant: ["tabular-nums"],
                        }}
                        numberOfLines={1}
                      >
                        {st === "SUBMITTED"
                          ? `Submitted: ${item.submittedAt || item.dueDate || "Done"}`
                          : `Due: ${item.dueDate || "Soon"}`}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={{
                      backgroundColor: pill.bg,
                      borderRadius: 999,
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: pill.text }}>{pill.label}</Text>
                  </View>
                </Pressable>
              );
            })
          ) : (
            <View style={{ padding: 16 }}>
              <Text style={{ fontSize: 12, color: "#334155" }}>No matching assignments found.</Text>
            </View>
          )}
        </LinearGradient>
      </View>
    );
  }

  // SCREEN 3: Assignment Details (Stitch Gradient Design)
  if (subScreen === "details" && selectedItem) {
    const st = normalizeStatus(selectedItem.status);
    const pill =
      st === "SUBMITTED"
        ? { bg: STITCH_COLORS.emeraldContainer, text: STITCH_COLORS.emeraldAccent, label: "Submitted" }
        : st === "OVERDUE"
          ? { bg: STITCH_COLORS.roseContainer, text: STITCH_COLORS.roseAccent, label: "Overdue" }
          : { bg: STITCH_COLORS.amberContainer, text: STITCH_COLORS.amberAccent, label: "Pending" };

    const subjLower = (selectedItem.subjectName || selectedItem.title).toLowerCase();
    const heroIcon: keyof typeof MaterialIcons.glyphMap = subjLower.includes("math")
      ? "functions"
      : subjLower.includes("sci")
        ? "science"
        : subjLower.includes("eng")
          ? "menu-book"
          : subjLower.includes("social") || subjLower.includes("hist")
            ? "public"
            : subjLower.includes("hindi")
              ? "translate"
              : subjLower.includes("comp")
                ? "computer"
                : "assignment";

    const attachmentFileName = `${selectedItem.title.replace(/[^a-zA-Z0-9]+/g, "_")}.pdf`;
    const classSubtitle = data?.selectedChild
      ? `${selectedItem.title} • ${data.selectedChild.grade} – Section ${data.selectedChild.section}`
      : selectedItem.title;

    const handleDownloadAttachment = async () => {
      try {
        await Share.share({
          title: attachmentFileName,
          message: `${selectedItem.subjectName || "Assignment"}: ${selectedItem.title} (${attachmentFileName})`,
        });
      } catch {
        // user cancelled share sheet
      }
    };

    return (
      <View style={{ gap: 16 }}>
        <Pressable
          onPress={() => setSubScreen("list")}
          style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 }}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialIcons name="chevron-left" size={22} color="#FFFFFF" />
          </View>
          <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }}>
            Assignment Details
          </Text>
        </Pressable>

        {/* Subject & Title Header Card */}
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
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
            <MaterialIcons name={heroIcon} size={32} color={STITCH_COLORS.neonCyan} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }} numberOfLines={1}>
                {selectedItem.subjectName || "Assignment"}
              </Text>
              <Text style={{ fontSize: 12, color: "rgba(255, 255, 255, 0.92)" }} numberOfLines={2}>
                {classSubtitle}
              </Text>
            </View>
          </View>
          <View
            style={{
              backgroundColor: pill.bg,
              borderRadius: 999,
              paddingHorizontal: 10,
              paddingVertical: 4,
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: "700", color: pill.text }}>{pill.label}</Text>
          </View>
        </LinearGradient>

        {/* Metadata Card */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 16,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            overflow: "hidden",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <MaterialIcons name="event" size={20} color={STITCH_COLORS.gradientStart} />
              <Text style={{ fontSize: 13, color: "#334155" }}>Due Date</Text>
            </View>
            <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
              {selectedItem.dueDate || "—"}
            </Text>
          </View>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              padding: 14,
              borderTopWidth: 1,
              borderTopColor: "rgba(148, 163, 184, 0.4)",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <MaterialIcons name="calendar-today" size={20} color={STITCH_COLORS.gradientStart} />
              <Text style={{ fontSize: 13, color: "#334155" }}>Assigned On</Text>
            </View>
            <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
              {selectedItem.assignedAt || "—"}
            </Text>
          </View>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              padding: 14,
              borderTopWidth: 1,
              borderTopColor: "rgba(148, 163, 184, 0.4)",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <MaterialIcons name="person" size={20} color={STITCH_COLORS.gradientStart} />
              <Text style={{ fontSize: 13, color: "#334155" }}>Teacher</Text>
            </View>
            <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A" }}>
              {selectedItem.teacherName || "Subject Teacher"}
            </Text>
          </View>
        </LinearGradient>

        {/* Description Card */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 16,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            padding: 16,
            gap: 6,
          }}
        >
          <Text style={{ fontSize: 15, fontWeight: "700", color: "#0F172A" }}>Description</Text>
          <Text style={{ fontSize: 13, color: "#334155", lineHeight: 19 }}>
            {selectedItem.description ||
              "Solve the assigned questions and upload your completed work in a single PDF."}
          </Text>
        </LinearGradient>

        {/* Attachments Card */}
        <View style={{ gap: 8 }}>
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 15, fontWeight: "700", color: "#FFFFFF" }}>
              Attachments (1)
            </Text>
            <Pressable onPress={() => void handleDownloadAttachment()}>
              <Text style={{ fontSize: 12, fontWeight: "600", color: STITCH_COLORS.neonCyan }}>
                Download All
              </Text>
            </Pressable>
          </View>

          <Pressable onPress={() => void handleDownloadAttachment()}>
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                borderRadius: 16,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                padding: 14,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
                <MaterialIcons name="picture-as-pdf" size={28} color={STITCH_COLORS.roseAccent} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                    {attachmentFileName}
                  </Text>
                  <Text style={{ fontSize: 12, color: "#334155", fontVariant: ["tabular-nums"] }}>
                    2.4 MB
                  </Text>
                </View>
              </View>
              <MaterialIcons name="download" size={24} color={STITCH_COLORS.gradientStart} />
            </LinearGradient>
          </Pressable>
        </View>

        {/* Primary CTA */}
        {st !== "SUBMITTED" ? (
          <Pressable onPress={() => setSubScreen("submit")}>
            <LinearGradient
              colors={STITCH_GRADIENTS.cta}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={{
                height: 48,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.5)",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              <MaterialIcons name="upload" size={20} color="#FFFFFF" />
              <Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "700" }}>
                Submit Assignment
              </Text>
            </LinearGradient>
          </Pressable>
        ) : null}
      </View>
    );
  }

  // SCREEN 4: Submit Assignment (Stitch Gradient Design)
  if (subScreen === "submit" && selectedItem) {
    return (
      <View style={{ gap: 16 }}>
        <Pressable
          onPress={() => setSubScreen("details")}
          style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 }}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialIcons name="chevron-left" size={22} color="#FFFFFF" />
          </View>
          <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }}>
            Submit Assignment
          </Text>
        </Pressable>

        {/* Upload Dropzone Card */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 20,
            borderWidth: 2,
            borderStyle: "dashed",
            borderColor: "rgba(109, 40, 217, 0.55)",
            padding: 22,
            alignItems: "center",
            gap: 12,
          }}
        >
          <View
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              backgroundColor: "rgba(124, 58, 237, 0.2)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialIcons name="cloud-upload" size={32} color={STITCH_COLORS.gradientStart} />
          </View>
          <View style={{ alignItems: "center", gap: 4 }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: "#0F172A" }}>
              Upload Your Work
            </Text>
            <Text style={{ fontSize: 12, color: "#334155", textAlign: "center" }}>
              Upload PDF, images or a single file (Max size: 10 MB)
            </Text>
          </View>
          <Pressable
            onPress={() => {
              setSelectedFileName(`${selectedItem.title.replace(/[^a-zA-Z0-9]+/g, "_")}_Submission.pdf`);
              setSelectedFileSize("3.2 MB");
            }}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: STITCH_COLORS.gradientStart,
              backgroundColor: "#FFFFFF",
              paddingHorizontal: 18,
              paddingVertical: 9,
            }}
          >
            <MaterialIcons name="folder-open" size={18} color={STITCH_COLORS.gradientStart} />
            <Text style={{ fontSize: 13, fontWeight: "700", color: STITCH_COLORS.gradientStart }}>
              Choose File
            </Text>
          </Pressable>
        </LinearGradient>

        {/* Selected File Card */}
        {selectedFileName ? (
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 15, fontWeight: "700", color: "#FFFFFF", paddingHorizontal: 4 }}>
              Selected File
            </Text>
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                borderRadius: 16,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                padding: 14,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
                <MaterialIcons name="picture-as-pdf" size={28} color={STITCH_COLORS.roseAccent} />
                <View style={{ flex: 1 }}>
                  <TextInput
                    value={selectedFileName}
                    onChangeText={setSelectedFileName}
                    placeholder="Filename (e.g. Worksheet4.pdf)"
                    placeholderTextColor="#475569"
                    style={{ fontSize: 14, fontWeight: "700", color: "#0F172A", padding: 0 }}
                  />
                  <Text style={{ fontSize: 12, color: "#334155", fontVariant: ["tabular-nums"] }}>
                    {selectedFileSize}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => setSelectedFileName("")}
                hitSlop={8}
                accessibilityLabel="Remove selected file"
              >
                <MaterialIcons name="close" size={20} color="#334155" />
              </Pressable>
            </LinearGradient>
          </View>
        ) : null}

        {/* Remarks Card */}
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 15, fontWeight: "700", color: "#FFFFFF", paddingHorizontal: 4 }}>
            Remarks (Optional)
          </Text>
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
            <TextInput
              value={remarks}
              onChangeText={(val) => setRemarks(val.slice(0, 200))}
              multiline
              numberOfLines={3}
              placeholder="Add a note for your teacher..."
              placeholderTextColor="#475569"
              style={{
                fontSize: 14,
                color: "#0F172A",
                minHeight: 72,
                textAlignVertical: "top",
                padding: 0,
              }}
            />
            <Text
              style={{
                alignSelf: "flex-end",
                fontSize: 11,
                fontWeight: "600",
                color: "#334155",
                fontVariant: ["tabular-nums"],
              }}
            >
              {remarks.length}/200
            </Text>
          </LinearGradient>
        </View>

        {submitError ? <Text style={styles.errorText}>{submitError}</Text> : null}

        {/* Submit CTA */}
        <Pressable onPress={() => void handleSubmit()} disabled={submitting}>
          <LinearGradient
            colors={STITCH_GRADIENTS.cta}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{
              height: 48,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.5)",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              opacity: submitting ? 0.75 : 1,
            }}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <MaterialIcons name="send" size={20} color="#FFFFFF" />
                <Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "700" }}>Submit</Text>
              </>
            )}
          </LinearGradient>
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

  // SCREEN 5: Assignment Submitted! (Stitch Gradient Design)
  const submittedMeta = selectedItem ? localSubmittedIds[selectedItem.id] : undefined;
  const submittedTimestamp = submittedMeta?.submittedAt || new Date().toLocaleString();
  const subjLower = (selectedItem?.subjectName || selectedItem?.title || "").toLowerCase();
  const submittedIcon: keyof typeof MaterialIcons.glyphMap = subjLower.includes("math")
    ? "functions"
    : subjLower.includes("sci")
      ? "science"
      : subjLower.includes("eng")
        ? "menu-book"
        : subjLower.includes("social") || subjLower.includes("hist")
          ? "public"
          : subjLower.includes("hindi")
            ? "translate"
            : subjLower.includes("comp")
              ? "computer"
              : "assignment-turned-in";

  return (
    <View style={{ alignItems: "center", gap: 18, paddingVertical: 12 }}>
      {/* Glowing Emerald Success Icon */}
      <View
        style={{
          width: 80,
          height: 80,
          borderRadius: 40,
          backgroundColor: STITCH_COLORS.emeraldContainer,
          borderWidth: 2,
          borderColor: STITCH_COLORS.neonCyan,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <MaterialIcons name="check-circle" size={44} color={STITCH_COLORS.emeraldAccent} />
      </View>

      <View style={{ alignItems: "center", gap: 4 }}>
        <Text style={{ fontSize: 22, fontWeight: "800", color: "#FFFFFF", textAlign: "center" }}>
          Assignment Submitted!
        </Text>
        <Text style={{ fontSize: 14, color: "rgba(255, 255, 255, 0.9)", textAlign: "center" }}>
          Your homework has been successfully submitted.
        </Text>
      </View>

      {/* Submission Summary Card */}
      <LinearGradient
        colors={STITCH_GRADIENTS.pastelCard}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          width: "100%",
          borderRadius: 16,
          borderWidth: 1,
          borderColor: "rgba(34, 211, 238, 0.4)",
          padding: 16,
          gap: 12,
        }}
      >
        {selectedItem ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingBottom: 10,
              borderBottomWidth: 1,
              borderBottomColor: "rgba(148, 163, 184, 0.4)",
            }}
          >
            <MaterialIcons name={submittedIcon} size={28} color={STITCH_COLORS.gradientStart} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>
                {selectedItem.subjectName || "Assignment"}
              </Text>
              <Text style={{ fontSize: 12, color: "#334155" }}>{selectedItem.title}</Text>
            </View>
          </View>
        ) : null}

        <View style={styles.rowBetween}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <MaterialIcons name="event" size={18} color={STITCH_COLORS.gradientStart} />
            <Text style={{ fontSize: 12, color: "#334155" }}>Submitted On</Text>
          </View>
          <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
            {submittedTimestamp}
          </Text>
        </View>

        <View style={styles.rowBetween}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <MaterialIcons name="description" size={18} color={STITCH_COLORS.gradientStart} />
            <Text style={{ fontSize: 12, color: "#334155" }}>File</Text>
          </View>
          <Text
            style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"], maxWidth: "62%" }}
            numberOfLines={1}
          >
            {selectedFileName || "Submission.pdf"} ({selectedFileSize})
          </Text>
        </View>

        <View style={styles.rowBetween}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <MaterialIcons name="check-circle" size={18} color={STITCH_COLORS.emeraldAccent} />
            <Text style={{ fontSize: 12, color: "#334155" }}>Status</Text>
          </View>
          <View
            style={{
              backgroundColor: STITCH_COLORS.emeraldContainer,
              borderRadius: 999,
              paddingHorizontal: 10,
              paddingVertical: 3,
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: "700", color: STITCH_COLORS.emeraldAccent }}>
              Submitted
            </Text>
          </View>
        </View>

        {remarks.trim() ? (
          <View style={{ borderTopWidth: 1, borderTopColor: "rgba(148, 163, 184, 0.35)", paddingTop: 8 }}>
            <Text style={{ fontSize: 12, color: "#334155" }}>Notes: {remarks.trim()}</Text>
          </View>
        ) : null}
      </LinearGradient>

      {/* Action Buttons */}
      <View style={{ width: "100%", gap: 10 }}>
        <Pressable onPress={() => setSubScreen("details")}>
          <LinearGradient
            colors={STITCH_GRADIENTS.cta}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{
              height: 48,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.5)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "700" }}>
              View Submission
            </Text>
          </LinearGradient>
        </Pressable>

        <Pressable
          onPress={() => setSubScreen("list")}
          style={{
            height: 48,
            borderRadius: 999,
            backgroundColor: "rgba(15, 12, 41, 0.35)",
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "700" }}>
            Back to Assignments
          </Text>
        </Pressable>

        <View style={{ flexDirection: "row", justifyContent: "center", gap: 20, paddingTop: 4 }}>
          <Pressable
            onPress={() =>
              void Share.share({
                message: `Assignment Submitted: ${selectedItem?.title || "Homework"} (${selectedFileName})`,
              }).catch(() => {})
            }
          >
            <Text style={{ fontSize: 12, fontWeight: "600", color: STITCH_COLORS.neonCyan }}>
              Share Receipt
            </Text>
          </Pressable>
          <Pressable onPress={() => setSubScreen("history")}>
            <Text style={{ fontSize: 12, fontWeight: "600", color: "#FFFFFF" }}>
              Assignment History
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 20,
    padding: 16,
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
    padding: 16,
    alignItems: "center",
    gap: 8,
  },
  chooseBtn: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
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
