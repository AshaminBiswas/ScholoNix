"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Clock, Loader2, MapPin, Pause, Play, Route as RouteIcon } from "lucide-react";
import { BaseMap } from "@/features/maps/components/BaseMap";
import type { MapRouteGeometry, MapVehicleMarker } from "@/features/maps/types/map.types";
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
  accuracyM?: number | null;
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
  const [playIdx, setPlayIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const trips: BusTripRecord[] = [
    ...(liveSnapshot?.activeTrips ?? []),
    ...(liveSnapshot?.recentTrips ?? []),
  ];

  useEffect(() => {
    if (!isPlaying || breadcrumbs.length <= 1) return;
    const id = setInterval(() => {
      setPlayIdx((curr) => {
        if (curr >= breadcrumbs.length - 1) {
          setIsPlaying(false);
          return curr;
        }
        return curr + 1;
      });
    }, 600);
    return () => clearInterval(id);
  }, [isPlaying, breadcrumbs.length]);

  async function inspectTripRoute(trip: BusTripRecord) {
    setSelectedTrip(trip);
    setLoadingRoute(true);
    setRouteError(null);
    setIsPlaying(false);
    setPlayIdx(0);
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

  const playbackGeometry: MapRouteGeometry | null = useMemo(() => {
    if (breadcrumbs.length < 2) return null;
    return {
      coordinates: breadcrumbs.map((b) => [b.lng, b.lat]),
      distanceMeters: 0,
      durationSeconds: 0,
      isTrafficAware: false,
      provider: "osrm",
    };
  }, [breadcrumbs]);

  const currentPoint = breadcrumbs[Math.min(playIdx, Math.max(0, breadcrumbs.length - 1))] ?? null;

  const playbackVehicles: MapVehicleMarker[] = useMemo(() => {
    if (!selectedTrip || !currentPoint) return [];
    return [
      {
        id: `${selectedTrip.vehicleId}-playback`,
        registrationNumber: selectedTrip.vehicleCode || selectedTrip.routeName,
        label: selectedTrip.routeName,
        lat: currentPoint.lat,
        lng: currentPoint.lng,
        heading: currentPoint.heading,
        speedKmh: currentPoint.speedKmh,
        accuracyM: currentPoint.accuracyM ?? null,
        status: selectedTrip.status === "COMPLETED" ? "COMPLETED" : "MOVING",
        lastUpdateIso: currentPoint.recordedAt,
      },
    ];
  }, [selectedTrip, currentPoint]);

  return (
    <div className={`${CARD} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <RouteIcon className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <span>GPS Trip History &amp; Route Playback ({trips.length})</span>
          </h3>
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Inspect completed &amp; recent bus trips, start/end timestamps, SOS/delay alerts, and replay recorded GPS routes on MapLibre.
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
          <div className="max-h-96 space-y-2 overflow-y-auto pr-1 lg:col-span-5">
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
                    Replay Route
                  </button>
                </div>
              );
            })}
          </div>

          <div className={`${SUBTLE} space-y-3 lg:col-span-7`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Recorded GPS Playback &amp; Breadcrumbs
              </h4>
              {breadcrumbs.length > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (playIdx >= breadcrumbs.length - 1) setPlayIdx(0);
                      setIsPlaying((p) => !p);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#6D28D9] px-2.5 py-1 text-[11px] font-bold text-white"
                  >
                    {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    {isPlaying ? "Pause" : "Play"}
                  </button>
                  <span className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                    {playIdx + 1}/{breadcrumbs.length}
                  </span>
                </div>
              )}
            </div>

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
                Select any trip and click &ldquo;Replay Route&rdquo; to inspect and play back its recorded GPS breadcrumbs on the map.
              </p>
            ) : breadcrumbs.length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                No GPS breadcrumbs stored for this trip within the active retention window.
              </p>
            ) : (
              <>
                <BaseMap
                  vehicles={playbackVehicles}
                  routeGeometry={playbackGeometry}
                  selectedVehicleId={playbackVehicles[0]?.id ?? null}
                  heightClassName="h-[240px]"
                  emptyMessage="Awaiting breadcrumbs..."
                />

                {breadcrumbs.length > 1 && (
                  <input
                    type="range"
                    aria-label="Trip playback timeline scrubber"
                    min={0}
                    max={breadcrumbs.length - 1}
                    value={playIdx}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setPlayIdx(Number(e.target.value));
                    }}
                    className="w-full accent-[#7A38E5]"
                  />
                )}

                {currentPoint && (
                  <div className="flex flex-wrap items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[11px] dark:border-[#1E293B] dark:bg-[#0F172A]">
                    <span className="flex items-center gap-1.5 font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      <MapPin className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
                      {currentPoint.lat.toFixed(5)}, {currentPoint.lng.toFixed(5)}
                    </span>
                    <span className="font-semibold text-[#475569] dark:text-[#CBD5E1]">
                      {currentPoint.speedKmh != null ? `${Math.round(currentPoint.speedKmh)} km/h · ` : ""}
                      {currentPoint.accuracyM != null ? `±${Math.round(currentPoint.accuracyM)}m · ` : ""}
                      {new Date(currentPoint.recordedAt).toLocaleTimeString()}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
