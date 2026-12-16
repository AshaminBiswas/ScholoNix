"use client";

import React, { useMemo, useState } from "react";
import {
  Bus,
  CheckCircle2,
  Clock,
  Compass,
  Filter,
  Navigation,
  Phone,
  Radio,
  Route as RouteIcon,
  Search,
  UserCheck,
  WifiOff,
} from "lucide-react";
import { BaseMap } from "@/features/maps/components/BaseMap";
import { GPSStatusIndicator } from "@/features/maps/components/GPSStatusIndicator";
import { fetchRouteGeometry } from "@/features/maps/services/routing-service";
import type {
  MapGeofenceZone,
  MapRouteGeometry,
  MapStopMarker,
  MapVehicleMarker,
} from "@/features/maps/types/map.types";
import type {
  TransportRouteRecord,
  TransportVehicleRecord,
  TransportWorkspaceSnapshot,
} from "@/modules/transport/types";
import type {
  BusTripRecord,
  LiveBusPosition,
  LiveBusWorkspaceSnapshot,
} from "@/modules/transport/live-gps-types";

const CARD =
  "rounded-2xl border border-[#E8ECF4] bg-white/95 p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95";
const SUBTLE =
  "rounded-xl border border-[#EDF1F7] bg-[#F8FAFC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]";
const INPUT =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";

const STALE_THRESHOLD_MS = 90_000; // 90s without GPS ping => stale/disconnected

type GpsStatusKind = "MOVING" | "STOPPED" | "DELAYED" | "COMPLETED" | "STALE" | "DISCONNECTED";

interface VehicleFleetEntry {
  vehicle: TransportVehicleRecord;
  route: TransportRouteRecord | null;
  activeTrip: BusTripRecord | null;
  livePos: LiveBusPosition | null;
  lat: number | null;
  lng: number | null;
  speedKmh: number | null;
  heading: number | null;
  accuracyM: number | null;
  lastUpdateIso: string | null;
  gpsConnected: boolean;
  isStale: boolean;
  statusKind: GpsStatusKind;
  nextStopName: string | null;
  etaLabel: string | null;
}

const STATUS_BADGE: Record<GpsStatusKind, { label: string; badge: string; dot: string; pin: string }> = {
  MOVING: {
    label: "Moving",
    badge: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
    dot: "bg-emerald-500",
    pin: "bg-emerald-600 border-emerald-200 dark:border-emerald-300",
  },
  STOPPED: {
    label: "Stopped",
    badge: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
    dot: "bg-amber-500",
    pin: "bg-amber-500 border-amber-200 dark:border-amber-300",
  },
  DELAYED: {
    label: "Delayed / Alert",
    badge: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
    dot: "bg-rose-500",
    pin: "bg-rose-600 border-rose-200 dark:border-rose-300",
  },
  COMPLETED: {
    label: "Completed",
    badge: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
    dot: "bg-indigo-500",
    pin: "bg-indigo-600 border-indigo-200 dark:border-indigo-300",
  },
  STALE: {
    label: "Stale GPS",
    badge: "bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300",
    dot: "bg-orange-500",
    pin: "bg-orange-500 border-orange-200 dark:border-orange-300",
  },
  DISCONNECTED: {
    label: "Disconnected",
    badge: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    dot: "bg-slate-400",
    pin: "bg-slate-500 border-slate-200 dark:border-slate-400",
  },
};

