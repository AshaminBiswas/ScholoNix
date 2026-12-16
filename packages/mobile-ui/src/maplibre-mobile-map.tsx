import React, { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { WebView } from "react-native-webview";

interface NativeWebViewHandle {
  injectJavaScript: (script: string) => void;
}

interface NativeWebViewComponentProps {
  ref?: React.Ref<NativeWebViewHandle>;
  source: { html: string };
  style?: unknown;
  javaScriptEnabled?: boolean;
  domStorageEnabled?: boolean;
  originWhitelist?: string[];
  onMessage?: (event: { nativeEvent: { data: string } }) => void;
}

const NativeWebView = WebView as unknown as React.ComponentType<NativeWebViewComponentProps>;
import {
  Crosshair,
  LocateFixed,
  Maximize2,
  Navigation2,
  Plus,
  Minus,
  RefreshCw,
  Route as RouteIcon,
} from "lucide-react-native";
import type { ResolvedThemeMode, TransportThemeTokens } from "@scholonix/mobile-shared";

export interface MobileMapStopPin {
  id: string;
  name: string;
  lat: number;
  lng: number;
  order: number;
  isHighlighted?: boolean;
}

export interface MobileMapBusPosition {
  lat: number;
  lng: number;
  heading?: number | null;
  speedKmh?: number | null;
  accuracyM?: number | null;
  label?: string;
  isSos?: boolean;
  isStale?: boolean;
}

export interface MapLibreMobileMapProps {
  mode: ResolvedThemeMode;
  tokens: TransportThemeTokens;
  height?: number;
  bus: MobileMapBusPosition | null;
  stops: MobileMapStopPin[];
  schoolCoord?: { lat: number; lng: number; name?: string | null } | null;
  routeCoordinates?: Array<[number, number]> | null;
  followBus: boolean;
  onFollowBusChange: (follow: boolean) => void;
  updatedLabel: string;
  onExpand?: () => void;
  onRefresh?: () => void;
}

const envMap = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } })
  .process?.env;

const DEFAULT_LIGHT_STYLE =
  envMap?.EXPO_PUBLIC_MAP_STYLE_URL?.trim() ||
  "https://tiles.openfreemap.org/styles/liberty";
const DEFAULT_DARK_STYLE =
  envMap?.EXPO_PUBLIC_MAP_DARK_STYLE_URL?.trim() ||
  "https://tiles.openfreemap.org/styles/dark";
const ATTRIBUTION = "© OpenStreetMap contributors · Tiles by OpenFreeMap";

