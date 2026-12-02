"use client";

import React, { useMemo, useState } from "react";
import {
  Bus,
  MapPin,
  Plus,
  Route as RouteIcon,
  ShieldCheck,
  Trash2,
  UserCheck,
  XCircle,
} from "lucide-react";
import {
  TRANSPORT_TRIP_MODES,
  TRANSPORT_VEHICLE_STATUSES,
  TRANSPORT_VEHICLE_TYPES,
} from "@/modules/transport/schemas";
import type {
  TransportTripMode,
  TransportVehicleStatus,
  TransportVehicleType,
  TransportWorkspaceSnapshot,
} from "@/modules/transport/types";

const CARD =
  "rounded-2xl border border-[#E5E8F5] bg-white/95 p-5 shadow-xs dark:border-[#272B4D] dark:bg-[#141731]/95";
const SUBTLE =
  "rounded-xl border border-[#E5E8F5] bg-[#F9FAFE] p-3.5 dark:border-[#272B4D] dark:bg-[#10132C]";
const INPUT =
  "w-full rounded-xl border border-[#D4DAF0] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] placeholder:text-[#76799C] focus:border-[#663CF6] focus:outline-none focus:ring-2 focus:ring-[#663CF6]/20 dark:border-[#2F355E] dark:bg-[#0D1025] dark:text-[#F3F5FF] dark:placeholder:text-[#7E87B5]";

type TransportTab = "routes" | "vehicles" | "allocations";

interface DraftStop {
  stopName: string;
  pickupTime: string;
  dropTime: string;
  landmark: string;
}

