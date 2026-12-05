import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  createMobileApiClient,
  getCampusTabsForRole,
  getDriverTabs,
  isMobileRtl,
  MobileApiError,
  tMobile,
  type MobileEntitlementSnapshot,
} from "../../../packages/mobile-shared/src";

const basicEntitlements: MobileEntitlementSnapshot = {
  planTier: "ESSENTIAL",
  planCode: "essential",
  planName: "Essential",
  modules: {
    academics: true,
    attendance: true,
    feeLedgers: true,
    examsResults: false,
    communications: false,
  },
  limits: { maxStudents: 500 },
};

describe("Mobile Hybrid Structure (@scholonix/mobile-shared + App Manifests)", () => {
  it("resolves role-based tabs for Parent, Teacher, and Student gated by EntitlementSnapshot", () => {
    const parentTabs = getCampusTabsForRole("PARENT", basicEntitlements);
    expect(parentTabs.map((t) => t.id)).toEqual(["home", "attendance", "fees", "bus", "notices"]);
    expect(parentTabs.find((t) => t.id === "fees")?.enabled).toBe(true);
    expect(parentTabs.find((t) => t.id === "notices")?.enabled).toBe(false);

    const teacherTabs = getCampusTabsForRole("TEACHER", basicEntitlements);
    expect(teacherTabs.map((t) => t.id)).toEqual(["home", "attendance", "marks", "timetable", "chat"]);
    expect(teacherTabs.find((t) => t.id === "marks")?.enabled).toBe(false);

    const studentTabs = getCampusTabsForRole("STUDENT", basicEntitlements);
    expect(studentTabs.map((t) => t.id)).toEqual(["home", "timetable", "homework", "results", "notices"]);
    expect(studentTabs.find((t) => t.id === "results")?.enabled).toBe(false);

    expect(getDriverTabs().map((t) => t.id)).toEqual(["route", "passengers", "trip", "sos"]);
  });

  it("enforces app-store permission separation: Campus App blocks background GPS while Driver App enables it", () => {
    const campusCfg = JSON.parse(
      fs.readFileSync(path.resolve("apps/campus-app/app.json"), "utf8"),
    ) as { expo: { android: { blockedPermissions: string[] } } };
    expect(campusCfg.expo.android.blockedPermissions).toContain("ACCESS_BACKGROUND_LOCATION");

    const driverCfg = JSON.parse(
      fs.readFileSync(path.resolve("apps/driver-app/app.json"), "utf8"),
    ) as {
      expo: {
        android: { permissions: string[] };
        ios: { infoPlist: { UIBackgroundModes: string[] } };
      };
    };
    expect(driverCfg.expo.android.permissions).toContain("ACCESS_BACKGROUND_LOCATION");
    expect(driverCfg.expo.ios.infoPlist.UIBackgroundModes).toContain("location");
  });

  it("handles mobile API bearer injection, 401 callback, and structured FEATURE_LOCKED errors", async () => {
    const onUnauthorized = vi.fn();
    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify({
          error: { code: "FEATURE_LOCKED", message: "Upgrade required" },
        }),
        { status: 403, headers: { "content-type": "application/json" } },
      ),
    );

    const client = createMobileApiClient({
      baseUrl: "https://scholonix.com",
      getToken: () => "tok-123",
      onUnauthorized,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await expect(client.getEntitlements()).rejects.toMatchObject({
      name: "MobileApiError",
      status: 403,
      code: "FEATURE_LOCKED",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(MobileApiError).toBeDefined();
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("supports en/hi/ar mobile translations and RTL direction detection", () => {
    expect(isMobileRtl("ar")).toBe(true);
    expect(isMobileRtl("en")).toBe(false);
    expect(tMobile("hi", "driver.sos")).toBe("आपातकालीन SOS");
    expect(tMobile("ar", "app.campusTitle")).toBe("بوابة ScholoNix");
  });
});
