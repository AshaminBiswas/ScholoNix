import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import { STITCH_COLORS, STITCH_GRADIENTS } from "../theme/stitch-theme";
import { MobileListSkeleton } from "./mobile-skeleton";

export type HelpdeskSubScreen = "hub" | "raise" | "details" | "requests" | "contact";

export type SupportTicketPriority = "LOW" | "MEDIUM" | "HIGH";
export type SupportTicketStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED";

export interface SupportMessageItem {
  id: string;
  senderName: string;
  body: string;
  createdAt: string;
}

export interface SupportTicketItem {
  id: string;
  ticketCode: string;
  category: string;
  subject: string;
  description: string;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  createdAt: string;
  messages: SupportMessageItem[];
}

export interface HelpdeskSchoolInfo {
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
}

interface HelpdeskWorkflowViewProps {
  isDark: boolean;
  schoolInfo?: HelpdeskSchoolInfo | null;
  onLoadTickets: () => Promise<{ success: boolean; tickets: SupportTicketItem[] }>;
  onCreateTicket: (payload: {
    category: string;
    subject: string;
    description: string;
    priority?: SupportTicketPriority;
  }) => Promise<{ success: boolean; ticket: SupportTicketItem }>;
  onReplyTicket: (payload: {
    ticketCode: string;
    message: string;
  }) => Promise<{ success: boolean; reply: SupportMessageItem }>;
}

const CATEGORIES = [
  { id: "Fees & Payments", department: "Accounts", icon: "💳" },
  { id: "Transport", department: "Transport Desk", icon: "🚌" },
  { id: "ID Card", department: "Admin Office", icon: "🪪" },
  { id: "Academics", department: "Academic Cell", icon: "📚" },
  { id: "Leave / Attendance", department: "Class Teacher", icon: "📅" },
  { id: "General", department: "Front Desk", icon: "💬" },
] as const;

const FAQ_ITEMS = [
  {
    q: "How can I pay my fees online?",
    a: "Open the Fees tab from the bottom navigation or Home grid, select pending fee items, choose UPI / Card / Net Banking, and complete the payment.",
  },
  {
    q: "How do I download my receipt?",
    a: "Go to Fees -> Payment History, tap any completed transaction, and tap Download Receipt (PDF).",
  },
  {
    q: "How to apply for leave?",
    a: "Open Attendance from the Home grid, tap Leave Request, choose dates and reason, and submit to your class teacher.",
  },
  {
    q: "How can I get a new ID card?",
    a: "Raise a support request under the 'ID Card' category with your student admission number and reason for replacement.",
  },
];

const GUIDELINES_ITEMS = [
  "Include your Admission / Roll number for faster verification.",
  "Use 'Fees & Payments' for receipt mismatches or online transaction queries.",
  "Response SLA is 24 working hours for standard queries and 4 hours for urgent transport/safety issues.",
  "Please avoid opening duplicate tickets for the same issue; reply inside the active thread instead.",
];

