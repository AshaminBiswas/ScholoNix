import React, { useMemo } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { MOBILE_MAP_CONFIG } from "../map-config";

export interface MobileMapBusPoint {
  id: string;
  label: string;
  lat: number;
  lng: number;
  speedKmh?: number | null;
  status: "MOVING" | "STOPPED" | "DELAYED" | "STALE" | "DISCONNECTED";
  recordedAt?: string | null;
}

export interface MobileMapStopPoint {
  name: string;
  lat?: number | null;
  lng?: number | null;
  highlighted?: boolean;
}

interface MobileBaseMapProps {
  isDark: boolean;
  bus: MobileMapBusPoint | null;
  routeCoordinates?: Array<[number, number]>;
  stops?: MobileMapStopPoint[];
  height?: number;
}

function tryLoadMapLibre(): typeof import("@maplibre/maplibre-react-native") | null {
  if (Platform.OS === "web") return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("@maplibre/maplibre-react-native");
    if (mod?.MapView && mod?.Camera) {
      return mod;
    }
    return null;
  } catch {
    return null;
  }
}

export function MobileBaseMap({
  isDark,
  bus,
  routeCoordinates = [],
  stops = [],
  height = 260,
}: MobileBaseMapProps) {
  const MapLibre = useMemo(() => tryLoadMapLibre(), []);
  const styleUrl = isDark ? MOBILE_MAP_CONFIG.darkStyleUrl : MOBILE_MAP_CONFIG.lightStyleUrl;

  const centerCoord: [number, number] = bus
    ? [bus.lng, bus.lat]
    : [MOBILE_MAP_CONFIG.defaultCenter.lng, MOBILE_MAP_CONFIG.defaultCenter.lat];

  const routeShape = useMemo(() => {
    if (routeCoordinates.length < 2) return null;
    return {
      type: "FeatureCollection" as const,
      features: [
        {
          type: "Feature" as const,
          properties: {},
          geometry: {
            type: "LineString" as const,
            coordinates: routeCoordinates,
          },
        },
      ],
    };
  }, [routeCoordinates]);

  if (!MapLibre) {
    return (
      <View
        style={[
          styles.fallbackWrap,
          {
            height,
            backgroundColor: isDark ? "#0B1222" : "#EEF4FF",
            borderColor: isDark ? "#1E293B" : "#CBD5E1",
          },
        ]}
      >
        <MaterialIcons name="map" size={32} color="#7A38E5" />
        <Text style={[styles.fallbackTitle, { color: isDark ? "#F8FAFC" : "#0F172A" }]}>
          {bus ? `Live Bus: ${bus.label}` : "MapLibre Vector Map"}
        </Text>
        <Text style={[styles.fallbackSub, { color: isDark ? "#94A3B8" : "#475569" }]}>
          {bus
            ? `GPS: ${bus.lat.toFixed(4)}, ${bus.lng.toFixed(4)} · ${
                bus.speedKmh != null ? `${Math.round(bus.speedKmh)} km/h` : "Speed —"
              }`
            : "Awaiting live GPS coordinates from assigned bus trip."}
        </Text>
        <Text style={[styles.attrText, { color: isDark ? "#64748B" : "#64748B" }]}>
          {MOBILE_MAP_CONFIG.attribution}
        </Text>
      </View>
    );
  }

  const MapViewComp = MapLibre.MapView;
  const CameraComp = MapLibre.Camera;
  const PointAnnotationComp = MapLibre.PointAnnotation;
  const ShapeSourceComp = MapLibre.ShapeSource;
  const LineLayerComp = MapLibre.LineLayer;

  const pinColor =
    bus?.status === "DELAYED"
      ? "#E11D48"
      : bus?.status === "STALE"
        ? "#EA580C"
        : bus?.status === "MOVING"
          ? "#059669"
          : "#7A38E5";

  return (
    <View style={[styles.mapWrap, { height }]}>
      <MapViewComp
        style={StyleSheet.absoluteFill}
        mapStyle={styleUrl}
        attributionEnabled
        logoEnabled={false}
      >
        <CameraComp
          zoomLevel={MOBILE_MAP_CONFIG.defaultZoom}
          centerCoordinate={centerCoord}
          animationDuration={500}
        />

        {routeShape ? (
          <ShapeSourceComp id="snx-route-src" shape={routeShape}>
            <LineLayerComp
              id="snx-route-line"
              style={{
                lineColor: "#7A38E5",
                lineWidth: 4,
                lineOpacity: 0.85,
              }}
            />
          </ShapeSourceComp>
        ) : null}

        {stops
          .filter((s) => typeof s.lat === "number" && typeof s.lng === "number")
          .map((stop, idx) => (
            <PointAnnotationComp
              key={`${stop.name}-${idx}`}
              id={`stop-${idx}`}
              coordinate={[stop.lng!, stop.lat!]}
            >
              <View
                style={[
                  styles.stopPin,
                  stop.highlighted && { backgroundColor: "#22D3EE", borderColor: "#7A38E5" },
                ]}
              />
            </PointAnnotationComp>
          ))}

        {bus ? (
          <PointAnnotationComp id={`bus-${bus.id}`} coordinate={[bus.lng, bus.lat]}>
            <View style={[styles.busPin, { backgroundColor: pinColor }]}>
              <MaterialIcons name="directions-bus" size={16} color="#FFFFFF" />
            </View>
          </PointAnnotationComp>
        ) : null}
      </MapViewComp>

      <View style={styles.attrPill}>
        <Text style={styles.attrPillText}>{MOBILE_MAP_CONFIG.attribution}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mapWrap: {
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.4)",
  },
  fallbackWrap: {
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    gap: 6,
  },
  fallbackTitle: { fontSize: 15, fontWeight: "800" },
  fallbackSub: { fontSize: 12, fontWeight: "600", textAlign: "center" },
  attrText: { fontSize: 10, marginTop: 4 },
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
  busPin: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  stopPin: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#FFFFFF",
    borderWidth: 2.5,
    borderColor: "#7A38E5",
  },
});
