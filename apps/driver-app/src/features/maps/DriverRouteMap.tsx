import React, { useMemo } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

const LIGHT_STYLE =
  process.env.EXPO_PUBLIC_MAP_STYLE_URL?.trim() ||
  "https://tiles.openfreemap.org/styles/liberty";
const DARK_STYLE =
  process.env.EXPO_PUBLIC_MAP_DARK_STYLE_URL?.trim() ||
  "https://tiles.openfreemap.org/styles/dark";
const ATTRIBUTION = "© OpenStreetMap contributors · OpenFreeMap";

function tryLoadMapLibre(): typeof import("@maplibre/maplibre-react-native") | null {
  if (Platform.OS === "web") return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("@maplibre/maplibre-react-native");
    if (mod?.MapView && mod?.Camera) return mod;
    return null;
  } catch {
    return null;
  }
}

export function DriverRouteMap({
  isDark,
  lat,
  lng,
  speedKmh,
  tripActive,
}: {
  isDark: boolean;
  lat: number | null;
  lng: number | null;
  speedKmh: number | null;
  tripActive: boolean;
}) {
  const MapLibre = useMemo(() => tryLoadMapLibre(), []);
  const center: [number, number] =
    lat != null && lng != null ? [lng, lat] : [88.3639, 22.5726];

  if (!MapLibre) {
    return (
      <View
        style={[
          styles.fallback,
          {
            backgroundColor: isDark ? "#0B1222" : "#EEF4FF",
            borderColor: isDark ? "#1E293B" : "#CBD5E1",
          },
        ]}
      >
        <Text style={[styles.fallbackTitle, { color: isDark ? "#F8FAFC" : "#0F172A" }]}>
          {tripActive ? "Live GPS Broadcasting" : "Driver Route Map"}
        </Text>
        <Text style={[styles.fallbackSub, { color: isDark ? "#94A3B8" : "#475569" }]}>
          {lat != null && lng != null
            ? `Current GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)} · ${Math.round(speedKmh ?? 0)} km/h`
            : "Start a trip to acquire and broadcast real device GPS coordinates."}
        </Text>
        <Text style={styles.attr}>{ATTRIBUTION}</Text>
      </View>
    );
  }

  const MapViewComp = MapLibre.MapView;
  const CameraComp = MapLibre.Camera;
  const PointAnnotationComp = MapLibre.PointAnnotation;

  return (
    <View style={styles.mapWrap}>
      <MapViewComp
        style={StyleSheet.absoluteFill}
        mapStyle={isDark ? DARK_STYLE : LIGHT_STYLE}
        attributionEnabled
        logoEnabled={false}
      >
        <CameraComp zoomLevel={14} centerCoordinate={center} animationDuration={400} />
        {lat != null && lng != null ? (
          <PointAnnotationComp id="driver-bus" coordinate={[lng, lat]}>
            <View
              style={[
                styles.driverPin,
                { backgroundColor: tripActive ? "#059669" : "#7A38E5" },
              ]}
            />
          </PointAnnotationComp>
        ) : null}
      </MapViewComp>
      <View style={styles.attrPill}>
        <Text style={styles.attrPillText}>{ATTRIBUTION}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mapWrap: {
    height: 240,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.4)",
  },
  fallback: {
    height: 200,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    gap: 6,
  },
  fallbackTitle: { fontSize: 15, fontWeight: "800" },
  fallbackSub: { fontSize: 12, fontWeight: "600", textAlign: "center" },
  attr: { fontSize: 10, color: "#64748B", marginTop: 4 },
  attrPill: {
    position: "absolute",
    bottom: 6,
    left: 8,
    backgroundColor: "rgba(15, 23, 42, 0.72)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  attrPillText: { color: "#FFFFFF", fontSize: 9, fontWeight: "600" },
  driverPin: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 3,
    borderColor: "#FFFFFF",
  },
});
