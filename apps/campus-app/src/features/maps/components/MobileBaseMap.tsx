import React, { useMemo, useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import * as Location from "expo-location";
import { MaterialIcons } from "@expo/vector-icons";
import { MOBILE_MAP_CONFIG } from "../map-config";
import { requestLocationPermission } from "../../../services/permissions";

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
  const [userCoord, setUserCoord] = useState<[number, number] | null>(null);
  const [focusMode, setFocusMode] = useState<"bus" | "user">("bus");
  const [locating, setLocating] = useState(false);

  const handleLocateMe = async () => {
    setLocating(true);
    try {
      const granted = await requestLocationPermission();
      if (!granted) return;
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setUserCoord([pos.coords.longitude, pos.coords.latitude]);
      setFocusMode("user");
    } catch {
      Alert.alert("Location Unavailable", "Unable to read your current GPS location right now.");
    } finally {
      setLocating(false);
    }
  };

  const centerCoord: [number, number] =
    focusMode === "user" && userCoord
      ? userCoord
      : bus
        ? [bus.lng, bus.lat]
        : userCoord ?? [MOBILE_MAP_CONFIG.defaultCenter.lng, MOBILE_MAP_CONFIG.defaultCenter.lat];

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
          {focusMode === "user" && userCoord
            ? `Your Location: ${userCoord[1].toFixed(5)}, ${userCoord[0].toFixed(5)}`
            : bus
              ? `GPS: ${bus.lat.toFixed(4)}, ${bus.lng.toFixed(4)} · ${
                  bus.speedKmh != null ? `${Math.round(bus.speedKmh)} km/h` : "Speed —"
                }`
              : "Awaiting live GPS coordinates from assigned bus trip."}
        </Text>
        <Pressable
          onPress={() => void handleLocateMe()}
          disabled={locating}
          style={styles.locateBtnInline}
        >
          <MaterialIcons name="my-location" size={16} color="#FFFFFF" />
          <Text style={styles.locateBtnInlineText}>
            {locating ? "Locating..." : "Current Location"}
          </Text>
        </Pressable>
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

        {userCoord ? (
          <PointAnnotationComp id="user-current-loc" coordinate={userCoord}>
            <View style={styles.userPin} />
          </PointAnnotationComp>
        ) : null}

        {bus ? (
          <PointAnnotationComp id={`bus-${bus.id}`} coordinate={[bus.lng, bus.lat]}>
            <View style={[styles.busPin, { backgroundColor: pinColor }]}>
              <MaterialIcons name="directions-bus" size={16} color="#FFFFFF" />
            </View>
          </PointAnnotationComp>
        ) : null}
      </MapViewComp>

      <View style={styles.mapControls}>
        {bus ? (
          <Pressable
            onPress={() => setFocusMode("bus")}
            style={[styles.controlBtn, focusMode === "bus" && styles.controlBtnActive]}
            accessibilityLabel="Center on bus"
          >
            <MaterialIcons
              name="directions-bus"
              size={18}
              color={focusMode === "bus" ? "#FFFFFF" : "#0F172A"}
            />
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => void handleLocateMe()}
          disabled={locating}
          style={[styles.controlBtn, focusMode === "user" && styles.controlBtnActive]}
          accessibilityLabel="My current location"
        >
          <MaterialIcons
            name="my-location"
            size={18}
            color={focusMode === "user" ? "#FFFFFF" : "#0F172A"}
          />
        </Pressable>
      </View>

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
  userPin: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#2563EB",
    borderWidth: 3,
    borderColor: "#FFFFFF",
  },
  mapControls: {
    position: "absolute",
    right: 10,
    bottom: 10,
    gap: 8,
  },
  controlBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255, 255, 255, 0.94)",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
  },
  controlBtnActive: {
    backgroundColor: "#7A38E5",
    borderColor: "#FFFFFF",
  },
  locateBtnInline: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#7A38E5",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  locateBtnInlineText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
});
