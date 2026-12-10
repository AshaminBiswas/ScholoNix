"use client";

import React from "react";
import { Calendar, Clock, MapPin } from "lucide-react";

const CARD =
  "rounded-2xl border border-[#D8DEEF]/90 bg-white/95 p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95";

export interface PortalEventItem {
  id: string;
  title: string;
  eventType: string;
  startDate: string;
  startTime?: string | null;
  endTime?: string | null;
  venue?: string | null;
  description?: string | null;
  classScope?: string | null;
}

export interface PortalTimetableSlotItem {
  id: string;
  dayOfWeek: string;
  periodNumber: number;
  startTime: string;
  endTime: string;
  subjectName: string;
  teacherName?: string | null;
  className?: string;
  sectionName?: string;
  roomNumber?: string | null;
}

export function PortalUpcomingEventsWidget({
  title = "Upcoming School Events",
  events,
}: {
  title?: string;
  events: PortalEventItem[];
}) {
  return (
    <section className={CARD}>
      <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
        <Calendar className="h-4 w-4 text-amber-600 dark:text-amber-400" />
        <span>{title}</span>
      </h2>
      {events.length === 0 ? (
        <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
          No upcoming events scheduled for your role at this time.
        </p>
      ) : (
        <div className="mt-4 space-y-2.5">
          {events.slice(0, 8).map((ev) => (
            <div
              key={ev.id}
              className="rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{ev.title}</p>
                <span className="rounded-full bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-bold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  {ev.eventType}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                <span>{new Date(ev.startDate).toLocaleDateString("en-IN")}</span>
                {ev.startTime && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {ev.startTime}
                    {ev.endTime ? ` – ${ev.endTime}` : ""}
                  </span>
                )}
                {ev.venue && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    {ev.venue}
                  </span>
                )}
              </div>
              {ev.description && (
                <p className="mt-1 text-[11px] text-[#475569] dark:text-[#94A3B8] line-clamp-2">
                  {ev.description}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function PortalTimetableWidget({
  title = "Published Weekly Timetable",
  slots,
  classSpanTwo = false,
}: {
  title?: string;
  slots: PortalTimetableSlotItem[];
  classSpanTwo?: boolean;
}) {
  return (
    <section className={`${CARD} ${classSpanTwo ? "lg:col-span-2" : ""}`}>
      <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
        <Clock className="h-4 w-4 text-[#7A38E5] dark:text-[#A992FF]" />
        <span>{title}</span>
      </h2>
      {slots.length === 0 ? (
        <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
          No published timetable periods available yet.
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {slots.map((slot) => (
            <div
              key={slot.id}
              className="rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] p-3 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-extrabold text-[#7A38E5] dark:text-[#C4B5FD]">
                  {slot.dayOfWeek} · Period {slot.periodNumber}
                </span>
                <span className="text-[10px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                  {slot.startTime}–{slot.endTime}
                </span>
              </div>
              <p className="mt-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {slot.subjectName}
              </p>
              <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                {slot.className && slot.sectionName
                  ? `${slot.className} - Sec ${slot.sectionName}`
                  : slot.teacherName || "Faculty"}
                {slot.roomNumber ? ` · Room ${slot.roomNumber}` : ""}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
