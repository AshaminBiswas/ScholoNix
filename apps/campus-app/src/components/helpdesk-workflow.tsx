import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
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

  // 1. Helpdesk Hub
  if (subScreen === "hub") {
    const hubTiles = [
      {
        label: "Raise Request",
        icon: "➕",
        tint: "#ede9fe",
        onPress: () => setSubScreen("raise"),
      },
      {
        label: "My Requests",
        icon: "📋",
        tint: "#dbeafe",
        onPress: () => setSubScreen("requests"),
      },
      {
        label: "FAQs",
        icon: "❓",
        tint: "#fce7f3",
        onPress: () => setSubScreen("contact"),
      },
      {
        label: "Contact School",
        icon: "📞",
        tint: "#dcfce7",
        onPress: () => setSubScreen("contact"),
      },
      {
        label: "Guidelines",
        icon: "📖",
        tint: "#fef3c7",
        onPress: () => setShowGuidelinesModal(true),
      },
      {
        label: "Feedback",
        icon: "⭐",
        tint: "#ffedd5",
        onPress: () => setShowFeedbackModal(true),
      },
    ];

    return (
      <View style={styles.container}>
        {/* Hero Banner */}
        <View style={[styles.heroCard, { backgroundColor: palette.accent }]}>
          <View style={styles.heroIconWrap}>
            <Text style={{ fontSize: 26 }}>🎧</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Helpdesk & Support</Text>
            <Text style={styles.heroSubtitle}>
              Need help? Raise a request, get support and track updates.
            </Text>
          </View>
        </View>

        {/* 2x3 Grid */}
        <View style={styles.gridWrap}>
          {hubTiles.map((tile) => (
            <Pressable
              key={tile.label}
              onPress={tile.onPress}
              style={[
                styles.hubTile,
                { backgroundColor: palette.cardBg, borderColor: palette.border },
              ]}
            >
              <View style={[styles.hubIconCircle, { backgroundColor: tile.tint }]}>
                <Text style={{ fontSize: 18 }}>{tile.icon}</Text>
              </View>
              <Text style={[styles.hubLabel, { color: palette.text }]} numberOfLines={1}>
                {tile.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* My Requests Preview */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>My Requests</Text>
          <Pressable onPress={() => setSubScreen("requests")}>
            <Text style={{ color: palette.accentText, fontWeight: "700", fontSize: 13 }}>
              View All ({counts.all})
            </Text>
          </Pressable>
        </View>

        {loading ? (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.cardBg, borderColor: palette.border, alignItems: "center" },
            ]}
          >
            <ActivityIndicator color={palette.accent} />
            <Text style={{ color: palette.subtext, marginTop: 8, fontSize: 12 }}>
              Loading your requests...
            </Text>
          </View>
        ) : error ? (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.cardBg, borderColor: palette.border },
            ]}
          >
            <Text style={{ color: "#ef4444", fontWeight: "600" }}>{error}</Text>
            <Pressable onPress={loadTickets} style={{ marginTop: 8 }}>
              <Text style={{ color: palette.accentText, fontWeight: "700" }}>Retry</Text>
            </Pressable>
          </View>
        ) : tickets.length === 0 ? (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.cardBg, borderColor: palette.border, alignItems: "center" },
            ]}
          >
            <Text style={{ color: palette.text, fontWeight: "700", fontSize: 14 }}>
              No support requests yet
            </Text>
            <Text style={{ color: palette.subtext, fontSize: 12, marginTop: 4, textAlign: "center" }}>
              Tap "Raise Request" above if you need assistance with fees, transport, ID cards, or academics.
            </Text>
          </View>
        ) : (
          tickets.slice(0, 3).map((ticket) => (
            <Pressable
              key={ticket.ticketCode}
              onPress={() => handleOpenDetails(ticket.ticketCode)}
              style={[
                styles.ticketRowCard,
                { backgroundColor: palette.cardBg, borderColor: palette.border },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.ticketTitle, { color: palette.text }]} numberOfLines={1}>
                  {ticket.subject}
                </Text>
                <View style={styles.ticketMetaRow}>
                  <Text style={{ color: palette.subtext, fontSize: 12 }}>
                    {ticket.ticketCode}
                  </Text>
                  <Text style={{ color: palette.subtext, fontSize: 12 }}>•</Text>
                  {renderStatusBadge(ticket.status)}
                </View>
              </View>
              <Text style={{ color: palette.subtext, fontSize: 18 }}>›</Text>
            </Pressable>
          ))
        )}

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

  // 2. Raise Request
  if (subScreen === "raise") {
    return (
      <View style={styles.container}>
        {renderSubHeader("Raise Request")}
        <View style={[styles.heroCard, { backgroundColor: palette.accent }]}>
          <View style={styles.heroIconWrap}>
            <Text style={{ fontSize: 22 }}>📝</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Create a Support Request</Text>
            <Text style={styles.heroSubtitle}>
              Tell us your issue and our team will get back to you soon.
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: palette.cardBg, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.fieldLabel, { color: palette.text }]}>Request Category *</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {CATEGORIES.map((cat) => {
                const active = category === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setCategory(cat.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? palette.accent : palette.cardSoft,
                        borderColor: active ? palette.accent : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? "#ffffff" : palette.text,
                        fontSize: 12,
                        fontWeight: "600",
                      }}
                    >
                      {cat.icon} {cat.id}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <Text style={[styles.fieldLabel, { color: palette.text }]}>Subject *</Text>
          <TextInput
            value={subject}
            onChangeText={setSubject}
            placeholder="e.g., Fee receipt not received"
            placeholderTextColor={palette.subtext}
            style={[
              styles.input,
              {
                backgroundColor: palette.cardSoft,
                borderColor: palette.border,
                color: palette.text,
              },
            ]}
          />

          <Text style={[styles.fieldLabel, { color: palette.text }]}>Description *</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Describe your issue clearly with dates or reference numbers..."
            placeholderTextColor={palette.subtext}
            multiline
            textAlignVertical="top"
            style={[
              styles.textArea,
              {
                backgroundColor: palette.cardSoft,
                borderColor: palette.border,
                color: palette.text,
              },
            ]}
          />

          <Text style={[styles.fieldLabel, { color: palette.text }]}>Priority</Text>
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 14 }}>
            {(["LOW", "MEDIUM", "HIGH"] as const).map((p) => {
              const active = priority === p;
              return (
                <Pressable
                  key={p}
                  onPress={() => setPriority(p)}
                  style={[
                    styles.chip,
                    {
                      flex: 1,
                      alignItems: "center",
                      backgroundColor: active ? palette.accentLight : palette.cardSoft,
                      borderColor: active ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? palette.accentText : palette.text,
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

          <Text style={[styles.fieldLabel, { color: palette.text }]}>
            Add Attachment (Optional)
          </Text>
          {attachmentLabel ? (
            <View
              style={[
                styles.attachmentBox,
                { backgroundColor: palette.cardSoft, borderColor: palette.border },
              ]}
            >
              <Text style={{ color: palette.text, fontSize: 13, fontWeight: "600" }}>
                📎 {attachmentLabel}
              </Text>
              <Pressable onPress={() => setAttachmentLabel(null)}>
                <Text style={{ color: "#ef4444", fontWeight: "700", fontSize: 13 }}>✕</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={() => setAttachmentLabel("Supporting_Document.pdf")}
              style={[
                styles.attachmentBox,
                { backgroundColor: palette.cardSoft, borderColor: palette.border },
              ]}
            >
              <Text style={{ color: palette.accentText, fontSize: 13, fontWeight: "600" }}>
                📎 Attach reference file note (e.g. Receipt.pdf)
              </Text>
            </Pressable>
          )}

          <Pressable
            disabled={submitting}
            onPress={handleCreateTicket}
            style={[
              styles.primaryBtn,
              {
                backgroundColor: palette.accent,
                marginTop: 16,
                opacity: submitting ? 0.6 : 1,
              },
            ]}
          >
            <Text style={styles.primaryBtnText}>
              {submitting ? "Submitting..." : "➤ Submit Request"}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // 3. Request Details
  if (subScreen === "details" && selectedTicket) {
    return (
      <View style={styles.container}>
        {renderSubHeader("Request Details", "requests")}

        <View
          style={[
            styles.card,
            { backgroundColor: palette.cardBg, borderColor: palette.border },
          ]}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.text, fontSize: 16, fontWeight: "800" }}>
                {selectedTicket.subject}
              </Text>
              <Text style={{ color: palette.subtext, fontSize: 12, marginTop: 2 }}>
                {selectedTicket.ticketCode}
              </Text>
            </View>
            {renderStatusBadge(selectedTicket.status)}
          </View>

          <View
            style={[
              styles.metaGrid,
              { borderTopColor: palette.border, borderBottomColor: palette.border },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.subtext, fontSize: 11 }}>Raised On</Text>
              <Text style={{ color: palette.text, fontSize: 12, fontWeight: "700" }}>
                {formatDate(selectedTicket.createdAt)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.subtext, fontSize: 11 }}>Department</Text>
              <Text style={{ color: palette.text, fontSize: 12, fontWeight: "700" }}>
                {departmentForCategory(selectedTicket.category)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.subtext, fontSize: 11 }}>Priority</Text>
              <Text style={{ color: palette.text, fontSize: 12, fontWeight: "700" }}>
                {selectedTicket.priority}
              </Text>
            </View>
          </View>

          <Text style={{ color: palette.subtext, fontSize: 12, marginTop: 8 }}>
            {selectedTicket.description}
          </Text>
        </View>

        <Text style={[styles.sectionTitle, { color: palette.text, marginTop: 6 }]}>
          Conversation
        </Text>

        {selectedTicket.messages.map((msg) => {
          const isSchoolTeam = msg.senderName.toLowerCase().includes("team") ||
            msg.senderName.toLowerCase().includes("admin") ||
            msg.senderName.toLowerCase().includes("support");
          return (
            <View
              key={msg.id}
              style={[
                styles.messageCard,
                {
                  backgroundColor: isSchoolTeam ? palette.accentLight : palette.cardBg,
                  borderColor: palette.border,
                },
              ]}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
                <Text
                  style={{
                    color: isSchoolTeam ? palette.accentText : palette.text,
                    fontWeight: "700",
                    fontSize: 13,
                  }}
                >
                  {msg.senderName}
                </Text>
                <Text style={{ color: palette.subtext, fontSize: 11 }}>
                  {formatDate(msg.createdAt)}
                </Text>
              </View>
              <Text style={{ color: palette.text, fontSize: 13, lineHeight: 18 }}>
                {msg.body}
              </Text>
            </View>
          );
        })}

        {selectedTicket.status === "RESOLVED" ? (
          <View style={[styles.resolvedBanner, { backgroundColor: palette.successBg }]}>
            <Text style={{ color: palette.successText, fontWeight: "700", fontSize: 13 }}>
              ✓ This request has been resolved.
            </Text>
          </View>
        ) : (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.cardBg, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.fieldLabel, { color: palette.text }]}>Add Reply</Text>
            <TextInput
              value={replyText}
              onChangeText={setReplyText}
              placeholder="Write a follow-up message..."
              placeholderTextColor={palette.subtext}
              style={[
                styles.input,
                {
                  backgroundColor: palette.cardSoft,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
            />
            <Pressable
              disabled={sendingReply || !replyText.trim()}
              onPress={handleSendReply}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: palette.accent,
                  opacity: sendingReply || !replyText.trim() ? 0.6 : 1,
                },
              ]}
            >
              <Text style={styles.primaryBtnText}>
                {sendingReply ? "Sending..." : "Send Reply"}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  }

  // 4. My Requests
  if (subScreen === "requests") {
    const tabs: Array<{ key: "ALL" | SupportTicketStatus; label: string }> = [
      { key: "ALL", label: `All (${counts.all})` },
      { key: "OPEN", label: `Open (${counts.open})` },
      { key: "IN_PROGRESS", label: `In Progress (${counts.inProgress})` },
      { key: "RESOLVED", label: `Resolved (${counts.resolved})` },
    ];

    return (
      <View style={styles.container}>
        {renderSubHeader("My Requests")}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {tabs.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setStatusFilter(tab.key)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? palette.accent : palette.cardBg,
                      borderColor: active ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? "#ffffff" : palette.text,
                      fontSize: 12,
                      fontWeight: "700",
                    }}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        {filteredTickets.length === 0 ? (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.cardBg, borderColor: palette.border, alignItems: "center" },
            ]}
          >
            <Text style={{ color: palette.text, fontWeight: "700" }}>No matching requests</Text>
            <Pressable
              onPress={() => setSubScreen("raise")}
              style={[styles.primaryBtn, { backgroundColor: palette.accent, marginTop: 12, paddingHorizontal: 18 }]}
            >
              <Text style={styles.primaryBtnText}>+ Raise New Request</Text>
            </Pressable>
          </View>
        ) : (
          filteredTickets.map((ticket) => (
            <Pressable
              key={ticket.ticketCode}
              onPress={() => handleOpenDetails(ticket.ticketCode)}
              style={[
                styles.ticketRowCard,
                { backgroundColor: palette.cardBg, borderColor: palette.border },
              ]}
            >
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={[styles.ticketTitle, { color: palette.text }]} numberOfLines={1}>
                    {ticket.subject}
                  </Text>
                  {renderStatusBadge(ticket.status)}
                </View>
                <Text style={{ color: palette.subtext, fontSize: 12, marginTop: 4 }}>
                  {ticket.ticketCode} • {ticket.category} • {formatDate(ticket.createdAt)}
                </Text>
              </View>
            </Pressable>
          ))
        )}
      </View>
    );
  }

  // 5. Contact & Support + FAQs
  return (
    <View style={styles.container}>
      {renderSubHeader("Contact & Support")}

      <View style={[styles.heroCard, { backgroundColor: palette.accent }]}>
        <View style={styles.heroIconWrap}>
          <Text style={{ fontSize: 24 }}>🎧</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>Need More Help?</Text>
          <Text style={styles.heroSubtitle}>
            Get in touch with the right department at your school.
          </Text>
        </View>
      </View>

      <Text style={[styles.sectionTitle, { color: palette.text }]}>Contact School</Text>

      <Pressable
        onPress={() => void Linking.openURL(`tel:${phone.replace(/\s+/g, "")}`)}
        style={[
          styles.contactRow,
          { backgroundColor: palette.cardBg, borderColor: palette.border },
        ]}
      >
        <View style={[styles.hubIconCircle, { backgroundColor: "#dcfce7" }]}>
          <Text style={{ fontSize: 18 }}>📞</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: palette.text, fontWeight: "700", fontSize: 14 }}>Call School</Text>
          <Text style={{ color: palette.subtext, fontSize: 12 }}>{phone}</Text>
        </View>
        <Text style={{ color: palette.accentText, fontWeight: "700" }}>Call</Text>
      </Pressable>

      <Pressable
        onPress={() => void Linking.openURL(`mailto:${email}`)}
        style={[
          styles.contactRow,
          { backgroundColor: palette.cardBg, borderColor: palette.border },
        ]}
      >
        <View style={[styles.hubIconCircle, { backgroundColor: "#dbeafe" }]}>
          <Text style={{ fontSize: 18 }}>✉️</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: palette.text, fontWeight: "700", fontSize: 14 }}>Email Us</Text>
          <Text style={{ color: palette.subtext, fontSize: 12 }}>{email}</Text>
        </View>
        <Text style={{ color: palette.accentText, fontWeight: "700" }}>Email</Text>
      </Pressable>

      <View
        style={[
          styles.contactRow,
          { backgroundColor: palette.cardBg, borderColor: palette.border },
        ]}
      >
        <View style={[styles.hubIconCircle, { backgroundColor: "#f3e8ff" }]}>
          <Text style={{ fontSize: 18 }}>📍</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: palette.text, fontWeight: "700", fontSize: 14 }}>
            School Address
          </Text>
          <Text style={{ color: palette.subtext, fontSize: 12 }}>{address}</Text>
        </View>
      </View>

      <Text style={[styles.sectionTitle, { color: palette.text, marginTop: 10 }]}>
        Frequently Asked Questions
      </Text>

      {FAQ_ITEMS.map((faq, idx) => {
        const expanded = openFaqIndex === idx;
        return (
          <Pressable
            key={faq.q}
            onPress={() => setOpenFaqIndex(expanded ? null : idx)}
            style={[
              styles.faqCard,
              { backgroundColor: palette.cardBg, borderColor: palette.border },
            ]}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ color: palette.text, fontWeight: "700", fontSize: 13, flex: 1 }}>
                {faq.q}
              </Text>
              <Text style={{ color: palette.subtext, fontSize: 16 }}>
                {expanded ? "⌄" : "›"}
              </Text>
            </View>
            {expanded && (
              <Text style={{ color: palette.subtext, fontSize: 12, marginTop: 8, lineHeight: 18 }}>
                {faq.a}
              </Text>
            )}
          </Pressable>
        );
      })}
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
    padding: 20,
  },
  modalCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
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
