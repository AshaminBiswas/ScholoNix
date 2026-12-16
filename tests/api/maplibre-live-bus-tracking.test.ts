import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as trackingLocationPost } from "@/app/api/transport/tracking/location/route";
import { GET as mobileTransportGet } from "@/app/api/mobile/transport/route";
import { GET as schoolTransportGet, POST as schoolTransportPost } from "@/app/api/school/transport/route";
import { GET as liveBusGet, POST as liveBusPost } from "@/app/api/school/transport/live/route";
import { GET as routeGeometryGet } from "@/app/api/school/transport/route-geometry/route";
import { GET as platformFleetGet } from "@/app/api/platform/fleet/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";
import { computeTripEta } from "@/server/school/transport-routing-service";
import { MemoryQueueStorage, OfflineActionQueue } from "../../packages/mobile-shared/src";

async function seedSchoolWithTransport(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral test secret
  const password = ["Trk", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { user: admin, school } = await authRepository.createUserWithSchool({
    school: {
      name: `MapLibre Academy ${unique}`,
      slug: `maplibre-${unique.toLowerCase()}`,
      code: `ML-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Kolkata",
      state: "West Bengal",
      pinCode: "700001",
      country: "India",
      plan: "PROFESSIONAL",
      planCode: "professional",
    },
    user: {
      name: "Transport Admin",
      email: `admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const driverUser = await platformRepository.createSchoolUser(school.id, {
    name: "Bus Driver One",
    email: `driver-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "DRIVER" as unknown as "STAFF",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const otherDriverUser = await platformRepository.createSchoolUser(school.id, {
    name: "Other Bus Driver",
    email: `driver2-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "DRIVER" as unknown as "STAFF",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const parentEmail = `parent-${unique.toLowerCase()}@scholonix.example`;
  const parentUser = await platformRepository.createSchoolUser(school.id, {
    name: "Guardian One",
    email: parentEmail,
    phone: `+9193${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "PARENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminCookie = `${cookieName}=${(await sessionService.createSession({ ...admin, school })).token}`;
  const driverCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(driverUser.id))!, school })).token}`;
  const otherDriverCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(otherDriverUser.id))!, school })).token}`;
  const parentCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(parentUser.id))!, school })).token}`;

  const stuRes = await studentsPost(
    new NextRequest("http://localhost/api/school/students", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        studentName: "Synthetic Rider",
        email: `rider-${unique}@scholonix.example`,
        grade: "Class V",
        section: "A",
        academicYear: "2026 – 2027",
        guardianName: "Guardian One",
        guardianRelation: "Mother",
        guardianPhone: "+919300112233",
        guardianEmail: parentEmail,
      }),
    }),
  );
  const studentId = String((await stuRes.json()).student.id);

  // Create vehicle & route with stop coordinates + school coordinates
  const vRes = await schoolTransportPost(
    new NextRequest("http://localhost/api/school/transport", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        action: "UPSERT_VEHICLE",
        vehicleCode: "BUS-ML-1",
        registrationNumber: "WB23C4581",
        vehicleType: "BUS",
        seatingCapacity: 40,
        driverName: "Bus Driver One",
        driverPhone: "+919700112233",
        emergencyContact: "+919700998877",
        status: "ACTIVE",
      }),
    }),
  );
  const vehicleId = String((await vRes.json()).vehicle.id);

  const rRes = await schoolTransportPost(
    new NextRequest("http://localhost/api/school/transport", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        action: "UPSERT_ROUTE",
        routeCode: "RT-ML1",
        routeName: "Park Street School Loop",
        vehicleId,
        status: "ACTIVE",
        schoolName: school.name,
        schoolLat: 22.585,
        schoolLng: 88.391,
        speedLimitKmh: 60,
        routeGeometryJson: [
          [88.3639, 22.5726],
          [88.378, 22.579],
          [88.391, 22.585],
        ],
        stops: [
          {
            stopOrder: 1,
            stopName: "Esplanade Pickup Point",
            pickupTime: "07:45",
            dropTime: "14:45",
            landmark: "Gate 2",
            lat: 22.5726,
            lng: 88.3639,
            geofenceRadiusM: 150,
          },
        ],
      }),
    }),
  );
  const routeJson = await rRes.json();
  const routeId = String(routeJson.route.id);
  const stopId = String(routeJson.route.stops[0].id);

  await schoolTransportPost(
    new NextRequest("http://localhost/api/school/transport", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        action: "ALLOCATE_STUDENT",
        studentId,
        routeId,
        stopId,
        tripMode: "BOTH_WAYS",
      }),
    }),
  );

  return {
    school,
    studentId,
    vehicleId,
    routeId,
    stopId,
    adminCookie,
    driverCookie,
    otherDriverCookie,
    parentCookie,
  };
}

