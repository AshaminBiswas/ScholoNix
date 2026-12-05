export type AppSurface = "public" | "school" | "admin";

export interface ResolvedHostRoute {
  surface: AppSurface;
  schoolSlug: string | null;
  rewritePath: string | null;
  blockReason: string | null;
}

const RESERVED_SUBDOMAINS = new Set([
  "www",
  "app",
  "admin",
  "api",
  "static",
  "cdn",
  "assets",
  "mail",
  "status",
]);

const SHARED_PASSTHROUGH_PREFIXES = [
  "/api/",
  "/_next/",
  "/sentry-tunnel",
  "/api-docs",
  "/fonts/",
];

const SCHOOL_PORTAL_ROOT_SEGMENTS = new Set([
  "login",
  "dashboard",
  "academics",
  "admissions",
  "attendance",
  "communications",
  "documents",
  "exams",
  "fees",
  "help",
  "leaderboard",
  "library",
  "parent",
  "parents",
  "profile",
  "reports",
  "resources",
  "settings",
  "staff",
  "student",
  "students",
  "teacher",
  "teachers",
  "transport",
]);

export function normalizeHostname(rawHost: string | null | undefined): string {
  if (!rawHost) return "";
  const first = rawHost.split(",")[0]?.trim().toLowerCase() ?? "";
  return first.replace(/:\d+$/, "");
}

/**
 * Resolves whether an incoming request targets:
 * - "public": apex / www marketing website
 * - "admin": admin.<rootDomain> company super admin
 * - "school": <schoolSlug>.<rootDomain> tenant login & portal
 */
function extractHostnameFromUrl(rawUrl?: string | null): string {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return "";
  try {
    return normalizeHostname(new URL(trimmed).host);
  } catch {
    return normalizeHostname(trimmed);
  }
}

