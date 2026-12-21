import http from "k6/http";
import { check, sleep } from "k6";
import {
  BASE_URL,
  DEFAULT_THRESHOLDS,
  SESSION_COOKIE,
  buildAuthHeaders,
} from "../config.js";

/**
 * Mixed HTTP Load Test (Public + Health + Authenticated School Dashboard)
 * Matches the standard ScholoNix Production HA peak-load profile (10-50 schools).
 */
export const options = {
  stages: [
    { duration: "30s", target: 20 },  // Ramp up
    { duration: "2m",  target: 100 }, // Sustained peak load
    { duration: "1m",  target: 200 }, // Stress push
    { duration: "30s", target: 0 },   // Ramp down
  ],
  thresholds: DEFAULT_THRESHOLDS,
};

export default function () {
  // 1. Lightweight health check (LB / App server check)
  const healthRes = http.get(`${BASE_URL}/api/health`, {
    tags: { endpoint: "health" },
  });
  check(healthRes, { "health 200": (r) => r.status === 200 });

  // 2. Public marketing page (CDN / SSR check)
  const pricingRes = http.get(`${BASE_URL}/pricing`, {
    tags: { endpoint: "marketing" },
  });
  check(pricingRes, { "pricing 200": (r) => r.status === 200 });

  // 3. Authenticated School API (DB pool + Forced RLS + Redis check)
  if (SESSION_COOKIE) {
    const dashRes = http.get(`${BASE_URL}/api/school/dashboard`, {
      headers: buildAuthHeaders(),
      tags: { endpoint: "school_dashboard" },
    });
    check(dashRes, { "dashboard 200": (r) => r.status === 200 });
  }

  sleep(1); // Realistic user think-time
}
