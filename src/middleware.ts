import { type NextRequest, NextResponse } from "next/server";
import { resolveHostSurface } from "@/lib/routing/host-surface";
import {
  isPotentialCustomDomain,
  resolveCustomDomainSlugEdge,
} from "@/lib/routing/custom-domain-lookup";

/**
 * Edge-compatible request boundary & host-surface router middleware.
 *
 * Architectural rules:
 * - Never import Prisma, Node-only libraries, or src/server/database here.
 * - Separates public marketing (`scholonix.com`), tenant portals (`*.scholonix.com`),
 *   and company super admin (`admin.scholonix.com`).
 * - Authoritative authentication, tenant membership resolution, and RBAC enforcement
 *   still happen inside server-side services and route handlers.
 */
const SESSION_COOKIE_NAMES = [
  "scholonix_session",
  "__Host-school_session",
  "school_session",
  "platform_admin_session",
  "__Host-platform_admin_session",
];

const MUTATING_HTTP_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const SUSPICIOUS_PROBE_PATH_RE =
  /(?:^|\/)(?:\.env(?:\.[^/]*)?|\.git(?:\/|$)|wp-admin(?:\/|$)|wp-login\.php|xmlrpc\.php|phpmyadmin(?:\/|$)|server-status|actuator(?:\/|$)|cgi-bin(?:\/|$))|\.\.(?:\/|\\|%2f|%5c)/i;

function isTrustedMobileOrAppOrigin(origin: string | null): boolean {
  if (!origin) return false;
  const configuredOrigins = (process.env.MOBILE_CORS_ORIGINS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  const normalizedOrigin = origin.trim().toLowerCase();
  const isDevLanOrigin =
    process.env.NODE_ENV !== "production" &&
    /^https?:\/\/(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/i.test(
      origin,
    );
  const isDevTunnelOrigin =
    process.env.NODE_ENV !== "production" &&
    /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(origin);
  return (
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
    isDevLanOrigin ||
    isDevTunnelOrigin ||
    /^https:\/\/([a-z0-9-]+\.)?scholonix\.com$/i.test(origin) ||
    configuredOrigins.includes(normalizedOrigin)
  );
}

function applyMobileCorsHeaders(headers: Headers, origin: string | null) {
  if (isTrustedMobileOrAppOrigin(origin) && origin) {
    headers.set("Access-Control-Allow-Origin", origin);
  } else {
    headers.delete("Access-Control-Allow-Origin");
  }
  headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, x-scholonix-tenant-slug, x-request-id",
  );
  headers.set("Access-Control-Max-Age", "86400");
  headers.set("Vary", "Origin");
}

function verifyCookieMutationCsrf(
  request: NextRequest,
  rawHost: string | null,
): NextResponse | null {
  const pathname = request.nextUrl.pathname;
  if (!pathname.startsWith("/api/") || !MUTATING_HTTP_METHODS.has(request.method.toUpperCase())) {
    return null;
  }
  // Exempt cryptographic HMAC-verified machine-to-machine endpoints
  if (pathname.startsWith("/api/webhooks/") || pathname.startsWith("/api/internal/")) {
    return null;
  }
  // Bearer-authenticated API/mobile requests do not rely on ambient browser cookies
  const authHeader = request.headers.get("authorization") || "";
  if (/^Bearer\s+\S+/i.test(authHeader)) {
    return null;
  }
  const hasSessionCookie = SESSION_COOKIE_NAMES.some((name) =>
    Boolean(request.cookies.get(name)?.value),
  );
  if (!hasSessionCookie) {
    return null;
  }

  const origin = request.headers.get("origin")?.trim() || "";
  const effectiveHost = (rawHost || request.nextUrl.host || "").split(",")[0]?.trim().toLowerCase();

  if (origin) {
    let originHost = "";
    try {
      originHost = new URL(origin).host.toLowerCase();
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "CSRF_ORIGIN_INVALID",
            message: "Cross-origin state-changing cookie request blocked.",
          },
        },
        { status: 403 },
      );
    }
    if (originHost !== effectiveHost) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "CSRF_ORIGIN_MISMATCH",
            message: "Cross-origin state-changing cookie request blocked.",
          },
        },
        { status: 403 },
      );
    }
    return null;
  }

  const secFetchSite = (request.headers.get("sec-fetch-site") || "").trim().toLowerCase();
  if (secFetchSite === "cross-site" || secFetchSite === "same-site") {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "CSRF_FETCH_SITE_BLOCKED",
          message: "Cross-site state-changing cookie request blocked.",
        },
      },
      { status: 403 },
    );
  }

  return null;
}