export function resolveHostSurface(params: {
  rawHost: string | null | undefined;
  pathname: string;
  rootDomain?: string;
  appUrl?: string;
  adminUrl?: string;
  apiUrl?: string;
  strictSurfaceIsolation?: boolean;
  customDomainSlug?: string | null;
}): ResolvedHostRoute {
  const host = normalizeHostname(params.rawHost);
  const pathname = params.pathname || "/";
  const rootDomain = normalizeHostname(params.rootDomain) || "scholonix.com";
  const appHost = extractHostnameFromUrl(params.appUrl) || `app.${rootDomain}`;
  const adminHost = extractHostnameFromUrl(params.adminUrl) || `admin.${rootDomain}`;
  const apiHost = extractHostnameFromUrl(params.apiUrl) || `api.${rootDomain}`;

  // Static/API/System routes pass through without HTML path rewrites
  if (SHARED_PASSTHROUGH_PREFIXES.some((p) => pathname.startsWith(p))) {
    const classified = classifyHostOnly(host, rootDomain, appHost, adminHost);
    const schoolSlug = classified.schoolSlug ?? params.customDomainSlug ?? null;
    const surface = schoolSlug ? "school" : classified.surface;
    return {
      surface,
      schoolSlug,
      rewritePath: null,
      blockReason: null,
    };
  }

  if (host && host === apiHost) {
    return {
      surface: "public",
      schoolSlug: null,
      rewritePath: null,
      blockReason: params.strictSurfaceIsolation
        ? "API host only serves /api/* endpoints."
        : null,
    };
  }

  const classified = classifyHostOnly(host, rootDomain, appHost, adminHost);
  const schoolSlug = classified.schoolSlug ?? params.customDomainSlug ?? null;
  const surface: AppSurface = schoolSlug ? "school" : classified.surface;

  if (surface === "admin") {
    // Prevent school/marketing leaks on admin.<rootDomain>
    if (pathname === "/") {
      return { surface, schoolSlug: null, rewritePath: "/admin", blockReason: null };
    }
    if (pathname.startsWith("/admin")) {
      return { surface, schoolSlug: null, rewritePath: null, blockReason: null };
    }
    return {
      surface,
      schoolSlug: null,
      rewritePath: `/admin${pathname.startsWith("/") ? pathname : `/${pathname}`}`,
      blockReason: null,
    };
  }

  if (surface === "school" && schoolSlug) {
    // Block company admin surface from ever rendering on a tenant subdomain
    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
      return {
        surface,
        schoolSlug,
        rewritePath: null,
        blockReason: "Admin surface is not accessible from a school subdomain.",
      };
    }

    // Root on <slug>.scholonix.com goes directly to that school's login page
    if (pathname === "/") {
      return {
        surface,
        schoolSlug,
        rewritePath: `/${schoolSlug}/login`,
        blockReason: null,
      };
    }

    // If URL already starts with /<schoolSlug>, keep it; otherwise prefix /<schoolSlug>
    if (pathname === `/${schoolSlug}` || pathname.startsWith(`/${schoolSlug}/`)) {
      return { surface, schoolSlug, rewritePath: null, blockReason: null };
    }

    const firstSegment = pathname.slice(1).split("/")[0] ?? "";
    if (SCHOOL_PORTAL_ROOT_SEGMENTS.has(firstSegment)) {
      return {
        surface,
        schoolSlug,
        rewritePath: `/${schoolSlug}${pathname}`,
        blockReason: null,
      };
    }

    // Default rewrite for tenant-relative paths on subdomain
    return {
      surface,
      schoolSlug,
      rewritePath: `/${schoolSlug}${pathname}`,
      blockReason: null,
    };
  }

  if (surface === "school" && !schoolSlug) {
    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
      return {
        surface: "school",
        schoolSlug: null,
        rewritePath: null,
        blockReason: "Admin surface is not accessible from the school app host.",
      };
    }
    return {
      surface: "school",
      schoolSlug: null,
      rewritePath: pathname === "/" ? "/login" : null,
      blockReason: null,
    };
  }

  // Public apex / www / bare localhost
  if (
    params.strictSurfaceIsolation &&
    (pathname === "/admin" || pathname.startsWith("/admin/"))
  ) {
    return {
      surface: "public",
      schoolSlug: null,
      rewritePath: null,
      blockReason: "Company admin must be accessed via the dedicated admin subdomain.",
    };
  }

  return {
    surface: "public",
    schoolSlug: null,
    rewritePath: null,
    blockReason: null,
  };
}

function classifyHostOnly(
  host: string,
  rootDomain: string,
  appHost?: string,
  adminHost?: string,
): { surface: AppSurface; schoolSlug: string | null } {
  if (!host || host === "localhost" || host === "127.0.0.1" || host === "::1") {
    return { surface: "public", schoolSlug: null };
  }

  // Local subdomain development: <slug>.localhost or admin.localhost
  if (host.endsWith(".localhost")) {
    const sub = host.slice(0, -".localhost".length);
    if (sub === "admin") return { surface: "admin", schoolSlug: null };
    if (sub === "app") return { surface: "school", schoolSlug: null };
    if (sub && !sub.includes(".") && !RESERVED_SUBDOMAINS.has(sub)) {
      return { surface: "school", schoolSlug: sub };
    }
    return { surface: "public", schoolSlug: null };
  }

  if (host === rootDomain || host === `www.${rootDomain}`) {
    return { surface: "public", schoolSlug: null };
  }

  if (host === `admin.${rootDomain}` || (adminHost && host === adminHost)) {
    return { surface: "admin", schoolSlug: null };
  }

  if (host === `app.${rootDomain}` || (appHost && host === appHost)) {
    return { surface: "school", schoolSlug: null };
  }

  if (host.endsWith(`.${rootDomain}`)) {
    const sub = host.slice(0, -(`.${rootDomain}`).length);
    if (sub && !sub.includes(".") && !RESERVED_SUBDOMAINS.has(sub)) {
      return { surface: "school", schoolSlug: sub };
    }
  }

  return { surface: "public", schoolSlug: null };
}
