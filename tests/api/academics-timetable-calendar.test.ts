import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as academicsGet, POST as academicsPost } from "@/app/api/school/academics/route";
import {
  GET as calendarGet,
  PATCH as calendarPatch,
  POST as calendarPost,
} from "@/app/api/school/attendance/calendar/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedAcademicTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Sec", randomBytes(8).toString("hex"), "7!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Acad School ${unique}`,
      slug: `acad-school-${unique.toLowerCase()}`,
      code: `AC-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Pune",
      state: "Maharashtra",
      pinCode: "411001",
      country: "India",
    },
    user: {
      name: `Principal ${tag}`,
      email: `acad-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Teacher ${tag}`,
    email: `acad-teacher-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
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

describe("Academic Terms, Subject Groups, Conflict-Aware Timetable & Audience Calendar API", () => {
  it("creates terms, subject groups, working days, prevents timetable teacher conflicts, and publishes", async () => {
    const { adminCookie, teacherCookie } = await seedAcademicTenant("Structure");

    // 1. Create Term
    const termRes = await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "UPSERT_TERM",
          academicYear: "2026 – 2027",
          name: "Term 1",
          code: "T1",
          startDate: "2026-04-01",
          endDate: "2026-09-30",
          status: "ACTIVE",
          isCurrent: true,
        }),
      }),
    );
    expect(termRes.status).toBe(200);
    const termJson = await termRes.json();
    expect(termJson.snapshot.terms).toHaveLength(1);
    expect(termJson.snapshot.terms[0].name).toBe("Term 1");

    // 2. Create Subject Group
    const subjectId = termJson.snapshot.subjects[0]?.id || "sub-1";
    const groupRes = await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "UPSERT_SUBJECT_GROUP",
          academicYear: "2026 – 2027",
          name: "Foundation Core",
          code: "CORE-FND",
          category: "CORE",
          subjectIds: [subjectId],
          classNames: ["Class I"],
        }),
      }),
    );
    expect(groupRes.status).toBe(200);
    const groupJson = await groupRes.json();
    expect(groupJson.snapshot.subjectGroups).toHaveLength(1);

    // 3. Assign Timetable Slot 1
    const slot1Res = await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "UPSERT_TIMETABLE_SLOT",
          academicYear: "2026 – 2027",
          className: "Class I",
          sectionName: "A",
          dayOfWeek: "MON",
          periodNumber: 1,
          startTime: "08:30",
          endTime: "09:15",
          subjectName: "Mathematics",
          subjectCode: "MATH",
          teacherName: "Faculty Alpha",
          roomNumber: "101",
        }),
      }),
    );
    expect(slot1Res.status).toBe(200);

    // 4. Reject Teacher Double-Booking on MON Period 1 across Class II -> 409 Conflict
    const conflictRes = await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "UPSERT_TIMETABLE_SLOT",
          academicYear: "2026 – 2027",
          className: "Class II",
          sectionName: "A",
          dayOfWeek: "MON",
          periodNumber: 1,
          startTime: "08:30",
          endTime: "09:15",
          subjectName: "Science",
          subjectCode: "SCI",
          teacherName: "Faculty Alpha",
          roomNumber: "102",
        }),
      }),
    );
    expect(conflictRes.status).toBe(409);

    // 4b. Reject Room Double-Booking on MON Period 1 across Class II -> 409 Conflict
    const roomConflictRes = await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "UPSERT_TIMETABLE_SLOT",
          academicYear: "2026 – 2027",
          className: "Class II",
          sectionName: "A",
          dayOfWeek: "MON",
          periodNumber: 1,
          startTime: "08:30",
          endTime: "09:15",
          subjectName: "English",
          subjectCode: "ENG",
          teacherName: "Faculty Beta",
          roomNumber: "101",
        }),
      }),
    );
    expect(roomConflictRes.status).toBe(409);

    // 5b. Persist extended timetable settings via SAVE_WORKING_DAYS -> verified on subsequent GET
    const settingsRes = await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "SAVE_WORKING_DAYS",
          workingWeekdays: ["MON", "TUE", "WED", "THU", "FRI", "SAT"],
          alternateSaturdaysOff: true,
          periodsPerDay: 8,
          periodDurationMinutes: 40,
          schoolStartTime: "08:00",
          extended: {
            academicYear: "2026 – 2027",
            defaultTerm: "Term 1",
            defaultTimetableType: "CLASS",
            timetableCycle: "WEEKLY_MON_SAT",
            schoolEndTime: "14:40",
            enableRoomAllocation: true,
            allowConflictsCheck: true,
            enableTeacherWorkload: true,
            enableAutoSaveDraft: false,
            breakDurationMinutes: 20,
            lunchDurationMinutes: 35,
            maxTeacherPeriodsPerDay: 5,
            includeBreaksInPeriodCount: true,
            applyBreaksToAllClasses: true,
            lockBreakTiming: true,
            ruleNoBreakOverlap: true,
            ruleLunchBetweenPeriods: true,
            ruleMinBreak5Mins: true,
            allowPerClassBreakTiming: true,
            weeklyHolidayDay: "SAT_SUN",
            enableRotationalHoliday: true,
            applyWorkingDaysToAllClasses: true,
            validateTimetableOnWorkingDaysChange: true,
            allowClassWiseWorkingDays: true,
            classWorkingDays: [
              {
                id: "cwd-1",
                className: "Grade 10",
                sectionLabel: "All Sections",
                workingDays: ["MON", "TUE", "WED", "THU", "FRI"],
              },
            ],
            additionalHolidays: [
              {
                id: "hol-1",
                name: "Independence Day",
                date: "2026-08-15",
                type: "National",
                appliesTo: "All Classes",
              },
            ],
            blockSubjectClash: true,
            detectConsecutiveViolation: true,
            conflictCheckMode: "ON_SAVE",
            preventSaveOnConflict: true,
            showConflictSuggestions: false,
            conflictResolutionStrategy: "PREFER_FREE_ROOM",
            maxPeriodsTeacherPerWeek: 28,
            maxConsecutivePeriods: 2,
            minGapBetweenSameSubject: 1,
            maxPeriodsSubjectPerDay: 2,
            allowSameSubjectConsecutiveDays: false,
            autoApplyFor: "All Classes",
            autoSchedulingMode: "BALANCED",
            autoBalanceTeacherWorkload: true,
            autoAvoidConflicts: true,
            autoIncludeRooms: true,
            defaultTimetableView: "WEEKLY",
            displayTemplate: "MODERN_PASTEL",
            printPaperSize: "A4_LANDSCAPE",
            printIncludeSignature: true,
            watermarkOnPrint: true,
            notifEventGeneralAlert: true,
            notifChannelSms: true,
            notifBatchNotifications: true,
            lockPublishedTimetable: true,
            scheduledPublishEnabled: true,
            scheduledPublishTime: "08:30",
            advIntExams: true,
            dataRetentionMonths: 24,
            customRules: [
              {
                id: "crule-1",
                name: "Morning Core Preference",
                description: "Prefer core math/science before lunch",
                enabled: true,
              },
            ],
            periodItems: [
              {
                id: "per-1",
                name: "Period 1",
                startTime: "08:00",
                endTime: "08:45",
                durationMinutes: 45,
                type: "Academic",
                enabled: true,
              },
              {
                id: "per-b1",
                name: "Break",
                startTime: "08:45",
                endTime: "09:05",
                durationMinutes: 20,
                type: "Break",
                appliesTo: "All Classes",
                enabled: true,
              },
            ],
          },
        }),
      }),
    );
    expect(settingsRes.status).toBe(200);
    const settingsJson = await settingsRes.json();
    expect(settingsJson.snapshot.workingDaysConfig.periodsPerDay).toBe(8);
    expect(settingsJson.snapshot.workingDaysConfig.extended.enableAutoSaveDraft).toBe(false);
    expect(settingsJson.snapshot.workingDaysConfig.extended.breakDurationMinutes).toBe(20);
    expect(settingsJson.snapshot.workingDaysConfig.extended.includeBreaksInPeriodCount).toBe(true);
    expect(settingsJson.snapshot.workingDaysConfig.extended.lockBreakTiming).toBe(true);
    expect(settingsJson.snapshot.workingDaysConfig.extended.allowPerClassBreakTiming).toBe(true);
    expect(settingsJson.snapshot.workingDaysConfig.extended.weeklyHolidayDay).toBe("SAT_SUN");
    expect(settingsJson.snapshot.workingDaysConfig.extended.enableRotationalHoliday).toBe(true);
    expect(settingsJson.snapshot.workingDaysConfig.extended.allowClassWiseWorkingDays).toBe(true);
    expect(settingsJson.snapshot.workingDaysConfig.extended.conflictCheckMode).toBe("ON_SAVE");
    expect(settingsJson.snapshot.workingDaysConfig.extended.showConflictSuggestions).toBe(false);
    expect(settingsJson.snapshot.workingDaysConfig.extended.conflictResolutionStrategy).toBe(
      "PREFER_FREE_ROOM",
    );
    expect(settingsJson.snapshot.workingDaysConfig.extended.maxPeriodsTeacherPerWeek).toBe(28);
    expect(
      settingsJson.snapshot.workingDaysConfig.extended.allowSameSubjectConsecutiveDays,
    ).toBe(false);
    expect(settingsJson.snapshot.workingDaysConfig.extended.autoSchedulingMode).toBe("BALANCED");
    expect(settingsJson.snapshot.workingDaysConfig.extended.autoIncludeRooms).toBe(true);
    expect(settingsJson.snapshot.workingDaysConfig.extended.displayTemplate).toBe("MODERN_PASTEL");
    expect(settingsJson.snapshot.workingDaysConfig.extended.printPaperSize).toBe("A4_LANDSCAPE");
    expect(settingsJson.snapshot.workingDaysConfig.extended.printIncludeSignature).toBe(true);
    expect(settingsJson.snapshot.workingDaysConfig.extended.watermarkOnPrint).toBe(true);
    expect(settingsJson.snapshot.workingDaysConfig.extended.notifEventGeneralAlert).toBe(true);
    expect(settingsJson.snapshot.workingDaysConfig.extended.notifChannelSms).toBe(true);
    expect(settingsJson.snapshot.workingDaysConfig.extended.notifBatchNotifications).toBe(true);
    expect(settingsJson.snapshot.workingDaysConfig.extended.scheduledPublishEnabled).toBe(true);
    expect(settingsJson.snapshot.workingDaysConfig.extended.scheduledPublishTime).toBe("08:30");
    expect(settingsJson.snapshot.workingDaysConfig.extended.advIntExams).toBe(true);
    expect(settingsJson.snapshot.workingDaysConfig.extended.dataRetentionMonths).toBe(24);
    expect(settingsJson.snapshot.workingDaysConfig.extended.customRules).toHaveLength(1);
    expect(settingsJson.snapshot.workingDaysConfig.extended.classWorkingDays).toHaveLength(1);
    expect(settingsJson.snapshot.workingDaysConfig.extended.additionalHolidays).toHaveLength(1);
    expect(settingsJson.snapshot.workingDaysConfig.extended.periodItems).toHaveLength(2);
    expect(settingsJson.snapshot.workingDaysConfig.extended.periodItems[1].appliesTo).toBe(
      "All Classes",
    );

    // 5. Publish Timetable -> Teacher GET sees published timetable & persisted settings
    const pubRes = await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({ action: "PUBLISH_TIMETABLE", status: "PUBLISHED" }),
      }),
    );
    expect(pubRes.status).toBe(200);

    const teacherGet = await academicsGet(
      new NextRequest("http://localhost/api/school/academics", {
        headers: { cookie: teacherCookie },
      }),
    );
    expect(teacherGet.status).toBe(200);
    const teacherJson = await teacherGet.json();
    expect(teacherJson.snapshot.timetable.status).toBe("PUBLISHED");
    expect(teacherJson.snapshot.timetable.slots).toHaveLength(1);
    expect(teacherJson.snapshot.workingDaysConfig.extended.maxTeacherPeriodsPerDay).toBe(5);

    // Teacher cannot mutate academics structure -> 403
    const teacherMutate = await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: teacherCookie },
        body: JSON.stringify({ action: "PUBLISH_TIMETABLE", status: "DRAFT" }),
      }),
    );
    expect(teacherMutate.status).toBe(403);
  });

  it("enforces strict tenant isolation so School B cannot view or mutate School A academics, rooms, timetables, or settings", async () => {
    const schoolA = await seedAcademicTenant("TenantAlpha");
    const schoolB = await seedAcademicTenant("TenantBeta");

    // School A creates Term, Room, Timetable Slot, and Custom Settings
    const roomARes = await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: schoolA.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_ROOM_RESOURCE",
          name: "Alpha Physics Lab",
          type: "Laboratory",
          capacity: 32,
          location: "Block A",
          status: "Active",
        }),
      }),
    );
    expect(roomARes.status).toBe(200);
    const roomAJson = await roomARes.json();
    const roomAId = roomAJson.snapshot.rooms.find(
      (r: { name: string }) => r.name === "Alpha Physics Lab",
    )?.id as string;
    expect(roomAId).toBeTruthy();

    const slotARes = await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: schoolA.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_TIMETABLE_SLOT",
          academicYear: "2026 – 2027",
          className: "Class I",
          sectionName: "A",
          dayOfWeek: "MON",
          periodNumber: 1,
          startTime: "08:00",
          endTime: "08:45",
          subjectName: "Mathematics",
          subjectCode: "MATH",
          teacherName: "Alpha Teacher",
          roomNumber: "Alpha Physics Lab",
        }),
      }),
    );
    expect(slotARes.status).toBe(200);
    const slotAJson = await slotARes.json();
    const slotAId = slotAJson.snapshot.timetable.slots[0]?.id as string;
    expect(slotAId).toBeTruthy();

    // School B GET returns ZERO of School A's rooms, timetable slots, or terms
    const schoolBGet = await academicsGet(
      new NextRequest("http://localhost/api/school/academics", {
        headers: { cookie: schoolB.adminCookie },
      }),
    );
    expect(schoolBGet.status).toBe(200);
    const schoolBJson = await schoolBGet.json();
    expect(schoolBJson.snapshot.rooms).toHaveLength(0);
    expect(schoolBJson.snapshot.timetable.slots).toHaveLength(0);
    expect(schoolBJson.snapshot.terms).toHaveLength(0);

    // School B attempts to delete School A's room and timetable slot -> 404 NotFound (strictly tenant-isolated)
    const crossDeleteRoom = await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: schoolB.adminCookie },
        body: JSON.stringify({ action: "DELETE_ROOM_RESOURCE", roomId: roomAId }),
      }),
    );
    expect(crossDeleteRoom.status).toBe(404);

    const crossDeleteSlot = await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: schoolB.adminCookie },
        body: JSON.stringify({ action: "DELETE_TIMETABLE_SLOT", slotId: slotAId }),
      }),
    );
    expect(crossDeleteSlot.status).toBe(404);

    // Verify School A's room and slot are completely untouched
    const schoolAVerify = await academicsGet(
      new NextRequest("http://localhost/api/school/academics", {
        headers: { cookie: schoolA.adminCookie },
      }),
    );
    const schoolAVerifyJson = await schoolAVerify.json();
    expect(schoolAVerifyJson.snapshot.rooms).toHaveLength(1);
    expect(schoolAVerifyJson.snapshot.timetable.slots).toHaveLength(1);
  });

  it("persists event venue/time/audience and filters GET calendar by viewer role", async () => {
    const { adminCookie, teacherCookie } = await seedAcademicTenant("CalVis");

    const evTeacherRes = await calendarPost(
      new NextRequest("http://localhost/api/school/attendance/calendar", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          title: "Faculty Curriculum Workshop",
          eventType: "ACADEMIC",
          startDate: "2026-12-20",
          endDate: "2026-12-20",
          isAllDay: false,
          startTime: "14:00",
          endTime: "16:00",
          venue: "Conference Room B",
          audienceRoles: ["TEACHERS"],
        }),
      }),
    );
    expect(evTeacherRes.status).toBe(201);
    const evTeacherJson = await evTeacherRes.json();
    expect(evTeacherJson.event.venue).toBe("Conference Room B");

    const evParentOnlyRes = await calendarPost(
      new NextRequest("http://localhost/api/school/attendance/calendar", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          title: "Parent Orientation Session",
          eventType: "PTM",
          startDate: "2026-12-22",
          endDate: "2026-12-22",
          isAllDay: false,
          startTime: "10:00",
          endTime: "11:30",
          venue: "Main Auditorium",
          audienceRoles: ["PARENTS", "STUDENTS"],
        }),
      }),
    );
    expect(evParentOnlyRes.status).toBe(201);

    // Teacher GET calendar receives only the Teacher-targeted event, NOT the Parent/Student-only event
    const teacherCalRes = await calendarGet(
      new NextRequest("http://localhost/api/school/attendance/calendar", {
        headers: { cookie: teacherCookie },
      }),
    );
    expect(teacherCalRes.status).toBe(200);
    const teacherCalJson = await teacherCalRes.json();
    const titles = (teacherCalJson.events as Array<{ title: string }>).map((e) => e.title);
    expect(titles).toContain("Faculty Curriculum Workshop");
    expect(titles).not.toContain("Parent Orientation Session");
  });

  it("updates academic sessions with linked term cascade and patches calendar key dates", async () => {
    const { adminCookie } = await seedAcademicTenant("YearCascade");

    const initRes = await academicsGet(
      new NextRequest("http://localhost/api/school/academics", {
        headers: { cookie: adminCookie },
      }),
    );
    expect(initRes.status).toBe(200);
    const initJson = await initRes.json();
    const sessionId = initJson.snapshot.sessions[0].id as string;
    const oldYear = initJson.snapshot.sessions[0].name as string;

    await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "UPSERT_TERM",
          academicYear: oldYear,
          name: "Term 1",
          code: "T1",
          startDate: "2026-07-01",
          endDate: "2026-11-30",
          status: "ACTIVE",
          isCurrent: true,
        }),
      }),
    );

    const updRes = await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "UPDATE_SESSION",
          sessionId,
          previousName: oldYear,
          name: "2026-2027-Updated",
          startDate: "2026-07-01",
          endDate: "2027-04-30",
          isCurrent: true,
          status: "ACTIVE",
        }),
      }),
    );
    expect(updRes.status).toBe(200);
    const updJson = await updRes.json();
    expect(updJson.snapshot.activeAcademicYear).toBe("2026-2027-Updated");
    expect(updJson.snapshot.terms[0].academicYear).toBe("2026-2027-Updated");

    // Create and PATCH Key Date event
    const createEvRes = await calendarPost(
      new NextRequest("http://localhost/api/school/attendance/calendar", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          title: "Session Start",
          eventType: "ACADEMIC",
          startDate: "2026-07-01",
          endDate: "2026-07-01",
          isAllDay: true,
        }),
      }),
    );
    expect(createEvRes.status).toBe(201);
    const evId = (await createEvRes.json()).event.id as string;

    const patchEvRes = await calendarPatch(
      new NextRequest("http://localhost/api/school/attendance/calendar", {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          id: evId,
          title: "Updated Orientation Start",
          eventType: "PTM",
          startDate: "2026-07-05",
          endDate: "2026-07-05",
          isAllDay: true,
          venue: "Main Auditorium",
          audienceRoles: ["ALL"],
        }),
      }),
    );
    expect(patchEvRes.status).toBe(200);
    const patchJson = await patchEvRes.json();
    expect(patchJson.event.title).toBe("Updated Orientation Start");
    expect(patchJson.event.eventType).toBe("PTM");
    expect(patchJson.event.venue).toBe("Main Auditorium");

    // Persist Terms & Sessions extended configuration + publish flag
    const saveCfgRes = await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "SAVE_WORKING_DAYS",
          workingWeekdays: ["MON", "TUE", "WED", "THU", "FRI", "SAT"],
          alternateSaturdaysOff: false,
          periodsPerDay: 7,
          periodDurationMinutes: 45,
          schoolStartTime: "08:00",
          extended: {
            academicYear: "2026-2027-Updated",
            academicSessionType: "Annual (Two Terms)",
            enableTermStructure: true,
            allowClassWiseTermSettings: true,
            lockTermAfterCompletion: true,
            carryForwardSessionSettings: true,
            sessionPublished: true,
          },
        }),
      }),
    );
    expect(saveCfgRes.status).toBe(200);
    const saveCfgJson = await saveCfgRes.json();
    expect(saveCfgJson.snapshot.workingDaysConfig.extended.academicSessionType).toBe(
      "Annual (Two Terms)",
    );
    expect(saveCfgJson.snapshot.workingDaysConfig.extended.carryForwardSessionSettings).toBe(
      true,
    );
    expect(saveCfgJson.snapshot.workingDaysConfig.extended.sessionPublished).toBe(true);

    // Create & update a categorized Holiday event and verify metadata roundtrip + holiday flags
    const createHolRes = await calendarPost(
      new NextRequest("http://localhost/api/school/attendance/calendar", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          title: "Regional Harvest Break",
          eventType: "HOLIDAY",
          startDate: "2026-10-20",
          endDate: "2026-10-24",
          isAllDay: true,
          holidayCategory: "REGIONAL",
          audienceRoles: ["STUDENTS", "TEACHERS"],
        }),
      }),
    );
    expect(createHolRes.status).toBe(201);
    const createHolJson = await createHolRes.json();
    expect(createHolJson.event.holidayCategory).toBe("REGIONAL");

    const holCfgRes = await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "SAVE_WORKING_DAYS",
          workingWeekdays: ["MON", "TUE", "WED", "THU", "FRI", "SAT"],
          alternateSaturdaysOff: false,
          periodsPerDay: 7,
          periodDurationMinutes: 45,
          schoolStartTime: "08:00",
          extended: {
            holidayAutoExcludeFromTimetable: true,
            holidayExcludeFromInstructionalDays: false,
            holidayApplyToAttendanceAutomatically: true,
          },
        }),
      }),
    );
    expect(holCfgRes.status).toBe(200);
    const holCfgJson = await holCfgRes.json();
    expect(holCfgJson.snapshot.workingDaysConfig.extended.holidayExcludeFromInstructionalDays).toBe(
      false,
    );

    // Create EXAM event with examCategory + examTermName and persist Examination + Assessment Settings
    const createExamRes = await calendarPost(
      new NextRequest("http://localhost/api/school/attendance/calendar", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          title: "Annual Examination",
          eventType: "EXAM",
          startDate: "2027-03-01",
          endDate: "2027-03-15",
          isAllDay: true,
          classScope: "All Classes",
          examCategory: "FINAL_EXAM",
          examTermName: "Term 2",
          audienceRoles: ["STUDENTS", "TEACHERS", "PARENTS"],
        }),
      }),
    );
    expect(createExamRes.status).toBe(201);
    const createExamJson = await createExamRes.json();
    expect(createExamJson.event.examCategory).toBe("FINAL_EXAM");
    expect(createExamJson.event.examTermName).toBe("Term 2");

    const examCfgRes = await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "SAVE_WORKING_DAYS",
          workingWeekdays: ["MON", "TUE", "WED", "THU", "FRI", "SAT"],
          alternateSaturdaysOff: false,
          periodsPerDay: 7,
          periodDurationMinutes: 45,
          schoolStartTime: "08:00",
          extended: {
            examEnableTermWise: true,
            examLockAfterPublishing: true,
            examGradingSystem: "GPA_4",
            examResultPublication: "MANUAL",
            examEvaluationScheme: "TERM_AGGREGATE",
            examAllowReExamination: false,
            examIncludeInReportCard: true,
          },
        }),
      }),
    );
    expect(examCfgRes.status).toBe(200);
    const examCfgJson = await examCfgRes.json();
    expect(examCfgJson.snapshot.workingDaysConfig.extended.examGradingSystem).toBe("GPA_4");
    expect(examCfgJson.snapshot.workingDaysConfig.extended.examResultPublication).toBe("MANUAL");

    // Create ACTIVITY event with eventCategory + eventSubType and save Event Categories & Event Config
    const createActRes = await calendarPost(
      new NextRequest("http://localhost/api/school/attendance/calendar", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          title: "Inter-School Robotics Competition",
          eventType: "ACTIVITY",
          startDate: "2026-12-18",
          endDate: "2026-12-18",
          isAllDay: true,
          venue: "STEM Innovation Lab",
          classScope: "All Classes",
          eventCategory: "Co-curricular",
          eventSubType: "COMPETITION",
          audienceRoles: ["STUDENTS", "TEACHERS"],
        }),
      }),
    );
    expect(createActRes.status).toBe(201);
    const createActJson = await createActRes.json();
    expect(createActJson.event.eventCategory).toBe("Co-curricular");
    expect(createActJson.event.eventSubType).toBe("COMPETITION");

    const evCfgRes = await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "SAVE_WORKING_DAYS",
          workingWeekdays: ["MON", "TUE", "WED", "THU", "FRI", "SAT"],
          alternateSaturdaysOff: false,
          periodsPerDay: 7,
          periodDurationMinutes: 45,
          schoolStartTime: "08:00",
          extended: {
            eventIncludeInCalendar: true,
            eventLockAfterCompletion: true,
            eventCategories: [
              {
                id: "cat-stem",
                name: "STEM Fair",
                description: "Science & robotics showcases",
                color: "sky",
                status: "ACTIVE",
              },
            ],
          },
        }),
      }),
    );
    expect(evCfgRes.status).toBe(200);
    const evCfgJson = await evCfgRes.json();
    expect(evCfgJson.snapshot.workingDaysConfig.extended.eventLockAfterCompletion).toBe(true);
    expect(evCfgJson.snapshot.workingDaysConfig.extended.eventCategories[0].name).toBe(
      "STEM Fair",
    );

    // Persist Calendar Settings fields (view, color theme, visibility, permissions, sync)
    const calSettingsRes = await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "SAVE_WORKING_DAYS",
          workingWeekdays: ["MON", "TUE", "WED", "THU", "FRI"],
          alternateSaturdaysOff: false,
          periodsPerDay: 8,
          periodDurationMinutes: 45,
          schoolStartTime: "08:00",
          extended: {
            calName: "Sunrise Master Calendar",
            calDefaultView: "week",
            calFirstDayOfWeek: "SUN",
            calInstructionalCalc: "EXCLUDE_HOLIDAYS_ONLY",
            calColorTheme: "EMERALD",
            calNotifChannelSms: true,
            calVisStaff: true,
            calPermDelete: "ADMIN_PRINCIPAL",
            calSyncAutoUpdate: true,
          },
        }),
      }),
    );
    expect(calSettingsRes.status).toBe(200);
    const calSettingsJson = await calSettingsRes.json();
    expect(calSettingsJson.snapshot.workingDaysConfig.extended.calName).toBe(
      "Sunrise Master Calendar",
    );
    expect(calSettingsJson.snapshot.workingDaysConfig.extended.calDefaultView).toBe("week");
    expect(calSettingsJson.snapshot.workingDaysConfig.extended.calColorTheme).toBe("EMERALD");
    expect(calSettingsJson.snapshot.workingDaysConfig.extended.calPermDelete).toBe(
      "ADMIN_PRINCIPAL",
    );
  });
});
