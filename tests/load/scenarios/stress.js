import http from "k6/http";
import { check, sleep } from "k6";
import { BASE_URL, SESSION_COOKIE, buildAuthHeaders } from "../config.js";

/**
 * Stress Test — steps up to 500 VUs to find CPU / memory / DB pool limits.
 */
export const options = {
  stages: [
    { duration: "1m", target: 50 },
    { duration: "2m", target: 150 },
    { duration: "2m", target: 300 },
    { duration: "2m", target: 500 },
    { duration: "1m", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.05"],
    http_req_duration: ["p(95)<1500"],
  },
};

export default function () {
  const healthRes = http.get(`${BASE_URL}/api/health`, {
    tags: { endpoint: "health" },
  });
  check(healthRes, { "health 200": (r) => r.status === 200 });

  const pricingRes = http.get(`${BASE_URL}/pricing`, {
    tags: { endpoint: "marketing" },
  });
  check(pricingRes, { "pricing 200": (r) => r.status === 200 });

  if (SESSION_COOKIE) {
    const dashRes = http.get(`${BASE_URL}/api/school/dashboard`, {
      headers: buildAuthHeaders(),
      tags: { endpoint: "school_dashboard" },
    });
    check(dashRes, { "dashboard ok": (r) => r.status === 200 });
  }

  sleep(1);
}
