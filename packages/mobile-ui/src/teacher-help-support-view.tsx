import React, { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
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
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Headphones,
  HelpCircle,
  Mail,
  MessageCircle,
  MessageSquare,
  Phone,
  Play,
  RefreshCw,
  Search,
  Send,
  ThumbsDown,
  ThumbsUp,
  Ticket,
  Video,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  type HelpSupportGuideDTO,
  type HelpSupportTicketDTO,
  type HelpSupportVideoDTO,
  type HelpSupportWorkspaceDTO,
  type HelpTicketPriority,
  type HelpTicketStatus,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";

export interface TeacherHelpSupportViewProps {
  mode: ResolvedThemeMode;
  workspace: HelpSupportWorkspaceDTO | null;
  loading: boolean;
  refreshing: boolean;
  busy: boolean;
  errorMessage: string | null;
  banner: { ok: boolean; text: string } | null;
  onRefresh: () => void;
  onCreateTicket: (input: {
    category: string;
    priority: HelpTicketPriority;
    module: string;
    subject: string;
    description: string;
  }) => Promise<boolean>;
  onReplyTicket: (ticketId: string, message: string) => Promise<boolean>;
  onUpdateTicketStatus: (ticketId: string, status: HelpTicketStatus) => Promise<boolean>;
  onVoteFaq: (faqId: string, direction: "up" | "down") => void;
  onToggleBookmark: (guideId: string) => void;
  onSendChatMessage: (text: string) => Promise<boolean>;
  resolveAssetUrl: (url: string) => string;
}

const ACTIVE_GRADIENT: readonly [string, string, string] = ["#A52BFF", "#6815F5", "#1535D9"];
const CATEGORIES = [
  "Technical Issue",
  "Account & Login",
  "Library",
  "Timetable",
  "Attendance",
  "Exams & Grades",
  "Other",
];
const PRIORITIES: readonly HelpTicketPriority[] = ["Low", "Medium", "High", "Urgent"];
const MODULES = ["Documents", "Schedule", "Classes", "Library", "Exams", "Messages"];
const STATUS_FILTERS: readonly ("All" | HelpTicketStatus)[] = [
  "All",
  "Open",
  "In Progress",
  "Waiting for Response",
  "Resolved",
  "Closed",
];

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

export function TeacherHelpSupportView({
  mode,
  workspace,
  loading,
  refreshing,
  busy,
  errorMessage,
  banner,
  onRefresh,
  onCreateTicket,
  onReplyTicket,
  onUpdateTicketStatus,
  onVoteFaq,
  onToggleBookmark,
  onSendChatMessage,
  resolveAssetUrl,
}: TeacherHelpSupportViewProps) {
  const { t } = useTranslation();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const isDark = mode === "dark";
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>(null);

  // Modals
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [allTicketsOpen, setAllTicketsOpen] = useState(false);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [guidesOpen, setGuidesOpen] = useState(false);
  const [activeGuide, setActiveGuide] = useState<HelpSupportGuideDTO | null>(null);
  const [guideCat, setGuideCat] = useState("All");
  const [videosOpen, setVideosOpen] = useState(false);
  const [activeVideo, setActiveVideo] = useState<HelpSupportVideoDTO | null>(null);
  const [allFaqsOpen, setAllFaqsOpen] = useState(false);
  const [faqCat, setFaqCat] = useState("All");
  const [chatOpen, setChatOpen] = useState(false);

  // Ticket filters
  const [ticketFilter, setTicketFilter] = useState<"All" | HelpTicketStatus>("All");

  // Forms
  const [tCategory, setTCategory] = useState("Technical Issue");
  const [tPriority, setTPriority] = useState<HelpTicketPriority>("Medium");
  const [tModule, setTModule] = useState("Documents");
  const [tSubject, setTSubject] = useState("");
  const [tDesc, setTDesc] = useState("");
  const [tFormError, setTFormError] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [chatText, setChatText] = useState("");

  const cardSurface = isDark ? "#181C42" : "#FFFFFF";
  const subSurface = isDark ? "#121636" : "#F8FAFC";

  const tickets = useMemo(() => workspace?.tickets ?? [], [workspace?.tickets]);
  const faqs = useMemo(() => workspace?.faqs ?? [], [workspace?.faqs]);
  const guides = useMemo(() => workspace?.guides ?? [], [workspace?.guides]);
  const videos = useMemo(() => workspace?.videos ?? [], [workspace?.videos]);
  const chatMessages = useMemo(() => workspace?.chatMessages ?? [], [workspace?.chatMessages]);
  const contact = workspace?.contact ?? {
    phone: "+91 98765 43210",
    email: "support@scholonix.com",
    whatsapp: "+91 98765 43210",
    hoursLabel: "Mon–Sat, 8:00 AM – 6:00 PM IST",
  };

  const selectedTicket =
    tickets.find((tk) => tk.id === selectedTicketId || tk.ticketCode === selectedTicketId) ?? null;

  const q = searchQuery.trim().toLowerCase();
  const matchedFaqs = q
    ? faqs.filter((f) => `${f.question} ${f.answer} ${f.category}`.toLowerCase().includes(q))
    : [];
  const matchedGuides = q
    ? guides.filter((g) => `${g.title} ${g.category} ${g.steps.join(" ")}`.toLowerCase().includes(q))
    : [];
  const matchedVideos = q
    ? videos.filter((v) => `${v.title} ${v.category} ${v.summary}`.toLowerCase().includes(q))
    : [];
  const matchedTickets = q
    ? tickets.filter((tk) => `${tk.subject} ${tk.ticketCode} ${tk.category}`.toLowerCase().includes(q))
    : [];
  const searchTotal =
    matchedFaqs.length + matchedGuides.length + matchedVideos.length + matchedTickets.length;

  const filteredAllTickets = useMemo(() => {
    return ticketFilter === "All"
      ? tickets
      : tickets.filter((tk) => tk.status === ticketFilter);
  }, [ticketFilter, tickets]);

  const filteredGuides = useMemo(() => {
    if (guideCat === "Bookmarked") return guides.filter((g) => g.bookmarked);
    return guideCat === "All" ? guides : guides.filter((g) => g.category === guideCat);
  }, [guideCat, guides]);

  const filteredFaqs = useMemo(() => {
    return faqCat === "All" ? faqs : faqs.filter((f) => f.category === faqCat);
  }, [faqCat, faqs]);

  const getStatusStyle = (status: HelpTicketStatus) => {
    if (status === "Resolved") return { bg: tokens.successTintBg, fg: tokens.successTintText };
    if (status === "In Progress") return { bg: tokens.blueTintBg, fg: tokens.blueTintText };
    if (status === "Waiting for Response") return { bg: tokens.lavenderBg, fg: tokens.primary };
    if (status === "Closed") return { bg: subSurface, fg: tokens.textMuted };
    return { bg: tokens.warningTintBg, fg: tokens.warningTintText };
  };

  const handleSubmitTicket = async () => {
    const sub = tSubject.trim();
    const desc = tDesc.trim();
    if (sub.length < 5 || desc.length < 10) {
      setTFormError("Enter a subject (5+ chars) and description (10+ chars).");
      return;
    }
    setTFormError(null);
    const ok = await onCreateTicket({
      category: tCategory,
      priority: tPriority,
      module: tModule,
      subject: sub,
      description: desc,
    });
    if (ok) {
      setTSubject("");
      setTDesc("");
      setRaiseOpen(false);
    }
  };

  const handleSendReply = async (ticket: HelpSupportTicketDTO) => {
    const msg = replyText.trim();
    if (!msg) return;
    const ok = await onReplyTicket(ticket.id, msg);
    if (ok) setReplyText("");
  };

  const handleSendChat = async () => {
    const msg = chatText.trim();
    if (!msg) return;
    const ok = await onSendChatMessage(msg);
    if (ok) setChatText("");
  };

  const phoneDigits = contact.phone.replace(/[^\d+]/g, "");
  const waDigits = contact.whatsapp.replace(/\D/g, "");

  return (
    <LinearGradient colors={tokens.canvasGradient} style={styles.root}>
      {/* Cosmic Header — Parent App Exact, NO back button, NO theme toggle */}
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
            <SvgLinearGradient id="helpHdrWave" x1="0%" y1="100%" x2="100%" y2="0%">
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
            stroke="url(#helpHdrWave)"
            strokeWidth={1.6}
          />
        </Svg>

        <SafeAreaView edges={["top"]}>
          <View style={styles.heroRow}>
            <View style={styles.heroIconBox}>
              <Headphones size={22} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={styles.heroTitle}>
                {t("helpSupport.title", "Help & Support")}
              </Text>
              <Text numberOfLines={1} style={styles.heroSub}>
                {t("helpSupport.subtitle", "Get help, raise a request and find answers")}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh Help & Support"
              onPress={onRefresh}
              style={({ pressed }) => [
                styles.heroBtn,
                webNoOutline,
                { opacity: pressed ? 0.78 : 1 },
              ]}
            >
              <RefreshCw size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </SafeAreaView>
      </LinearGradient>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={tokens.primary}
            colors={[tokens.primary]}
          />
        }
      >
        {/* Search Bar Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View
            style={[
              styles.searchBox,
              { backgroundColor: subSurface, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Search size={17} color={tokens.textMuted} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={t(
                "helpSupport.searchPlaceholder",
                "Search for help topics, guides or issues...",
              )}
              placeholderTextColor={tokens.textMuted}
              style={[styles.searchInput, { color: tokens.textPrimary }]}
            />
            {searchQuery.length > 0 ? (
              <Pressable onPress={() => setSearchQuery("")}>
                <X size={15} color={tokens.textMuted} />
              </Pressable>
            ) : null}
          </View>

          {q.length > 0 ? (
            <View style={{ gap: 6, paddingTop: 4 }}>
              {searchTotal === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={{ fontSize: 12.5, color: tokens.textMuted }}>
                    No help topics matched &ldquo;{searchQuery}&rdquo;.
                  </Text>
                  <Pressable onPress={() => setRaiseOpen(true)}>
                    <LinearGradient
                      colors={ACTIVE_GRADIENT}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.smallGradBtn}
                    >
                      <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "700" }}>
                        Raise a Ticket Instead
                      </Text>
                    </LinearGradient>
                  </Pressable>
                </View>
              ) : (
                <>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.textMuted }}>
                    {searchTotal} result{searchTotal === 1 ? "" : "s"} found
                  </Text>
                  {matchedFaqs.map((f) => (
                    <Pressable
                      key={`s-faq-${f.id}`}
                      onPress={() => {
                        setExpandedFaqId(f.id);
                        setAllFaqsOpen(true);
                      }}
                      style={[styles.hitRow, { backgroundColor: subSurface }]}
                    >
                      <HelpCircle size={16} color={tokens.primary} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                          {f.question}
                        </Text>
                        <Text style={{ fontSize: 10.5, color: tokens.textMuted }}>FAQ · {f.category}</Text>
                      </View>
                    </Pressable>
                  ))}
                  {matchedGuides.map((g) => (
                    <Pressable
                      key={`s-gd-${g.id}`}
                      onPress={() => {
                        setActiveGuide(g);
                        setGuidesOpen(true);
                      }}
                      style={[styles.hitRow, { backgroundColor: subSurface }]}
                    >
                      <BookOpen size={16} color={tokens.successTintText} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                          {g.title}
                        </Text>
                        <Text style={{ fontSize: 10.5, color: tokens.textMuted }}>
                          Guide · {g.readTime}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                  {matchedVideos.map((v) => (
                    <Pressable
                      key={`s-vid-${v.id}`}
                      onPress={() => {
                        setActiveVideo(v);
                        setVideosOpen(true);
                      }}
                      style={[styles.hitRow, { backgroundColor: subSurface }]}
                    >
                      <Video size={16} color={tokens.warningTintText} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                          {v.title}
                        </Text>
                        <Text style={{ fontSize: 10.5, color: tokens.textMuted }}>
                          Video · {v.duration}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                  {matchedTickets.map((tk) => (
                    <Pressable
                      key={`s-tk-${tk.id}`}
                      onPress={() => setSelectedTicketId(tk.id)}
                      style={[styles.hitRow, { backgroundColor: subSurface }]}
                    >
                      <Ticket size={16} color={tokens.primary} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                          {tk.subject}
                        </Text>
                        <Text style={{ fontSize: 10.5, color: tokens.textMuted }}>
                          #{tk.ticketCode} · {tk.status}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                </>
              )}
            </View>
          ) : null}
        </View>

        {banner ? (
          <View
            style={[
              styles.banner,
              {
                backgroundColor: banner.ok ? tokens.successTintBg : tokens.pinkTintBg,
                borderColor: banner.ok ? tokens.successTintText : tokens.pinkTintText,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: banner.ok ? tokens.successTintText : tokens.pinkTintText,
              }}
            >
              {banner.text}
            </Text>
          </View>
        ) : null}

        {errorMessage ? (
          <View
            style={[
              styles.banner,
              { backgroundColor: tokens.pinkTintBg, borderColor: tokens.pinkTintText },
            ]}
          >
            <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.pinkTintText }}>
              {errorMessage}
            </Text>
          </View>
        ) : null}

        {/* How Can We Help You? 4 Tiles */}
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.leftRow}>
            <Headphones size={17} color={tokens.primary} />
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
              {t("helpSupport.howCanWeHelp", "How can we help you?")}
            </Text>
          </View>
          <View style={styles.row4}>
            <Pressable
              onPress={() => setRaiseOpen(true)}
              style={[
                styles.quickTile,
                { backgroundColor: tokens.lavenderBg, borderColor: tokens.tileBorder },
              ]}
            >
              <Ticket size={21} color={tokens.primary} />
              <Text style={[styles.quickTileLabel, { color: tokens.textPrimary }]}>
                {t("helpSupport.raiseTicket", "Raise a Ticket")}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setActiveGuide(null);
                setGuidesOpen(true);
              }}
              style={[
                styles.quickTile,
                { backgroundColor: tokens.successTintBg, borderColor: tokens.tileBorder },
              ]}
            >
              <BookOpen size={21} color={tokens.successTintText} />
              <Text style={[styles.quickTileLabel, { color: tokens.textPrimary }]}>
                {t("helpSupport.userGuides", "User Guides")}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setActiveVideo(videos[0] ?? null);
                setVideosOpen(true);
              }}
              style={[
                styles.quickTile,
                { backgroundColor: tokens.warningTintBg, borderColor: tokens.tileBorder },
              ]}
            >
              <Video size={21} color={tokens.warningTintText} />
              <Text style={[styles.quickTileLabel, { color: tokens.textPrimary }]}>
                {t("helpSupport.videoTutorials", "Video Tutorials")}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => scrollRef.current?.scrollToEnd({ animated: true })}
              style={[
                styles.quickTile,
                { backgroundColor: tokens.blueTintBg, borderColor: tokens.tileBorder },
              ]}
            >
              <MessageSquare size={21} color={tokens.blueTintText} />
              <Text style={[styles.quickTileLabel, { color: tokens.textPrimary }]}>
                {t("helpSupport.contactUs", "Contact Us")}
              </Text>
            </Pressable>
          </View>
        </View>

        {loading && !workspace ? (
          <View style={{ alignItems: "center", paddingVertical: 20 }}>
            <ActivityIndicator size="small" color={tokens.primary} />
          </View>
        ) : null}

        {/* My Support Tickets */}
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.between}>
            <View style={styles.leftRow}>
              <Ticket size={17} color={tokens.primary} />
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                {t("helpSupport.myTickets", "My Support Tickets")}
              </Text>
            </View>
            <Pressable onPress={() => setAllTicketsOpen(true)}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                View All ›
              </Text>
            </Pressable>
          </View>

          {tickets.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={{ fontSize: 12.5, color: tokens.textMuted, textAlign: "center" }}>
                No support tickets yet. Tap Raise a Ticket to contact the school desk.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              {tickets.slice(0, 3).map((tk) => {
                const st = getStatusStyle(tk.status);
                return (
                  <Pressable
                    key={tk.id}
                    onPress={() => setSelectedTicketId(tk.id)}
                    style={[
                      styles.ticketRow,
                      { backgroundColor: subSurface, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <View style={[styles.iconBox, { backgroundColor: tokens.lavenderBg }]}>
                      <Ticket size={18} color={tokens.primary} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        numberOfLines={1}
                        style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}
                      >
                        {tk.subject}
                      </Text>
                      <Text style={{ fontSize: 10.5, color: tokens.textMuted, marginTop: 1 }}>
                        #{tk.ticketCode} · {tk.createdAtLabel}
                      </Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                      <Text style={{ fontSize: 10.5, fontWeight: "700", color: st.fg }}>
                        {tk.status}
                      </Text>
                    </View>
                    <ChevronRight size={16} color={tokens.textMuted} />
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {/* Frequently Asked Questions Accordion */}
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.between}>
            <View style={styles.leftRow}>
              <HelpCircle size={17} color={tokens.primary} />
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                {t("helpSupport.faqs", "Frequently Asked Questions")}
              </Text>
            </View>
            <Pressable onPress={() => setAllFaqsOpen(true)}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                View All ›
              </Text>
            </Pressable>
          </View>

          <View style={{ gap: 6 }}>
            {faqs.slice(0, 4).map((f) => {
              const open = expandedFaqId === f.id;
              return (
                <View
                  key={f.id}
                  style={[
                    styles.faqItem,
                    { backgroundColor: subSurface, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Pressable
                    onPress={() => setExpandedFaqId(open ? null : f.id)}
                    style={styles.between}
                  >
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 12.5,
                        fontWeight: "700",
                        color: tokens.textPrimary,
                      }}
                    >
                      {f.question}
                    </Text>
                    {open ? (
                      <ChevronUp size={18} color={tokens.primary} />
                    ) : (
                      <ChevronDown size={18} color={tokens.textMuted} />
                    )}
                  </Pressable>
                  {open ? (
                    <View style={{ gap: 8, marginTop: 8 }}>
                      <Text style={{ fontSize: 12, color: tokens.textSecondary, lineHeight: 17 }}>
                        {f.answer}
                      </Text>
                      <View style={styles.between}>
                        <View style={[styles.tag, { backgroundColor: tokens.lavenderBg }]}>
                          <Text style={{ fontSize: 10.5, fontWeight: "700", color: tokens.primary }}>
                            {f.category}
                          </Text>
                        </View>
                        <View style={{ flexDirection: "row", gap: 6 }}>
                          <Pressable
                            onPress={() => onVoteFaq(f.id, "up")}
                            style={[
                              styles.voteBtn,
                              {
                                backgroundColor:
                                  f.userVote === "up" ? tokens.successTintBg : cardSurface,
                                borderColor: tokens.surfaceBorder,
                              },
                            ]}
                          >
                            <ThumbsUp
                              size={12}
                              color={
                                f.userVote === "up" ? tokens.successTintText : tokens.textMuted
                              }
                            />
                            <Text style={{ fontSize: 10.5, color: tokens.textPrimary }}>
                              {f.helpful}
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => onVoteFaq(f.id, "down")}
                            style={[
                              styles.voteBtn,
                              {
                                backgroundColor:
                                  f.userVote === "down" ? tokens.warningTintBg : cardSurface,
                                borderColor: tokens.surfaceBorder,
                              },
                            ]}
                          >
                            <ThumbsDown
                              size={12}
                              color={
                                f.userVote === "down" ? tokens.warningTintText : tokens.textMuted
                              }
                            />
                            <Text style={{ fontSize: 10.5, color: tokens.textPrimary }}>
                              {f.notHelpful}
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </View>

        {/* Contact Support */}
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.leftRow}>
            <Headphones size={17} color={tokens.primary} />
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
              {t("helpSupport.contactSupport", "Contact Support")}
            </Text>
          </View>
          <View style={styles.row4}>
            <Pressable
              onPress={() => setChatOpen(true)}
              style={[
                styles.quickTile,
                { backgroundColor: tokens.lavenderBg, borderColor: tokens.tileBorder },
              ]}
            >
              <MessageSquare size={20} color={tokens.primary} />
              <Text style={[styles.quickTileLabel, { color: tokens.textPrimary }]}>
                {t("helpSupport.liveChat", "Live Chat")}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void Linking.openURL(`tel:${phoneDigits}`).catch(() => undefined)}
              style={[
                styles.quickTile,
                { backgroundColor: tokens.successTintBg, borderColor: tokens.tileBorder },
              ]}
            >
              <Phone size={20} color={tokens.successTintText} />
              <Text style={[styles.quickTileLabel, { color: tokens.textPrimary }]}>
                {t("helpSupport.callUs", "Call Us")}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void Linking.openURL(`mailto:${contact.email}`).catch(() => undefined)}
              style={[
                styles.quickTile,
                { backgroundColor: tokens.warningTintBg, borderColor: tokens.tileBorder },
              ]}
            >
              <Mail size={20} color={tokens.warningTintText} />
              <Text style={[styles.quickTileLabel, { color: tokens.textPrimary }]}>
                {t("helpSupport.emailUs", "Email Us")}
              </Text>
            </Pressable>
            <Pressable
              onPress={() =>
                void Linking.openURL(`https://wa.me/${waDigits}`).catch(() => undefined)
              }
              style={[
                styles.quickTile,
                { backgroundColor: tokens.successTintBg, borderColor: tokens.tileBorder },
              ]}
            >
              <MessageCircle size={20} color={tokens.successTintText} />
              <Text style={[styles.quickTileLabel, { color: tokens.textPrimary }]}>
                {t("helpSupport.whatsapp", "WhatsApp")}
              </Text>
            </Pressable>
          </View>
          <Text style={{ fontSize: 11, color: tokens.textMuted, textAlign: "center" }}>
            {contact.phone} · {contact.email} · {contact.hoursLabel}
          </Text>
        </View>
      </ScrollView>

      {/* ================= RAISE A TICKET MODAL ================= */}
      <Modal
        visible={raiseOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setRaiseOpen(false)}
      >
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheetLarge,
              { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
            ]}
          >
            <LinearGradient colors={tokens.headerGradient} style={styles.sheetHero}>
              <View style={styles.between}>
                <Text style={styles.heroTitle}>Raise a Support Ticket</Text>
                <Pressable onPress={() => setRaiseOpen(false)} style={styles.heroBtn}>
                  <X size={20} color="#FFFFFF" />
                </Pressable>
              </View>
            </LinearGradient>

            <ScrollView contentContainerStyle={styles.sheetBody}>
              <ChipGroup
                label="Category"
                options={CATEGORIES}
                value={tCategory}
                onSelect={setTCategory}
                tokens={tokens}
                subSurface={subSurface}
              />
              <ChipGroup
                label="Priority"
                options={PRIORITIES}
                value={tPriority}
                onSelect={(v) => setTPriority(v as HelpTicketPriority)}
                tokens={tokens}
                subSurface={subSurface}
              />
              <ChipGroup
                label="Related Module"
                options={MODULES}
                value={tModule}
                onSelect={setTModule}
                tokens={tokens}
                subSurface={subSurface}
              />
              <TextInput
                value={tSubject}
                onChangeText={setTSubject}
                placeholder="Subject (min 5 chars)..."
                placeholderTextColor={tokens.textMuted}
                style={[
                  styles.input,
                  { backgroundColor: cardSurface, borderColor: tokens.surfaceBorder, color: tokens.textPrimary },
                ]}
              />
              <TextInput
                value={tDesc}
                onChangeText={setTDesc}
                placeholder="Describe what happened (min 10 chars)..."
                placeholderTextColor={tokens.textMuted}
                multiline
                style={[
                  styles.input,
                  {
                    minHeight: 90,
                    textAlignVertical: "top",
                    backgroundColor: cardSurface,
                    borderColor: tokens.surfaceBorder,
                    color: tokens.textPrimary,
                  },
                ]}
              />
              {tFormError ? (
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.pinkTintText }}>
                  {tFormError}
                </Text>
              ) : null}
              <Pressable disabled={busy} onPress={() => void handleSubmitTicket()}>
                <LinearGradient colors={ACTIVE_GRADIENT} style={styles.primaryBtn}>
                  <Text style={styles.primaryBtnText}>
                    {busy ? "Submitting..." : "Submit Support Ticket"}
                  </Text>
                </LinearGradient>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ================= ALL TICKETS MODAL ================= */}
      <Modal
        visible={allTicketsOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAllTicketsOpen(false)}
      >
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheetLarge,
              { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
            ]}
          >
            <LinearGradient colors={tokens.headerGradient} style={styles.sheetHero}>
              <View style={styles.between}>
                <Text style={styles.heroTitle}>All Support Tickets ({tickets.length})</Text>
                <Pressable onPress={() => setAllTicketsOpen(false)} style={styles.heroBtn}>
                  <X size={20} color="#FFFFFF" />
                </Pressable>
              </View>
            </LinearGradient>
            <ScrollView contentContainerStyle={styles.sheetBody}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {STATUS_FILTERS.map((st) => {
                  const active = ticketFilter === st;
                  return (
                    <Pressable
                      key={st}
                      onPress={() => setTicketFilter(st)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? tokens.primary : cardSurface,
                          borderColor: active ? tokens.primary : tokens.surfaceBorder,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: "700", color: active ? "#FFFFFF" : tokens.textPrimary }}>
                        {st}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              {filteredAllTickets.length === 0 ? (
                <Text style={{ fontSize: 12.5, color: tokens.textMuted, textAlign: "center", paddingVertical: 16 }}>
                  No tickets in this status.
                </Text>
              ) : (
                filteredAllTickets.map((tk) => {
                  const st = getStatusStyle(tk.status);
                  return (
                    <Pressable
                      key={tk.id}
                      onPress={() => {
                        setAllTicketsOpen(false);
                        setSelectedTicketId(tk.id);
                      }}
                      style={[
                        styles.ticketRow,
                        { backgroundColor: cardSurface, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                          {tk.subject}
                        </Text>
                        <Text style={{ fontSize: 11, color: tokens.textMuted }}>
                          #{tk.ticketCode} · {tk.priority} · {tk.createdAtLabel}
                        </Text>
                      </View>
                      <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                        <Text style={{ fontSize: 10.5, fontWeight: "700", color: st.fg }}>
                          {tk.status}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ================= TICKET DETAILS MODAL ================= */}
      <Modal
        visible={Boolean(selectedTicket)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedTicketId(null)}
      >
        {selectedTicket ? (
          <View style={styles.backdrop}>
            <View
              style={[
                styles.sheetLarge,
                { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <LinearGradient colors={tokens.headerGradient} style={styles.sheetHero}>
                <View style={styles.between}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.heroTitle}>#{selectedTicket.ticketCode}</Text>
                    <Text style={{ fontSize: 12, color: "rgba(255,255,255,0.88)" }}>
                      {selectedTicket.module} · {selectedTicket.priority} Priority
                    </Text>
                  </View>
                  <Pressable onPress={() => setSelectedTicketId(null)} style={styles.heroBtn}>
                    <X size={20} color="#FFFFFF" />
                  </Pressable>
                </View>
              </LinearGradient>

              <ScrollView contentContainerStyle={styles.sheetBody}>
                <View
                  style={[
                    styles.card,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={styles.between}>
                    <Text style={{ flex: 1, fontSize: 15, fontWeight: "800", color: tokens.textPrimary }}>
                      {selectedTicket.subject}
                    </Text>
                    <View
                      style={[
                        styles.statusBadge,
                        { backgroundColor: getStatusStyle(selectedTicket.status).bg },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: "700",
                          color: getStatusStyle(selectedTicket.status).fg,
                        }}
                      >
                        {selectedTicket.status}
                      </Text>
                    </View>
                  </View>
                  <Text style={{ fontSize: 12.5, color: tokens.textSecondary }}>
                    {selectedTicket.description}
                  </Text>
                  {selectedTicket.attachments.map((att) => (
                    <Pressable
                      key={att.id}
                      onPress={() =>
                        void Linking.openURL(resolveAssetUrl(att.downloadUrl)).catch(() => undefined)
                      }
                      style={[styles.hitRow, { backgroundColor: tokens.lavenderBg }]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                        {att.fileName}
                      </Text>
                    </Pressable>
                  ))}
                  <Pressable
                    onPress={() =>
                      void onUpdateTicketStatus(
                        selectedTicket.id,
                        selectedTicket.status === "Resolved" || selectedTicket.status === "Closed"
                          ? "Open"
                          : "Resolved",
                      )
                    }
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: tokens.successTintBg, borderColor: tokens.successTintText },
                    ]}
                  >
                    <CheckCircle2 size={15} color={tokens.successTintText} />
                    <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.successTintText }}>
                      {selectedTicket.status === "Resolved" || selectedTicket.status === "Closed"
                        ? "Reopen Ticket"
                        : "Mark Resolved"}
                    </Text>
                  </Pressable>
                </View>

                <View
                  style={[
                    styles.card,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Timeline</Text>
                  {selectedTicket.timeline.map((line, i) => (
                    <View key={`${i}-${line}`} style={styles.leftRow}>
                      <Clock size={12} color={tokens.primary} />
                      <Text style={{ flex: 1, fontSize: 11.5, color: tokens.textMuted }}>
                        {line}
                      </Text>
                    </View>
                  ))}
                </View>

                <View
                  style={[
                    styles.card,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Conversation</Text>
                  {selectedTicket.messages.map((m) => (
                    <View
                      key={m.id}
                      style={[
                        styles.chatBubble,
                        {
                          alignSelf: m.sender === "user" ? "flex-end" : "flex-start",
                          backgroundColor:
                            m.sender === "user" ? tokens.lavenderBg : subSurface,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 10.5, fontWeight: "700", color: tokens.primary }}>
                        {m.authorName} · {m.timeLabel}
                      </Text>
                      <Text style={{ fontSize: 12.5, color: tokens.textPrimary, marginTop: 2 }}>
                        {m.text}
                      </Text>
                    </View>
                  ))}
                  <View style={styles.searchRow}>
                    <TextInput
                      value={replyText}
                      onChangeText={setReplyText}
                      placeholder="Write a reply..."
                      placeholderTextColor={tokens.textMuted}
                      style={[
                        styles.input,
                        {
                          flex: 1,
                          backgroundColor: subSurface,
                          borderColor: tokens.surfaceBorder,
                          color: tokens.textPrimary,
                        },
                      ]}
                    />
                    <Pressable
                      disabled={busy}
                      onPress={() => void handleSendReply(selectedTicket)}
                    >
                      <LinearGradient colors={ACTIVE_GRADIENT} style={styles.sendBtn}>
                        <Send size={17} color="#FFFFFF" />
                      </LinearGradient>
                    </Pressable>
                  </View>
                </View>
              </ScrollView>
            </View>
          </View>
        ) : null}
      </Modal>

      {/* ================= USER GUIDES MODAL ================= */}
      <Modal
        visible={guidesOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setGuidesOpen(false)}
      >
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheetLarge,
              { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
            ]}
          >
            <LinearGradient colors={tokens.headerGradient} style={styles.sheetHero}>
              <View style={styles.between}>
                <Text style={styles.heroTitle}>
                  {activeGuide ? activeGuide.title : "ScholoNix User Guides"}
                </Text>
                <Pressable
                  onPress={() => {
                    if (activeGuide) setActiveGuide(null);
                    else setGuidesOpen(false);
                  }}
                  style={styles.heroBtn}
                >
                  <X size={20} color="#FFFFFF" />
                </Pressable>
              </View>
            </LinearGradient>
            <ScrollView contentContainerStyle={styles.sheetBody}>
              {activeGuide ? (
                <View
                  style={[
                    styles.card,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={styles.between}>
                    <View style={[styles.tag, { backgroundColor: tokens.lavenderBg }]}>
                      <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primary }}>
                        {activeGuide.category} · {activeGuide.readTime}
                      </Text>
                    </View>
                    <Pressable onPress={() => onToggleBookmark(activeGuide.id)}>
                      <Bookmark
                        size={20}
                        color={activeGuide.bookmarked ? tokens.primary : tokens.textMuted}
                      />
                    </Pressable>
                  </View>
                  {activeGuide.steps.map((step, i) => (
                    <Text
                      key={step}
                      style={{ fontSize: 13, color: tokens.textPrimary, lineHeight: 19 }}
                    >
                      {i + 1}. {step}
                    </Text>
                  ))}
                  <Pressable
                    onPress={() => setActiveGuide(null)}
                    style={[styles.secondaryBtn, { backgroundColor: tokens.lavenderBg, borderColor: tokens.primary }]}
                  >
                    <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.primary }}>
                      All User Guides
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                    {["All", "Bookmarked", "Basics", "Classroom", "Academic", "Library", "Communication", "HR & Admin"].map(
                      (c) => {
                        const active = guideCat === c;
                        return (
                          <Pressable
                            key={c}
                            onPress={() => setGuideCat(c)}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: active ? tokens.primary : cardSurface,
                                borderColor: active ? tokens.primary : tokens.surfaceBorder,
                              },
                            ]}
                          >
                            <Text style={{ fontSize: 11.5, fontWeight: "700", color: active ? "#FFFFFF" : tokens.textPrimary }}>
                              {c}
                            </Text>
                          </Pressable>
                        );
                      },
                    )}
                  </ScrollView>
                  {filteredGuides.map((g) => (
                    <Pressable
                      key={g.id}
                      onPress={() => setActiveGuide(g)}
                      style={[
                        styles.ticketRow,
                        { backgroundColor: cardSurface, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <View style={[styles.iconBox, { backgroundColor: tokens.successTintBg }]}>
                        <BookOpen size={17} color={tokens.successTintText} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                          {g.title}
                        </Text>
                        <Text style={{ fontSize: 11, color: tokens.textMuted }}>
                          {g.category} · {g.readTime} read
                        </Text>
                      </View>
                      {g.bookmarked ? <Bookmark size={16} color={tokens.primary} /> : null}
                      <ChevronRight size={16} color={tokens.textMuted} />
                    </Pressable>
                  ))}
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ================= VIDEO TUTORIALS MODAL ================= */}
      <Modal
        visible={videosOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setVideosOpen(false)}
      >
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheetLarge,
              { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
            ]}
          >
            <LinearGradient colors={tokens.headerGradient} style={styles.sheetHero}>
              <View style={styles.between}>
                <Text style={styles.heroTitle}>Video Tutorials</Text>
                <Pressable onPress={() => setVideosOpen(false)} style={styles.heroBtn}>
                  <X size={20} color="#FFFFFF" />
                </Pressable>
              </View>
            </LinearGradient>
            <ScrollView contentContainerStyle={styles.sheetBody}>
              {activeVideo ? (
                <LinearGradient
                  colors={tokens.headerGradient}
                  style={{ borderRadius: 18, padding: 18, alignItems: "center", gap: 8 }}
                >
                  <View style={styles.playCircle}>
                    <Play size={22} color="#6815F5" />
                  </View>
                  <Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "800", textAlign: "center" }}>
                    {activeVideo.title}
                  </Text>
                  <Text style={{ color: "rgba(255,255,255,0.88)", fontSize: 12, textAlign: "center" }}>
                    {activeVideo.summary}
                  </Text>
                  <Text style={{ color: "#FFFFFF", fontSize: 11, fontWeight: "700" }}>
                    {activeVideo.category} · {activeVideo.duration} · {activeVideo.viewsLabel} views
                  </Text>
                </LinearGradient>
              ) : null}
              {videos.map((v) => (
                <Pressable
                  key={v.id}
                  onPress={() => setActiveVideo(v)}
                  style={[
                    styles.ticketRow,
                    {
                      backgroundColor:
                        activeVideo?.id === v.id ? tokens.lavenderBg : cardSurface,
                      borderColor:
                        activeVideo?.id === v.id ? tokens.primary : tokens.surfaceBorder,
                    },
                  ]}
                >
                  <View style={[styles.iconBox, { backgroundColor: tokens.warningTintBg }]}>
                    <Video size={17} color={tokens.warningTintText} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                      {v.title}
                    </Text>
                    <Text style={{ fontSize: 11, color: tokens.textMuted }}>
                      {v.category} · {v.duration}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ================= ALL FAQS MODAL ================= */}
      <Modal
        visible={allFaqsOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAllFaqsOpen(false)}
      >
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheetLarge,
              { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
            ]}
          >
            <LinearGradient colors={tokens.headerGradient} style={styles.sheetHero}>
              <View style={styles.between}>
                <Text style={styles.heroTitle}>Frequently Asked Questions</Text>
                <Pressable onPress={() => setAllFaqsOpen(false)} style={styles.heroBtn}>
                  <X size={20} color="#FFFFFF" />
                </Pressable>
              </View>
            </LinearGradient>
            <ScrollView contentContainerStyle={styles.sheetBody}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {["All", "Lesson Plans", "Study Materials", "Attendance", "Account", "Library", "Exams"].map(
                  (c) => {
                    const active = faqCat === c;
                    return (
                      <Pressable
                        key={c}
                        onPress={() => setFaqCat(c)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? tokens.primary : cardSurface,
                            borderColor: active ? tokens.primary : tokens.surfaceBorder,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: "700", color: active ? "#FFFFFF" : tokens.textPrimary }}>
                          {c}
                        </Text>
                      </Pressable>
                    );
                  },
                )}
              </ScrollView>
              {filteredFaqs.map((f) => (
                <View
                  key={f.id}
                  style={[
                    styles.card,
                    { backgroundColor: cardSurface, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={{ fontSize: 13.5, fontWeight: "800", color: tokens.textPrimary }}>
                    {f.question}
                  </Text>
                  <Text style={{ fontSize: 12.5, color: tokens.textSecondary, lineHeight: 18 }}>
                    {f.answer}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ================= LIVE SUPPORT CHAT MODAL ================= */}
      <Modal
        visible={chatOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setChatOpen(false)}
      >
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheetLarge,
              { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
            ]}
          >
            <LinearGradient colors={tokens.headerGradient} style={styles.sheetHero}>
              <View style={styles.between}>
                <View>
                  <Text style={styles.heroTitle}>Live Support Chat</Text>
                  <Text style={{ fontSize: 12, color: "rgba(255,255,255,0.88)" }}>
                    Connected to ScholoNix Helpdesk
                  </Text>
                </View>
                <Pressable onPress={() => setChatOpen(false)} style={styles.heroBtn}>
                  <X size={20} color="#FFFFFF" />
                </Pressable>
              </View>
            </LinearGradient>
            <ScrollView contentContainerStyle={[styles.sheetBody, { minHeight: 280 }]}>
              {chatMessages.map((m) => (
                <View
                  key={m.id}
                  style={[
                    styles.chatBubble,
                    {
                      alignSelf: m.sender === "user" ? "flex-end" : "flex-start",
                      backgroundColor: m.sender === "user" ? tokens.lavenderBg : cardSurface,
                      borderColor: tokens.surfaceBorder,
                      borderWidth: 1,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 10.5, fontWeight: "700", color: tokens.primary }}>
                    {m.authorName} · {m.timeLabel}
                  </Text>
                  <Text style={{ fontSize: 12.5, color: tokens.textPrimary, marginTop: 2 }}>
                    {m.text}
                  </Text>
                </View>
              ))}
            </ScrollView>
            <View
              style={[
                styles.chatComposer,
                { backgroundColor: tokens.surfaceCard, borderTopColor: tokens.surfaceBorder },
              ]}
            >
              <TextInput
                value={chatText}
                onChangeText={setChatText}
                placeholder="Type your message..."
                placeholderTextColor={tokens.textMuted}
                style={[
                  styles.input,
                  {
                    flex: 1,
                    backgroundColor: subSurface,
                    borderColor: tokens.surfaceBorder,
                    color: tokens.textPrimary,
                  },
                ]}
              />
              <Pressable disabled={busy} onPress={() => void handleSendChat()}>
                <LinearGradient colors={ACTIVE_GRADIENT} style={styles.sendBtn}>
                  <Send size={17} color="#FFFFFF" />
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </LinearGradient>
  );
}

function ChipGroup({
  label,
  options,
  value,
  onSelect,
  tokens,
  subSurface,
}: {
  label: string;
  options: readonly string[];
  value: string;
  onSelect: (v: string) => void;
  tokens: ReturnType<typeof getTeacherAppThemeTokens>;
  subSurface: string;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.textPrimary }}>{label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {options.map((opt) => {
          const active = opt === value;
          return (
            <Pressable
              key={opt}
              onPress={() => onSelect(opt)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? tokens.primary : subSurface,
                  borderColor: active ? tokens.primary : tokens.surfaceBorder,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 11.5,
                  fontWeight: "700",
                  color: active ? "#FFFFFF" : tokens.textPrimary,
                }}
              >
                {opt}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hero: {
    position: "relative",
    zIndex: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "hidden",
  },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  heroIconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "rgba(165, 43, 255, 0.42)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.30)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  heroSub: { color: "rgba(255,255,255,0.88)", fontSize: 12, marginTop: 2 },
  heroBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(165, 43, 255, 0.42)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.30)",
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 132,
    gap: 12,
    zIndex: 2,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 10,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 3,
  },
  cardTitle: { fontSize: 14.5, fontWeight: "800" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  leftRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  row4: { flexDirection: "row", gap: 7 },
  quickTile: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    minHeight: 68,
  },
  quickTileLabel: { fontSize: 10.5, fontWeight: "700", textAlign: "center", lineHeight: 13 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 42,
  },
  searchInput: { flex: 1, fontSize: 12.5, paddingVertical: 0 },
  hitRow: {
    borderRadius: 11,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  banner: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  emptyBox: { paddingVertical: 14, alignItems: "center", gap: 8 },
  smallGradBtn: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  ticketRow: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  iconBox: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  statusBadge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  faqItem: { borderRadius: 12, borderWidth: 1, padding: 11 },
  tag: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  voteBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  backdrop: { flex: 1, backgroundColor: "rgba(8,11,36,0.58)", justifyContent: "flex-end" },
  sheetLarge: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    maxHeight: "90%",
    overflow: "hidden",
  },
  sheetHero: { paddingHorizontal: 16, paddingVertical: 14 },
  sheetBody: { padding: 16, gap: 12, paddingBottom: 28 },
  chip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  primaryBtn: { borderRadius: 14, paddingVertical: 12, alignItems: "center", justifyContent: "center" },
  primaryBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  secondaryBtn: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  chatBubble: { maxWidth: "84%", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  chatComposer: {
    borderTopWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  sendBtn: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  playCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
});
