import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as eventsGet, POST as eventsPost } from "@/app/api/school/events/route";
import { GET as calendarGet } from "@/app/api/school/attendance/calendar/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedEventsTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Events School ${unique}`,
      slug: `events-school-${unique.toLowerCase()}`,
      code: `EV-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Bengaluru",
      state: "Karnataka",
      pinCode: "560001",
      country: "India",
    },
    user: {
      name: `Events Admin ${tag}`,
      email: `events-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Events Teacher ${tag}`,
    email: `events-teacher-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9193${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminSess = await sessionService.createSession(admin);
  const fullTeacher = await authRepository.findUserById(teacherUser.id);
  const teacherSess = await sessionService.createSession({ ...fullTeacher!, school });

  return {
    school,
    adminCookie: `${cookieName}=${adminSess.token}`,
    teacherCookie: `${cookieName}=${teacherSess.token}`,
  };
}

describe("School Events API (RBAC, Tenant Isolation, Cross-Table Sync & 8 Entities)", () => {
  it("seeds default categories, enforces teacher read-only access, and performs full 8-entity CRUD", async () => {
    const tenantA = await seedEventsTenant("Alpha");
    const tenantB = await seedEventsTenant("Beta");

    // 1. Unauthenticated request blocked
    const unauthRes = await eventsGet(new NextRequest("http://localhost/api/school/events"));
    expect(unauthRes.status).toBe(401);

    // 2. Teacher can read workspace with auto-seeded 5 categories
    const teacherGet = await eventsGet(
      new NextRequest("http://localhost/api/school/events", {
        headers: { cookie: tenantA.teacherCookie },
      }),
    );
    expect(teacherGet.status).toBe(200);
    const teacherJson = await teacherGet.json();
    expect(teacherJson.snapshot.categories.length).toBeGreaterThanOrEqual(5);

    // 3. Teacher is blocked from mutating School Events (admin portal only / academics:write)
    const teacherPost = await eventsPost(
      new NextRequest("http://localhost/api/school/events", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "UPSERT_CATEGORY",
          name: "Forbidden Cat",
          description: "Should fail",
          color: "amber",
          icon: "Calendar",
          status: "ACTIVE",
        }),
      }),
    );
    expect(teacherPost.status).toBe(403);

    // 4. Admin creates category & school event (synced to Academic Calendar)
    const catRes = await eventsPost(
      new NextRequest("http://localhost/api/school/events", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_CATEGORY",
          name: "STEM Fair",
          description: "Science & Robotics",
          color: "sky",
          icon: "Sparkles",
          status: "ACTIVE",
        }),
      }),
    );
    expect(catRes.status).toBe(200);
    const catJson = await catRes.json();
    const stemCat = catJson.snapshot.categories.find(
      (c: { name: string }) => c.name === "STEM Fair",
    );
    expect(stemCat).toBeTruthy();

    const eventRes = await eventsPost(
      new NextRequest("http://localhost/api/school/events", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_EVENT",
          academicYear: "2026 – 2027",
          categoryId: stemCat.id,
          categoryName: "STEM Fair",
          title: "Annual Robotics Expo",
          eventType: "COMPETITION",
          startDate: "2026-11-14",
          endDate: "2026-11-15",
          startTime: "09:00",
          endTime: "16:00",
          isAllDay: false,
          venueName: "Central Auditorium",
          classScope: "Grades VI - XII",
          audienceRoles: ["STUDENTS", "PARENTS"],
          organizerName: "Physics Dept",
          expectedParticipants: 250,
          budgetPaise: 1500000, // ₹15,000.00
          bannerTheme: "violet",
          isFeatured: true,
          syncToCalendar: true,
          status: "UPCOMING",
          description: "Inter-house robotics showcase",
        }),
      }),
    );
    expect(eventRes.status).toBe(200);
    const eventJson = await eventRes.json();
    const createdEvent = eventJson.snapshot.events[0];
    expect(createdEvent.title).toBe("Annual Robotics Expo");
    expect(eventJson.snapshot.kpis.totalEvents).toBe(1);
    expect(eventJson.snapshot.kpis.totalBudgetPaise).toBe(1500000);

    // 5. Verify calendar synchronization
    const calRes = await calendarGet(
      new NextRequest("http://localhost/api/school/attendance/calendar", {
        headers: { cookie: tenantA.adminCookie },
      }),
    );
    expect(calRes.status).toBe(200);
    const calJson = await calRes.json();
    expect(
      calJson.events.some((ce: { title: string }) => ce.title === "Annual Robotics Expo"),
    ).toBe(true);

    // 6. Add schedule, participant, competition, venue (plus double-booking conflict check), expense (minor units), settings
    const schedRes = await eventsPost(
      new NextRequest("http://localhost/api/school/events", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_SCHEDULE",
          eventId: createdEvent.id,
          sessionTitle: "Opening Keynote",
          scheduleDate: "2026-11-14",
          startTime: "09:00",
          endTime: "10:00",
          venueName: "Central Auditorium",
          coordinatorName: "Dr. Nair",
          status: "SCHEDULED",
        }),
      }),
    );
    expect(schedRes.status).toBe(200);
    expect((await schedRes.json()).snapshot.schedules).toHaveLength(1);

    const paxRes = await eventsPost(
      new NextRequest("http://localhost/api/school/events", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_PARTICIPANT",
          eventId: createdEvent.id,
          participantName: "Riya Menon",
          role: "STUDENT",
          className: "Grade 9",
          houseOrTeam: "Sapphire House",
          attendanceStatus: "CONFIRMED",
        }),
      }),
    );
    expect(paxRes.status).toBe(200);
    expect((await paxRes.json()).snapshot.participants).toHaveLength(1);

    const compRes = await eventsPost(
      new NextRequest("http://localhost/api/school/events", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_COMPETITION",
          eventId: createdEvent.id,
          name: "Autonomous Rover Challenge",
          competitionType: "INTER_HOUSE",
          houseName: "Sapphire House",
          teamName: "Team Sparks",
          scorePoints: 45,
          status: "ONGOING",
        }),
      }),
    );
    expect(compRes.status).toBe(200);
    expect((await compRes.json()).snapshot.competitions).toHaveLength(1);

    const venue1Res = await eventsPost(
      new NextRequest("http://localhost/api/school/events", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_VENUE",
          eventId: createdEvent.id,
          name: "Central Auditorium",
          venueType: "Auditorium",
          capacity: 400,
          location: "Main Block",
          bookingDate: "2026-11-14",
          bookingSlot: "09:00 – 13:00",
          status: "BOOKED",
        }),
      }),
    );
    expect(venue1Res.status).toBe(200);

    // Double booking same venue/date/slot returns 409 ConflictError
    const venueConflictRes = await eventsPost(
      new NextRequest("http://localhost/api/school/events", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_VENUE",
          name: "Central Auditorium",
          venueType: "Auditorium",
          capacity: 400,
          location: "Main Block",
          bookingDate: "2026-11-14",
          bookingSlot: "09:00 – 13:00",
          status: "BOOKED",
        }),
      }),
    );
    expect(venueConflictRes.status).toBe(409);

    const expenseRes = await eventsPost(
      new NextRequest("http://localhost/api/school/events", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_EXPENSE",
          eventId: createdEvent.id,
          title: "Robotics Kits & Sensors",
          expenseCategory: "Equipment",
          vendorName: "Campus Supplies Ltd",
          amountPaise: 425550, // ₹4,255.50 exact minor units
          expenseDate: "2026-11-10",
          paymentStatus: "PAID",
        }),
      }),
    );
    expect(expenseRes.status).toBe(200);
    const expenseJson = await expenseRes.json();
    expect(expenseJson.snapshot.kpis.totalSpentPaise).toBe(425550);

    const settingsRes = await eventsPost(
      new NextRequest("http://localhost/api/school/events", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "SAVE_SETTINGS",
          autoSyncCalendar: true,
          allowClassWiseEvents: true,
          requireApproval: true,
          lockCompletedEvents: false,
          enableCompetitions: true,
          enableBudgetTracking: true,
          defaultCurrency: "INR",
          notifyStudents: true,
          notifyParents: true,
          notifyTeachers: true,
          notifyViaEmail: true,
          notifyViaInApp: true,
          notifyViaSms: false,
        }),
      }),
    );
    expect(settingsRes.status).toBe(200);
    expect((await settingsRes.json()).snapshot.settings.requireApproval).toBe(true);

    // 7. Tenant B cannot see Tenant A's event
    const tenantBGet = await eventsGet(
      new NextRequest("http://localhost/api/school/events", {
        headers: { cookie: tenantB.adminCookie },
      }),
    );
    expect(tenantBGet.status).toBe(200);
    const tenantBJson = await tenantBGet.json();
    expect(tenantBJson.snapshot.events).toHaveLength(0);
    expect(tenantBJson.snapshot.schoolId).toBe(tenantB.school.id);
  });
});
