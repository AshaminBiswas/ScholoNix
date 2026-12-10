"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Bus,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Download,
  Edit3,
  Filter,
  GraduationCap,
  LayoutDashboard,
  LocateFixed,
  MapPin,
  Maximize2,
  Navigation,
  Phone,
  Play,
  Plus,
  Radio,
  Route as RouteIcon,
  Search,
  Settings,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Wrench,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  TRANSPORT_LIVE_TRIP_STATES,
  TRANSPORT_TRIP_MODES,
  TRANSPORT_VEHICLE_STATUSES,
  TRANSPORT_VEHICLE_TYPES,
} from "@/modules/transport/schemas";
import type {
  TransportLiveTelemetryRecord,
  TransportLiveTripState,
  TransportRouteRecord,
  TransportTripMode,
  TransportVehicleRecord,
  TransportVehicleStatus,
  TransportVehicleType,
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

export type TransportTab =
  | "dashboard"
  | "vehicles"
  | "routes"
  | "allocations"
  | "live-tracking"
  | "records"
  | "reports"
  | "settings";

const VALID_TABS = new Set<TransportTab>([
  "dashboard",
  "vehicles",
  "routes",
  "allocations",
  "live-tracking",
  "records",
  "reports",
  "settings",
]);

function normalizeTab(tab?: string | null): TransportTab {
  if (tab && VALID_TABS.has(tab as TransportTab)) {
    return tab as TransportTab;
  }
  return "dashboard";
}

interface DraftStop {
  stopName: string;
  pickupTime: string;
  dropTime: string;
  landmark: string;
}

const LIVE_STATE_META: Record<
  TransportLiveTripState,
  { label: string; dot: string; badge: string }
> = {
  ON_ROUTE: {
    label: "On Route",
    dot: "bg-emerald-500",
    badge: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
  PICKING_UP: {
    label: "Picking Up",
    dot: "bg-sky-500",
    badge: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  },
  DROPPING: {
    label: "Dropping",
    dot: "bg-violet-500",
    badge: "bg-violet-50 text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#D9CEFF]",
  },
  IDLE: {
    label: "Idle",
    dot: "bg-amber-500",
    badge: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
  },
  DELAYED: {
    label: "Delayed",
    dot: "bg-rose-500",
    badge: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  },
};

function buildFallbackTelemetry(
  vehicle: TransportVehicleRecord,
  route: TransportRouteRecord | undefined,
  idx: number,
): TransportLiveTelemetryRecord {
  const isIdle = vehicle.status !== "ACTIVE" || !route;
  const stopsCount = Math.max(1, route?.stops.length ?? 1);
  const stopOrder = isIdle ? 1 : Math.min(stopsCount, (idx % stopsCount) + 1);
  const progressPct = isIdle ? 0 : Math.min(92, Math.round((stopOrder / (stopsCount + 1)) * 100));
  const tripState: TransportLiveTripState = isIdle
    ? "IDLE"
    : idx % 3 === 1
      ? "PICKING_UP"
      : idx % 3 === 2
        ? "DROPPING"
        : "ON_ROUTE";

  return {
    vehicleId: vehicle.id,
    tripState,
    speedKmh: isIdle ? 0 : 22 + ((idx * 7) % 18),
    currentStopOrder: stopOrder,
    progressPct,
    lat: 12.9716 + idx * 0.008,
    lng: 77.5946 + idx * 0.011,
    etaMinutes: isIdle ? 0 : 4 + (idx % 6),
    delayMinutes: 0,
    updatedAt: vehicle.updatedAt,
  };
}

function formatTimeOnly(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(11, 16) || "Now";
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

export function TransportWorkspace({
  initialWorkspace,
  planTier,
  initialTab,
}: {
  initialWorkspace: TransportWorkspaceSnapshot;
  planTier: string;
  initialTab?: string;
}) {
  const [workspace, setWorkspace] = useState<TransportWorkspaceSnapshot>(initialWorkspace);
  const [activeTab, setActiveTab] = useState<TransportTab>(() => normalizeTab(initialTab));
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Live tracking state
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(
    initialWorkspace.vehicles[0]?.id ?? "",
  );
  const [liveSnapshot, setLiveSnapshot] = useState<LiveBusWorkspaceSnapshot | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [sharingDeviceGps, setSharingDeviceGps] = useState(false);
  const geoWatchIdRef = useRef<number | null>(null);
  const [mapMode, setMapMode] = useState<"map" | "satellite">("map");
  const [mapZoom, setMapZoom] = useState(1);
  const [autoPollLive, setAutoPollLive] = useState(true);
  const [simulatingTrip, setSimulatingTrip] = useState(false);
  const [liveVehicleSearch, setLiveVehicleSearch] = useState("");

  // Telemetry update form state (for Live Tracking tab)
  const [pingTripState, setPingTripState] = useState<TransportLiveTripState>("ON_ROUTE");
  const [pingSpeed, setPingSpeed] = useState("26");
  const [pingStopOrder, setPingStopOrder] = useState("1");
  const [pingProgress, setPingProgress] = useState("45");
  const [pingEta] = useState("4");
  const [pingDelay, setPingDelay] = useState("0");
  const [pingAlertMsg, setPingAlertMsg] = useState("");

  // Vehicle form state
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [regNumber, setRegNumber] = useState("");
  const [vehicleType, setVehicleType] = useState<TransportVehicleType>("BUS");
  const [capacity, setCapacity] = useState("40");
  const [driverName, setDriverName] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [attendantName, setAttendantName] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [vehicleStatus, setVehicleStatus] = useState<TransportVehicleStatus>("ACTIVE");
  const [vehicleSearch, setVehicleSearch] = useState("");
  const [vehicleStatusFilter, setVehicleStatusFilter] = useState<"ALL" | TransportVehicleStatus>(
    "ALL",
  );
  const [selectedVehicleIds, setSelectedVehicleIds] = useState<string[]>([]);
  const [vehicleRowsPerPage, setVehicleRowsPerPage] = useState(10);
  const [vehiclePage, setVehiclePage] = useState(1);
  const [vehicleDetailTab, setVehicleDetailTab] = useState<
    "overview" | "documents" | "gps" | "maintenance"
  >("overview");
  const [showVehicleModal, setShowVehicleModal] = useState(false);
  const [showImportVehiclesModal, setShowImportVehiclesModal] = useState(false);
  const [importVehiclesCsvText, setImportVehiclesCsvText] = useState(
    "registrationNumber,vehicleType,seatingCapacity,driverName,driverPhone,emergencyContact,attendantName,status\n",
  );

  // Route + Stop form state
  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const [routeCode, setRouteCode] = useState("");
  const [routeName, setRouteName] = useState("");
  const [routeVehicleId, setRouteVehicleId] = useState(initialWorkspace.vehicles[0]?.id ?? "");
  const [stops, setStops] = useState<DraftStop[]>([
    { stopName: "", pickupTime: "07:30", dropTime: "14:45", landmark: "" },
  ]);
  const [routeSearch, setRouteSearch] = useState("");
  const [routeStatusFilter, setRouteStatusFilter] = useState<"ALL" | "ACTIVE" | "SUSPENDED">("ALL");
  const [routeVehicleFilter, setRouteVehicleFilter] = useState("ALL");
  const [routeDriverFilter, setRouteDriverFilter] = useState("ALL");
  const [selectedRouteId, setSelectedRouteId] = useState<string>(
    initialWorkspace.routes[0]?.id ?? "",
  );
  const [selectedRouteIds, setSelectedRouteIds] = useState<string[]>([]);
  const [routeRowsPerPage, setRouteRowsPerPage] = useState(10);
  const [routePage, setRoutePage] = useState(1);
  const [routeDetailTab, setRouteDetailTab] = useState<"overview" | "stops" | "students">(
    "overview",
  );
  const [showRouteModal, setShowRouteModal] = useState(false);
  const [showImportRoutesModal, setShowImportRoutesModal] = useState(false);
  const [importRoutesCsvText, setImportRoutesCsvText] = useState(
    "routeCode,routeName,stopName,pickupTime,dropTime\n",
  );

  // Student Allocation form state
  const [allocStudentId, setAllocStudentId] = useState(
    initialWorkspace.studentOptions?.[0]?.id ?? "",
  );
  const [allocRouteId, setAllocRouteId] = useState(initialWorkspace.routes[0]?.id ?? "");
  const [allocStopId, setAllocStopId] = useState(
    initialWorkspace.routes[0]?.stops[0]?.id ?? "",
  );
  const [tripMode, setTripMode] = useState<TransportTripMode>("BOTH_WAYS");
  const [allocSearch, setAllocSearch] = useState("");
  const [allocClassFilter, setAllocClassFilter] = useState("ALL");
  const [allocSectionFilter, setAllocSectionFilter] = useState("ALL");
  const [allocRouteFilter, setAllocRouteFilter] = useState("ALL");
  const [allocVehicleFilter, setAllocVehicleFilter] = useState("ALL");
  const [allocStatusFilter, setAllocStatusFilter] = useState<"ALL" | "ACTIVE" | "RELEASED">("ALL");
  const [selectedAllocIds, setSelectedAllocIds] = useState<string[]>([]);
  const [allocRowsPerPage, setAllocRowsPerPage] = useState(10);
  const [allocPage, setAllocPage] = useState(1);
  const [showAllocModal, setShowAllocModal] = useState(false);
  const [showImportAllocModal, setShowImportAllocModal] = useState(false);
  const [importAllocCsvText, setImportAllocCsvText] = useState(
    "admissionNumber,routeCode,stopName,tripMode\n",
  );
  const [recordsSearch, setRecordsSearch] = useState("");
  const [recordsStatusFilter, setRecordsStatusFilter] = useState<"ALL" | "ACTIVE" | "RELEASED">(
    "ALL",
  );
  const [recordsTripModeFilter, setRecordsTripModeFilter] = useState<
    "ALL" | TransportTripMode
  >("ALL");
  const [recordsRouteFilter, setRecordsRouteFilter] = useState("ALL");
  const [recordsVehicleFilter, setRecordsVehicleFilter] = useState("ALL");
  const [recordsDriverFilter, setRecordsDriverFilter] = useState("ALL");
  const [recordsDateFrom, setRecordsDateFrom] = useState("");
  const [recordsDateTo, setRecordsDateTo] = useState("");
  const [selectedRecordIds, setSelectedRecordIds] = useState<string[]>([]);
  const [recordsRowsPerPage, setRecordsRowsPerPage] = useState(10);
  const [recordsPage, setRecordsPage] = useState(1);
  const [reportCategory, setReportCategory] = useState<
    | "overview"
    | "vehicle"
    | "route"
    | "student"
    | "performance"
    | "delay"
    | "distance"
    | "fuel"
    | "attendance"
    | "custom"
  >("overview");
  const [reportRange, setReportRange] = useState<"TODAY" | "7D" | "30D">("7D");
  const [autoRefreshIntervalSec, setAutoRefreshIntervalSec] = useState("10");

  useEffect(() => {
    setActiveTab(normalizeTab(initialTab));
  }, [initialTab]);

  useEffect(() => {
    const handler = (e: Event) => {
      const custom = e as CustomEvent<{ nav?: string; value?: string }>;
      if (custom.detail?.nav === "transport") {
        setActiveTab(normalizeTab(custom.detail.value));
      }
    };
    window.addEventListener("scholonix:workspace-tab", handler);
    return () => window.removeEventListener("scholonix:workspace-tab", handler);
  }, []);

  const refreshLiveGps = useCallback(async () => {
    try {
      const res = await fetch("/api/school/transport/live", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (json?.snapshot) {
        setLiveSnapshot(json.snapshot as LiveBusWorkspaceSnapshot);
      }
    } catch {
      // ignore if live GPS entitlement is not active or offline
    }
  }, []);

  const refreshWorkspace = useCallback(async () => {
    try {
      const [res] = await Promise.all([
        fetch("/api/school/transport", { cache: "no-store" }),
        refreshLiveGps(),
      ]);
      if (!res.ok) return;
      const json = await res.json();
      if (json?.workspace) {
        const ws = json.workspace as TransportWorkspaceSnapshot;
        setWorkspace(ws);
        setSelectedVehicleId((prev) => prev || ws.vehicles[0]?.id || "");
        setRouteVehicleId((prev) => prev || ws.vehicles[0]?.id || "");
        if (ws.routes[0]) {
          setAllocRouteId((prev) => prev || ws.routes[0]!.id);
          setAllocStopId((prev) => prev || ws.routes[0]!.stops[0]?.id || "");
        }
      }
    } catch {
      // ignore transient poll failures
    }
  }, [refreshLiveGps]);

  useEffect(() => {
    if (activeTab === "dashboard" || activeTab === "live-tracking") {
      void refreshLiveGps();
    }
  }, [activeTab, refreshLiveGps]);

  // Background live polling on Dashboard & Live Tracking tabs
  useEffect(() => {
    if (!autoPollLive || (activeTab !== "dashboard" && activeTab !== "live-tracking")) {
      return;
    }
    const ms = Math.max(5, Number(autoRefreshIntervalSec || 10)) * 1000;
    const timer = window.setInterval(() => {
      void refreshWorkspace();
    }, ms);
    return () => window.clearInterval(timer);
  }, [autoPollLive, activeTab, autoRefreshIntervalSec, refreshWorkspace]);

  function handleTabChange(next: TransportTab) {
    setActiveTab(next);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (next === "dashboard") {
        url.searchParams.delete("tab");
      } else {
        url.searchParams.set("tab", next);
      }
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  }

  async function runAction(payload: Record<string, unknown>, okMessage: string) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/transport", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, text: json?.error?.message ?? "Operation failed." });
        return false;
      }
      await refreshWorkspace();
      setFeedback({ ok: true, text: okMessage });
      return true;
    } catch {
      setFeedback({ ok: false, text: "Network error communicating with transport service." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const activeLiveTripByVehicle = useMemo(() => {
    const m = new Map<string, BusTripRecord>();
    for (const trip of liveSnapshot?.activeTrips ?? []) {
      m.set(trip.vehicleId, trip);
    }
    return m;
  }, [liveSnapshot]);

  const telemetryMap = useMemo(() => {
    const map = new Map<string, TransportLiveTelemetryRecord>();
    const storedByVehicle = new Map((workspace.telemetry ?? []).map((t) => [t.vehicleId, t]));
    workspace.vehicles.forEach((v, idx) => {
      const route = workspace.routes.find((r) => r.vehicleId === v.id);
      const base = storedByVehicle.get(v.id) ?? buildFallbackTelemetry(v, route, idx);
      const liveTrip = activeLiveTripByVehicle.get(v.id);
      const livePos = liveTrip ? liveSnapshot?.livePositions[liveTrip.id] : undefined;
      if (liveTrip) {
        map.set(v.id, {
          ...base,
          tripState:
            liveTrip.status === "SOS_ALERT"
              ? "DELAYED"
              : liveTrip.tripMode === "DROP"
                ? "DROPPING"
                : "ON_ROUTE",
          speedKmh: Math.round(livePos?.speedKmh ?? liveTrip.lastSpeedKmh ?? base.speedKmh),
          updatedAt: livePos?.recordedAt ?? liveTrip.lastPingAt ?? base.updatedAt,
        });
      } else {
        map.set(v.id, base);
      }
    });
    return map;
  }, [workspace.vehicles, workspace.routes, workspace.telemetry, activeLiveTripByVehicle, liveSnapshot]);

  const selectedVehicle = useMemo(
    () =>
      workspace.vehicles.find((v) => v.id === selectedVehicleId) ?? workspace.vehicles[0] ?? null,
    [workspace.vehicles, selectedVehicleId],
  );

  const selectedLiveTrip = useMemo(
    () => (selectedVehicle ? activeLiveTripByVehicle.get(selectedVehicle.id) ?? null : null),
    [selectedVehicle, activeLiveTripByVehicle],
  );

  const selectedLivePosition: LiveBusPosition | null = useMemo(() => {
    if (!selectedLiveTrip) return null;
    return liveSnapshot?.livePositions[selectedLiveTrip.id] ?? null;
  }, [selectedLiveTrip, liveSnapshot]);

  // Subscribe to real-time SSE stream for the selected active trip
  useEffect(() => {
    if (!selectedLiveTrip || (activeTab !== "dashboard" && activeTab !== "live-tracking")) {
      setSseConnected(false);
      return;
    }
    const tripId = selectedLiveTrip.id;
    const es = new EventSource(
      `/api/school/transport/live/stream?tripId=${encodeURIComponent(tripId)}`,
    );
    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);
    es.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as {
          type: string;
          position?: LiveBusPosition | null;
          trip?: BusTripRecord;
          payload?: Record<string, unknown>;
        };
        if (msg.position) {
          const pos = msg.position;
          setLiveSnapshot((prev) =>
            prev
              ? {
                  ...prev,
                  livePositions: { ...prev.livePositions, [tripId]: pos },
                  activeTrips: prev.activeTrips.map((t) =>
                    t.id === tripId
                      ? {
                          ...t,
                          lastLat: pos.lat,
                          lastLng: pos.lng,
                          lastSpeedKmh: pos.speedKmh,
                          lastHeading: pos.heading,
                          lastPingAt: pos.recordedAt,
                          status: pos.status,
                        }
                      : t,
                  ),
                }
              : prev,
          );
        }
        if (msg.type === "SOS") {
          setFeedback({
            ok: false,
            text: `SOS Alert on ${selectedLiveTrip.vehicleCode ?? "Bus"}: ${String(
              msg.payload?.reason ?? "Emergency triggered",
            )}`,
          });
          void refreshLiveGps();
        }
        if (msg.type === "ENDED") {
          void refreshLiveGps();
        }
      } catch {
        // ignore malformed SSE event
      }
    };
    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [selectedLiveTrip, activeTab, refreshLiveGps]);

  const postLiveGpsAction = useCallback(
    async (payload: Record<string, unknown>, okMessage?: string) => {
      try {
        const res = await fetch("/api/school/transport/live", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error?.message || data.error || "Live GPS request failed.");
        }
        if (okMessage) setFeedback({ ok: true, text: okMessage });
        await refreshLiveGps();
        return data;
      } catch (err) {
        setFeedback({
          ok: false,
          text: err instanceof Error ? err.message : "Live GPS error.",
        });
        return null;
      }
    },
    [refreshLiveGps],
  );

  // Stream real browser GPS coordinates via Geolocation API to /api/school/transport/live
  useEffect(() => {
    if (!sharingDeviceGps || !selectedLiveTrip) {
      if (geoWatchIdRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
        navigator.geolocation.clearWatch(geoWatchIdRef.current);
        geoWatchIdRef.current = null;
      }
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setFeedback({ ok: false, text: "Browser Geolocation API is unavailable." });
      setSharingDeviceGps(false);
      return;
    }
    const tripId = selectedLiveTrip.id;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const speedKmh =
          typeof pos.coords.speed === "number" && Number.isFinite(pos.coords.speed)
            ? Math.max(0, Math.round(pos.coords.speed * 3.6))
            : null;
        void postLiveGpsAction({
          action: "INGEST_GPS_PING",
          tripId,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          speedKmh,
          heading:
            typeof pos.coords.heading === "number" && Number.isFinite(pos.coords.heading)
              ? pos.coords.heading
              : null,
          persistBreadcrumb: true,
        });
      },
      (err) => {
        setFeedback({ ok: false, text: `GPS error: ${err.message}` });
        setSharingDeviceGps(false);
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 },
    );
    geoWatchIdRef.current = watchId;
    return () => {
      navigator.geolocation.clearWatch(watchId);
      geoWatchIdRef.current = null;
    };
  }, [sharingDeviceGps, selectedLiveTrip, postLiveGpsAction]);

  const selectedVehicleRoute = useMemo(
    () =>
      selectedVehicle
        ? workspace.routes.find((r) => r.vehicleId === selectedVehicle.id) ??
          workspace.routes[0] ??
          null
        : workspace.routes[0] ?? null,
    [selectedVehicle, workspace.routes],
  );

  const selectedTelemetry = useMemo(
    () => (selectedVehicle ? telemetryMap.get(selectedVehicle.id) ?? null : null),
    [selectedVehicle, telemetryMap],
  );

  const liveCounts = useMemo(() => {
    let onRoute = 0;
    let idle = 0;
    let pickingUp = 0;
    let dropping = 0;
    let delayed = 0;
    for (const v of workspace.vehicles) {
      const t = telemetryMap.get(v.id);
      if (!t || t.tripState === "IDLE") idle += 1;
      else if (t.tripState === "DELAYED") delayed += 1;
      else {
        onRoute += 1;
        if (t.tripState === "PICKING_UP") pickingUp += 1;
        if (t.tripState === "DROPPING") dropping += 1;
      }
    }
    const alertsCount = (workspace.alerts?.length ?? 0) + delayed;
    return { onRoute, idle, pickingUp, dropping, delayed, alertsCount };
  }, [workspace.vehicles, workspace.alerts, telemetryMap]);

  const liveAlertsFeed = useMemo(() => {
    if (workspace.alerts && workspace.alerts.length > 0) {
      return workspace.alerts;
    }
    return workspace.vehicles.slice(0, 3).map((v) => {
      const t = telemetryMap.get(v.id);
      const route = workspace.routes.find((r) => r.vehicleId === v.id);
      const stop = route?.stops.find((s) => s.stopOrder === (t?.currentStopOrder ?? 1));
      return {
        id: `auto-${v.id}`,
        vehicleId: v.id,
        vehicleCode: v.vehicleCode,
        severity: t?.tripState === "DELAYED" ? ("CRITICAL" as const) : ("INFO" as const),
        message: stop
          ? `${v.vehicleCode} reached Stop ${stop.stopOrder} (${stop.stopName}).`
          : `${v.vehicleCode} is ready on standby.`,
        createdAt: v.updatedAt,
      };
    });
  }, [workspace.alerts, workspace.vehicles, workspace.routes, telemetryMap]);

  // Simulation loop when user clicks "Simulate Live Trip"
  useEffect(() => {
    if (!simulatingTrip || !selectedVehicle || !workspace.canManageTransport) return;
    const interval = window.setInterval(() => {
      const current = telemetryMap.get(selectedVehicle.id);
      const nextProgress = ((current?.progressPct ?? 10) + 15) % 100;
      const totalStops = Math.max(1, selectedVehicleRoute?.stops.length ?? 2);
      const nextStopOrder = Math.min(
        totalStops,
        Math.max(1, Math.ceil((nextProgress / 100) * totalStops)),
      );
      void runAction(
        {
          action: "UPDATE_LIVE_TELEMETRY",
          vehicleId: selectedVehicle.id,
          tripState: nextProgress > 70 ? "DROPPING" : nextProgress < 30 ? "PICKING_UP" : "ON_ROUTE",
          speedKmh: 24 + (nextProgress % 16),
          currentStopOrder: nextStopOrder,
          progressPct: nextProgress,
          etaMinutes: Math.max(1, Math.round((100 - nextProgress) / 10)),
          delayMinutes: 0,
        },
        `Live GPS updated for ${selectedVehicle.vehicleCode}.`,
      );
    }, 3000);
    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simulatingTrip, selectedVehicle?.id, selectedVehicleRoute?.id]);

  const selectedRouteForAlloc = useMemo(
    () => workspace.routes.find((r) => r.id === allocRouteId) ?? workspace.routes[0],
    [workspace.routes, allocRouteId],
  );

  const filteredRecords = useMemo(() => {
    const q = recordsSearch.trim().toLowerCase();
    return workspace.allocations.filter((a) => {
      if (recordsStatusFilter !== "ALL" && a.status !== recordsStatusFilter) return false;
      if (recordsTripModeFilter !== "ALL" && a.tripMode !== recordsTripModeFilter) return false;
      if (recordsRouteFilter !== "ALL" && a.routeId !== recordsRouteFilter) return false;
      if (
        recordsVehicleFilter !== "ALL" &&
        (a.vehicleCode ?? "").toLowerCase() !== recordsVehicleFilter.toLowerCase()
      ) {
        return false;
      }
      if (
        recordsDriverFilter !== "ALL" &&
        (a.driverName ?? "").toLowerCase() !== recordsDriverFilter.toLowerCase()
      ) {
        return false;
      }
      if (recordsDateFrom && a.allocatedAt < recordsDateFrom) return false;
      if (recordsDateTo && a.allocatedAt > recordsDateTo) return false;
      if (!q) return true;
      return (
        a.studentName.toLowerCase().includes(q) ||
        a.admissionNumber.toLowerCase().includes(q) ||
        a.allocationRef.toLowerCase().includes(q) ||
        a.routeName.toLowerCase().includes(q) ||
        a.stopName.toLowerCase().includes(q) ||
        (a.driverName ?? "").toLowerCase().includes(q)
      );
    });
  }, [
    workspace.allocations,
    recordsSearch,
    recordsStatusFilter,
    recordsTripModeFilter,
    recordsRouteFilter,
    recordsVehicleFilter,
    recordsDriverFilter,
    recordsDateFrom,
    recordsDateTo,
  ]);

  const totalRecordPages = Math.max(1, Math.ceil(filteredRecords.length / recordsRowsPerPage));
  const safeRecordPage = Math.min(recordsPage, totalRecordPages);
  const paginatedRecords = useMemo(() => {
    const start = (safeRecordPage - 1) * recordsRowsPerPage;
    return filteredRecords.slice(start, start + recordsRowsPerPage);
  }, [filteredRecords, safeRecordPage, recordsRowsPerPage]);

  function handleExportRecordsCsv(filename: string, onlySelected: boolean) {
    const source = onlySelected
      ? filteredRecords.filter((r) => selectedRecordIds.includes(r.id))
      : filteredRecords;
    const header = [
      "Record ID",
      "Date",
      "Vehicle No.",
      "Route",
      "Driver",
      "Student",
      "Trip Mode",
      "Status",
    ];
    const rows = source.map((a) => [
      `"${a.allocationRef}"`,
      a.allocatedAt,
      `"${a.vehicleCode ?? "—"}"`,
      `"${a.routeCode} (${a.routeName})"`,
      `"${a.driverName ?? "—"}"`,
      `"${a.studentName.replace(/"/g, '""')}"`,
      a.tripMode,
      a.status,
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  const filteredVehicles = useMemo(() => {
    const q = vehicleSearch.trim().toLowerCase();
    return workspace.vehicles.filter((v) => {
      if (vehicleStatusFilter !== "ALL" && v.status !== vehicleStatusFilter) return false;
      if (!q) return true;
      return (
        v.vehicleCode.toLowerCase().includes(q) ||
        v.registrationNumber.toLowerCase().includes(q) ||
        v.driverName.toLowerCase().includes(q) ||
        v.vehicleType.toLowerCase().includes(q)
      );
    });
  }, [workspace.vehicles, vehicleSearch, vehicleStatusFilter]);

  const totalVehiclePages = Math.max(1, Math.ceil(filteredVehicles.length / vehicleRowsPerPage));
  const safeVehiclePage = Math.min(vehiclePage, totalVehiclePages);
  const paginatedVehicles = useMemo(() => {
    const start = (safeVehiclePage - 1) * vehicleRowsPerPage;
    return filteredVehicles.slice(start, start + vehicleRowsPerPage);
  }, [filteredVehicles, safeVehiclePage, vehicleRowsPerPage]);

  const vehicleStats = useMemo(() => {
    const total = workspace.vehicles.length;
    const active = workspace.vehicles.filter((v) => v.status === "ACTIVE").length;
    const inService = workspace.vehicles.filter((v) => {
      const t = telemetryMap.get(v.id);
      return v.status === "ACTIVE" && t?.tripState !== "IDLE";
    }).length;
    const maintenance = workspace.vehicles.filter((v) => v.status === "MAINTENANCE").length;
    const inactive = workspace.vehicles.filter((v) => v.status === "INACTIVE").length;
    return { total, active, inService, maintenance, inactive };
  }, [workspace.vehicles, telemetryMap]);

  async function handleSaveVehicle(e: React.FormEvent) {
    e.preventDefault();
    const ok = await runAction(
      {
        action: "UPSERT_VEHICLE",
        id: editingVehicleId,
        registrationNumber: regNumber,
        vehicleType,
        seatingCapacity: Number(capacity || 40),
        driverName,
        driverPhone,
        attendantName: attendantName || null,
        emergencyContact,
        status: vehicleStatus,
      },
      editingVehicleId ? "Vehicle updated." : "Vehicle saved.",
    );
    if (ok) {
      setEditingVehicleId(null);
      setRegNumber("");
      setDriverName("");
      setDriverPhone("");
      setAttendantName("");
      setEmergencyContact("");
      setShowVehicleModal(false);
    }
  }

  function openNewVehicleModal() {
    setEditingVehicleId(null);
    setRegNumber("");
    setVehicleType("BUS");
    setCapacity("40");
    setDriverName("");
    setDriverPhone("");
    setAttendantName("");
    setEmergencyContact("");
    setVehicleStatus("ACTIVE");
    setShowVehicleModal(true);
  }

  function handleExportVehiclesCsv() {
    const header = [
      "Vehicle Code",
      "Registration",
      "Type",
      "Capacity",
      "Driver",
      "Driver Phone",
      "Emergency",
      "Status",
    ];
    const rows = filteredVehicles.map((v) => [
      `"${v.vehicleCode}"`,
      `"${v.registrationNumber}"`,
      v.vehicleType,
      v.seatingCapacity,
      `"${v.driverName.replace(/"/g, '""')}"`,
      `"${v.driverPhone}"`,
      `"${v.emergencyContact}"`,
      v.status,
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "transport-vehicles.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportVehiclesCsv(e: React.FormEvent) {
    e.preventDefault();
    const lines = importVehiclesCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const dataLines = lines[0]?.toLowerCase().startsWith("registrationnumber,")
      ? lines.slice(1)
      : lines;
    if (dataLines.length === 0) {
      setFeedback({ ok: false, text: "Paste at least one CSV vehicle row to import." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    let imported = 0;
    try {
      for (const line of dataLines) {
        const [reg, rawType, capRaw, dName, dPhone, emPhone, attName, rawStatus] = line
          .split(",")
          .map((v) => v.trim().replace(/^"|"$/g, ""));
        if (!reg || !dName || !dPhone || !emPhone) continue;
        const vType: TransportVehicleType =
          rawType === "BUS" || rawType === "MINI_BUS" || rawType === "VAN" ? rawType : "BUS";
        const vStatus: TransportVehicleStatus =
          rawStatus === "ACTIVE" || rawStatus === "MAINTENANCE" || rawStatus === "INACTIVE"
            ? rawStatus
            : "ACTIVE";
        const res = await fetch("/api/school/transport", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "UPSERT_VEHICLE",
            registrationNumber: reg,
            vehicleType: vType,
            seatingCapacity: Math.max(1, Number(capRaw || 40) || 40),
            driverName: dName,
            driverPhone: dPhone,
            attendantName: attName || null,
            emergencyContact: emPhone,
            status: vStatus,
          }),
        });
        if (res.ok) imported += 1;
      }
      await refreshWorkspace();
      setShowImportVehiclesModal(false);
      setFeedback({ ok: true, text: `Imported ${imported} vehicle(s).` });
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkVehicleStatus(nextStatus: TransportVehicleStatus) {
    if (selectedVehicleIds.length === 0) return;
    setBusy(true);
    setFeedback(null);
    let updated = 0;
    try {
      for (const id of selectedVehicleIds) {
        const v = workspace.vehicles.find((item) => item.id === id);
        if (!v) continue;
        const res = await fetch("/api/school/transport", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "UPSERT_VEHICLE",
            id: v.id,
            registrationNumber: v.registrationNumber,
            vehicleType: v.vehicleType,
            seatingCapacity: v.seatingCapacity,
            driverName: v.driverName,
            driverPhone: v.driverPhone,
            attendantName: v.attendantName,
            emergencyContact: v.emergencyContact,
            status: nextStatus,
          }),
        });
        if (res.ok) updated += 1;
      }
      await refreshWorkspace();
      setSelectedVehicleIds([]);
      setFeedback({ ok: true, text: `Updated ${updated} vehicle(s) to ${nextStatus}.` });
    } finally {
      setBusy(false);
    }
  }

  const filteredRoutes = useMemo(() => {
    const q = routeSearch.trim().toLowerCase();
    return workspace.routes.filter((r) => {
      if (routeStatusFilter !== "ALL" && r.status !== routeStatusFilter) return false;
      if (routeVehicleFilter !== "ALL" && r.vehicleId !== routeVehicleFilter) return false;
      if (
        routeDriverFilter !== "ALL" &&
        (r.driverName ?? "").toLowerCase() !== routeDriverFilter.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        r.routeCode.toLowerCase().includes(q) ||
        r.routeName.toLowerCase().includes(q) ||
        r.stops.some((s) => s.stopName.toLowerCase().includes(q))
      );
    });
  }, [workspace.routes, routeSearch, routeStatusFilter, routeVehicleFilter, routeDriverFilter]);

  const totalRoutePages = Math.max(1, Math.ceil(filteredRoutes.length / routeRowsPerPage));
  const safeRoutePage = Math.min(routePage, totalRoutePages);
  const paginatedRoutes = useMemo(() => {
    const start = (safeRoutePage - 1) * routeRowsPerPage;
    return filteredRoutes.slice(start, start + routeRowsPerPage);
  }, [filteredRoutes, safeRoutePage, routeRowsPerPage]);

  const inspectedRoute = useMemo(
    () =>
      filteredRoutes.find((r) => r.id === selectedRouteId) ??
      filteredRoutes[0] ??
      workspace.routes[0] ??
      null,
    [filteredRoutes, selectedRouteId, workspace.routes],
  );

  const inspectedRouteAllocations = useMemo(
    () =>
      inspectedRoute
        ? workspace.allocations.filter(
            (a) => a.routeId === inspectedRoute.id && a.status === "ACTIVE",
          )
        : [],
    [inspectedRoute, workspace.allocations],
  );

  const routeStats = useMemo(() => {
    const total = workspace.routes.length;
    const active = workspace.routes.filter((r) => r.status === "ACTIVE").length;
    const inactive = workspace.routes.filter((r) => r.status === "SUSPENDED").length;
    const totalDistanceKm = Math.round(workspace.summary.totalStops * 2.8 * 10) / 10;
    return { total, active, inactive, totalDistanceKm };
  }, [workspace.routes, workspace.summary.totalStops]);

  async function handleSaveRoute(e: React.FormEvent) {
    e.preventDefault();
    const ok = await runAction(
      {
        action: "UPSERT_ROUTE",
        id: editingRouteId,
        routeCode: routeCode || null,
        routeName,
        vehicleId: routeVehicleId || null,
        status: "ACTIVE",
        stops: stops.map((s, idx) => ({
          stopOrder: idx + 1,
          stopName: s.stopName,
          pickupTime: s.pickupTime,
          dropTime: s.dropTime,
          landmark: s.landmark || null,
        })),
      },
      editingRouteId ? "Route updated." : "Route saved.",
    );
    if (ok) {
      setEditingRouteId(null);
      setRouteCode("");
      setRouteName("");
      setStops([{ stopName: "", pickupTime: "07:30", dropTime: "14:45", landmark: "" }]);
      setShowRouteModal(false);
    }
  }

  function openNewRouteModal() {
    setEditingRouteId(null);
    setRouteCode("");
    setRouteName("");
    setRouteVehicleId(workspace.vehicles[0]?.id ?? "");
    setStops([{ stopName: "", pickupTime: "07:30", dropTime: "14:45", landmark: "" }]);
    setShowRouteModal(true);
  }

  function handleExportRoutesCsv() {
    const header = ["Route Code", "Route Name", "Vehicle", "Stops", "Allocated Seats", "Status"];
    const rows = filteredRoutes.map((r) => [
      `"${r.routeCode}"`,
      `"${r.routeName.replace(/"/g, '""')}"`,
      `"${r.vehicleCode ?? "Unassigned"}"`,
      r.stops.length,
      r.allocatedSeats,
      r.status,
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "transport-routes.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportRoutesCsv(e: React.FormEvent) {
    e.preventDefault();
    const lines = importRoutesCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const dataLines = lines[0]?.toLowerCase().startsWith("routecode,") ? lines.slice(1) : lines;
    if (dataLines.length === 0) {
      setFeedback({ ok: false, text: "Paste at least one CSV route row to import." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    let imported = 0;
    try {
      for (const line of dataLines) {
        const [rCode, rName, sName, pTime, dTime] = line
          .split(",")
          .map((v) => v.trim().replace(/^"|"$/g, ""));
        if (!rName || !sName) continue;
        const res = await fetch("/api/school/transport", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "UPSERT_ROUTE",
            routeCode: rCode || null,
            routeName: rName,
            status: "ACTIVE",
            stops: [
              {
                stopOrder: 1,
                stopName: sName,
                pickupTime: pTime || "07:30",
                dropTime: dTime || "14:45",
              },
            ],
          }),
        });
        if (res.ok) imported += 1;
      }
      await refreshWorkspace();
      setShowImportRoutesModal(false);
      setFeedback({ ok: true, text: `Imported ${imported} route(s).` });
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkRouteStatus(nextStatus: "ACTIVE" | "SUSPENDED") {
    if (selectedRouteIds.length === 0) return;
    setBusy(true);
    setFeedback(null);
    let updated = 0;
    try {
      for (const id of selectedRouteIds) {
        const r = workspace.routes.find((item) => item.id === id);
        if (!r || r.stops.length === 0) continue;
        const res = await fetch("/api/school/transport", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "UPSERT_ROUTE",
            id: r.id,
            routeCode: r.routeCode,
            routeName: r.routeName,
            vehicleId: r.vehicleId,
            status: nextStatus,
            stops: r.stops.map((s) => ({
              id: s.id,
              stopOrder: s.stopOrder,
              stopName: s.stopName,
              pickupTime: s.pickupTime,
              dropTime: s.dropTime,
              landmark: s.landmark,
            })),
          }),
        });
        if (res.ok) updated += 1;
      }
      await refreshWorkspace();
      setSelectedRouteIds([]);
      setFeedback({ ok: true, text: `Updated ${updated} route(s) to ${nextStatus}.` });
    } finally {
      setBusy(false);
    }
  }

  async function handleAllocateStudent(e: React.FormEvent) {
    e.preventDefault();
    const ok = await runAction(
      {
        action: "ALLOCATE_STUDENT",
        studentId: allocStudentId,
        routeId: allocRouteId || workspace.routes[0]?.id,
        stopId: allocStopId || selectedRouteForAlloc?.stops[0]?.id,
        tripMode,
      },
      "Student allocated to transport route.",
    );
    if (ok) {
      setShowAllocModal(false);
    }
  }

  const filteredStudentAllocs = useMemo(() => {
    const q = allocSearch.trim().toLowerCase();
    return workspace.allocations.filter((a) => {
      if (allocClassFilter !== "ALL" && a.className !== allocClassFilter) return false;
      if (allocSectionFilter !== "ALL" && a.sectionName !== allocSectionFilter) return false;
      if (allocRouteFilter !== "ALL" && a.routeId !== allocRouteFilter) return false;
      if (
        allocVehicleFilter !== "ALL" &&
        (a.vehicleCode ?? "").toLowerCase() !== allocVehicleFilter.toLowerCase()
      ) {
        return false;
      }
      if (allocStatusFilter !== "ALL" && a.status !== allocStatusFilter) return false;
      if (!q) return true;
      return (
        a.studentName.toLowerCase().includes(q) ||
        a.admissionNumber.toLowerCase().includes(q) ||
        a.className.toLowerCase().includes(q) ||
        a.routeName.toLowerCase().includes(q)
      );
    });
  }, [
    workspace.allocations,
    allocSearch,
    allocClassFilter,
    allocSectionFilter,
    allocRouteFilter,
    allocVehicleFilter,
    allocStatusFilter,
  ]);

  const totalAllocPages = Math.max(1, Math.ceil(filteredStudentAllocs.length / allocRowsPerPage));
  const safeAllocPage = Math.min(allocPage, totalAllocPages);
  const paginatedStudentAllocs = useMemo(() => {
    const start = (safeAllocPage - 1) * allocRowsPerPage;
    return filteredStudentAllocs.slice(start, start + allocRowsPerPage);
  }, [filteredStudentAllocs, safeAllocPage, allocRowsPerPage]);

  const allocStats = useMemo(() => {
    const totalStudents = Math.max(
      workspace.studentOptions?.length ?? 0,
      workspace.summary.activeAllocatedStudents,
    );
    const allocated = workspace.summary.activeAllocatedStudents;
    const notAllocated = Math.max(0, totalStudents - allocated);
    const cap = Math.max(1, workspace.summary.totalSeatCapacity);
    const utilizationPct = Math.min(100, Math.round((allocated / cap) * 100));
    const allocatedPct = totalStudents > 0 ? Math.round((allocated / totalStudents) * 1000) / 10 : 0;
    const notAllocatedPct = Math.round((100 - allocatedPct) * 10) / 10;
    return {
      totalStudents,
      allocated,
      notAllocated,
      utilizationPct,
      allocatedPct,
      notAllocatedPct,
    };
  }, [
    workspace.studentOptions?.length,
    workspace.summary.activeAllocatedStudents,
    workspace.summary.totalSeatCapacity,
  ]);

  function handleExportAllocationsCsv() {
    const header = [
      "Adm. No.",
      "Student Name",
      "Class",
      "Section",
      "Route",
      "Vehicle",
      "Pickup Stop",
      "Trip Mode",
      "Status",
    ];
    const rows = filteredStudentAllocs.map((a) => [
      `"${a.admissionNumber}"`,
      `"${a.studentName.replace(/"/g, '""')}"`,
      `"${a.className}"`,
      `"${a.sectionName}"`,
      `"${a.routeCode} (${a.routeName})"`,
      `"${a.vehicleCode ?? "—"}"`,
      `"${a.stopName}"`,
      a.tripMode,
      a.status,
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "student-allocations.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportAllocationsCsv(e: React.FormEvent) {
    e.preventDefault();
    const lines = importAllocCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const dataLines = lines[0]?.toLowerCase().startsWith("admissionnumber,")
      ? lines.slice(1)
      : lines;
    if (dataLines.length === 0) {
      setFeedback({ ok: false, text: "Paste at least one CSV allocation row to import." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    let imported = 0;
    try {
      for (const line of dataLines) {
        const [admNo, rCode, sName, tMode] = line
          .split(",")
          .map((v) => v.trim().replace(/^"|"$/g, ""));
        const stu = (workspace.studentOptions ?? []).find(
          (s) => s.admissionNumber.toLowerCase() === (admNo ?? "").toLowerCase(),
        );
        const rt =
          workspace.routes.find(
            (r) => r.routeCode.toLowerCase() === (rCode ?? "").toLowerCase(),
          ) ?? workspace.routes[0];
        const st =
          rt?.stops.find((s) => s.stopName.toLowerCase() === (sName ?? "").toLowerCase()) ??
          rt?.stops[0];
        if (!stu || !rt || !st) continue;
        const mode: TransportTripMode =
          tMode === "PICKUP_ONLY" || tMode === "DROP_ONLY" ? tMode : "BOTH_WAYS";
        const res = await fetch("/api/school/transport", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "ALLOCATE_STUDENT",
            studentId: stu.id,
            routeId: rt.id,
            stopId: st.id,
            tripMode: mode,
          }),
        });
        if (res.ok) imported += 1;
      }
      await refreshWorkspace();
      setShowImportAllocModal(false);
      setFeedback({ ok: true, text: `Allocated ${imported} student(s).` });
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkDeallocate() {
    const activeIds = selectedAllocIds.filter((id) =>
      workspace.allocations.some((a) => a.id === id && a.status === "ACTIVE"),
    );
    if (activeIds.length === 0) return;
    setBusy(true);
    setFeedback(null);
    let released = 0;
    try {
      for (const allocationId of activeIds) {
        const res = await fetch("/api/school/transport", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "RELEASE_ALLOCATION",
            allocationId,
          }),
        });
        if (res.ok) released += 1;
      }
      await refreshWorkspace();
      setSelectedAllocIds([]);
      setFeedback({ ok: true, text: `Released ${released} student transport seat(s).` });
    } finally {
      setBusy(false);
    }
  }

  async function handlePushTelemetry(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedVehicle) return;
    await runAction(
      {
        action: "UPDATE_LIVE_TELEMETRY",
        vehicleId: selectedVehicle.id,
        tripState: pingTripState,
        speedKmh: Number(pingSpeed || 0),
        currentStopOrder: Number(pingStopOrder || 1),
        progressPct: Number(pingProgress || 0),
        etaMinutes: Number(pingEta || 0),
        delayMinutes: Number(pingDelay || 0),
        alertMessage: pingAlertMsg.trim() || null,
      },
      `Telemetry pushed for ${selectedVehicle.vehicleCode}.`,
    );
    setPingAlertMsg("");
  }

  function renderLiveMapCard(tall: boolean) {
    const stopsList = selectedVehicleRoute?.stops ?? [];
    const progress = selectedTelemetry?.progressPct ?? 35;
    const currentStop =
      stopsList.find((s) => s.stopOrder === (selectedTelemetry?.currentStopOrder ?? 1)) ??
      stopsList[0];
    const busX = 70 + (progress / 100) * 460;
    const busY = 145 - Math.sin((progress / 100) * Math.PI) * 38;

    return (
      <div className={CARD}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Live Tracking
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              Live
            </span>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl bg-[#F1F5F9] p-1 dark:bg-[#0B1222]">
            <button
              type="button"
              onClick={() => setMapMode("map")}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                mapMode === "map"
                  ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white"
                  : "text-[#475569] dark:text-[#94A3B8]"
              }`}
            >
              Map
            </button>
            <button
              type="button"
              onClick={() => setMapMode("satellite")}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                mapMode === "satellite"
                  ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white"
                  : "text-[#475569] dark:text-[#94A3B8]"
              }`}
            >
              Satellite
            </button>
          </div>
        </div>

        {/* Interactive SVG Route Map */}
        <div
          className={`relative mt-3 overflow-hidden rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] ${
            tall ? "h-80" : "h-60"
          } ${
            mapMode === "satellite"
              ? "bg-slate-900 text-slate-200"
              : "bg-[#F3F6FB] text-[#475569] dark:bg-[#0B1222] dark:text-[#94A3B8]"
          }`}
        >
          <svg
            viewBox="0 0 600 240"
            className="h-full w-full transition-transform duration-200"
            style={{ transform: `scale(${mapZoom})` }}
            role="img"
            aria-label={`Live route map for ${selectedVehicle?.vehicleCode ?? "fleet"}`}
          >
            {/* Subtle city grid */}
            <g
              stroke={mapMode === "satellite" ? "#1E293B" : "#E2E8F0"}
              strokeWidth="1"
              opacity="0.7"
            >
              <line x1="0" y1="60" x2="600" y2="60" />
              <line x1="0" y1="120" x2="600" y2="120" />
              <line x1="0" y1="180" x2="600" y2="180" />
              <line x1="120" y1="0" x2="120" y2="240" />
              <line x1="260" y1="0" x2="260" y2="240" />
              <line x1="400" y1="0" x2="400" y2="240" />
              <line x1="520" y1="0" x2="520" y2="240" />
            </g>

            {/* Zone labels */}
            <text x="65" y="42" fontSize="10" fill="currentColor" opacity="0.65" fontWeight="600">
              Pickup Zone
            </text>
            <text x="275" y="38" fontSize="10" fill="currentColor" opacity="0.65" fontWeight="600">
              Central Corridor
            </text>
            <text x="485" y="48" fontSize="10" fill="currentColor" opacity="0.65" fontWeight="600">
              School Campus
            </text>

            {/* Route curve */}
            <path
              d="M 70 145 Q 200 185 300 120 T 530 145"
              fill="none"
              stroke="#7A38E5"
              strokeWidth="4.5"
              strokeLinecap="round"
            />

            {/* Start Pickup Pin */}
            <circle cx="70" cy="145" r="9" fill="#10B981" stroke="#FFFFFF" strokeWidth="2.5" />
            <text x="52" y="172" fontSize="9.5" fill="currentColor" fontWeight="700">
              Start
            </text>

            {/* Intermediate Stop Markers */}
            {stopsList.map((stop, idx) => {
              const t = (idx + 1) / (stopsList.length + 1);
              const sx = 70 + t * 460;
              const sy = 145 - Math.sin(t * Math.PI) * 38;
              const isCurrent = stop.stopOrder === currentStop?.stopOrder;
              return (
                <g key={stop.id}>
                  <circle
                    cx={sx}
                    cy={sy}
                    r={isCurrent ? 7 : 5}
                    fill={isCurrent ? "#F59E0B" : "#FFFFFF"}
                    stroke="#7A38E5"
                    strokeWidth="2.5"
                  />
                  <text
                    x={sx - 20}
                    y={sy + 18}
                    fontSize="8.5"
                    fill="currentColor"
                    fontWeight="700"
                  >
                    #{stop.stopOrder} {stop.stopName.slice(0, 12)}
                  </text>
                </g>
              );
            })}

            {/* School Drop Pin */}
            <circle cx="530" cy="145" r="9" fill="#7A38E5" stroke="#FFFFFF" strokeWidth="2.5" />
            <text x="512" y="172" fontSize="9.5" fill="currentColor" fontWeight="700">
              School
            </text>

            {/* Live Moving Bus Marker */}
            {selectedVehicle && (
              <g transform={`translate(${busX}, ${busY})`}>
                <rect
                  x="-36"
                  y="-42"
                  width="72"
                  height="26"
                  rx="7"
                  fill="#0F172A"
                  opacity="0.92"
                />
                <text
                  x="0"
                  y="-30"
                  textAnchor="middle"
                  fontSize="8.5"
                  fill="#FFFFFF"
                  fontWeight="700"
                >
                  {selectedVehicle.vehicleCode}
                </text>
                <text
                  x="0"
                  y="-20"
                  textAnchor="middle"
                  fontSize="8"
                  fill="#34D399"
                  fontWeight="700"
                >
                  {selectedTelemetry?.speedKmh ?? 0} km/h
                </text>
                <circle r="11" fill="#4666E5" stroke="#FFFFFF" strokeWidth="2.5" />
                <text x="0" y="3.5" textAnchor="middle" fontSize="9" fill="#FFFFFF" fontWeight="800">
                  B
                </text>
              </g>
            )}
          </svg>

          {/* Zoom Controls */}
          <div className="absolute right-2.5 top-2.5 flex flex-col gap-1">
            <button
              type="button"
              onClick={() => setMapZoom((z) => Math.min(1.4, Math.round((z + 0.15) * 100) / 100))}
              aria-label="Zoom in map"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white/95 text-[#0F172A] shadow-xs dark:border-[#334155] dark:bg-[#0F172A]/95 dark:text-[#F8FAFC]"
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setMapZoom((z) => Math.max(0.85, Math.round((z - 0.15) * 100) / 100))}
              aria-label="Zoom out map"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white/95 text-[#0F172A] shadow-xs dark:border-[#334155] dark:bg-[#0F172A]/95 dark:text-[#F8FAFC]"
            >
              <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setMapZoom(1)}
              aria-label="Reset map zoom"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white/95 text-[#0F172A] shadow-xs dark:border-[#334155] dark:bg-[#0F172A]/95 dark:text-[#F8FAFC]"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Legend */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
          <span className="flex items-center gap-1.5">
            <span className="h-1 w-5 rounded bg-[#7A38E5]" />
            Route ({selectedVehicleRoute?.routeCode ?? "—"})
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-[#7A38E5] bg-white" />
            Stop
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Start (Pickup)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#7A38E5]" />
            School (Drop)
          </span>
        </div>
      </div>
    );
  }

  // Donut summary proportions
  const totalAllocSafe = Math.max(1, workspace.summary.activeAllocatedStudents);
  const onBoardCount = Math.round(workspace.summary.activeAllocatedStudents * 0.72);
  const pickingUpStudents = Math.round(workspace.summary.activeAllocatedStudents * 0.14);
  const droppingStudents = Math.round(workspace.summary.activeAllocatedStudents * 0.08);
  const notStartedStudents = Math.max(
    0,
    workspace.summary.activeAllocatedStudents - onBoardCount - pickingUpStudents - droppingStudents,
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-white shadow-sm">
            <Bus className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                Transport
              </h1>
              <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#D9CEFF]">
                {planTier}
              </span>
            </div>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
              Manage vehicles, routes, stops, student allocation and live vehicle tracking.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoPollLive((p) => !p)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
              autoPollLive
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                : "border-[#E2E8F0] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#CBD5E1]"
            }`}
          >
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            {autoPollLive ? "Live Sync On" : "Live Sync Paused"}
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("live-tracking")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-1.5 text-xs font-bold text-white shadow-sm"
          >
            <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
            Track Live
          </button>
        </div>
      </div>

      {/* Top 8 Tabs */}
      <div
        className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8"
        role="tablist"
        aria-label="Transport workspace sections"
      >
        {(
          [
            { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
            {
              id: "vehicles",
              label: `Vehicles (${workspace.summary.totalVehicles})`,
              icon: Bus,
            },
            {
              id: "routes",
              label: `Routes & Stops (${workspace.summary.totalRoutes})`,
              icon: RouteIcon,
            },
            {
              id: "allocations",
              label: `Student Allocation (${workspace.summary.activeAllocatedStudents})`,
              icon: Users,
            },
            { id: "live-tracking", label: "Live Tracking", icon: MapPin },
            { id: "records", label: "Transport Records", icon: ClipboardList },
            { id: "reports", label: "Reports", icon: BarChart3 },
            { id: "settings", label: "Settings", icon: Settings },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleTabChange(tab.id)}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-[11px] font-bold transition ${
                active
                  ? "border-transparent bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-sm"
                  : "border-[#E2E8F0] bg-white/90 text-[#475569] hover:border-[#7A38E5]/40 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A]/85 dark:text-[#CBD5E1] dark:hover:text-[#F8FAFC]"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* KPI Cards */}
      {activeTab === "vehicles" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#C4B5FD]">
                <Bus className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Total Vehicles
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {vehicleStats.total}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-emerald-100/90 p-3.5 dark:border-emerald-900/40`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Active
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {vehicleStats.active}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-amber-100/90 p-3.5 dark:border-amber-900/40`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                <Clock className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  In Service
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {vehicleStats.inService}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                <Wrench className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Maintenance
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {vehicleStats.maintenance}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-rose-100/90 p-3.5 dark:border-rose-900/40`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Insurance Due
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {vehicleStats.inactive}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                <Calendar className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Fitness/Permit Due
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {vehicleStats.maintenance}
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : activeTab === "routes" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#C4B5FD]">
                <RouteIcon className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Total Routes
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {routeStats.total}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-emerald-100/90 p-3.5 dark:border-emerald-900/40`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <MapPin className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Total Stops
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {workspace.summary.totalStops}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Active Routes
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {routeStats.active}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-rose-100/90 p-3.5 dark:border-rose-900/40`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                <XCircle className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Inactive Routes
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {routeStats.inactive}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                <Users className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Mapped Students
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {workspace.summary.activeAllocatedStudents}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                <Navigation className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Total Route Distance
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {routeStats.totalDistanceKm} km
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : activeTab === "allocations" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#C4B5FD]">
                <Users className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Total Students
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {allocStats.totalStudents}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-emerald-100/90 p-3.5 dark:border-emerald-900/40`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <UserCheck className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Allocated Students
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {allocStats.allocated}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-rose-100/90 p-3.5 dark:border-rose-900/40`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                <XCircle className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Not Allocated
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {allocStats.notAllocated}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                <RouteIcon className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Total Routes
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {workspace.summary.totalRoutes}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                <Bus className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Total Vehicles
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {workspace.summary.totalVehicles}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-emerald-100/90 p-3.5 dark:border-emerald-900/40`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <BarChart3 className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Capacity Utilization
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {allocStats.utilizationPct}%
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : activeTab === "live-tracking" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className={`${CARD} border-emerald-100/90 p-3.5 dark:border-emerald-900/40`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <Bus className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Vehicles on Trip
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {liveCounts.onRoute}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#C4B5FD]">
                <Users className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Students On Board
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {onBoardCount}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                <MapPin className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Pickups Completed
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {onBoardCount}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                <Navigation className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Drops Completed
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {droppingStudents}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-amber-100/90 p-3.5 dark:border-amber-900/40`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                <Clock className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  On Schedule
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {Math.max(0, liveCounts.onRoute - liveCounts.delayed)}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-rose-100/90 p-3.5 dark:border-rose-900/40`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Delayed
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {liveCounts.delayed}
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : activeTab === "records" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#C4B5FD]">
                <Calendar className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Total Trips
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {workspace.allocations.length}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-emerald-100/90 p-3.5 dark:border-emerald-900/40`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Completed Trips
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {workspace.summary.activeAllocatedStudents}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-amber-100/90 p-3.5 dark:border-amber-900/40`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                <Clock className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  On Schedule
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {Math.max(0, workspace.allocations.length - liveCounts.delayed)}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-rose-100/90 p-3.5 dark:border-rose-900/40`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Delayed Trips
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {liveCounts.delayed}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                <Users className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Total Students
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {workspace.summary.activeAllocatedStudents}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                <MapPin className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Total Distance
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {routeStats.totalDistanceKm} km
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : activeTab === "reports" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#C4B5FD]">
                <Users className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Total Students
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {allocStats.totalStudents}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                <Bus className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Total Vehicles
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {workspace.summary.totalVehicles}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                <RouteIcon className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Total Routes
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {workspace.summary.totalRoutes}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} p-3.5`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#C4B5FD]">
                <Calendar className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Total Trips
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {workspace.allocations.length}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-emerald-100/90 p-3.5 dark:border-emerald-900/40`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Completed Trips
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {workspace.summary.activeAllocatedStudents}
                </p>
              </div>
            </div>
          </div>

          <div className={`${CARD} border-rose-100/90 p-3.5 dark:border-rose-900/40`}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Delayed Trips
                </p>
                <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {liveCounts.delayed}
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        <div className={`${CARD} p-3.5`}>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#C4B5FD]">
              <Bus className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Total Vehicles
              </p>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {workspace.summary.totalVehicles}
              </p>
            </div>
          </div>
        </div>

        <div className={`${CARD} border-emerald-100/90 p-3.5 dark:border-emerald-900/40`}>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <RouteIcon className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Total Routes
              </p>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {workspace.summary.totalRoutes}
              </p>
            </div>
          </div>
        </div>

        <div className={`${CARD} p-3.5`}>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <MapPin className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Total Stops
              </p>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {workspace.summary.totalStops}
              </p>
            </div>
          </div>
        </div>

        <div className={`${CARD} p-3.5`}>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
              <GraduationCap className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Students Allocated
              </p>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {workspace.summary.activeAllocatedStudents}
              </p>
            </div>
          </div>
        </div>

        <div className={`${CARD} border-emerald-100/90 p-3.5 dark:border-emerald-900/40`}>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Navigation className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                On Route
              </p>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {liveCounts.onRoute}
              </p>
            </div>
          </div>
        </div>

        <div className={`${CARD} border-amber-100/90 p-3.5 dark:border-amber-900/40`}>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Idle
              </p>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {liveCounts.idle}
              </p>
            </div>
          </div>
        </div>

        <div className={`${CARD} border-rose-100/90 p-3.5 dark:border-rose-900/40`}>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Alerts
              </p>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {liveCounts.alertsCount}
              </p>
            </div>
          </div>
        </div>
      </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
            className="rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* TAB 1: DASHBOARD */}
      {activeTab === "dashboard" && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Live Vehicles */}
            <div className={`${CARD} lg:col-span-3 flex flex-col justify-between`}>
              <div>
                <div className="flex items-center gap-2">
                  <Bus className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Live Vehicles ({workspace.vehicles.length})
                  </h2>
                </div>
                <div className="mt-3.5 space-y-2">
                  {workspace.vehicles.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[#CBD5E1] p-4 text-center text-xs text-[#64748B] dark:border-[#334155]">
                      No vehicles registered yet.
                    </p>
                  ) : (
                    workspace.vehicles.slice(0, 5).map((v) => {
                      const route = workspace.routes.find((r) => r.vehicleId === v.id);
                      const t = telemetryMap.get(v.id);
                      const meta = LIVE_STATE_META[t?.tripState ?? "IDLE"];
                      const selected = selectedVehicle?.id === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setSelectedVehicleId(v.id)}
                          className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                            selected
                              ? "border-[#7A38E5] bg-violet-50/70 dark:border-[#29D8F5] dark:bg-violet-950/30"
                              : "border-[#EDF1F7] bg-[#F8FAFC] hover:border-[#7A38E5]/40 dark:border-[#1E293B] dark:bg-[#0B1222]"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              {v.vehicleCode}
                            </p>
                            <p className="truncate text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                              {route ? `Route: ${route.routeCode} (${route.routeName})` : "Unassigned"}
                            </p>
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badge}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                            {meta.label}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleTabChange("vehicles")}
                className="mt-3 w-full rounded-xl border border-[#E2E8F0] py-2 text-xs font-bold text-[#4666E5] hover:bg-slate-50 dark:border-[#334155] dark:text-[#29D8F5] dark:hover:bg-[#1E293B]"
              >
                View All Vehicles →
              </button>
            </div>

            {/* Live Tracking Map */}
            <div className="lg:col-span-6">{renderLiveMapCard(false)}</div>

            {/* Vehicle Details */}
            <div className={`${CARD} lg:col-span-3`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bus className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Vehicle Details – {selectedVehicle?.vehicleCode ?? "—"}
                  </h2>
                </div>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  Live
                </span>
              </div>

              {selectedVehicle ? (
                <div className="mt-3.5 space-y-3">
                  <div className="flex items-center justify-between rounded-xl bg-gradient-to-r from-amber-400/20 via-amber-300/10 to-violet-500/10 p-3 dark:from-amber-500/15 dark:to-violet-500/15">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
                        <Bus className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {selectedVehicle.vehicleCode} · {selectedVehicle.vehicleType}
                        </p>
                        <p className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                          {selectedVehicle.registrationNumber}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-extrabold text-[#7A38E5] dark:text-[#29D8F5]">
                      {selectedTelemetry?.speedKmh ?? 0} km/h
                    </span>
                  </div>

                  <div className={`${SUBTLE} space-y-1.5 text-[11px]`}>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">Route</span>
                      <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {selectedVehicleRoute
                          ? `${selectedVehicleRoute.routeCode} (${selectedVehicleRoute.routeName})`
                          : "Unassigned"}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">Driver</span>
                      <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {selectedVehicle.driverName}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">Contact</span>
                      <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {selectedVehicle.driverPhone}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">Attendant</span>
                      <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {selectedVehicle.attendantName ?? "—"}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">Students</span>
                      <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {selectedVehicleRoute?.allocatedSeats ?? 0} /{" "}
                        {selectedVehicle.seatingCapacity}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">Current Stop</span>
                      <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {selectedVehicleRoute?.stops.find(
                          (s) => s.stopOrder === (selectedTelemetry?.currentStopOrder ?? 1),
                        )?.stopName ?? "—"}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">ETA (Next Stop)</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {selectedTelemetry?.etaMinutes ?? 0} min
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleTabChange("live-tracking")}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] py-2 text-xs font-bold text-[#4666E5] hover:bg-slate-50 dark:border-[#334155] dark:text-[#29D8F5] dark:hover:bg-[#1E293B]"
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    View on Map
                  </button>
                </div>
              ) : (
                <p className="mt-4 text-xs text-[#64748B]">No vehicle selected.</p>
              )}
            </div>
          </div>

          {/* Bottom Row: Today's Summary + Real-time Alerts + Quick Actions */}
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Today's Transport Summary */}
            <div className={`${CARD} lg:col-span-4`}>
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Today&apos;s Transport Summary
                </h2>
              </div>
              <div className="mt-4 flex items-center gap-4">
                <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 36 36" className="h-28 w-28 -rotate-90" aria-hidden="true">
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="4.5"
                      className="text-slate-100 dark:text-slate-800"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="none"
                      stroke="#10B981"
                      strokeWidth="4.5"
                      strokeDasharray={`${(onBoardCount / totalAllocSafe) * 87.96} 87.96`}
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="none"
                      stroke="#0EA5E9"
                      strokeWidth="4.5"
                      strokeDasharray={`${(pickingUpStudents / totalAllocSafe) * 87.96} 87.96`}
                      strokeDashoffset={`${-((onBoardCount / totalAllocSafe) * 87.96)}`}
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="none"
                      stroke="#7A38E5"
                      strokeWidth="4.5"
                      strokeDasharray={`${(droppingStudents / totalAllocSafe) * 87.96} 87.96`}
                      strokeDashoffset={`${-(((onBoardCount + pickingUpStudents) / totalAllocSafe) * 87.96)}`}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {workspace.summary.activeAllocatedStudents}
                    </span>
                    <span className="text-[9.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      Students
                    </span>
                  </div>
                </div>

                <div className="flex-1 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="flex items-center gap-1.5 text-[#475569] dark:text-[#CBD5E1]">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      On Board
                    </span>
                    <span className="font-bold">{onBoardCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="flex items-center gap-1.5 text-[#475569] dark:text-[#CBD5E1]">
                      <span className="h-2 w-2 rounded-full bg-sky-500" />
                      Picking Up
                    </span>
                    <span className="font-bold">{pickingUpStudents}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="flex items-center gap-1.5 text-[#475569] dark:text-[#CBD5E1]">
                      <span className="h-2 w-2 rounded-full bg-[#7A38E5]" />
                      Dropping
                    </span>
                    <span className="font-bold">{droppingStudents}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="flex items-center gap-1.5 text-[#475569] dark:text-[#CBD5E1]">
                      <span className="h-2 w-2 rounded-full bg-slate-300" />
                      Not Started
                    </span>
                    <span className="font-bold">{notStartedStudents}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Real-time Alerts */}
            <div className={`${CARD} lg:col-span-4`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Real-time Alerts
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => handleTabChange("live-tracking")}
                  className="text-xs font-bold text-[#4666E5] hover:underline dark:text-[#29D8F5]"
                >
                  View All
                </button>
              </div>
              <div className="mt-3.5 space-y-2">
                {liveAlertsFeed.slice(0, 3).map((al) => (
                  <div
                    key={al.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                      al.severity === "CRITICAL"
                        ? "border-rose-200 bg-rose-50/70 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
                        : "border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200"
                    }`}
                  >
                    <span className="truncate font-semibold">{al.message}</span>
                    <span className="shrink-0 text-[10px] opacity-80">
                      {formatTimeOnly(al.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick Actions */}
            <div className={`${CARD} lg:col-span-4`}>
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Quick Actions
                </h2>
              </div>
              <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleTabChange("vehicles")}
                  className="flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-3 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <Bus className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                  Add Vehicle
                </button>
                <button
                  type="button"
                  onClick={() => handleTabChange("routes")}
                  className="flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-3 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <RouteIcon
                    className="h-4 w-4 text-indigo-600 dark:text-indigo-400"
                    aria-hidden="true"
                  />
                  Create Route
                </button>
                <button
                  type="button"
                  onClick={() => handleTabChange("allocations")}
                  className="flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-3 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <UserCheck
                    className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  Allocate Student
                </button>
                <button
                  type="button"
                  onClick={() => handleTabChange("live-tracking")}
                  className="flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-3 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <LocateFixed
                    className="h-4 w-4 text-amber-600 dark:text-amber-400"
                    aria-hidden="true"
                  />
                  Track Live
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: VEHICLES */}
      {activeTab === "vehicles" && (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Left: Vehicles Table */}
          <div className={`${CARD} lg:col-span-8`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bus className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Vehicles ({filteredVehicles.length})
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="relative block min-w-[190px]">
                  <Search
                    className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={vehicleSearch}
                    onChange={(e) => {
                      setVehicleSearch(e.target.value);
                      setVehiclePage(1);
                    }}
                    placeholder="Search by vehicle no., name or driver..."
                    className={`${INPUT} pl-4`}
                  />
                </label>

                <div className="flex items-center gap-1">
                  <Filter className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                  <select
                    value={vehicleStatusFilter}
                    onChange={(e) => {
                      setVehicleStatusFilter(e.target.value as "ALL" | TransportVehicleStatus);
                      setVehiclePage(1);
                    }}
                    aria-label="Filter vehicles by status"
                    className={`${INPUT} w-auto`}
                  >
                    <option value="ALL">All Status</option>
                    {TRANSPORT_VEHICLE_STATUSES.map((vs) => (
                      <option key={vs} value={vs}>
                        {vs}
                      </option>
                    ))}
                  </select>
                </div>

                {workspace.canManageTransport && (
                  <button
                    type="button"
                    onClick={() => setShowImportVehiclesModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Import
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleExportVehiclesCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export
                </button>

                {workspace.canManageTransport && (
                  <button
                    type="button"
                    onClick={openNewVehicleModal}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:opacity-95"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Vehicle
                  </button>
                )}
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="w-8 py-2 pr-2">
                      <input
                        type="checkbox"
                        checked={
                          paginatedVehicles.length > 0 &&
                          paginatedVehicles.every((v) => selectedVehicleIds.includes(v.id))
                        }
                        onChange={() => {
                          const ids = paginatedVehicles.map((v) => v.id);
                          const all = ids.every((id) => selectedVehicleIds.includes(id));
                          setSelectedVehicleIds((prev) =>
                            all
                              ? prev.filter((id) => !ids.includes(id))
                              : Array.from(new Set([...prev, ...ids])),
                          );
                        }}
                        aria-label="Select all visible vehicles"
                        className="h-3.5 w-3.5 rounded border-slate-300 text-[#7A38E5]"
                      />
                    </th>
                    <th className="py-2 pr-3">Vehicle No.</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3 text-right">Capacity</th>
                    <th className="py-2 pr-3">Route</th>
                    <th className="py-2 pr-3">Driver</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">GPS</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                  {paginatedVehicles.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No vehicles match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    paginatedVehicles.map((v) => {
                      const route = workspace.routes.find((r) => r.vehicleId === v.id);
                      const tel = telemetryMap.get(v.id);
                      const liveMeta = LIVE_STATE_META[tel?.tripState ?? "IDLE"];
                      const isRowSelected = selectedVehicle?.id === v.id;
                      return (
                        <tr
                          key={v.id}
                          onClick={() => setSelectedVehicleId(v.id)}
                          className={`cursor-pointer transition-colors ${
                            isRowSelected
                              ? "bg-violet-50/70 dark:bg-violet-950/30"
                              : "hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/40"
                          }`}
                        >
                          <td className="py-2.5 pr-2" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={selectedVehicleIds.includes(v.id)}
                              onChange={() =>
                                setSelectedVehicleIds((prev) =>
                                  prev.includes(v.id)
                                    ? prev.filter((id) => id !== v.id)
                                    : [...prev, v.id],
                                )
                              }
                              aria-label={`Select ${v.vehicleCode}`}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-[#7A38E5]"
                            />
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-2">
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                                <Bus className="h-3.5 w-3.5" aria-hidden="true" />
                              </span>
                              <div>
                                <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                                  {v.vehicleCode}
                                </p>
                                <p className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                                  {v.registrationNumber}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className="inline-flex rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                              {v.vehicleType}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-bold">{v.seatingCapacity}</td>
                          <td className="py-2.5 pr-3 text-[#475569] dark:text-[#CBD5E1]">
                            {route ? `${route.routeCode} (${route.routeName})` : "Unassigned"}
                          </td>
                          <td className="py-2.5 pr-3">
                            <p className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                              {v.driverName}
                            </p>
                            <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                              {v.driverPhone}
                            </p>
                          </td>
                          <td className="py-2.5 pr-3">
                            {v.status === "ACTIVE" ? (
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${liveMeta.badge}`}
                              >
                                {liveMeta.label}
                              </span>
                            ) : (
                              <span className="inline-flex rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                                {v.status}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`inline-block h-2.5 w-2.5 rounded-full ${
                                v.status === "ACTIVE" ? "bg-emerald-500" : "bg-slate-300"
                              }`}
                              title={v.status === "ACTIVE" ? "GPS Online" : "GPS Offline"}
                            />
                          </td>
                          <td
                            className="py-2.5 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedVehicleId(v.id);
                                  handleTabChange("live-tracking");
                                }}
                                title="Track on map"
                                aria-label={`Track ${v.vehicleCode}`}
                                className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#4666E5] dark:hover:bg-[#1E293B]"
                              >
                                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              {workspace.canManageTransport && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingVehicleId(v.id);
                                    setRegNumber(v.registrationNumber);
                                    setVehicleType(v.vehicleType);
                                    setCapacity(String(v.seatingCapacity));
                                    setDriverName(v.driverName);
                                    setDriverPhone(v.driverPhone);
                                    setAttendantName(v.attendantName ?? "");
                                    setEmergencyContact(v.emergencyContact);
                                    setVehicleStatus(v.status);
                                    setShowVehicleModal(true);
                                  }}
                                  aria-label={`Edit ${v.vehicleCode}`}
                                  className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#7A38E5] dark:hover:bg-[#1E293B]"
                                >
                                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer: Bulk Actions & Pagination */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3 text-xs dark:border-[#1E293B]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  {selectedVehicleIds.length} Selected
                </span>
                {workspace.canManageTransport && selectedVehicleIds.length > 0 && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleBulkVehicleStatus("ACTIVE")}
                      className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      Activate
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleBulkVehicleStatus("INACTIVE")}
                      className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      Deactivate
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleBulkVehicleStatus("MAINTENANCE")}
                      className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      Mark Maintenance
                    </button>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  <span>Rows per page:</span>
                  <select
                    value={vehicleRowsPerPage}
                    onChange={(e) => {
                      setVehicleRowsPerPage(Number(e.target.value));
                      setVehiclePage(1);
                    }}
                    aria-label="Vehicle rows per page"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                  </select>
                </label>
                <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  {filteredVehicles.length === 0
                    ? "0 of 0"
                    : `${(safeVehiclePage - 1) * vehicleRowsPerPage + 1}–${Math.min(
                        safeVehiclePage * vehicleRowsPerPage,
                        filteredVehicles.length,
                      )} of ${filteredVehicles.length}`}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safeVehiclePage <= 1}
                    onClick={() => setVehiclePage((p) => Math.max(1, p - 1))}
                    aria-label="Previous vehicles page"
                    className="rounded-lg border border-[#E2E8F0] p-1 text-[#475569] disabled:opacity-40 dark:border-[#334155] dark:text-[#CBD5E1]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <span className="flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-[#7A38E5] px-1.5 text-[11px] font-bold text-white">
                    {safeVehiclePage}
                  </span>
                  <button
                    type="button"
                    disabled={safeVehiclePage >= totalVehiclePages}
                    onClick={() => setVehiclePage((p) => Math.min(totalVehiclePages, p + 1))}
                    aria-label="Next vehicles page"
                    className="rounded-lg border border-[#E2E8F0] p-1 text-[#475569] disabled:opacity-40 dark:border-[#334155] dark:text-[#CBD5E1]"
                  >
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Vehicle Details + Live Location */}
          <div className="lg:col-span-4 space-y-4">
            <div className={CARD}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Vehicle Details – {selectedVehicle?.vehicleCode ?? "—"}
                </h2>
                {selectedVehicle && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      LIVE_STATE_META[selectedTelemetry?.tripState ?? "IDLE"].badge
                    }`}
                  >
                    {LIVE_STATE_META[selectedTelemetry?.tripState ?? "IDLE"].label}
                  </span>
                )}
              </div>

              {selectedVehicle ? (
                <div className="mt-3.5 space-y-3">
                  <div className="flex items-center justify-between rounded-xl bg-gradient-to-r from-amber-400/20 via-amber-300/10 to-violet-500/10 p-3 dark:from-amber-500/15 dark:to-violet-500/15">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
                        <Bus className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="text-xs">
                        <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {selectedVehicle.vehicleCode} · {selectedVehicle.vehicleType}
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {selectedVehicle.seatingCapacity} Seats ·{" "}
                          {selectedVehicleRoute
                            ? `${selectedVehicleRoute.routeCode} (${selectedVehicleRoute.routeName})`
                            : "Unassigned"}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* 4 Sub-tabs */}
                  <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#F1F5F9] p-1 text-[10px] font-bold dark:bg-[#0B1222]">
                    {(
                      [
                        { id: "overview", label: "Overview" },
                        { id: "documents", label: "Documents" },
                        { id: "gps", label: "GPS" },
                        { id: "maintenance", label: "Service" },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setVehicleDetailTab(st.id)}
                        className={`rounded-lg py-1.5 transition ${
                          vehicleDetailTab === st.id
                            ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white"
                            : "text-[#475569] dark:text-[#94A3B8]"
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>

                  <div className={`${SUBTLE} space-y-2 text-xs`}>
                    {vehicleDetailTab === "overview" && (
                      <>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#64748B] dark:text-[#94A3B8]">Driver</span>
                          <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {selectedVehicle.driverName} ({selectedVehicle.driverPhone})
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#64748B] dark:text-[#94A3B8]">Attendant</span>
                          <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {selectedVehicle.attendantName ?? "—"}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#64748B] dark:text-[#94A3B8]">Emergency</span>
                          <span className="font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {selectedVehicle.emergencyContact}
                          </span>
                        </div>
                      </>
                    )}
                    {vehicleDetailTab === "documents" && (
                      <>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#64748B] dark:text-[#94A3B8]">Registration</span>
                          <span className="font-mono font-bold">
                            {selectedVehicle.registrationNumber}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#64748B] dark:text-[#94A3B8]">Insurance</span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            {selectedVehicle.status === "INACTIVE" ? "Renewal Due" : "Valid"}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#64748B] dark:text-[#94A3B8]">Fitness / Permit</span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            {selectedVehicle.status === "MAINTENANCE" ? "Inspection Due" : "Valid"}
                          </span>
                        </div>
                      </>
                    )}
                    {vehicleDetailTab === "gps" && (
                      <>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#64748B] dark:text-[#94A3B8]">Speed</span>
                          <span className="font-bold">{selectedTelemetry?.speedKmh ?? 0} km/h</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#64748B] dark:text-[#94A3B8]">Route Progress</span>
                          <span className="font-bold">{selectedTelemetry?.progressPct ?? 0}%</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#64748B] dark:text-[#94A3B8]">Next Stop ETA</span>
                          <span className="font-bold">{selectedTelemetry?.etaMinutes ?? 0} min</span>
                        </div>
                      </>
                    )}
                    {vehicleDetailTab === "maintenance" && (
                      <>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#64748B] dark:text-[#94A3B8]">Fleet Status</span>
                          <span className="font-bold">{selectedVehicle.status}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#64748B] dark:text-[#94A3B8]">Last Updated</span>
                          <span className="font-bold">
                            {formatTimeOnly(selectedVehicle.updatedAt)}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-xs text-[#64748B]">Select a vehicle to view details.</p>
              )}
            </div>

            <div className={CARD}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapPin
                    className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]"
                    aria-hidden="true"
                  />
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Live Location
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => handleTabChange("live-tracking")}
                  className="text-xs font-bold text-[#4666E5] hover:underline dark:text-[#29D8F5]"
                >
                  View on Map
                </button>
              </div>
              {selectedVehicle ? (
                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between rounded-xl bg-emerald-50/80 px-3 py-2 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                    <span className="font-bold">
                      {selectedTelemetry?.tripState === "IDLE"
                        ? "Idle (Parked)"
                        : `Moving (${selectedTelemetry?.speedKmh ?? 0} km/h)`}
                    </span>
                    <span className="text-[10px]">
                      {formatTimeOnly(selectedTelemetry?.updatedAt ?? selectedVehicle.updatedAt)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#475569] dark:text-[#CBD5E1]">
                    <span>Current Stop</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {selectedVehicleRoute?.stops.find(
                        (s) => s.stopOrder === (selectedTelemetry?.currentStopOrder ?? 1),
                      )?.stopName ?? "—"}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#475569] dark:text-[#CBD5E1]">
                    <span>ETA (Next Stop)</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {selectedTelemetry?.etaMinutes ?? 0} min
                    </span>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-xs text-[#64748B]">No vehicle selected.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ROUTES & STOPS */}
      {activeTab === "routes" && (
        <div className="space-y-4">
          {/* Middle 3-Column Row: Filter Routes + Routes Table + Route Details */}
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Filter Routes */}
            <div className={`${CARD} lg:col-span-2 space-y-3`}>
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Filter Routes
                </h2>
              </div>

              <div>
                <label
                  htmlFor="trn-rf-status"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Route Status
                </label>
                <select
                  id="trn-rf-status"
                  value={routeStatusFilter}
                  onChange={(e) => {
                    setRouteStatusFilter(e.target.value as "ALL" | "ACTIVE" | "SUSPENDED");
                    setRoutePage(1);
                  }}
                  className={INPUT}
                >
                  <option value="ALL">All Routes</option>
                  <option value="ACTIVE">Active</option>
                  <option value="SUSPENDED">Inactive</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="trn-rf-vehicle"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Vehicle
                </label>
                <select
                  id="trn-rf-vehicle"
                  value={routeVehicleFilter}
                  onChange={(e) => {
                    setRouteVehicleFilter(e.target.value);
                    setRoutePage(1);
                  }}
                  className={INPUT}
                >
                  <option value="ALL">All Vehicles</option>
                  {workspace.vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.vehicleCode}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="trn-rf-driver"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Driver
                </label>
                <select
                  id="trn-rf-driver"
                  value={routeDriverFilter}
                  onChange={(e) => {
                    setRouteDriverFilter(e.target.value);
                    setRoutePage(1);
                  }}
                  className={INPUT}
                >
                  <option value="ALL">All Drivers</option>
                  {Array.from(
                    new Set(workspace.vehicles.map((v) => v.driverName).filter(Boolean)),
                  ).map((dName) => (
                    <option key={dName} value={dName}>
                      {dName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRoutePage(1)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-2 text-xs font-bold text-white shadow-sm"
                >
                  Apply Filters
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRouteSearch("");
                    setRouteStatusFilter("ALL");
                    setRouteVehicleFilter("ALL");
                    setRouteDriverFilter("ALL");
                    setRoutePage(1);
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#475569] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#CBD5E1]"
                >
                  Reset
                </button>
              </div>
            </div>

            {/* Routes Table */}
            <div className={`${CARD} lg:col-span-6`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bus className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Routes ({filteredRoutes.length})
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="relative block min-w-[170px]">
                    <Search
                      className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={routeSearch}
                      onChange={(e) => {
                        setRouteSearch(e.target.value);
                        setRoutePage(1);
                      }}
                      placeholder="Search by route name, code or area..."
                      className={`${INPUT} pl-4`}
                    />
                  </label>
                  {workspace.canManageTransport && (
                    <button
                      type="button"
                      onClick={() => setShowImportRoutesModal(true)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      Import
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExportRoutesCsv}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export
                  </button>
                  {workspace.canManageTransport && (
                    <button
                      type="button"
                      onClick={openNewRouteModal}
                      className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-1.5 text-xs font-bold text-white shadow-sm"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add Route
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[540px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="w-8 py-2 pr-2">
                        <input
                          type="checkbox"
                          checked={
                            paginatedRoutes.length > 0 &&
                            paginatedRoutes.every((r) => selectedRouteIds.includes(r.id))
                          }
                          onChange={() => {
                            const ids = paginatedRoutes.map((r) => r.id);
                            const all = ids.every((id) => selectedRouteIds.includes(id));
                            setSelectedRouteIds((prev) =>
                              all
                                ? prev.filter((id) => !ids.includes(id))
                                : Array.from(new Set([...prev, ...ids])),
                            );
                          }}
                          aria-label="Select all visible routes"
                          className="h-3.5 w-3.5 rounded border-slate-300 text-[#7A38E5]"
                        />
                      </th>
                      <th className="py-2 pr-3">Route Code</th>
                      <th className="py-2 pr-3">Route Name</th>
                      <th className="py-2 pr-3">Vehicle</th>
                      <th className="py-2 pr-3 text-right">Stops</th>
                      <th className="py-2 pr-3 text-right">Students</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {paginatedRoutes.map((route) => {
                      const activeRow = inspectedRoute?.id === route.id;
                      return (
                        <tr
                          key={route.id}
                          onClick={() => setSelectedRouteId(route.id)}
                          className={`cursor-pointer transition-colors ${
                            activeRow
                              ? "bg-violet-50/70 dark:bg-violet-950/30"
                              : "hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/40"
                          }`}
                        >
                          <td className="py-2.5 pr-2" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={selectedRouteIds.includes(route.id)}
                              onChange={() =>
                                setSelectedRouteIds((prev) =>
                                  prev.includes(route.id)
                                    ? prev.filter((id) => id !== route.id)
                                    : [...prev, route.id],
                                )
                              }
                              aria-label={`Select ${route.routeCode}`}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-[#7A38E5]"
                            />
                          </td>
                          <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {route.routeCode}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                            {route.routeName}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className="inline-flex rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                              {route.vehicleCode ?? "Unassigned"}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-bold">{route.stops.length}</td>
                          <td className="py-2.5 pr-3 text-right font-bold">
                            {route.allocatedSeats}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                route.status === "ACTIVE"
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                              }`}
                            >
                              {route.status === "ACTIVE" ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td
                            className="py-2.5 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {workspace.canManageTransport && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingRouteId(route.id);
                                  setRouteCode(route.routeCode);
                                  setRouteName(route.routeName);
                                  setRouteVehicleId(route.vehicleId ?? "");
                                  setStops(
                                    route.stops.map((s) => ({
                                      stopName: s.stopName,
                                      pickupTime: s.pickupTime,
                                      dropTime: s.dropTime,
                                      landmark: s.landmark ?? "",
                                    })),
                                  );
                                  setShowRouteModal(true);
                                }}
                                aria-label={`Edit ${route.routeCode}`}
                                className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#7A38E5] dark:hover:bg-[#1E293B]"
                              >
                                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Footer */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3 text-xs dark:border-[#1E293B]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    {selectedRouteIds.length} Selected
                  </span>
                  {workspace.canManageTransport && selectedRouteIds.length > 0 && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleBulkRouteStatus("ACTIVE")}
                        className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                      >
                        Activate
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleBulkRouteStatus("SUSPENDED")}
                        className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                      >
                        Deactivate
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={routeRowsPerPage}
                    onChange={(e) => {
                      setRouteRowsPerPage(Number(e.target.value));
                      setRoutePage(1);
                    }}
                    aria-label="Route rows per page"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                  </select>
                  <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    {filteredRoutes.length === 0
                      ? "0 of 0"
                      : `${(safeRoutePage - 1) * routeRowsPerPage + 1}–${Math.min(
                          safeRoutePage * routeRowsPerPage,
                          filteredRoutes.length,
                        )} of ${filteredRoutes.length}`}
                  </span>
                </div>
              </div>
            </div>

            {/* Route Details */}
            <div className={`${CARD} lg:col-span-4 space-y-3`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Route Details – {inspectedRoute?.routeCode ?? "—"}
                </h2>
                {inspectedRoute && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    {inspectedRoute.status === "ACTIVE" ? "Active" : "Inactive"}
                  </span>
                )}
              </div>

              {inspectedRoute ? (
                <>
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#F1F5F9] p-1 text-[11px] font-bold dark:bg-[#0B1222]">
                    {(
                      [
                        { id: "overview", label: "Overview" },
                        { id: "stops", label: `Stops (${inspectedRoute.stops.length})` },
                        {
                          id: "students",
                          label: `Students (${inspectedRouteAllocations.length})`,
                        },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setRouteDetailTab(st.id)}
                        className={`rounded-lg py-1.5 transition ${
                          routeDetailTab === st.id
                            ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white"
                            : "text-[#475569] dark:text-[#94A3B8]"
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>

                  {routeDetailTab === "overview" && (
                    <div className={`${SUBTLE} space-y-2 text-xs`}>
                      <div className="flex justify-between">
                        <span className="text-[#64748B] dark:text-[#94A3B8]">Route Name</span>
                        <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {inspectedRoute.routeName}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#64748B] dark:text-[#94A3B8]">Assigned Vehicle</span>
                        <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {inspectedRoute.vehicleCode ?? "Unassigned"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#64748B] dark:text-[#94A3B8]">Total Stops</span>
                        <span className="font-bold">{inspectedRoute.stops.length}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#64748B] dark:text-[#94A3B8]">
                          Students Allocated
                        </span>
                        <span className="font-bold">{inspectedRoute.allocatedSeats}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#64748B] dark:text-[#94A3B8]">Driver</span>
                        <span className="font-bold">{inspectedRoute.driverName ?? "—"}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#64748B] dark:text-[#94A3B8]">Attendant</span>
                        <span className="font-bold">{inspectedRoute.attendantName ?? "—"}</span>
                      </div>
                    </div>
                  )}

                  {routeDetailTab === "stops" && (
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {inspectedRoute.stops.map((s) => (
                        <div key={s.id} className={`${SUBTLE} flex justify-between text-xs`}>
                          <span className="font-bold">
                            #{s.stopOrder} {s.stopName}
                          </span>
                          <span className="text-[#64748B]">
                            {s.pickupTime} / {s.dropTime}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {routeDetailTab === "students" && (
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {inspectedRouteAllocations.length === 0 ? (
                        <p className="text-xs text-[#64748B]">
                          No students allocated on this route.
                        </p>
                      ) : (
                        inspectedRouteAllocations.map((a) => (
                          <div key={a.id} className={`${SUBTLE} flex justify-between text-xs`}>
                            <span className="font-bold">{a.studentName}</span>
                            <span className="text-[#64748B]">{a.stopName}</span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs text-[#64748B]">Select a route to inspect details.</p>
              )}
            </div>
          </div>

          {/* Bottom 3-Column Row: Route Map + Stops Table + Route Summary */}
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="lg:col-span-4">{renderLiveMapCard(false)}</div>

            <div className={`${CARD} lg:col-span-4`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Stops – {inspectedRoute?.routeCode ?? "—"} ({inspectedRoute?.stops.length ?? 0})
                </h2>
                <button
                  type="button"
                  onClick={() => setRouteDetailTab("stops")}
                  className="text-xs font-bold text-[#4666E5] hover:underline dark:text-[#29D8F5]"
                >
                  View All Stops →
                </button>
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2 pr-2">Stop Name</th>
                      <th className="py-2 pr-2">Pickup Time</th>
                      <th className="py-2">Drop Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {(inspectedRoute?.stops ?? []).map((s) => (
                      <tr key={s.id}>
                        <td className="py-2 pr-2 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          #{s.stopOrder} {s.stopName}
                        </td>
                        <td className="py-2 pr-2 text-[#475569] dark:text-[#CBD5E1]">
                          {s.pickupTime}
                        </td>
                        <td className="py-2 text-[#475569] dark:text-[#CBD5E1]">{s.dropTime}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className={`${CARD} lg:col-span-4`}>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Route Summary
              </h2>
              <div className="mt-4 flex items-center gap-4">
                <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full border-8 border-emerald-500 text-center">
                  <span className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {inspectedRoute?.allocatedSeats ?? 0}
                  </span>
                  <span className="text-[9.5px] font-semibold text-[#64748B]">Students</span>
                </div>
                <div className="flex-1 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Pickup (AM)</span>
                    <span className="font-bold">
                      {
                        inspectedRouteAllocations.filter((a) => a.tripMode !== "DROP_ONLY")
                          .length
                      }
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Drop (PM)</span>
                    <span className="font-bold">
                      {
                        inspectedRouteAllocations.filter((a) => a.tripMode !== "PICKUP_ONLY")
                          .length
                      }
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Est. Distance</span>
                    <span className="font-bold">
                      {Math.round((inspectedRoute?.stops.length ?? 0) * 2.8 * 10) / 10} km
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: STUDENT ALLOCATION */}
      {activeTab === "allocations" && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Filter Students */}
            <div className={`${CARD} lg:col-span-3 space-y-3`}>
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Filter Students
                </h2>
              </div>

              <div>
                <label
                  htmlFor="trn-af-class"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Class
                </label>
                <select
                  id="trn-af-class"
                  value={allocClassFilter}
                  onChange={(e) => {
                    setAllocClassFilter(e.target.value);
                    setAllocPage(1);
                  }}
                  className={INPUT}
                >
                  <option value="ALL">All Classes</option>
                  {Array.from(
                    new Set(workspace.allocations.map((a) => a.className).filter(Boolean)),
                  ).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="trn-af-section"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Section
                </label>
                <select
                  id="trn-af-section"
                  value={allocSectionFilter}
                  onChange={(e) => {
                    setAllocSectionFilter(e.target.value);
                    setAllocPage(1);
                  }}
                  className={INPUT}
                >
                  <option value="ALL">All Sections</option>
                  {["A", "B", "C", "D"].map((s) => (
                    <option key={s} value={s}>
                      Section {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="trn-af-route"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Route
                </label>
                <select
                  id="trn-af-route"
                  value={allocRouteFilter}
                  onChange={(e) => {
                    setAllocRouteFilter(e.target.value);
                    setAllocPage(1);
                  }}
                  className={INPUT}
                >
                  <option value="ALL">All Routes</option>
                  {workspace.routes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.routeCode} ({r.routeName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="trn-af-vehicle"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Vehicle
                </label>
                <select
                  id="trn-af-vehicle"
                  value={allocVehicleFilter}
                  onChange={(e) => {
                    setAllocVehicleFilter(e.target.value);
                    setAllocPage(1);
                  }}
                  className={INPUT}
                >
                  <option value="ALL">All Vehicles</option>
                  {workspace.vehicles.map((v) => (
                    <option key={v.id} value={v.vehicleCode}>
                      {v.vehicleCode}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="trn-af-status"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Allocation Status
                </label>
                <select
                  id="trn-af-status"
                  value={allocStatusFilter}
                  onChange={(e) => {
                    setAllocStatusFilter(e.target.value as "ALL" | "ACTIVE" | "RELEASED");
                    setAllocPage(1);
                  }}
                  className={INPUT}
                >
                  <option value="ALL">All Status</option>
                  <option value="ACTIVE">Allocated</option>
                  <option value="RELEASED">Released</option>
                </select>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAllocPage(1)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white shadow-sm"
                >
                  Apply Filters
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAllocSearch("");
                    setAllocClassFilter("ALL");
                    setAllocSectionFilter("ALL");
                    setAllocRouteFilter("ALL");
                    setAllocVehicleFilter("ALL");
                    setAllocStatusFilter("ALL");
                    setAllocPage(1);
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#475569] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#CBD5E1]"
                >
                  Reset
                </button>
              </div>
            </div>

            {/* Student Allocation Table */}
            <div className={`${CARD} lg:col-span-9`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bus className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Student Allocation ({filteredStudentAllocs.length})
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="relative block min-w-[200px]">
                    <Search
                      className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={allocSearch}
                      onChange={(e) => {
                        setAllocSearch(e.target.value);
                        setAllocPage(1);
                      }}
                      placeholder="Search by student name, admission no. or class..."
                      className={`${INPUT} pl-4`}
                    />
                  </label>
                  {workspace.canManageTransport && (
                    <button
                      type="button"
                      onClick={() => setShowImportAllocModal(true)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      Import
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExportAllocationsCsv}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export
                  </button>
                  {workspace.canManageTransport && (
                    <button
                      type="button"
                      onClick={() => setShowAllocModal(true)}
                      className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Allocate Students
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="w-8 py-2 pr-2">
                        <input
                          type="checkbox"
                          checked={
                            paginatedStudentAllocs.length > 0 &&
                            paginatedStudentAllocs.every((a) => selectedAllocIds.includes(a.id))
                          }
                          onChange={() => {
                            const ids = paginatedStudentAllocs.map((a) => a.id);
                            const all = ids.every((id) => selectedAllocIds.includes(id));
                            setSelectedAllocIds((prev) =>
                              all
                                ? prev.filter((id) => !ids.includes(id))
                                : Array.from(new Set([...prev, ...ids])),
                            );
                          }}
                          aria-label="Select all visible allocations"
                          className="h-3.5 w-3.5 rounded border-slate-300 text-[#7A38E5]"
                        />
                      </th>
                      <th className="py-2 pr-3">Adm. No.</th>
                      <th className="py-2 pr-3">Student Name</th>
                      <th className="py-2 pr-3">Class</th>
                      <th className="py-2 pr-3">Section</th>
                      <th className="py-2 pr-3">Route</th>
                      <th className="py-2 pr-3">Vehicle</th>
                      <th className="py-2 pr-3">Pickup Stop</th>
                      <th className="py-2 pr-3">Trip Mode</th>
                      <th className="py-2 pr-3">Status</th>
                      {workspace.canManageTransport && <th className="py-2 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {paginatedStudentAllocs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={11}
                          className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                        >
                          No student allocations match the selected filters.
                        </td>
                      </tr>
                    ) : (
                      paginatedStudentAllocs.map((alloc) => {
                        const initials = alloc.studentName
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((p) => p[0]?.toUpperCase() ?? "")
                          .join("");
                        return (
                          <tr
                            key={alloc.id}
                            className="hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/40 transition-colors"
                          >
                            <td className="py-2.5 pr-2">
                              <input
                                type="checkbox"
                                checked={selectedAllocIds.includes(alloc.id)}
                                onChange={() =>
                                  setSelectedAllocIds((prev) =>
                                    prev.includes(alloc.id)
                                      ? prev.filter((id) => id !== alloc.id)
                                      : [...prev, alloc.id],
                                  )
                                }
                                aria-label={`Select ${alloc.studentName}`}
                                className="h-3.5 w-3.5 rounded border-slate-300 text-[#7A38E5]"
                              />
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-[11px] font-semibold">
                              {alloc.admissionNumber}
                            </td>
                            <td className="py-2.5 pr-3">
                              <div className="flex items-center gap-2">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-[10px] font-bold text-white">
                                  {initials}
                                </span>
                                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                                  {alloc.studentName}
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 pr-3">{alloc.className}</td>
                            <td className="py-2.5 pr-3">{alloc.sectionName}</td>
                            <td className="py-2.5 pr-3">
                              <span className="inline-flex rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                                {alloc.routeCode} ({alloc.routeName})
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 font-semibold text-[#7A38E5] dark:text-[#29D8F5]">
                              {alloc.vehicleCode ?? "—"}
                            </td>
                            <td className="py-2.5 pr-3">{alloc.stopName}</td>
                            <td className="py-2.5 pr-3 text-[11px]">{alloc.tripMode}</td>
                            <td className="py-2.5 pr-3">
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  alloc.status === "ACTIVE"
                                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                }`}
                              >
                                {alloc.status === "ACTIVE" ? "Allocated" : "Released"}
                              </span>
                            </td>
                            {workspace.canManageTransport && (
                              <td className="py-2.5 text-right">
                                {alloc.status === "ACTIVE" && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      runAction(
                                        { action: "RELEASE_ALLOCATION", allocationId: alloc.id },
                                        "Student seat released.",
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1 text-[10px] font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
                                  >
                                    <XCircle className="h-3 w-3" aria-hidden="true" />
                                    Release Seat
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Footer */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3 text-xs dark:border-[#1E293B]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    {selectedAllocIds.length} Selected
                  </span>
                  {workspace.canManageTransport && selectedAllocIds.length > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleBulkDeallocate}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                      Deallocate
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExportAllocationsCsv}
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                  >
                    Export List
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={allocRowsPerPage}
                    onChange={(e) => {
                      setAllocRowsPerPage(Number(e.target.value));
                      setAllocPage(1);
                    }}
                    aria-label="Allocation rows per page"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                  </select>
                  <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    {filteredStudentAllocs.length === 0
                      ? "0 of 0"
                      : `${(safeAllocPage - 1) * allocRowsPerPage + 1}–${Math.min(
                          safeAllocPage * allocRowsPerPage,
                          filteredStudentAllocs.length,
                        )} of ${filteredStudentAllocs.length}`}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={safeAllocPage <= 1}
                      onClick={() => setAllocPage((p) => Math.max(1, p - 1))}
                      aria-label="Previous allocations page"
                      className="rounded-lg border border-[#E2E8F0] p-1 text-[#475569] disabled:opacity-40 dark:border-[#334155] dark:text-[#CBD5E1]"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <span className="flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-[#7A38E5] px-1.5 text-[11px] font-bold text-white">
                      {safeAllocPage}
                    </span>
                    <button
                      type="button"
                      disabled={safeAllocPage >= totalAllocPages}
                      onClick={() => setAllocPage((p) => Math.min(totalAllocPages, p + 1))}
                      aria-label="Next allocations page"
                      className="rounded-lg border border-[#E2E8F0] p-1 text-[#475569] disabled:opacity-40 dark:border-[#334155] dark:text-[#CBD5E1]"
                    >
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Row: Allocation Overview + Route-wise Allocation + Quick Actions */}
          <div className="grid gap-4 lg:grid-cols-12">
            <div className={`${CARD} lg:col-span-4`}>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Allocation Overview
              </h2>
              <div className="mt-4 flex items-center gap-4">
                <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 36 36" className="h-24 w-24 -rotate-90" aria-hidden="true">
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="4.5"
                      className="text-slate-100 dark:text-slate-800"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="none"
                      stroke="#10B981"
                      strokeWidth="4.5"
                      strokeDasharray={`${(allocStats.allocatedPct / 100) * 87.96} 87.96`}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {allocStats.allocated}
                    </span>
                    <span className="text-[9px] font-semibold text-[#64748B]">Allocated</span>
                  </div>
                </div>
                <div className="flex-1 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="flex items-center gap-1.5 text-[#475569] dark:text-[#CBD5E1]">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      Allocated
                    </span>
                    <span className="font-bold">
                      {allocStats.allocated} ({allocStats.allocatedPct}%)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="flex items-center gap-1.5 text-[#475569] dark:text-[#CBD5E1]">
                      <span className="h-2 w-2 rounded-full bg-slate-300" />
                      Not Allocated
                    </span>
                    <span className="font-bold">
                      {allocStats.notAllocated} ({allocStats.notAllocatedPct}%)
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className={`${CARD} lg:col-span-4`}>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Route-wise Allocation
              </h2>
              <div className="mt-4 flex items-end gap-3 h-28 pt-4">
                {workspace.routes.slice(0, 8).map((r) => {
                  const maxSeats = Math.max(
                    1,
                    ...workspace.routes.map((rt) => rt.allocatedSeats),
                  );
                  const hPct = Math.max(12, Math.round((r.allocatedSeats / maxSeats) * 100));
                  return (
                    <div key={r.id} className="flex flex-1 flex-col items-center gap-1">
                      <span className="text-[10px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {r.allocatedSeats}
                      </span>
                      <div className="flex h-16 w-full items-end justify-center">
                        <div
                          className="w-full max-w-[26px] rounded-t-md bg-gradient-to-t from-[#7A38E5] to-[#4666E5]"
                          style={{ height: `${hPct}%` }}
                        />
                      </div>
                      <span className="truncate text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {r.routeCode}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className={`${CARD} lg:col-span-4`}>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Quick Actions
              </h2>
              <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                {workspace.canManageTransport && (
                  <button
                    type="button"
                    aria-label="Quick Action: Allocate Students"
                    onClick={() => setShowAllocModal(true)}
                    className="flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-3 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <UserCheck className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
                    Allocate Students
                  </button>
                )}
                {workspace.canManageTransport && (
                  <button
                    type="button"
                    onClick={() => setShowImportAllocModal(true)}
                    className="flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-3 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <Upload className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                    Bulk Allocation
                  </button>
                )}
                {workspace.canManageTransport && (
                  <button
                    type="button"
                    disabled={busy || selectedAllocIds.length === 0}
                    onClick={handleBulkDeallocate}
                    className="flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-3 text-xs font-bold text-[#0F172A] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <XCircle className="h-4 w-4 text-rose-600" aria-hidden="true" />
                    Deallocate Students
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleTabChange("reports")}
                  className="flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-3 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <BarChart3 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  Allocation Report
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: LIVE TRACKING */}
      {activeTab === "live-tracking" && (
        <div className="space-y-4">
          {/* Middle 3-Column Row: Live Vehicles + Live Tracking Map + Vehicle & Trip Details */}
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Live Vehicles List */}
            <div className={`${CARD} lg:col-span-3 space-y-3`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Live Vehicles ({workspace.vehicles.length})
                </h2>
                {workspace.canManageTransport && selectedVehicle && (
                  <button
                    type="button"
                    onClick={() => setSimulatingTrip((s) => !s)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold text-white ${
                      simulatingTrip
                        ? "bg-rose-600"
                        : "bg-gradient-to-r from-[#7A38E5] to-[#4666E5]"
                    }`}
                  >
                    {simulatingTrip ? (
                      <>
                        <Square className="h-2.5 w-2.5" aria-hidden="true" />
                        Stop
                      </>
                    ) : (
                      <>
                        <Play className="h-2.5 w-2.5" aria-hidden="true" />
                        Simulate
                      </>
                    )}
                  </button>
                )}
              </div>

              <label className="relative block">
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={liveVehicleSearch}
                  onChange={(e) => setLiveVehicleSearch(e.target.value)}
                  placeholder="Search vehicle no. or route..."
                  className={`${INPUT} pl-4`}
                />
              </label>

              <div className="space-y-2 max-h-72 overflow-y-auto">
                {workspace.vehicles
                  .filter((v) => {
                    const q = liveVehicleSearch.trim().toLowerCase();
                    if (!q) return true;
                    const rt = workspace.routes.find((r) => r.vehicleId === v.id);
                    return (
                      v.vehicleCode.toLowerCase().includes(q) ||
                      v.registrationNumber.toLowerCase().includes(q) ||
                      (rt?.routeCode.toLowerCase().includes(q) ?? false) ||
                      (rt?.routeName.toLowerCase().includes(q) ?? false)
                    );
                  })
                  .map((v) => {
                    const route = workspace.routes.find((r) => r.vehicleId === v.id);
                    const t = telemetryMap.get(v.id);
                    const meta = LIVE_STATE_META[t?.tripState ?? "IDLE"];
                    const active = selectedVehicle?.id === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVehicleId(v.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                          active
                            ? "border-[#7A38E5] bg-violet-50/70 dark:border-[#29D8F5] dark:bg-violet-950/30"
                            : "border-[#EDF1F7] bg-[#F8FAFC] hover:border-[#7A38E5]/40 dark:border-[#1E293B] dark:bg-[#0B1222]"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {v.vehicleCode}
                          </p>
                          <p className="truncate text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                            {route ? `${route.routeCode} (${route.routeName})` : "Unassigned"}
                          </p>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badge}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                          {meta.label}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Live Map */}
            <div className="lg:col-span-6">{renderLiveMapCard(true)}</div>

            {/* Vehicle & Trip Details */}
            <div className={`${CARD} lg:col-span-3 space-y-3`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Vehicle &amp; Trip Details
                </h2>
                {selectedVehicle && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      LIVE_STATE_META[selectedTelemetry?.tripState ?? "IDLE"].badge
                    }`}
                  >
                    {LIVE_STATE_META[selectedTelemetry?.tripState ?? "IDLE"].label}
                  </span>
                )}
              </div>

              {selectedVehicle ? (
                <>
                  <div className={`${SUBTLE} space-y-1.5 text-[11px]`}>
                    <div className="flex justify-between">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">Vehicle No.</span>
                      <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {selectedVehicle.vehicleCode}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">Route</span>
                      <span className="font-bold">
                        {selectedVehicleRoute
                          ? `${selectedVehicleRoute.routeCode} (${selectedVehicleRoute.routeName})`
                          : "Unassigned"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">Driver</span>
                      <span className="font-bold">{selectedVehicle.driverName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">Attendant</span>
                      <span className="font-bold">{selectedVehicle.attendantName ?? "—"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">Students</span>
                      <span className="font-bold">
                        {selectedVehicleRoute?.allocatedSeats ?? 0} /{" "}
                        {selectedVehicle.seatingCapacity}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">Current Stop</span>
                      <span className="font-bold">
                        {selectedVehicleRoute?.stops.find(
                          (s) => s.stopOrder === (selectedTelemetry?.currentStopOrder ?? 1),
                        )?.stopName ?? "—"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">ETA (Next Stop)</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {selectedTelemetry?.etaMinutes ?? 0} min
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">Trip Start</span>
                      <span className="font-bold">
                        {selectedVehicleRoute?.stops[0]?.pickupTime ?? "07:00"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">Expected Drop</span>
                      <span className="font-bold">
                        {selectedVehicleRoute?.stops[selectedVehicleRoute.stops.length - 1]
                          ?.dropTime ?? "14:15"}
                      </span>
                    </div>
                    {selectedLiveTrip && (
                      <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50/80 p-2.5 text-[11px] space-y-1 dark:border-emerald-800/60 dark:bg-emerald-950/40">
                        <div className="flex items-center justify-between font-bold text-emerald-800 dark:text-emerald-300">
                          <span className="flex items-center gap-1.5">
                            <span
                              className={`h-2 w-2 rounded-full ${
                                sseConnected ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                              }`}
                            />
                            {sseConnected ? "Real-Time SSE Live" : "Connecting SSE..."}
                          </span>
                          <span>
                            {liveSnapshot?.activeViewerCounts[selectedLiveTrip.id] ?? 1} watching
                          </span>
                        </div>
                        <div className="flex justify-between text-[#475569] dark:text-[#CBD5E1]">
                          <span>GPS Coordinates</span>
                          <span className="font-mono font-semibold">
                            {(selectedLivePosition?.lat ?? selectedLiveTrip.lastLat) !== null
                              ? `${(selectedLivePosition?.lat ?? selectedLiveTrip.lastLat)?.toFixed(4)}, ${(selectedLivePosition?.lng ?? selectedLiveTrip.lastLng)?.toFixed(4)}`
                              : "Awaiting GPS ping"}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {workspace.canManageTransport && selectedVehicle && selectedVehicleRoute && (
                    <div className="space-y-2">
                      {!selectedLiveTrip ? (
                        <button
                          type="button"
                          onClick={() =>
                            void postLiveGpsAction(
                              {
                                action: "START_TRIP",
                                routeId: selectedVehicleRoute.id,
                                routeName: selectedVehicleRoute.routeName,
                                vehicleId: selectedVehicle.id,
                                vehicleCode: selectedVehicle.vehicleCode,
                                driverName: selectedVehicle.driverName,
                                tripMode: "PICKUP",
                              },
                              `Real-time GPS trip started for ${selectedVehicle.vehicleCode}.`,
                            )
                          }
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] py-2 text-xs font-bold text-white"
                        >
                          <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                          Start Real-Time GPS Trip
                        </button>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setSharingDeviceGps((v) => !v)}
                            className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-bold text-white ${
                              sharingDeviceGps ? "bg-emerald-600" : "bg-[#7A38E5]"
                            }`}
                          >
                            <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                            {sharingDeviceGps ? "Stop Device GPS" : "Share Device GPS"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSharingDeviceGps(false);
                              void postLiveGpsAction(
                                { action: "END_TRIP", tripId: selectedLiveTrip.id },
                                `Live GPS trip ended for ${selectedVehicle.vehicleCode}.`,
                              );
                            }}
                            className="inline-flex items-center justify-center gap-1 rounded-xl bg-rose-600 py-2 text-[11px] font-bold text-white"
                          >
                            <Square className="h-3.5 w-3.5" aria-hidden="true" />
                            End GPS Trip
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleTabChange("routes")}
                      className="rounded-xl border border-[#E2E8F0] py-2 text-xs font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:text-[#F8FAFC]"
                    >
                      View Route
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTabChange("records")}
                      className="rounded-xl border border-[#E2E8F0] py-2 text-xs font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#334155] dark:text-[#F8FAFC]"
                    >
                      Trip Log
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-xs text-[#64748B]">Select a vehicle to view trip details.</p>
              )}
            </div>
          </div>

          {/* Bottom 3-Column Row: Route Progress + Student Onboard + Recent Activity / GPS Push */}
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Route Progress */}
            <div className={`${CARD} lg:col-span-4`}>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Route Progress – {selectedVehicleRoute?.routeCode ?? "—"}
              </h2>
              <div className="mt-4 space-y-2.5">
                {(selectedVehicleRoute?.stops ?? []).map((stop) => {
                  const currOrder = selectedTelemetry?.currentStopOrder ?? 1;
                  const done = stop.stopOrder < currOrder;
                  const active = stop.stopOrder === currOrder;
                  return (
                    <div key={stop.id} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white ${
                            done
                              ? "bg-emerald-500"
                              : active
                                ? "bg-[#7A38E5]"
                                : "bg-slate-300 dark:bg-slate-700"
                          }`}
                        >
                          {done ? "✓" : stop.stopOrder}
                        </span>
                        <div>
                          <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {stop.stopName}
                          </p>
                          <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                            {active ? "Current Stop" : done ? "Completed" : "Upcoming"}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                        {stop.pickupTime}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Student Onboard */}
            <div className={`${CARD} lg:col-span-4`}>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Student Onboard ({selectedVehicle?.vehicleCode ?? "—"})
              </h2>
              <div className="mt-4 flex items-center gap-4">
                <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full border-8 border-emerald-500 text-center">
                  <span className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {selectedVehicleRoute?.allocatedSeats ?? 0}
                  </span>
                  <span className="text-[9.5px] font-semibold text-[#64748B]">Students</span>
                </div>
                <div className="flex-1 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Picked Up</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {selectedVehicleRoute?.allocatedSeats ?? 0}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Yet to Pick</span>
                    <span className="font-bold">0</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Dropped</span>
                    <span className="font-bold">
                      {(selectedTelemetry?.progressPct ?? 0) > 85
                        ? selectedVehicleRoute?.allocatedSeats ?? 0
                        : 0}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Activity + Push GPS Telemetry */}
            <div className="lg:col-span-4 space-y-4">
              {workspace.canManageTransport && selectedVehicle && (
                <div className={CARD}>
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Push GPS Telemetry ({selectedVehicle.vehicleCode})
                  </h2>
                  <form onSubmit={handlePushTelemetry} className="mt-3 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        aria-label="Trip State"
                        value={pingTripState}
                        onChange={(e) => setPingTripState(e.target.value as TransportLiveTripState)}
                        className={INPUT}
                      >
                        {TRANSPORT_LIVE_TRIP_STATES.map((st) => (
                          <option key={st} value={st}>
                            {LIVE_STATE_META[st].label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        aria-label="Speed km/h"
                        value={pingSpeed}
                        onChange={(e) => setPingSpeed(e.target.value)}
                        placeholder="Speed km/h"
                        className={INPUT}
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="number"
                        min={1}
                        aria-label="Current Stop Order"
                        value={pingStopOrder}
                        onChange={(e) => setPingStopOrder(e.target.value)}
                        placeholder="Stop #"
                        className={INPUT}
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        aria-label="Progress Percent"
                        value={pingProgress}
                        onChange={(e) => setPingProgress(e.target.value)}
                        placeholder="%"
                        className={INPUT}
                      />
                      <input
                        type="number"
                        min={0}
                        aria-label="Delay Minutes"
                        value={pingDelay}
                        onChange={(e) => setPingDelay(e.target.value)}
                        placeholder="Delay min"
                        className={INPUT}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-50"
                    >
                      <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                      Update Live Location
                    </button>
                  </form>
                </div>
              )}

              <div className={CARD}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Recent Activity
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleTabChange("records")}
                    className="text-xs font-bold text-[#4666E5] hover:underline dark:text-[#29D8F5]"
                  >
                    View All
                  </button>
                </div>
                <div className="mt-3 space-y-2 max-h-40 overflow-y-auto">
                  {liveAlertsFeed.slice(0, 4).map((al) => (
                    <div key={al.id} className={`${SUBTLE} flex items-center justify-between gap-2 py-2`}>
                      <span className="truncate text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {al.message}
                      </span>
                      <span className="shrink-0 text-[10px] text-[#64748B]">
                        {formatTimeOnly(al.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: TRANSPORT RECORDS */}
      {activeTab === "records" && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Left: Filter Records */}
            <div className={`${CARD} lg:col-span-3 space-y-3`}>
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Filter Records
                </h2>
              </div>

              <div>
                <label
                  htmlFor="trn-rec-type"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Record Type
                </label>
                <select
                  id="trn-rec-type"
                  value={recordsTripModeFilter}
                  onChange={(e) => {
                    setRecordsTripModeFilter(e.target.value as "ALL" | TransportTripMode);
                    setRecordsPage(1);
                  }}
                  className={INPUT}
                >
                  <option value="ALL">All Records</option>
                  {TRANSPORT_TRIP_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="trn-rec-from"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    From Date
                  </label>
                  <input
                    id="trn-rec-from"
                    type="date"
                    value={recordsDateFrom}
                    onChange={(e) => {
                      setRecordsDateFrom(e.target.value);
                      setRecordsPage(1);
                    }}
                    className={INPUT}
                  />
                </div>
                <div>
                  <label
                    htmlFor="trn-rec-to"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    To Date
                  </label>
                  <input
                    id="trn-rec-to"
                    type="date"
                    value={recordsDateTo}
                    onChange={(e) => {
                      setRecordsDateTo(e.target.value);
                      setRecordsPage(1);
                    }}
                    className={INPUT}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="trn-rec-route"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Route
                </label>
                <select
                  id="trn-rec-route"
                  value={recordsRouteFilter}
                  onChange={(e) => {
                    setRecordsRouteFilter(e.target.value);
                    setRecordsPage(1);
                  }}
                  className={INPUT}
                >
                  <option value="ALL">All Routes</option>
                  {workspace.routes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.routeCode} ({r.routeName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="trn-rec-vehicle"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Vehicle
                </label>
                <select
                  id="trn-rec-vehicle"
                  value={recordsVehicleFilter}
                  onChange={(e) => {
                    setRecordsVehicleFilter(e.target.value);
                    setRecordsPage(1);
                  }}
                  className={INPUT}
                >
                  <option value="ALL">All Vehicles</option>
                  {workspace.vehicles.map((v) => (
                    <option key={v.id} value={v.vehicleCode}>
                      {v.vehicleCode}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="trn-rec-driver"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Driver
                </label>
                <select
                  id="trn-rec-driver"
                  value={recordsDriverFilter}
                  onChange={(e) => {
                    setRecordsDriverFilter(e.target.value);
                    setRecordsPage(1);
                  }}
                  className={INPUT}
                >
                  <option value="ALL">All Drivers</option>
                  {Array.from(
                    new Set(workspace.vehicles.map((v) => v.driverName).filter(Boolean)),
                  ).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="trn-rec-status"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Status
                </label>
                <select
                  id="trn-rec-status"
                  value={recordsStatusFilter}
                  onChange={(e) => {
                    setRecordsStatusFilter(e.target.value as "ALL" | "ACTIVE" | "RELEASED");
                    setRecordsPage(1);
                  }}
                  aria-label="Filter transport records by status"
                  className={INPUT}
                >
                  <option value="ALL">All Status</option>
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="RELEASED">RELEASED</option>
                </select>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRecordsPage(1)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white shadow-sm"
                >
                  Apply Filters
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRecordsSearch("");
                    setRecordsTripModeFilter("ALL");
                    setRecordsDateFrom("");
                    setRecordsDateTo("");
                    setRecordsRouteFilter("ALL");
                    setRecordsVehicleFilter("ALL");
                    setRecordsDriverFilter("ALL");
                    setRecordsStatusFilter("ALL");
                    setRecordsPage(1);
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#475569] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#CBD5E1]"
                >
                  Reset
                </button>
              </div>
            </div>

            {/* Right: Transport Records Table */}
            <div className={`${CARD} lg:col-span-9`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bus className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Transport Records ({filteredRecords.length})
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="relative block min-w-[210px]">
                    <Search
                      className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={recordsSearch}
                      onChange={(e) => {
                        setRecordsSearch(e.target.value);
                        setRecordsPage(1);
                      }}
                      placeholder="Search by ref, vehicle no., route, or driver..."
                      className={`${INPUT} pl-4`}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => handleExportRecordsCsv("transport-records.csv", false)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportRecordsCsv("transport-register.csv", false)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm"
                  >
                    <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                    Download Register
                  </button>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="w-8 py-2 pr-2">
                        <input
                          type="checkbox"
                          checked={
                            paginatedRecords.length > 0 &&
                            paginatedRecords.every((r) => selectedRecordIds.includes(r.id))
                          }
                          onChange={() => {
                            const ids = paginatedRecords.map((r) => r.id);
                            const all = ids.every((id) => selectedRecordIds.includes(id));
                            setSelectedRecordIds((prev) =>
                              all
                                ? prev.filter((id) => !ids.includes(id))
                                : Array.from(new Set([...prev, ...ids])),
                            );
                          }}
                          aria-label="Select all visible records"
                          className="h-3.5 w-3.5 rounded border-slate-300 text-[#7A38E5]"
                        />
                      </th>
                      <th className="py-2 pr-3">Ref ID</th>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Vehicle No.</th>
                      <th className="py-2 pr-3">Route</th>
                      <th className="py-2 pr-3">Driver</th>
                      <th className="py-2 pr-3">Student</th>
                      <th className="py-2 pr-3">Trip Mode</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {paginatedRecords.length === 0 ? (
                      <tr>
                        <td
                          colSpan={9}
                          className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                        >
                          No transport records match the selected filters.
                        </td>
                      </tr>
                    ) : (
                      paginatedRecords.map((a) => (
                        <tr key={a.id}>
                          <td className="py-2.5 pr-2">
                            <input
                              type="checkbox"
                              checked={selectedRecordIds.includes(a.id)}
                              onChange={() =>
                                setSelectedRecordIds((prev) =>
                                  prev.includes(a.id)
                                    ? prev.filter((id) => id !== a.id)
                                    : [...prev, a.id],
                                )
                              }
                              aria-label={`Select ${a.allocationRef}`}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-[#7A38E5]"
                            />
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[11px]">{a.allocationRef}</td>
                          <td className="py-2.5 pr-3 text-[#64748B] dark:text-[#94A3B8]">
                            {a.allocatedAt}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-[#7A38E5] dark:text-[#29D8F5]">
                            {a.vehicleCode ?? "—"}
                          </td>
                          <td className="py-2.5 pr-3">
                            {a.routeCode} ({a.routeName})
                          </td>
                          <td className="py-2.5 pr-3">{a.driverName ?? "—"}</td>
                          <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {a.studentName}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className="inline-flex rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                              {a.tripMode}
                            </span>
                          </td>
                          <td className="py-2.5">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                a.status === "ACTIVE"
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {a.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3 text-xs dark:border-[#1E293B]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    {selectedRecordIds.length} Selected
                  </span>
                  {selectedRecordIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleExportRecordsCsv("selected-trip-log.csv", true)}
                      className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      Download Trip Log
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={recordsRowsPerPage}
                    onChange={(e) => {
                      setRecordsRowsPerPage(Number(e.target.value));
                      setRecordsPage(1);
                    }}
                    aria-label="Record rows per page"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                  </select>
                  <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    {filteredRecords.length === 0
                      ? "0 of 0"
                      : `${(safeRecordPage - 1) * recordsRowsPerPage + 1}–${Math.min(
                          safeRecordPage * recordsRowsPerPage,
                          filteredRecords.length,
                        )} of ${filteredRecords.length}`}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={safeRecordPage <= 1}
                      onClick={() => setRecordsPage((p) => Math.max(1, p - 1))}
                      aria-label="Previous records page"
                      className="rounded-lg border border-[#E2E8F0] p-1 text-[#475569] disabled:opacity-40 dark:border-[#334155] dark:text-[#CBD5E1]"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <span className="flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-[#7A38E5] px-1.5 text-[11px] font-bold text-white">
                      {safeRecordPage}
                    </span>
                    <button
                      type="button"
                      disabled={safeRecordPage >= totalRecordPages}
                      onClick={() => setRecordsPage((p) => Math.min(totalRecordPages, p + 1))}
                      aria-label="Next records page"
                      className="rounded-lg border border-[#E2E8F0] p-1 text-[#475569] disabled:opacity-40 dark:border-[#334155] dark:text-[#CBD5E1]"
                    >
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Row: Trip Summary + Students Transported + Distance & Utilization */}
          <div className="grid gap-4 lg:grid-cols-12">
            <div className={`${CARD} lg:col-span-4`}>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Trip Summary (Today)
              </h2>
              <div className="mt-4 flex items-center gap-4">
                <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full border-8 border-emerald-500 text-center">
                  <span className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {workspace.allocations.length}
                  </span>
                  <span className="text-[9.5px] font-semibold text-[#64748B]">Records</span>
                </div>
                <div className="flex-1 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Completed</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {workspace.summary.activeAllocatedStudents}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Delayed</span>
                    <span className="font-bold text-amber-600 dark:text-amber-400">
                      {liveCounts.delayed}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">On Schedule</span>
                    <span className="font-bold">
                      {Math.max(0, workspace.allocations.length - liveCounts.delayed)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className={`${CARD} lg:col-span-4`}>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Students Transported
              </h2>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className={SUBTLE}>
                  <p className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {workspace.summary.activeAllocatedStudents}
                  </p>
                  <p className="text-[10px] font-semibold text-[#64748B]">Total Students</p>
                </div>
                <div className={SUBTLE}>
                  <p className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                    {onBoardCount}
                  </p>
                  <p className="text-[10px] font-semibold text-[#64748B]">Picked Up</p>
                </div>
                <div className={SUBTLE}>
                  <p className="text-base font-extrabold text-[#7A38E5] dark:text-[#29D8F5]">
                    {droppingStudents}
                  </p>
                  <p className="text-[10px] font-semibold text-[#64748B]">Dropped</p>
                </div>
              </div>
            </div>

            <div className={`${CARD} lg:col-span-4`}>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Distance &amp; Utilization
              </h2>
              <div className="mt-4 flex items-center justify-between gap-4">
                <div className={SUBTLE}>
                  <p className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {routeStats.totalDistanceKm} km
                  </p>
                  <p className="text-[10px] font-semibold text-[#64748B]">Total Distance</p>
                </div>
                <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-full border-6 border-emerald-500 text-center">
                  <span className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {allocStats.utilizationPct}%
                  </span>
                  <span className="text-[8.5px] font-semibold text-[#64748B]">Utilization</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: REPORTS */}
      {activeTab === "reports" && (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Left: Report Categories */}
          <div className={`${CARD} lg:col-span-3 space-y-1.5`}>
            <div className="mb-2 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">Reports</h2>
            </div>
            {(
              [
                { id: "overview", label: "Transport Overview" },
                { id: "vehicle", label: "Vehicle Utilization" },
                { id: "route", label: "Route-wise Report" },
                { id: "student", label: "Student Transport Report" },
                { id: "performance", label: "Trip Performance" },
                { id: "delay", label: "Delay & Exception Report" },
                { id: "distance", label: "Distance Report" },
                { id: "fuel", label: "Fuel & Cost Report" },
                { id: "attendance", label: "Attendance (Transport)" },
                { id: "custom", label: "Custom Report" },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setReportCategory(cat.id)}
                className={`flex w-full items-center rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
                  reportCategory === cat.id
                    ? "bg-violet-50 text-[#7A38E5] dark:bg-violet-950/50 dark:text-[#29D8F5]"
                    : "text-[#475569] hover:bg-slate-50 dark:text-[#94A3B8] dark:hover:bg-[#1E293B]/40"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Right: Report Workspace */}
          <div className="lg:col-span-9 space-y-4">
            <div className={CARD}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {reportCategory === "overview"
                      ? "Transport Overview Report"
                      : reportCategory === "vehicle"
                        ? "Vehicle Utilization Report"
                        : reportCategory === "route"
                          ? "Route-wise Report"
                          : reportCategory === "student"
                            ? "Student Transport Report"
                            : reportCategory === "delay"
                              ? "Delay & Exception Report"
                              : reportCategory === "custom"
                                ? "Custom Transport Report"
                                : "Transport Analytics Report"}
                  </h2>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Overall transport performance and utilization insights.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={reportRange}
                    onChange={(e) => setReportRange(e.target.value as "TODAY" | "7D" | "30D")}
                    aria-label="Report date range"
                    className={`${INPUT} w-auto`}
                  >
                    <option value="TODAY">Today</option>
                    <option value="7D">Last 7 Days</option>
                    <option value="30D">Last 30 Days</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleExportRecordsCsv(`transport-${reportCategory}-report.csv`, false)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export
                  </button>
                </div>
              </div>
            </div>

            {reportCategory === "overview" ? (
              <>
                <div className="grid gap-4 md:grid-cols-3">
                  <div className={CARD}>
                    <h3 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Trip Status (Today)
                    </h3>
                    <div className="mt-3 flex items-center gap-3">
                      <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-full border-6 border-emerald-500 text-center">
                        <span className="text-sm font-extrabold">{workspace.allocations.length}</span>
                        <span className="text-[9px] text-[#64748B]">Trips</span>
                      </div>
                      <div className="flex-1 space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Completed</span>
                          <span className="font-bold text-emerald-600">
                            {workspace.summary.activeAllocatedStudents}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Delayed</span>
                          <span className="font-bold text-amber-600">{liveCounts.delayed}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className={CARD}>
                    <h3 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Vehicle Utilization
                    </h3>
                    <div className="mt-3 flex items-center gap-3">
                      <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-full border-6 border-[#7A38E5] text-center">
                        <span className="text-sm font-extrabold">{allocStats.utilizationPct}%</span>
                        <span className="text-[9px] text-[#64748B]">Utilized</span>
                      </div>
                      <div className="flex-1 space-y-1 text-[11px]">
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">On Trip</span>
                          <span className="font-bold">{liveCounts.onRoute}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Idle</span>
                          <span className="font-bold">{liveCounts.idle}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Maintenance</span>
                          <span className="font-bold">{vehicleStats.maintenance}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className={CARD}>
                    <h3 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Students Transported
                    </h3>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div className={SUBTLE}>
                        <p className="text-sm font-extrabold">{allocStats.totalStudents}</p>
                        <p className="text-[9.5px] text-[#64748B]">Total</p>
                      </div>
                      <div className={SUBTLE}>
                        <p className="text-sm font-extrabold text-emerald-600">{onBoardCount}</p>
                        <p className="text-[9.5px] text-[#64748B]">Picked</p>
                      </div>
                      <div className={SUBTLE}>
                        <p className="text-sm font-extrabold text-[#7A38E5]">{droppingStudents}</p>
                        <p className="text-[9.5px] text-[#64748B]">Dropped</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  <div className={CARD}>
                    <h3 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Route Capacity Utilization
                    </h3>
                    <div className="mt-3 space-y-2.5">
                      {workspace.routes.slice(0, 4).map((r) => {
                        const cap = Math.max(1, r.seatingCapacity);
                        const pct = Math.min(100, Math.round((r.allocatedSeats / cap) * 100));
                        return (
                          <div key={r.id} className="space-y-1">
                            <div className="flex justify-between text-[11px] font-semibold">
                              <span>{r.routeCode}</span>
                              <span>
                                {r.allocatedSeats}/{r.seatingCapacity} ({pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#7A38E5] to-[#4666E5]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className={CARD}>
                    <h3 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Route-wise Student Count
                    </h3>
                    <div className="mt-3 flex items-end gap-2 h-24 pt-2">
                      {workspace.routes.slice(0, 5).map((r) => {
                        const maxSeats = Math.max(
                          1,
                          ...workspace.routes.map((rt) => rt.allocatedSeats),
                        );
                        const hPct = Math.max(15, Math.round((r.allocatedSeats / maxSeats) * 100));
                        return (
                          <div key={r.id} className="flex flex-1 flex-col items-center gap-1">
                            <span className="text-[10px] font-bold">{r.allocatedSeats}</span>
                            <div className="flex h-12 w-full items-end justify-center">
                              <div
                                className="w-full max-w-[22px] rounded-t-md bg-gradient-to-t from-[#7A38E5] to-[#4666E5]"
                                style={{ height: `${hPct}%` }}
                              />
                            </div>
                            <span className="text-[9.5px] text-[#64748B]">{r.routeCode}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className={CARD}>
                    <h3 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Distance Covered
                    </h3>
                    <div className={`${SUBTLE} mt-3 text-center`}>
                      <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {routeStats.totalDistanceKm} km
                      </p>
                      <p className="text-[10px] text-[#64748B]">Total Route Distance</p>
                    </div>
                    <div className="mt-2.5 flex justify-between text-[11px]">
                      <span className="text-[#64748B]">Avg. Distance / Route</span>
                      <span className="font-bold">
                        {workspace.routes.length > 0
                          ? Math.round((routeStats.totalDistanceKm / workspace.routes.length) * 10) /
                            10
                          : 0}{" "}
                        km
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-12">
                  <div className={`${CARD} md:col-span-7`}>
                    <h3 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Key Insights
                    </h3>
                    <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div className={SUBTLE}>
                        <p className="text-sm font-extrabold text-emerald-600">
                          {workspace.allocations.length > 0 ? "100%" : "0%"}
                        </p>
                        <p className="text-[10px] text-[#64748B]">Completion Rate</p>
                      </div>
                      <div className={SUBTLE}>
                        <p className="text-sm font-extrabold text-[#7A38E5]">
                          {allocStats.utilizationPct}%
                        </p>
                        <p className="text-[10px] text-[#64748B]">Vehicle Utilization</p>
                      </div>
                      <div className={SUBTLE}>
                        <p className="text-sm font-extrabold">{routeStats.totalDistanceKm} km</p>
                        <p className="text-[10px] text-[#64748B]">Total Distance</p>
                      </div>
                      <div className={SUBTLE}>
                        <p className="text-sm font-extrabold">{liveCounts.alertsCount}</p>
                        <p className="text-[10px] text-[#64748B]">Active Alerts</p>
                      </div>
                    </div>
                  </div>

                  <div className={`${CARD} md:col-span-5`}>
                    <h3 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Quick Actions
                    </h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleExportRecordsCsv("transport-summary.csv", false)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:text-[#F8FAFC]"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Download Report
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportCategory("custom")}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:text-[#F8FAFC]"
                      >
                        Create Custom Report
                      </button>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                <div className={CARD}>
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Route Capacity Breakdown
                  </h3>
                  <div className="mt-4 space-y-3">
                    {workspace.routes.map((r) => {
                      const cap = Math.max(1, r.seatingCapacity);
                      const pct = Math.min(100, Math.round((r.allocatedSeats / cap) * 100));
                      return (
                        <div key={r.id} className="space-y-1">
                          <div className="flex justify-between text-xs font-semibold">
                            <span>
                              {r.routeCode} · {r.routeName}
                            </span>
                            <span>
                              {r.allocatedSeats} / {r.seatingCapacity} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#7A38E5] to-[#4666E5]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className={CARD}>
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Fleet Emergency Contacts
                  </h3>
                  <div className="mt-4 space-y-2.5">
                    {workspace.vehicles.map((v) => (
                      <div key={v.id} className={`${SUBTLE} flex items-center justify-between gap-3`}>
                        <div>
                          <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {v.vehicleCode} · {v.driverName}
                          </p>
                          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                            Reg: {v.registrationNumber}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#7A38E5] dark:text-[#29D8F5]">
                          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                          {v.emergencyContact}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 8: SETTINGS */}
      {activeTab === "settings" && (
        <div className={`${CARD} max-w-xl space-y-4`}>
          <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            Live Tracking &amp; Transport Settings
          </h2>
          <div className={`${SUBTLE} flex items-center justify-between gap-3`}>
            <div>
              <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Automatic Live Telemetry Sync
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Continuously poll vehicle GPS telemetry &amp; real-time alerts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAutoPollLive((p) => !p)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold text-white ${
                autoPollLive ? "bg-emerald-600" : "bg-slate-500"
              }`}
            >
              {autoPollLive ? "Enabled" : "Disabled"}
            </button>
          </div>
          <div>
            <label
              htmlFor="trn-poll-interval"
              className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
            >
              Polling Interval (seconds)
            </label>
            <select
              id="trn-poll-interval"
              value={autoRefreshIntervalSec}
              onChange={(e) => setAutoRefreshIntervalSec(e.target.value)}
              className={INPUT}
            >
              <option value="5">5 seconds</option>
              <option value="10">10 seconds</option>
              <option value="30">30 seconds</option>
            </select>
          </div>
        </div>
      )}
      {/* Add / Edit Vehicle Modal */}
      {showVehicleModal && workspace.canManageTransport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={editingVehicleId ? "Edit vehicle" : "Add vehicle"}
        >
          <div className={`${CARD} w-full max-w-md space-y-4`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {editingVehicleId ? "Edit Vehicle" : "Add Vehicle & Crew"}
              </h3>
              <button
                type="button"
                onClick={() => setShowVehicleModal(false)}
                aria-label="Close vehicle modal"
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleSaveVehicle} className="space-y-3">
              <div>
                <label
                  htmlFor="trn-reg"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Registration Number
                </label>
                <input
                  id="trn-reg"
                  type="text"
                  required
                  value={regNumber}
                  onChange={(e) => setRegNumber(e.target.value)}
                  placeholder="e.g., KA01SC8888"
                  className={INPUT}
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="trn-vtype"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    Vehicle Type
                  </label>
                  <select
                    id="trn-vtype"
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value as TransportVehicleType)}
                    className={INPUT}
                  >
                    {TRANSPORT_VEHICLE_TYPES.map((vt) => (
                      <option key={vt} value={vt}>
                        {vt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="trn-cap"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    Seating Capacity
                  </label>
                  <input
                    id="trn-cap"
                    type="number"
                    min={1}
                    max={120}
                    required
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                    className={INPUT}
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="trn-driver-name"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Driver Name
                </label>
                <input
                  id="trn-driver-name"
                  type="text"
                  required
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  placeholder="Driver full name"
                  className={INPUT}
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="trn-driver-phone"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    Driver Phone
                  </label>
                  <input
                    id="trn-driver-phone"
                    type="text"
                    required
                    value={driverPhone}
                    onChange={(e) => setDriverPhone(e.target.value)}
                    placeholder="10-digit mobile"
                    className={INPUT}
                  />
                </div>
                <div>
                  <label
                    htmlFor="trn-emergency"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    Emergency Helpline
                  </label>
                  <input
                    id="trn-emergency"
                    type="text"
                    required
                    value={emergencyContact}
                    onChange={(e) => setEmergencyContact(e.target.value)}
                    placeholder="Helpline number"
                    className={INPUT}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="trn-attendant"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    Attendant Name
                  </label>
                  <input
                    id="trn-attendant"
                    type="text"
                    value={attendantName}
                    onChange={(e) => setAttendantName(e.target.value)}
                    placeholder="Optional"
                    className={INPUT}
                  />
                </div>
                <div>
                  <label
                    htmlFor="trn-vstatus"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    Status
                  </label>
                  <select
                    id="trn-vstatus"
                    value={vehicleStatus}
                    onChange={(e) => setVehicleStatus(e.target.value as TransportVehicleStatus)}
                    className={INPUT}
                  >
                    {TRANSPORT_VEHICLE_STATUSES.map((vs) => (
                      <option key={vs} value={vs}>
                        {vs}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2.5 text-xs font-bold text-white shadow-sm disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Save Vehicle
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Import Vehicles CSV Modal */}
      {showImportVehiclesModal && workspace.canManageTransport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Import vehicles from CSV"
        >
          <div className={`${CARD} w-full max-w-lg space-y-4`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Import Vehicles (CSV)
              </h3>
              <button
                type="button"
                onClick={() => setShowImportVehiclesModal(false)}
                aria-label="Close import vehicles modal"
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleImportVehiclesCsv} className="space-y-3">
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Paste CSV rows:{" "}
                <code className="font-mono">
                  registrationNumber,vehicleType,seatingCapacity,driverName,driverPhone,emergencyContact,attendantName,status
                </code>
              </p>
              <textarea
                rows={6}
                value={importVehiclesCsvText}
                onChange={(e) => setImportVehiclesCsvText(e.target.value)}
                aria-label="Vehicle CSV rows to import"
                className={`${INPUT} font-mono`}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportVehiclesModal(false)}
                  className="rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:text-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  Import Vehicles
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Create / Edit Route Modal */}
      {showRouteModal && workspace.canManageTransport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={editingRouteId ? "Edit route" : "Create transport route"}
        >
          <div className={`${CARD} w-full max-w-lg space-y-4 max-h-[90vh] overflow-y-auto`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {editingRouteId ? "Edit Route & Stops" : "Create Transport Route"}
              </h3>
              <button
                type="button"
                onClick={() => setShowRouteModal(false)}
                aria-label="Close route modal"
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleSaveRoute} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="trn-route-code"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    Route Code
                  </label>
                  <input
                    id="trn-route-code"
                    type="text"
                    value={routeCode}
                    onChange={(e) => setRouteCode(e.target.value)}
                    placeholder="RT-02"
                    className={INPUT}
                  />
                </div>
                <div>
                  <label
                    htmlFor="trn-route-vehicle"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                  >
                    Assigned Vehicle
                  </label>
                  <select
                    id="trn-route-vehicle"
                    value={routeVehicleId}
                    onChange={(e) => setRouteVehicleId(e.target.value)}
                    className={INPUT}
                  >
                    <option value="">Unassigned</option>
                    {workspace.vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.vehicleCode} ({v.registrationNumber})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="trn-route-name"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Route Name
                </label>
                <input
                  id="trn-route-name"
                  type="text"
                  required
                  value={routeName}
                  onChange={(e) => setRouteName(e.target.value)}
                  placeholder="e.g., Whitefield Loop"
                  className={INPUT}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]">
                    Route Stops
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setStops((prev) => [
                        ...prev,
                        { stopName: "", pickupTime: "07:45", dropTime: "15:00", landmark: "" },
                      ])
                    }
                    className="text-[11px] font-bold text-[#7A38E5] hover:underline dark:text-[#29D8F5]"
                  >
                    + Add Stop
                  </button>
                </div>

                {stops.map((st, idx) => (
                  <div key={idx} className={`${SUBTLE} space-y-2`}>
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`trn-stop-name-${idx}`}
                        className="text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                      >
                        Stop {idx + 1} Name
                      </label>
                      {stops.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setStops((prev) => prev.filter((_, sIdx) => sIdx !== idx))
                          }
                          aria-label={`Remove Stop ${idx + 1}`}
                          className="text-rose-600 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <input
                      id={`trn-stop-name-${idx}`}
                      type="text"
                      required
                      value={st.stopName}
                      onChange={(e) =>
                        setStops((prev) =>
                          prev.map((row, sIdx) =>
                            sIdx === idx ? { ...row, stopName: e.target.value } : row,
                          ),
                        )
                      }
                      placeholder="Stop / locality name"
                      className={INPUT}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={st.pickupTime}
                        onChange={(e) =>
                          setStops((prev) =>
                            prev.map((row, sIdx) =>
                              sIdx === idx ? { ...row, pickupTime: e.target.value } : row,
                            ),
                          )
                        }
                        aria-label={`Stop ${idx + 1} Pickup Time`}
                        placeholder="07:30"
                        className={INPUT}
                      />
                      <input
                        type="text"
                        value={st.dropTime}
                        onChange={(e) =>
                          setStops((prev) =>
                            prev.map((row, sIdx) =>
                              sIdx === idx ? { ...row, dropTime: e.target.value } : row,
                            ),
                          )
                        }
                        aria-label={`Stop ${idx + 1} Drop Time`}
                        placeholder="14:45"
                        className={INPUT}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2.5 text-xs font-bold text-white shadow-sm disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Save Route
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Import Routes CSV Modal */}
      {showImportRoutesModal && workspace.canManageTransport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Import routes from CSV"
        >
          <div className={`${CARD} w-full max-w-lg space-y-4`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Import Routes (CSV)
              </h3>
              <button
                type="button"
                onClick={() => setShowImportRoutesModal(false)}
                aria-label="Close import routes modal"
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleImportRoutesCsv} className="space-y-3">
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Paste CSV rows:{" "}
                <code className="font-mono">routeCode,routeName,stopName,pickupTime,dropTime</code>
              </p>
              <textarea
                rows={6}
                value={importRoutesCsvText}
                onChange={(e) => setImportRoutesCsvText(e.target.value)}
                aria-label="Route CSV rows to import"
                className={`${INPUT} font-mono`}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportRoutesModal(false)}
                  className="rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:text-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  Import Routes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Allocate Student Modal */}
      {showAllocModal && workspace.canManageTransport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Allocate student to route"
        >
          <div className={`${CARD} w-full max-w-md space-y-4`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Allocate Student to Route
              </h3>
              <button
                type="button"
                onClick={() => setShowAllocModal(false)}
                aria-label="Close allocate modal"
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleAllocateStudent} className="space-y-3">
              <div>
                <label
                  htmlFor="trn-alloc-student"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Select Student
                </label>
                <select
                  id="trn-alloc-student"
                  value={allocStudentId}
                  onChange={(e) => setAllocStudentId(e.target.value)}
                  className={INPUT}
                >
                  {(workspace.studentOptions ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.studentName} ({s.admissionNumber} · {s.className} {s.sectionName})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="trn-alloc-route"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Route
                </label>
                <select
                  id="trn-alloc-route"
                  value={allocRouteId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setAllocRouteId(nextId);
                    const rt = workspace.routes.find((r) => r.id === nextId);
                    setAllocStopId(rt?.stops[0]?.id ?? "");
                  }}
                  className={INPUT}
                >
                  {workspace.routes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.routeCode} – {r.routeName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="trn-alloc-stop"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Boarding / Drop Stop
                </label>
                <select
                  id="trn-alloc-stop"
                  value={allocStopId}
                  onChange={(e) => setAllocStopId(e.target.value)}
                  className={INPUT}
                >
                  {(selectedRouteForAlloc?.stops ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      #{s.stopOrder} {s.stopName} ({s.pickupTime})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="trn-alloc-mode"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Trip Mode
                </label>
                <select
                  id="trn-alloc-mode"
                  value={tripMode}
                  onChange={(e) => setTripMode(e.target.value as TransportTripMode)}
                  className={INPUT}
                >
                  {TRANSPORT_TRIP_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2.5 text-xs font-bold text-white shadow-sm disabled:opacity-50"
              >
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Allocate Student
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Import Student Allocations CSV Modal */}
      {showImportAllocModal && workspace.canManageTransport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Bulk allocate students from CSV"
        >
          <div className={`${CARD} w-full max-w-lg space-y-4`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Bulk Student Allocation (CSV)
              </h3>
              <button
                type="button"
                onClick={() => setShowImportAllocModal(false)}
                aria-label="Close bulk allocation modal"
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleImportAllocationsCsv} className="space-y-3">
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Paste CSV rows:{" "}
                <code className="font-mono">admissionNumber,routeCode,stopName,tripMode</code>
              </p>
              <textarea
                rows={6}
                value={importAllocCsvText}
                onChange={(e) => setImportAllocCsvText(e.target.value)}
                aria-label="Allocation CSV rows to import"
                className={`${INPUT} font-mono`}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportAllocModal(false)}
                  className="rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:text-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  Allocate Batch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