const MOBILE_AUTH_PUBLIC_PATHS = new Set([
  "/api/auth/otp",
  "/api/auth/otp/verify",
  "/api/auth/reset-password",
]);

const PUBLIC_CACHEABLE_MARKETING_PATHS = new Set([
  "/",
  "/features",
  "/features/mobile",
  "/pricing",
  "/for-schools",
  "/faq",
  "/faqs",
  "/guide",
  "/guides",
  "/help",
  "/help-center",
  "/blog",
  "/about",
  "/contact",
  "/feedback",
  "/security",
  "/privacy",
  "/terms",
  "/share-kit",
]);

const PRIVATE_NOINDEX_PREFIXES = [
  "/admin",
  "/dashboard",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-account",
  "/api/",
  "/api-docs",
  "/todos",
];

function isPrivateNoindexRoute(pathname: string, surface: string): boolean {
  if (surface === "admin" || surface === "school" || surface === "api") {
    return true;
  }
  return PRIVATE_NOINDEX_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix),
  );
}

function isCorsEnabledApiPath(pathname: string): boolean {
  return (
    pathname.startsWith("/api/mobile") ||
    pathname.startsWith("/api/transport/tracking") ||
    pathname === "/api/auth/verify-contacts" ||
    MOBILE_AUTH_PUBLIC_PATHS.has(pathname) ||
    pathname === "/api/school/resources" ||
    pathname.startsWith("/api/school/resources/") ||
    pathname === "/api/school/question-bank" ||
    pathname.startsWith("/api/school/question-bank/") ||
    pathname === "/api/school/grade-results" ||
    pathname.startsWith("/api/school/grade-results/") ||
    pathname === "/api/school/assessments" ||
    pathname.startsWith("/api/school/assessments/") ||
    pathname === "/api/school/performance" ||
    pathname.startsWith("/api/school/performance/") ||
    pathname === "/api/school/reports-hub" ||
    pathname.startsWith("/api/school/reports-hub/") ||
    pathname === "/api/school/student-notes" ||
    pathname.startsWith("/api/school/student-notes/") ||
    pathname === "/api/school/students/reports" ||
    pathname.startsWith("/api/school/students/reports/") ||
    pathname === "/api/school/transport" ||
    pathname.startsWith("/api/school/transport/") ||
    pathname === "/api/school/communications" ||
    pathname.startsWith("/api/school/communications/") ||
    pathname === "/api/school/comms" ||
    pathname.startsWith("/api/school/comms/") ||
    pathname === "/api/school/communication-hub" ||
    pathname.startsWith("/api/school/communication-hub/") ||
    pathname === "/api/school/notice-board" ||
    pathname.startsWith("/api/school/notice-board/") ||
    pathname === "/api/school/circulars" ||
    pathname.startsWith("/api/school/circulars/") ||
    pathname === "/api/school/teacher-leave" ||
    pathname.startsWith("/api/school/teacher-leave/") ||
    pathname === "/api/school/calendar-events" ||
    pathname.startsWith("/api/school/calendar-events/") ||
    pathname === "/api/school/duty-roster" ||
    pathname.startsWith("/api/school/duty-roster/") ||
    pathname === "/api/school/staff-directory" ||
    pathname.startsWith("/api/school/staff-directory/") ||
    pathname === "/api/school/library" ||
    pathname.startsWith("/api/school/library/") ||
    pathname === "/api/school/library-portal" ||
    pathname.startsWith("/api/school/library-portal/") ||
    pathname === "/api/school/documents" ||
    pathname.startsWith("/api/school/documents/") ||
    pathname === "/api/school/documents-portal" ||
    pathname.startsWith("/api/school/documents-portal/") ||
    pathname === "/api/school/help-support" ||
    pathname.startsWith("/api/school/help-support/") ||
    pathname === "/api/school/app-settings" ||
    pathname.startsWith("/api/school/app-settings/") ||
    pathname === "/api/school/teacher-profile" ||
    pathname.startsWith("/api/school/teacher-profile/") ||
    pathname === "/api/school/exams" ||
    pathname.startsWith("/api/school/exams/") ||
    pathname === "/api/school/exam-submissions" ||
    pathname.startsWith("/api/school/exam-submissions/") ||
    pathname === "/api/school/exam-evaluation" ||
    pathname.startsWith("/api/school/exam-evaluation/") ||
    pathname.startsWith("/api/school/portals/")
  );
}

