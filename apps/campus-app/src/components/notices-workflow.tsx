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
import type { MobileParentDashboardData } from "@scholonix/mobile-shared";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import { STITCH_COLORS, STITCH_GRADIENTS } from "../theme/stitch-theme";

type NoticeSubScreen =
  | "hub"
  | "all"
  | "details"
  | "notifications"
  | "announcements"
  | "calendar"
  | "events_holidays";
type NoticeFilter = "ALL" | "ANNOUNCEMENT" | "CIRCULAR" | "EVENT";

interface UnifiedNoticeItem {
  id: string;
  title: string;
  body: string;
  category: "ANNOUNCEMENT" | "CIRCULAR" | "EVENT";
  senderName: string;
  dateLabel: string;
  venue?: string | null;
}

interface NoticesWorkflowProps {
  isDark: boolean;
  data: MobileParentDashboardData | null;
  onAcknowledgeNotice: (noticeId: string) => Promise<{ success: boolean }>;
}

export function NoticesWorkflowView({
  isDark,
  data,
  onAcknowledgeNotice,
}: NoticesWorkflowProps) {
  const [subScreen, setSubScreen] = useState<NoticeSubScreen>("hub");
  const [filter, setFilter] = useState<NoticeFilter>("ALL");
  const [notifTab, setNotifTab] = useState<"ALL" | "UNREAD" | "READ">("ALL");
  const [annTab, setAnnTab] = useState<"ANNOUNCEMENT" | "CIRCULAR" | "EVENT">("ANNOUNCEMENT");
  const [calMonthOffset, setCalMonthOffset] = useState(0);
  const [eventFilter, setEventFilter] = useState<"ALL" | "EVENT" | "HOLIDAY" | "EXAM">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [selectedNotice, setSelectedNotice] = useState<UnifiedNoticeItem | null>(null);
  const [acknowledgedIds, setAcknowledgedIds] = useState<Record<string, boolean>>({});
  const [readIds, setReadIds] = useState<Record<string, boolean>>({});
  const [acknowledging, setAcknowledging] = useState(false);

  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const notices = useMemo<UnifiedNoticeItem[]>(() => {
    const comms = (data?.communications ?? []).map((c) => ({
      id: c.id,
      title: c.subject || c.senderName,
      body: c.body,
      category: (c.channel || "").toUpperCase().includes("CIRCULAR")
        ? ("CIRCULAR" as const)
        : ("ANNOUNCEMENT" as const),
      senderName: c.senderName,
      dateLabel: c.createdAt.slice(0, 10),
    }));
    const events = (data?.upcomingEvents ?? []).map((ev) => ({
      id: `ev-${ev.id}`,
      title: ev.title,
      body: `Scheduled ${ev.eventType} on ${ev.startDate}${ev.venue ? ` at ${ev.venue}` : ""}.`,
      category: "EVENT" as const,
      senderName: "School Calendar",
      dateLabel: ev.startDate.slice(0, 10),
      venue: ev.venue,
    }));
    return [...comms, ...events];
  }, [data?.communications, data?.upcomingEvents]);

  const unreadCount = useMemo(
    () => notices.filter((n) => !readIds[n.id]).length,
    [notices, readIds],
  );
  const ackCount = Object.keys(acknowledgedIds).length;

  const filteredNotices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notices.filter((n) => {
      if (filter !== "ALL" && n.category !== filter) return false;
      if (!q) return true;
      return `${n.title} ${n.body} ${n.senderName}`.toLowerCase().includes(q);
    });
  }, [filter, notices, searchQuery]);

  const openNotice = (item: UnifiedNoticeItem) => {
    setReadIds((prev) => ({ ...prev, [item.id]: true }));
    setSelectedNotice(item);
    setSubScreen("details");
  };

  const handleAcknowledge = async () => {
    if (!selectedNotice) return;
    setAcknowledging(true);
    try {
      await onAcknowledgeNotice(selectedNotice.id);
      setAcknowledgedIds((prev) => ({ ...prev, [selectedNotice.id]: true }));
    } catch {
      // Keep UI responsive even if offline
      setAcknowledgedIds((prev) => ({ ...prev, [selectedNotice.id]: true }));
    } finally {
      setAcknowledging(false);
    }
  };

  // SCREEN 1: Notices & Updates Hub (Stitch Gradient Design)
  if (subScreen === "hub") {
    const tiles: Array<{
      label: string;
      icon: keyof typeof MaterialIcons.glyphMap;
      color: string;
      target: NoticeSubScreen;
      nextFilter?: NoticeFilter;
      nextNotifTab?: "ALL" | "UNREAD" | "READ";
    }> = [
      { label: "All Notices", icon: "description", color: STITCH_COLORS.gradientStart, target: "all", nextFilter: "ALL" },
      { label: "Announcements", icon: "campaign", color: STITCH_COLORS.skyAccent, target: "announcements" },
      { label: "Circulars", icon: "article", color: STITCH_COLORS.gradientStart, target: "all", nextFilter: "CIRCULAR" },
      { label: "Events", icon: "calendar-month", color: STITCH_COLORS.skyAccent, target: "events_holidays" },
      { label: "Acknowledged", icon: "check-circle", color: STITCH_COLORS.emeraldAccent, target: "notifications", nextNotifTab: "READ" },
      { label: "Important", icon: "star", color: STITCH_COLORS.roseAccent, target: "notifications", nextNotifTab: "UNREAD" },
    ];

    const latest = notices[0];
    const newCount = notices.filter((n) => !readIds[n.id] && !acknowledgedIds[n.id]).length;

    return (
      <View style={{ gap: 16 }}>
        {/* Glowing Gradient Notices Hero Banner */}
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
            <Text style={styles.heroTitle}>Notices &amp; Updates</Text>
            <Text style={styles.heroSub}>
              View school notices, circulars, announcements and alerts.
            </Text>
          </View>
          <MaterialIcons name="campaign" size={36} color={STITCH_COLORS.neonCyan} />
        </LinearGradient>

        {/* 3x2 Bento Notices Modules */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {tiles.map((t) => (
            <Pressable
              key={t.label}
              onPress={() => {
                if (t.nextFilter) setFilter(t.nextFilter);
                if (t.nextNotifTab) setNotifTab(t.nextNotifTab);
                setSubScreen(t.target);
              }}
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
                <MaterialIcons name={t.icon} size={26} color={t.color} />
                <Text
                  style={{ fontSize: 11, fontWeight: "600", color: "#0F172A", textAlign: "center" }}
                  numberOfLines={1}
                >
                  {t.label}
                </Text>
              </LinearGradient>
            </Pressable>
          ))}
        </View>

        {/* Latest Notice Card */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 16,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            padding: 16,
            gap: 10,
          }}
        >
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: "#0F172A" }}>Latest Notice</Text>
            {latest ? (
              <View
                style={{
                  borderRadius: 999,
                  backgroundColor: "#DC2626",
                  paddingHorizontal: 10,
                  paddingVertical: 2,
                }}
              >
                <Text style={{ color: "#FFFFFF", fontSize: 11, fontWeight: "700" }}>New</Text>
              </View>
            ) : null}
          </View>

          {latest ? (
            <Pressable
              onPress={() => openNotice(latest)}
              style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
                <MaterialIcons name="calendar-month" size={26} color={STITCH_COLORS.gradientStart} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                    {latest.title}
                  </Text>
                  <Text style={{ fontSize: 12, color: "#334155" }} numberOfLines={2}>
                    {latest.body}
                  </Text>
                </View>
              </View>
              <MaterialIcons name="chevron-right" size={24} color="#334155" />
            </Pressable>
          ) : (
            <Text style={{ fontSize: 12, color: "#334155" }}>
              No school notices published yet.
            </Text>
          )}
        </LinearGradient>

        {/* 3-Column Notice Counts */}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable
            onPress={() => {
              setNotifTab("ALL");
              setSubScreen("notifications");
            }}
            style={{ flex: 1 }}
          >
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                borderRadius: 16,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                padding: 12,
                alignItems: "center",
                gap: 4,
              }}
            >
              <MaterialIcons name="notifications-active" size={22} color={STITCH_COLORS.roseAccent} />
              <Text style={{ fontSize: 18, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                {newCount}
              </Text>
              <Text style={{ fontSize: 12, color: "#334155" }}>New</Text>
            </LinearGradient>
          </Pressable>

          <Pressable
            onPress={() => {
              setNotifTab("UNREAD");
              setSubScreen("notifications");
            }}
            style={{ flex: 1 }}
          >
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                borderRadius: 16,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                padding: 12,
                alignItems: "center",
                gap: 4,
              }}
            >
              <MaterialIcons name="bookmark" size={22} color={STITCH_COLORS.amberAccent} />
              <Text style={{ fontSize: 18, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                {unreadCount}
              </Text>
              <Text style={{ fontSize: 12, color: "#334155" }}>Unread</Text>
            </LinearGradient>
          </Pressable>

          <Pressable
            onPress={() => {
              setFilter("ALL");
              setSubScreen("all");
            }}
            style={{ flex: 1 }}
          >
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                borderRadius: 16,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                padding: 12,
                alignItems: "center",
                gap: 4,
              }}
            >
              <MaterialIcons name="check-circle" size={22} color={STITCH_COLORS.emeraldAccent} />
              <Text style={{ fontSize: 18, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                {notices.length}
              </Text>
              <Text style={{ fontSize: 12, color: "#334155" }}>Total</Text>
            </LinearGradient>
          </Pressable>
        </View>
      </View>
    );
  }

  // SCREEN 2: All Notices (Stitch Gradient Design)
  if (subScreen === "all") {
    const formatNoticeDate = (raw: string) => {
      const d = new Date(raw);
      if (Number.isNaN(d.getTime())) return raw.slice(0, 10);
      return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    };

    const noticeIconMeta = (n: UnifiedNoticeItem): {
      icon: keyof typeof MaterialIcons.glyphMap;
      color: string;
    } => {
      const t = n.title.toLowerCase();
      if (t.includes("sport") || t.includes("award")) return { icon: "emoji-events", color: STITCH_COLORS.amberAccent };
      if (t.includes("science") || t.includes("lab")) return { icon: "science", color: STITCH_COLORS.roseAccent };
      if (t.includes("fee") || t.includes("payment")) return { icon: "credit-card", color: STITCH_COLORS.skyAccent };
      if (t.includes("ptm") || t.includes("parent") || t.includes("meeting"))
        return { icon: "groups", color: STITCH_COLORS.gradientStart };
      if (n.category === "EVENT") return { icon: "calendar-month", color: STITCH_COLORS.gradientStart };
      if (n.category === "CIRCULAR") return { icon: "description", color: STITCH_COLORS.skyAccent };
      return { icon: "campaign", color: STITCH_COLORS.gradientStart };
    };

    const categoryDisplay = (cat: UnifiedNoticeItem["category"]) =>
      cat === "ANNOUNCEMENT" ? "Announcement" : cat === "CIRCULAR" ? "Circular" : "Event";

    return (
      <View style={{ gap: 12 }}>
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
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>All Notices</Text>
          <Pressable
            onPress={() => {
              if (showSearch) {
                setSearchQuery("");
                setShowSearch(false);
              } else {
                setShowSearch(true);
              }
            }}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityLabel="Search notices"
          >
            <MaterialIcons name={showSearch ? "close" : "search"} size={22} color="#FFFFFF" />
          </Pressable>
        </View>

        {/* Collapsible Search Input */}
        {(showSearch || searchQuery.length > 0) && (
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{
              borderRadius: 999,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              paddingHorizontal: 14,
              paddingVertical: 8,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
            }}
          >
            <MaterialIcons name="search" size={18} color="#334155" />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search notices, circulars, events..."
              placeholderTextColor="#64748B"
              style={{ flex: 1, fontSize: 13, fontWeight: "500", color: "#0F172A", paddingVertical: 2 }}
            />
            {searchQuery.length > 0 ? (
              <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
                <MaterialIcons name="cancel" size={18} color="#64748B" />
              </Pressable>
            ) : null}
          </LinearGradient>
        )}

        {/* 4-Tab Filter Row */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ flexDirection: "row", borderRadius: 9999, padding: 4, gap: 4 }}
        >
          {(
            [
              { id: "ALL", label: "All" },
              { id: "ANNOUNCEMENT", label: "Announcements" },
              { id: "CIRCULAR", label: "Circulars" },
              { id: "EVENT", label: "Events" },
            ] as const
          ).map((f) => {
            const active = filter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setFilter(f.id)}
                style={{
                  flex: f.id === "ANNOUNCEMENT" ? 1.3 : 1,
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
                  }}
                  numberOfLines={1}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </LinearGradient>

        {/* Notices List Card */}
        {filteredNotices.length > 0 ? (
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
            {filteredNotices.map((n, idx) => {
              const meta = noticeIconMeta(n);
              const isNew = !readIds[n.id];
              return (
                <Pressable
                  key={n.id}
                  onPress={() => openNotice(n)}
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
                    <MaterialIcons name={meta.icon} size={24} color={meta.color} />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A", flexShrink: 1 }} numberOfLines={1}>
                          {n.title}
                        </Text>
                        {isNew ? (
                          <View
                            style={{
                              borderRadius: 999,
                              backgroundColor: "#DC2626",
                              paddingHorizontal: 8,
                              paddingVertical: 1,
                            }}
                          >
                            <Text style={{ color: "#FFFFFF", fontSize: 10, fontWeight: "700" }}>New</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "500",
                          color: "#334155",
                          fontVariant: ["tabular-nums"],
                        }}
                        numberOfLines={1}
                      >
                        {categoryDisplay(n.category)} • {formatNoticeDate(n.dateLabel)}
                      </Text>
                    </View>
                  </View>

                  <MaterialIcons name="chevron-right" size={22} color="#334155" />
                </Pressable>
              );
            })}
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
              padding: 16,
              alignItems: "center",
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: "600", color: "#334155" }}>
              No matching notices found.
            </Text>
          </LinearGradient>
        )}
      </View>
    );
  }

  // SCREEN 3: Notice Details (Stitch Gradient Design)
  if (subScreen === "details" && selectedNotice) {
    const isAcked = Boolean(acknowledgedIds[selectedNotice.id]);
    const formatDetailDate = (raw: string) => {
      const d = new Date(raw);
      if (Number.isNaN(d.getTime())) return raw.slice(0, 10);
      return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    };
    const categoryLabel =
      selectedNotice.category === "ANNOUNCEMENT"
        ? "Announcement"
        : selectedNotice.category === "CIRCULAR"
          ? "Circular"
          : "Event";
    const heroIcon: keyof typeof MaterialIcons.glyphMap =
      selectedNotice.title.toLowerCase().includes("sport")
        ? "emoji-events"
        : selectedNotice.category === "EVENT"
          ? "calendar-month"
          : selectedNotice.category === "CIRCULAR"
            ? "description"
            : "campaign";

    return (
      <View style={{ gap: 12 }}>
        {/* Contextual Header */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable
            onPress={() => setSubScreen("all")}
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
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>Notice Details</Text>
          <Pressable
            onPress={() =>
              void Share.share({
                message: `${selectedNotice.title} (${formatDetailDate(selectedNotice.dateLabel)})\n\n${selectedNotice.body}`,
              }).catch(() => {})
            }
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityLabel="Share notice"
          >
            <MaterialIcons name="more-vert" size={22} color="#FFFFFF" />
          </Pressable>
        </View>

        {/* Event / Notice Hero Banner */}
        <LinearGradient
          colors={STITCH_GRADIENTS.cta}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            borderRadius: 20,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.5)",
            padding: 16,
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
          }}
        >
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: "rgba(15, 12, 41, 0.3)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialIcons name={heroIcon} size={26} color={STITCH_COLORS.neonCyan} />
          </View>
          <Text style={{ fontSize: 18, fontWeight: "700", color: "#FFFFFF", textAlign: "center" }}>
            {selectedNotice.title}
          </Text>
          <Text style={{ fontSize: 12, fontWeight: "500", color: "rgba(255,255,255,0.9)", textAlign: "center" }}>
            {selectedNotice.senderName}
          </Text>
        </LinearGradient>

        {/* White Notice Content Card */}
        <View
          style={{
            borderRadius: 24,
            backgroundColor: "#FFFFFF",
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            padding: 16,
            gap: 12,
            boxShadow: "0px 10px 24px rgba(15, 12, 41, 0.25)",
          }}
        >
          <View style={styles.rowBetween}>
            <View
              style={{
                borderRadius: 999,
                backgroundColor: "#E9D5FF",
                paddingHorizontal: 10,
                paddingVertical: 3,
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: "700", color: "#3B0764" }}>{categoryLabel}</Text>
            </View>
            <Text style={{ fontSize: 12, fontWeight: "500", color: "#334155", fontVariant: ["tabular-nums"] }}>
              {formatDetailDate(selectedNotice.dateLabel)}
            </Text>
          </View>

          <Text style={{ fontSize: 16, fontWeight: "700", color: "#0F172A" }}>
            {selectedNotice.title}
          </Text>

          <Text style={{ fontSize: 14, lineHeight: 20, color: "#334155" }}>
            {selectedNotice.body}
          </Text>

          {/* Event / Notice Metadata Box */}
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ borderRadius: 16, padding: 12, gap: 8 }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <MaterialIcons name="calendar-today" size={18} color={STITCH_COLORS.gradientStart} />
              <Text style={{ width: 52, fontSize: 12, color: "#334155" }}>Date</Text>
              <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                {formatDetailDate(selectedNotice.dateLabel)}
              </Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <MaterialIcons name="person" size={18} color={STITCH_COLORS.gradientStart} />
              <Text style={{ width: 52, fontSize: 12, color: "#334155" }}>From</Text>
              <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", flex: 1 }}>
                {selectedNotice.senderName}
              </Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <MaterialIcons name="location-on" size={18} color={STITCH_COLORS.gradientStart} />
              <Text style={{ width: 52, fontSize: 12, color: "#334155" }}>Venue</Text>
              <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", flex: 1 }}>
                {selectedNotice.venue || "School Campus"}
              </Text>
            </View>
          </LinearGradient>
        </View>

        {/* Acknowledge CTA */}
        <Pressable
          onPress={() => void handleAcknowledge()}
          disabled={acknowledging || isAcked}
        >
          <LinearGradient
            colors={
              isAcked
                ? [STITCH_COLORS.emeraldAccent, "#10B981"]
                : STITCH_GRADIENTS.cta
            }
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
            {acknowledging ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <MaterialIcons name={isAcked ? "check-circle" : "check"} size={20} color="#FFFFFF" />
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#FFFFFF" }}>
                  {isAcked ? "Acknowledged" : "Acknowledge Notice"}
                </Text>
              </>
            )}
          </LinearGradient>
        </Pressable>
      </View>
    );
  }

  // SCREEN 4: Notifications Feed
  if (subScreen === "calendar") {
    const base = new Date();
    const view = new Date(base.getFullYear(), base.getMonth() + calMonthOffset, 1);
    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December",
    ];
    const year = view.getFullYear();
    const month = view.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < firstDay; i += 1) cells.push({ day: null, iso: null });
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({
        day: d,
        iso: `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
      });
    }
    const eventDates = new Set((data?.upcomingEvents ?? []).map((e) => e.startDate.slice(0, 10)));
    const examDates = new Set(
      (data?.publishedExamSchedules ?? []).map((e) => e.startDate.slice(0, 10)),
    );

    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← School Calendar</Text>
        </Pressable>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <View style={styles.rowBetween}>
            <Pressable onPress={() => setCalMonthOffset((m) => m - 1)} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>‹</Text>
            </Pressable>
            <Text style={[styles.sectionTitle, { color: textPrimary }]}>
              📅 {monthNames[month]} {year}
            </Text>
            <Pressable onPress={() => setCalMonthOffset((m) => m + 1)} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>›</Text>
            </Pressable>
          </View>

          <View style={{ flexDirection: "row" }}>
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <Text key={d} style={{ width: "14.28%", textAlign: "center", fontSize: 11, fontWeight: "700", color: textMuted }}>
                {d}
              </Text>
            ))}
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {cells.map((c, idx) => {
              if (!c.day || !c.iso) {
                return <View key={`e-${idx}`} style={{ width: "14.28%", height: 34 }} />;
              }
              const hasEvent = eventDates.has(c.iso);
              const hasExam = examDates.has(c.iso);
              return (
                <View
                  key={c.iso}
                  style={{
                    width: "14.28%",
                    height: 36,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 8,
                    backgroundColor: hasEvent
                      ? isDark
                        ? "#1E1B4B"
                        : "#EDE9FE"
                      : hasExam
                        ? isDark
                          ? "#4C0519"
                          : "#FFE4E6"
                        : "transparent",
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: "700", color: textPrimary }}>{c.day}</Text>
                </View>
              );
            })}
          </View>

          <View style={{ flexDirection: "row", justifyContent: "space-around", paddingTop: 6 }}>
            <Text style={[styles.itemSub, { color: textMuted }]}>🟣 Event</Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>🔴 Exam</Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>🟢 Holiday</Text>
          </View>
        </View>

        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>Upcoming Events</Text>
          <Pressable onPress={() => setSubScreen("events_holidays")}>
            <Text style={styles.linkText}>View All ›</Text>
          </Pressable>
        </View>
        {(data?.upcomingEvents ?? []).slice(0, 3).map((ev) => (
          <View key={ev.id} style={[styles.noticeRowCard, { backgroundColor: card, borderColor: border }]}>
            <View style={[styles.smallIconBox, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
              <Text style={{ fontSize: 18 }}>📅</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>{ev.title}</Text>
              <Text style={[styles.itemSub, { color: textMuted }]}>
                {ev.startDate.slice(0, 10)}{ev.venue ? ` · ${ev.venue}` : ""}
              </Text>
            </View>
          </View>
        ))}
      </View>
    );
  }

  if (subScreen === "events_holidays") {
    const calendarItems = [
      ...(data?.upcomingEvents ?? []).map((ev) => ({
        id: ev.id,
        title: ev.title,
        date: ev.startDate.slice(0, 10),
        kind: ev.eventType.toUpperCase().includes("HOLIDAY")
          ? ("HOLIDAY" as const)
          : ("EVENT" as const),
        meta: ev.venue || ev.eventType,
      })),
      ...(data?.publishedExamSchedules ?? []).map((ex) => ({
        id: ex.id,
        title: ex.title,
        date: `${ex.startDate.slice(0, 10)} → ${ex.endDate.slice(0, 10)}`,
        kind: "EXAM" as const,
        meta: "Examination Schedule",
      })),
    ];
    const visible =
      eventFilter === "ALL"
        ? calendarItems
        : calendarItems.filter((i) => i.kind === eventFilter);

    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Events &amp; Holidays</Text>
        </Pressable>

        <View style={styles.segmentRow}>
          {(
            [
              { id: "ALL", label: "All" },
              { id: "EVENT", label: "Events" },
              { id: "HOLIDAY", label: "Holidays" },
              { id: "EXAM", label: "Exams" },
            ] as const
          ).map((t) => {
            const active = eventFilter === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setEventFilter(t.id)}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: active ? "#6366F1" : subCard,
                    borderColor: active ? "#6366F1" : border,
                  },
                ]}
              >
                <Text style={{ fontSize: 11.5, fontWeight: "800", color: active ? "#FFFFFF" : textPrimary }}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {visible.length > 0 ? (
          visible.map((item) => (
            <View key={item.id} style={[styles.noticeRowCard, { backgroundColor: card, borderColor: border }]}>
              <View style={[styles.smallIconBox, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
                <Text style={{ fontSize: 18 }}>
                  {item.kind === "EXAM" ? "📝" : item.kind === "HOLIDAY" ? "🌴" : "🏆"}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>{item.title}</Text>
                <Text style={[styles.itemSub, { color: textMuted }]}>
                  {item.date} · {item.meta}
                </Text>
              </View>
            </View>
          ))
        ) : (
          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>
              No events or holidays in this category.
            </Text>
          </View>
        )}
      </View>
    );
  }

  if (subScreen === "notifications") {
    const list = notices.filter((n) =>
      notifTab === "ALL" ? true : notifTab === "UNREAD" ? !readIds[n.id] : Boolean(readIds[n.id]),
    );

    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    const yesterdayIso = yest.toISOString().slice(0, 10);

    const sections: Array<{ title: string; items: UnifiedNoticeItem[] }> = [
      { title: "Today", items: list.filter((n) => n.dateLabel === todayIso) },
      { title: "Yesterday", items: list.filter((n) => n.dateLabel === yesterdayIso) },
      {
        title: "Earlier",
        items: list.filter((n) => n.dateLabel !== todayIso && n.dateLabel !== yesterdayIso),
      },
    ].filter((s) => s.items.length > 0);

    const notifIconMeta = (n: UnifiedNoticeItem): {
      icon: keyof typeof MaterialIcons.glyphMap;
      color: string;
    } => {
      const t = n.title.toLowerCase();
      if (t.includes("fee") || t.includes("receipt")) return { icon: "receipt-long", color: STITCH_COLORS.skyAccent };
      if (t.includes("ptm") || t.includes("meeting") || t.includes("parent"))
        return { icon: "groups", color: STITCH_COLORS.gradientStart };
      if (t.includes("result") || t.includes("exam") || t.includes("grade"))
        return { icon: "star", color: STITCH_COLORS.amberAccent };
      if (t.includes("holiday") || t.includes("closed"))
        return { icon: "event-busy", color: STITCH_COLORS.gradientStart };
      if (n.category === "EVENT") return { icon: "calendar-month", color: STITCH_COLORS.skyAccent };
      return { icon: "notifications", color: STITCH_COLORS.gradientStart };
    };

    const formatShortDate = (raw: string) => {
      const d = new Date(raw);
      if (Number.isNaN(d.getTime())) return raw.slice(0, 10);
      return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
    };

    const markAllRead = () => {
      const next: Record<string, boolean> = { ...readIds };
      for (const n of notices) next[n.id] = true;
      setReadIds(next);
    };

    return (
      <View style={{ gap: 12 }}>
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
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>Notifications</Text>
          <Pressable
            onPress={markAllRead}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityLabel="Mark all notifications as read"
          >
            <MaterialIcons name="done-all" size={20} color="#FFFFFF" />
          </Pressable>
        </View>

        {/* 3-Tab Segmented Control */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ flexDirection: "row", borderRadius: 9999, padding: 4, gap: 4 }}
        >
          {(
            [
              { id: "ALL", label: "All" },
              { id: "UNREAD", label: `Unread (${unreadCount})` },
              { id: "READ", label: "Read" },
            ] as const
          ).map((t) => {
            const active = notifTab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setNotifTab(t.id)}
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
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </LinearGradient>

        {/* Grouped Notifications List */}
        {sections.length > 0 ? (
          sections.map((section) => (
            <View key={section.title} style={{ gap: 6 }}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF", paddingHorizontal: 4 }}>
                {section.title}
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
                {section.items.map((n, idx) => {
                  const meta = notifIconMeta(n);
                  const isUnread = !readIds[n.id];
                  return (
                    <Pressable
                      key={n.id}
                      onPress={() => openNotice(n)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 12,
                        flexDirection: "row",
                        alignItems: "flex-start",
                        justifyContent: "space-between",
                        gap: 10,
                        borderTopWidth: idx > 0 ? 1 : 0,
                        borderTopColor: "rgba(148, 163, 184, 0.4)",
                      }}
                    >
                      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, flex: 1, minWidth: 0 }}>
                        <View
                          style={{
                            width: 36,
                            height: 36,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <MaterialIcons name={meta.icon} size={24} color={meta.color} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                          <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                            {n.title}
                          </Text>
                          <Text style={{ fontSize: 12, color: "#334155" }} numberOfLines={2}>
                            {n.body}
                          </Text>
                        </View>
                      </View>

                      <View style={{ alignItems: "flex-end", gap: 4 }}>
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: "600",
                            color: "#334155",
                            fontVariant: ["tabular-nums"],
                          }}
                        >
                          {formatShortDate(n.dateLabel)}
                        </Text>
                        {isUnread ? (
                          <View
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: 4,
                              backgroundColor: STITCH_COLORS.gradientStart,
                            }}
                          />
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </LinearGradient>
            </View>
          ))
        ) : (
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
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: "600", color: "#334155" }}>
              No notifications in this tab.
            </Text>
          </LinearGradient>
        )}
      </View>
    );
  }

  // SCREEN 5: Announcements & Events (Stitch Gradient Design)
  const annItems = notices.filter((n) => n.category === annTab);
  const parseDateBadge = (raw: string) => {
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) {
      return { day: raw.slice(8, 10) || "—", month: raw.slice(5, 7) || "" };
    }
    return {
      day: String(d.getDate()).padStart(2, "0"),
      month: d.toLocaleDateString("en-GB", { month: "short" }),
    };
  };

  return (
    <View style={{ gap: 12 }}>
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
        <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>Announcements</Text>
        <View style={{ width: 38 }} />
      </View>

      {/* Glowing Gradient Announcements Hero Banner */}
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
        <MaterialIcons name="campaign" size={36} color={STITCH_COLORS.neonCyan} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.heroTitle}>School Announcements</Text>
          <Text style={styles.heroSub}>Important updates, circulars and events.</Text>
        </View>
      </LinearGradient>

      {/* 3-Tab Segmented Control */}
      <LinearGradient
        colors={STITCH_GRADIENTS.pastelCard}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={{ flexDirection: "row", borderRadius: 9999, padding: 4, gap: 4 }}
      >
        {(
          [
            { id: "ANNOUNCEMENT", label: "Announcements" },
            { id: "CIRCULAR", label: "Circulars" },
            { id: "EVENT", label: "Events" },
          ] as const
        ).map((t) => {
          const active = annTab === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => setAnnTab(t.id)}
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
                numberOfLines={1}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </LinearGradient>

      {/* Date-Badged Announcements List */}
      {annItems.length > 0 ? (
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
          {annItems.map((item, idx) => {
            const badge = parseDateBadge(item.dateLabel);
            return (
              <Pressable
                key={item.id}
                onPress={() => openNotice(item)}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 14,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  borderTopWidth: idx > 0 ? 1 : 0,
                  borderTopColor: "rgba(148, 163, 184, 0.4)",
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
                  <View
                    style={{
                      width: 48,
                      borderRadius: 12,
                      backgroundColor: "rgba(255, 255, 255, 0.75)",
                      paddingVertical: 6,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 16,
                        fontWeight: "700",
                        color: STITCH_COLORS.gradientStart,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {badge.day}
                    </Text>
                    <Text style={{ fontSize: 11, fontWeight: "600", color: "#334155" }}>
                      {badge.month}
                    </Text>
                  </View>

                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={{ fontSize: 12, color: "#334155" }} numberOfLines={1}>
                      {item.senderName}
                    </Text>
                  </View>
                </View>

                <MaterialIcons name="chevron-right" size={22} color="#334155" />
              </Pressable>
            );
          })}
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
            padding: 16,
            alignItems: "center",
          }}
        >
          <Text style={{ fontSize: 13, fontWeight: "600", color: "#334155" }}>
            No items in this category yet.
          </Text>
        </LinearGradient>
      )}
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
  heroTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "900" },
  heroSub: { color: "#E0E7FF", fontSize: 12, fontWeight: "600", marginTop: 2 },
  heroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  catGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  catTile: {
    width: "31%",
    flexGrow: 1,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: "center",
    gap: 8,
  },
  card: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 10 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 15, fontWeight: "800" },
  linkText: { fontSize: 12, fontWeight: "800", color: "#6366F1" },
  smallIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  itemTitle: { fontSize: 13.5, fontWeight: "700" },
  itemSub: { fontSize: 12, lineHeight: 17 },
  newBadge: {
    backgroundColor: "#E11D48",
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  kpiRow: { flexDirection: "row", gap: 8 },
  kpiBox: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    alignItems: "center",
    gap: 2,
  },
  kpiVal: { fontSize: 18, fontWeight: "900" },
  backRow: { paddingVertical: 4 },
  backText: { fontSize: 16, fontWeight: "800" },
  searchInput: { borderWidth: 1, borderRadius: 14, padding: 11, fontSize: 13.5 },
  segmentRow: { flexDirection: "row", gap: 8 },
  segmentBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 9,
    alignItems: "center",
  },
  noticeRowCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
  },
  primaryBtn: {
    borderRadius: 24,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#6366F1" },
  dateBox: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: "#EEF2FF",
    alignItems: "center",
    justifyContent: "center",
  },
});