function buildNativeMapHtml(initialPayload: string, lightStyle: string, darkStyle: string): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" />
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
<style>
  html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #0f172a; font-family: system-ui, -apple-system, sans-serif; }
  .bus-wrap { display:flex; flex-direction:column; align-items:center; pointer-events:none; }
  .bus-arrow { width:0; height:0; border-left:5px solid transparent; border-right:5px solid transparent; border-bottom:8px solid #1535D9; margin-bottom:-2px; transition: transform 0.35s ease; }
  .bus-pill { width:32px; height:32px; border-radius:9999px; background:#FACC15; border:2.5px solid #fff; box-shadow:0 3px 10px rgba(0,0,0,0.35); display:flex; align-items:center; justify-content:center; font-size:15px; }
  .stop-dot { width:18px; height:18px; border-radius:9999px; background:#6D28D9; color:#fff; border:2px solid #fff; font-size:10px; font-weight:800; display:flex; align-items:center; justify-content:center; box-shadow:0 2px 6px rgba(0,0,0,0.3); }
</style>
</head>
<body>
<div id="map"></div>
<script>
  var LIGHT_STYLE = ${JSON.stringify(lightStyle)};
  var DARK_STYLE = ${JSON.stringify(darkStyle)};
  var state = ${initialPayload};
  var currentMode = state.mode || "light";
  var map = new maplibregl.Map({
    container: "map",
    style: currentMode === "dark" ? DARK_STYLE : LIGHT_STYLE,
    center: state.center || [88.3639, 22.5726],
    zoom: 13,
    attributionControl: false
  });
  map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: ${JSON.stringify(ATTRIBUTION)} }), "bottom-right");
  var busMarker = null;
  var stopMarkers = [];
  var userMarker = null;
  var mapLoaded = false;

  map.on("dragstart", function() {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: "USER_DRAG" }));
    }
  });

  function syncLayers() {
    if (!mapLoaded || !map.isStyleLoaded()) return;
    var routeGeo = {
      type: "FeatureCollection",
      features: (state.routeCoordinates && state.routeCoordinates.length >= 2)
        ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: state.routeCoordinates } }]
        : []
    };
    if (map.getSource("route")) {
      map.getSource("route").setData(routeGeo);
    } else {
      map.addSource("route", { type: "geojson", data: routeGeo });
      map.addLayer({ id: "route-line", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": currentMode === "dark" ? "#38BDF8" : "#6D28D9", "line-width": 4.5, "line-opacity": 0.9 } });
    }
  }

  function renderMarkers() {
    stopMarkers.forEach(function(m) { m.remove(); });
    stopMarkers = [];
    (state.stops || []).forEach(function(s) {
      var el = document.createElement("div");
      el.className = "stop-dot";
      el.style.background = s.isHighlighted ? "#10B981" : "#6D28D9";
      el.textContent = String(s.order || "•");
      el.title = s.name || "";
      stopMarkers.push(new maplibregl.Marker({ element: el }).setLngLat([s.lng, s.lat]).addTo(map));
    });
    if (state.schoolCoord) {
      var sel = document.createElement("div");
      sel.className = "stop-dot";
      sel.style.background = "#080B63";
      sel.textContent = "S";
      stopMarkers.push(new maplibregl.Marker({ element: sel }).setLngLat([state.schoolCoord.lng, state.schoolCoord.lat]).addTo(map));
    }
    if (state.bus) {
      var bg = state.bus.isSos ? "#DC2626" : state.bus.isStale ? "#EA580C" : "#FACC15";
      var rot = state.bus.heading || 0;
      if (!busMarker) {
        var wrap = document.createElement("div");
        wrap.className = "bus-wrap";
        wrap.innerHTML = '<div id="b-arrow" class="bus-arrow" style="transform:rotate(' + rot + 'deg)"></div><div id="b-pill" class="bus-pill" style="background:' + bg + '">🚌</div>';
        busMarker = new maplibregl.Marker({ element: wrap, anchor: "center" }).setLngLat([state.bus.lng, state.bus.lat]).addTo(map);
      } else {
        busMarker.setLngLat([state.bus.lng, state.bus.lat]);
        var pill = document.getElementById("b-pill");
        var arr = document.getElementById("b-arrow");
        if (pill) pill.style.background = bg;
        if (arr) arr.style.transform = "rotate(" + rot + "deg)";
      }
      if (state.followBus) {
        map.easeTo({ center: [state.bus.lng, state.bus.lat], duration: 550 });
      }
    }
  }

  map.on("load", function() {
    mapLoaded = true;
    syncLayers();
    renderMarkers();
  });

  window.__scholonixUpdate = function(next) {
    state = next;
    if (next.mode && next.mode !== currentMode) {
      currentMode = next.mode;
      map.setStyle(currentMode === "dark" ? DARK_STYLE : LIGHT_STYLE);
      map.once("style.load", function() { syncLayers(); });
    } else {
      syncLayers();
    }
    renderMarkers();
  };

  window.__scholonixCmd = function(cmd, arg) {
    if (cmd === "zoomIn") map.zoomIn({ duration: 250 });
    if (cmd === "zoomOut") map.zoomOut({ duration: 250 });
    if (cmd === "recenter" && state.bus) map.easeTo({ center: [state.bus.lng, state.bus.lat], zoom: 14.5, duration: 500 });
    if (cmd === "fit") {
      var b = new maplibregl.LngLatBounds();
      var n = 0;
      if (state.bus) { b.extend([state.bus.lng, state.bus.lat]); n++; }
      (state.stops || []).forEach(function(s) { b.extend([s.lng, s.lat]); n++; });
      if (state.schoolCoord) { b.extend([state.schoolCoord.lng, state.schoolCoord.lat]); n++; }
      (state.routeCoordinates || []).forEach(function(c) { b.extend(c); n++; });
      if (n >= 2) map.fitBounds(b, { padding: 38, duration: 500 });
    }
    if (cmd === "self" && arg) {
      if (!userMarker) {
        var u = document.createElement("div");
        u.style.width = "12px"; u.style.height = "12px"; u.style.borderRadius = "9999px";
        u.style.background = "#2563EB"; u.style.border = "2px solid #fff";
        userMarker = new maplibregl.Marker({ element: u }).setLngLat([arg.lng, arg.lat]).addTo(map);
      } else {
        userMarker.setLngLat([arg.lng, arg.lat]);
      }
      map.easeTo({ center: [arg.lng, arg.lat], zoom: 14, duration: 500 });
    }
  };
</script>
</body>
</html>`;
}

export function MapLibreMobileMap({
  mode,
  tokens,
  height = 215,
  bus,
  stops,
  schoolCoord,
  routeCoordinates,
  followBus,
  onFollowBusChange,
  updatedLabel,
  onExpand,
  onRefresh,
}: MapLibreMobileMapProps) {
  const webViewRef = useRef<NativeWebViewHandle | null>(null);
  const webContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const mlRef = useRef<typeof import("maplibre-gl") | null>(null);
  const busMarkerRef = useRef<import("maplibre-gl").Marker | null>(null);
  const stopMarkersRef = useRef<import("maplibre-gl").Marker[]>([]);
  const followRef = useRef(onFollowBusChange);
  followRef.current = onFollowBusChange;
  const [webMapReady, setWebMapReady] = useState(false);

  const centerLngLat: [number, number] = useMemo(() => {
    if (bus) return [bus.lng, bus.lat];
    if (stops[0]) return [stops[0].lng, stops[0].lat];
    if (schoolCoord) return [schoolCoord.lng, schoolCoord.lat];
    return [88.3639, 22.5726];
  }, [bus, stops, schoolCoord]);

  // Inject stylesheet for MapLibre on Web once
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const linkId = "scholonix-maplibre-css";
    if (!document.getElementById(linkId)) {
      const link = document.createElement("link");
      link.id = linkId;
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css";
      document.head.appendChild(link);
    }
  }, []);

  // Initialize MapLibre GL JS directly on Web
  useEffect(() => {
    if (Platform.OS !== "web" || !webContainerRef.current) return;
    let cancelled = false;

    (async () => {
      try {
        const ml = await import("maplibre-gl");
        if (cancelled || !webContainerRef.current) return;
        mlRef.current = ml;
        const map = new ml.Map({
          container: webContainerRef.current,
          style: mode === "dark" ? DEFAULT_DARK_STYLE : DEFAULT_LIGHT_STYLE,
          center: centerLngLat,
          zoom: 13,
          attributionControl: false,
        });
        map.addControl(
          new ml.AttributionControl({ compact: true, customAttribution: ATTRIBUTION }),
          "bottom-right",
        );
        map.on("dragstart", () => followRef.current(false));
        map.on("load", () => {
          if (!cancelled) setWebMapReady(true);
        });
        mapRef.current = map;
      } catch {
        // Silent graceful fallback
      }
    })();

    return () => {
      cancelled = true;
      busMarkerRef.current?.remove();
      busMarkerRef.current = null;
      stopMarkersRef.current.forEach((m) => m.remove());
      stopMarkersRef.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
      setWebMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update Web MapLibre style cleanly
  useEffect(() => {
    if (Platform.OS !== "web" || !mapRef.current || !webMapReady) return;
    mapRef.current.setStyle(mode === "dark" ? DEFAULT_DARK_STYLE : DEFAULT_LIGHT_STYLE);
  }, [mode, webMapReady]);

  // Sync Web markers & route GeoJSON without map reload
  useEffect(() => {
    if (Platform.OS !== "web" || !mapRef.current || !mlRef.current || !webMapReady) return;
    const map = mapRef.current;
    const ml = mlRef.current;

    const applyRoute = () => {
      if (!map.isStyleLoaded()) return;
      const geojson = {
        type: "FeatureCollection" as const,
        features:
          routeCoordinates && routeCoordinates.length >= 2
            ? [
                {
                  type: "Feature" as const,
                  properties: {},
                  geometry: { type: "LineString" as const, coordinates: routeCoordinates },
                },
              ]
            : [],
      };
      const src = map.getSource("mobile-route") as import("maplibre-gl").GeoJSONSource | undefined;
      if (src) {
        src.setData(geojson);
      } else {
        map.addSource("mobile-route", { type: "geojson", data: geojson });
        map.addLayer({
          id: "mobile-route-line",
          type: "line",
          source: "mobile-route",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": mode === "dark" ? "#38BDF8" : "#6D28D9",
            "line-width": 4.5,
            "line-opacity": 0.9,
          },
        });
      }
    };

    if (map.isStyleLoaded()) applyRoute();
    else map.once("style.load", applyRoute);

    stopMarkersRef.current.forEach((m) => m.remove());
    stopMarkersRef.current = [];
    for (const s of stops) {
      const el = document.createElement("div");
      el.style.width = "18px";
      el.style.height = "18px";
      el.style.borderRadius = "9999px";
      el.style.background = s.isHighlighted ? "#10B981" : "#6D28D9";
      el.style.color = "#fff";
      el.style.border = "2px solid #fff";
      el.style.fontSize = "10px";
      el.style.fontWeight = "800";
      el.style.display = "flex";
      el.style.alignItems = "center";
      el.style.justifyContent = "center";
      el.textContent = String(s.order);
      el.title = s.name;
      stopMarkersRef.current.push(
        new ml.Marker({ element: el }).setLngLat([s.lng, s.lat]).addTo(map),
      );
    }

    if (schoolCoord) {
      const sEl = document.createElement("div");
      sEl.style.width = "20px";
      sEl.style.height = "20px";
      sEl.style.borderRadius = "9999px";
      sEl.style.background = "#080B63";
      sEl.style.color = "#fff";
      sEl.style.border = "2px solid #fff";
      sEl.style.fontSize = "10px";
      sEl.style.fontWeight = "800";
      sEl.style.display = "flex";
      sEl.style.alignItems = "center";
      sEl.style.justifyContent = "center";
      sEl.textContent = "S";
      sEl.title = schoolCoord.name || "School";
      stopMarkersRef.current.push(
        new ml.Marker({ element: sEl }).setLngLat([schoolCoord.lng, schoolCoord.lat]).addTo(map),
      );
    }

    if (bus) {
      const bg = bus.isSos ? "#DC2626" : bus.isStale ? "#EA580C" : "#FACC15";
      if (!busMarkerRef.current) {
        const el = document.createElement("div");
        el.style.width = "32px";
        el.style.height = "32px";
        el.style.borderRadius = "9999px";
        el.style.background = bg;
        el.style.border = "2.5px solid #fff";
        el.style.display = "flex";
        el.style.alignItems = "center";
        el.style.justifyContent = "center";
        el.style.boxShadow = "0 3px 10px rgba(0,0,0,0.32)";
        el.style.fontSize = "15px";
        el.textContent = "🚌";
        busMarkerRef.current = new ml.Marker({ element: el })
          .setLngLat([bus.lng, bus.lat])
          .addTo(map);
      } else {
        busMarkerRef.current.setLngLat([bus.lng, bus.lat]);
        busMarkerRef.current.getElement().style.background = bg;
      }
      if (followBus) {
        map.easeTo({ center: [bus.lng, bus.lat], duration: 550 });
      }
    }
  }, [bus, stops, schoolCoord, routeCoordinates, followBus, mode, webMapReady]);

  // Push incremental updates to Native WebView cleanly with zero reload
  const nativePayload = useMemo(
    () =>
      JSON.stringify({
        mode,
        center: centerLngLat,
        bus,
        stops,
        schoolCoord,
        routeCoordinates: routeCoordinates ?? [],
        followBus,
      }),
    [mode, centerLngLat, bus, stops, schoolCoord, routeCoordinates, followBus],
  );

  const initialHtml = useMemo(
    () => buildNativeMapHtml(nativePayload, DEFAULT_LIGHT_STYLE, DEFAULT_DARK_STYLE),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    if (Platform.OS === "web") return;
    webViewRef.current?.injectJavaScript(`if (window.__scholonixUpdate) { window.__scholonixUpdate(${nativePayload}); } true;`);
  }, [nativePayload]);

  const sendCommand = (cmd: "zoomIn" | "zoomOut" | "recenter" | "fit") => {
    if (Platform.OS !== "web") {
      webViewRef.current?.injectJavaScript(`if (window.__scholonixCmd) { window.__scholonixCmd("${cmd}"); } true;`);
      return;
    }
    const map = mapRef.current;
    const ml = mlRef.current;
    if (!map) return;
    if (cmd === "zoomIn") map.zoomIn({ duration: 250 });
    if (cmd === "zoomOut") map.zoomOut({ duration: 250 });
    if (cmd === "recenter" && bus) map.easeTo({ center: [bus.lng, bus.lat], zoom: 14.5, duration: 500 });
    if (cmd === "fit" && ml) {
      onFollowBusChange(false);
      const b = new ml.LngLatBounds();
      let n = 0;
      if (bus) {
        b.extend([bus.lng, bus.lat]);
        n += 1;
      }
      for (const s of stops) {
        b.extend([s.lng, s.lat]);
        n += 1;
      }
      if (schoolCoord) {
        b.extend([schoolCoord.lng, schoolCoord.lat]);
        n += 1;
      }
      for (const c of routeCoordinates ?? []) {
        b.extend(c);
        n += 1;
      }
      if (n >= 2) map.fitBounds(b, { padding: 36, duration: 500 });
    }
  };

  const handleCurrentLocation = () => {
    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.geolocation && mapRef.current) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          onFollowBusChange(false);
          mapRef.current?.easeTo({
            center: [pos.coords.longitude, pos.coords.latitude],
            zoom: 14,
            duration: 500,
          });
        },
        () => undefined,
        { timeout: 5000 },
      );
    }
  };

  return (
    <View
      style={[
        styles.wrap,
        {
          height,
          backgroundColor: tokens.mapBg,
          borderColor: tokens.innerCardBorder,
        },
      ]}
    >
      {Platform.OS === "web" ? (
        React.createElement("div", {
          ref: webContainerRef,
          style: { width: "100%", height: "100%" },
        })
      ) : (
        <NativeWebView
          ref={webViewRef}
          source={{ html: initialHtml }}
          style={styles.webview}
          javaScriptEnabled
          domStorageEnabled
          originWhitelist={["*"]}
          onMessage={(e: { nativeEvent: { data: string } }) => {
            try {
              const msg = JSON.parse(e.nativeEvent.data) as { type?: string };
              if (msg.type === "USER_DRAG") onFollowBusChange(false);
            } catch {
              // ignore
            }
          }}
        />
      )}

      {/* Map Controls */}
      <View style={styles.controls}>
        <Pressable
          accessibilityLabel="Zoom in"
          onPress={() => sendCommand("zoomIn")}
          style={[styles.ctrlBtn, { backgroundColor: tokens.mapLabelBg, borderColor: tokens.cardBorder }]}
        >
          <Plus size={14} color={tokens.textPrimary} />
        </Pressable>
        <Pressable
          accessibilityLabel="Zoom out"
          onPress={() => sendCommand("zoomOut")}
          style={[styles.ctrlBtn, { backgroundColor: tokens.mapLabelBg, borderColor: tokens.cardBorder }]}
        >
          <Minus size={14} color={tokens.textPrimary} />
        </Pressable>
        <Pressable
          accessibilityLabel="Recenter bus"
          onPress={() => sendCommand("recenter")}
          style={[styles.ctrlBtn, { backgroundColor: tokens.mapLabelBg, borderColor: tokens.cardBorder }]}
        >
          <LocateFixed size={14} color={tokens.textPrimary} />
        </Pressable>
        <Pressable
          accessibilityLabel={followBus ? "Disable follow bus" : "Follow bus"}
          onPress={() => {
            const next = !followBus;
            onFollowBusChange(next);
            if (next) sendCommand("recenter");
          }}
          style={[
            styles.ctrlBtn,
            {
              backgroundColor: followBus ? tokens.textAccent : tokens.mapLabelBg,
              borderColor: tokens.cardBorder,
            },
          ]}
        >
          <Navigation2 size={14} color={followBus ? "#FFFFFF" : tokens.textPrimary} />
        </Pressable>
        <Pressable
          accessibilityLabel="Route overview"
          onPress={() => sendCommand("fit")}
          style={[styles.ctrlBtn, { backgroundColor: tokens.mapLabelBg, borderColor: tokens.cardBorder }]}
        >
          <RouteIcon size={13} color={tokens.textPrimary} />
        </Pressable>
        {Platform.OS === "web" ? (
          <Pressable
            accessibilityLabel="Current location"
            onPress={handleCurrentLocation}
            style={[styles.ctrlBtn, { backgroundColor: tokens.mapLabelBg, borderColor: tokens.cardBorder }]}
          >
            <Crosshair size={13} color={tokens.textPrimary} />
          </Pressable>
        ) : null}
        {onExpand ? (
          <Pressable
            accessibilityLabel="Fullscreen map"
            onPress={onExpand}
            style={[styles.ctrlBtn, { backgroundColor: tokens.mapLabelBg, borderColor: tokens.cardBorder }]}
          >
            <Maximize2 size={13} color={tokens.textAccent} />
          </Pressable>
        ) : null}
      </View>

      {/* Bottom telemetry pill */}
      <Pressable
        onPress={onRefresh}
        disabled={!onRefresh}
        style={[styles.statusPill, { backgroundColor: tokens.mapLabelBg, borderColor: tokens.cardBorder }]}
      >
        <Text style={[styles.statusText, { color: tokens.mapLabelFg }]} numberOfLines={1}>
          {updatedLabel}
          {bus?.accuracyM != null ? ` · ±${Math.round(bus.accuracyM)}m` : ""}
        </Text>
        {onRefresh ? <RefreshCw size={10} color={tokens.textMuted} /> : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
    position: "relative",
  },
  webview: {
    flex: 1,
    backgroundColor: "transparent",
  },
  controls: {
    position: "absolute",
    top: 8,
    right: 8,
    gap: 5,
  },
  ctrlBtn: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  statusPill: {
    position: "absolute",
    left: 8,
    bottom: 8,
    maxWidth: "82%",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusText: {
    fontSize: 10,
    fontWeight: "700",
    flexShrink: 1,
  },
});