export function TransportWorkspace({
  initialWorkspace,
  planTier,
}: {
  initialWorkspace: TransportWorkspaceSnapshot;
  planTier: string;
}) {
  const [workspace, setWorkspace] = useState<TransportWorkspaceSnapshot>(initialWorkspace);
  const [activeTab, setActiveTab] = useState<TransportTab>("routes");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Vehicle form state
  const [regNumber, setRegNumber] = useState("");
  const [vehicleType, setVehicleType] = useState<TransportVehicleType>("BUS");
  const [capacity, setCapacity] = useState("40");
  const [driverName, setDriverName] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [attendantName, setAttendantName] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [vehicleStatus, setVehicleStatus] = useState<TransportVehicleStatus>("ACTIVE");

  // Route + Stop form state
  const [routeCode, setRouteCode] = useState("");
  const [routeName, setRouteName] = useState("");
  const [routeVehicleId, setRouteVehicleId] = useState(initialWorkspace.vehicles[0]?.id ?? "");
  const [stops, setStops] = useState<DraftStop[]>([
    { stopName: "", pickupTime: "07:30", dropTime: "14:45", landmark: "" },
  ]);

  // Student Allocation form state
  const [allocStudentId, setAllocStudentId] = useState(
    initialWorkspace.studentOptions?.[0]?.id ?? "",
  );
  const [allocRouteId, setAllocRouteId] = useState(initialWorkspace.routes[0]?.id ?? "");
  const [allocStopId, setAllocStopId] = useState(
    initialWorkspace.routes[0]?.stops[0]?.id ?? "",
  );
  const [tripMode, setTripMode] = useState<TransportTripMode>("BOTH_WAYS");

  const selectedRoute = useMemo(
    () => workspace.routes.find((r) => r.id === allocRouteId) ?? workspace.routes[0],
    [workspace.routes, allocRouteId],
  );

  async function refreshWorkspace() {
    const res = await fetch("/api/school/transport", { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    if (json?.workspace) {
      const ws = json.workspace as TransportWorkspaceSnapshot;
      setWorkspace(ws);
      if (!routeVehicleId && ws.vehicles[0]) setRouteVehicleId(ws.vehicles[0].id);
      if (!allocRouteId && ws.routes[0]) {
        setAllocRouteId(ws.routes[0].id);
        setAllocStopId(ws.routes[0].stops[0]?.id ?? "");
      }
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className={`${CARD} flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <div className="flex items-center gap-2">
            <Bus className="h-5 w-5 text-[#663CF6] dark:text-[#A78BFA]" aria-hidden="true" />
            <h1 className="text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              Transport – Basic Records
            </h1>
            <span className="rounded-full bg-[#EDE7FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
              {planTier}
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-[#4D5072] dark:text-[#9DA6CC]">
            School vehicles &amp; crew, pickup/drop route stops, student transport allocations, and portal visibility.
          </p>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={CARD}>
          <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            Routes &amp; Stops
          </span>
          <p className="mt-2 text-2xl font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            {workspace.summary.totalRoutes}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            {workspace.summary.totalStops} scheduled stops
          </p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            Fleet Vehicles
          </span>
          <p className="mt-2 text-2xl font-extrabold text-[#663CF6] dark:text-[#C4B5FD]">
            {workspace.summary.activeVehicles}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            {workspace.summary.totalVehicles} total · {workspace.summary.totalSeatCapacity} seats
          </p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            Allocated Students
          </span>
          <p className="mt-2 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {workspace.summary.activeAllocatedStudents}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            Active route commuters
          </p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            Seat Utilization
          </span>
          <p className="mt-2 text-2xl font-extrabold text-[#0284C7] dark:text-[#56C2FF]">
            {workspace.summary.totalSeatCapacity > 0
              ? `${Math.round((workspace.summary.activeAllocatedStudents / workspace.summary.totalSeatCapacity) * 100)}%`
              : "0%"}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            Fleet capacity occupancy
          </p>
        </div>
      </div>

      {/* Micro-Structure Tabs */}
      <nav
        aria-label="Transport Sections"
        role="tablist"
        className="flex flex-wrap gap-2 rounded-2xl border border-[#E5E8F5] bg-white/90 p-2 dark:border-[#272B4D] dark:bg-[#141731]/90"
      >
        {[
          {
            id: "routes" as const,
            label: `Routes & Stops (${workspace.routes.length})`,
            icon: RouteIcon,
            show: true,
          },
          {
            id: "vehicles" as const,
            label: `Vehicles & Crew (${workspace.vehicles.length})`,
            icon: Bus,
            show: workspace.canManageTransport,
          },
          {
            id: "allocations" as const,
            label: `Student Allocations (${workspace.allocations.length})`,
            icon: UserCheck,
            show: true,
          },
        ]
          .filter((t) => t.show)
          .map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  selected
                    ? "bg-[#663CF6] text-white shadow-xs"
                    : "text-[#4D5072] hover:bg-[#F3F5FC] hover:text-[#08093B] dark:text-[#B5BCEA] dark:hover:bg-[#1C2043] dark:hover:text-[#F3F5FF]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
      </nav>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* TAB 1: Routes & Stops */}
      {activeTab === "routes" && (
        <div className="space-y-6">
          {workspace.canManageTransport && (
            <section className={CARD} aria-label="Create Transport Route">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                <Plus className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
                <span>Create Route &amp; Scheduled Stops</span>
              </h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await runAction(
                    {
                      action: "UPSERT_ROUTE",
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
                    "Transport route and stops saved.",
                  );
                  if (ok) {
                    setRouteCode("");
                    setRouteName("");
                    setStops([
                      { stopName: "", pickupTime: "07:30", dropTime: "14:45", landmark: "" },
                    ]);
                  }
                }}
                className="mt-4 space-y-3"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="route-code"
                      className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                    >
                      Route Code
                    </label>
                    <input
                      id="route-code"
                      className={INPUT}
                      placeholder="e.g. RT-01"
                      value={routeCode}
                      onChange={(e) => setRouteCode(e.target.value)}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="route-name"
                      className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                    >
                      Route Name
                    </label>
                    <input
                      id="route-name"
                      className={INPUT}
                      placeholder="e.g. North City Express"
                      value={routeName}
                      onChange={(e) => setRouteName(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="route-vehicle"
                      className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                    >
                      Assigned Vehicle
                    </label>
                    <select
                      id="route-vehicle"
                      className={INPUT}
                      value={routeVehicleId}
                      onChange={(e) => setRouteVehicleId(e.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {workspace.vehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.vehicleCode} · {v.registrationNumber} ({v.seatingCapacity} seats)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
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
                      className="text-xs font-bold text-[#663CF6] hover:underline dark:text-[#A78BFA]"
                    >
                      + Add Stop
                    </button>
                  </div>
                  {stops.map((st, idx) => (
                    <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                      <input
                        aria-label={`Stop ${idx + 1} Name`}
                        placeholder={`Stop ${idx + 1} name`}
                        className={`${INPUT} sm:col-span-2`}
                        value={st.stopName}
                        onChange={(e) =>
                          setStops((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, stopName: e.target.value } : row,
                            ),
                          )
                        }
                        required
                      />
                      <input
                        aria-label={`Stop ${idx + 1} Pickup`}
                        type="time"
                        className={INPUT}
                        value={st.pickupTime}
                        onChange={(e) =>
                          setStops((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, pickupTime: e.target.value } : row,
                            ),
                          )
                        }
                        required
                      />
                      <input
                        aria-label={`Stop ${idx + 1} Drop`}
                        type="time"
                        className={INPUT}
                        value={st.dropTime}
                        onChange={(e) =>
                          setStops((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, dropTime: e.target.value } : row,
                            ),
                          )
                        }
                        required
                      />
                      <div className="flex gap-1.5">
                        <input
                          aria-label={`Stop ${idx + 1} Landmark`}
                          placeholder="Landmark"
                          className={INPUT}
                          value={st.landmark}
                          onChange={(e) =>
                            setStops((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, landmark: e.target.value } : row,
                              ),
                            )
                          }
                        />
                        {stops.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Remove stop ${idx + 1}`}
                            onClick={() => setStops((prev) => prev.filter((_, i) => i !== idx))}
                            className="rounded-xl border border-rose-200 px-2 text-rose-600 dark:border-rose-800/60 dark:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-xl bg-[#663CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
                  >
                    Save Route
                  </button>
                </div>
              </form>
            </section>
          )}

          <div className="space-y-3">
            {workspace.routes.length === 0 ? (
              <div className={`${CARD} py-10 text-center text-xs text-[#4D5072] dark:text-[#9EA4C8]`}>
                No transport routes configured yet.
              </div>
            ) : (
              workspace.routes.map((route) => (
                <div key={route.id} className={CARD}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#EDE7FF] px-2 py-0.5 text-[10px] font-extrabold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                          {route.routeCode}
                        </span>
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          {route.status}
                        </span>
                        {route.vehicleCode && (
                          <span className="text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
                            {route.vehicleCode} ({route.registrationNumber}) · Driver:{" "}
                            {route.driverName}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                        {route.routeName}
                      </h3>
                    </div>
                    <span className="rounded-full bg-[#E8F4FE] px-3 py-1 text-[11px] font-extrabold text-[#0369A1] dark:bg-[#112743] dark:text-[#7DD3FC]">
                      {route.allocatedSeats} / {route.seatingCapacity} Seats Used
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {route.stops.map((st) => (
                      <div key={st.id} className={`${SUBTLE} text-xs`}>
                        <p className="flex items-center gap-1.5 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                          <MapPin className="h-3.5 w-3.5 text-[#663CF6] dark:text-[#A78BFA]" />
                          <span>
                            #{st.stopOrder} {st.stopName}
                          </span>
                        </p>
                        <p className="mt-1 text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                          Pickup {st.pickupTime} · Drop {st.dropTime}
                          {st.landmark ? ` · ${st.landmark}` : ""}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Vehicles & Crew */}
      {activeTab === "vehicles" && workspace.canManageTransport && (
        <div className="space-y-6">
          <section className={CARD} aria-label="Register Vehicle and Driver">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              <ShieldCheck className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
              <span>Add School Bus / Van &amp; Driver</span>
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await runAction(
                  {
                    action: "UPSERT_VEHICLE",
                    registrationNumber: regNumber,
                    vehicleType,
                    seatingCapacity: Number(capacity) || 30,
                    driverName,
                    driverPhone,
                    attendantName: attendantName || null,
                    emergencyContact,
                    status: vehicleStatus,
                  },
                  "Vehicle record saved.",
                );
                if (ok) {
                  setRegNumber("");
                  setDriverName("");
                  setDriverPhone("");
                  setAttendantName("");
                  setEmergencyContact("");
                }
              }}
              className="mt-4 space-y-3"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label
                    htmlFor="veh-reg"
                    className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                  >
                    Registration Number
                  </label>
                  <input
                    id="veh-reg"
                    className={INPUT}
                    placeholder="e.g. MH12AB1234"
                    value={regNumber}
                    onChange={(e) => setRegNumber(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="veh-type"
                    className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                  >
                    Vehicle Type
                  </label>
                  <select
                    id="veh-type"
                    className={INPUT}
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value as TransportVehicleType)}
                  >
                    {TRANSPORT_VEHICLE_TYPES.map((vt) => (
                      <option key={vt} value={vt}>
                        {vt.replace("_", " ")}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="veh-capacity"
                    className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                  >
                    Seating Capacity
                  </label>
                  <input
                    id="veh-capacity"
                    type="number"
                    min={1}
                    max={120}
                    className={INPUT}
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="veh-status"
                    className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                  >
                    Status
                  </label>
                  <select
                    id="veh-status"
                    className={INPUT}
                    value={vehicleStatus}
                    onChange={(e) => setVehicleStatus(e.target.value as TransportVehicleStatus)}
                  >
                    {TRANSPORT_VEHICLE_STATUSES.map((vs) => (
                      <option key={vs} value={vs}>
                        {vs}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label
                    htmlFor="veh-driver-name"
                    className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                  >
                    Driver Name
                  </label>
                  <input
                    id="veh-driver-name"
                    className={INPUT}
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="veh-driver-phone"
                    className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                  >
                    Driver Phone
                  </label>
                  <input
                    id="veh-driver-phone"
                    className={INPUT}
                    value={driverPhone}
                    onChange={(e) => setDriverPhone(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="veh-attendant"
                    className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                  >
                    Attendant Name
                  </label>
                  <input
                    id="veh-attendant"
                    className={INPUT}
                    value={attendantName}
                    onChange={(e) => setAttendantName(e.target.value)}
                  />
                </div>
                <div>
                  <label
                    htmlFor="veh-emergency"
                    className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                  >
                    Emergency Helpline
                  </label>
                  <input
                    id="veh-emergency"
                    className={INPUT}
                    value={emergencyContact}
                    onChange={(e) => setEmergencyContact(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-[#663CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
                >
                  Save Vehicle
                </button>
              </div>
            </form>
          </section>

          <div className="space-y-3">
            {workspace.vehicles.map((v) => (
              <div
                key={v.id}
                className={`${CARD} flex flex-wrap items-center justify-between gap-4`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#EDE7FF] px-2 py-0.5 text-[10px] font-extrabold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                      {v.vehicleCode}
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      {v.status}
                    </span>
                    <span className="text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
                      {v.vehicleType} · {v.seatingCapacity} Seats
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                    {v.registrationNumber}
                  </p>
                  <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                    Driver: {v.driverName} ({v.driverPhone})
                    {v.attendantName ? ` · Attendant: ${v.attendantName}` : ""} · Emergency:{" "}
                    {v.emergencyContact}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Student Transport Allocations */}
      {activeTab === "allocations" && (
        <div className="space-y-6">
          {workspace.canManageTransport && (
            <section className={CARD} aria-label="Allocate Student Transport">
              <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                Allocate Student to Route &amp; Stop
              </h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await runAction(
                    {
                      action: "ALLOCATE_STUDENT",
                      studentId: allocStudentId,
                      routeId: allocRouteId,
                      stopId: allocStopId || selectedRoute?.stops[0]?.id || "",
                      tripMode,
                    },
                    "Student allocated to transport route.",
                  );
                }}
                className="mt-4 space-y-3"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <div>
                    <label
                      htmlFor="alloc-student"
                      className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                    >
                      Select Student
                    </label>
                    <select
                      id="alloc-student"
                      className={INPUT}
                      value={allocStudentId}
                      onChange={(e) => setAllocStudentId(e.target.value)}
                    >
                      {(workspace.studentOptions ?? []).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.studentName} ({s.admissionNumber})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="alloc-route"
                      className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                    >
                      Transport Route
                    </label>
                    <select
                      id="alloc-route"
                      className={INPUT}
                      value={allocRouteId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setAllocRouteId(nextId);
                        const found = workspace.routes.find((r) => r.id === nextId);
                        setAllocStopId(found?.stops[0]?.id ?? "");
                      }}
                    >
                      {workspace.routes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.routeCode} · {r.routeName} ({r.allocatedSeats}/{r.seatingCapacity})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="alloc-stop"
                      className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                    >
                      Boarding / Drop Stop
                    </label>
                    <select
                      id="alloc-stop"
                      className={INPUT}
                      value={allocStopId}
                      onChange={(e) => setAllocStopId(e.target.value)}
                    >
                      {(selectedRoute?.stops ?? []).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.stopName} ({s.pickupTime} / {s.dropTime})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="alloc-trip-mode"
                      className="mb-1 block text-[11px] font-bold text-[#4D5072] dark:text-[#9EA4C8]"
                    >
                      Trip Mode
                    </label>
                    <select
                      id="alloc-trip-mode"
                      className={INPUT}
                      value={tripMode}
                      onChange={(e) => setTripMode(e.target.value as TransportTripMode)}
                    >
                      {TRANSPORT_TRIP_MODES.map((tm) => (
                        <option key={tm} value={tm}>
                          {tm.replace("_", " ")}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy || !allocStudentId || !allocRouteId}
                    className="rounded-xl bg-[#663CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
                  >
                    Allocate Student
                  </button>
                </div>
              </form>
            </section>
          )}

          <div className="space-y-3">
            {workspace.allocations.length === 0 ? (
              <div className={`${CARD} py-8 text-center text-xs text-[#4D5072] dark:text-[#9EA4C8]`}>
                No student transport allocations recorded yet.
              </div>
            ) : (
              workspace.allocations.map((alloc) => (
                <div
                  key={alloc.id}
                  className={`${CARD} flex flex-wrap items-center justify-between gap-4`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#EDE7FF] px-2 py-0.5 text-[10px] font-extrabold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                        {alloc.allocationRef}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          alloc.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {alloc.status}
                      </span>
                      <span className="text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
                        {alloc.tripMode.replace("_", " ")}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                      {alloc.studentName} ({alloc.admissionNumber}) · {alloc.className} -{" "}
                      {alloc.sectionName}
                    </p>
                    <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                      Route {alloc.routeCode}: {alloc.routeName} · Stop: {alloc.stopName} (Pickup{" "}
                      {alloc.pickupTime} / Drop {alloc.dropTime}) · Vehicle:{" "}
                      {alloc.registrationNumber ?? "TBA"}
                    </p>
                  </div>
                  {workspace.canManageTransport && alloc.status === "ACTIVE" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          { action: "RELEASE_ALLOCATION", allocationId: alloc.id },
                          `Transport allocation released for ${alloc.studentName}.`,
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Release Seat
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
