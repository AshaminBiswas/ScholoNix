import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { MobileParentDashboardData } from "@scholonix/mobile-shared";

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

  // SCREEN 1: Notices & Updates Hub
  if (subScreen === "hub") {
    const tiles: Array<{ label: string; icon: string; target: NoticeSubScreen; nextFilter?: NoticeFilter }> = [
      { label: "All Notices", icon: "📄", target: "all", nextFilter: "ALL" },
      { label: "Announcements", icon: "📣", target: "announcements" },
      { label: "Circulars", icon: "📋", target: "all", nextFilter: "CIRCULAR" },
      { label: "School Calendar", icon: "🗓️", target: "calendar" },
      { label: "Events & Holidays", icon: "🎉", target: "events_holidays" },
      { label: "Notifications", icon: "🔔", target: "notifications" },
    ];

    const latest = notices[0];

    return (
      <View style={{ gap: 14 }}>
        <View style={styles.heroCard}>
          <View style={styles.heroIconWrap}>
            <Text style={{ fontSize: 24 }}>📣</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Notices &amp; Updates</Text>
            <Text style={styles.heroSub}>
              View school notices, circulars, announcements and alerts.
            </Text>
          </View>
        </View>

        <View style={styles.catGrid}>
          {tiles.map((t) => (
            <Pressable
              key={t.label}
              onPress={() => {
                if (t.nextFilter) setFilter(t.nextFilter);
                setSubScreen(t.target);
              }}
              style={[styles.catTile, { backgroundColor: card, borderColor: border }]}
            >
              <View style={[styles.smallIconBox, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
                <Text style={{ fontSize: 20 }}>{t.icon}</Text>
              </View>
              <Text style={[styles.itemTitle, { color: textPrimary }]} numberOfLines={1}>
                {t.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {latest ? (
          <Pressable
            onPress={() => openNotice(latest)}
            style={[styles.card, { backgroundColor: card, borderColor: border }]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: textPrimary }]}>Latest Notice</Text>
              <View style={styles.newBadge}>
                <Text style={{ color: "#FFFFFF", fontSize: 10, fontWeight: "800" }}>New</Text>
              </View>
            </View>
            <Text style={[styles.itemTitle, { color: textPrimary }]}>{latest.title}</Text>
            <Text style={[styles.itemSub, { color: textMuted }]} numberOfLines={2}>
              {latest.body}
            </Text>
          </Pressable>
        ) : null}

        <View style={styles.kpiRow}>
          <View style={[styles.kpiBox, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.kpiVal, { color: "#E11D48" }]}>{unreadCount}</Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>Unread</Text>
          </View>
          <View style={[styles.kpiBox, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.kpiVal, { color: "#10B981" }]}>{ackCount}</Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>Acknowledged</Text>
          </View>
          <View style={[styles.kpiBox, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.kpiVal, { color: "#6366F1" }]}>{notices.length}</Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>Total</Text>
          </View>
        </View>
      </View>
    );
  }

  // SCREEN 2: All Notices
  if (subScreen === "all") {
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← All Notices</Text>
        </Pressable>

        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search notices, circulars, events..."
          placeholderTextColor={textMuted}
          style={[styles.searchInput, { color: textPrimary, borderColor: border, backgroundColor: card }]}
        />

        <View style={styles.segmentRow}>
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
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: active ? "#6366F1" : subCard,
                    borderColor: active ? "#6366F1" : border,
                  },
                ]}
              >
                <Text style={{ fontSize: 10.5, fontWeight: "800", color: active ? "#FFFFFF" : textPrimary }}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {filteredNotices.length > 0 ? (
          filteredNotices.map((n) => (
            <Pressable
              key={n.id}
              onPress={() => openNotice(n)}
              style={[styles.noticeRowCard, { backgroundColor: card, borderColor: border }]}
            >
              <View style={[styles.smallIconBox, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
                <Text style={{ fontSize: 18 }}>
                  {n.category === "EVENT" ? "📅" : n.category === "CIRCULAR" ? "📋" : "📣"}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: textPrimary }]} numberOfLines={1}>
                  {n.title}
                </Text>
                <Text style={[styles.itemSub, { color: textMuted }]}>
                  {n.category} · {n.dateLabel}
                </Text>
              </View>
              {!readIds[n.id] ? (
                <View style={styles.newBadge}>
                  <Text style={{ color: "#FFFFFF", fontSize: 9.5, fontWeight: "800" }}>New</Text>
                </View>
              ) : null}
              <Text style={{ fontSize: 18, color: textMuted }}>›</Text>
            </Pressable>
          ))
        ) : (
          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>No matching notices found.</Text>
          </View>
        )}
      </View>
    );
  }

  // SCREEN 3: Notice Details
  if (subScreen === "details" && selectedNotice) {
    const isAcked = Boolean(acknowledgedIds[selectedNotice.id]);
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("all")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Notice Details</Text>
        </Pressable>

        <View style={styles.heroCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroSub}>{selectedNotice.category}</Text>
            <Text style={styles.heroTitle}>{selectedNotice.title}</Text>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <View style={styles.rowBetween}>
            <Text style={styles.linkText}>{selectedNotice.senderName}</Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>{selectedNotice.dateLabel}</Text>
          </View>
          <Text style={[styles.itemSub, { color: textPrimary, fontSize: 13.5, lineHeight: 20 }]}>
            {selectedNotice.body}
          </Text>
          {selectedNotice.venue ? (
            <Text style={[styles.itemSub, { color: textMuted }]}>
              📍 Venue: {selectedNotice.venue}
            </Text>
          ) : null}
        </View>

        <Pressable
          onPress={() => void handleAcknowledge()}
          disabled={acknowledging || isAcked}
          style={[
            styles.primaryBtn,
            { backgroundColor: isAcked ? "#10B981" : "#6366F1" },
          ]}
        >
          {acknowledging ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>
              {isAcked ? "✓ Acknowledged" : "✓ Acknowledge Notice"}
            </Text>
          )}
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
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Notifications</Text>
        </Pressable>

        <View style={styles.segmentRow}>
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
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: active ? "#6366F1" : subCard,
                    borderColor: active ? "#6366F1" : border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: "800", color: active ? "#FFFFFF" : textPrimary }}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {list.length > 0 ? (
          list.map((n) => (
            <Pressable
              key={n.id}
              onPress={() => openNotice(n)}
              style={[styles.noticeRowCard, { backgroundColor: card, borderColor: border }]}
            >
              <View style={[styles.smallIconBox, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
                <Text style={{ fontSize: 18 }}>🔔</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: textPrimary }]} numberOfLines={1}>
                  {n.title}
                </Text>
                <Text style={[styles.itemSub, { color: textMuted }]} numberOfLines={1}>
                  {n.body}
                </Text>
              </View>
              {!readIds[n.id] ? <View style={styles.unreadDot} /> : null}
            </Pressable>
          ))
        ) : (
          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>No notifications in this tab.</Text>
          </View>
        )}
      </View>
    );
  }

  // SCREEN 5: Announcements & Events
  const annItems = notices.filter((n) => n.category === annTab);
  return (
    <View style={{ gap: 12 }}>
      <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
        <Text style={[styles.backText, { color: textPrimary }]}>← Announcements</Text>
      </Pressable>

      <View style={styles.heroCard}>
        <View style={styles.heroIconWrap}>
          <Text style={{ fontSize: 24 }}>📣</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>School Announcements</Text>
          <Text style={styles.heroSub}>Important updates, circulars and events.</Text>
        </View>
      </View>

      <View style={styles.segmentRow}>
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
              style={[
                styles.segmentBtn,
                {
                  backgroundColor: active ? "#6366F1" : subCard,
                  borderColor: active ? "#6366F1" : border,
                },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: "800", color: active ? "#FFFFFF" : textPrimary }}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {annItems.length > 0 ? (
        annItems.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => openNotice(item)}
            style={[styles.noticeRowCard, { backgroundColor: card, borderColor: border }]}
          >
            <View style={styles.dateBox}>
              <Text style={{ color: "#6366F1", fontSize: 11, fontWeight: "900" }}>
                {item.dateLabel.slice(5)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>{item.title}</Text>
              <Text style={[styles.itemSub, { color: textMuted }]}>{item.senderName}</Text>
            </View>
            <Text style={{ fontSize: 18, color: textMuted }}>›</Text>
          </Pressable>
        ))
      ) : (
        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.itemSub, { color: textMuted }]}>No items in this category yet.</Text>
        </View>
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
    padding: 18,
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
