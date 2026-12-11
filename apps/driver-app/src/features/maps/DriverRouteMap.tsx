import React, { useMemo, useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import * as Location from "expo-location";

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
  const [manualCoord, setManualCoord] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);

  const handleLocateMe = async () => {
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        Alert.alert("Location Permission", "Allow location access to center on your current position.");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setManualCoord([pos.coords.longitude, pos.coords.latitude]);
    } catch {
      Alert.alert("Location Unavailable", "Unable to read your current GPS location.");
    } finally {
      setLocating(false);
    }
  };

  const center: [number, number] =
    manualCoord ?? (lat != null && lng != null ? [lng, lat] : [88.3639, 22.5726]);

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
          {manualCoord
            ? `Current GPS: ${manualCoord[1].toFixed(5)}, ${manualCoord[0].toFixed(5)}`
            : lat != null && lng != null
              ? `Current GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)} · ${Math.round(speedKmh ?? 0)} km/h`
              : "Start a trip to acquire and broadcast real device GPS coordinates."}
        </Text>
        <Pressable onPress={() => void handleLocateMe()} disabled={locating} style={styles.locateBtn}>
          <Text style={styles.locateBtnText}>{locating ? "Locating..." : "Current Location"}</Text>
        </Pressable>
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
        {manualCoord ? (
          <PointAnnotationComp id="driver-manual-loc" coordinate={manualCoord}>
            <View style={styles.userPin} />
          </PointAnnotationComp>
        ) : null}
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
      <Pressable
        onPress={() => void handleLocateMe()}
        disabled={locating}
        style={styles.mapLocateBtn}
      >
        <Text style={styles.locateBtnText}>{locating ? "..." : "My GPS"}</Text>
      </Pressable>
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
  userPin: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#2563EB",
    borderWidth: 3,
    borderColor: "#FFFFFF",
  },
  locateBtn: {
    marginTop: 4,
    backgroundColor: "#7A38E5",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  mapLocateBtn: {
    position: "absolute",
    right: 10,
    bottom: 10,
    backgroundColor: "#7A38E5",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  locateBtnText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
});
