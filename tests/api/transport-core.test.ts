import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as transportGet, POST as transportPost } from "@/app/api/school/transport/route";
import { GET as portalGet } from "@/app/api/school/portals/[portal]/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { platformRepository } from "@/server/platform/platform-repository";
import { hashPassword } from "@/server/security/crypto";

async function seedTransportTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Trn", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Transit Public School ${unique}`,
      slug: `transit-pub-${unique.toLowerCase()}`,
      code: `TP-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Bengaluru",
      state: "Karnataka",
      pinCode: "560001",
      country: "India",
      plan: "ESSENTIAL",
      planCode: "essential",
    },
    user: {
      name: `Transport Admin ${tag}`,
      email: `trn-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherEmail = `trn-teacher-${unique.toLowerCase()}@scholonix.example`;
  const aaravEmail = `trn-aarav-${unique.toLowerCase()}@scholonix.example`;
  const riyaEmail = `trn-riya-${unique.toLowerCase()}@scholonix.example`;
  const parentEmail = `trn-parent-${unique.toLowerCase()}@scholonix.example`;
  const parentPhone = `+9195${Math.floor(10000000 + Math.random() * 89999999)}`;

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: "Mr. Vivek Menon",
    email: teacherEmail,
    phone: `+9193${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const aaravUser = await platformRepository.createSchoolUser(school.id, {
    name: "Aarav Rao",
    email: aaravEmail,
    phone: `+9192${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const parentUser = await platformRepository.createSchoolUser(school.id, {
    name: "Suresh Rao",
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
  const teacherCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(teacherUser.id))!, school })).token}`;
  const aaravCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(aaravUser.id))!, school })).token}`;
  const parentCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(parentUser.id))!, school })).token}`;

  async function enrollStudent(studentName: string, email: string, guardianEmail?: string, guardianPhone?: string) {
    const res = await studentsPost(
      new NextRequest("http://localhost:3000/api/school/students", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          studentName,
          email,
          grade: "Class VII",
          section: "A",
          academicYear: "2026 – 2027",
          guardianName: "Suresh Rao",
          guardianPhone: guardianPhone ?? "+919500033333",
          guardianEmail,
        }),
      }),
    );
    expect(res.status).toBe(201);
    return String((await res.json()).student.id);
  }

  const aaravId = await enrollStudent("Aarav Rao", aaravEmail, parentEmail, parentPhone);
  const riyaId = await enrollStudent("Riya Hegde", riyaEmail);

  return {
    school,
    adminCookie,
    teacherCookie,
    aaravCookie,
    parentCookie,
    aaravId,
    riyaId,
  };
}

describe("Starter Plan 15: Transport Basic API, Vehicles, Routes/Stops, Capacity & Portal Visibility", () => {
  it("enforces authentication (401), write RBAC (403), and cross-tenant isolation", async () => {
    const unauthGet = await transportGet(new NextRequest("http://localhost:3000/api/school/transport"));
    expect(unauthGet.status).toBe(401);

    const unauthPost = await transportPost(
      new NextRequest("http://localhost:3000/api/school/transport", { method: "POST" }),
    );
    expect(unauthPost.status).toBe(401);

    const tenantA = await seedTransportTenant("secA");
    const tenantB = await seedTransportTenant("secB");

    for (const cookie of [tenantA.aaravCookie, tenantA.parentCookie, tenantA.teacherCookie]) {
      const forbidden = await transportPost(
        new NextRequest("http://localhost:3000/api/school/transport", {
          method: "POST",
          headers: { "Content-Type": "application/json", cookie },
          body: JSON.stringify({
            action: "UPSERT_VEHICLE",
            registrationNumber: "KA01AB9999",
            vehicleType: "BUS",
            seatingCapacity: 30,
            driverName: "Ramesh",
            driverPhone: "9880011223",
            emergencyContact: "9880099887",
          }),
        }),
      );
      expect(forbidden.status).toBe(403);
    }

    // Tenant A adds vehicle -> Tenant B sees 0 vehicles/routes/allocations
    await transportPost(
      new NextRequest("http://localhost:3000/api/school/transport", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_VEHICLE",
          registrationNumber: "KA01TR1001",
          vehicleType: "BUS",
          seatingCapacity: 35,
          driverName: "Mahesh Babu",
          driverPhone: "9845012345",
          emergencyContact: "9845099999",
        }),
      }),
    );

    const tenantBGet = await transportGet(
      new NextRequest("http://localhost:3000/api/school/transport", {
        headers: { cookie: tenantB.adminCookie },
      }),
    );
    expect(tenantBGet.status).toBe(200);
    const tenantBBody = await tenantBGet.json();
    expect(tenantBBody.workspace.vehicles).toHaveLength(0);
    expect(tenantBBody.workspace.routes).toHaveLength(0);
    expect(tenantBBody.workspace.allocations).toHaveLength(0);
  });

  it("supports vehicle crew & capacity checks, route stops, student allocation, portal transport card & history preservation", async () => {
    const tenant = await seedTransportTenant("flow");

    // 1. Create vehicle with seatingCapacity = 1 (to deterministically test capacity ceiling)
    const addVehRes = await transportPost(
      new NextRequest("http://localhost:3000/api/school/transport", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_VEHICLE",
          registrationNumber: "KA01SC4422",
          vehicleType: "VAN",
          seatingCapacity: 1,
          driverName: "Shankar Kumar",
          driverPhone: "9845111222",
          attendantName: "Lakshmi Devi",
          emergencyContact: "9845999000",
        }),
      }),
    );
    expect(addVehRes.status).toBe(201);
    const veh = (await addVehRes.json()).vehicle;
    expect(veh.vehicleCode).toBe("VEH-001");

    // Duplicate registration blocked (409)
    const dupVehRes = await transportPost(
      new NextRequest("http://localhost:3000/api/school/transport", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_VEHICLE",
          registrationNumber: "ka01sc4422",
          vehicleType: "BUS",
          seatingCapacity: 40,
          driverName: "Other Driver",
          driverPhone: "9845000001",
          emergencyContact: "9845000002",
        }),
      }),
    );
    expect(dupVehRes.status).toBe(409);

    // 2. Create Route with 2 ordered stops
    const addRouteRes = await transportPost(
      new NextRequest("http://localhost:3000/api/school/transport", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_ROUTE",
          routeCode: "rt-ind",
          routeName: "Indiranagar Express",
          vehicleId: veh.id,
          status: "ACTIVE",
          stops: [
            {
              stopOrder: 1,
              stopName: "CMH Road Metro",
              pickupTime: "07:25",
              dropTime: "15:10",
              landmark: "Near Metro Pillar 78",
            },
            {
              stopOrder: 2,
              stopName: "Domlur Flyover",
              pickupTime: "07:40",
              dropTime: "14:55",
              landmark: "Bus Bay",
            },
          ],
        }),
      }),
    );
    expect(addRouteRes.status).toBe(201);
    const route = (await addRouteRes.json()).route;
    expect(route.routeCode).toBe("RT-IND");
    expect(route.stops).toHaveLength(2);
    const stop1 = route.stops[0];

    // 3. Allocate Aarav -> fills 1/1 seat capacity
    const allocAarav = await transportPost(
      new NextRequest("http://localhost:3000/api/school/transport", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "ALLOCATE_STUDENT",
          studentId: tenant.aaravId,
          routeId: route.id,
          stopId: stop1.id,
          tripMode: "BOTH_WAYS",
          remarks: "Approved parent consent",
        }),
      }),
    );
    expect(allocAarav.status).toBe(201);
    const aaravAlloc = (await allocAarav.json()).allocation;
    expect(aaravAlloc.allocationRef).toMatch(/^TRN-\d{4}-0001$/);
    expect(aaravAlloc.stopName).toBe("CMH Road Metro");

    // Duplicate allocation for Aarav rejected (409)
    const dupAlloc = await transportPost(
      new NextRequest("http://localhost:3000/api/school/transport", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "ALLOCATE_STUDENT",
          studentId: tenant.aaravId,
          routeId: route.id,
          stopId: stop1.id,
        }),
      }),
    );
    expect(dupAlloc.status).toBe(409);

    // Capacity exceeded for Riya (1/1 used) -> rejected (409)
    const capBlocked = await transportPost(
      new NextRequest("http://localhost:3000/api/school/transport", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "ALLOCATE_STUDENT",
          studentId: tenant.riyaId,
          routeId: route.id,
          stopId: stop1.id,
        }),
      }),
    );
    expect(capBlocked.status).toBe(409);

    // Cannot delete active stop while Aarav allocated to it (400)
    const removeStopBlocked = await transportPost(
      new NextRequest("http://localhost:3000/api/school/transport", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_ROUTE",
          id: route.id,
          routeName: "Indiranagar Express",
          vehicleId: veh.id,
          status: "ACTIVE",
          stops: [route.stops[1]],
        }),
      }),
    );
    expect(removeStopBlocked.status).toBe(400);

    // 4. Scoped Portal & Transport API visibility
    const aaravTrnGet = await transportGet(
      new NextRequest("http://localhost:3000/api/school/transport", {
        headers: { cookie: tenant.aaravCookie },
      }),
    );
    expect(aaravTrnGet.status).toBe(200);
    const aaravTrnWs = (await aaravTrnGet.json()).workspace;
    expect(aaravTrnWs.vehicles).toHaveLength(0);
    expect(aaravTrnWs.studentOptions).toBeUndefined();
    expect(aaravTrnWs.routes).toHaveLength(1);
    expect(aaravTrnWs.allocations).toHaveLength(1);
    expect(aaravTrnWs.allocations[0].id).toBe(aaravAlloc.id);

    const teacherTrnGet = await transportGet(
      new NextRequest("http://localhost:3000/api/school/transport", {
        headers: { cookie: tenant.teacherCookie },
      }),
    );
    expect(teacherTrnGet.status).toBe(200);
    const teacherTrnWs = (await teacherTrnGet.json()).workspace;
    expect(teacherTrnWs.routes).toHaveLength(1);
    expect(teacherTrnWs.allocations).toHaveLength(0);

    const studentPortal = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/student", {
        headers: { cookie: tenant.aaravCookie },
      }),
      { params: Promise.resolve({ portal: "student" }) },
    );
    expect(studentPortal.status).toBe(200);
    const stuPortalBody = await studentPortal.json();
    expect(stuPortalBody.data.transportAssignment).toMatchObject({
      routeCode: "RT-IND",
      routeName: "Indiranagar Express",
      stopName: "CMH Road Metro",
      pickupTime: "07:25",
      dropTime: "15:10",
      registrationNumber: "KA01SC4422",
      driverName: "Shankar Kumar",
      emergencyContact: "9845999000",
    });

    const parentPortal = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/parent", {
        headers: { cookie: tenant.parentCookie },
      }),
      { params: Promise.resolve({ portal: "parent" }) },
    );
    expect(parentPortal.status).toBe(200);
    const parPortalBody = await parentPortal.json();
    expect(parPortalBody.data.transportAssignment).toMatchObject({
      routeCode: "RT-IND",
      stopName: "CMH Road Metro",
    });

    // 5. Release Aarav's seat -> preserves RELEASED history & allows Riya to board!
    const releaseRes = await transportPost(
      new NextRequest("http://localhost:3000/api/school/transport", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "RELEASE_ALLOCATION",
          allocationId: aaravAlloc.id,
          remarks: "Switched to parent pickup",
        }),
      }),
    );
    expect(releaseRes.status).toBe(200);
    expect((await releaseRes.json()).allocation.status).toBe("RELEASED");

    const dupRelease = await transportPost(
      new NextRequest("http://localhost:3000/api/school/transport", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "RELEASE_ALLOCATION",
          allocationId: aaravAlloc.id,
        }),
      }),
    );
    expect(dupRelease.status).toBe(409);

    const allocRiya = await transportPost(
      new NextRequest("http://localhost:3000/api/school/transport", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "ALLOCATE_STUDENT",
          studentId: tenant.riyaId,
          routeId: route.id,
          stopId: route.stops[1].id,
        }),
      }),
    );
    expect(allocRiya.status).toBe(201);

    const finalAdminGet = await transportGet(
      new NextRequest("http://localhost:3000/api/school/transport", {
        headers: { cookie: tenant.adminCookie },
      }),
    );
    const finalWs = (await finalAdminGet.json()).workspace;
    expect(finalWs.allocations).toHaveLength(2);
    expect(finalWs.summary.activeAllocatedStudents).toBe(1);
    expect(finalWs.routes[0].allocatedSeats).toBe(1);
  });
});
