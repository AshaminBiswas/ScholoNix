/**
 * Shared k6 configuration helpers for ScholoNix load tests.
 * Never hardcode real session cookies, tokens, or student data here.
 */

export const BASE_URL = (__ENV.BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
export const SESSION_COOKIE = __ENV.SESSION_COOKIE || "";
export const TENANT_SLUG = __ENV.TENANT_SLUG || "";
export const TEST_TRIP_ID = __ENV.TEST_TRIP_ID || "";
export const TEST_BUS_ID = __ENV.TEST_BUS_ID || "";
export const AUTH_BEARER_TOKEN = __ENV.AUTH_BEARER_TOKEN || "";

export const DEFAULT_THRESHOLDS = {
  http_req_failed: ["rate<0.01"], // < 1% errors allowed
  http_req_duration: ["p(95)<500"], // 95% requests < 500ms
  "http_req_duration{endpoint:health}": ["p(95)<100"],
};

export function buildAuthHeaders() {
  const headers = {
    Accept: "application/json",
  };
  if (SESSION_COOKIE) {
    headers.Cookie = SESSION_COOKIE;
  }
  if (AUTH_BEARER_TOKEN) {
    headers.Authorization = `Bearer ${AUTH_BEARER_TOKEN}`;
  }
  if (TENANT_SLUG) {
    headers["x-scholonix-tenant-slug"] = TENANT_SLUG;
  }
  return headers;
}
