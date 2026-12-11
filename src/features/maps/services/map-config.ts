export interface MapConfig {
  lightStyleUrl: string;
  darkStyleUrl: string;
  attribution: string;
  defaultCenter: { lat: number; lng: number };
  defaultZoom: number;
  staleThresholdMs: number;
  clusterThreshold: number;
}

/**
 * Centralized MapLibre & tile provider configuration.
 * Uses OpenFreeMap hosted vector tiles by default and supports switching to
 * self-hosted vector tile styles via NEXT_PUBLIC_MAP_STYLE_URL / NEXT_PUBLIC_MAP_DARK_STYLE_URL.
 */
export const MAP_CONFIG: MapConfig = {
  lightStyleUrl:
    process.env.NEXT_PUBLIC_MAP_STYLE_URL?.trim() ||
    "https://tiles.openfreemap.org/styles/liberty",
  darkStyleUrl:
    process.env.NEXT_PUBLIC_MAP_DARK_STYLE_URL?.trim() ||
    "https://tiles.openfreemap.org/styles/dark",
  attribution: "© OpenStreetMap contributors · Tiles by OpenFreeMap",
  defaultCenter: { lat: 22.5726, lng: 88.3639 },
  defaultZoom: 12,
  staleThresholdMs: 90_000,
  clusterThreshold: 12,
};

export function resolveMapStyleUrl(isDark: boolean): string {
  return isDark ? MAP_CONFIG.darkStyleUrl : MAP_CONFIG.lightStyleUrl;
}