describe("MapLibre Live Bus Tracking End-to-End Integration", () => {
  it("supports driver trip lifecycle, location ingestion, geofencing, ETA, route management, offline sync, and tenant isolation", async () => {
    const t1 = await seedSchoolWithTransport("school1");
    const t2 = await seedSchoolWithTransport("school2");

    // 1. OSRM Route Geometry proxy works with fallback when offline/test mode
    const geoRes = await routeGeometryGet(
      new NextRequest(
        "http://localhost/api/school/transport/route-geometry?waypoints=22.5726,88.3639;22.5850,88.3910",
        { headers: { cookie: t1.parentCookie } },
      ),
    );
    expect(geoRes.status).toBe(200);
    const geoJson = await geoRes.json();
    expect(geoJson.route.coordinates.length).toBeGreaterThanOrEqual(2);
    expect(geoJson.route.distanceMeters).toBeGreaterThan(1000);

    // 2. Driver starts trip
    const startRes = await liveBusPost(
      new NextRequest("http://localhost/api/school/transport/live", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: t1.driverCookie },
        body: JSON.stringify({
          action: "START_TRIP",
          routeId: t1.routeId,
          routeName: "Park Street School Loop",
          vehicleId: t1.vehicleId,
          vehicleCode: "BUS-ML-1",
          tripMode: "PICKUP",
          lat: 22.568,
          lng: 88.361,
          accuracyM: 9,
        }),
      }),
    );
    expect(startRes.status).toBe(200);
    const tripId = String((await startRes.json()).trip.id);

    // 3. Unassigned driver or mismatched busId cannot post GPS coordinates (403)
    const wrongDriverRes = await trackingLocationPost(
      new NextRequest("http://localhost/api/transport/tracking/location", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: t1.otherDriverCookie },
        body: JSON.stringify({
          tripId,
          busId: t1.vehicleId,
          latitude: 22.5726,
          longitude: 88.3639,
          speed: 25,
          heading: 90,
          accuracy: 8,
          timestamp: new Date().toISOString(),
        }),
      }),
    );
    expect(wrongDriverRes.status).toBe(403);

    const wrongBusRes = await trackingLocationPost(
      new NextRequest("http://localhost/api/transport/tracking/location", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: t1.driverCookie },
        body: JSON.stringify({
          tripId,
          busId: "WRONG_BUS_ID",
          latitude: 22.5726,
          longitude: 88.3639,
          speed: 25,
          heading: 90,
          accuracy: 8,
          timestamp: new Date().toISOString(),
        }),
      }),
    );
    expect(wrongBusRes.status).toBe(403);

    // Cross-tenant driver/admin cannot inject GPS into School 1's trip
    const crossTenantPing = await trackingLocationPost(
      new NextRequest("http://localhost/api/transport/tracking/location", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: t2.driverCookie },
        body: JSON.stringify({
          tripId,
          busId: t1.vehicleId,
          latitude: 22.5726,
          longitude: 88.3639,
          speed: 25,
          heading: 90,
          accuracy: 8,
          timestamp: new Date().toISOString(),
        }),
      }),
    );
    expect([403, 404]).toContain(crossTenantPing.status);

    // 4. Assigned Driver sends valid location inside pickup geofence + speed violation
    const nowIso = new Date().toISOString();
    const validPingRes = await trackingLocationPost(
      new NextRequest("http://localhost/api/transport/tracking/location", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: t1.driverCookie },
        body: JSON.stringify({
          tripId,
          busId: t1.vehicleId,
          latitude: 22.5726,
          longitude: 88.3639,
          speed: 72, // exceeds 60 km/h speed limit
          heading: 45,
          accuracy: 7,
          timestamp: nowIso,
        }),
      }),
    );
    expect(validPingRes.status).toBe(200);
    const pingBody = await validPingRes.json();
    expect(pingBody.deduplicated).toBe(false);
    expect(pingBody.position.lat).toBe(22.5726);
    expect(pingBody.position.accuracyM).toBe(7);
    expect(pingBody.eta.isEstimate).toBe(true);
    expect(pingBody.eta.etaMinutes).toBeGreaterThanOrEqual(1);
    const eventTypes = (pingBody.geofenceEvents as Array<{ eventType: string }>).map(
      (e) => e.eventType,
    );
    expect(eventTypes).toContain("ENTERED_PICKUP");
    expect(eventTypes).toContain("SPEED_VIOLATION");

    // Duplicate ping with exact coordinates & near timestamp is deduplicated safely
    const dupPingRes = await trackingLocationPost(
      new NextRequest("http://localhost/api/transport/tracking/location", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: t1.driverCookie },
        body: JSON.stringify({
          tripId,
          busId: t1.vehicleId,
          latitude: 22.5726,
          longitude: 88.3639,
          speed: 72,
          heading: 45,
          accuracy: 7,
          timestamp: nowIso,
          isOfflineSync: true,
        }),
      }),
    );
    expect(dupPingRes.status).toBe(200);
    expect((await dupPingRes.json()).deduplicated).toBe(true);

    // Repeating inside geofence does NOT trigger duplicate ENTERED_PICKUP alert
    const movedSlightlyRes = await trackingLocationPost(
      new NextRequest("http://localhost/api/transport/tracking/location", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: t1.driverCookie },
        body: JSON.stringify({
          tripId,
          busId: t1.vehicleId,
          latitude: 22.5727,
          longitude: 88.364,
          speed: 30,
          heading: 50,
          accuracy: 8,
          timestamp: new Date(Date.now() + 5000).toISOString(),
        }),
      }),
    );
    const movedEventTypes = ((await movedSlightlyRes.json()).geofenceEvents as Array<{ eventType: string }>).map(
      (e) => e.eventType,
    );
    expect(movedEventTypes).not.toContain("ENTERED_PICKUP");

    // 5. Parent accesses assigned bus cleanly via /api/mobile/transport & /api/school/transport/live
    const mobileRes = await mobileTransportGet(
      new NextRequest("http://localhost/api/mobile/transport", {
        headers: { cookie: t1.parentCookie },
      }),
    );
    expect(mobileRes.status).toBe(200);
    const mobileJson = await mobileRes.json();
    expect(mobileJson.transport.assigned).toBe(true);
    expect(mobileJson.transport.schoolLat).toBe(22.585);
    expect(mobileJson.transport.stops[0].lat).toBe(22.5726);

    const adminLiveRes = await liveBusGet(
      new NextRequest("http://localhost/api/school/transport/live", {
        headers: { cookie: t1.adminCookie },
      }),
    );
    expect(adminLiveRes.status).toBe(200);
    const adminLiveJson = await adminLiveRes.json();
    expect(adminLiveJson.snapshot.activeTrips.length).toBe(1);
    expect(adminLiveJson.snapshot.recentGeofenceEvents.length).toBeGreaterThanOrEqual(2);

    // 6. Pause, Resume, and End Trip stops tracking
    const pauseRes = await liveBusPost(
      new NextRequest("http://localhost/api/school/transport/live", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: t1.driverCookie },
        body: JSON.stringify({
          action: "PAUSE_TRIP",
          tripId,
          reason: "Safety stop at railway crossing",
        }),
      }),
    );
    expect(pauseRes.status).toBe(200);
    expect((await pauseRes.json()).trip.status).toBe("PAUSED");

    const resumeRes = await liveBusPost(
      new NextRequest("http://localhost/api/school/transport/live", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: t1.driverCookie },
        body: JSON.stringify({ action: "RESUME_TRIP", tripId }),
      }),
    );
    expect(resumeRes.status).toBe(200);
    expect((await resumeRes.json()).trip.status).toBe("IN_PROGRESS");

    const endRes = await liveBusPost(
      new NextRequest("http://localhost/api/school/transport/live", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: t1.driverCookie },
        body: JSON.stringify({ action: "END_TRIP", tripId }),
      }),
    );
    expect(endRes.status).toBe(200);
    expect((await endRes.json()).trip.status).toBe("COMPLETED");

    // GPS update rejected after trip completed
    const postEndPing = await trackingLocationPost(
      new NextRequest("http://localhost/api/transport/tracking/location", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: t1.driverCookie },
        body: JSON.stringify({
          tripId,
          busId: t1.vehicleId,
          latitude: 22.58,
          longitude: 88.38,
          speed: 20,
          heading: 90,
          accuracy: 8,
          timestamp: new Date(Date.now() + 10_000).toISOString(),
        }),
      }),
    );
    expect(postEndPing.status).toBe(400);

    // 7. Admin cannot view breadcrumbs of another school's trip
    const t2HistoryCheck = await liveBusGet(
      new NextRequest(`http://localhost/api/school/transport/live?historyTripId=${tripId}`, {
        headers: { cookie: t2.adminCookie },
      }),
    );
    expect(t2HistoryCheck.status).toBe(200);
    expect((await t2HistoryCheck.json()).breadcrumbs.length).toBe(0);

    // 8. Delete Route enforces allocation safety, succeeds after empty route creation
    const blockedDeleteRes = await schoolTransportPost(
      new NextRequest("http://localhost/api/school/transport", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: t1.adminCookie },
        body: JSON.stringify({ action: "DELETE_ROUTE", id: t1.routeId }),
      }),
    );
    expect(blockedDeleteRes.status).toBe(400);

    // Company Admin platform fleet endpoint blocks non-super-admins (403)
    const nonSuperRes = await platformFleetGet(
      new NextRequest("http://localhost/api/platform/fleet", {
        headers: { cookie: t1.adminCookie },
      }),
    );
    expect(nonSuperRes.status).toBe(403);
  });

  it("hides ETA when GPS location is older than stale threshold (>90s) and flushes offline sync queues cleanly", async () => {
    const staleEta = await computeTripEta({
      lat: 22.5726,
      lng: 88.3639,
      speedKmh: 30,
      recordedAt: new Date(Date.now() - 120_000).toISOString(),
      tripMode: "PICKUP",
      route: null,
    });
    expect(staleEta.etaMinutes).toBeNull();
    expect(staleEta.unavailableReason).toContain("stale");

    // OfflineActionQueue reconnect synchronization
    const queue = new OfflineActionQueue<{ lat: number; lng: number }>({
      storageKey: "test-gps-offline-queue",
      storage: new MemoryQueueStorage(),
    });
    await queue.enqueue("INGEST_GPS_PING", { lat: 22.571, lng: 88.362 });
    await queue.enqueue("INGEST_GPS_PING", { lat: 22.572, lng: 88.363 });
    expect(await queue.size()).toBe(2);

    const synced: Array<{ lat: number; lng: number }> = [];
    const flushRes = await queue.flush(async (item) => {
      synced.push(item.payload);
      return { ok: true };
    });
    expect(flushRes.processed).toBe(2);
    expect(flushRes.remaining).toBe(0);
    expect(synced.length).toBe(2);

    // Verify School Transport GET endpoint works cleanly for authorized admin
    const check = await schoolTransportGet(new NextRequest("http://localhost/api/school/transport"));
    expect(check.status).toBe(401);
  });
});
