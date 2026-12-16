# ScholoNix MapLibre Live Bus Tracking System

Production deployment, configuration, database migration, and API reference for the MapLibre + OpenStreetMap Live Bus Tracking System across Next.js SaaS (`School Admin` & `Company Admin`), **Campus App** (`apps/campus`), and **Driver App** (`apps/driver`).

---

## 1. Architecture Overview

| Component | Stack | Responsibilities |
| :--- | :--- | :--- |
| **Web Map Renderer** | `maplibre-gl` (`src/features/maps/components/BaseMap.tsx`) | Multi-bus fleet clustering, rotated custom ScholoNix bus SVG pins, Follow Bus mode, route polyline + stops, GPS accuracy & geofence rings, Light/Dark parity, OSRM route preview & trip playback |
| **Mobile Map Renderer** | `maplibre-gl` (Expo Web) + `react-native-webview` (iOS/Android) (`packages/mobile-ui/src/maplibre-mobile-map.tsx`) | Zero-reload incremental `setLngLat` updates, Follow Bus toggle, Recenter, Route Overview (`fitBounds`), Fullscreen modal, OpenStreetMap/OpenFreeMap attribution |
| **Routing & ETA Engine** | OSRM Driving API + Redis/Memory Cache (`src/server/school/transport-routing-service.ts`) | Road polyline & multi-leg distance (`GET /api/school/transport/route-geometry`), live ETA estimation (with stale-GPS suppression `>90s`) |
| **Geofencing & Notifications** | Per-trip deduplicated engine (`src/server/school/transport-geofencing-service.ts`) | Pickup/dropoff approach & arrival, campus arrival, left stop, route deviation (`>650m`), speed violation alerts, SSE push + Expo Push notifications |
| **Real-Time Transport** | Server-Sent Events (`/api/school/transport/live/stream`) | Tenant- & route-scoped live streaming (`LOCATION`, `GEOFENCE`, `CHECKPOINT`, `SOS`, `TRIP_STATUS`, `ENDED`) to subscribed watchers only |
| **GPS Ingestion** | `POST /api/transport/tracking/location` + `/api/school/transport/live` | Validates driver auth, vehicle/trip ownership, coordinate bounds, accuracy, timestamp, deduplicates offline replay, stores breadcrumbs |

---

## 2. Environment Variables

Configure these variables in `.env` / deployment secrets (never commit `.env` or secrets):

### Next.js SaaS (`root`)
```env
# Vector tile styles (OpenFreeMap defaults shown; point to self-hosted TileServer-GL / Protomaps in high-volume production)
NEXT_PUBLIC_MAP_STYLE_URL=https://tiles.openfreemap.org/styles/liberty
NEXT_PUBLIC_MAP_DARK_STYLE_URL=https://tiles.openfreemap.org/styles/dark

# Road routing engine (self-hosted OSRM strongly recommended for production SLA)
OSRM_BASE_URL=https://router.project-osrm.org

# Breadcrumb storage retention policy (days)
GPS_RETENTION_DAYS=30

# Comma-separated allowed mobile origins for CORS preflight (in addition to localhost / *.scholonix.com)
MOBILE_CORS_ORIGINS=
```

### Mobile Apps (`apps/campus`, `apps/driver`)
```env
EXPO_PUBLIC_API_URL=https://your-production-domain.example
EXPO_PUBLIC_MAP_STYLE_URL=https://tiles.openfreemap.org/styles/liberty
EXPO_PUBLIC_MAP_DARK_STYLE_URL=https://tiles.openfreemap.org/styles/dark
```

> **Tile Provider Policy**: Never point production workloads at `tile.openstreetmap.org` public community raster servers. Use OpenFreeMap, MapTiler/Stadia, or self-hosted Protomaps PMTiles / TileServer-GL behind your CDN, and retain the OpenStreetMap attribution (`© OpenStreetMap contributors`).

---

## 3. Database Migration & RLS Setup

Idempotent SQL migration is located at:
- `prisma/migrations/20261216120000_maplibre_live_bus_tracking/migration.sql`

It adds:
- Tracking metadata columns on `bus_trips` (`last_accuracy_m`, `pause_reason`, `cancel_reason`, `live_stage`, `deviated_from_route`, `distance_remaining_meters`, `eta_minutes`, `paused_at`, `cancelled_at`).
- Accuracy & offline sync flags on `gps_breadcrumbs` (`accuracy_m`, `is_offline_sync`).
- Normalized tenant-scoped `transport_geofence_events` table with `@@unique([school_id, trip_id, event_key])` duplicate protection and forced PostgreSQL Row-Level Security (`tenant_isolation_policy`).

Run against staging/production PostgreSQL:
```bash
npx prisma migrate deploy
npx prisma generate
```

---

## 4. Key API Endpoints

| Method & Path | Access | Purpose |
| :--- | :--- | :--- |
| `POST /api/transport/tracking/location` | Driver (`DRIVER`), School Leadership (`SCHOOL_ADMIN`, `PRINCIPAL`, `STAFF`) | Ingest `{ tripId, busId, latitude, longitude, speed, heading, accuracy, timestamp, isOfflineSync }`, compute ETA, evaluate geofences & alerts, fan out SSE updates |
| `GET /api/school/transport/live` | Tenant Admin, Teacher, Driver, Parent/Student (route-scoped) | Workspace snapshot (`activeTrips`, `recentTrips`, `livePositions`, `recentGeofenceEvents`) or `?historyTripId=...` breadcrumb playback |
| `POST /api/school/transport/live` | Driver, Transport Staff, School Admin | Trip lifecycle mutations (`START_TRIP`, `PAUSE_TRIP`, `RESUME_TRIP`, `CANCEL_TRIP`, `END_TRIP`, `RECORD_CHECKPOINT`, `TRIGGER_SOS`, `PRUNE_GPS_HISTORY`) |
| `GET /api/school/transport/live/stream?tripId=...` | Authorized tenant watchers (`tripId` required for parent/student/driver; fleet mode allowed for admin/staff) | Real-time SSE stream |
| `GET /api/school/transport/route-geometry?waypoints=...` | Authorized tenant actors | Cached OSRM road route GeoJSON polyline, distance (`meters`), and non-traffic duration (`seconds`) |
| `GET /api/mobile/transport?studentId=...` | Student, Parent/Guardian, School Admin | Mobile-optimized transport hub payload + live trip + ETA + stops + geofence feed |
| `POST /api/mobile/transport` | Student, Parent/Guardian, School Admin | Register Expo Push token (`{ action: "REGISTER_PUSH_TOKEN", pushToken }`) |
| `GET /api/platform/fleet` | `PLATFORM_SUPER_ADMIN` only | Platform-wide per-school fleet summary & GPS health metrics |

---

## 5. Self-Hosted OSRM & Tiles Notes (Production Scale)

1. **OSRM**: Run `osrm-backend` (`ghcr.io/project-osrm/osrm-backend`) with your regional `.osm.pbf` extract using `osrm-routed --algorithm mld` behind private VPC networking and point `OSRM_BASE_URL` to it. Route geometries are cached in Redis/system cache (`osrm:route:*`).
2. **Retention Pruning**: Schedule a cron/worker calling `liveBusService.mutate(adminActor, { action: "PRUNE_GPS_HISTORY" })` to prune `gps_breadcrumbs` older than `GPS_RETENTION_DAYS`.