export async function middleware(request: NextRequest) {
  const rawPathname = request.nextUrl.pathname;
  let decodedPath = rawPathname;
  try {
    decodedPath = decodeURIComponent(rawPathname);
  } catch {
    return new NextResponse("Forbidden", { status: 403 });
  }
  if (SUSPICIOUS_PROBE_PATH_RE.test(decodedPath) || SUSPICIOUS_PROBE_PATH_RE.test(rawPathname)) {
    return new NextResponse("Forbidden", {
      status: 403,
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const isMobileApi = isCorsEnabledApiPath(rawPathname);
  const requestOrigin = request.headers.get("origin");

  if (isMobileApi && request.method === "OPTIONS") {
    const preflightHeaders = new Headers();
    applyMobileCorsHeaders(preflightHeaders, requestOrigin);
    return new NextResponse(null, { status: 204, headers: preflightHeaders });
  }

  const requestHeaders = new Headers(request.headers);

  if (!requestHeaders.has("x-request-id")) {
    requestHeaders.set("x-request-id", crypto.randomUUID());
  }

  const rawHost =
    request.headers.get("x-forwarded-host") || request.headers.get("host");

  const csrfRejection = verifyCookieMutationCsrf(request, rawHost);
  if (csrfRejection) {
    csrfRejection.headers.set("x-request-id", requestHeaders.get("x-request-id")!);
    return csrfRejection;
  }

  const rootDomain =
    process.env.NEXT_PUBLIC_ROOT_DOMAIN || process.env.ROOT_DOMAIN;

  let customDomainSlug: string | null = null;
  if (isPotentialCustomDomain(rawHost, rootDomain)) {
    customDomainSlug = await resolveCustomDomainSlugEdge(rawHost);
  }

  const resolved = resolveHostSurface({
    rawHost,
    pathname: request.nextUrl.pathname,
    rootDomain,
    appUrl: process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL,
    adminUrl: process.env.ADMIN_URL,
    apiUrl: process.env.API_URL,
    strictSurfaceIsolation: process.env.STRICT_SURFACE_ISOLATION === "true",
    customDomainSlug,
  });

  if (resolved.blockReason) {
    return new NextResponse(resolved.blockReason, {
      status: 404,
      headers: {
        "x-request-id": requestHeaders.get("x-request-id")!,
        "x-scholonix-surface": resolved.surface,
      },
    });
  }

  requestHeaders.set("x-scholonix-surface", resolved.surface);
  if (resolved.schoolSlug) {
    requestHeaders.set("x-scholonix-tenant-slug", resolved.schoolSlug);
  }
  if (customDomainSlug) {
    requestHeaders.set("x-scholonix-custom-domain", rawHost || "");
  }

  let response: NextResponse;
  if (resolved.rewritePath) {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = resolved.rewritePath;
    response = NextResponse.rewrite(rewriteUrl, {
      request: { headers: requestHeaders },
    });
  } else {
    response = NextResponse.next({
      request: { headers: requestHeaders },
    });
  }

  response.headers.set("x-request-id", requestHeaders.get("x-request-id")!);
  response.headers.set("x-scholonix-surface", resolved.surface);
  if (resolved.schoolSlug) {
    response.headers.set("x-scholonix-tenant-slug", resolved.schoolSlug);
  }
  if (isMobileApi) {
    applyMobileCorsHeaders(response.headers, requestOrigin);
  }
  if (
    resolved.surface === "public" &&
    !resolved.rewritePath &&
    (request.method === "GET" || request.method === "HEAD") &&
    PUBLIC_CACHEABLE_MARKETING_PATHS.has(request.nextUrl.pathname)
  ) {
    response.headers.set(
      "Cache-Control",
      "public, s-maxage=300, stale-while-revalidate=3600",
    );
  }

  // Enforce strict indexing boundary: private admin, school, auth & API routes are NEVER indexed
  if (isPrivateNoindexRoute(request.nextUrl.pathname, resolved.surface)) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  } else if (
    resolved.surface === "public" &&
    (request.method === "GET" || request.method === "HEAD")
  ) {
    response.headers.set(
      "X-Robots-Tag",
      "index, follow, max-image-preview:large, max-snippet:-1",
    );
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|llms\\.txt|llms-full\\.txt|\\.well-known/|api/health|api/metrics|api/school/comms/rtk-ui/|rtk-ui/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|ttf|webmanifest)$).*)",
  ],
};
