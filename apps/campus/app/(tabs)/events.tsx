import React, { useMemo } from "react";
import { Platform, Share } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useIsFocused, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import type { PortalEventItem, PortalEventLiveUpdateItem } from "@scholonix/mobile-shared";
import { EventsView } from "@scholonix/mobile-ui";
import { useCampusPortalQuery } from "../../src/lib/use-campus-portal";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

interface RawSnapshotEvent {
  id: string;
  title: string;
  eventType?: string;
  categoryName?: string | null;
  startDate: string;
  endDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  venueName?: string | null;
  venue?: string | null;
  description?: string | null;
  classScope?: string | null;
  organizerName?: string | null;
  status?: string | null;
  isFeatured?: boolean;
}

interface RawSnapshotSchedule {
  id: string;
  eventId: string;
  eventTitle?: string;
  sessionTitle: string;
  scheduleDate: string;
  startTime: string;
  endTime: string;
  venueName?: string | null;
  coordinatorName?: string | null;
  status: string;
  notes?: string | null;
}

interface RawSnapshotParticipant {
  id: string;
  eventId: string;
  studentId?: string | null;
  attendanceStatus?: string | null;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function formatIcsDatePart(dateIso: string): string {
  const digits = dateIso.slice(0, 10).replace(/[^0-9]/g, "");
  return digits.length === 8 ? digits : new Date().toISOString().slice(0, 10).replace(/-/g, "");
}

function formatIcsTimePart(timeStr?: string | null): string | null {
  if (!timeStr) return null;
  const match = timeStr.match(/^(\d{1,2}):(\d{2})/);
  if (!match || !match[1] || !match[2]) return null;
  const hh = match[1].padStart(2, "0");
  const mm = match[2].padStart(2, "0");
  return `${hh}${mm}00`;
}

function buildEventIcs(event: PortalEventItem, schoolName?: string | null): string {
  const startDate = formatIcsDatePart(event.startDate);
  const endDate = formatIcsDatePart(event.endDate ?? event.startDate);
  const startTime = formatIcsTimePart(event.startTime);
  const endTime = formatIcsTimePart(event.endTime) ?? startTime;

  const dtStart = startTime ? `DTSTART:${startDate}T${startTime}` : `DTSTART;VALUE=DATE:${startDate}`;
  const dtEnd = endTime ? `DTEND:${endDate}T${endTime}` : `DTEND;VALUE=DATE:${endDate}`;
  const dtStamp = `${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`;

  const descriptionParts = [
    event.description,
    event.organizerName ? `Organizer: ${event.organizerName}` : null,
    event.classScope ? `Scope: ${event.classScope}` : null,
    schoolName ? `School: ${schoolName}` : null,
  ].filter(Boolean);

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ScholoNix//Campus Events//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${event.id}@scholonix.com`,
    `DTSTAMP:${dtStamp}`,
    dtStart,
    dtEnd,
    `SUMMARY:${escapeIcsText(event.title)}`,
    event.venue ? `LOCATION:${escapeIcsText(event.venue)}` : null,
    descriptionParts.length > 0
      ? `DESCRIPTION:${escapeIcsText(descriptionParts.join(" | "))}`
      : null,
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .filter((line): line is string => line !== null)
    .join("\r\n");
}

export default function CampusEventsScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const queryClient = useQueryClient();

  const user = useCampusSessionStore((s) => s.user);
  const school = useCampusSessionStore((s) => s.school);
  const locale = useCampusSessionStore((s) => s.locale);
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const setSelectedChildId = useCampusSessionStore((s) => s.setSelectedChildId);
  const getClient = useCampusSessionStore((s) => s.getClient);

  const portalQuery = useCampusPortalQuery();
  const eventsQuery = useQuery({
    queryKey: ["campus-events", school?.id ?? "default"],
    queryFn: () => getClient().getEvents(),
  });

  const res = portalQuery.data;
  const payload = res && res.role !== "TEACHER" ? res.payload : undefined;
  const isParent = res?.role === "PARENT";
  const selectedChild =
    res?.role === "PARENT"
      ? res.payload.selectedChild
      : res?.role === "STUDENT"
        ? res.payload.student
        : null;
  const childrenList =
    res?.role === "PARENT"
      ? res.payload.children.map((w) => ({
          studentId: w.studentId,
          studentName: w.studentName,
          grade: w.grade,
          section: w.section,
        }))
      : [];

  const guardianName =
    res?.role === "PARENT" && res.payload.guardian?.fullName
      ? res.payload.guardian.fullName
      : user?.name || selectedChild?.studentName || "Guardian";
  const roleLabel =
    activeRole === "STUDENT"
      ? t("common.student")
      : activeRole === "TEACHER"
        ? t("common.teacher")
        : t("dashboard.parentRole");

  const notifications = payload?.notifications ?? [];
  const unreadCount = notifications.filter((n) => !(n.read || n.isRead)).length;

