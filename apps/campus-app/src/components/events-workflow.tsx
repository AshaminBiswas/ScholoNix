import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import type { MobileSessionPayload } from "@scholonix/mobile-shared";
import { API_BASE_URL } from "../services/api-client";
import {
  getStitchPalette,
  STITCH_COLORS,
  STITCH_GRADIENTS,
} from "../theme/stitch-theme";

interface MobileEventItem {
  id: string;
  title: string;
  categoryName: string;
  startDate: string;
  endDate: string;
  venueName: string | null;
  status: string;
  registeredParticipantsCount?: number;
}

interface MobileParticipantItem {
  id: string;
  eventId: string;
  eventTitle?: string;
  participantName: string;
  role: "STUDENT" | "TEACHER" | "PARENT" | "STAFF" | "GUEST";
  className: string | null;
  houseOrTeam: string | null;
  attendanceStatus: "REGISTERED" | "CONFIRMED" | "PRESENT" | "ABSENT";
}

interface MobileCompetitionItem {
  id: string;
  eventId: string | null;
  eventTitle?: string | null;
  name: string;
  competitionType: "INDIVIDUAL" | "TEAM" | "INTER_HOUSE" | "INTER_CLASS";
  status: string;
}

interface MobileWinnerItem {
  id: string;
  eventId: string;
  eventTitle?: string;
  competitionId: string | null;
  competitionName?: string | null;
  winnerName: string;
  className: string | null;
  houseOrTeam: string | null;
  position: "1ST" | "2ND" | "3RD" | "SPECIAL";
  awardTitle: string | null;
  scorePoints: number;
  isPublished: boolean;
}

interface MobileVolunteerItem {
  id: string;
  eventId: string;
  eventTitle?: string;
  volunteerName: string;
  role: "TEACHER" | "PARENT" | "STUDENT" | "STAFF";
  dutyTitle: string;
  shiftTime: string | null;
  status: "ASSIGNED" | "CHECKED_IN" | "COMPLETED";
}

interface MobileEventsSnapshot {
  academicYear: string;
  events: MobileEventItem[];
  participants: MobileParticipantItem[];
  competitions: MobileCompetitionItem[];
  winners: MobileWinnerItem[];
  volunteers: MobileVolunteerItem[];
}

type TeacherEventsTab = "events" | "contests" | "participants" | "volunteers";
type ParentEventsTab = "winners" | "events";