function departmentForCategory(category: string): string {
  const match = CATEGORIES.find((c) => c.id.toLowerCase() === category.toLowerCase());
  return match?.department ?? "School Support";
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

export function HelpdeskWorkflowView({
  isDark,
  schoolInfo,
  onLoadTickets,
  onCreateTicket,
  onReplyTicket,
}: HelpdeskWorkflowViewProps) {
  const [subScreen, setSubScreen] = useState<HelpdeskSubScreen>("hub");
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter & selection state
  const [statusFilter, setStatusFilter] = useState<"ALL" | SupportTicketStatus>("ALL");
  const [selectedTicketCode, setSelectedTicketCode] = useState<string | null>(null);

  // Raise Request form state
  const [category, setCategory] = useState<string>(CATEGORIES[0].id);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<SupportTicketPriority>("MEDIUM");
  const [attachmentLabel, setAttachmentLabel] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Conversation reply state
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  // Contact / FAQs / Guidelines / Feedback state
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [showGuidelinesModal, setShowGuidelinesModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackNotes, setFeedbackNotes] = useState("");

  const palette = useMemo(
    () => ({
      cardBg: isDark ? "#1e293b" : "#ffffff",
      cardSoft: isDark ? "#0f172a" : "#f8fafc",
      border: isDark ? "#334155" : "#e2e8f0",
      text: isDark ? "#f8fafc" : "#0f172a",
      subtext: isDark ? "#94a3b8" : "#64748b",
      accent: "#6d28d9",
      accentLight: isDark ? "#3b0764" : "#f3e8ff",
      accentText: isDark ? "#d8b4fe" : "#6d28d9",
      successBg: isDark ? "#064e3b" : "#dcfce7",
      successText: isDark ? "#6ee7b7" : "#15803d",
      warnBg: isDark ? "#78350f" : "#fef3c7",
      warnText: isDark ? "#fcd34d" : "#b45309",
      openBg: isDark ? "#1e3a8a" : "#dbeafe",
      openText: isDark ? "#93c5fd" : "#1d4ed8",
    }),
    [isDark],
  );

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await onLoadTickets();
      if (res.success) {
        setTickets(res.tickets);
      } else {
        setError("Unable to load support requests.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load support requests.");
    } finally {
      setLoading(false);
    }
  }, [onLoadTickets]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.ticketCode === selectedTicketCode) ?? null,
    [tickets, selectedTicketCode],
  );

  const counts = useMemo(() => {
    const open = tickets.filter((t) => t.status === "OPEN").length;
    const inProgress = tickets.filter((t) => t.status === "IN_PROGRESS").length;
    const resolved = tickets.filter((t) => t.status === "RESOLVED").length;
    return { all: tickets.length, open, inProgress, resolved };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    if (statusFilter === "ALL") return tickets;
    return tickets.filter((t) => t.status === statusFilter);
  }, [tickets, statusFilter]);

  const handleOpenDetails = (ticketCode: string) => {
    setSelectedTicketCode(ticketCode);
    setReplyText("");
    setSubScreen("details");
  };

  const handleCreateTicket = async () => {
    const trimmedSubject = subject.trim();
    const trimmedDesc = description.trim();
    if (trimmedSubject.length < 3) {
      Alert.alert("Subject Required", "Please enter a brief subject (at least 3 characters).");
      return;
    }
    if (trimmedDesc.length < 5) {
      Alert.alert("Description Required", "Please describe your issue in a few words.");
      return;
    }
    setSubmitting(true);
    try {
      const finalDescription = attachmentLabel
        ? `${trimmedDesc}\n\n[Attachment: ${attachmentLabel}]`
        : trimmedDesc;
      const res = await onCreateTicket({
        category,
        subject: trimmedSubject,
        description: finalDescription,
        priority,
      });
      if (res.success && res.ticket) {
        setTickets((prev) => [res.ticket, ...prev]);
        setSubject("");
        setDescription("");
        setAttachmentLabel(null);
        setSelectedTicketCode(res.ticket.ticketCode);
        setSubScreen("details");
        Alert.alert("Request Submitted", `Ticket ${res.ticket.ticketCode} has been created.`);
      }
    } catch (err) {
      Alert.alert(
        "Submission Failed",
        err instanceof Error ? err.message : "Could not submit your request.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async () => {
    if (!selectedTicket) return;
    const trimmed = replyText.trim();
    if (!trimmed) return;
    setSendingReply(true);
    try {
      const res = await onReplyTicket({
        ticketCode: selectedTicket.ticketCode,
        message: trimmed,
      });
      if (res.success && res.reply) {
        setTickets((prev) =>
          prev.map((t) =>
            t.ticketCode === selectedTicket.ticketCode
              ? { ...t, messages: [...t.messages, res.reply] }
              : t,
          ),
        );
        setReplyText("");
      }
    } catch (err) {
      Alert.alert(
        "Reply Failed",
        err instanceof Error ? err.message : "Could not send message.",
      );
    } finally {
      setSendingReply(false);
    }
  };

  const handleFeedbackSubmit = async () => {
    const trimmed = feedbackNotes.trim() || `Rated ${feedbackRating}/5 stars`;
    setShowFeedbackModal(false);
    try {
      const res = await onCreateTicket({
        category: "General",
        subject: `App Feedback (${feedbackRating}/5 ★)`,
        description: trimmed,
        priority: "LOW",
      });
      if (res.success && res.ticket) {
        setTickets((prev) => [res.ticket, ...prev]);
      }
      setFeedbackNotes("");
      Alert.alert("Thank You!", "Your feedback has been recorded for the school team.");
    } catch {
      Alert.alert("Thank You!", "Your feedback has been noted.");
    }
  };

  const renderStatusBadge = (status: SupportTicketStatus) => {
    const styleMap =
      status === "RESOLVED"
        ? { bg: palette.successBg, fg: palette.successText, label: "Resolved" }
        : status === "IN_PROGRESS"
          ? { bg: palette.warnBg, fg: palette.warnText, label: "In Progress" }
          : { bg: palette.openBg, fg: palette.openText, label: "Open" };

    return (
      <View style={[styles.badge, { backgroundColor: styleMap.bg }]}>
        <Text style={[styles.badgeText, { color: styleMap.fg }]}>{styleMap.label}</Text>
      </View>
    );
  };

  const phone = schoolInfo?.phone?.trim() || "+91 98765 43210";
  const email = schoolInfo?.email?.trim() || "support@scholonix.edu.in";
  const address =
    schoolInfo?.address?.trim() || "Green Park Campus, New Delhi – 110016";

  const renderSubHeader = (title: string, backTarget: HelpdeskSubScreen = "hub") => (
    <View style={styles.subHeaderRow}>
      <Pressable
        onPress={() => setSubScreen(backTarget)}
        style={[
          styles.backButton,
          { backgroundColor: palette.cardBg, borderColor: palette.border },
        ]}
      >
        <Text style={{ color: palette.text, fontSize: 16, fontWeight: "700" }}>‹ Back</Text>
      </Pressable>
      <Text style={[styles.subHeaderTitle, { color: palette.text }]}>{title}</Text>
      <View style={{ width: 64 }} />
    </View>
  );

  // 1. Helpdesk Hub (Stitch Gradient Design)
  if (subScreen === "hub") {
    const hubTiles: Array<{
      label: string;
      icon: keyof typeof MaterialIcons.glyphMap;
      color: string;
      onPress: () => void;
    }> = [
      { label: "Raise Request", icon: "add-box", color: STITCH_COLORS.gradientStart, onPress: () => setSubScreen("raise") },
      { label: "My Requests", icon: "list-alt", color: STITCH_COLORS.skyAccent, onPress: () => setSubScreen("requests") },
      { label: "FAQs", icon: "help", color: STITCH_COLORS.gradientStart, onPress: () => setSubScreen("contact") },
      { label: "Contact School", icon: "call", color: STITCH_COLORS.skyAccent, onPress: () => setSubScreen("contact") },
      { label: "Guidelines", icon: "menu-book", color: STITCH_COLORS.gradientStart, onPress: () => setShowGuidelinesModal(true) },
      { label: "Feedback", icon: "star", color: STITCH_COLORS.roseAccent, onPress: () => setShowFeedbackModal(true) },
    ];

    return (
      <View style={styles.container}>
        {/* Glowing Gradient Helpdesk Hero Banner */}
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
            <Text style={styles.heroTitle}>Helpdesk &amp; Support</Text>
            <Text style={styles.heroSubtitle}>
              Need help? Raise a request, get support and track updates.
            </Text>
          </View>
          <MaterialIcons name="support-agent" size={36} color={STITCH_COLORS.neonCyan} />
        </LinearGradient>

        {/* 3x2 Bento Helpdesk Modules */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {hubTiles.map((tile) => (
            <Pressable
              key={tile.label}
              onPress={tile.onPress}
              style={{ width: "31%", flexGrow: 1 }}
            >
              <LinearGradient
                colors={STITCH_GRADIENTS.pastelCard}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: "rgba(34, 211, 238, 0.4)",
                  paddingVertical: 12,
                  paddingHorizontal: 8,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <MaterialIcons name={tile.icon} size={26} color={tile.color} />
                <Text
                  style={{ fontSize: 11, fontWeight: "600", color: "#0F172A", textAlign: "center" }}
                  numberOfLines={1}
                >
                  {tile.label}
                </Text>
              </LinearGradient>
            </Pressable>
          ))}
        </View>

        {/* My Requests Preview */}
        <View style={{ gap: 8 }}>
          <View style={styles.sectionHeaderRow}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }}>My Requests</Text>
            <Pressable onPress={() => setSubScreen("requests")}>
              <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 12 }}>
                View All ({counts.all})
              </Text>
            </Pressable>
          </View>

          {loading ? (
            <MobileListSkeleton isDark={isDark} rows={3} />
          ) : error ? (
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                borderRadius: 16,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                padding: 16,
                gap: 8,
              }}
            >
              <Text style={{ color: STITCH_COLORS.roseAccent, fontWeight: "700", fontSize: 13 }}>
                {error}
              </Text>
              <Pressable onPress={loadTickets}>
                <Text style={{ color: STITCH_COLORS.gradientStart, fontWeight: "700", fontSize: 13 }}>
                  Retry
                </Text>
              </Pressable>
            </LinearGradient>
          ) : tickets.length === 0 ? (
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                borderRadius: 16,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                padding: 16,
                alignItems: "center",
                gap: 4,
              }}
            >
              <Text style={{ color: "#0F172A", fontWeight: "700", fontSize: 14 }}>
                No support requests yet
              </Text>
              <Text style={{ color: "#334155", fontSize: 12, textAlign: "center" }}>
                Tap &quot;Raise Request&quot; above if you need assistance with fees, transport, ID cards, or academics.
              </Text>
            </LinearGradient>
          ) : (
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
              {tickets.slice(0, 3).map((ticket, idx) => {
                const isResolved = ticket.status === "RESOLVED";
                const isProgress = ticket.status === "IN_PROGRESS";
                const iconBg = isResolved
                  ? STITCH_COLORS.emeraldContainer
                  : isProgress
                    ? STITCH_COLORS.amberContainer
                    : "#E9D5FF";
                const iconFg = isResolved
                  ? STITCH_COLORS.emeraldAccent
                  : isProgress
                    ? STITCH_COLORS.amberAccent
                    : "#3B0764";
                const iconName: keyof typeof MaterialIcons.glyphMap = isResolved
                  ? "check-circle"
                  : isProgress
                    ? "schedule"
                    : "chat-bubble";
                const statusLabel = isResolved
                  ? "Resolved"
                  : isProgress
                    ? "In Progress"
                    : ticket.messages.length > 1
                      ? "Replied"
                      : "Open";

                return (
                  <Pressable
                    key={ticket.ticketCode}
                    onPress={() => handleOpenDetails(ticket.ticketCode)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 12,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      borderTopWidth: idx > 0 ? 1 : 0,
                      borderTopColor: "rgba(148, 163, 184, 0.4)",
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
                      <View
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 18,
                          backgroundColor: iconBg,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <MaterialIcons name={iconName} size={20} color={iconFg} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                        <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                          {ticket.subject}
                        </Text>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: "600",
                              color: "#334155",
                              fontVariant: ["tabular-nums"],
                            }}
                          >
                            {ticket.ticketCode}
                          </Text>
                          <View
                            style={{
                              borderRadius: 999,
                              backgroundColor: iconBg,
                              paddingHorizontal: 8,
                              paddingVertical: 1,
                            }}
                          >
                            <Text style={{ fontSize: 10, fontWeight: "700", color: iconFg }}>
                              {statusLabel}
                            </Text>
                          </View>
                        </View>
                      </View>
                    </View>
                    <MaterialIcons name="chevron-right" size={22} color="#334155" />
                  </Pressable>
                );
              })}
            </LinearGradient>
          )}
        </View>

        {/* Guidelines Modal */}
        <Modal
          visible={showGuidelinesModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowGuidelinesModal(false)}
        >
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.modalCard,
                { backgroundColor: palette.cardBg, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                Support Guidelines
              </Text>
              {GUIDELINES_ITEMS.map((item, idx) => (
                <Text key={idx} style={[styles.guidelineItem, { color: palette.subtext }]}>
                  • {item}
                </Text>
              ))}
              <Pressable
                onPress={() => setShowGuidelinesModal(false)}
                style={[styles.primaryBtn, { backgroundColor: palette.accent, marginTop: 12 }]}
              >
                <Text style={styles.primaryBtnText}>Got It</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        {/* Feedback Modal */}
        <Modal
          visible={showFeedbackModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowFeedbackModal(false)}
        >
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.modalCard,
                { backgroundColor: palette.cardBg, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                Rate Campus App Experience
              </Text>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Pressable key={star} onPress={() => setFeedbackRating(star)}>
                    <Text style={{ fontSize: 28 }}>
                      {star <= feedbackRating ? "⭐" : "☆"}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <TextInput
                value={feedbackNotes}
                onChangeText={setFeedbackNotes}
                placeholder="Share suggestions or feedback for your school..."
                placeholderTextColor={palette.subtext}
                multiline
                style={[
                  styles.textArea,
                  {
                    backgroundColor: palette.cardSoft,
                    borderColor: palette.border,
                    color: palette.text,
                    minHeight: 80,
                  },
                ]}
              />
              <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
                <Pressable
                  onPress={() => setShowFeedbackModal(false)}
                  style={[
                    styles.secondaryBtn,
                    { flex: 1, borderColor: palette.border },
                  ]}
                >
                  <Text style={{ color: palette.text, fontWeight: "700" }}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={handleFeedbackSubmit}
                  style={[styles.primaryBtn, { flex: 1, backgroundColor: palette.accent }]}
                >
                  <Text style={styles.primaryBtnText}>Submit</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  // 2. Raise Request (Stitch Gradient Design)
  if (subScreen === "raise") {
    return (
      <View style={styles.container}>
        {/* Contextual Header */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable
            onPress={() => setSubScreen("hub")}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityLabel="Go back"
          >
            <MaterialIcons name="chevron-left" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>Raise Request</Text>
          <View style={{ width: 38 }} />
        </View>

        {/* Create Request Hero Banner */}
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
            <MaterialIcons name="note-add" size={26} color={STITCH_COLORS.neonCyan} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.heroTitle}>Create a Support Request</Text>
            <Text style={styles.heroSubtitle}>
              Tell us your issue and our team will get back to you soon.
            </Text>
          </View>
        </LinearGradient>

        {/* Support Request Form Card */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 20,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            padding: 16,
            gap: 12,
          }}
        >
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A" }}>
              Request Category *
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {CATEGORIES.map((cat) => {
                  const active = category === cat.id;
                  return (
                    <Pressable
                      key={cat.id}
                      onPress={() => setCategory(cat.id)}
                      style={{
                        borderRadius: 999,
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderWidth: 1,
                        borderColor: active ? STITCH_COLORS.gradientStart : "rgba(148, 163, 184, 0.5)",
                        backgroundColor: active ? STITCH_COLORS.gradientStart : "#FFFFFF",
                      }}
                    >
                      <Text
                        style={{
                          color: active ? "#FFFFFF" : "#0F172A",
                          fontSize: 12,
                          fontWeight: "700",
                        }}
                      >
                        {cat.id}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          </View>

          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A" }}>Subject *</Text>
            <TextInput
              value={subject}
              onChangeText={setSubject}
              placeholder="e.g., Fee receipt not received"
              placeholderTextColor="#64748B"
              style={{
                borderRadius: 12,
                backgroundColor: "#FFFFFF",
                borderWidth: 1,
                borderColor: "rgba(148, 163, 184, 0.6)",
                paddingHorizontal: 12,
                paddingVertical: 10,
                fontSize: 14,
                color: "#0F172A",
              }}
            />
          </View>

          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A" }}>Description *</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Describe your issue clearly with dates or reference numbers..."
              placeholderTextColor="#64748B"
              multiline
              textAlignVertical="top"
              style={{
                borderRadius: 12,
                backgroundColor: "#FFFFFF",
                borderWidth: 1,
                borderColor: "rgba(148, 163, 184, 0.6)",
                paddingHorizontal: 12,
                paddingVertical: 10,
                fontSize: 14,
                color: "#0F172A",
                minHeight: 96,
              }}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A" }}>Priority</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {(["LOW", "MEDIUM", "HIGH"] as const).map((p) => {
                const active = priority === p;
                return (
                  <Pressable
                    key={p}
                    onPress={() => setPriority(p)}
                    style={{
                      flex: 1,
                      alignItems: "center",
                      borderRadius: 999,
                      paddingVertical: 7,
                      borderWidth: 1,
                      borderColor: active ? STITCH_COLORS.gradientStart : "rgba(148, 163, 184, 0.5)",
                      backgroundColor: active ? "#FFFFFF" : "rgba(255, 255, 255, 0.55)",
                    }}
                  >
                    <Text
                      style={{
                        color: active ? STITCH_COLORS.gradientStart : "#334155",
                        fontWeight: "700",
                        fontSize: 12,
                      }}
                    >
                      {p}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <MaterialIcons name="attach-file" size={18} color={STITCH_COLORS.gradientStart} />
              <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A" }}>
                Add Attachment (Optional)
              </Text>
            </View>
            {attachmentLabel ? (
              <View
                style={{
                  borderRadius: 12,
                  backgroundColor: "#FFFFFF",
                  borderWidth: 1,
                  borderColor: "rgba(148, 163, 184, 0.5)",
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
                  <MaterialIcons name="description" size={20} color={STITCH_COLORS.gradientStart} />
                  <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                    {attachmentLabel}
                  </Text>
                </View>
                <Pressable onPress={() => setAttachmentLabel(null)} hitSlop={8}>
                  <MaterialIcons name="close" size={18} color="#334155" />
                </Pressable>
              </View>
            ) : (
              <Pressable
                onPress={() => setAttachmentLabel("Receipt.pdf")}
                style={{
                  borderRadius: 12,
                  backgroundColor: "#FFFFFF",
                  borderWidth: 1,
                  borderColor: "rgba(148, 163, 184, 0.5)",
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <MaterialIcons name="note-add" size={18} color={STITCH_COLORS.gradientStart} />
                <Text style={{ color: STITCH_COLORS.gradientStart, fontSize: 13, fontWeight: "600" }}>
                  Attach reference file note (e.g. Receipt.pdf)
                </Text>
              </Pressable>
            )}
          </View>
        </LinearGradient>

        {/* Submit CTA */}
        <Pressable disabled={submitting} onPress={handleCreateTicket} style={{ opacity: submitting ? 0.6 : 1 }}>
          <LinearGradient
            colors={STITCH_GRADIENTS.cta}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{
              borderRadius: 999,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.5)",
              paddingVertical: 14,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
            }}
          >
            <MaterialIcons name="send" size={20} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>
              {submitting ? "Submitting..." : "Submit Request"}
            </Text>
          </LinearGradient>
        </Pressable>
      </View>
    );
  }

  // 3. Request Details (Stitch Gradient Design)
  if (subScreen === "details" && selectedTicket) {
    const isResolved = selectedTicket.status === "RESOLVED";
    const isProgress = selectedTicket.status === "IN_PROGRESS";
    const badgeBg = isResolved
      ? STITCH_COLORS.emeraldContainer
      : isProgress
        ? STITCH_COLORS.amberContainer
        : STITCH_COLORS.skyContainer;
    const badgeFg = isResolved
      ? STITCH_COLORS.emeraldAccent
      : isProgress
        ? STITCH_COLORS.amberAccent
        : STITCH_COLORS.skyAccent;
    const badgeLabel = isResolved
      ? "Resolved"
      : isProgress
        ? "In Progress"
        : "Open";

    return (
      <View style={styles.container}>
        {/* Contextual Header */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable
            onPress={() => setSubScreen("requests")}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityLabel="Go back"
          >
            <MaterialIcons name="chevron-left" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>Request Details</Text>
          <View style={{ width: 38 }} />
        </View>

        {/* Ticket Summary Card */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 16,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            padding: 16,
            gap: 12,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={{ fontSize: 16, fontWeight: "700", color: "#0F172A" }}>
                {selectedTicket.subject}
              </Text>
              <Text style={{ fontSize: 12, fontWeight: "600", color: "#334155", fontVariant: ["tabular-nums"] }}>
                {selectedTicket.ticketCode}
              </Text>
            </View>
            <View style={{ borderRadius: 999, backgroundColor: badgeBg, paddingHorizontal: 10, paddingVertical: 3 }}>
              <Text style={{ fontSize: 11, fontWeight: "700", color: badgeFg }}>{badgeLabel}</Text>
            </View>
          </View>

          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: "rgba(148, 163, 184, 0.4)",
              paddingTop: 10,
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <View style={{ width: "46%", flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
              <MaterialIcons name="calendar-today" size={18} color={STITCH_COLORS.gradientStart} />
              <View>
                <Text style={{ fontSize: 11, color: "#334155" }}>Raised On</Text>
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                  {formatDate(selectedTicket.createdAt)}
                </Text>
              </View>
            </View>

            <View style={{ width: "46%", flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
              <MaterialIcons name="groups" size={18} color={STITCH_COLORS.gradientStart} />
              <View>
                <Text style={{ fontSize: 11, color: "#334155" }}>Department</Text>
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A" }}>
                  {departmentForCategory(selectedTicket.category)}
                </Text>
              </View>
            </View>

            <View style={{ width: "46%", flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
              <MaterialIcons name="flag" size={18} color={STITCH_COLORS.roseAccent} />
              <View>
                <Text style={{ fontSize: 11, color: "#334155" }}>Priority</Text>
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A" }}>
                  {selectedTicket.priority}
                </Text>
              </View>
            </View>
          </View>

          {selectedTicket.description ? (
            <Text style={{ fontSize: 13, lineHeight: 19, color: "#334155" }}>
              {selectedTicket.description}
            </Text>
          ) : null}
        </LinearGradient>

        {/* Conversation Thread */}
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF", paddingHorizontal: 4 }}>
            Conversation
          </Text>

          <View style={{ gap: 8 }}>
            {selectedTicket.messages.map((msg) => {
              const isSchoolTeam =
                msg.senderName.toLowerCase().includes("team") ||
                msg.senderName.toLowerCase().includes("admin") ||
                msg.senderName.toLowerCase().includes("support");

              if (isSchoolTeam) {
                return (
                  <View
                    key={msg.id}
                    style={{
                      borderRadius: 16,
                      backgroundColor: "#FFFFFF",
                      borderWidth: 1,
                      borderColor: "rgba(34, 211, 238, 0.4)",
                      padding: 12,
                      flexDirection: "row",
                      alignItems: "flex-start",
                      gap: 10,
                    }}
                  >
                    <View
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 16,
                        backgroundColor: "#E9D5FF",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <MaterialIcons name="support-agent" size={18} color={STITCH_COLORS.gradientStart} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                        <Text style={{ fontSize: 12, fontWeight: "700", color: STITCH_COLORS.gradientStart }}>
                          {msg.senderName}
                        </Text>
                        <Text style={{ fontSize: 11, color: "#334155", fontVariant: ["tabular-nums"] }}>
                          {formatDate(msg.createdAt)}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 13, lineHeight: 18, color: "#0F172A" }}>{msg.body}</Text>
                    </View>
                  </View>
                );
              }

              return (
                <LinearGradient
                  key={msg.id}
                  colors={STITCH_GRADIENTS.pastelCard}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: "rgba(34, 211, 238, 0.4)",
                    padding: 12,
                    flexDirection: "row",
                    alignItems: "flex-start",
                    gap: 10,
                  }}
                >
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      backgroundColor: "#FFFFFF",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <MaterialIcons name="person" size={18} color={STITCH_COLORS.gradientStart} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                      <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A" }}>
                        {msg.senderName}
                      </Text>
                      <Text style={{ fontSize: 11, color: "#334155", fontVariant: ["tabular-nums"] }}>
                        {formatDate(msg.createdAt)}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 13, lineHeight: 18, color: "#334155" }}>{msg.body}</Text>
                  </View>
                </LinearGradient>
              );
            })}
          </View>
        </View>

        {isResolved ? (
          <View
            style={{
              borderRadius: 999,
              backgroundColor: STITCH_COLORS.emeraldContainer,
              paddingHorizontal: 16,
              paddingVertical: 11,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
            }}
          >
            <MaterialIcons name="check-circle" size={20} color={STITCH_COLORS.emeraldAccent} />
            <Text style={{ color: STITCH_COLORS.emeraldAccent, fontWeight: "700", fontSize: 13 }}>
              This request has been resolved.
            </Text>
          </View>
        ) : (
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              padding: 14,
              gap: 10,
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A" }}>Add Reply</Text>
            <TextInput
              value={replyText}
              onChangeText={setReplyText}
              placeholder="Write a follow-up message..."
              placeholderTextColor="#64748B"
              style={{
                borderRadius: 12,
                backgroundColor: "#FFFFFF",
                borderWidth: 1,
                borderColor: "rgba(148, 163, 184, 0.6)",
                paddingHorizontal: 12,
                paddingVertical: 10,
                fontSize: 14,
                color: "#0F172A",
              }}
            />
            <Pressable
              disabled={sendingReply || !replyText.trim()}
              onPress={handleSendReply}
              style={{ opacity: sendingReply || !replyText.trim() ? 0.6 : 1 }}
            >
              <LinearGradient
                colors={STITCH_GRADIENTS.cta}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={{
                  borderRadius: 999,
                  paddingVertical: 12,
                  alignItems: "center",
                }}
              >
                <Text style={styles.primaryBtnText}>
                  {sendingReply ? "Sending..." : "Send Reply"}
                </Text>
              </LinearGradient>
            </Pressable>
          </LinearGradient>
        )}
      </View>
    );
  }

  // 4. My Requests (Stitch Gradient Design)
  if (subScreen === "requests") {
    const tabs: Array<{ key: "ALL" | SupportTicketStatus; label: string }> = [
      { key: "ALL", label: `All (${counts.all})` },
      { key: "OPEN", label: `Open (${counts.open})` },
      { key: "IN_PROGRESS", label: `In Progress (${counts.inProgress})` },
      { key: "RESOLVED", label: `Resolved (${counts.resolved})` },
    ];

    return (
      <View style={styles.container}>
        {/* Contextual Header */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable
            onPress={() => setSubScreen("hub")}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityLabel="Go back"
          >
            <MaterialIcons name="chevron-left" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>My Requests</Text>
          <View style={{ width: 38 }} />
        </View>

        {/* 4-Tab Filter Row */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ flexDirection: "row", borderRadius: 9999, padding: 4, gap: 4 }}
        >
          {tabs.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setStatusFilter(tab.key)}
                style={{
                  flex: tab.key === "IN_PROGRESS" ? 1.35 : 1,
                  borderRadius: 9999,
                  paddingVertical: 7,
                  paddingHorizontal: 6,
                  alignItems: "center",
                  backgroundColor: active ? "#FFFFFF" : "transparent",
                }}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color: active ? STITCH_COLORS.gradientStart : "#334155",
                    fontVariant: ["tabular-nums"],
                  }}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </LinearGradient>

        {/* Requests List Card */}
        {filteredTickets.length === 0 ? (
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              padding: 16,
              alignItems: "center",
              gap: 12,
            }}
          >
            <Text style={{ color: "#0F172A", fontWeight: "700", fontSize: 14 }}>
              No matching requests
            </Text>
            <Pressable onPress={() => setSubScreen("raise")}>
              <LinearGradient
                colors={STITCH_GRADIENTS.cta}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={{ borderRadius: 999, paddingHorizontal: 18, paddingVertical: 10 }}
              >
                <Text style={styles.primaryBtnText}>+ Raise New Request</Text>
              </LinearGradient>
            </Pressable>
          </LinearGradient>
        ) : (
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
            {filteredTickets.map((ticket, idx) => {
              const isResolved = ticket.status === "RESOLVED";
              const isProgress = ticket.status === "IN_PROGRESS";
              const iconBg = isResolved
                ? STITCH_COLORS.emeraldContainer
                : isProgress
                  ? STITCH_COLORS.amberContainer
                  : "#E9D5FF";
              const iconFg = isResolved
                ? STITCH_COLORS.emeraldAccent
                : isProgress
                  ? STITCH_COLORS.amberAccent
                  : "#3B0764";
              const iconName: keyof typeof MaterialIcons.glyphMap = isResolved
                ? "check-circle"
                : isProgress
                  ? "schedule"
                  : "reply";
              const statusLabel = isResolved
                ? "Resolved"
                : isProgress
                  ? "In Progress"
                  : ticket.messages.length > 1
                    ? "Replied"
                    : "Open";

              return (
                <Pressable
                  key={ticket.ticketCode}
                  onPress={() => handleOpenDetails(ticket.ticketCode)}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 14,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    borderTopWidth: idx > 0 ? 1 : 0,
                    borderTopColor: "rgba(148, 163, 184, 0.4)",
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
                    <View
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 18,
                        backgroundColor: iconBg,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <MaterialIcons name={iconName} size={20} color={iconFg} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                        {ticket.subject}
                      </Text>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "600",
                          color: "#334155",
                          fontVariant: ["tabular-nums"],
                        }}
                      >
                        {ticket.ticketCode}
                      </Text>
                      <Text
                        style={{
                          fontSize: 11,
                          color: "#334155",
                          fontVariant: ["tabular-nums"],
                        }}
                      >
                        {formatDate(ticket.createdAt)}
                      </Text>
                    </View>
                  </View>

                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View
                      style={{
                        borderRadius: 999,
                        backgroundColor: iconBg,
                        paddingHorizontal: 10,
                        paddingVertical: 3,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: "700", color: iconFg }}>
                        {statusLabel}
                      </Text>
                    </View>
                    <MaterialIcons name="chevron-right" size={20} color="#334155" />
                  </View>
                </Pressable>
              );
            })}
          </LinearGradient>
        )}
      </View>
    );
  }

  // 5. Contact & Support + FAQs (Stitch Gradient Design)
  return (
    <View style={styles.container}>
      {/* Contextual Header */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Pressable
          onPress={() => setSubScreen("hub")}
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            borderWidth: 1,
            borderColor: "rgba(157, 77, 255, 0.45)",
            alignItems: "center",
            justifyContent: "center",
          }}
          accessibilityLabel="Go back"
        >
          <MaterialIcons name="chevron-left" size={24} color="#FFFFFF" />
        </Pressable>
        <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>Contact &amp; Support</Text>
        <View style={{ width: 38 }} />
      </View>

      {/* Need More Help Hero Banner */}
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
          gap: 16,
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
          <MaterialIcons name="support-agent" size={30} color={STITCH_COLORS.neonCyan} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.heroTitle}>Need More Help?</Text>
          <Text style={styles.heroSubtitle}>
            Get in touch with the right department at your school.
          </Text>
        </View>
      </LinearGradient>

      {/* Contact School */}
      <View style={{ gap: 8 }}>
        <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF", paddingHorizontal: 4 }}>
          Contact School
        </Text>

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
          {/* Call School */}
          <Pressable
            onPress={() => void Linking.openURL(`tel:${phone.replace(/\s+/g, "")}`).catch(() => {})}
            style={{
              padding: 12,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: STITCH_COLORS.emeraldContainer,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <MaterialIcons name="call" size={20} color={STITCH_COLORS.emeraldAccent} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>Call School</Text>
                <Text style={{ fontSize: 12, color: "#334155", fontVariant: ["tabular-nums"] }}>
                  {phone}
                </Text>
              </View>
            </View>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: "#FFFFFF",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MaterialIcons name="call" size={18} color={STITCH_COLORS.gradientStart} />
            </View>
          </Pressable>

          {/* Email Us */}
          <Pressable
            onPress={() => void Linking.openURL(`mailto:${email}`).catch(() => {})}
            style={{
              padding: 12,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              borderTopWidth: 1,
              borderTopColor: "rgba(148, 163, 184, 0.4)",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: STITCH_COLORS.skyContainer,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <MaterialIcons name="mail" size={20} color={STITCH_COLORS.skyAccent} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>Email Us</Text>
                <Text style={{ fontSize: 12, color: "#334155" }} numberOfLines={1}>
                  {email}
                </Text>
              </View>
            </View>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: "#FFFFFF",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MaterialIcons name="mail" size={18} color={STITCH_COLORS.gradientStart} />
            </View>
          </Pressable>

          {/* School Address */}
          <Pressable
            onPress={() =>
              void Linking.openURL(
                `https://maps.google.com/?q=${encodeURIComponent(address)}`,
              ).catch(() => {})
            }
            style={{
              padding: 12,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              borderTopWidth: 1,
              borderTopColor: "rgba(148, 163, 184, 0.4)",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: "#E9D5FF",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <MaterialIcons name="location-on" size={20} color={STITCH_COLORS.gradientStart} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>
                  School Address
                </Text>
                <Text style={{ fontSize: 12, color: "#334155" }}>{address}</Text>
              </View>
            </View>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: "#FFFFFF",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MaterialIcons name="near-me" size={18} color={STITCH_COLORS.gradientStart} />
            </View>
          </Pressable>
        </LinearGradient>
      </View>

      {/* Frequently Asked Questions */}
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 }}>
          <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }}>
            Frequently Asked Questions
          </Text>
          <Pressable onPress={() => setOpenFaqIndex(openFaqIndex === null ? 0 : null)}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>
              {openFaqIndex === null ? "Expand" : "Collapse"}
            </Text>
          </Pressable>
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
          {FAQ_ITEMS.map((faq, idx) => {
            const expanded = openFaqIndex === idx;
            return (
              <Pressable
                key={faq.q}
                onPress={() => setOpenFaqIndex(expanded ? null : idx)}
                style={{
                  padding: 14,
                  borderTopWidth: idx > 0 ? 1 : 0,
                  borderTopColor: "rgba(148, 163, 184, 0.4)",
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                  <Text style={{ color: "#0F172A", fontWeight: "700", fontSize: 14, flex: 1 }}>
                    {faq.q}
                  </Text>
                  <MaterialIcons
                    name={expanded ? "expand-more" : "chevron-right"}
                    size={22}
                    color="#334155"
                  />
                </View>
                {expanded && (
                  <Text style={{ color: "#334155", fontSize: 12, marginTop: 8, lineHeight: 18 }}>
                    {faq.a}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </LinearGradient>
      </View>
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
  heroTitle: { color: "#ffffff", fontSize: 17, fontWeight: "800" },
  heroSubtitle: { color: "rgba(255,255,255,0.9)", fontSize: 12, marginTop: 2 },
  gridWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    justifyContent: "space-between",
  },
  hubTile: {
    width: "31%",
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: "center",
    gap: 8,
  },
  hubIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  hubLabel: { fontSize: 12, fontWeight: "700", textAlign: "center" },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 4,
  },
  sectionTitle: { fontSize: 15, fontWeight: "800" },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  ticketRowCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  ticketTitle: { fontSize: 14, fontWeight: "700", flex: 1 },
  ticketMetaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: "700" },
  subHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backButton: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  subHeaderTitle: { fontSize: 16, fontWeight: "800" },
  fieldLabel: { fontSize: 13, fontWeight: "700", marginBottom: 6 },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 14,
  },
  textArea: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    minHeight: 110,
    marginBottom: 14,
  },
  attachmentBox: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 12,
    padding: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  primaryBtn: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { color: "#ffffff", fontWeight: "800", fontSize: 14 },
  secondaryBtn: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  metaGrid: {
    flexDirection: "row",
    gap: 8,
    paddingVertical: 10,
    marginTop: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  messageCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  resolvedBanner: {
    borderRadius: 12,
    padding: 12,
    alignItems: "center",
  },
  contactRow: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  faqCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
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
  modalTitle: { fontSize: 17, fontWeight: "800", marginBottom: 10 },
  guidelineItem: { fontSize: 13, lineHeight: 20, marginBottom: 6 },
  starsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
    marginBottom: 12,
  },
});
