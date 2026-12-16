"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bus,
  CheckCircle2,
  Compass,
  MapPin,
  Navigation,
  Radio,
  RefreshCw,
} from "lucide-react";
import { BaseMap } from "@/features/maps/components/BaseMap";
import { GPSStatusIndicator } from "@/features/maps/components/GPSStatusIndicator";
import { MAP_CONFIG } from "@/features/maps/services/map-config";
import { fetchRouteGeometry } from "@/features/maps/services/routing-service";
import type { MapRouteGeometry } from "@/features/maps/types/map.types";
import type {
  BusTripRecord,
  LiveBusPosition,
  LiveBusWorkspaceSnapshot,
} from "@/modules/transport/live-gps-types";

export function ParentLiveBusMap({
  routeId,
  routeName,
  stopName,
  studentName,
}: {
  routeId?: string | null;
  routeName?: string | null;
  stopName?: string | null;
  studentName?: string | null;
}) {
  const [snapshot, setSnapshot] = useState<LiveBusWorkspaceSnapshot | null>(null);
  const [livePos, setLivePos] = useState<LiveBusPosition | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);
  const [followBus, setFollowBus] = useState(true);
  const [routeGeo, setRouteGeo] = useState<MapRouteGeometry | null>(null);
  const [lockedMessage, setLockedMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/school/transport/live", { cache: "no-store" });
      const data = await res.json();
      if (res.status === 403) {
        setLockedMessage(
          data?.error?.message || "Live Bus GPS tracking is not enabled on this school's plan.",
        );
        return;
      }
      if (!res.ok || !data?.snapshot) return;
      const snap = data.snapshot as LiveBusWorkspaceSnapshot;
      setSnapshot(snap);
      const matched =
        (routeId ? snap.activeTrips.find((t) => t.routeId === routeId) : null) ??
        snap.activeTrips[0];
      if (matched && snap.livePositions[matched.id]) {
        setLivePos(snap.livePositions[matched.id]!);
      }
      const routeToDraw = matched?.routeId ?? routeId;
      if (routeToDraw) {
        const wsRes = await fetch("/api/school/transport", { cache: "no-store" }).catch(() => null);
        const wsJson = wsRes?.ok ? ((await wsRes.json()) as { workspace?: { routes?: Array<{ id: string; schoolLat?: number | null; schoolLng?: number | null; routeGeometryJson?: Array<[number, number]> | null; stops?: Array<{ lat?: number | null; lng?: number | null }> }> } }) : null;
        const foundRoute = wsJson?.workspace?.routes?.find((r) => r.id === routeToDraw);
        if (foundRoute?.routeGeometryJson && foundRoute.routeGeometryJson.length >= 2) {
          setRouteGeo({
            coordinates: foundRoute.routeGeometryJson,
            distanceMeters: 0,
            durationSeconds: 0,
            isTrafficAware: false,
            provider: "osrm",
          });
        } else if (foundRoute?.stops) {
          const pts = foundRoute.stops
            .filter((s) => s.lat != null && s.lng != null)
            .map((s) => ({ lat: s.lat!, lng: s.lng! }));
          if (foundRoute.schoolLat != null && foundRoute.schoolLng != null) {
            pts.push({ lat: foundRoute.schoolLat, lng: foundRoute.schoolLng });
          }
          if (pts.length >= 2) {
            const osrmGeo = await fetchRouteGeometry(pts);
            if (osrmGeo) setRouteGeo(osrmGeo);
          }
        }
      }
    } catch {
      // Silent network fallback
    } finally {
      setLoading(false);
    }
  }, [routeId]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const activeTrip: BusTripRecord | null = useMemo(() => {
    if (!snapshot) return null;
    if (routeId) {
      return (
        snapshot.activeTrips.find((t) => t.routeId === routeId) ??
        snapshot.recentTrips.find((t) => t.routeId === routeId) ??
        null
      );
    }
    return snapshot.activeTrips[0] ?? snapshot.recentTrips[0] ?? null;
  }, [snapshot, routeId]);

  useEffect(() => {
    if (!activeTrip || activeTrip.status === "COMPLETED") {
      setStreamConnected(false);
      return;
    }
    if (typeof EventSource === "undefined") return;

    const es = new EventSource(
      `/api/school/transport/live/stream?tripId=${encodeURIComponent(activeTrip.id)}`,
    );
    es.onopen = () => setStreamConnected(true);
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as {
          type?: string;
          position?: LiveBusPosition | null;
        };
        if (msg.position) {
          setLivePos(msg.position);
        }
        if (msg.type === "CHECKPOINT" || msg.type === "SOS" || msg.type === "ENDED") {
          void loadSnapshot();
        }
      } catch {
        // Ignore malformed SSE frame
      }
    };
    es.onerror = () => setStreamConnected(false);

    return () => {
      es.close();
      setStreamConnected(false);
    };
  }, [activeTrip, loadSnapshot]);

  if (lockedMessage) {
    return (
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          <Bus className="h-4 w-4 text-[#5B35F5] dark:text-[#A78BFA]" />
          <span>Live Bus Tracking</span>
        </div>
        <p className="mt-2 text-xs text-[#475569] dark:text-[#94A3B8]">{lockedMessage}</p>
      </section>
    );
  }

  const displayPos =
    livePos ??
    (activeTrip?.lastLat != null && activeTrip?.lastLng != null
      ? {
          tripId: activeTrip.id,
          schoolId: activeTrip.schoolId,
          vehicleId: activeTrip.vehicleId,
          lat: activeTrip.lastLat,
          lng: activeTrip.lastLng,
          speedKmh: activeTrip.lastSpeedKmh,
          heading: activeTrip.lastHeading,
          recordedAt: activeTrip.lastPingAt ?? activeTrip.startedAt,
          status: activeTrip.status,
        }
      : null);

  return (
    <section
      aria-label="Live Bus GPS Map"
      className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B35F5] dark:bg-[#23194B] dark:text-[#A78BFA]">
            <Navigation className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Live Bus GPS Tracking
            </h3>
            <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
              {routeName || activeTrip?.routeName || "Assigned School Route"}
              {stopName ? ` · Stop: ${stopName}` : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeTrip && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                activeTrip.status === "SOS_ALERT"
                  ? "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200"
                  : activeTrip.status === "IN_PROGRESS"
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <Radio className="h-3 w-3" />
              {activeTrip.status === "SOS_ALERT"
                ? "SOS ALERT"
                : streamConnected
                  ? "LIVE STREAM"
                  : activeTrip.status}
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadSnapshot()}
            className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] px-2.5 py-1 text-[11px] font-bold text-[#334155] hover:bg-[#F8FAFC] dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {activeTrip?.status === "SOS_ALERT" && activeTrip.sosReason && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Emergency Alert from Driver: {activeTrip.sosReason}</span>
        </div>
      )}

      {!activeTrip ? (
        <div className="mt-4 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-4 text-center text-xs text-[#64748B] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]">
          No active bus trip is running right now{studentName ? ` for ${studentName}` : ""}. Live GPS tracking activates automatically when the driver starts the trip.
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {/* Interactive MapLibre Map */}
          <GPSStatusIndicator
            connected={Boolean(
              displayPos &&
                Date.now() - new Date(displayPos.recordedAt).getTime() <= MAP_CONFIG.staleThresholdMs,
            )}
            isStale={Boolean(
              displayPos &&
                Date.now() - new Date(displayPos.recordedAt).getTime() > MAP_CONFIG.staleThresholdMs,
            )}
            streamConnected={streamConnected}
            lastUpdateIso={displayPos?.recordedAt ?? null}
          />
          <BaseMap
            vehicles={
              displayPos
                ? [
                    {
                      id: activeTrip.vehicleId,
                      registrationNumber: activeTrip.vehicleCode || activeTrip.vehicleId,
                      label: activeTrip.routeName || "School Bus",
                      lat: displayPos.lat,
                      lng: displayPos.lng,
                      heading: displayPos.heading,
                      speedKmh: displayPos.speedKmh,
                      accuracyM: displayPos.accuracyM ?? activeTrip.lastAccuracyM ?? null,
                      status:
                        activeTrip.status === "SOS_ALERT"
                          ? "DELAYED"
                          : Date.now() - new Date(displayPos.recordedAt).getTime() >
                              MAP_CONFIG.staleThresholdMs
                            ? "STALE"
                            : (displayPos.speedKmh ?? 0) > 2
                              ? "MOVING"
                              : "STOPPED",
                      lastUpdateIso: displayPos.recordedAt,
                      routeName: activeTrip.routeName,
                      driverName: activeTrip.driverName,
                    },
                  ]
                : []
            }
            routeGeometry={routeGeo}
            selectedVehicleId={activeTrip.vehicleId}
            followBus={followBus}
            onFollowBusChange={setFollowBus}
            heightClassName="h-[260px]"
            showRouteToggle
          />
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
            <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
              <div className="rounded-lg bg-white/85 px-2.5 py-1.5 dark:bg-[#0F172A]/85">
                <span className="block text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Coordinates
                </span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {displayPos
                    ? `${displayPos.lat.toFixed(4)}, ${displayPos.lng.toFixed(4)}`
                    : "Awaiting ping"}
                </span>
              </div>
              <div className="rounded-lg bg-white/85 px-2.5 py-1.5 dark:bg-[#0F172A]/85">
                <span className="block text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Speed
                </span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {displayPos?.speedKmh != null ? `${Math.round(displayPos.speedKmh)} km/h` : "—"}
                </span>
              </div>
              <div className="rounded-lg bg-white/85 px-2.5 py-1.5 dark:bg-[#0F172A]/85">
                <span className="flex items-center gap-1 text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  <Compass className="h-3 w-3" /> Heading
                </span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {displayPos?.heading != null ? `${Math.round(displayPos.heading)}°` : "—"}
                </span>
              </div>
              <div className="rounded-lg bg-white/85 px-2.5 py-1.5 dark:bg-[#0F172A]/85">
                <span className="block text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Driver / Vehicle
                </span>
                <span className="truncate font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {activeTrip.driverName || "Driver"} · {activeTrip.vehicleCode || activeTrip.vehicleId}
                </span>
              </div>
            </div>
          </div>

          {/* Checkpoints */}
          {activeTrip.checkpoints.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B] dark:text-[#94A3B8]">
                Recent Pickup / Drop Checkpoints
              </p>
              {activeTrip.checkpoints.slice(0, 4).map((cp) => (
                <div
                  key={cp.id}
                  className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <span className="flex items-center gap-2 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    <MapPin className="h-3.5 w-3.5 text-[#5B35F5] dark:text-[#A78BFA]" />
                    {cp.studentName} · {cp.stopName}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    {cp.action}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