  const { events, liveUpdates, participationCount } = useMemo(() => {
    const snapshot = (eventsQuery.data?.snapshot ?? {}) as {
      events?: RawSnapshotEvent[];
      schedules?: RawSnapshotSchedule[];
      participants?: RawSnapshotParticipant[];
    };

    const portalEvents: PortalEventItem[] =
      (payload && "upcomingEvents" in payload ? payload.upcomingEvents : undefined) ??
      (payload && "events" in payload ? payload.events : undefined) ??
      (res?.role === "TEACHER" && "upcomingEvents" in res.payload
        ? (res.payload as { upcomingEvents?: PortalEventItem[] }).upcomingEvents
        : undefined) ??
      [];

    const mergedMap = new Map<string, PortalEventItem>();
    for (const item of portalEvents) {
      mergedMap.set(item.id, item);
    }

    for (const raw of snapshot.events ?? []) {
      const existing = mergedMap.get(raw.id);
      mergedMap.set(raw.id, {
        id: raw.id,
        title: raw.title,
        eventType: raw.eventType ?? existing?.eventType ?? "SCHOOL_EVENT",
        categoryName: raw.categoryName ?? existing?.categoryName ?? null,
        startDate: raw.startDate,
        endDate: raw.endDate ?? existing?.endDate ?? raw.startDate,
        startTime: raw.startTime ?? existing?.startTime ?? null,
        endTime: raw.endTime ?? existing?.endTime ?? null,
        venue: raw.venueName ?? raw.venue ?? existing?.venue ?? null,
        description: raw.description ?? existing?.description ?? null,
        classScope: raw.classScope ?? existing?.classScope ?? null,
        organizerName: raw.organizerName ?? existing?.organizerName ?? null,
        status: raw.status ?? existing?.status ?? null,
        isFeatured: raw.isFeatured ?? existing?.isFeatured ?? false,
      });
    }

    const mappedUpdates: PortalEventLiveUpdateItem[] = (snapshot.schedules ?? []).map((sch) => ({
      id: sch.id,
      eventId: sch.eventId,
      eventTitle: sch.eventTitle,
      sessionTitle: sch.sessionTitle,
      scheduleDate: sch.scheduleDate,
      startTime: sch.startTime,
      endTime: sch.endTime,
      venueName: sch.venueName ?? null,
      coordinatorName: sch.coordinatorName ?? null,
      status: sch.status,
      notes: sch.notes ?? null,
    }));

    const participants = snapshot.participants ?? [];
    const activeStudentId = selectedChild?.id ?? selectedChildId ?? null;
    const count = activeStudentId
      ? participants.filter(
          (p) => p.studentId === activeStudentId && p.attendanceStatus !== "ABSENT",
        ).length
      : participants.filter((p) => p.attendanceStatus !== "ABSENT").length;

    return {
      events: Array.from(mergedMap.values()),
      liveUpdates: mappedUpdates,
      participationCount: count,
    };
  }, [eventsQuery.data?.snapshot, payload, res, selectedChild?.id, selectedChildId]);

  const handleAddToCalendar = async (event: PortalEventItem) => {
    const icsContent = buildEventIcs(event, school?.name);
    const filename = `${event.title.slice(0, 32).replace(/[^a-zA-Z0-9._-]+/g, "_") || "school_event"}.ics`;

    if (Platform.OS === "web" && typeof document !== "undefined") {
      const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      return;
    }

    try {
      const file = new File(Paths.cache, filename);
      if (!file.exists) {
        file.create({ intermediates: true, overwrite: true });
      }
      file.writeSync(icsContent);
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(file.uri, {
          mimeType: "text/calendar",
          dialogTitle: event.title,
          UTI: "com.apple.ical.ics",
        });
        return;
      }
    } catch {
      // Fall back to Share summary if native file sharing is unavailable
    }

    await Share.share({
      title: event.title,
      message: `${event.title} (${String(event.startDate).slice(0, 10)}${event.venue ? ` @ ${event.venue}` : ""})`,
    });
  };

  const handleRefresh = () => {
    void portalQuery.refetch();
    void queryClient.invalidateQueries({ queryKey: ["campus-events"] });
    void eventsQuery.refetch();
  };

  const combinedError =
    eventsQuery.isError && eventsQuery.error instanceof Error
      ? eventsQuery.error.message
      : portalQuery.isError && portalQuery.error instanceof Error
        ? portalQuery.error.message
        : eventsQuery.isError || portalQuery.isError
          ? t("common.retry")
          : null;

  return (
    <EventsView
      mode={mode}
      locale={locale}
      guardianName={guardianName}
      roleLabel={roleLabel}
      unreadCount={unreadCount}
      selectedChild={selectedChild}
      childrenList={childrenList}
      selectedChildId={selectedChildId}
      events={events}
      liveUpdates={liveUpdates}
      participationCount={participationCount}
      loading={
        (portalQuery.isLoading && !portalQuery.data) ||
        (eventsQuery.isLoading && !eventsQuery.data && events.length === 0)
      }
      refreshing={portalQuery.isRefetching || eventsQuery.isRefetching}
      errorMessage={combinedError}
      onRefresh={handleRefresh}
      onSelectChild={isParent ? (id) => setSelectedChildId(id) : undefined}
      onAddToCalendar={handleAddToCalendar}
      onOpenNotifications={() => router.push("/notifications")}
      onOpenMenu={() => router.push("/(tabs)")}
      onBack={() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace("/(tabs)");
        }
      }}
      isFocused={isFocused}
    />
  );
}