export function EventsWorkflowView({
  isDark,
  session,
}: {
  isDark: boolean;
  session: MobileSessionPayload;
}) {
  const activeUserRole = (session.user.activeRole || session.user.role || "").toUpperCase();
  const isTeacher =
    activeUserRole === "TEACHER" ||
    activeUserRole === "ADMIN" ||
    activeUserRole === "SCHOOL_ADMIN";
  const stitch = getStitchPalette(isDark);
  const card = stitch.surfaceContainerLowest;
  const border = isDark ? stitch.border : "rgba(109, 40, 217, 0.16)";
  const textPrimary = stitch.textPrimary;
  const textMuted = stitch.textMuted;

  const [teacherTab, setTeacherTab] = useState<TeacherEventsTab>("events");
  const [parentTab, setParentTab] = useState<ParentEventsTab>("winners");
  const [snapshot, setSnapshot] = useState<MobileEventsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  // Teacher Forms
  const [selectedEventId, setSelectedEventId] = useState("");
  const [partName, setPartName] = useState("");
  const [partClass, setPartClass] = useState("");
  const [contestName, setContestName] = useState("");
  const [winnerName, setWinnerName] = useState("");
  const [winnerClass, setWinnerClass] = useState("");
  const [winnerPosition, setWinnerPosition] = useState<"1ST" | "2ND" | "3RD" | "SPECIAL">("1ST");
  const [volunteerName, setVolunteerName] = useState("");
  const [volunteerDuty, setVolunteerDuty] = useState("");

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/mobile/events`, {
        headers: {
          Authorization: `Bearer ${session.token}`,
        },
      });
      const json = await res.json();
      if (res.ok && json?.snapshot) {
        const snap = json.snapshot as MobileEventsSnapshot;
        setSnapshot(snap);
        if (!selectedEventId && snap.events[0]?.id) {
          setSelectedEventId(snap.events[0].id);
        }
      }
    } catch {
      setBannerMsg("Unable to load school events right now.");
    } finally {
      setLoading(false);
    }
  }, [session.token, selectedEventId]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const mutateMobile = async (payload: Record<string, unknown>, okText: string) => {
    if (!isTeacher) return;
    setBusy(true);
    setBannerMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/mobile/events`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json?.snapshot) {
        setBannerMsg(json?.error?.message || "Action failed.");
        return;
      }
      setSnapshot(json.snapshot as MobileEventsSnapshot);
      setBannerMsg(okText);
    } catch {
      setBannerMsg("Network error while saving.");
    } finally {
      setBusy(false);
    }
  };

  const activeEventId = selectedEventId || snapshot?.events[0]?.id || "";
  const events = snapshot?.events ?? [];
  const competitions = snapshot?.competitions ?? [];
  const winners = snapshot?.winners ?? [];
  const participants = snapshot?.participants ?? [];
  const volunteers = snapshot?.volunteers ?? [];

  if (loading && !snapshot) {
    return (
      <View style={{ paddingVertical: 32, alignItems: "center", gap: 8 }}>
        <ActivityIndicator size="small" color={STITCH_COLORS.gradientStart} />
        <Text style={{ fontSize: 12, color: textMuted }}>Loading School Events…</Text>
      </View>
    );
  }

  return (
    <View style={{ gap: 14 }}>
      {/* Hero Banner */}
      <LinearGradient
        colors={STITCH_GRADIENTS.hero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCard}
      >
        <View style={styles.heroRow}>
          <View style={styles.heroIcon}>
            <MaterialIcons name="emoji-events" size={22} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>
              {isTeacher ? "Event Management" : "Events & Winners"}
            </Text>
            <Text style={styles.heroSub}>
              {isTeacher
                ? "Register participants, create contests, assign volunteers & publish winners"
                : "View school events and published competition winners"}
            </Text>
          </View>
        </View>
      </LinearGradient>

      {bannerMsg && (
        <View style={[styles.banner, { backgroundColor: card, borderColor: border }]}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: textPrimary }}>{bannerMsg}</Text>
        </View>
      )}

      {/* Role-Scoped Tab Bar */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {isTeacher
          ? (
              [
                { id: "events", label: `Events (${events.length})` },
                { id: "contests", label: `Contests & Winners (${winners.length})` },
                { id: "participants", label: `Participants (${participants.length})` },
                { id: "volunteers", label: `Volunteers (${volunteers.length})` },
              ] as const
            ).map((tab) => {
              const active = teacherTab === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setTeacherTab(tab.id)}
                  style={[
                    styles.tabPill,
                    {
                      backgroundColor: active ? STITCH_COLORS.gradientStart : card,
                      borderColor: active ? STITCH_COLORS.gradientStart : border,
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
            })
          : (
              [
                { id: "winners", label: `Winners (${winners.length})` },
                { id: "events", label: `Events (${events.length})` },
              ] as const
            ).map((tab) => {
              const active = parentTab === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setParentTab(tab.id)}
                  style={[
                    styles.tabPill,
                    {
                      backgroundColor: active ? STITCH_COLORS.gradientStart : card,
                      borderColor: active ? STITCH_COLORS.gradientStart : border,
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
      </ScrollView>

      {/* PARENT VIEW: WINNERS PODIUM (READ-ONLY) */}
      {!isTeacher && parentTab === "winners" && (
        <View style={{ gap: 10 }}>
          {winners.length === 0 ? (
            <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
              <Text style={{ fontSize: 12, color: textMuted, textAlign: "center" }}>
                No winners published yet. Check back after school contests conclude!
              </Text>
            </View>
          ) : (
            winners.map((w) => (
              <View
                key={w.id}
                style={[styles.card, { backgroundColor: card, borderColor: border }]}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <View style={styles.positionBadge}>
                    <Text style={{ fontSize: 11, fontWeight: "900", color: "#B45309" }}>
                      {w.position} PLACE
                    </Text>
                  </View>
                  {w.scorePoints > 0 && (
                    <Text style={{ fontSize: 11, fontWeight: "700", color: STITCH_COLORS.gradientStart }}>
                      {w.scorePoints} pts
                    </Text>
                  )}
                </View>
                <Text style={{ fontSize: 15, fontWeight: "800", color: textPrimary, marginTop: 6 }}>
                  {w.winnerName}
                </Text>
                <Text style={{ fontSize: 12, color: textMuted, marginTop: 2 }}>
                  {w.competitionName || w.eventTitle || "School Event"}
                  {w.className ? ` · ${w.className}` : ""}
                  {w.houseOrTeam ? ` · ${w.houseOrTeam}` : ""}
                </Text>
              </View>
            ))
          )}
        </View>
      )}

      {/* EVENTS LIST (BOTH TEACHER & PARENT) */}
      {((isTeacher && teacherTab === "events") || (!isTeacher && parentTab === "events")) && (
        <View style={{ gap: 10 }}>
          {events.length === 0 ? (
            <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
              <Text style={{ fontSize: 12, color: textMuted, textAlign: "center" }}>
                No school events scheduled yet.
              </Text>
            </View>
          ) : (
            events.map((ev) => (
              <View
                key={ev.id}
                style={[styles.card, { backgroundColor: card, borderColor: border }]}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={{ fontSize: 14, fontWeight: "800", color: textPrimary, flex: 1 }}>
                    {ev.title}
                  </Text>
                  <Text style={{ fontSize: 10, fontWeight: "800", color: STITCH_COLORS.gradientStart }}>
                    {ev.status}
                  </Text>
                </View>
                <Text style={{ fontSize: 12, color: textMuted, marginTop: 4 }}>
                  {ev.startDate}
                  {ev.venueName ? ` · ${ev.venueName}` : ""}
                </Text>
              </View>
            ))
          )}
        </View>
      )}

      {/* TEACHER: CONTESTS & WINNERS MANAGEMENT */}
      {isTeacher && teacherTab === "contests" && (
        <View style={{ gap: 12 }}>
          <View style={[styles.card, { backgroundColor: card, borderColor: border, gap: 8 }]}>
            <Text style={{ fontSize: 13, fontWeight: "800", color: textPrimary }}>
              Create Contest
            </Text>
            <TextInput
              value={contestName}
              onChangeText={setContestName}
              placeholder="Contest name (e.g. 100m Sprint)"
              placeholderTextColor={textMuted}
              style={[styles.input, { borderColor: border, color: textPrimary }]}
            />
            <Pressable
              disabled={busy || !contestName.trim()}
              onPress={() => {
                void mutateMobile(
                  {
                    action: "UPSERT_COMPETITION",
                    eventId: activeEventId || null,
                    name: contestName.trim(),
                    competitionType: "INDIVIDUAL",
                    status: "UPCOMING",
                  },
                  `Created contest "${contestName.trim()}".`,
                );
                setContestName("");
              }}
              style={[styles.primaryBtn, { opacity: busy || !contestName.trim() ? 0.5 : 1 }]}
            >
              <Text style={styles.primaryBtnText}>Create Contest</Text>
            </Pressable>
          </View>

          <View style={[styles.card, { backgroundColor: card, borderColor: border, gap: 8 }]}>
            <Text style={{ fontSize: 13, fontWeight: "800", color: textPrimary }}>
              Declare &amp; Publish Winner
            </Text>
            <TextInput
              value={winnerName}
              onChangeText={setWinnerName}
              placeholder="Winner full name"
              placeholderTextColor={textMuted}
              style={[styles.input, { borderColor: border, color: textPrimary }]}
            />
            <TextInput
              value={winnerClass}
              onChangeText={setWinnerClass}
              placeholder="Class (e.g. V-A)"
              placeholderTextColor={textMuted}
              style={[styles.input, { borderColor: border, color: textPrimary }]}
            />
            <View style={{ flexDirection: "row", gap: 6 }}>
              {(["1ST", "2ND", "3RD", "SPECIAL"] as const).map((pos) => (
                <Pressable
                  key={pos}
                  onPress={() => setWinnerPosition(pos)}
                  style={[
                    styles.smallPill,
                    {
                      backgroundColor: winnerPosition === pos ? STITCH_COLORS.gradientStart : "transparent",
                      borderColor: winnerPosition === pos ? STITCH_COLORS.gradientStart : border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "800",
                      color: winnerPosition === pos ? "#FFFFFF" : textPrimary,
                    }}
                  >
                    {pos}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              disabled={busy || !activeEventId || !winnerName.trim()}
              onPress={() => {
                void mutateMobile(
                  {
                    action: "UPSERT_WINNER",
                    eventId: activeEventId,
                    competitionId: competitions[0]?.id ?? null,
                    winnerName: winnerName.trim(),
                    className: winnerClass.trim() || null,
                    position: winnerPosition,
                    isPublished: true,
                  },
                  `Published ${winnerPosition} winner "${winnerName.trim()}".`,
                );
                setWinnerName("");
                setWinnerClass("");
              }}
              style={[
                styles.primaryBtn,
                { opacity: busy || !activeEventId || !winnerName.trim() ? 0.5 : 1 },
              ]}
            >
              <Text style={styles.primaryBtnText}>Publish Winner</Text>
            </Pressable>
          </View>

          {winners.map((w) => (
            <View key={w.id} style={[styles.card, { backgroundColor: card, borderColor: border }]}>
              <Text style={{ fontSize: 13, fontWeight: "800", color: textPrimary }}>
                {w.position} · {w.winnerName}
              </Text>
              <Text style={{ fontSize: 11, color: textMuted }}>
                {w.isPublished ? "Published to Parents" : "Draft"}
                {w.className ? ` · ${w.className}` : ""}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* TEACHER: PARTICIPANTS REGISTRATION */}
      {isTeacher && teacherTab === "participants" && (
        <View style={{ gap: 12 }}>
          <View style={[styles.card, { backgroundColor: card, borderColor: border, gap: 8 }]}>
            <Text style={{ fontSize: 13, fontWeight: "800", color: textPrimary }}>
              Register Participant
            </Text>
            <TextInput
              value={partName}
              onChangeText={setPartName}
              placeholder="Participant name"
              placeholderTextColor={textMuted}
              style={[styles.input, { borderColor: border, color: textPrimary }]}
            />
            <TextInput
              value={partClass}
              onChangeText={setPartClass}
              placeholder="Class (e.g. V-A)"
              placeholderTextColor={textMuted}
              style={[styles.input, { borderColor: border, color: textPrimary }]}
            />
            <Pressable
              disabled={busy || !activeEventId || !partName.trim()}
              onPress={() => {
                void mutateMobile(
                  {
                    action: "UPSERT_PARTICIPANT",
                    eventId: activeEventId,
                    participantName: partName.trim(),
                    role: "STUDENT",
                    className: partClass.trim() || null,
                    attendanceStatus: "REGISTERED",
                  },
                  `Registered "${partName.trim()}".`,
                );
                setPartName("");
                setPartClass("");
              }}
              style={[
                styles.primaryBtn,
                { opacity: busy || !activeEventId || !partName.trim() ? 0.5 : 1 },
              ]}
            >
              <Text style={styles.primaryBtnText}>Register Participant</Text>
            </Pressable>
          </View>

          {participants.map((p) => (
            <View key={p.id} style={[styles.card, { backgroundColor: card, borderColor: border }]}>
              <Text style={{ fontSize: 13, fontWeight: "800", color: textPrimary }}>
                {p.participantName}
              </Text>
              <Text style={{ fontSize: 11, color: textMuted }}>
                {p.role} · {p.attendanceStatus}
                {p.className ? ` · ${p.className}` : ""}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* TEACHER: VOLUNTEER MANAGEMENT */}
      {isTeacher && teacherTab === "volunteers" && (
        <View style={{ gap: 12 }}>
          <View style={[styles.card, { backgroundColor: card, borderColor: border, gap: 8 }]}>
            <Text style={{ fontSize: 13, fontWeight: "800", color: textPrimary }}>
              Assign Volunteer
            </Text>
            <TextInput
              value={volunteerName}
              onChangeText={setVolunteerName}
              placeholder="Volunteer name"
              placeholderTextColor={textMuted}
              style={[styles.input, { borderColor: border, color: textPrimary }]}
            />
            <TextInput
              value={volunteerDuty}
              onChangeText={setVolunteerDuty}
              placeholder="Duty (e.g. Stage Lead)"
              placeholderTextColor={textMuted}
              style={[styles.input, { borderColor: border, color: textPrimary }]}
            />
            <Pressable
              disabled={busy || !activeEventId || !volunteerName.trim() || !volunteerDuty.trim()}
              onPress={() => {
                void mutateMobile(
                  {
                    action: "UPSERT_VOLUNTEER",
                    eventId: activeEventId,
                    volunteerName: volunteerName.trim(),
                    role: "TEACHER",
                    dutyTitle: volunteerDuty.trim(),
                    status: "ASSIGNED",
                  },
                  `Assigned volunteer "${volunteerName.trim()}".`,
                );
                setVolunteerName("");
                setVolunteerDuty("");
              }}
              style={[
                styles.primaryBtn,
                {
                  opacity:
                    busy || !activeEventId || !volunteerName.trim() || !volunteerDuty.trim()
                      ? 0.5
                      : 1,
                },
              ]}
            >
              <Text style={styles.primaryBtnText}>Assign Volunteer</Text>
            </Pressable>
          </View>

          {volunteers.map((v) => (
            <View key={v.id} style={[styles.card, { backgroundColor: card, borderColor: border }]}>
              <Text style={{ fontSize: 13, fontWeight: "800", color: textPrimary }}>
                {v.volunteerName} · {v.dutyTitle}
              </Text>
              <Text style={{ fontSize: 11, color: textMuted }}>
                {v.role} · {v.status}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    borderRadius: 18,
    padding: 16,
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  heroIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: {
    fontSize: 17,
    fontWeight: "900",
    color: "#FFFFFF",
  },
  heroSub: {
    fontSize: 11.5,
    fontWeight: "600",
    color: "rgba(255,255,255,0.88)",
    marginTop: 2,
  },
  banner: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  tabPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  smallPill: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  positionBadge: {
    borderRadius: 999,
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 12,
    fontWeight: "600",
  },
  primaryBtn: {
    borderRadius: 10,
    backgroundColor: "#6D28D9",
    paddingVertical: 10,
    alignItems: "center",
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
});
