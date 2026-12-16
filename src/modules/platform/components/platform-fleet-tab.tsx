"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Bus, CheckCircle2, Navigation, RefreshCw, Route as RouteIcon, ShieldCheck, WifiOff } from "lucide-react";

interface PlatformFleetSchoolRow {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  totalVehicles: number;
  activeVehicles: number;
  totalRoutes: number;
  runningTrips: number;
  completedTrips: number;
  staleTrips: number;
  sosCount: number;
}

interface PlatformFleetPayload {
  retentionDays: number;
  totals: {
    schoolsTracked: number;
    totalVehicles: number;
    activeVehicles: number;
    totalRoutes: number;
    runningTrips: number;
    completedTrips: number;
    staleTrips: number;
    sosCount: number;
  };
  schools: PlatformFleetSchoolRow[];
}

export function PlatformFleetTab({
  onSelectSchool,
}: {
  onSelectSchool?: (schoolId: string) => void;
}) {
  const [data, setData] = useState<PlatformFleetPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadFleet = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/platform/fleet", { cache: "no-store" });
      const json = (await res.json()) as PlatformFleetPayload & {
        success?: boolean;
        error?: { message?: string };
      };
      if (!res.ok) {
        throw new Error(json.error?.message || "Failed to load platform fleet monitoring.");
      }
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load platform fleet monitoring.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFleet();
  }, [loadFleet]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[18px] border border-white/80 bg-white/85 p-4 shadow-[0_8px_24px_rgba(79,39,232,0.06)] dark:border-[#1E293B] dark:bg-[#0F172A]/95">
        <div>
          <h2 className="flex items-center gap-2 text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <Bus className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <span>Platform Live Fleet Monitoring</span>
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Tenant-isolated aggregate telemetry across authorized schools · History retention:{" "}
            {data?.retentionDays ?? 30} days.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadFleet()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Fleet
        </button>
      </div>

      {error ? (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Tracked Schools", value: data?.totals.schoolsTracked ?? 0, icon: ShieldCheck },
          { label: "Total Buses", value: data?.totals.totalVehicles ?? 0, icon: Bus },
          { label: "Active Buses", value: data?.totals.activeVehicles ?? 0, icon: CheckCircle2 },
          { label: "Running Trips", value: data?.totals.runningTrips ?? 0, icon: Navigation },
          { label: "Completed Trips", value: data?.totals.completedTrips ?? 0, icon: RouteIcon },
          { label: "Stale / SOS Alerts", value: (data?.totals.staleTrips ?? 0) + (data?.totals.sosCount ?? 0), icon: WifiOff },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl border border-white/80 bg-white/90 p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                <Icon className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
                <span>{kpi.label}</span>
              </div>
              <p className="mt-1 text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                {kpi.value}
              </p>
            </div>
          );
        })}
      </div>

      <div className="rounded-[18px] border border-white/80 bg-white/90 p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95">
        <h3 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
          Per-School Fleet Health ({data?.schools.length ?? 0})
        </h3>
        {!data?.schools.length ? (
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            No schools currently have active transport vehicles or recorded trips.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2">School</th>
                  <th className="py-2">Vehicles</th>
                  <th className="py-2">Routes</th>
                  <th className="py-2">Running</th>
                  <th className="py-2">Completed</th>
                  <th className="py-2">Stale</th>
                  <th className="py-2">SOS</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.schools.map((row) => (
                  <tr key={row.schoolId} className="border-b border-[#F1F5F9] dark:border-[#1E293B]/60">
                    <td className="py-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {row.schoolName} <span className="text-[10px] font-mono text-[#64748B]">({row.schoolSlug})</span>
                    </td>
                    <td className="py-2.5 text-[#334155] dark:text-[#CBD5E1]">
                      {row.activeVehicles}/{row.totalVehicles}
                    </td>
                    <td className="py-2.5 text-[#334155] dark:text-[#CBD5E1]">{row.totalRoutes}</td>
                    <td className="py-2.5 font-bold text-emerald-600 dark:text-emerald-400">{row.runningTrips}</td>
                    <td className="py-2.5 text-indigo-600 dark:text-indigo-400">{row.completedTrips}</td>
                    <td className="py-2.5 text-amber-600 dark:text-amber-400">{row.staleTrips}</td>
                    <td className="py-2.5 font-bold text-rose-600 dark:text-rose-400">{row.sosCount}</td>
                    <td className="py-2.5 text-right">
                      {onSelectSchool && (
                        <button
                          type="button"
                          onClick={() => onSelectSchool(row.schoolId)}
                          className="rounded-lg border border-[#CBD5E1] px-2.5 py-1 text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] dark:border-[#334155] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
                        >
                          Inspect School
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
