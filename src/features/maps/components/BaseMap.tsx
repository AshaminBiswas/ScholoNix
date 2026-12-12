"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Eye,
  EyeOff,
  LocateFixed,
  Maximize2,
  Minimize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { MAP_CONFIG, resolveMapStyleUrl } from "@/features/maps/services/map-config";
import type {
  MapRouteGeometry,
  MapStopMarker,
  MapVehicleMarker,
  VehicleLiveStatus,
} from "@/features/maps/types/map.types";

const STATUS_PIN_COLORS: Record<VehicleLiveStatus, string> = {
  MOVING: "#059669",
  STOPPED: "#D97706",
  DELAYED: "#E11D48",
  COMPLETED: "#4F46E5",
  STALE: "#EA580C",
  DISCONNECTED: "#64748B",
};

interface BaseMapProps {
  vehicles: MapVehicleMarker[];
  stops?: MapStopMarker[];
  routeGeometry?: MapRouteGeometry | null;
  selectedVehicleId?: string | null;
  onSelectVehicle?: (vehicleId: string) => void;
  heightClassName?: string;
  showRouteToggle?: boolean;
  emptyMessage?: string;
}

export function BaseMap({
  vehicles,
  stops = [],
  routeGeometry = null,
  selectedVehicleId = null,
  onSelectVehicle,
  heightClassName = "h-[420px]",
  showRouteToggle = true,
  emptyMessage = "Waiting for real-time GPS coordinates from active bus trips.",
}: BaseMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const mlRef = useRef<typeof import("maplibre-gl") | null>(null);
  const vehicleMarkersRef = useRef<Map<string, import("maplibre-gl").Marker>>(new Map());
  const stopMarkersRef = useRef<import("maplibre-gl").Marker[]>([]);
  const onSelectRef = useRef(onSelectVehicle);
  onSelectRef.current = onSelectVehicle;

  const [isDark, setIsDark] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [tileError, setTileError] = useState<string | null>(null);
  const [showRoute, setShowRoute] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);

  // Detect document dark class for Light/Dark map parity
  useEffect(() => {
    if (typeof document === "undefined") return;
    const check = () => setIsDark(document.documentElement.classList.contains("dark"));
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  // Initialize MapLibre GL JS lazily on client
  useEffect(() => {
    let cancelled = false;
    const container = containerRef.current;
    const vehicleMarkers = vehicleMarkersRef.current;
    const stopMarkers = stopMarkersRef.current;
    if (!container) return;

    (async () => {
      try {
        const maplibre = await import("maplibre-gl");
        if (cancelled || !containerRef.current) return;
        mlRef.current = maplibre;

        const map = new maplibre.Map({
          container: containerRef.current,
          style: resolveMapStyleUrl(document.documentElement.classList.contains("dark")),
          center: [MAP_CONFIG.defaultCenter.lng, MAP_CONFIG.defaultCenter.lat],
          zoom: MAP_CONFIG.defaultZoom,
          attributionControl: false,
        });

        map.addControl(
          new maplibre.AttributionControl({
            compact: true,
            customAttribution: MAP_CONFIG.attribution,
          }),
          "bottom-right",
        );

        map.on("load", () => {
          if (cancelled) return;
          setTileError(null);
          setMapReady(true);
        });

        map.on("error", (ev) => {
          if (cancelled) return;
          const msg = ev?.error instanceof Error ? ev.error.message : "Map tiles temporarily unavailable.";
          if (msg.toLowerCase().includes("tile") || msg.toLowerCase().includes("style") || msg.toLowerCase().includes("fetch")) {
            setTileError("Map tiles could not be loaded. Check network or tile provider configuration.");
          }
        });

        mapRef.current = map;
      } catch {
        if (!cancelled) {
          setTileError("Unable to initialize MapLibre GL renderer.");
        }
      }
    })();

    return () => {
      cancelled = true;
      vehicleMarkers.forEach((m) => m.remove());
      vehicleMarkers.clear();
      stopMarkers.forEach((m) => m.remove());
      stopMarkersRef.current = [];
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      setMapReady(false);
    };
  }, []);

  // Update map style when Light/Dark theme toggles
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    map.setStyle(resolveMapStyleUrl(isDark));
  }, [isDark, mapReady]);

  // Draw or update OSRM route polyline GeoJSON layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const sourceId = "scholonix-route-source";
    const layerId = "scholonix-route-line";

    const applyRouteLayer = () => {
      const coords = showRoute && routeGeometry?.coordinates?.length ? routeGeometry.coordinates : [];
      const geojson: GeoJSON.FeatureCollection = {
        type: "FeatureCollection",
        features:
          coords.length >= 2
            ? [
                {
                  type: "Feature",
                  properties: {},
                  geometry: { type: "LineString", coordinates: coords },
                },
              ]
            : [],
      };

      const existingSource = map.getSource(sourceId) as import("maplibre-gl").GeoJSONSource | undefined;
      if (existingSource) {
        existingSource.setData(geojson);
      } else if (map.isStyleLoaded()) {
        map.addSource(sourceId, { type: "geojson", data: geojson });
        map.addLayer({
          id: layerId,
          type: "line",
          source: sourceId,
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#7A38E5",
            "line-width": 4,
            "line-opacity": 0.85,
          },
        });
      }
    };

    if (map.isStyleLoaded()) {
      applyRouteLayer();
    } else {
      map.once("style.load", applyRouteLayer);
    }
  }, [mapReady, routeGeometry, showRoute, isDark]);

  // Sync stop markers
  useEffect(() => {
    const map = mapRef.current;
    const ml = mlRef.current;
    if (!map || !ml || !mapReady) return;

    stopMarkersRef.current.forEach((m) => m.remove());
    stopMarkersRef.current = [];

    for (const stop of stops) {
      if (!Number.isFinite(stop.lat) || !Number.isFinite(stop.lng)) continue;
      const el = document.createElement("div");
      el.className = "flex flex-col items-center pointer-events-auto";
      el.innerHTML = `<span style="display:inline-block;width:${stop.isHighlighted ? 14 : 10}px;height:${stop.isHighlighted ? 14 : 10}px;border-radius:9999px;background:${stop.isHighlighted ? "#22D3EE" : "#FFFFFF"};border:2.5px solid #7A38E5;box-shadow:0 1px 4px rgba(0,0,0,0.3);"></span><span style="margin-top:2px;padding:1px 5px;border-radius:4px;font-size:10px;font-weight:700;background:rgba(15,23,42,0.82);color:#fff;white-space:nowrap;">${stop.name.replace(/</g, "&lt;")}</span>`;
      const marker = new ml.Marker({ element: el, anchor: "center" })
        .setLngLat([stop.lng, stop.lat])
        .addTo(map);
      stopMarkersRef.current.push(marker);
    }
  }, [stops, mapReady]);

  // Smoothly update / add / remove vehicle markers without reloading the map
  useEffect(() => {
    const map = mapRef.current;
    const ml = mlRef.current;
    if (!map || !ml || !mapReady) return;

    const activeIds = new Set(vehicles.map((v) => v.id));
    vehicleMarkersRef.current.forEach((marker, id) => {
      if (!activeIds.has(id)) {
        marker.remove();
        vehicleMarkersRef.current.delete(id);
      }
    });

    for (const v of vehicles) {
      if (!Number.isFinite(v.lat) || !Number.isFinite(v.lng)) continue;
      const color = STATUS_PIN_COLORS[v.status];
      const isSelected = v.id === selectedVehicleId;
      const existing = vehicleMarkersRef.current.get(v.id);

      if (existing) {
        existing.setLngLat([v.lng, v.lat]);
        const el = existing.getElement();
        el.style.zIndex = isSelected ? "30" : "10";
        const badge = el.querySelector("[data-bus-pin]") as HTMLElement | null;
        if (badge) {
          badge.style.background = color;
          badge.style.boxShadow = isSelected
            ? "0 0 0 4px rgba(41, 216, 245, 0.55), 0 4px 12px rgba(0,0,0,0.35)"
            : "0 2px 8px rgba(0,0,0,0.3)";
        }
      } else {
        const el = document.createElement("button");
        el.type = "button";
        el.style.cursor = "pointer";
        el.style.border = "none";
        el.style.background = "transparent";
        el.style.padding = "0";
        el.style.transition = "transform 0.5s ease";
        el.style.zIndex = isSelected ? "30" : "10";
        el.setAttribute("aria-label", `Select bus ${v.registrationNumber}`);
        el.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;gap:2px;"><span data-bus-pin="1" style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:9999px;background:${color};border:2px solid #fff;color:#fff;font-size:14px;font-weight:800;box-shadow:${isSelected ? "0 0 0 4px rgba(41,216,245,0.55),0 4px 12px rgba(0,0,0,0.35)" : "0 2px 8px rgba(0,0,0,0.3)"};">🚌</span><span style="padding:1px 6px;border-radius:6px;background:rgba(255,255,255,0.95);color:#0F172A;border:1px solid #CBD5E1;font-family:monospace;font-size:10px;font-weight:800;white-space:nowrap;">${v.registrationNumber.replace(/</g, "&lt;")}</span></div>`;
        el.addEventListener("click", () => {
          onSelectRef.current?.(v.id);
        });
        const marker = new ml.Marker({ element: el, anchor: "center" })
          .setLngLat([v.lng, v.lat])
          .addTo(map);
        vehicleMarkersRef.current.set(v.id, marker);
      }
    }
  }, [vehicles, selectedVehicleId, mapReady]);

  // Center map on selected vehicle when selection changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !selectedVehicleId) return;
    const target = vehicles.find((v) => v.id === selectedVehicleId);
    if (target && Number.isFinite(target.lat) && Number.isFinite(target.lng)) {
      map.easeTo({ center: [target.lng, target.lat], duration: 600 });
    }
  }, [selectedVehicleId, mapReady, vehicles]);

  const handleZoomIn = () => mapRef.current?.zoomIn({ duration: 250 });
  const handleZoomOut = () => mapRef.current?.zoomOut({ duration: 250 });
  const handleReset = () => {
    const first = vehicles[0];
    mapRef.current?.easeTo({
      center: first
        ? [first.lng, first.lat]
        : [MAP_CONFIG.defaultCenter.lng, MAP_CONFIG.defaultCenter.lat],
      zoom: MAP_CONFIG.defaultZoom,
      duration: 500,
    });
  };
  const handleCenterSelected = () => {
    const target = vehicles.find((v) => v.id === selectedVehicleId) ?? vehicles[0];
    if (target) {
      mapRef.current?.easeTo({ center: [target.lng, target.lat], zoom: 14, duration: 500 });
    }
  };

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-[#DCE3F0] bg-[#EEF4FF] dark:border-[#1E293B] dark:bg-[#080F1E] ${
        fullscreen ? "fixed inset-4 z-50 h-auto" : heightClassName
      }`}
    >
      <link
        rel="stylesheet"
        href="https://unpkg.com/maplibre-gl@5.0.0/dist/maplibre-gl.css"
      />
      <div ref={containerRef} className="h-full w-full" />

      {/* Map Controls */}
      <div className="absolute right-3 top-3 z-20 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Zoom in"
          className="rounded-xl border border-[#CBD5E1] bg-white/95 p-2 text-[#0F172A] shadow-sm hover:bg-white dark:border-[#334155] dark:bg-[#0F172A]/95 dark:text-[#F8FAFC]"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Zoom out"
          className="rounded-xl border border-[#CBD5E1] bg-white/95 p-2 text-[#0F172A] shadow-sm hover:bg-white dark:border-[#334155] dark:bg-[#0F172A]/95 dark:text-[#F8FAFC]"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleCenterSelected}
          aria-label="Center selected bus"
          className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] p-2 text-white shadow-sm"
        >
          <LocateFixed className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleReset}
          aria-label="Reset map"
          className="rounded-xl border border-[#CBD5E1] bg-white/95 p-2 text-[#0F172A] shadow-sm hover:bg-white dark:border-[#334155] dark:bg-[#0F172A]/95 dark:text-[#F8FAFC]"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
        {showRouteToggle && (
          <button
            type="button"
            onClick={() => setShowRoute((s) => !s)}
            aria-label={showRoute ? "Hide route line" : "Show route line"}
            className="rounded-xl border border-[#CBD5E1] bg-white/95 p-2 text-[#0F172A] shadow-sm hover:bg-white dark:border-[#334155] dark:bg-[#0F172A]/95 dark:text-[#F8FAFC]"
          >
            {showRoute ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          </button>
        )}
        <button
          type="button"
          onClick={() => setFullscreen((f) => !f)}
          aria-label={fullscreen ? "Exit full screen" : "Full screen map"}
          className="rounded-xl border border-[#CBD5E1] bg-white/95 p-2 text-[#0F172A] shadow-sm hover:bg-white dark:border-[#334155] dark:bg-[#0F172A]/95 dark:text-[#F8FAFC]"
        >
          {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
      </div>

      {/* Tile Error Banner */}
      {tileError && (
        <div className="absolute left-3 top-3 z-20 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50/95 px-3 py-2 text-xs font-semibold text-amber-900 shadow-sm dark:border-amber-800 dark:bg-amber-950/95 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{tileError}</span>
        </div>
      )}

      {/* Empty GPS Overlay */}
      {vehicles.length === 0 && (
        <div className="pointer-events-none absolute inset-x-4 bottom-10 z-10 flex justify-center">
          <div className="rounded-xl border border-[#CBD5E1] bg-white/90 px-3.5 py-2 text-center text-xs font-semibold text-[#0F172A] shadow-sm dark:border-[#334155] dark:bg-[#0F172A]/90 dark:text-[#F8FAFC]">
            {emptyMessage}
          </div>
        </div>
      )}
    </div>
  );
}
