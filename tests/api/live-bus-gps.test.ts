import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as liveBusGet, POST as liveBusPost } from "@/app/api/school/transport/live/route";
import { GET as liveStreamGet } from "@/app/api/school/transport/live/stream/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { POST as transportPost } from "@/app/api/school/transport/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { liveBusGateway } from "@/server/school/live-bus-gateway";
import { hashPassword } from "@/server/security/crypto";

async function seedBusTenant(tag: string, plan: "ESSENTIAL" | "PROFESSIONAL") {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Bus", randomBytes(8).toString("hex"), "5!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Bus School ${unique}`,
      slug: `bus-school-${unique.toLowerCase()}`,
      code: `BS-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Pune",
      state: "Maharashtra",
      pinCode: "411001",
      country: "India",
      plan,
      planCode: plan.toLowerCase(),
    },
    user: {
      name: `Transport Admin ${tag}`,
      email: `bus-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const driverUser = await platformRepository.createSchoolUser(school.id, {
    name: `Driver ${tag}`,
    email: `bus-driver-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "DRIVER" as unknown as "STAFF",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const parentEmail = `bus-parent-${unique.toLowerCase()}@scholonix.example`;
  const parentPhone = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;
  const parentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Parent ${tag}`,
    email: parentEmail,
    phone: parentPhone,
    password,
    role: "PARENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminCookie = `${cookieName}=${(await sessionService.createSession({ ...admin, school })).token}`;
  const driverCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(driverUser.id))!, school })).token}`;
  const parentCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(parentUser.id))!, school })).token}`;

  return {
    school,
    adminCookie,
    driverCookie,
    parentCookie,
    parentEmail,
    parentPhone,
  };
}

describe("Live Bus GPS & Real-Time Gateway API", () => {
  it("enforces transportLiveGps plan entitlement (403 on ESSENTIAL) and driver/parent lifecycle + fan-out on PROFESSIONAL", async () => {
    const basicTenant = await seedBusTenant("Basic", "ESSENTIAL");
    const proTenantA = await seedBusTenant("ProA", "PROFESSIONAL");
    const proTenantB = await seedBusTenant("ProB", "PROFESSIONAL");

    // 1. Unauthenticated blocked
    const unauth = await liveBusGet(new NextRequest("http://localhost/api/school/transport/live"));
    expect(unauth.status).toBe(401);

    // 2. ESSENTIAL plan blocked from transportLiveGps (403)
    const lockedRes = await liveBusGet(
      new NextRequest("http://localhost/api/school/transport/live", {
        headers: { cookie: basicTenant.adminCookie },
      }),
    );
    expect(lockedRes.status).toBe(403);

    // 3. Create student + vehicle + route + allocation in Pro Tenant A
    const stuRes = await studentsPost(
      new NextRequest("http://localhost/api/school/students", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: proTenantA.adminCookie },
        body: JSON.stringify({
          studentName: "Ward Alpha",
          grade: "Class V",
          section: "A",
          academicYear: "2026 – 2027",
          guardianName: "Parent ProA",
          guardianPhone: proTenantA.parentPhone,
          guardianEmail: proTenantA.parentEmail,
        }),
      }),
    );
    expect(stuRes.status).toBe(201);
    const studentId = String((await stuRes.json()).student.id);

    const vehRes = await transportPost(
      new NextRequest("http://localhost/api/school/transport", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: proTenantA.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_VEHICLE",
          vehicleCode: "BUS-01",
          registrationNumber: "MH12AB1234",
          vehicleType: "BUS",
          seatingCapacity: 40,
          driverName: "Driver ProA",
          driverPhone: "+919600011111",
          emergencyContact: "+919600099999",
        }),
      }),
    );
    expect(vehRes.status).toBe(201);
    const vehicleId = String((await vehRes.json()).vehicle.id);

    const routeRes = await transportPost(
      new NextRequest("http://localhost/api/school/transport", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: proTenantA.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_ROUTE",
          routeCode: "RT-NORTH",
          routeName: "North Sector Express",
          vehicleId,
          stops: [
            {
              stopOrder: 1,
              stopName: "Maple Gate",
              pickupTime: "07:30",
              dropTime: "15:15",
            },
          ],
        }),
      }),
    );
    expect(routeRes.status).toBe(201);
    const route = (await routeRes.json()).route;
    const routeId = String(route.id);
    const stopId = String(route.stops[0].id);

    const allocRes = await transportPost(
      new NextRequest("http://localhost/api/school/transport", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: proTenantA.adminCookie },
        body: JSON.stringify({
          action: "ALLOCATE_STUDENT",
          studentId,
          routeId,
          stopId,
          tripMode: "BOTH_WAYS",
        }),
      }),
    );
    expect(allocRes.status).toBe(201);

    // 4. Parent cannot mutate trips (403)
    const parentMutate = await liveBusPost(
      new NextRequest("http://localhost/api/school/transport/live", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: proTenantA.parentCookie },
        body: JSON.stringify({
          action: "START_TRIP",
          routeId,
          routeName: "North Sector Express",
          vehicleId,
          tripMode: "PICKUP",
        }),
      }),
    );
    expect(parentMutate.status).toBe(403);

    // 5. Driver starts trip
    const startRes = await liveBusPost(
      new NextRequest("http://localhost/api/school/transport/live", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: proTenantA.driverCookie },
        body: JSON.stringify({
          action: "START_TRIP",
          routeId,
          routeName: "North Sector Express",
          vehicleId,
          vehicleCode: "BUS-01",
          tripMode: "PICKUP",
          lat: 18.5204,
          lng: 73.8567,
        }),
      }),
    );
    expect(startRes.status).toBe(200);
    const tripId = String((await startRes.json()).trip.id);

    // 6. Ping with 0 active viewers -> fannedOutTo = 0
    const ping0 = await liveBusPost(
      new NextRequest("http://localhost/api/school/transport/live", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: proTenantA.driverCookie },
        body: JSON.stringify({
          action: "INGEST_GPS_PING",
          tripId,
          lat: 18.525,
          lng: 73.86,
          speedKmh: 34,
          heading: 90,
        }),
      }),
    );
    expect(ping0.status).toBe(200);
    expect((await ping0.json()).fannedOutTo).toBe(0);

    // 7. Subscribe listener (simulating parent live map open) -> fannedOutTo = 1
    const receivedEvents: string[] = [];
    const unsub = liveBusGateway.subscribeTripUpdates(proTenantA.school.id, tripId, (ev) => {
      receivedEvents.push(ev.type);
    });

    const ping1 = await liveBusPost(
      new NextRequest("http://localhost/api/school/transport/live", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: proTenantA.driverCookie },
        body: JSON.stringify({
          action: "INGEST_GPS_PING",
          tripId,
          lat: 18.53,
          lng: 73.865,
          speedKmh: 40,
          heading: 120,
        }),
      }),
    );
    expect(ping1.status).toBe(200);
    expect((await ping1.json()).fannedOutTo).toBe(1);
    expect(receivedEvents).toContain("LOCATION");

    // 8. Record Checkpoint & SOS
    const cpRes = await liveBusPost(
      new NextRequest("http://localhost/api/school/transport/live", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: proTenantA.driverCookie },
        body: JSON.stringify({
          action: "RECORD_CHECKPOINT",
          tripId,
          studentId,
          studentName: "Ward Alpha",
          stopName: "Maple Gate",
          checkpointAction: "BOARDED",
        }),
      }),
    );
    expect(cpRes.status).toBe(200);
    expect(receivedEvents).toContain("CHECKPOINT");

    const sosRes = await liveBusPost(
      new NextRequest("http://localhost/api/school/transport/live", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: proTenantA.driverCookie },
        body: JSON.stringify({
          action: "TRIGGER_SOS",
          tripId,
          reason: "Minor tire puncture — awaiting backup vehicle",
        }),
      }),
    );
    expect(sosRes.status).toBe(200);
    expect(receivedEvents).toContain("SOS");
    unsub();

    // 9. Parent reads allocated route trip + opens SSE stream
    const parentGet = await liveBusGet(
      new NextRequest("http://localhost/api/school/transport/live", {
        headers: { cookie: proTenantA.parentCookie },
      }),
    );
    expect(parentGet.status).toBe(200);
    const parentJson = await parentGet.json();
    expect(parentJson.snapshot.activeTrips).toHaveLength(1);
    expect(parentJson.snapshot.activeTrips[0].status).toBe("SOS_ALERT");

    const streamRes = await liveStreamGet(
      new NextRequest(`http://localhost/api/school/transport/live/stream?tripId=${tripId}`, {
        headers: { cookie: proTenantA.parentCookie },
      }),
    );
    expect(streamRes.status).toBe(200);
    expect(streamRes.headers.get("content-type")).toBe("text/event-stream");
    await streamRes.body?.cancel();

    // 10. Cross-tenant isolation: Tenant B sees 0 trips
    const tenantBGet = await liveBusGet(
      new NextRequest("http://localhost/api/school/transport/live", {
        headers: { cookie: proTenantB.adminCookie },
      }),
    );
    expect(tenantBGet.status).toBe(200);
    expect((await tenantBGet.json()).snapshot.activeTrips).toHaveLength(0);
  });
});
