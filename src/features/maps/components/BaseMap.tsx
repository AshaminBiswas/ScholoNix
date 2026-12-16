"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Crosshair,
  Eye,
  EyeOff,
  LocateFixed,
  Maximize2,
  Minimize2,
  Navigation2,
  RotateCcw,
  Route as RouteIcon,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import "maplibre-gl/dist/maplibre-gl.css";
import type * as GeoJSON from "geojson";
import { MAP_CONFIG, resolveMapStyleUrl } from "@/features/maps/services/map-config";
import type {
  MapGeofenceZone,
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

function createCircleRingCoords(lat: number, lng: number, radiusMeters: number, steps = 32): [number, number][] {
  const ring: [number, number][] = [];
  const latRad = (lat * Math.PI) / 180;
  const dLat = radiusMeters / 111132.954;
  const dLng = radiusMeters / (111132.954 * Math.max(0.2, Math.cos(latRad)));
  for (let i = 0; i <= steps; i += 1) {
    const theta = (i / steps) * Math.PI * 2;
    ring.push([lng + dLng * Math.cos(theta), lat + dLat * Math.sin(theta)]);
  }
  return ring;
}

interface BaseMapProps {
  vehicles: MapVehicleMarker[];
  stops?: MapStopMarker[];
  geofences?: MapGeofenceZone[];
  routeGeometry?: MapRouteGeometry | null;
  selectedVehicleId?: string | null;
  onSelectVehicle?: (vehicleId: string) => void;
  followBus?: boolean;
  onFollowBusChange?: (follow: boolean) => void;
  enableClustering?: boolean;
  heightClassName?: string;
  showRouteToggle?: boolean;
  emptyMessage?: string;
}

export function BaseMap({
  vehicles,
  stops = [],
  geofences = [],
  routeGeometry = null,
  selectedVehicleId = null,
  onSelectVehicle,
  followBus: controlledFollowBus,
  onFollowBusChange,
  enableClustering = false,
  heightClassName = "h-[420px]",
  showRouteToggle = true,
  emptyMessage = "Waiting for real-time GPS coordinates from active bus trips.",
}: BaseMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const mlRef = useRef<typeof import("maplibre-gl") | null>(null);
  const vehicleMarkersRef = useRef<Map<string, import("maplibre-gl").Marker>>(new Map());
  const stopMarkersRef = useRef<import("maplibre-gl").Marker[]>([]);
  const userLocationMarkerRef = useRef<import("maplibre-gl").Marker | null>(null);
  const onSelectRef = useRef(onSelectVehicle);
  onSelectRef.current = onSelectVehicle;

  const [isDark, setIsDark] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [tileError, setTileError] = useState<string | null>(null);
  const [showRoute, setShowRoute] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [internalFollow, setInternalFollow] = useState(false);

  const followBus = controlledFollowBus ?? internalFollow;
  const setFollowBus = (next: boolean) => {
    setInternalFollow(next);
    onFollowBusChange?.(next);
  };
  const setFollowRef = useRef(setFollowBus);
  setFollowRef.current = setFollowBus;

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

        map.on("dragstart", () => {
          setFollowRef.current(false);
        });

        map.on("load", () => {
          if (cancelled) return;
          setTileError(null);
          setMapReady(true);
        });

        map.on("error", (ev) => {
          if (cancelled) return;
          const msg =
            ev?.error instanceof Error ? ev.error.message : "Map tiles temporarily unavailable.";
          if (
            msg.toLowerCase().includes("tile") ||
            msg.toLowerCase().includes("style") ||
            msg.toLowerCase().includes("fetch")
          ) {
            setTileError(
              "Map tiles could not be loaded. Check network or tile provider configuration.",
            );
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
      stopMarkersRef.current.forEach((m) => m.remove());
      stopMarkersRef.current = [];
      userLocationMarkerRef.current?.remove();
      userLocationMarkerRef.current = null;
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

  // Draw or update OSRM route polyline + Geofences + GPS Accuracy circles
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const routeSourceId = "scholonix-route-source";
    const routeLayerId = "scholonix-route-line";
    const geoSourceId = "scholonix-geofences-source";
    const geoFillId = "scholonix-geofences-fill";
    const geoStrokeId = "scholonix-geofences-stroke";
    const accSourceId = "scholonix-accuracy-source";
    const accFillId = "scholonix-accuracy-fill";

    const applyLayers = () => {
      if (!map.isStyleLoaded()) return;

      const coords =
        showRoute && routeGeometry?.coordinates?.length ? routeGeometry.coordinates : [];
      const routeGeoJson: GeoJSON.FeatureCollection = {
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
      const existingRoute = map.getSource(routeSourceId) as
        | import("maplibre-gl").GeoJSONSource
        | undefined;
      if (existingRoute) {
        existingRoute.setData(routeGeoJson);
      } else {
        map.addSource(routeSourceId, { type: "geojson", data: routeGeoJson });
        map.addLayer({
          id: routeLayerId,
          type: "line",
          source: routeSourceId,
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": isDark ? "#38BDF8" : "#6D28D9",
            "line-width": 4.5,
            "line-opacity": 0.88,
          },
        });
      }

      const geofenceFeatures: GeoJSON.Feature[] = geofences
        .filter((g) => Number.isFinite(g.lat) && Number.isFinite(g.lng) && g.radiusM > 0)
        .map((g) => ({
          type: "Feature",
          properties: { label: g.label },
          geometry: {
            type: "Polygon",
            coordinates: [createCircleRingCoords(g.lat, g.lng, g.radiusM)],
          },
        }));
      const geofenceData: GeoJSON.FeatureCollection = {
        type: "FeatureCollection",
        features: geofenceFeatures,
      };
      const existingGeo = map.getSource(geoSourceId) as
        | import("maplibre-gl").GeoJSONSource
        | undefined;
      if (existingGeo) {
        existingGeo.setData(geofenceData);
      } else {
        map.addSource(geoSourceId, { type: "geojson", data: geofenceData });
        map.addLayer({
          id: geoFillId,
          type: "fill",
          source: geoSourceId,
          paint: {
            "fill-color": "#7A38E5",
            "fill-opacity": 0.12,
          },
        });
        map.addLayer({
          id: geoStrokeId,
          type: "line",
          source: geoSourceId,
          paint: {
            "line-color": "#7A38E5",
            "line-width": 1.5,
            "line-dasharray": [2, 2],
            "line-opacity": 0.75,
          },
        });
      }

      const accFeatures: GeoJSON.Feature[] = vehicles
        .filter(
          (v) =>
            (v.id === selectedVehicleId || vehicles.length === 1) &&
            v.accuracyM != null &&
            v.accuracyM > 2 &&
            Number.isFinite(v.lat) &&
            Number.isFinite(v.lng),
        )
        .map((v) => ({
          type: "Feature",
          properties: {},
          geometry: {
            type: "Polygon",
            coordinates: [createCircleRingCoords(v.lat, v.lng, Math.min(500, v.accuracyM!))],
          },
        }));
      const accData: GeoJSON.FeatureCollection = {
        type: "FeatureCollection",
        features: accFeatures,
      };
      const existingAcc = map.getSource(accSourceId) as
        | import("maplibre-gl").GeoJSONSource
        | undefined;
      if (existingAcc) {
        existingAcc.setData(accData);
      } else {
        map.addSource(accSourceId, { type: "geojson", data: accData });
        map.addLayer({
          id: accFillId,
          type: "fill",
          source: accSourceId,
          paint: {
            "fill-color": "#22D3EE",
            "fill-opacity": 0.16,
          },
        });
      }
    };

    if (map.isStyleLoaded()) {
      applyLayers();
    } else {
      map.once("style.load", applyLayers);
    }
  }, [mapReady, routeGeometry, showRoute, isDark, geofences, vehicles, selectedVehicleId]);

  // Fleet GeoJSON cluster layer when large fleets >= clusterThreshold
  const shouldCluster = enableClustering && vehicles.length >= MAP_CONFIG.clusterThreshold;

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const clusterSourceId = "scholonix-fleet-cluster-source";
    const clusterCircleId = "scholonix-fleet-clusters";
    const clusterCountId = "scholonix-fleet-cluster-count";
    const unclusteredLayerId = "scholonix-fleet-unclustered";

    const applyClusterLayer = () => {
      if (!map.isStyleLoaded()) return;

      const features: GeoJSON.Feature[] = shouldCluster
        ? vehicles
            .filter((v) => Number.isFinite(v.lat) && Number.isFinite(v.lng))
            .map((v) => ({
              type: "Feature",
              properties: { id: v.id, reg: v.registrationNumber, status: v.status },
              geometry: { type: "Point", coordinates: [v.lng, v.lat] },
            }))
        : [];
      const data: GeoJSON.FeatureCollection = { type: "FeatureCollection", features };
      const existing = map.getSource(clusterSourceId) as
        | import("maplibre-gl").GeoJSONSource
        | undefined;
      if (existing) {
        existing.setData(data);
        return;
      }

      map.addSource(clusterSourceId, {
        type: "geojson",
        data,
        cluster: true,
        clusterMaxZoom: 13,
        clusterRadius: 48,
      });

      map.addLayer({
        id: clusterCircleId,
        type: "circle",
        source: clusterSourceId,
        filter: ["has", "point_count"],
        paint: {
          "circle-color": ["step", ["get", "point_count"], "#6D28D9", 10, "#1535D9", 25, "#D946EF"],
          "circle-radius": ["step", ["get", "point_count"], 18, 10, 22, 25, 26],
          "circle-stroke-width": 2.5,
          "circle-stroke-color": "#FFFFFF",
        },
      });

      map.addLayer({
        id: clusterCountId,
        type: "symbol",
        source: clusterSourceId,
        filter: ["has", "point_count"],
        layout: {
          "text-field": "{point_count_abbreviated}",
          "text-size": 12,
        },
        paint: { "text-color": "#FFFFFF" },
      });

      map.addLayer({
        id: unclusteredLayerId,
        type: "circle",
        source: clusterSourceId,
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": "#059669",
          "circle-radius": 9,
          "circle-stroke-width": 2,
          "circle-stroke-color": "#FFFFFF",
        },
      });

      map.on("click", clusterCircleId, async (e) => {
        const hit = map.queryRenderedFeatures(e.point, { layers: [clusterCircleId] })[0];
        if (!hit || hit.geometry.type !== "Point") return;
        const clusterId = hit.properties?.cluster_id;
        const src = map.getSource(clusterSourceId) as
          | import("maplibre-gl").GeoJSONSource
          | undefined;
        if (src && typeof clusterId === "number") {
          const zoom = await src.getClusterExpansionZoom(clusterId);
          map.easeTo({
            center: hit.geometry.coordinates as [number, number],
            zoom,
            duration: 400,
          });
        }
      });

      map.on("click", unclusteredLayerId, (e) => {
        const hit = map.queryRenderedFeatures(e.point, { layers: [unclusteredLayerId] })[0];
        const id = hit?.properties?.id;
        if (typeof id === "string") onSelectRef.current?.(id);
      });
    };

    if (map.isStyleLoaded()) {
      applyClusterLayer();
    } else {
      map.once("style.load", applyClusterLayer);
    }
  }, [mapReady, shouldCluster, vehicles, isDark]);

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
      el.innerHTML = `<span style="display:inline-flex;align-items:center;justify-content:center;width:${stop.isHighlighted ? 20 : 16}px;height:${stop.isHighlighted ? 20 : 16}px;border-radius:9999px;background:${stop.isHighlighted ? "#10B981" : "#7A38E5"};color:#FFFFFF;font-size:9px;font-weight:800;border:2px solid #FFFFFF;box-shadow:0 1px 4px rgba(0,0,0,0.3);">${stop.order}</span><span style="margin-top:2px;padding:1px 5px;border-radius:4px;font-size:10px;font-weight:700;background:rgba(15,23,42,0.85);color:#fff;white-space:nowrap;">${stop.name.replace(/</g, "&lt;")}</span>`;
      const marker = new ml.Marker({ element: el, anchor: "center" })
        .setLngLat([stop.lng, stop.lat])
        .addTo(map);
      stopMarkersRef.current.push(marker);
    }
  }, [stops, mapReady]);

  // Smoothly update custom rotated ScholoNix bus markers without reloading map
  useEffect(() => {
    const map = mapRef.current;
    const ml = mlRef.current;
    if (!map || !ml || !mapReady) return;

    if (shouldCluster) {
      vehicleMarkersRef.current.forEach((m) => m.remove());
      vehicleMarkersRef.current.clear();
      return;
    }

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
      const rot = typeof v.heading === "number" ? Math.round(v.heading) : 0;
      const existing = vehicleMarkersRef.current.get(v.id);

      if (existing) {
        existing.setLngLat([v.lng, v.lat]);
        const el = existing.getElement();
        el.style.zIndex = isSelected ? "30" : "10";
        const pin = el.querySelector("[data-bus-pin]") as HTMLElement | null;
        if (pin) {
          pin.style.background = color;
          pin.style.boxShadow = isSelected
            ? "0 0 0 4px rgba(41, 216, 245, 0.55), 0 4px 12px rgba(0,0,0,0.35)"
            : "0 2px 8px rgba(0,0,0,0.3)";
        }
        const arrow = el.querySelector("[data-bus-heading]") as HTMLElement | null;
        if (arrow) {
          arrow.style.transform = `rotate(${rot}deg)`;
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
        el.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;gap:2px;">
          <div style="position:relative;display:flex;align-items:center;justify-content:center;">
            <span data-bus-heading="1" style="position:absolute;top:-7px;width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-bottom:8px solid ${color};transform-origin:50% 22px;transform:rotate(${rot}deg);transition:transform 0.4s ease;"></span>
            <span data-bus-pin="1" style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9999px;background:${color};border:2.5px solid #fff;color:#fff;box-shadow:${isSelected ? "0 0 0 4px rgba(41,216,245,0.55),0 4px 12px rgba(0,0,0,0.35)" : "0 2px 8px rgba(0,0,0,0.3)"};">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg>
            </span>
          </div>
          <span style="padding:1px 6px;border-radius:6px;background:rgba(255,255,255,0.95);color:#0F172A;border:1px solid #CBD5E1;font-family:monospace;font-size:10px;font-weight:800;white-space:nowrap;">${v.registrationNumber.replace(/</g, "&lt;")}</span>
        </div>`;
        el.addEventListener("click", () => {
          onSelectRef.current?.(v.id);
        });
        const marker = new ml.Marker({ element: el, anchor: "center" })
          .setLngLat([v.lng, v.lat])
          .addTo(map);
        vehicleMarkersRef.current.set(v.id, marker);
      }
    }
  }, [vehicles, selectedVehicleId, mapReady, shouldCluster]);

  // Follow selected bus smoothly when Follow Bus mode is enabled (or on selection change)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const target = vehicles.find((v) => v.id === selectedVehicleId) ?? vehicles[0];
    if (
      (followBus || selectedVehicleId) &&
      target &&
      Number.isFinite(target.lat) &&
      Number.isFinite(target.lng)
    ) {
      map.easeTo({ center: [target.lng, target.lat], duration: 550 });
    }
  }, [selectedVehicleId, mapReady, vehicles, followBus]);

  const handleZoomIn = () => mapRef.current?.zoomIn({ duration: 250 });
  const handleZoomOut = () => mapRef.current?.zoomOut({ duration: 250 });

  const handleRouteOverview = () => {
    const map = mapRef.current;
    const ml = mlRef.current;
    if (!map || !ml) return;
    setFollowBus(false);
    const bounds = new ml.LngLatBounds();
    let count = 0;
    for (const v of vehicles) {
      if (Number.isFinite(v.lat) && Number.isFinite(v.lng)) {
        bounds.extend([v.lng, v.lat]);
        count += 1;
      }
    }
    for (const s of stops) {
      if (Number.isFinite(s.lat) && Number.isFinite(s.lng)) {
        bounds.extend([s.lng, s.lat]);
        count += 1;
      }
    }
    for (const coord of routeGeometry?.coordinates ?? []) {
      bounds.extend(coord);
      count += 1;
    }
    if (count >= 2) {
      map.fitBounds(bounds, { padding: 48, duration: 550 });
    } else if (vehicles[0]) {
      map.easeTo({ center: [vehicles[0].lng, vehicles[0].lat], zoom: 13, duration: 500 });
    } else {
      map.easeTo({
        center: [MAP_CONFIG.defaultCenter.lng, MAP_CONFIG.defaultCenter.lat],
        zoom: MAP_CONFIG.defaultZoom,
        duration: 500,
      });
    }
  };

  const handleCenterSelected = () => {
    const target = vehicles.find((v) => v.id === selectedVehicleId) ?? vehicles[0];
    if (target) {
      mapRef.current?.easeTo({ center: [target.lng, target.lat], zoom: 14.5, duration: 500 });
    }
  };

  const handleLocateSelf = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation || !mapRef.current || !mlRef.current) {
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lngLat: [number, number] = [pos.coords.longitude, pos.coords.latitude];
        if (!userLocationMarkerRef.current && mlRef.current && mapRef.current) {
          const el = document.createElement("div");
          el.style.width = "14px";
          el.style.height = "14px";
          el.style.borderRadius = "9999px";
          el.style.background = "#2563EB";
          el.style.border = "2.5px solid #FFFFFF";
          el.style.boxShadow = "0 0 0 5px rgba(37,99,235,0.28)";
          userLocationMarkerRef.current = new mlRef.current.Marker({ element: el })
            .setLngLat(lngLat)
            .addTo(mapRef.current);
        } else {
          userLocationMarkerRef.current?.setLngLat(lngLat);
        }
        setFollowBus(false);
        mapRef.current?.easeTo({ center: lngLat, zoom: 14, duration: 500 });
      },
      () => undefined,
      { timeout: 5000 },
    );
  };

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-[#DCE3F0] bg-[#EEF4FF] dark:border-[#1E293B] dark:bg-[#080F1E] ${
        fullscreen ? "fixed inset-4 z-50 h-auto" : heightClassName
      }`}
    >
      <div ref={containerRef} className="h-full w-full" />

      {/* Map Controls */}
      <div className="absolute right-3 top-3 z-20 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Zoom in"
          title="Zoom in"
          className="rounded-xl border border-[#CBD5E1] bg-white/95 p-2 text-[#0F172A] shadow-sm hover:bg-white dark:border-[#334155] dark:bg-[#0F172A]/95 dark:text-[#F8FAFC]"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Zoom out"
          title="Zoom out"
          className="rounded-xl border border-[#CBD5E1] bg-white/95 p-2 text-[#0F172A] shadow-sm hover:bg-white dark:border-[#334155] dark:bg-[#0F172A]/95 dark:text-[#F8FAFC]"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleCenterSelected}
          aria-label="Recenter bus"
          title="Recenter selected bus"
          className="rounded-xl border border-[#CBD5E1] bg-white/95 p-2 text-[#0F172A] shadow-sm hover:bg-white dark:border-[#334155] dark:bg-[#0F172A]/95 dark:text-[#F8FAFC]"
        >
          <LocateFixed className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            const next = !followBus;
            setFollowBus(next);
            if (next) handleCenterSelected();
          }}
          aria-label={followBus ? "Disable follow bus" : "Follow bus"}
          title={followBus ? "Following bus (click to unlock)" : "Follow bus"}
          className={`rounded-xl p-2 shadow-sm ${
            followBus
              ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white"
              : "border border-[#CBD5E1] bg-white/95 text-[#0F172A] hover:bg-white dark:border-[#334155] dark:bg-[#0F172A]/95 dark:text-[#F8FAFC]"
          }`}
        >
          <Navigation2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleRouteOverview}
          aria-label="Route overview"
          title="Fit route & stops overview"
          className="rounded-xl border border-[#CBD5E1] bg-white/95 p-2 text-[#0F172A] shadow-sm hover:bg-white dark:border-[#334155] dark:bg-[#0F172A]/95 dark:text-[#F8FAFC]"
        >
          <RouteIcon className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleLocateSelf}
          aria-label="Current location"
          title="My current location"
          className="rounded-xl border border-[#CBD5E1] bg-white/95 p-2 text-[#0F172A] shadow-sm hover:bg-white dark:border-[#334155] dark:bg-[#0F172A]/95 dark:text-[#F8FAFC]"
        >
          <Crosshair className="h-4 w-4" />
        </button>
        {showRouteToggle && (
          <button
            type="button"
            onClick={() => setShowRoute((s) => !s)}
            aria-label={showRoute ? "Hide route line" : "Show route line"}
            title={showRoute ? "Hide route line" : "Show route line"}
            className="rounded-xl border border-[#CBD5E1] bg-white/95 p-2 text-[#0F172A] shadow-sm hover:bg-white dark:border-[#334155] dark:bg-[#0F172A]/95 dark:text-[#F8FAFC]"
          >
            {showRoute ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          </button>
        )}
        <button
          type="button"
          onClick={handleRouteOverview}
          aria-label="Reset view"
          title="Reset map view"
          className="rounded-xl border border-[#CBD5E1] bg-white/95 p-2 text-[#0F172A] shadow-sm hover:bg-white dark:border-[#334155] dark:bg-[#0F172A]/95 dark:text-[#F8FAFC]"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setFullscreen((f) => !f)}
          aria-label={fullscreen ? "Exit full screen" : "Full screen map"}
          title={fullscreen ? "Exit full screen" : "Full screen map"}
          className="rounded-xl border border-[#CBD5E1] bg-white/95 p-2 text-[#0F172A] shadow-sm hover:bg-white dark:border-[#334155] dark:bg-[#0F172A]/95 dark:text-[#F8FAFC]"
        >
          {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
      </div>

      {/* Follow Bus / Clustering pill */}
      {(followBus || shouldCluster) && (
        <div className="pointer-events-none absolute left-3 top-3 z-20 flex flex-wrap gap-1.5">
          {followBus && (
            <span className="rounded-full bg-[#6D28D9]/90 px-2.5 py-1 text-[10px] font-bold text-white shadow-sm">
              Following Bus · Drag map to unlock
            </span>
          )}
          {shouldCluster && (
            <span className="rounded-full bg-[#0F172A]/85 px-2.5 py-1 text-[10px] font-bold text-white shadow-sm">
              Clustered View ({vehicles.length} vehicles)
            </span>
          )}
        </div>
      )}

      {/* Tile Error Banner */}
      {tileError && (
        <div className="absolute left-3 top-12 z-20 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50/95 px-3 py-2 text-xs font-semibold text-amber-900 shadow-sm dark:border-amber-800 dark:bg-amber-950/95 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{tileError}</span>
        </div>
      )}

      {/* Empty GPS Overlay */}
      {vehicles.length === 0 && !stops.length && !(routeGeometry?.coordinates?.length) && (
        <div className="pointer-events-none absolute inset-x-4 bottom-10 z-10 flex justify-center">
          <div className="rounded-xl border border-[#CBD5E1] bg-white/90 px-3.5 py-2 text-center text-xs font-semibold text-[#0F172A] shadow-sm dark:border-[#334155] dark:bg-[#0F172A]/90 dark:text-[#F8FAFC]">
            {emptyMessage}
          </div>
        </div>
      )}
    </div>
  );
}
