import { describe, expect, it } from "vitest";
import { AuthorizationError } from "@/lib/errors";
import { schoolEventsService } from "@/server/school/school-events-service";

const schoolAAdmin = {
  userId: "user-admin-a",
  userName: "Admin A",
  role: "SCHOOL_ADMIN",
  schoolId: "school-evt-a",
  schoolSlug: "school-evt-a",
  schoolName: "School A",
};

const schoolATeacher = {
  userId: "user-teacher-a",
  userName: "Teacher A",
  role: "TEACHER",
  schoolId: "school-evt-a",
  schoolSlug: "school-evt-a",
  schoolName: "School A",
};

const schoolAParent = {
  userId: "user-parent-a",
  userName: "Parent A",
  role: "PARENT",
  schoolId: "school-evt-a",
  schoolSlug: "school-evt-a",
  schoolName: "School A",
};

const schoolBTeacher = {
  userId: "user-teacher-b",
  userName: "Teacher B",
  role: "TEACHER",
  schoolId: "school-evt-b",
  schoolSlug: "school-evt-b",
  schoolName: "School B",
};

describe("School Events Mobile Service & Role Isolation", () => {
  it("allows Teacher to manage participants, contests, volunteers, and winners, while Parent only sees published winners", async () => {
    const created = await schoolEventsService.mutate(schoolAAdmin, {
      action: "UPSERT_EVENT",
      academicYear: "2026-2027",
      title: "Annual Sports Meet",
      categoryName: "Sports",
      eventType: "COMPETITION",
      startDate: "2026-12-20",
      endDate: "2026-12-20",
      isAllDay: true,
      audienceRoles: ["ALL"],
      expectedParticipants: 100,
      budgetPaise: 0,
      bannerTheme: "violet",
      isFeatured: true,
      syncToCalendar: false,
      status: "UPCOMING",
    });

    const eventId = created.events[0]!.id;

    // Teacher registers a participant
    await schoolEventsService.mutateFromMobile(schoolATeacher, "teacher", {
      action: "UPSERT_PARTICIPANT",
      eventId,
      participantName: "Aarav Sharma",
      role: "STUDENT",
      className: "Class V-A",
      attendanceStatus: "REGISTERED",
    });

    // Teacher creates a contest
    const afterContest = await schoolEventsService.mutateFromMobile(schoolATeacher, "teacher", {
      action: "UPSERT_COMPETITION",
      eventId,
      name: "100m Sprint",
      competitionType: "INDIVIDUAL",
      scorePoints: 10,
      status: "COMPLETED",
    });
    const competitionId = afterContest.competitions[0]!.id;

    // Teacher assigns a volunteer
    await schoolEventsService.mutateFromMobile(schoolATeacher, "teacher", {
      action: "UPSERT_VOLUNTEER",
      eventId,
      volunteerName: "Meena Rao",
      role: "TEACHER",
      dutyTitle: "Track Marshal",
      status: "ASSIGNED",
    });

    // Teacher records 1 published winner and 1 draft winner
    await schoolEventsService.mutateFromMobile(schoolATeacher, "teacher", {
      action: "UPSERT_WINNER",
      eventId,
      competitionId,
      winnerName: "Aarav Sharma",
      className: "Class V-A",
      position: "1ST",
      awardTitle: "Gold Medal",
      scorePoints: 10,
      isPublished: true,
    });
    await schoolEventsService.mutateFromMobile(schoolATeacher, "teacher", {
      action: "UPSERT_WINNER",
      eventId,
      competitionId,
      winnerName: "Draft Runner",
      position: "2ND",
      scorePoints: 7,
      isPublished: false,
    });

    // Teacher sees all data
    const teacherView = await schoolEventsService.getMobileWorkspace(schoolATeacher, "teacher");
    expect(teacherView.participants).toHaveLength(1);
    expect(teacherView.competitions).toHaveLength(1);
    expect(teacherView.volunteers).toHaveLength(1);
    expect(teacherView.winners).toHaveLength(2);

    // Parent only sees published winners & no volunteers
    const parentView = await schoolEventsService.getMobileWorkspace(schoolAParent, "parent");
    expect(parentView.winners).toHaveLength(1);
    expect(parentView.winners[0]!.winnerName).toBe("Aarav Sharma");
    expect(parentView.volunteers).toHaveLength(0);

    // Parent cannot mutate
    await expect(
      schoolEventsService.mutateFromMobile(schoolAParent, "parent", {
        action: "UPSERT_PARTICIPANT",
        eventId,
        participantName: "Unauthorized",
        role: "STUDENT",
        attendanceStatus: "REGISTERED",
      }),
    ).rejects.toThrow(AuthorizationError);

    // Cross-tenant isolation: School B sees 0 events/winners
    const schoolBView = await schoolEventsService.getMobileWorkspace(schoolBTeacher, "teacher");
    expect(schoolBView.events).toHaveLength(0);
    expect(schoolBView.winners).toHaveLength(0);
    expect(schoolBView.volunteers).toHaveLength(0);
  });
});
