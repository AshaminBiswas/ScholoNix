"use client";

import React, { useState } from "react";
import { AlertTriangle, Clock, Loader2, MapPin, Route as RouteIcon } from "lucide-react";
import type { BusTripRecord, LiveBusWorkspaceSnapshot } from "@/modules/transport/live-gps-types";

const CARD =
  "rounded-2xl border border-[#E8ECF4] bg-white/95 p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95";
const SUBTLE =
  "rounded-xl border border-[#EDF1F7] bg-[#F8FAFC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]";

interface BreadcrumbPoint {
  id: string;
  lat: number;
  lng: number;
  speedKmh: number | null;
  heading: number | null;
  accuracyM: number | null;
  recordedAt: string;
}

export function AdminTripHistoryPanel({
  liveSnapshot,
}: {
  liveSnapshot: LiveBusWorkspaceSnapshot | null;
}) {
  const [selectedTrip, setSelectedTrip] = useState<BusTripRecord | null>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbPoint[]>([]);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  const trips: BusTripRecord[] = [
    ...(liveSnapshot?.activeTrips ?? []),
    ...(liveSnapshot?.recentTrips ?? []),
  ];

  async function inspectTripRoute(trip: BusTripRecord) {
    setSelectedTrip(trip);
    setLoadingRoute(true);
    setRouteError(null);
    try {
      const res = await fetch(
        `/api/school/transport/live?historyTripId=${encodeURIComponent(trip.id)}`,
      );
      const json = (await res.json()) as {
        success?: boolean;
        breadcrumbs?: BreadcrumbPoint[];
        error?: { message?: string };
      };
      if (!res.ok) {
        throw new Error(json.error?.message || "Unable to load trip GPS breadcrumbs.");
      }
      setBreadcrumbs(json.breadcrumbs ?? []);
    } catch (err) {
      setRouteError(err instanceof Error ? err.message : "Failed to load recorded route.");
      setBreadcrumbs([]);
    } finally {
      setLoadingRoute(false);
    }
  }

  return (
    <div className={`${CARD} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <RouteIcon className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <span>GPS Trip History &amp; Recorded Routes ({trips.length})</span>
          </h3>
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Inspect completed &amp; recent bus trips, start/end timestamps, SOS/delay alerts, and recorded GPS breadcrumbs.
          </p>
        </div>
      </div>

      {trips.length === 0 ? (
        <div className={SUBTLE}>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            No GPS bus trips have been recorded yet for this school.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-7 max-h-80 overflow-y-auto pr-1">
            {trips.map((trip) => {
              const isSelected = selectedTrip?.id === trip.id;
              return (
                <div
                  key={trip.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 ${
                    isSelected
                      ? "border-[#7A38E5] bg-violet-50/70 dark:border-[#29D8F5] dark:bg-violet-950/30"
                      : "border-[#EDF1F7] bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#0B1222]"
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {trip.routeName || trip.routeId}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          trip.status === "SOS_ALERT"
                            ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                            : trip.status === "IN_PROGRESS"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                        }`}
                      >
                        {trip.status}
                      </span>
                    </div>
                    <p className="flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      <Clock className="h-3 w-3" />
                      Start: {new Date(trip.startedAt).toLocaleString()}
                      {trip.endedAt ? ` · End: ${new Date(trip.endedAt).toLocaleTimeString()}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void inspectTripRoute(trip)}
                    className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-1.5 text-[11px] font-bold text-white"
                  >
                    Inspect Route
                  </button>
                </div>
              );
            })}
          </div>

          <div className={`${SUBTLE} lg:col-span-5 space-y-2.5`}>
            <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Recorded GPS Breadcrumbs
            </h4>
            {loadingRoute ? (
              <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Loading recorded GPS history...</span>
              </div>
            ) : routeError ? (
              <div className="flex items-center gap-2 text-xs text-rose-600 dark:text-rose-400">
                <AlertTriangle className="h-4 w-4" />
                <span>{routeError}</span>
              </div>
            ) : !selectedTrip ? (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Select any trip and click &ldquo;Inspect Route&rdquo; to view its recorded GPS path.
              </p>
            ) : breadcrumbs.length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                No GPS breadcrumbs stored for this trip within the active retention window.
              </p>
            ) : (
              <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1 text-[11px]">
                {breadcrumbs.slice(0, 40).map((pt) => (
                  <div
                    key={pt.id}
                    className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 dark:border-[#1E293B] dark:bg-[#0F172A]"
                  >
                    <span className="flex items-center gap-1 font-mono font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                      <MapPin className="h-3 w-3 text-[#7A38E5] dark:text-[#29D8F5]" />
                      {pt.lat.toFixed(4)}, {pt.lng.toFixed(4)}
                    </span>
                    <span className="text-[#64748B] dark:text-[#94A3B8]">
                      {pt.speedKmh != null ? `${Math.round(pt.speedKmh)} km/h · ` : ""}
                      {new Date(pt.recordedAt).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