function formatTimestamp(iso?: string | null): string {
  if (!iso) return "No GPS fix yet";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

interface AdminLiveBusTrackingPanelProps {
  workspace: TransportWorkspaceSnapshot;
  liveSnapshot: LiveBusWorkspaceSnapshot | null;
  sseConnected: boolean;
  selectedVehicleId: string;
  onSelectVehicleId: (vehicleId: string) => void;
  onRefresh: () => void;
}

export function AdminLiveBusTrackingPanel({
  workspace,
  liveSnapshot,
  sseConnected,
  selectedVehicleId,
  onSelectVehicleId,
  onRefresh,
}: AdminLiveBusTrackingPanelProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [routeFilter, setRouteFilter] = useState("ALL");
  const [driverFilter, setDriverFilter] = useState("ALL");
  const [tripFilter, setTripFilter] = useState<"ALL" | "ACTIVE" | "IDLE">("ALL");
  const [gpsFilter, setGpsFilter] = useState<"ALL" | "CONNECTED" | "DISCONNECTED">("ALL");
  const [motionFilter, setMotionFilter] = useState<"ALL" | "MOVING" | "STOPPED">("ALL");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [followBus, setFollowBus] = useState(false);
  const [selectedRouteGeometry, setSelectedRouteGeometry] = useState<MapRouteGeometry | null>(null);

  React.useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  const fleetEntries = useMemo<VehicleFleetEntry[]>(() => {
    const tripByVehicle = new Map<string, BusTripRecord>();
    for (const trip of liveSnapshot?.activeTrips ?? []) {
      if (!tripByVehicle.has(trip.vehicleId)) {
        tripByVehicle.set(trip.vehicleId, trip);
      }
    }

    const recentByVehicle = new Map<string, BusTripRecord>();
    for (const trip of liveSnapshot?.recentTrips ?? []) {
      if (!recentByVehicle.has(trip.vehicleId)) {
        recentByVehicle.set(trip.vehicleId, trip);
      }
    }

    return workspace.vehicles.map((vehicle) => {
      const route = workspace.routes.find((r) => r.vehicleId === vehicle.id) ?? null;
      const activeTrip = tripByVehicle.get(vehicle.id) ?? null;
      const recentTrip = recentByVehicle.get(vehicle.id) ?? null;
      const livePos = activeTrip ? liveSnapshot?.livePositions[activeTrip.id] ?? null : null;
      const fallbackTel = (workspace.telemetry ?? []).find((t) => t.vehicleId === vehicle.id) ?? null;

      const lat = livePos?.lat ?? activeTrip?.lastLat ?? null;
      const lng = livePos?.lng ?? activeTrip?.lastLng ?? null;
      const speedKmh =
        livePos?.speedKmh ?? activeTrip?.lastSpeedKmh ?? (fallbackTel ? fallbackTel.speedKmh : null);
      const heading = livePos?.heading ?? activeTrip?.lastHeading ?? null;
      const accuracyM = livePos?.accuracyM ?? activeTrip?.lastAccuracyM ?? null;
      const lastUpdateIso = livePos?.recordedAt ?? activeTrip?.lastPingAt ?? null;
      const lastMs = lastUpdateIso ? new Date(lastUpdateIso).getTime() : 0;
      const isStale = Boolean(lastUpdateIso && nowMs - lastMs > STALE_THRESHOLD_MS);
      const gpsConnected = Boolean(activeTrip && lastUpdateIso && !isStale);

      let statusKind: GpsStatusKind = "DISCONNECTED";
      if (activeTrip) {
        if (activeTrip.status === "SOS_ALERT") {
          statusKind = "DELAYED";
        } else if (activeTrip.status === "COMPLETED") {
          statusKind = "COMPLETED";
        } else if (!lastUpdateIso) {
          statusKind = "DISCONNECTED";
        } else if (isStale) {
          statusKind = "STALE";
        } else if ((speedKmh ?? 0) > 2 && activeTrip.status !== "PAUSED") {
          statusKind = "MOVING";
        } else {
          statusKind = "STOPPED";
        }
      } else if (recentTrip?.status === "COMPLETED") {
        statusKind = "COMPLETED";
      }

      const stops = route?.stops ?? [];
      const nextStopName =
        livePos?.nextStopName ??
        (activeTrip && stops.length > 0
          ? stops[Math.min(stops.length - 1, fallbackTel?.currentStopOrder ?? 0)]?.stopName ?? null
          : null);

      const etaMins = livePos?.etaMinutes ?? activeTrip?.etaMinutes ?? null;
      const etaLabel =
        activeTrip && gpsConnected && etaMins != null
          ? `~${etaMins} min (Est.)`
          : null;

      return {
        vehicle,
        route,
        activeTrip,
        livePos,
        lat,
        lng,
        speedKmh,
        heading,
        accuracyM,
        lastUpdateIso,
        gpsConnected,
        isStale,
        statusKind,
        nextStopName,
        etaLabel,
      };
    });
  }, [workspace.vehicles, workspace.routes, workspace.telemetry, liveSnapshot, nowMs]);

  const fleetStats = useMemo(() => {
    const totalVehicles = fleetEntries.length;
    const activeVehicles = workspace.vehicles.filter((v) => v.status === "ACTIVE").length;
    const runningTrips = fleetEntries.filter((e) => Boolean(e.activeTrip)).length;
    const idleBuses = fleetEntries.filter((e) => !e.activeTrip && e.vehicle.status === "ACTIVE").length;
    const offlineBuses = fleetEntries.filter((e) => Boolean(e.activeTrip) && !e.gpsConnected).length;
    const completedTrips = (liveSnapshot?.recentTrips ?? []).filter((t) => t.status === "COMPLETED").length;
    return {
      totalVehicles,
      activeVehicles,
      runningTrips,
      idleBuses,
      offlineBuses,
      completedTrips,
    };
  }, [fleetEntries, liveSnapshot?.recentTrips, workspace.vehicles]);

  const uniqueDrivers = useMemo(() => {
    const set = new Set<string>();
    workspace.vehicles.forEach((v) => {
      if (v.driverName?.trim()) set.add(v.driverName.trim());
    });
    return Array.from(set).sort();
  }, [workspace.vehicles]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return fleetEntries.filter((e) => {
      if (q) {
        const hay = `${e.vehicle.registrationNumber} ${e.vehicle.vehicleCode} ${e.route?.routeCode ?? ""} ${e.route?.routeName ?? ""} ${e.vehicle.driverName ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (routeFilter !== "ALL" && e.route?.id !== routeFilter) return false;
      if (driverFilter !== "ALL" && (e.vehicle.driverName ?? "") !== driverFilter) return false;
      if (tripFilter === "ACTIVE" && !e.activeTrip) return false;
      if (tripFilter === "IDLE" && Boolean(e.activeTrip)) return false;
      if (gpsFilter === "CONNECTED" && !e.gpsConnected) return false;
      if (gpsFilter === "DISCONNECTED" && e.gpsConnected) return false;
      if (motionFilter === "MOVING" && e.statusKind !== "MOVING") return false;
      if (motionFilter === "STOPPED" && e.statusKind !== "STOPPED") return false;
      return true;
    });
  }, [fleetEntries, searchQuery, routeFilter, driverFilter, tripFilter, gpsFilter, motionFilter]);

  const selectedEntry = useMemo(
    () =>
      filteredEntries.find((e) => e.vehicle.id === selectedVehicleId) ??
      fleetEntries.find((e) => e.vehicle.id === selectedVehicleId) ??
      filteredEntries[0] ??
      fleetEntries[0] ??
      null,
    [filteredEntries, fleetEntries, selectedVehicleId],
  );

  // Load route polyline geometry when selected vehicle/route changes
  React.useEffect(() => {
    const route = selectedEntry?.route;
    if (!route) {
      setSelectedRouteGeometry(null);
      return;
    }
    if (route.routeGeometryJson && route.routeGeometryJson.length >= 2) {
      setSelectedRouteGeometry({
        coordinates: route.routeGeometryJson,
        distanceMeters: route.distanceMeters ?? 0,
        durationSeconds: route.durationSeconds ?? 0,
        isTrafficAware: false,
        provider: "osrm",
      });
      return;
    }
    const pts = route.stops
      .filter((s) => s.lat != null && s.lng != null)
      .map((s) => ({ lat: s.lat!, lng: s.lng! }));
    if (route.schoolLat != null && route.schoolLng != null) {
      pts.push({ lat: route.schoolLat, lng: route.schoolLng });
    }
    if (pts.length < 2) {
      setSelectedRouteGeometry(null);
      return;
    }
    let cancelled = false;
    fetchRouteGeometry(pts).then((geo) => {
      if (!cancelled) setSelectedRouteGeometry(geo);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedEntry?.route]);

  const selectedStopMarkers: MapStopMarker[] = useMemo(() => {
    const route = selectedEntry?.route;
    if (!route) return [];
    const list: MapStopMarker[] = route.stops
      .filter((s) => s.lat != null && s.lng != null)
      .map((s) => ({
        id: s.id,
        name: s.stopName,
        lat: s.lat!,
        lng: s.lng!,
        order: s.stopOrder,
        pickupTime: s.pickupTime,
        dropTime: s.dropTime,
      }));
    if (route.schoolLat != null && route.schoolLng != null) {
      list.push({
        id: "school-dest",
        name: route.schoolName || "School",
        lat: route.schoolLat,
        lng: route.schoolLng,
        order: list.length + 1,
        isHighlighted: true,
      });
    }
    return list;
  }, [selectedEntry?.route]);

  const selectedGeofences: MapGeofenceZone[] = useMemo(() => {
    const route = selectedEntry?.route;
    if (!route) return [];
    const zones: MapGeofenceZone[] = route.stops
      .filter((s) => s.lat != null && s.lng != null)
      .map((s) => ({
        id: s.id,
        label: s.stopName,
        lat: s.lat!,
        lng: s.lng!,
        radiusM: s.geofenceRadiusM ?? 140,
      }));
    if (route.schoolLat != null && route.schoolLng != null) {
      zones.push({
        id: "school-geofence",
        label: route.schoolName || "School",
        lat: route.schoolLat,
        lng: route.schoolLng,
        radiusM: 200,
      });
    }
    return zones;
  }, [selectedEntry?.route]);

  return (
    <div className="space-y-4">
      {/* Fleet Overview KPI Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Total Buses", value: fleetStats.totalVehicles, icon: Bus, tone: "text-[#7A38E5] bg-violet-50 dark:bg-violet-950/60 dark:text-[#C4B5FD]" },
          { label: "Active Buses", value: fleetStats.activeVehicles, icon: CheckCircle2, tone: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300" },
          { label: "Running Trips", value: fleetStats.runningTrips, icon: Navigation, tone: "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 dark:text-indigo-300" },
          { label: "Idle Buses", value: fleetStats.idleBuses, icon: Clock, tone: "text-amber-600 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300" },
          { label: "Offline / Stale", value: fleetStats.offlineBuses, icon: WifiOff, tone: "text-rose-600 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-300" },
          { label: "Completed Trips", value: fleetStats.completedTrips, icon: RouteIcon, tone: "text-cyan-600 bg-cyan-50 dark:bg-cyan-950/60 dark:text-cyan-300" },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className={`${CARD} p-3`}>
              <div className="flex items-center gap-2.5">
                <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${stat.tone}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    {stat.label}
                  </p>
                  <p className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                    {stat.value}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters & Search Bar */}
      <div className={`${CARD} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
              Fleet Filters &amp; Live Stream
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                sseConnected
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
              }`}
            >
              <Radio className="h-3 w-3" aria-hidden="true" />
              {sseConnected ? "Real-Time Connected" : "Polling Fallback (10s)"}
            </span>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC] dark:hover:bg-[#334155]"
          >
            Refresh Telemetry
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search reg. no., code, route..."
              className={`${INPUT} pl-8`}
            />
          </label>

          <select
            aria-label="Filter by route"
            value={routeFilter}
            onChange={(e) => setRouteFilter(e.target.value)}
            className={INPUT}
          >
            <option value="ALL">All Routes</option>
            {workspace.routes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.routeCode} · {r.routeName}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by driver"
            value={driverFilter}
            onChange={(e) => setDriverFilter(e.target.value)}
            className={INPUT}
          >
            <option value="ALL">All Drivers</option>
            {uniqueDrivers.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by trip status"
            value={tripFilter}
            onChange={(e) => setTripFilter(e.target.value as "ALL" | "ACTIVE" | "IDLE")}
            className={INPUT}
          >
            <option value="ALL">All Trips</option>
            <option value="ACTIVE">Active Trip Only</option>
            <option value="IDLE">No Active Trip</option>
          </select>

          <select
            aria-label="Filter by GPS status"
            value={gpsFilter}
            onChange={(e) => setGpsFilter(e.target.value as "ALL" | "CONNECTED" | "DISCONNECTED")}
            className={INPUT}
          >
            <option value="ALL">All GPS States</option>
            <option value="CONNECTED">GPS Connected (Live)</option>
            <option value="DISCONNECTED">Stale / Disconnected</option>
          </select>

          <select
            aria-label="Filter by movement"
            value={motionFilter}
            onChange={(e) => setMotionFilter(e.target.value as "ALL" | "MOVING" | "STOPPED")}
            className={INPUT}
          >
            <option value="ALL">All Movement</option>
            <option value="MOVING">Moving</option>
            <option value="STOPPED">Stopped</option>
          </select>
        </div>
      </div>

      {/* 3-Column Monitoring Grid: Vehicle List | Interactive Fleet Map | Selected Vehicle Panel */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Authorized Vehicles */}
        <div className={`${CARD} lg:col-span-3 space-y-2.5`}>
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
            Authorized Vehicles ({filteredEntries.length})
          </h3>
          {filteredEntries.length === 0 ? (
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              No vehicles match the active filters.
            </p>
          ) : (
            <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
              {filteredEntries.map((entry) => {
                const meta = STATUS_BADGE[entry.statusKind];
                const isSelected = selectedEntry?.vehicle.id === entry.vehicle.id;
                return (
                  <button
                    key={entry.vehicle.id}
                    type="button"
                    onClick={() => onSelectVehicleId(entry.vehicle.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                      isSelected
                        ? "border-[#7A38E5] bg-violet-50/75 dark:border-[#29D8F5] dark:bg-violet-950/30"
                        : "border-[#EDF1F7] bg-[#F8FAFC] hover:border-[#7A38E5]/40 dark:border-[#1E293B] dark:bg-[#0B1222]"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {entry.vehicle.registrationNumber}
                      </p>
                      <p className="truncate text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        {entry.vehicle.vehicleCode} · {entry.route ? entry.route.routeName : "Unassigned"}
                      </p>
                      <p className="truncate text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                        {formatTimestamp(entry.lastUpdateIso)}
                      </p>
                    </div>
                    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badge}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                      {meta.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Center: Interactive MapLibre Fleet Map */}
        <div className={`${CARD} lg:col-span-6 space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Live Fleet Map (MapLibre · OpenFreeMap)
              </h3>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {selectedEntry
                  ? `Selected: ${selectedEntry.vehicle.registrationNumber} · Last GPS: ${formatTimestamp(selectedEntry.lastUpdateIso)}`
                  : "Select a vehicle to inspect its route and live coordinates."}
              </p>
            </div>
            {selectedEntry && (
              <GPSStatusIndicator
                connected={selectedEntry.gpsConnected}
                isStale={selectedEntry.isStale}
                streamConnected={sseConnected}
                lastUpdateIso={selectedEntry.lastUpdateIso}
              />
            )}
          </div>

          <BaseMap
            vehicles={filteredEntries
              .filter((e) => e.lat != null && e.lng != null)
              .map(
                (e): MapVehicleMarker => ({
                  id: e.vehicle.id,
                  registrationNumber: e.vehicle.registrationNumber,
                  label: e.vehicle.vehicleCode,
                  lat: e.lat!,
                  lng: e.lng!,
                  heading: e.heading,
                  speedKmh: e.speedKmh,
                  accuracyM: e.accuracyM,
                  status: e.statusKind,
                  lastUpdateIso: e.lastUpdateIso,
                  routeName: e.route?.routeName ?? null,
                  driverName: e.vehicle.driverName ?? null,
                }),
              )}
            stops={selectedStopMarkers}
            geofences={selectedGeofences}
            routeGeometry={selectedRouteGeometry}
            selectedVehicleId={selectedEntry?.vehicle.id ?? null}
            onSelectVehicle={onSelectVehicleId}
            followBus={followBus}
            onFollowBusChange={setFollowBus}
            enableClustering
            heightClassName="h-[420px]"
          />
        </div>

        {/* Right: Vehicle Monitoring Panel */}
        <div className={`${CARD} lg:col-span-3 space-y-3`}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
              Vehicle Monitoring
            </h3>
            {selectedEntry && (
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_BADGE[selectedEntry.statusKind].badge}`}>
                {STATUS_BADGE[selectedEntry.statusKind].label}
              </span>
            )}
          </div>

          {selectedEntry ? (
            <div className="space-y-2.5 text-xs">
              <div className={SUBTLE}>
                <p className="text-[10px] font-semibold uppercase text-[#64748B] dark:text-[#94A3B8]">
                  Registration &amp; Vehicle
                </p>
                <p className="mt-0.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {selectedEntry.vehicle.registrationNumber} ({selectedEntry.vehicle.vehicleCode})
                </p>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  {selectedEntry.vehicle.vehicleType} · Capacity {selectedEntry.vehicle.seatingCapacity}
                </p>
              </div>

              <div className={SUBTLE}>
                <p className="flex items-center gap-1 text-[10px] font-semibold uppercase text-[#64748B] dark:text-[#94A3B8]">
                  <UserCheck className="h-3 w-3" /> Driver
                </p>
                <p className="mt-0.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {selectedEntry.vehicle.driverName || "Unassigned"}
                </p>
                {selectedEntry.vehicle.driverPhone && (
                  <p className="flex items-center gap-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    <Phone className="h-3 w-3" /> {selectedEntry.vehicle.driverPhone}
                  </p>
                )}
              </div>

              <div className={SUBTLE}>
                <p className="text-[10px] font-semibold uppercase text-[#64748B] dark:text-[#94A3B8]">
                  Trip &amp; Route
                </p>
                <p className="mt-0.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {selectedEntry.route
                    ? `${selectedEntry.route.routeCode} · ${selectedEntry.route.routeName}`
                    : "No assigned route"}
                </p>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Trip: {selectedEntry.activeTrip ? `${selectedEntry.activeTrip.tripMode} (${selectedEntry.activeTrip.status})` : "Not in progress"}
                </p>
                {selectedEntry.activeTrip?.startedAt && (
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    Started: {formatTimestamp(selectedEntry.activeTrip.startedAt)}
                  </p>
                )}
              </div>

              <div className={`${SUBTLE} space-y-1`}>
                <p className="flex items-center gap-1 text-[10px] font-semibold uppercase text-[#64748B] dark:text-[#94A3B8]">
                  <Compass className="h-3 w-3" /> Telemetry &amp; GPS
                </p>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">GPS Status:</span>
                  <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {selectedEntry.gpsConnected
                      ? "Connected (Live)"
                      : selectedEntry.isStale
                        ? "Stale (>90s)"
                        : "Disconnected"}
                  </span>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Coordinates:</span>
                  <span className="font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {selectedEntry.lat != null && selectedEntry.lng != null
                      ? `${selectedEntry.lat.toFixed(4)}, ${selectedEntry.lng.toFixed(4)}`
                      : "—"}
                  </span>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Speed / Heading:</span>
                  <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {selectedEntry.speedKmh != null ? `${Math.round(selectedEntry.speedKmh)} km/h` : "—"}
                    {selectedEntry.heading != null ? ` · ${Math.round(selectedEntry.heading)}°` : ""}
                  </span>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Accuracy:</span>
                  <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {selectedEntry.accuracyM != null ? `±${Math.round(selectedEntry.accuracyM)}m` : "—"}
                  </span>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Next Stop:</span>
                  <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {selectedEntry.nextStopName || "—"}
                  </span>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">ETA:</span>
                  <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {selectedEntry.etaLabel || "Unavailable"}
                  </span>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Last Ping:</span>
                  <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {formatTimestamp(selectedEntry.lastUpdateIso)}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
              <CheckCircle2 className="h-4 w-4" />
              <span>Select a vehicle from the list or map.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
