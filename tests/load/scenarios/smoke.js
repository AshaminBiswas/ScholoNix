import http from "k6/http";
import { check, sleep } from "k6";
import { BASE_URL, SESSION_COOKIE, buildAuthHeaders } from "../config.js";

/**
 * Fast Smoke Test (5 VUs for 30s) — run before any heavy load/stress test.
 */
export const options = {
  vus: 5,
  duration: "30s",
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<400"],
  },
};

export default function () {
  const healthRes = http.get(`${BASE_URL}/api/health`, {
    tags: { endpoint: "health" },
  });
  check(healthRes, { "health 200": (r) => r.status === 200 });

  if (SESSION_COOKIE) {
    const dashRes = http.get(`${BASE_URL}/api/school/dashboard`, {
      headers: buildAuthHeaders(),
      tags: { endpoint: "school_dashboard" },
    });
    check(dashRes, { "dashboard 200": (r) => r.status === 200 });
  }

  sleep(1);
}
