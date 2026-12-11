export const MOBILE_MAP_CONFIG = {
  lightStyleUrl:
    process.env.EXPO_PUBLIC_MAP_STYLE_URL?.trim() ||
    "https://tiles.openfreemap.org/styles/liberty",
  darkStyleUrl:
    process.env.EXPO_PUBLIC_MAP_DARK_STYLE_URL?.trim() ||
    "https://tiles.openfreemap.org/styles/dark",
  attribution: "© OpenStreetMap contributors · OpenFreeMap",
  defaultCenter: { lat: 22.5726, lng: 88.3639 },
  defaultZoom: 13,
  staleThresholdMs: 90_000,
};
