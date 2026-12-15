import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as mobileLogin } from "@/app/api/mobile/auth/route";
import { GET as transportGet, POST as transportPost } from "@/app/api/school/transport/route";
import { POST as liveBusPost } from "@/app/api/school/transport/live/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

describe("Driver App Mobile Auth & Transport Manifest RBAC", () => {
  it("allows DRIVER bearer auth on /api/school/transport read manifest while blocking transport:write mutations", async () => {
    const unique = `drv-${Date.now()}-${randomBytes(3).toString("hex")}`;
    // gitleaks:allow — ephemeral test secret
    const password = ["Drv", randomBytes(8).toString("hex"), "9!"].join("");
    const passwordHash = await hashPassword(password);

    const { user: admin, school } = await authRepository.createUserWithSchool({
      school: {
        name: `Driver Fleet School ${unique}`,
        slug: `driver-fleet-${unique.toLowerCase()}`,
        code: `DF-${randomBytes(2).toString("hex").toUpperCase()}`,
        category: "Co-Educational School",
        affiliationBoard: "CBSE",
        city: "Pune",
        state: "Maharashtra",
        pinCode: "411001",
        country: "India",
        plan: "PROFESSIONAL",
        planCode: "professional",
      },
      user: {
        name: "Fleet Admin",
        email: `fleet-admin-${unique.toLowerCase()}@scholonix.example`,
        phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
        passwordHash,
        role: "SCHOOL_ADMIN",
        phoneVerified: true,
        emailVerified: true,
      },
    });

    const driverEmail = `fleet-driver-${unique.toLowerCase()}@scholonix.example`;
    await platformRepository.createSchoolUser(school.id, {
      name: "Fleet Driver One",
      email: driverEmail,
      phone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
      password,
      role: "DRIVER" as unknown as "STAFF",
      status: "ACTIVE",
      emailVerified: true,
      phoneVerified: true,
    });

    const adminCookie = `${getSessionCookieName()}=${(await sessionService.createSession({ ...admin, school })).token}`;

    // Admin creates vehicle + route
    const vRes = await transportPost(
      new NextRequest("http://localhost/api/school/transport", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "UPSERT_VEHICLE",
          vehicleCode: "BUS-DRV-1",
          registrationNumber: "MH12DRV101",
          vehicleType: "BUS",
          seatingCapacity: 32,
          driverName: "Fleet Driver One",
          driverPhone: "+919845001122",
          emergencyContact: "+919845009999",
          status: "ACTIVE",
        }),
      }),
    );
    expect(vRes.status).toBe(201);
    const vehicleId = String((await vRes.json()).vehicle.id);

    const rRes = await transportPost(
      new NextRequest("http://localhost/api/school/transport", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "UPSERT_ROUTE",
          routeCode: "R-DRV",
          routeName: "West Campus Loop",
          vehicleId,
          seatingCapacity: 32,
          status: "ACTIVE",
          stops: [
            {
              stopOrder: 1,
              stopName: "Oak Gate",
              pickupTime: "07:45",
              dropTime: "15:20",
            },
          ],
        }),
      }),
    );
    expect(rRes.status).toBe(201);
    const routeId = String((await rRes.json()).route.id);

    // Driver signs in with appSurface: "driver"
    const loginRes = await mobileLogin(
      new NextRequest("http://localhost/api/mobile/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          identifier: driverEmail,
          password,
          schoolSlug: school.slug,
          appSurface: "driver",
        }),
      }),
    );
    expect(loginRes.status).toBe(200);
    const { token } = (await loginRes.json()) as { token: string };

    // Driver reads transport workspace manifest cleanly (200) without admin student directory
    const driverGet = await transportGet(
      new NextRequest("http://localhost/api/school/transport", {
        headers: { authorization: `Bearer ${token}` },
      }),
    );
    expect(driverGet.status).toBe(200);
    const wsJson = (await driverGet.json()).workspace;
    expect(wsJson.canManageTransport).toBe(false);
    expect(wsJson.studentOptions).toBeUndefined();
    expect(wsJson.routes).toHaveLength(1);
    expect(wsJson.vehicles).toHaveLength(1);

    // Driver cannot create/alter school vehicles or routes (403)
    const driverAdminMutate = await transportPost(
      new NextRequest("http://localhost/api/school/transport", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "UPSERT_VEHICLE",
          vehicleCode: "BUS-ILLEGAL",
          registrationNumber: "MH12BAD999",
          vehicleType: "BUS",
          seatingCapacity: 20,
          driverName: "Rogue",
          driverPhone: "+919000000000",
          emergencyContact: "+919000000001",
          status: "ACTIVE",
        }),
      }),
    );
    expect(driverAdminMutate.status).toBe(403);

    // Driver CAN start a live trip via Bearer token
    const tripRes = await liveBusPost(
      new NextRequest("http://localhost/api/school/transport/live", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "START_TRIP",
          routeId,
          routeName: "West Campus Loop",
          vehicleId,
          tripMode: "PICKUP",
          lat: 18.521,
          lng: 73.856,
        }),
      }),
    );
    expect(tripRes.status).toBe(200);
  });
});
