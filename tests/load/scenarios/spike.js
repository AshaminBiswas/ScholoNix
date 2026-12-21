import http from "k6/http";
import { check, sleep } from "k6";
import { BASE_URL, SESSION_COOKIE, buildAuthHeaders } from "../config.js";

/**
 * Spike Test — simulates sudden school bell / exam result publication traffic surge.
 */
export const options = {
  stages: [
    { duration: "20s", target: 20 },
    { duration: "10s", target: 300 },
    { duration: "1m",  target: 300 },
    { duration: "15s", target: 20 },
    { duration: "30s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.03"],
    http_req_duration: ["p(95)<1000"],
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
    check(dashRes, { "dashboard ok": (r) => r.status === 200 });
  }

  sleep(1);
}
