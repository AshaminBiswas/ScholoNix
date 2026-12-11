"use client";

import React from "react";
import { Radio, Wifi, WifiOff } from "lucide-react";

interface GPSStatusIndicatorProps {
  connected: boolean;
  isStale?: boolean;
  streamConnected?: boolean;
  lastUpdateIso?: string | null;
}

export function GPSStatusIndicator({
  connected,
  isStale = false,
  streamConnected = false,
  lastUpdateIso,
}: GPSStatusIndicatorProps) {
  const label = connected
    ? streamConnected
      ? "GPS Live (Stream)"
      : "GPS Live (Polling)"
    : isStale
      ? "Stale GPS (>90s)"
      : "GPS Disconnected";

  const tone = connected
    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
    : isStale
      ? "bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300"
      : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";

  const Icon = connected ? (streamConnected ? Radio : Wifi) : WifiOff;

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${tone}`}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      <span>{label}</span>
      {lastUpdateIso ? (
        <span className="opacity-80">
          · {new Date(lastUpdateIso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
        </span>
      ) : null}
    </span>
  );
}
