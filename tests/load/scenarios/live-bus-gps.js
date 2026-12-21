import http from "k6/http";
import { check, sleep } from "k6";
import {
  BASE_URL,
  TEST_BUS_ID,
  TEST_TRIP_ID,
  buildAuthHeaders,
} from "../config.js";

/**
 * Live Bus GPS Ingestion Load Test.
 * Simulates buses posting coordinates every 5s to `/api/transport/tracking/location`.
 * Requires staging driver credentials via AUTH_BEARER_TOKEN or SESSION_COOKIE,
 * plus TEST_TRIP_ID and TEST_BUS_ID.
 */
export const options = {
  stages: [
    { duration: "30s", target: 25 },
    { duration: "2m",  target: 100 },
    { duration: "30s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.02"],
    http_req_duration: ["p(95)<400"],
  },
};

export default function () {
  if (!TEST_TRIP_ID || !TEST_BUS_ID) {
    throw new Error(
      "Set TEST_TRIP_ID and TEST_BUS_ID (staging synthetic trip) before running live-bus-gps.js",
    );
  }

  const jitterLat = (Math.random() - 0.5) * 0.002;
  const jitterLng = (Math.random() - 0.5) * 0.002;
  const payload = JSON.stringify({
    tripId: TEST_TRIP_ID,
    busId: TEST_BUS_ID,
    latitude: 28.6139 + jitterLat,
    longitude: 77.209 + jitterLng,
    speed: 32,
    heading: 180,
    accuracy: 8,
    timestamp: new Date().toISOString(),
    isOfflineSync: false,
  });

  const res = http.post(`${BASE_URL}/api/transport/tracking/location`, payload, {
    headers: {
      ...buildAuthHeaders(),
      "Content-Type": "application/json",
    },
    tags: { endpoint: "transport_gps_ingest" },
  });

  check(res, {
    "gps ingest accepted": (r) => r.status >= 200 && r.status < 300,
  });

  sleep(5); // Typical GPS ping interval
}
