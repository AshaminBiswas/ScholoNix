import { describe, expect, it } from "vitest";
import { normalizeHostname, resolveHostSurface } from "@/lib/routing/host-surface";

describe("Host-Based Surface Separation Router", () => {
  it("normalizes hosts and strips port numbers", () => {
    expect(normalizeHostname("Sunrise.ScholoNix.com:443")).toBe("sunrise.scholonix.com");
    expect(normalizeHostname("admin.localhost:3000")).toBe("admin.localhost");
  });

  it("routes apex and www hosts to public marketing surface", () => {
    const apex = resolveHostSurface({
      rawHost: "scholonix.com",
      pathname: "/pricing",
      rootDomain: "scholonix.com",
    });
    expect(apex.surface).toBe("public");
    expect(apex.schoolSlug).toBeNull();
    expect(apex.rewritePath).toBeNull();

    const www = resolveHostSurface({
      rawHost: "www.scholonix.com",
      pathname: "/",
      rootDomain: "scholonix.com",
    });
    expect(www.surface).toBe("public");
    expect(www.rewritePath).toBeNull();
  });

  it("routes admin subdomain exclusively to /admin and blocks /admin on apex when strict", () => {
    const adminRoot = resolveHostSurface({
      rawHost: "admin.scholonix.com",
      pathname: "/",
      rootDomain: "scholonix.com",
    });
    expect(adminRoot.surface).toBe("admin");
    expect(adminRoot.rewritePath).toBe("/admin");

    const strictApexAdmin = resolveHostSurface({
      rawHost: "scholonix.com",
      pathname: "/admin/schools",
      rootDomain: "scholonix.com",
      strictSurfaceIsolation: true,
    });
    expect(strictApexAdmin.blockReason).toBeTruthy();
  });

  it("routes <schoolSlug>.scholonix.com and <schoolSlug>.localhost to tenant paths and blocks /admin", () => {
    const schoolRoot = resolveHostSurface({
      rawHost: "sunrise.scholonix.com",
      pathname: "/",
      rootDomain: "scholonix.com",
    });
    expect(schoolRoot.surface).toBe("school");
    expect(schoolRoot.schoolSlug).toBe("sunrise");
    expect(schoolRoot.rewritePath).toBe("/sunrise/login");

    const schoolDash = resolveHostSurface({
      rawHost: "sunrise.localhost:3000",
      pathname: "/dashboard",
      rootDomain: "scholonix.com",
    });
    expect(schoolDash.surface).toBe("school");
    expect(schoolDash.schoolSlug).toBe("sunrise");
    expect(schoolDash.rewritePath).toBe("/sunrise/dashboard");

    const blockedAdmin = resolveHostSurface({
      rawHost: "sunrise.scholonix.com",
      pathname: "/admin",
      rootDomain: "scholonix.com",
    });
    expect(blockedAdmin.blockReason).toBeTruthy();
  });

  it("passes /api/ paths through without HTML rewrites", () => {
    const apiReq = resolveHostSurface({
      rawHost: "sunrise.scholonix.com",
      pathname: "/api/school/events",
      rootDomain: "scholonix.com",
    });
    expect(apiReq.surface).toBe("school");
    expect(apiReq.schoolSlug).toBe("sunrise");
    expect(apiReq.rewritePath).toBeNull();
    expect(apiReq.blockReason).toBeNull();
  });
});
